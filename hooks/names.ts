import type { EngineInterface } from 'claude-code'

/** Drop the codes that change the terminal or the direction of the text and the spaces around a name, and give undefined when nothing is left */
const cleanName = (name: unknown) => (typeof name === 'string' ? name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim() : '') || undefined

/** Read the name of the computer without its domain, or undefined when it has none */
export async function readComputer($: EngineInterface, platform: string | undefined): Promise<string | undefined> {
  const name =
    platform === 'windows' ? await $.env.get('COMPUTERNAME')
    : platform === 'macos' ? (await $.process.run(['hostname'], { timeoutMs: 5000 })).stdout
    : await $.fs.read('/proc/sys/kernel/hostname')
  return cleanName(name?.split('.')[0])
}

/** How many readings go by before the processes of the same waiting sessions are looked for again */
const READINGS_PER_CHECK = 6

/** What the file of an open session tells about it */
type Session = {
  id?: string
  name?: string
  /** The last part of its folder, for a session without a name */
  folder?: string
  pid?: number
  /** When its process started, in the clock of Linux */
  startTick?: string
  /** Since when it waits for the person, absent while it does not */
  waitsSince?: number
}

/** Take from the file of a session what is used, where a menu the person opened does not count as waiting for them */
function sessionFrom(text: string): Session {
  const { sessionId, name, cwd, pid, procStart, status, waitingFor, statusUpdatedAt } = JSON.parse(text)
  const isWaiting = status === 'waiting' && waitingFor !== 'dialog open' && typeof statusUpdatedAt === 'number'
  return {
    id: sessionId,
    name: cleanName(name),
    folder: typeof cwd === 'string' ? cleanName(cwd.split(/[\\/]/).filter(Boolean).at(-1)) : undefined,
    pid: Number.isInteger(pid) ? pid : undefined,
    startTick: procStart == null ? undefined : String(procStart),
    ...(isWaiting ? { waitsSince: statusUpdatedAt } : {}),
  }
}

/** Keep the sessions whose window is still open, since one that closed badly leaves its file */
async function onlyOpen($: EngineInterface, platform: string | undefined, sessions: Session[]): Promise<Session[]> {
  if (sessions.length === 0) return []
  if (platform === 'windows' || platform === 'macos') {
    const argv = platform === 'windows' ? ['tasklist', '/FO', 'CSV', '/NH'] : ['ps', '-axo', 'pid=']
    const { stdout } = await $.process.run(argv, { timeoutMs: 5000 })
    const running = new Set(stdout.split('\n').map(line => (platform === 'windows' ? line.split('","')[1] : line.trim())))
    return sessions.filter(({ pid }) => running.has(String(pid)))
  }
  const areOpen = await Promise.all(sessions.map(async ({ pid, startTick }) => {
    try {
      // The time the process started is the twentieth value after its name, and tells it from a later one with the same number
      const tick = (await $.fs.read(`/proc/${pid}/stat`)).split(') ').at(-1)!.split(' ')[19]
      return startTick === undefined || tick === startTick
    } catch {
      return false
    }
  }))
  return sessions.filter((_, i) => areOpen[i])
}

/**
 * Make the reader of the open sessions, which Claude Code keeps in a folder with one small file for each one
 *
 * It gives the name of this session, absent when it has none, and the other sessions that wait for the person, the
 * oldest first. It rejects when the folder cannot be read. A file is read again only when it changed
 */
export function createSessions($: EngineInterface, folder: string, platform: string | undefined) {
  const known = new Map<string, Session & { mtimeMs: number }>()
  /** The processes last looked for, with the ones that were open and the readings left until the next look */
  let checked: { pids: string; open: Set<number | undefined>; left: number } = { pids: '', open: new Set(), left: 0 }

  return async (): Promise<{ session?: string; waiting?: { names: string[]; since: number } }> => {
    const id = await $.session.id()
    // The other files of the folder hold keys, so only these are read
    const files = (await $.fs.list(folder)).filter(({ name }) => name.endsWith('.json'))
    for (const file of known.keys()) if (!files.some(({ name }) => name === file)) known.delete(file)
    await Promise.all(files.map(async ({ name: file, mtimeMs }) => {
      if (known.get(file)?.mtimeMs === mtimeMs) return
      try {
        known.set(file, { mtimeMs, ...sessionFrom(await $.fs.read(`${folder}/${file}`)) })
      } catch {
        // The file can be read while Claude Code writes it, so the next call tries again
      }
    }))
    const all = [...known.values()]
    // A window that closed badly leaves its file, so the last one written counts
    const session = all.filter(one => one.id === id).sort((a, b) => b.mtimeMs - a.mtimeMs)[0]?.name
    const others = all.filter(one => one.id !== id && one.waitsSince !== undefined && (one.name ?? one.folder))
    const pids = others.map(one => one.pid).join()
    if (pids !== checked.pids || checked.left === 0) {
      const open = await onlyOpen($, platform, others).catch(() => [])
      checked = { pids, open: new Set(open.map(one => one.pid)), left: READINGS_PER_CHECK }
    }
    checked.left -= 1
    const waiting = others.filter(one => checked.open.has(one.pid)).sort((a, b) => a.waitsSince! - b.waitsSince!)
    return { session, ...(waiting[0] ? { waiting: { names: waiting.map(one => (one.name ?? one.folder)!), since: waiting[0].waitsSince! } } : {}) }
  }
}
