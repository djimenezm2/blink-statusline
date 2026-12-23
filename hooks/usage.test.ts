import type { EngineInterface } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { createReader } from './sources'

const FOLDER = '/usage'
const LOGIN = '/home/ana/.claude.json'
const WEEK = '2026-12-27T08:00:00Z'
const ACCOUNTS = {
  work: { emailAddress: 'work@example.com', organizationUuid: 'org-work' },
  home: { emailAddress: 'home@example.com', organizationUuid: 'org-home' },
}

/** One computer with its files and its clock, where several sessions can be open */
function computer() {
  const files = new Map<string, { text: string; mtimeMs: number }>()
  const reads: string[] = []
  const failing = new Set<string>()
  let choices: object | undefined
  let hasData = true
  let now = Date.parse('2026-12-23T00:00:00Z')

  const put = (path: string, text: string, hoursAgo = 0) => void files.set(path, { text, mtimeMs: now - hoursAgo * 3_600_000 })
  const logIn = (account: object | undefined) => put(LOGIN, JSON.stringify({ oauthAccount: account }))
  const saved = (id: string) => JSON.parse(files.get(`${FOLDER}/${id}.json`)!.text)
  /** Leave the file of a session that is not open here */
  const seed = (id: string, percent: number, account: { emailAddress: string; organizationUuid: string }, secondsAgo: number) =>
    put(`${FOLDER}/${id}.json`, JSON.stringify({
      five_hour_pct: '', five_hour_resets_at: '', seven_day_pct: String(percent), seven_day_resets_at: '1798358400',
      model: 'claude-opus-5-6', session: id, account: account.emailAddress, organization: account.organizationUuid,
      received_at: Math.floor(now / 1000) - secondsAgo, written_at: Math.floor(now / 1000),
    }))

  /** Open a session with the figure Claude Code already has when it starts, if any */
  const open = async (id: string, percent?: number, env: Record<string, string> = {}) => {
    const limitsAt = (value?: number) => (value === undefined ? [] : [{ kind: 'seven_day', percentUsed: value, resetsAt: WEEK }])
    let rateLimits = limitsAt(percent)
    const variables: Record<string, string> = { HOME: '/home/ana', CLAUDE_STATUSLINE_USAGE_DIR: FOLDER, ...env }
    const file = (path: string) => {
      const found = files.get(path)
      if (!found) throw new Error('ENOENT')
      return found
    }
    const engine = {
      session: {
        info: async () => ({ platform: 'linux' }), id: async () => id, model: async () => 'claude-opus-5-6', cwd: async () => '/a',
        usage: async () => ({ rateLimits, startedAt: 0, context: { percent: 10 } }),
      },
      env: { get: async (name: string) => variables[name] },
      clock: { now: async () => now },
      settings: { read: async () => ({}) },
      store: { get: async () => choices },
      process: { run: async () => ({ stdout: '', stderr: '' }), hookEnv: async () => {
        if (!hasData) throw new Error('EACCES')
        return { CLAUDE_PLUGIN_DATA: '/data' }
      } },
      fs: {
        read: async (path: string) => {
          reads.push(path)
          if (failing.delete(path)) throw new Error('EBUSY')
          return file(path).text
        },
        stat: async (path: string) => ({ ...file(path), size: file(path).text.length }),
        remove: async (path: string) => void files.delete(path),
        list: async (folder: string) => [...files].filter(([path]) => path.startsWith(`${folder}/`))
          .map(([path, { text, mtimeMs }]) => ({ name: path.slice(folder.length + 1), kind: 'file', size: text.length, mtimeMs, isLink: false })),
        write: async (path: string, text: string) => put(path, text),
        rename: async (from: string, to: string) => {
          put(to, file(from).text)
          files.delete(from)
        },
      },
    } as unknown as EngineInterface
    const reader = await createReader(engine)
    /** Let some seconds pass and give the weekly percentage on screen at the end */
    const after = async (seconds: number) => {
      let shown: number | undefined
      for (let i = 0; i < seconds; i += 1) {
        now += 1000
        shown = (await reader.read()).percents.sevenDay
        for (let turn = 0; turn < 60; turn += 1) await Promise.resolve()
      }
      return shown
    }
    /** Send a message, whose answer brings a figure, and do something while the answer comes */
    const ask = async (value?: number, meanwhile = async () => {}) => {
      const end = reader.startStep()
      await meanwhile()
      rateLimits = limitsAt(value)
      await end(true)
    }
    /** Send a message that ends without an answer */
    const cancel = () => reader.startStep()(false)
    /** Send a message that fails and still brings a figure, and do something before it fails */
    const fail = async (value: number, meanwhile = async () => {}) => {
      const end = reader.startStep()
      await meanwhile()
      rateLimits = limitsAt(value)
      await end(false)
    }
    return { after, ask, cancel, fail, receive: (value: number) => void (rateLimits = limitsAt(value)) }
  }
  const names = (folder: string) => [...files.keys()].filter(path => path.startsWith(`${folder}/`)).map(path => path.slice(folder.length + 1))
  return { open, logIn, seed, saved, put, reads, names, breakData: () => void (hasData = false), choose: (chosen: object) => void (choices = chosen), failOnce: (path: string) => void failing.add(path) }
}

