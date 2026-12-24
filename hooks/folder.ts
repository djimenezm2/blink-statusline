import { GREEN, YELLOW } from './bars'
import { ACCENT, dim, label, onCard, plain, strong, widthOf } from './parts'
import type { Part } from './parts'
import type { Branch, View } from '../types'

/** Write a count as 999, 1.2k or 27k so a large repository does not widen the cell */
function shortCount(count: number): string {
  if (count >= 10000) return `${Math.floor(count / 1000)}k`
  return count >= 1000 ? `${(Math.floor(count / 100) / 10).toFixed(1)}k` : `${count}`
}

/** Write how many files are staged, modified and untracked */
function branchCounts({ staged, modified, untracked }: Branch): Part[] {
  return [
    { text: ` +${shortCount(staged)}`, color: GREEN },
    { text: ` ~${shortCount(modified)}`, color: YELLOW },
    dim(` ?${shortCount(untracked)}`),
  ]
}

/** Write the whole folder and the branch */
function folderAndBranch({ path, branch }: View): Part[] {
  const name = branch ? [{ text: branch.name, color: ACCENT }, ...branchCounts(branch)] : [label('not in a git repo')]
  return [strong(path), ...(branch === undefined ? [] : [label(' │ '), ...name])]
}

/** Write the folder and the branch in the given columns, cutting the start of a long folder and then the end of a long branch, only as much as needed */
function fittingFolder(view: View, width: number): Part[] {
  const extra = (one: View) => Math.max(0, widthOf(folderAndBranch(one)) - width)
  const folderRoom = Math.max(12, view.path.length - extra(view))
  const path = view.path.length > folderRoom ? `…${view.path.slice(1 - folderRoom)}` : view.path
  const cut = { ...view, path }
  if (!view.branch) return folderAndBranch(cut)

  const { name } = view.branch
  const nameRoom = Math.max(6, name.length - extra(cut))
  return folderAndBranch({ ...cut, branch: { ...view.branch, name: name.length > nameRoom ? `${name.slice(0, nameRoom - 1)}…` : name } })
}

/** Write the folder and the branch over the color of the cards, with a space at each side */
export const folderStrip = (view: View, width: number): Part[] => onCard([plain(' '), ...fittingFolder(view, width - 2), plain(' ')])

/** Write the folder and the branch at the right end of a row of the given columns */
export function folderRow(view: View, width: number): Part[] {
  const parts = fittingFolder(view, width)
  return [plain(' '.repeat(Math.max(0, width - widthOf(parts)))), ...parts]
}
