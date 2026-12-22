import { expect, test } from 'claude-code/testing'

import { bar, cardBar, lowBar, stackedBar, uprightBar } from './bars'
import { figureRow, FRAME_MS, FRAMES, ROWS, textRow } from './greeting'
import { layout, shortTime } from './layout'
import { busyBetween, parseDisk, parseMacos, parseMemory, parseTicks, takeReadings } from './machine'
import { createFollower, slide } from './motion'
import { joined, widthOf } from './parts'
import type { Part } from './parts'
import { folderName, modelName, parseGit, savedEffort, shortPath } from './session'
import { createReader } from './sources'
import type { Percents, View } from '../types'

const PERCENTS = { context: 42, fiveHour: 61, sevenDay: 80, ram: 23, swap: 0, cpu: 45, disk: 49 }
const VIEW: View = {
  style: 'original', hasCompanion: true,
  model: 'Opus 5.6', effort: 'high', isFast: false, isStill: false, folder: 'app', path: '~/dev/app', seconds: 7800, cost: 12.5,
  percents: PERCENTS, resets: { fiveHour: 7230, sevenDay: 400000 },
}
const BRANCH = { name: 'feature/a-rather-long-branch-name', staged: 1200, modified: 3, untracked: 27000 }
const text = (row: Part[]) => row.map(part => part.text).join('')

test('no row is wider than the terminal and no form has too many rows', async () => {
  const { fiveHour, sevenDay, ...none } = PERCENTS
  const limits: Percents[] = [PERCENTS, { ...none, sevenDay }, none]
  for (let width = 40; width <= 220; width += 12)
    for (const maxRows of [2, 3, 5])
      for (const percents of limits)
        for (const folder of ['app', 'a-project-with-a-rather-long-name-to-cut-somewhere/deep'])
          for (const branch of [undefined, BRANCH]) {
            const rows = layout({ ...VIEW, percents, folder, branch }, width, maxRows)
            expect(rows.length <= maxRows).toBe(true)
            if (width >= 64 || !branch) expect(Math.max(...rows.map(widthOf)) <= width).toBe(true)
          }
})

test('a wide terminal gets two rows with aligned separators', async () => {
  const rows = layout(VIEW, 200, 5).map(text)
  const places = rows.map(row => row.split('│').slice(0, -1).map(cell => widthOf([{ text: cell }])))
  expect(rows.length).toBe(2)
  expect(places[0]).toEqual(places[1])
  expect(rows[0]).toMatch(/2h10m .*📁 app$/)
  expect(rows[1]).toContain('$12.50')
})

test('figures Claude Code does not have yet are left out', async () => {
  const rows = layout({ ...VIEW, percents: { ram: 23 } }, 200, 5).map(text)
  expect(rows.join('')).toContain('ctx —')
  expect(rows.join('')).not.toContain('5h')
  expect(rows.join('')).not.toContain('cpu')
})

test('every lying bar is as long as its percentage, to the nearest half cell', async () => {
  for (const length of [6, 8, 10, 12, 16])
    for (let percent = 0; percent <= 100; percent += 1) {
      const drawings = [bar(percent, length), cardBar(percent, length, 'upper', false, '#262626'), cardBar(percent, length, 'lower', false, '#262626')]
      for (const drawing of drawings) {
        const [whole, half, free] = drawing.map(part => part.text.length)
        expect(whole! + half! + free!).toBe(length)
        expect(Math.abs(whole! + half! / 2 - (percent / 100) * length) <= 0.25 + 1e-9).toBe(true)
      }
    }
  const cells = (percent: number) => bar(percent, 12).map(part => part.text.length)
  expect([0, 1, 5, 10, 95, 97, 99, 100].map(cells)).toEqual([[0, 0, 12], [0, 0, 12], [0, 1, 11], [1, 0, 11], [11, 1, 0], [11, 1, 0], [12, 0, 0], [12, 0, 0]])
})

test('every upright bar is as tall as its percentage, to the nearest step', async () => {
  const heights = ' ▁▂▃▄▅▆▇█'
  for (let percent = 0; percent <= 100; percent += 1)
    for (const [draw, steps] of [[uprightBar, 8], [lowBar, 6]] as const)
      expect(Math.abs(heights.indexOf(text(draw(percent))) - (percent / 100) * steps) <= 0.5 + 1e-9).toBe(true)
  expect([0, 1, 50, 100].map(percent => text(stackedBar(percent))).join('')).toBe('▁▁▃▆')
})

