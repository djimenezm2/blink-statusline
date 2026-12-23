import type { EngineInterface } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { fitCards } from './cards'
import { COMPANION_WIDTH } from './companion'
import { createSessions, readComputer } from './names'
import { widthOf } from './parts'
import type { Part } from './parts'
import { createReader } from './sources'
import type { View } from '../types'

const VIEW: View = {
  style: 'cards', hasCompanion: true, model: 'Opus 5.6', effort: 'high', isFast: false, isStill: false, path: '~/dev/my-app', seconds: 7800, cost: 12.5,
  branch: null, percents: { context: 31, sevenDay: 88, ram: 53, swap: 19, cpu: 41, disk: 49 }, resets: { sevenDay: 388800 },
  history: { cpu: [22, 52, 92, 41], ram: [40, 47, 58, 53] }, session: 'Payments migration', computer: 'office-desktop',
}
const text = (row: Part[]) => row.map(part => part.text).join('')
const nameReader = (engine: EngineInterface) => {
  const read = createSessions(engine, '/sessions', 'linux')
  return async () => (await read()).session
}
const top = (view: View, width: number) => text(fitCards(view, width, 5)!.rows[0]!)

test('the names of the session and the computer end at the right edge, over the cards', async () => {
  for (const hasCompanion of [true, false]) {
    const fit = fitCards({ ...VIEW, hasCompanion }, 160, 5)!
    expect(text(fit.rows[0]!)).toMatch(/▄ +Payments migration │ office-desktop$/)
    expect(widthOf(fit.rows[0]!) + (hasCompanion ? COMPANION_WIDTH + 1 : 0)).toBe(160)
    expect(fit.rows[0]!.slice(-3).every(part => part.backgroundColor === undefined)).toBe(true)
  }
  expect(top({ ...VIEW, session: undefined }, 160)).toMatch(/▄ +office-desktop$/)
  expect(top({ ...VIEW, computer: undefined }, 160)).toMatch(/▄ +Payments migration$/)
  expect(top({ ...VIEW, session: undefined, computer: undefined }, 160)).toMatch(/^[▄ ]+▄$/)
})

test('a narrower terminal cuts the session, then the computer, then the charts, and hides Blink before the names', async () => {
  const seen: string[] = []
  for (let width = 170; width >= 88; width -= 1) {
    const fit = fitCards(VIEW, width, 5)
    if (!fit) continue
    const row = text(fit.rows[0]!)
    expect(widthOf(fit.rows[0]!) + (fit.hasCompanion ? COMPANION_WIDTH + 1 : 0) <= width).toBe(true)
    const names = /office-desktop$/.test(row) ? (row.includes('Payments migration') ? 'whole' : 'session cut') : /…$/.test(row) ? 'both cut' : 'no names'
    const state = `${names}, ${fit.hasCompanion ? 'Blink' : 'alone'}`
    if (seen.at(-1) !== state) seen.push(state)
  }
  expect(seen).toEqual([
    'whole, Blink', 'session cut, Blink', 'both cut, Blink', 'session cut, Blink', 'both cut, Blink',
    'session cut, alone', 'both cut, alone', 'no names, alone',
  ])
})

test('a name with wide letters is cut by its columns', async () => {
  const isWide = (letter: string) => '支付系统迁移计划𠮷'.includes(letter)
  for (let width = 130; width < 145; width += 1) {
    const row = top({ ...VIEW, session: '支付𠮷系统迁移计划'.repeat(4) }, width)
    expect(row).toMatch(/… │ office-desktop$/)
    expect([...row].reduce((columns, letter) => columns + (isWide(letter) ? 2 : 1), 0) + COMPANION_WIDTH + 1).toBe(width)
  }
})

test('the name of the computer is read in each system, without its domain', async () => {
  const engine = (over: object) => ({ fs: { read: async () => 'my-server.example.com\n' }, env: { get: async () => 'OFFICE-PC' }, process: { run: async () => ({ stdout: 'Anas-MacBook.local\n' }) }, ...over }) as unknown as EngineInterface
  expect(await readComputer(engine({}), 'linux')).toBe('my-server')
  expect(await readComputer(engine({}), 'windows')).toBe('OFFICE-PC')
  expect(await readComputer(engine({}), 'macos')).toBe('Anas-MacBook')
  expect(await readComputer(engine({ fs: { read: async () => '\n' } }), 'linux')).toBe(undefined)
})