test('a session without new messages shows the figure another session of its account received', async () => {
  const { open, logIn } = computer()
  logIn(ACCOUNTS.work)
  const [idle, busy] = [await open('idle'), await open('busy')]
  await idle.after(3)
  await busy.after(3)
  await busy.ask(42)
  await busy.after(11)
  expect(await idle.after(12)).toBe(42)
})

test('the newest figure wins, also when it is lower', async () => {
  const { open, logIn, seed } = computer()
  logIn(ACCOUNTS.work)
  seed('older', 90, ACCOUNTS.work, 300)
  seed('newer', 2, ACCOUNTS.work, 30)
  expect(await (await open('idle')).after(12)).toBe(2)
})

test('the figures of another account, or of another organization of the same person, are left out', async () => {
  const { open, logIn, seed } = computer()
  logIn(ACCOUNTS.work)
  seed('mine', 8, ACCOUNTS.work, 300)
  seed('other', 65, ACCOUNTS.home, 5)
  seed('same-email', 70, { ...ACCOUNTS.work, organizationUuid: 'org-club' }, 5)
  expect(await (await open('idle')).after(12)).toBe(8)
})

test('a figure is saved with its account and the time it arrived, which does not move while the session is idle', async () => {
  const { open, logIn, saved } = computer()
  logIn(ACCOUNTS.work)
  const session = await open('one')
  await session.after(3)
  await session.ask(42)
  await session.after(12)
  const first = saved('one')
  expect([first.account, first.organization, first.seven_day_pct, first.seven_day_resets_at]).toEqual(['work@example.com', 'org-work', '42', '1798358400'])
  await session.after(30)
  expect(saved('one').received_at).toBe(first.received_at)
  expect(saved('one').written_at > first.written_at).toBe(true)
})

test('a figure from before the plugin started is saved without an account and is not shown', async () => {
  const { open, logIn, saved } = computer()
  logIn(ACCOUNTS.work)
  const session = await open('one', 65)
  expect(await session.after(12)).toBe(undefined)
  expect([saved('one').seven_day_pct, saved('one').account, saved('one').received_at]).toEqual(['65', '', ''])
  await session.ask(9)
  expect(await session.after(1)).toBe(9)
})

test('a message that ends without an answer does not make an old figure new', async () => {
  const { open, logIn } = computer()
  logIn(ACCOUNTS.work)
  const session = await open('one', 65)
  await session.after(3)
  await session.cancel()
  expect(await session.after(12)).toBe(undefined)
  await session.ask(9)
  expect(await session.after(1)).toBe(9)
})

test('after a restart a session keeps the newer figure it had saved', async () => {
  const { open, logIn, seed, saved } = computer()
  logIn(ACCOUNTS.work)
  seed('one', 42, ACCOUNTS.work, 60)
  const { received_at } = saved('one')
  expect(await (await open('one', 30)).after(12)).toBe(42)
  expect([saved('one').seven_day_pct, saved('one').received_at]).toEqual(['42', received_at])
})

test('a figure that arrives without a message counts for the account in use', async () => {
  const { open, logIn, saved } = computer()
  logIn(ACCOUNTS.work)
  const session = await open('one')
  await session.after(3)
  session.receive(12)
  expect(await session.after(12)).toBe(12)
  expect(saved('one').account).toBe('work@example.com')
})

