import type { EngineInterface } from 'claude-code'

import { CHART_LENGTH } from './bars'
import {
  busyBetween, MACHINE_COMMANDS, parseDisk, parseMacos, parseMemory, parseTicks, takeReadings,
} from './machine'
import type { Ticks } from './machine'
import { createSessionName, readComputer } from './names'
import { modelName, parseGit, savedEffort, shortPath } from './session'
import { choicesFrom, DEFAULTS } from './styles'
import { createSharedLimits, limitsOf, usageFolder } from './usage'
import { hasIconFont } from './fonts'
import { isRemote } from './remote'
import type { Limits } from './usage'
import { readWeather, timeIn } from './weather'
import type { Choices, Percents, View } from '../types'

type Machine = Pick<Percents, 'ram' | 'swap' | 'cpu' | 'disk'>
type Settings = Pick<View, 'effort' | 'isFast' | 'isStill'>

let ticks: Ticks | undefined

/** Drop the seconds of a time that is shown in minutes */
const wholeMinutes = (seconds: number) => (seconds < 60 ? Math.floor(seconds) : Math.floor(seconds / 60) * 60)

/** Read the figures Claude Code already has about the session */
async function readSession($: EngineInterface, home: string | undefined, choose: (limits: Limits) => Limits) {
  // The limits are looked at as soon as they are read, before an answer can bring newer ones
  const [{ usage, limits }, id, cwd, now] = await Promise.all([
    $.session.usage().then(usage => ({ usage, limits: choose(limitsOf(usage)) })), $.session.model(), $.session.cwd(), $.clock.now(),
  ])
  const left = (resetsAt: number | undefined) => (resetsAt === undefined ? undefined : wholeMinutes(resetsAt - now / 1000))
  return {
    now,
    model: modelName(id),
    path: shortPath(cwd, home),
    seconds: wholeMinutes((now - usage.startedAt) / 1000),
    cost: usage.cost?.usd ?? 0,
    percents: { context: usage.context.percent, ...limits.percents },
    resets: { fiveHour: left(limits.resetsAt.fiveHour), sevenDay: left(limits.resetsAt.sevenDay) },
  }
}

/** Read the fast mode, whether the person asked for less motion, and the effort before the first message tells the one in use */
async function readSettings($: EngineInterface): Promise<Settings> {
  const [settings, id, fixed] = await Promise.all([
    $.settings.read(), $.session.model(), $.env.get('CLAUDE_CODE_EFFORT_LEVEL'),
  ])
  return { effort: fixed ?? savedEffort(settings, id), isFast: settings.fastMode === true, isStill: settings.prefersReducedMotion === true }
}

/** Read the branch and the changed files of the folder, null outside a repository and undefined when Git cannot tell */
async function readBranch($: EngineInterface): Promise<View['branch']> {
  const argv = ['git', '--no-optional-locks', 'status', '--porcelain=v1', '--branch', '--untracked-files=all']
  // The messages of Git are asked for in English to recognize the one it gives outside a repository
  const { stdout, stderr } = await $.process.run(argv, { cwd: await $.session.cwd(), env: { LC_ALL: 'C' }, timeoutMs: 5000 })
  return parseGit(stdout) ?? (stderr.includes('not a git repository') ? null : undefined)
}

/** Turn a reading of /proc into figures, with the processor busy since the reading before */
function fromProc(text: string): Machine {
  const before = ticks
  ticks = parseTicks(text)
  return { ...parseMemory(text), ...(before ? { cpu: busyBetween(before, ticks) } : {}) }
}

/** Read the memory, the swap and the processor on Linux */
async function readMachine($: EngineInterface): Promise<Machine> {
  return fromProc((await Promise.all([$.fs.read('/proc/meminfo'), $.fs.read('/proc/stat')])).join('\n'))
}

/** Keep one command open on Windows or macOS and hand over each reading it prints, until the command ends */
async function followMachine(
  $: EngineInterface, platform: 'windows' | 'macos', show: (machine: Machine) => void,
): Promise<void> {
  let printed = ''
  for await (const { stream, text } of $.process.spawn({ argv: MACHINE_COMMANDS[platform] })) {
    if (stream !== 'stdout') continue
    const { readings, rest } = takeReadings(printed + text)
    printed = rest
    const last = readings.at(-1)
    if (last !== undefined) show(platform === 'windows' ? { ...fromProc(last), disk: parseDisk(last) } : parseMacos(last))
  }
}

/** Read how full the system disk is on Linux and macOS */
async function readDisk($: EngineInterface, platform: string | undefined): Promise<number | undefined> {
  const path = platform === 'macos' ? '/System/Volumes/Data' : '/'
  return parseDisk((await $.process.run(['df', '-P', path], { timeoutMs: 5000 })).stdout)
}

/** Read the choices saved for every session of the computer */
export async function readChoices($: EngineInterface): Promise<Choices> {
  return choicesFrom(await $.store.get('choices'))
}

/** Save the choices the person made while the plugin was called statusline, when there are none with its name of now */
async function bringOldChoices($: EngineInterface, configFolder: string) {
  if ((await $.store.get('choices')) !== undefined) return
  const folder = `${configFolder}/plugins/store`
  const old = (await $.fs.list(folder)).find(({ name }) => /^statusline_claude-code-statusline-.*\.json$/.test(name))
  const { choices } = old ? JSON.parse(await $.fs.read(`${folder}/${old.name}`)) : {}
  // Another session can have saved a choice meanwhile, which stays
  if (choices) await $.store.set('choices', choicesFrom(choices), { ifVersion: 0 })
}