test('the name of the session is found among the open ones, follows its changes and reads only what changed', async () => {
  const files = new Map<string, { text: string; mtimeMs: number }>()
  const reads: string[] = []
  let id = 'one'
  let hasFolder = false
  const put = (name: string, sessionId: string, title: string | undefined, mtimeMs: number) => void files.set(name, { text: JSON.stringify({ sessionId, name: title }), mtimeMs })
  const file = (path: string) => {
    const found = files.get(path.replace('/sessions/', ''))
    if (!found) throw new Error('ENOENT')
    return found
  }
  const engine = {
    session: { id: async () => id },
    fs: {
      list: async () => {
        if (!hasFolder) throw new Error('ENOENT')
        return [...files].map(([name, { mtimeMs }]) => ({ name, mtimeMs }))
      },
      read: async (path: string) => (reads.push(path), file(path).text),
    },
  } as unknown as EngineInterface
  const read = nameReader(engine)

  await expect(read()).rejects.toThrow()
  hasFolder = true
  expect(await read()).toBe(undefined)
  put('10.json', 'one', 'Closed long ago', 1)
  put('11.json', 'one', 'Payments', 5)
  put('12.json', 'other', 'Invoices', 9)
  put('11.secret.key', 'one', 'Never read', 9)
  files.set('13.json', { text: '{"sess', mtimeMs: 9 })
  expect(await read()).toBe('Payments')
  expect(reads.some(path => path.endsWith('.key'))).toBe(false)

  files.delete('13.json')
  reads.length = 0
  expect(await read()).toBe('Payments')
  expect(reads).toEqual([])
  put('11.json', 'one', 'Pay\u001bments\u202e 2', 10)
  expect(await read()).toBe('Payments 2')
  expect(reads).toEqual(['/sessions/11.json'])

  // A file read while it is written keeps the name, and is read again
  files.set('11.json', { text: '{"sess', mtimeMs: 10.5 })
  expect(await read()).toBe('Payments 2')
  put('11.json', 'one', 'Payments 3', 10.5)
  expect(await read()).toBe('Payments 3')

  // The same window can go on with another conversation
  id = 'two'
  put('11.json', 'two', undefined, 11)
  expect(await read()).toBe(undefined)
  put('11.json', 'two', 'Taxes', 12)
  expect(await read()).toBe('Taxes')
})

test('a conversation resumed after its window crashed takes the name of the new window', async () => {
  const files = new Map([['10.json', { sessionId: 'one', name: 'Old', mtimeMs: 1 }]])
  const engine = {
    session: { id: async () => 'one' },
    fs: {
      list: async () => [...files].map(([name, { mtimeMs }]) => ({ name, mtimeMs })),
      read: async (path: string) => JSON.stringify(files.get(path.replace('/sessions/', ''))),
    },
  } as unknown as EngineInterface
  const read = nameReader(engine)
  expect(await read()).toBe('Old')
  files.set('20.json', { sessionId: 'one', name: 'New', mtimeMs: 5 })
  expect(await read()).toBe('New')
})

test('a window that resumes a conversation left by a crashed one takes its own name, also when its file changes later', async () => {
  const files = new Map([['10.json', { sessionId: 'two', name: 'Old', mtimeMs: 1 }], ['20.json', { sessionId: 'one', name: 'First', mtimeMs: 5 }]])
  let id = 'one'
  const engine = {
    session: { id: async () => id },
    fs: {
      list: async () => [...files].map(([name, { mtimeMs }]) => ({ name, mtimeMs })),
      read: async (path: string) => JSON.stringify(files.get(path.replace('/sessions/', ''))),
    },
  } as unknown as EngineInterface
  const read = nameReader(engine)
  expect(await read()).toBe('First')
  id = 'two'
  expect(await read()).toBe('Old')
  files.set('20.json', { sessionId: 'two', name: 'Second', mtimeMs: 6 })
  expect(await read()).toBe('Second')
})