test('after changing to an account without figures the usage is empty until its first message', async () => {
  const { open, logIn } = computer()
  logIn(ACCOUNTS.home)
  const session = await open('one')
  await session.after(3)
  await session.ask(65)
  expect(await session.after(12)).toBe(65)
  logIn(ACCOUNTS.work)
  expect(await session.after(12)).toBe(undefined)
  await session.ask(8)
  expect(await session.after(1)).toBe(8)
})

test('the answer to a message sent before the account changed counts for neither account', async () => {
  const { open, logIn, saved } = computer()
  logIn(ACCOUNTS.home)
  const session = await open('one')
  await session.after(3)
  await session.ask(66, async () => {
    logIn(ACCOUNTS.work)
    session.receive(66)
    expect(await session.after(12)).toBe(undefined)
  })
  expect(await session.after(12)).toBe(undefined)
  expect(saved('one').account).toBe('')
})

test('an answer that arrives as the account changes is never saved as the one of the new account', async () => {
  const { open, logIn, saved } = computer()
  // The account changes while the answer comes, before the next reading
  logIn(ACCOUNTS.home)
  const during = await open('during')
  await during.after(3)
  await during.ask(66, async () => logIn(ACCOUNTS.work))
  expect(await during.after(12)).toBe(undefined)
  expect(saved('during').account).toBe('')
  // The account changes once the answer came, also before the next reading
  logIn(ACCOUNTS.home)
  const after = await open('after')
  await after.after(3)
  await after.ask(67)
  logIn(ACCOUNTS.work)
  expect(await after.after(12)).toBe(undefined)
  expect(saved('after').account).not.toBe('work@example.com')
})

test('a message that fails as the account changes does not give its figure to the new account', async () => {
  const { open, logIn, saved } = computer()
  logIn(ACCOUNTS.home)
  const session = await open('one')
  await session.after(3)
  await session.fail(100, async () => logIn(ACCOUNTS.work))
  expect(await session.after(12)).toBe(undefined)
  expect(saved('one').account).toBe('')
  // Without a change of account the figure of a message that failed counts
  await session.fail(99)
  expect(await session.after(1)).toBe(99)
})

