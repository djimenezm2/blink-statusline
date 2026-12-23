import type { EngineInterface } from 'claude-code'

import type { Percents, View } from '../types'

type SessionUsage = Awaited<ReturnType<EngineInterface['session']['usage']>>

/** The percentages used of the plan limits and the seconds since 1970 when each one starts over */
export type Limits = { percents: Pick<Percents, 'fiveHour' | 'sevenDay'>; resetsAt: View['resets'] }

/** Who is signed in, where one person can belong to several organizations and each one has its own limits */
type Account = { email: string; organization: string }

/** Some plan limits, the account they belong to and the second since 1970 when they arrived */
type Report = { limits: Limits; account: Account; receivedAt: number }

const NO_LIMITS: Limits = { percents: {}, resetsAt: {} }

/** Where the files of the sessions are, and whether the folder belongs to this plugin */
type Folder = { path: string; isOwn: boolean }

/** How long the file of a closed session still counts */
const RECENT_MS = 24 * 60 * 60 * 1000
/** How long it is kept in the folder of this plugin */
const KEPT_MS = 15 * 24 * 60 * 60 * 1000

/** Tell where the plan limits are saved, which is the data folder of this plugin unless the person chose another */
export async function usageFolder($: EngineInterface): Promise<Folder> {
  const chosen = await $.env.get('CLAUDE_STATUSLINE_USAGE_DIR')
  if (chosen) return { path: chosen, isOwn: false }
  return { path: `${(await $.process.hookEnv()).CLAUDE_PLUGIN_DATA}/usage`, isOwn: true }
}

/** Remove from the folder of this plugin the files nobody wrote for some time, and leave any other folder as it is */
async function removeOld($: EngineInterface, { path, isOwn }: Folder, keptMs: number) {
  if (!isOwn) return
  const now = await $.clock.now()
  const old = (await $.fs.list(path)).filter(({ name, mtimeMs }) => /\.json(\.tmp)?$/.test(name) && now - mtimeMs >= keptMs)
  // Another session can remove the same file first
  await Promise.all(old.map(({ name }) => $.fs.remove(`${path}/${name}`).catch(() => {})))
}

const isSame = (one: Account | undefined, other: Account | undefined) =>
  one !== undefined && one.email === other?.email && one.organization === other.organization

/** Take the plan limits out of what Claude Code knows about the session */
export function limitsOf(usage: SessionUsage): Limits {
  const [fiveHour, sevenDay] = ['five_hour', 'seven_day'].map(kind => usage.rateLimits.find(one => one.kind === kind))
  const resetOf = (limit: typeof fiveHour) => (limit?.resetsAt ? Date.parse(limit.resetsAt) / 1000 : undefined)
  return {
    percents: { fiveHour: fiveHour?.percentUsed, sevenDay: sevenDay?.percentUsed },
    resetsAt: { fiveHour: resetOf(fiveHour), sevenDay: resetOf(sevenDay) },
  }
}

const isEmpty = ({ percents }: Limits) => percents.fiveHour === undefined && percents.sevenDay === undefined

/** Read who is signed in from the text of the file where Claude Code keeps it, or undefined when nobody is */
function accountFrom(text: string): Account | undefined {
  const { emailAddress: email, organizationUuid: organization } = JSON.parse(text).oauthAccount ?? {}
  return email && organization ? { email, organization } : undefined
}

/**
 * Write the file of a session, with empty texts for what is not known
 *
 *     {"five_hour_pct":"55","five_hour_resets_at":"1797971400","seven_day_pct":"80",
 *      "seven_day_resets_at":"1798358400","model":"claude-opus-5-6","session":"a92361c3",
 *      "account":"ana@example.com","organization":"5f0c","received_at":1797960500,"written_at":1797960772}
 */
function fileOf(limits: Limits, report: Report | undefined, model: string, session: string, now: number): string {
  const whole = (value: number | undefined) => (value === undefined ? '' : String(Math.round(value)))
  return `${JSON.stringify({
    five_hour_pct: whole(limits.percents.fiveHour),
    five_hour_resets_at: whole(limits.resetsAt.fiveHour),
    seven_day_pct: whole(limits.percents.sevenDay),
    seven_day_resets_at: whole(limits.resetsAt.sevenDay),
    model,
    session,
    account: report?.account.email ?? '',
    organization: report?.account.organization ?? '',
    received_at: report?.receivedAt ?? '',
    written_at: Math.floor(now / 1000),
  })}\n`
}

/** Read the file of a session, or undefined when it does not say whose limits it has and when they arrived */
function reportFrom(text: string): Report | undefined {
  try {
    const saved = JSON.parse(text)
    if (!saved.account || !saved.organization || typeof saved.received_at !== 'number') return undefined
    const number = (value: unknown) => (value === '' || !Number.isFinite(Number(value)) ? undefined : Number(value))
    return {
      limits: {
        percents: { fiveHour: number(saved.five_hour_pct), sevenDay: number(saved.seven_day_pct) },
        resetsAt: { fiveHour: number(saved.five_hour_resets_at), sevenDay: number(saved.seven_day_resets_at) },
      },
      account: { email: saved.account, organization: saved.organization },
      receivedAt: saved.received_at,
    }
  } catch {
    return undefined
  }
}

/** Make the reader of who is signed in, which reads the file again only when it changed and keeps the last answer when it cannot */
function createSignIn($: EngineInterface, path: string) {
  let account: Account | undefined
  let version = ''
  return async () => {
    try {
      const { mtimeMs, size } = await $.fs.stat(path)
      if (version === `${mtimeMs} ${size}`) return account
      account = accountFrom(await $.fs.read(path))
      version = `${mtimeMs} ${size}`
    } catch {
      // The file can be read while Claude Code writes it, so the next call tries again
    }
    return account
  }
}

