import { GREEN, YELLOW } from './bars'
import { ACCENT, dim, label, LIGHT_CARD, onCard, plain, strong, widthOf } from './parts'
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

/** Cut the start of a long folder and then the end of a long branch until their row fits, only as much as needed */
function withShortFolder(view: View, width: number, rowOf: (view: View) => Part[]): View {
  const extra = (one: View) => Math.max(0, widthOf(rowOf(one)) - width)
  const folderRoom = Math.max(12, view.path.length - extra(view))
  const path = view.path.length > folderRoom ? `…${view.path.slice(1 - folderRoom)}` : view.path
  const cut = { ...view, path }
  if (!view.branch) return cut

  const { name } = view.branch
  const nameRoom = Math.max(6, name.length - extra(cut))
  return { ...cut, branch: { ...view.branch, name: name.length > nameRoom ? `${name.slice(0, nameRoom - 1)}…` : name } }
}

/** Write the whole folder and the branch in one row, cut only when they do not fit in the given columns */
export function folderStrip(view: View, width: number): Part[] {
  const rowOf = ({ path, branch }: View): Part[] => {
    const name = branch ? [{ text: branch.name, color: ACCENT }, ...branchCounts(branch)] : [label('not in a git repo')]
    return [plain(' '), strong(path), ...(branch === undefined ? [] : [label(' │ '), ...name]), plain(' ')]
  }
  return onCard(rowOf(withShortFolder(view, width, rowOf)), LIGHT_CARD)
}
