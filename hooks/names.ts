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

/**
 * Make the reader of the name of the session, which Claude Code keeps in a folder with one small file per open session
 *
 * It gives undefined when the session has no name or no file is about it, and rejects when the folder cannot be read.
 * A file is read again only when it changed
 */
export function createSessionName($: EngineInterface, folder: string) {
  type Known = { mtimeMs: number; id?: string; name?: string }
  const known = new Map<string, Known>()

  return async (): Promise<string | undefined> => {
    const id = await $.session.id()
    // The other files of the folder hold keys, so only these are read
    const files = (await $.fs.list(folder)).filter(({ name }) => name.endsWith('.json'))
    for (const file of known.keys()) if (!files.some(({ name }) => name === file)) known.delete(file)
    await Promise.all(files.map(async ({ name: file, mtimeMs }) => {
      if (known.get(file)?.mtimeMs === mtimeMs) return
      try {
        const { sessionId, name } = JSON.parse(await $.fs.read(`${folder}/${file}`))
        known.set(file, { mtimeMs, id: sessionId, name: cleanName(name) })
      } catch {
        // The file can be read while Claude Code writes it, so the next call tries again
      }
    }))
    // A window that closed badly leaves its file, so the last one written counts
    return [...known.values()].filter(one => one.id === id).sort((a, b) => b.mtimeMs - a.mtimeMs)[0]?.name
  }
}