test('files that do not tell their session are read again only when they change', async () => {
  let reads = 0
  const engine = {
    session: { id: async () => 'one' },
    fs: { list: async () => [{ name: '1.json', mtimeMs: 1 }, { name: '2.json', mtimeMs: 1 }], read: async () => (reads += 1, '{"renamed":"one"}') },
  } as unknown as EngineInterface
  const read = nameReader(engine)
  for (let i = 0; i < 5; i += 1) expect(await read()).toBe(undefined)
  expect(reads).toBe(2)
})

test('both names stay whichever is read first', async () => {
  for (const slow of ['/proc/sys/kernel/hostname', '/home/ana/.claude/sessions/1.json']) {
    const engine = {
      session: { info: async () => ({ platform: 'linux' }), id: async () => 'one', model: async () => 'claude-opus-5-6', cwd: async () => '/a', usage: async () => ({ rateLimits: [], startedAt: 0, context: {} }) },
      env: { get: async (name: string) => (name === 'HOME' ? '/home/ana' : undefined) }, clock: { now: async () => 1000 }, settings: { read: async () => ({}) },
      store: { get: async () => undefined }, process: { run: async () => ({ stdout: '' }) },
      fs: {
        list: async () => [{ name: '1.json', mtimeMs: 1 }], stat: async () => ({ mtimeMs: 1 }),
        read: async (path: string) => {
          if (path === slow) for (let i = 0; i < 50; i += 1) await Promise.resolve()
          return path.endsWith('hostname') ? 'office\n' : path.endsWith('1.json') ? '{"sessionId":"one","name":"Taxes"}' : ''
        },
      },
    } as unknown as EngineInterface
    const reader = await createReader(engine)
    await reader.read()
    for (let i = 0; i < 100; i += 1) await Promise.resolve()
    const { session, computer } = await reader.read()
    expect([session, computer]).toEqual(['Taxes', 'office'])
  }
})

/** The files of some open sessions, with the processes that still run and what the computer was asked */
function openSessions(files: Record<string, object>, running: Record<number, string>) {
  const asked: string[] = []
  const engine = {
    session: { id: async () => 'mine' },
    process: {
      run: async ([command]: string[]) => {
        asked.push(command!)
        const pids = Object.keys(running)
        return { stdout: command === 'ps' ? pids.map(pid => `  ${pid}\n`).join('') : pids.map(pid => `"claude.exe","${pid}","Console","1","90,000 K"\r\n`).join('') }
      },
    },
    fs: {
      list: async () => Object.keys(files).map(name => ({ name, mtimeMs: 1 })),
      read: async (path: string) => {
        asked.push(path)
        const pid = Number(path.match(/^\/proc\/(\d+)\/stat$/)?.[1])
        if (!pid) return JSON.stringify(files[path.replace('/sessions/', '')])
        if (!running[pid]) throw new Error('ENOENT')
        return `${pid} (a (b) c) S ${'0 '.repeat(18)}${running[pid]} 0 0\n`
      },
    },
  } as unknown as EngineInterface
  return { engine, asked }
}
const waits = (sessionId: string, pid: number, since: number, more: object = {}) =>
  ({ sessionId, pid, procStart: '77', cwd: '/home/ana/dev/shop', name: sessionId, status: 'waiting', waitingFor: 'permission prompt', statusUpdatedAt: since, ...more })

test('the other sessions that wait are found, the oldest first, and not the ones that closed, work, ended or show a menu', async () => {
  const files = {
    '1.json': waits('mine', 1, 10), '2.json': waits('Taxes', 2, 50), '3.json': waits('Invoices', 3, 30), '4.json': waits('Closed', 4, 20),
    '5.json': waits('Another program took its number', 5, 20), '6.json': waits('Works', 6, 20, { status: 'busy' }), '7.json': waits('Ended', 7, 20, { status: 'idle' }),
    '8.json': waits('Menu', 8, 20, { waitingFor: 'dialog open' }), '9.json': waits('nameless', 9, 60, { name: undefined, waitingFor: 'input needed' }),
  }
  const { engine } = openSessions(files, { 1: '77', 2: '77', 3: '77', 5: '99', 6: '77', 7: '77', 8: '77', 9: '77' })
  expect(await createSessions(engine, '/sessions', 'linux')()).toEqual({ session: 'mine', waiting: { names: ['Invoices', 'Taxes', 'shop'], since: 30 } })
})

