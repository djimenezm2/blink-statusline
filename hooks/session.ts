import type { Branch } from '../types'

/** Read the branch and the counts of "git status --porcelain=v1 --branch", or undefined when it printed nothing */
export function parseGit(text: string): Branch | undefined {
  const [head = '', ...files] = text.split('\n').filter(line => line !== '')
  if (!head.startsWith('## ')) return undefined
  const name = head.slice(3).replace(/^No commits yet on /, '').replace(/\.\.\..*$/, '').replace(/^HEAD \(no branch\).*$/, 'detached')
  const known = files.filter(line => !line.startsWith('??'))
  return {
    name,
    staged: known.filter(line => line[0] !== ' ').length,
    modified: known.filter(line => line[1] !== ' ').length,
    untracked: files.length - known.length,
  }
}

/** Write a model id such as "claude-opus-5-6" as "Opus 5.6" and leave any other name as it is */
export function modelName(id: string): string {
  const found = /^claude-([a-z]+)-(\d+(?:-\d{1,2})?)(?=$|-|\[)/.exec(id)
  return found ? `${found[1]![0]!.toUpperCase()}${found[1]!.slice(1)} ${found[2]!.replace('-', '.')}` : id
}

/** Write the project name plus the subfolder when the session moved into one, without codes that change the terminal */
export function folderName(current: string, project: string): string {
  const [cwd, root] = [current, project].map(path => path.replaceAll('\\', '/'))
  const last = (path: string) => path.split('/').filter(Boolean).at(-1) ?? '/'
  const name = root && cwd!.startsWith(`${root}/`) ? `${last(root)}/${cwd!.slice(root.length + 1)}` : last(cwd!)
  return name.replace(/\p{Cc}/gu, '')
}

/** Write a whole folder with ~ in the place of the home of the person, without codes that change the terminal */
export function shortPath(current: string, home: string | undefined): string {
  const [cwd, start] = [current, home ?? ''].map(path => path.replaceAll('\\', '/').replace(/(.)\/$/, '$1'))
  const isInside = start !== '' && (cwd === start || cwd!.startsWith(`${start}/`))
  return (isInside ? `~${cwd!.slice(start!.length)}` : cwd!).replace(/\p{Cc}/gu, '')
}

/** Find the effort saved for a model in the settings, without the general one, which recent models ignore */
export function savedEffort(settings: Record<string, unknown>, id: string): string | undefined {
  const models = settings.modelSettings as Record<string, { effortLevel?: string }> | undefined
  const model = id.replace(/\[.*$/, '').replace(/-\d{8}$/, '')
  return models?.[model]?.effortLevel
}