/** Drop the percentages not known yet and round the rest to the whole ones on screen */
function wholePercents(percents: { [key in keyof Percents]: number | undefined }): Percents {
  const known = Object.entries(percents).filter(([, percent]) => percent !== undefined)
  return Object.fromEntries(known.map(([key, percent]) => [key, Math.round(percent!)]))
}

/**
 * Make the reader of everything the status line shows
 *
 * Its read function answers at once with what is known, while the slow figures are read apart, each every so many calls
 * and never twice at the same time
 *
 * Whether the person asked for less motion is given, and read again with the rest of the settings
 */
export async function createReader($: EngineInterface, isStill = false) {
  const [{ platform }, folder, unixHome, windowsHome, configFolder] = await Promise.all([
    $.session.info(), usageFolder($).catch(() => undefined), $.env.get('HOME'), $.env.get('USERPROFILE'), $.env.get('CLAUDE_CONFIG_DIR'),
  ])
  const home = (platform === 'windows' ? windowsHome : unixHome) ?? unixHome
  const shared = folder ? await createSharedLimits($, folder, `${configFolder || home}/.claude.json`) : undefined
  const readSessionName = createSessionName($, `${configFolder || `${home}/.claude`}/sessions`)
  const history: NonNullable<View['history']> = { cpu: [], ram: [] }
  await bringOldChoices($, configFolder || `${home}/.claude`).catch(() => {})
  let choices = await readChoices($).catch(() => DEFAULTS)
  const savesUsage = () => choices.savesUsage !== false
  const running = new Set<string>()
  let calls = 0
  let last: { model: string; path: string } | undefined
  let effortInUse: string | undefined
  let settings: Settings = { isFast: false, isStill }
  let branch: View['branch']
  let machine: Machine = {}
  let disk: number | undefined
  let names: Pick<View, 'session' | 'computer'> = {}
  let weather: View['weather']
  let hasFont: boolean | undefined
  let isAway: boolean | undefined

  const apart = (name: string, everyCalls: number, start: () => Promise<unknown>) => {
    if (calls % everyCalls !== 0 || running.has(name)) return
    running.add(name)
    void start().catch(() => {}).finally(() => running.delete(name))
  }
  const noteChoices = (chosen: Choices) => {
    // The weather of another city does not count, and the same city stays the same object
    const isSamePlace = JSON.stringify(chosen.place) === JSON.stringify(choices.place)
    if (!isSamePlace) weather = undefined
    choices = isSamePlace ? { ...chosen, place: choices.place } : chosen
  }
  const startSlowReadings = () => {
    if (platform === 'windows' || platform === 'macos') {
      // The command stays open, so this only starts it again when it ended
      apart('machine', 5, () => followMachine($, platform, read => (machine = read)))
    } else {
      apart('machine', 1, async () => (machine = await readMachine($)))
    }
    if (platform !== 'windows') apart('disk', 30, async () => (disk = await readDisk($, platform)))
    // The choices can change in another session
    apart('choices', 3, async () => noteChoices(await readChoices($)))
    apart('branch', 5, async () => (branch = await readBranch($)))
    apart('settings', 5, async () => {
      const read = await readSettings($)
      // A level chosen after the last message counts from now on
      if (read.effort !== settings.effort) effortInUse = undefined
      settings = read
    })
    apart('session name', 5, async () => {
      const session = await readSessionName()
      names = { ...names, session }
    })
    if (names.computer === undefined)
      apart('computer name', 5, async () => {
        const computer = await readComputer($, platform)
        names = { ...names, computer }
      })
    if (isAway === undefined)
      apart('fonts', 5, async () => {
        const away = await isRemote($)
        // Over SSH the terminal and its fonts are in the other computer
        hasFont = !away && (await hasIconFont($, platform, home))
        isAway = away
      })
    apart('weather', 5, async () => {
      const { place } = choices
      const read = place && place !== 'off' ? await readWeather($, place) : undefined
      // The city can change while its weather is read
      if (choices.place === place) weather = read
    })
    if (shared) apart('usage', 10, () => (savesUsage() ? shared.sync() : shared.clear()))
  }

  return {
    /** Keep the effort of the last message, or undefined when its model has none */
    noteEffort: (effort: string | undefined) => (effortInUse = effort),
    /** Note that a message is sent, and give what to call when it ends, with whether an answer came */
    startStep: () => (shared && savesUsage() ? shared.startStep() : async (_isAnswered: boolean) => {}),
    /** Use some choices from now on, without waiting to read them again */
    noteChoices,
    async read(): Promise<View> {
      startSlowReadings()
      calls += 1
      const { now, ...session } = await readSession($, home, limits => (shared && savesUsage() ? shared.choose(limits) : limits))
      if (last && session.model !== last.model) effortInUse = undefined
      if (last && session.path !== last.path) branch = undefined
      last = session
      const percents = wholePercents({ ...session.percents, disk, ...machine })
      for (const key of ['cpu', 'ram'] as const) {
        const percent = percents[key]
        if (percent !== undefined) history[key] = [...history[key], percent].slice(-CHART_LENGTH)
      }
      return {
        ...session,
        ...settings,
        ...choices,
        ...names,
        time: timeIn(now, choices.place && choices.place !== 'off' ? choices.place.timezone : undefined),
        weather,
        hasFontIcons: choices.hasFontIcons ?? hasFont,
        isRemote: isAway,
        history: { ...history },
        effort: effortInUse ?? settings.effort,
        branch,
        percents,
      }
    },
  }
}