test('the open sessions are found on macOS and Windows, and no process is looked for while nobody waits', async () => {
  for (const [platform, command] of [['macos', 'ps'], ['windows', 'tasklist']] as const) {
    const { engine, asked } = openSessions({ '2.json': waits('Taxes', 2, 50, { procStart: undefined }), '22.json': waits('Closed', 22, 20) }, { 2: 'x' })
    expect((await createSessions(engine, '/sessions', platform)()).waiting).toEqual({ names: ['Taxes'], since: 50 })
    expect(asked.includes(command)).toBe(true)
    const quiet = openSessions({ '2.json': waits('Taxes', 2, 50, { status: 'idle' }) }, { 2: 'x' })
    expect((await createSessions(quiet.engine, '/sessions', platform)()).waiting).toBe(undefined)
    expect(quiet.asked).toEqual(['/sessions/2.json'])
  }
})

test('the processes are not looked for again on every reading while the same sessions wait', async () => {
  const files: Record<string, object> = { '2.json': waits('Taxes', 2, 50) }
  const running: Record<number, string> = { 2: '77', 3: '77' }
  const { engine, asked } = openSessions(files, running)
  const read = createSessions(engine, '/sessions', 'macos')
  for (let i = 0; i < 6; i += 1) expect((await read()).waiting?.names).toEqual(['Taxes'])
  expect(asked.filter(one => one === 'ps').length).toBe(1)
  // Another session that waits is looked for at once, and one that closed is noticed later
  files['3.json'] = waits('Invoices', 3, 60)
  expect((await read()).waiting?.names).toEqual(['Taxes', 'Invoices'])
  delete running[2]
  for (let i = 0; i < 6; i += 1) await read()
  expect((await read()).waiting?.names).toEqual(['Invoices'])
})

test('the sessions that wait are named under the names, at the right edge', async () => {
  const said = (names: string[], width = 170, more: Partial<View> = {}) => {
    const { rows, hasCompanion } = fitCards({ ...VIEW, ...more, waiting: { names, seconds: 200 } }, width, 4)!
    const said = text(rows[1]!).split(/ {2,}/).at(-1)
    const widths = rows.map(row => widthOf(row) + (hasCompanion ? COMPANION_WIDTH + 1 : 0))
    // The notice ends at the edge, and without it nothing goes over
    if (/need/.test(said!)) expect(widths).toEqual(Array(4).fill(width))
    else expect(Math.max(...widths) <= width).toBe(true)
    return said
  }
  expect(said(['Taxes'])).toBe('Taxes needs you, waiting 3m')
  expect(said(['Taxes', 'Invoices'])).toBe('Taxes and Invoices need you, waiting 3m')
  expect(said(['Taxes', 'Invoices', 'Shop', 'Site'])).toBe('Taxes, Invoices and 2 more need you, waiting 3m')
  expect(said(['Taxes'], 170, { session: undefined, computer: undefined })).toBe('Taxes needs you, waiting 3m')
  // With less room it says less, and never goes over the edge
  const ways = Array.from({ length: 80 }, (_, i) => said(['Taxes', 'Invoices', 'Shop'], 175 - i)).filter((way, i, all) => /need/.test(way!) && all.indexOf(way) === i)
  expect(ways).toEqual(['Taxes, Invoices and 1 more need you, waiting 3m', 'Taxes and 2 more need you, waiting 3m', 'Taxes and 2 more need you', '3 sessions need you'])
  // A long name is cut, and it is never changed for a number when only one waits
  const long = Array.from({ length: 80 }, (_, i) => said(['Review the invoices of June'], 175 - i)).filter(way => /need/.test(way!))
  expect(long[0]).toBe('Review the invoices of June needs you, waiting 3m')
  expect(long.includes('Review the inv… needs you')).toBe(true)
  expect(long.every(way => /^Revie/.test(way!))).toBe(true)
})