/** Read the reports the sessions of the computer left lately in the folder, each file again only when it changed */
async function readReports($: EngineInterface, folder: string, known: Map<string, { mtimeMs: number; report?: Report }>) {
  const now = await $.clock.now()
  const files = (await $.fs.list(folder)).filter(({ name, mtimeMs }) => name.endsWith('.json') && now - mtimeMs < RECENT_MS)
  for (const name of known.keys()) if (!files.some(file => file.name === name)) known.delete(name)
  await Promise.all(files.map(async ({ name, mtimeMs }) => {
    if (known.get(name)?.mtimeMs === mtimeMs) return
    const text = await $.fs.read(`${folder}/${name}`).catch(() => undefined)
    // A file that could not be read is tried again the next time
    if (text !== undefined) known.set(name, { mtimeMs, report: reportFrom(text) })
  }))
}

/** Save the file of the session in the folder */
async function save($: EngineInterface, folder: string, limits: Limits, report: Report | undefined) {
  const [session, model, now] = await Promise.all([$.session.id(), $.session.model(), $.clock.now()])
  // The file is written under another name and then renamed, so it always appears whole
  await $.fs.write(`${folder}/${session}.json.tmp`, fileOf(limits, report, model, session, now))
  await $.fs.rename(`${folder}/${session}.json.tmp`, `${folder}/${session}.json`)
}

/**
 * Make what shares the plan limits among the sessions of the computer, through one file per session in a folder
 *
 * The limits a session receives are saved with the account in use and the time they arrived, and every session
 * shows the ones that arrived last to its own account
 *
 * The limits already known at the start are saved without an account, because they can be from another one
 */
export async function createSharedLimits($: EngineInterface, place: Folder, signInPath: string) {
  const folder = place.path
  const [tokens, otherWays] = await Promise.all([
    Promise.all([$.env.get('CLAUDE_CODE_OAUTH_TOKEN'), $.env.get('ANTHROPIC_AUTH_TOKEN')]),
    Promise.all([
      $.env.get('ANTHROPIC_API_KEY'), $.env.get('CLAUDE_CODE_USE_BEDROCK'), $.env.get('CLAUDE_CODE_USE_VERTEX'), $.env.get('CLAUDE_CODE_USE_FOUNDRY'),
    ]),
  ])
  // With a token the session can be in another account than the one of the file
  const readAccount = tokens.some(Boolean) ? async () => undefined : createSignIn($, signInPath)
  const reports = new Map<string, { mtimeMs: number; report?: Report }>()
  /** The account each message in progress was sent with */
  const inProgress = new Set<Promise<Account | undefined>>()
  let account: Account | undefined
  let own: Report | undefined
  let latest = NO_LIMITS
  let lastSeen: string | undefined
  let isReady = false
  let isClean = false
  let isCleared = false
  /** Whether the session uses the plan, which a key or another provider leaves in doubt until the first limits arrive */
  let isOnPlan = !otherWays.some(Boolean)

  /** Note some limits that just arrived, except while a message sent with another account is in progress */
  const receive = async (limits: Limits) => {
    lastSeen = JSON.stringify(limits)
    const messages = [...inProgress]
    account = await readAccount()
    const senders = await Promise.all(messages)
    if (!account || senders.some(sender => !isSame(sender, account))) return
    own = { limits, account, receivedAt: Math.floor((await $.clock.now()) / 1000) }
  }
  /** Tell whether some limits are not the last ones seen, which the ones known at the start never are */
  const isNew = (limits: Limits) => lastSeen !== undefined && JSON.stringify(limits) !== lastSeen
  const isShared = () => account !== undefined && isOnPlan

  return {
    /** Note that a message is sent, and give what to call when it ends, with whether an answer came */
    startStep() {
      const sender = readAccount()
      inProgress.add(sender)
      return async (isAnswered: boolean) => {
        try {
          const limits = limitsOf(await $.session.usage())
          // An answer without limits comes from a key or another provider
          if (isAnswered) isOnPlan = !isEmpty(limits)
          // A message that failed can bring limits too, and the same ones as before are not new
          if (!isEmpty(limits) && (isAnswered || isNew(limits))) await receive(limits)
        } finally {
          inProgress.delete(sender)
        }
      }
    },
    /** Choose the limits to show, given the ones Claude Code has in this session */
    choose(limits: Limits): Limits {
      latest = limits
      if (!isEmpty(limits)) isOnPlan = true
      if (isNew(limits) && !isEmpty(limits)) void receive(limits).catch(() => {})
      else lastSeen = JSON.stringify(limits)
      if (!isReady) return NO_LIMITS
      if (!isShared()) return limits
      let newest: Report | undefined
      for (const report of [own, ...[...reports.values()].map(one => one.report)])
        if (report && isSame(report.account, account) && report.receivedAt > (newest?.receivedAt ?? 0)) newest = report
      return newest?.limits ?? NO_LIMITS
    },
    /** Read what the other sessions left and save what this one has */
    async sync() {
      account = await readAccount()
      await readReports($, folder, reports).catch(() => {})
      // The session may have been open before, with limits that arrived then
      own ??= reports.get(`${await $.session.id()}.json`)?.report
      isReady = true
      isCleared = false
      const report = isShared() ? own : undefined
      await save($, folder, report?.limits ?? latest, report)
      if (!isClean) await removeOld($, place, KEPT_MS)
      isClean = true
    },
    /** Forget what is known while the saving is off, as in a session that just opened, and remove every file the first time */
    async clear() {
      // A message in progress can still bring limits after the first time
      isReady = false
      own = lastSeen = account = undefined
      reports.clear()
      if (isCleared) return
      isCleared = true
      await removeOld($, place, 0)
    },
  }
}
