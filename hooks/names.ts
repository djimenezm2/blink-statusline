import type { EngineInterface } from 'claude-code'

/** Drop the codes that change the terminal and the spaces around a name, and give undefined when nothing is left */
const cleanName = (name: unknown) => (typeof name === 'string' ? name.replace(/\p{Cc}/gu, '').trim() : '') || undefined

/** Read the name of the computer without its domain, or undefined when it has none */
export async function readComputer($: EngineInterface, platform: string | undefined): Promise<string | undefined> {
  const name =
    platform === 'windows' ? await $.env.get('COMPUTERNAME')
    : platform === 'macos' ? (await $.process.run(['hostname'], { timeoutMs: 5000 })).stdout
    : await $.fs.read('/proc/sys/kernel/hostname')
  return cleanName(name?.split('.')[0])
}

/** Read which session a file of Claude Code is about and its name, or nothing when it cannot be understood */
async function readOpenSession($: EngineInterface, path: string): Promise<{ id?: string; name?: string }> {
  try {
    const { sessionId, name } = JSON.parse(await $.fs.read(path))
    return { id: sessionId, name: cleanName(name) }
  } catch {
    return {}
  }
}

/**
 * Make the reader of the name of the session, which Claude Code keeps in a folder with one small file per open session
 *
 * It gives undefined when the session has no name or the file is not found, and once the file is known it is read
 * again only when it changed
 */
export function createSessionName($: EngineInterface, folder: string) {
  let known: { path: string; mtimeMs: number; id?: string; name?: string } | undefined

  return async (): Promise<string | undefined> => {
    const id = await $.session.id()
    if (known) {
      const { path } = known
      const mtimeMs = (await $.fs.stat(path).catch(() => undefined))?.mtimeMs
      if (mtimeMs !== undefined && mtimeMs !== known.mtimeMs) known = { path, mtimeMs, ...(await readOpenSession($, path)) }
      if (mtimeMs !== undefined && known.id === id) return known.name
    }
    // A session that was open before can have left its file, so the last one written is looked at first
    const files = (await $.fs.list(folder).catch(() => [])).filter(({ name }) => name.endsWith('.json')).sort((a, b) => b.mtimeMs - a.mtimeMs)
    for (const { name, mtimeMs } of files) {
      const path = `${folder}/${name}`
      const found = await readOpenSession($, path)
      if (found.id !== id) continue
      known = { path, mtimeMs, ...found }
      return found.name
    }
    return undefined
  }
}
