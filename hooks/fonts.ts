import type { EngineInterface } from 'claude-code'

/** The file names of the fonts that have the icons, which are the Nerd Fonts from version 3 and the ones of Cascadia */
const FONT_FILE = /NerdFont|^Cascadia(Code|Mono)NF/

/** Every icon of the cards, in the form fc-list takes */
const ICONS = 'f0150 f0590 f0591 f0593 f0594 f0595 f0597 f0598 f0599 f0f31'

/**
 * Tell whether this computer has a font with the icons of the cards
 *
 * Over SSH the answer is no, because the terminal and its fonts are in another computer
 */
export async function hasIconFont($: EngineInterface, platform: string | undefined, home: string | undefined): Promise<boolean> {
  if (await $.env.get('SSH_CONNECTION')) return false
  if (platform !== 'windows' && platform !== 'macos') {
    const { stdout } = await $.process.run(['fc-list', `:charset=${ICONS}`, 'family'], { timeoutMs: 5000 }).catch(() => ({ stdout: '' }))
    return stdout.trim() !== ''
  }
  const folders = platform === 'macos'
    ? [`${home}/Library/Fonts`, '/Library/Fonts']
    : [`${home}/AppData/Local/Microsoft/Windows/Fonts`, `${(await $.env.get('SystemRoot')) ?? 'C:/Windows'}/Fonts`]
  const files = await Promise.all(folders.map(folder => $.fs.list(folder).catch(() => [])))
  return files.flat().some(({ name }) => FONT_FILE.test(name))
}
