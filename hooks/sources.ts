import type { EngineInterface } from 'claude-code'

import { CHART_LENGTH } from './bars'
import {
  busyBetween, MACHINE_COMMANDS, parseDisk, parseMacos, parseMemory, parseTicks, takeReadings,
} from './machine'
import type { Ticks } from './machine'
import { folderName, modelName, parseGit, savedEffort, shortPath } from './session'
import { choicesFrom, DEFAULTS } from './styles'
import type { Choices, Percents, View } from '../types'

type Machine = Pick<Percents, 'ram' | 'swap' | 'cpu' | 'disk'>
type Settings = Pick<View, 'effort' | 'isFast' | 'isStill'>

let ticks: Ticks | undefined

/** Drop the seconds of a time that is shown in minutes */
const wholeMinutes = (seconds: number) => (seconds < 60 ? Math.floor(seconds) : Math.floor(seconds / 60) * 60)

/** Find a plan limit by its kind, or undefined when Claude Code does not send it */
const limitOf = (usage: Awaited<ReturnType<EngineInterface['session']['usage']>>, kind: string) =>
  usage.rateLimits.find(one => one.kind === kind)

/** Read the figures Claude Code already has about the session */
async function readSession($: EngineInterface, home: string | undefined) {
  const [usage, id, cwd, root, now] = await Promise.all([
    $.session.usage(), $.session.model(), $.session.cwd(), $.session.root(), $.clock.now(),
  ])
  const left = (kind: string) => {
    const resetsAt = limitOf(usage, kind)?.resetsAt
    return resetsAt ? wholeMinutes((Date.parse(resetsAt) - now) / 1000) : undefined
  }
  return {
    model: modelName(id),
    folder: folderName(cwd, root),
    path: shortPath(cwd, home),
    seconds: wholeMinutes((now - usage.startedAt) / 1000),
    cost: usage.cost?.usd ?? 0,
    percents: {
      context: usage.context.percent,
      fiveHour: limitOf(usage, 'five_hour')?.percentUsed,
      sevenDay: limitOf(usage, 'seven_day')?.percentUsed,
    },
    resets: { fiveHour: left('five_hour'), sevenDay: left('seven_day') },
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

/**
 * Save the plan limits for other tools in one file per session of the given folder
 *
 *     {"five_hour_pct":"55","five_hour_resets_at":"1797971400","seven_day_pct":"80",
 *      "seven_day_resets_at":"1798358400","model":"claude-opus-5-6","session":"a92361c3","written_at":1797960772}
 */
async function saveUsage($: EngineInterface, folder: string): Promise<void> {
  const [usage, session, model, now] = await Promise.all([
    $.session.usage(), $.session.id(), $.session.model(), $.clock.now(),
  ])
  const whole = (value: number | undefined) => (value === undefined ? '' : String(Math.round(value)))
  const resetOf = (kind: string) => {
    const resetsAt = limitOf(usage, kind)?.resetsAt
    return resetsAt ? whole(Date.parse(resetsAt) / 1000) : ''
  }
  const text = JSON.stringify({
    five_hour_pct: whole(limitOf(usage, 'five_hour')?.percentUsed),
    five_hour_resets_at: resetOf('five_hour'),
    seven_day_pct: whole(limitOf(usage, 'seven_day')?.percentUsed),
    seven_day_resets_at: resetOf('seven_day'),
    model,
    session,
    written_at: Math.floor(now / 1000),
  })
  // The file is written under another name and then renamed, so it always appears whole
  await $.fs.write(`${folder}/${session}.json.tmp`, `${text}\n`)
  await $.fs.rename(`${folder}/${session}.json.tmp`, `${folder}/${session}.json`)
}

/** Read the choices saved for every session of the computer */
export async function readChoices($: EngineInterface): Promise<Choices> {
  return choicesFrom(await $.store.get('choices'))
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
  const [{ platform }, usageFolder, unixHome, windowsHome] = await Promise.all([
    $.session.info(), $.env.get('CLAUDE_STATUSLINE_USAGE_DIR'), $.env.get('HOME'), $.env.get('USERPROFILE'),
  ])
  const home = (platform === 'windows' ? windowsHome : unixHome) ?? unixHome
  const history: NonNullable<View['history']> = { cpu: [], ram: [] }
  let choices = await readChoices($).catch(() => DEFAULTS)
  const running = new Set<string>()
  let calls = 0
  let last: { model: string; folder: string } | undefined
  let effortInUse: string | undefined
  let settings: Settings = { isFast: false, isStill }
  let branch: View['branch']
  let machine: Machine = {}
  let disk: number | undefined

  const apart = (name: string, everyCalls: number, start: () => Promise<unknown>) => {
    if (calls % everyCalls !== 0 || running.has(name)) return
    running.add(name)
    void start().catch(() => {}).finally(() => running.delete(name))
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
    apart('choices', 3, async () => (choices = await readChoices($)))
    apart('branch', 5, async () => (branch = await readBranch($)))
    apart('settings', 5, async () => {
      const read = await readSettings($)
      // A level chosen after the last message counts from now on
      if (read.effort !== settings.effort) effortInUse = undefined
      settings = read
    })
    if (usageFolder) apart('usage', 10, () => saveUsage($, usageFolder))
  }

  return {
    /** Keep the effort of the last message, or undefined when its model has none */
    noteEffort: (effort: string | undefined) => (effortInUse = effort),
    /** Use some choices from now on, without waiting to read them again */
    noteChoices: (chosen: Choices) => (choices = chosen),
    async read(): Promise<View> {
      startSlowReadings()
      calls += 1
      const session = await readSession($, home)
      if (last && session.model !== last.model) effortInUse = undefined
      if (last && session.folder !== last.folder) branch = undefined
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
        history: { ...history },
        effort: effortInUse ?? settings.effort,
        branch,
        percents,
      }
    },
  }
}