test('a session with a key or another provider does not show the limits of the plan, not even before its first answer', async () => {
  const { open, logIn, seed } = computer()
  logIn(ACCOUNTS.work)
  seed('plan', 42, ACCOUNTS.work, 5)
  for (const name of ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX'])
    expect(await (await open(name, undefined, { [name]: '1' })).after(12)).toBe(undefined)
  // The key can be set and not used, which the first figure tells
  const plan = await open('unused', undefined, { ANTHROPIC_API_KEY: 'invented' })
  await plan.after(3)
  await plan.ask(43)
  expect(await plan.after(1)).toBe(43)
})

test('a file that could not be read is tried again', async () => {
  const { open, logIn, seed, failOnce } = computer()
  logIn(ACCOUNTS.work)
  seed('closed', 8, ACCOUNTS.work, 60)
  failOnce(`${FOLDER}/closed.json`)
  expect(await (await open('idle')).after(24)).toBe(8)
})

test('a session signed in with a token, or whose answers bring no figure, shows only its own', async () => {
  const { open, logIn, seed } = computer()
  logIn(ACCOUNTS.work)
  seed('plan', 42, ACCOUNTS.work, 5)
  const token = await open('token', 7, { CLAUDE_CODE_OAUTH_TOKEN: 'invented' })
  expect(await token.after(12)).toBe(7)
  await token.ask(9)
  expect(await token.after(12)).toBe(9)
  const key = await open('key')
  await key.after(12)
  await key.ask(undefined)
  expect(await key.after(2)).toBe(undefined)
})

test('the file of the sign-in is read again only when it changed, and never once the saving is off', async () => {
  const { open, logIn, reads, choose } = computer()
  logIn(ACCOUNTS.work)
  const timesRead = () => reads.filter(path => path === LOGIN).length
  choose({ savesUsage: false })
  const off = await open('off', 5)
  await off.ask(6)
  await off.after(30)
  expect(timesRead()).toBe(0)
  choose({})
  const session = await open('with')
  await session.after(60)
  expect(timesRead()).toBe(1)
  logIn(ACCOUNTS.home)
  await session.after(12)
  expect(timesRead()).toBe(2)
})

test('files that cannot be understood or were left long ago are skipped', async () => {
  const { open, logIn, seed, put, saved } = computer()
  logIn(ACCOUNTS.work)
  put(`${FOLDER}/broken.json`, '{"seven_day_pct":')
  put(`${FOLDER}/before.json`, '{"seven_day_pct":"99","session":"before","written_at":1}')
  seed('good', 8, ACCOUNTS.work, 60)
  const [good, now] = [saved('good'), saved('good').written_at]
  put(`${FOLDER}/closed.json`, JSON.stringify({ ...good, seven_day_pct: '77', received_at: now }), 25)
  expect(await (await open('idle')).after(12)).toBe(8)
})

test('without a folder of the person the limits are saved in the one of the plugin, where old files are removed', async () => {
  const { open, logIn, names, put } = computer()
  logIn(ACCOUNTS.work)
  for (const folder of ['/data/usage', FOLDER]) {
    put(`${folder}/old.json`, '{}', 15 * 24)
    put(`${folder}/recent.json`, '{}', 14 * 24)
    put(`${folder}/notes.txt`, '', 90 * 24)
  }
  await (await open('mine', 5, { CLAUDE_STATUSLINE_USAGE_DIR: '' })).after(12)
  expect(names('/data/usage').sort()).toEqual(['mine.json', 'notes.txt', 'recent.json'])
  // Nothing is removed from the folder of the person
  await (await open('other', 5)).after(12)
  expect(names(FOLDER).sort()).toEqual(['notes.txt', 'old.json', 'other.json', 'recent.json'])
})

test('once the saving is off every session shows its own limits and the files are gone', async () => {
  const { open, logIn, names, choose } = computer()
  const OWN = { CLAUDE_STATUSLINE_USAGE_DIR: '' }
  logIn(ACCOUNTS.work)
  const [one, two] = [await open('one', 5, OWN), await open('two', 7, OWN)]
  await one.after(12)
  await two.after(12)
  await one.ask(42)
  await one.after(12)
  expect(await two.after(12)).toBe(42)
  choose({ savesUsage: false })
  await one.after(15)
  expect(await two.after(15)).toBe(7)
  await one.after(15)
  expect(names('/data/usage')).toEqual([])
  choose({ savesUsage: true })
  await one.after(15)
  expect(names('/data/usage')).toEqual(['one.json'])
})

test('the limits that arrived while the saving was off do not count as new once it is on again', async () => {
  const { open, logIn, names, choose, saved } = computer()
  logIn(ACCOUNTS.work)
  const [one, two] = [await open('one', 5), await open('two', 5)]
  await one.after(12)
  await two.after(12)
  choose({ savesUsage: false })
  await one.after(15)
  await two.after(15)
  await one.ask(40)
  await one.after(3600)
  await two.ask(70)
  await two.after(15)
  // The account changes too, and the limits of the one before do not move to it
  logIn(ACCOUNTS.home)
  choose({})
  await one.after(15)
  await two.after(15)
  expect([await one.after(12), await two.after(12)]).toEqual([undefined, undefined])
  expect(names(FOLDER).map(name => saved(name.replace('.json', '')).account)).toEqual(['', ''])
  await two.ask(12)
  await two.after(12)
  expect(await one.after(12)).toBe(12)
})

test('without the data folder of the plugin the session still shows its own limits', async () => {
  const { open, logIn, breakData } = computer()
  logIn(ACCOUNTS.work)
  breakData()
  const session = await open('one', 5, { CLAUDE_STATUSLINE_USAGE_DIR: '' })
  expect(await session.after(12)).toBe(5)
  await session.ask(9)
  expect(await session.after(2)).toBe(9)
})

test('a message that ends after the saving is off leaves nothing for when it is on again', async () => {
  const { open, logIn, choose } = computer()
  logIn(ACCOUNTS.work)
  const session = await open('one', 5)
  await session.after(12)
  // The answer comes a while after the saving is off
  await session.ask(80, async () => {
    choose({ savesUsage: false })
    await session.after(15)
  })
  await session.ask(90)
  await session.after(15)
  logIn(ACCOUNTS.home)
  choose({})
  expect(await session.after(15)).toBe(undefined)
  expect(await (await open('new')).after(12)).toBe(undefined)
})