test('bars on neighboring rows never touch', async () => {
  for (let percent = 0; percent <= 100; percent += 1) {
    const [part] = stackedBar(percent)
    expect('▁▂▃▄▅▆'.includes(part!.text)).toBe(true)
    expect(part!.backgroundColor).toBe(undefined)
  }
  for (const width of [152, 101, 80, 54]) {
    const rows = layout(VIEW, width, 5).map(row => row.flatMap(part => [...part.text].map(() => part.backgroundColor)))
    rows.slice(1).forEach((row, i) => row.forEach((color, x) => expect(Boolean(color && rows[i]![x])).toBe(false)))
  }
})

test('the machine is read on Linux and in Git Bash', async () => {
  expect(parseMemory('MemTotal: 1000 kB\nMemFree: 100 kB\nMemAvailable: 750 kB\nSwapTotal: 200 kB\nSwapFree: 150 kB\n')).toEqual({ ram: 25, swap: 25 })
  expect(parseMemory('MemTotal:  1000 kB\r\nMemFree:  400 kB\r\nSwapTotal: 0 kB\r\n')).toEqual({ ram: 60, swap: 0 })
  expect(busyBetween(parseTicks('cpu  10 0 10 80 0 0 0 0 0 0\ncpu0 1'), parseTicks('cpu  40 0 30 130 0 0 0 0 0 0'))).toBe(50)
  expect(parseDisk('Filesystem 1024-blocks Used Available Capacity Mounted on\nC:/Program Files/Git 100 37 63 37% /\n')).toBe(37)
})

test('the machine is read on macOS', async () => {
  const output = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages wired down:                        100000.
Pages purgeable:                          20000.
Anonymous pages:                         320000.
Pages occupied by compressor:            124288.
hw.memsize: 17179869184
hw.ncpu: 8
vm.swapusage: total = 2048.00M  used = 512.00M  free = 1536.00M  (encrypted)
 100.0
  50.5
   9.5
`
  const read = parseMacos(output)
  expect([read.ram, read.swap, read.cpu].map(Math.round)).toEqual([50, 25, 20])
})

test('the branch, the model and the folder are written for a person', async () => {
  expect(parseGit('## main...origin/main [ahead 1]\nM  a\n M b\n?? c\n')).toEqual({ name: 'main', staged: 1, modified: 1, untracked: 1 })
  expect(parseGit('## No commits yet on main\n')?.name).toBe('main')
  expect(parseGit('')).toBe(undefined)
  expect(['claude-opus-5-6', 'claude-haiku-5-5-20260801', 'claude-opus-5-6[1m]', 'other'].map(modelName)).toEqual(['Opus 5.6', 'Haiku 5.5', 'Opus 5.6', 'other'])
  expect(folderName('C:\\work\\app\\src', 'C:\\work\\app')).toBe('app/src')
  expect(folderName('/', '/')).toBe('/')
  expect(shortPath('/home/ana/dev/app/src', '/home/ana')).toBe('~/dev/app/src')
  expect(shortPath('C:\\Users\\Ana\\app', 'C:\\Users\\Ana')).toBe('~/app')
  expect([['/home/ana', '/home/ana'], ['/home/anabel/x', '/home/ana'], ['/srv/x', undefined], ['/', '/root']].map(([cwd, home]) => shortPath(cwd!, home))).toEqual(['~', '/home/anabel/x', '/srv/x', '/'])
})

test('bars fill from empty and reach their value step by step', async () => {
  let shown: Percents = {}
  const steps: number[] = []
  while (shown.sevenDay !== 80 && steps.length < 40) {
    shown = slide(shown, PERCENTS)
    steps.push(shown.sevenDay!)
  }
  expect(steps).toEqual([...steps].sort((a, b) => a - b))
  expect(steps.length > 5).toBe(true)
  expect(shown).toEqual(PERCENTS)
})

test('the folder is known while the greeting plays, and the bars wait empty until it ends', async () => {
  let isGreeting = true
  const ticks: (() => void)[] = []
  const shown: View[] = []
  const follower = createFollower(() => isGreeting)
  follower.start((_, tick) => (ticks.push(tick), { cancel: () => {} }), async () => VIEW, view => void shown.push(view))
  await new Promise<void>(resolve => resolve())
  await new Promise<void>(resolve => resolve())
  const draw = ticks[1]!
  draw()
  draw()
  expect(shown.length).toBe(1)
  expect([shown[0]!.path, shown[0]!.percents.sevenDay]).toEqual(['~/dev/app', 0])
  isGreeting = false
  draw()
  expect(shown[1]!.percents.sevenDay).toBe(32)
})

test('the processor and the memory of the cards change at once, together with their charts', async () => {
  const ticks: (() => void)[] = []
  const shown: View[] = []
  createFollower(() => false).start((_, tick) => (ticks.push(tick), { cancel: () => {} }), async () => ({ ...VIEW, style: 'cards' }), view => void shown.push(view))
  await new Promise<void>(resolve => resolve())
  await new Promise<void>(resolve => resolve())
  ticks[1]!()
  const { cpu, ram, disk } = shown[0]!.percents
  expect([cpu, ram]).toEqual([45, 23])
  expect(disk! < 49).toBe(true)
})

test('the effort is known from the settings before the first message', async () => {
  const settings = { effortLevel: 'low', modelSettings: { 'claude-opus-5-6': { effortLevel: 'high' } } }
  expect(savedEffort(settings, 'claude-opus-5-6[1m]')).toBe('high')
  expect(savedEffort(settings, 'claude-sonnet-5-6')).toBe(undefined)
  expect(savedEffort({}, 'claude-opus-5-6')).toBe(undefined)
})

test('the open command is read by whole readings, however its text is cut', async () => {
  const { readings, rest } = takeReadings('one\r\n==\r\ntwo\n==\nthr')
  expect(readings).toEqual(['one', 'two'])
  expect(takeReadings(`${rest}ee\n==\n`)).toEqual({ readings: ['three'], rest: '' })
})

test('a row keeps its text when its pieces are joined', async () => {
  for (const row of layout({ ...VIEW, branch: BRANCH }, 156, 5)) {
    expect(text(joined(row))).toBe(text(row))
    expect(joined(row).length < row.length).toBe(true)
  }
})

/** Make a stand-in for Claude Code on Linux whose model, folder and Git answers the test can change */
function fakeEngine(state: { model: string; cwd: string; git: () => Promise<{ stdout: string; stderr?: string }> }) {
  const engine = {
    session: {
      info: async () => ({ platform: 'linux' }),
      usage: async () => ({ rateLimits: [], startedAt: 0, context: { percent: 10 } }),
      id: async () => 'one', model: async () => state.model, cwd: async () => state.cwd, root: async () => state.cwd,
    },
    clock: { now: async () => 1000 },
    env: { get: async () => undefined },
    settings: { read: async () => ({}) },
    store: { get: async () => undefined },
    fs: { read: async () => '' },
    process: { run: (argv: string[]) => (argv[0] === 'git' ? state.git() : Promise.resolve({ stdout: '' })) },
  }
  return engine as unknown as Parameters<typeof createReader>[0]
}

test('the effort of a message is not kept for another model', async () => {
  const state = { model: 'claude-opus-5-6', cwd: '/a', git: async () => ({ stdout: '' }) }
  const reader = await createReader(fakeEngine(state))
  await reader.read()
  reader.noteEffort('high')
  expect((await reader.read()).effort).toBe('high')
  state.model = 'claude-haiku-5-5'
  expect((await reader.read()).effort).toBe(undefined)
  reader.noteEffort('high')
  reader.noteEffort(undefined)
  expect((await reader.read()).effort).toBe(undefined)
})

test('the first figures keep the reduced motion known at the start of the session', async () => {
  const engine = fakeEngine({ model: 'claude-opus-5-6', cwd: '/a', git: async () => ({ stdout: '' }) })
  engine.settings.read = () => new Promise(() => {})
  expect((await (await createReader(engine, true)).read()).isStill).toBe(true)
})

test('the branch of a folder is not shown beside another folder', async () => {
  const state = { model: 'claude-opus-5-6', cwd: '/a', git: async () => ({ stdout: '## main\n' }) }
  const reader = await createReader(fakeEngine(state))
  await reader.read()
  expect((await reader.read()).branch?.name).toBe('main')
  state.cwd = '/b'
  state.git = () => Promise.reject(new Error('timed out'))
  expect((await reader.read()).branch).toBe(undefined)
})

test('a folder outside a repository is told apart from one not read yet', async () => {
  let answer = (_: { stdout: string; stderr: string }) => {}
  const git = () => new Promise<{ stdout: string; stderr: string }>(resolve => (answer = resolve))
  const reader = await createReader(fakeEngine({ model: 'claude-opus-5-6', cwd: '/a', git }))
  expect((await reader.read()).branch).toBe(undefined)
  answer({ stdout: '', stderr: 'fatal: not a git repository' })
  await reader.read()
  expect((await reader.read()).branch).toBe(null)
})

test('a folder Git cannot read is not taken for one outside a repository', async () => {
  const branchAfter = async (stderr: string) => {
    const git = async () => ({ stdout: '', stderr, exitCode: 128 })
    const reader = await createReader(fakeEngine({ model: 'claude-opus-5-6', cwd: '/a', git }))
    await reader.read()
    return (await reader.read()).branch
  }
  expect(await branchAfter('fatal: not a git repository (or any of the parent directories): .git')).toBe(null)
  expect(await branchAfter("fatal: detected dubious ownership in repository at '/a'")).toBe(undefined)
})

test('a folder that does not fit takes a first row of its own and the bars keep their length', async () => {
  const forms = new Set<number>()
  for (let length = 5; length <= 90; length += 5) {
    const view = { ...VIEW, branch: BRANCH, folder: 'a'.repeat(length) }
    const rows = layout(view, 150, 5).map(text)
    forms.add(rows.length)
    expect(rows.slice(-2).map(row => row.split('▆').length - 1)).toEqual([12, 28])
    expect(rows[0]!).toContain(view.folder)
  }
  expect([...forms]).toEqual([2, 3])
})

test('the greeting writes the installed version letter by letter after the title', async () => {
  const title = (frame: number) => text(textRow(frame, 1, '1.0.1'))
  expect(title(FRAMES - 1)).toBe('Status Line v1.0.1')
  expect([6, 7, 8, 9].map(title)).toEqual(['Stat▌', 'Status L▌', 'Status Line ▌', 'Status Line v1.0▌'])
  expect(text(textRow(FRAMES - 1, 1, ''))).toBe('Status Line')
})

test('the greeting lasts three seconds', async () => {
  expect(FRAMES * FRAME_MS).toBe(3000)
})

test('every row of the mascot keeps its width in every frame of the greeting', async () => {
  for (let frame = 0; frame < FRAMES; frame += 1)
    for (let row = 0; row < ROWS; row += 1) expect(widthOf(figureRow(frame, row))).toBe(14)
})

test('the usage file tells when each plan limit starts over, and leaves it empty without that limit', async () => {
  const saved = async (rateLimits: object[]) => {
    let written = ''
    const engine = fakeEngine({ model: 'claude-opus-5-6', cwd: '/a', git: async () => ({ stdout: '' }) })
    Object.assign(engine.env, { get: async (name: string) => (name === 'CLAUDE_STATUSLINE_USAGE_DIR' ? '/usage' : undefined) })
    Object.assign(engine.session, { usage: async () => ({ rateLimits, startedAt: 0, context: { percent: 10 } }) })
    Object.assign(engine.fs, { write: async (_: string, text: string) => void (written = text), rename: async () => {} })
    const reader = await createReader(engine)
    for (let i = 0; i < 5; i += 1) await reader.read()
    return JSON.parse(written)
  }
  const sevenDay = { kind: 'seven_day', percentUsed: 80, resetsAt: '2026-12-27T08:00:00Z' }
  const both = await saved([{ kind: 'five_hour', percentUsed: 55, resetsAt: '2026-12-22T20:30:00Z' }, sevenDay])
  expect([both.five_hour_resets_at, both.seven_day_resets_at]).toEqual(['1797971400', '1798358400'])
  expect((await saved([sevenDay])).five_hour_resets_at).toBe('')
})

test('the last minute before a limit starts over is written as less than one', async () => {
  expect([0, 59, 60, 7200, 388800].map(shortTime)).toEqual(['<1m', '<1m', '1m', '2h0m', '4d12h'])
  const rows = layout({ ...VIEW, resets: { fiveHour: 30, sevenDay: 20 } }, 200, 5).map(text).join('')
  expect(rows.split('↻ <1m').length).toBe(3)
})
