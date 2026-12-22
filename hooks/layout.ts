import { bar, GREEN, percentText, stackedBar, uprightBar, YELLOW } from './bars'
import { dim, plain, widthOf } from './parts'
import type { Part } from './parts'
import type { Branch, View } from '../types'

/** The contents of one place of the status line */
type Cell = Part[]

/** Every cell of the status line, where a plan limit is absent when Claude Code does not send it */
type Cells = ReturnType<typeof fixedCells> & ReturnType<typeof barCells>

export const ACCENT = '#afafff'
const SEPARATOR = dim(' │ ')
const DOT = dim(' · ')

/** The lengths of the context bar and of the plan bars, from the longest to none */
const BAR_LENGTHS = [[16, 12], [12, 8], [8, 6], [0, 0]] as const

/** Write a time as 3d4h, 2h10m, 45m or <1m */
export function shortTime(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60)
  if (minutes === 0) return '<1m'
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${Math.floor(hours / 24)}d${hours % 24}h`
  return hours > 0 ? `${hours}h${minutes % 60}m` : `${minutes}m`
}

/** Write a count as 999, 1.2k or 27k so a large repository does not widen the cell */
function shortCount(count: number): string {
  if (count >= 10000) return `${Math.floor(count / 1000)}k`
  return count >= 1000 ? `${(Math.floor(count / 100) / 10).toFixed(1)}k` : `${count}`
}

function modelCell({ model, effort, isFast }: View): Cell {
  return [
    plain('🤖 '),
    { text: model, color: ACCENT, isBold: true },
    ...(effort ? [dim(` ${effort}`)] : []),
    ...(isFast ? [{ text: ' fast', color: YELLOW }] : []),
  ]
}

/** Write a percentage with its bar, or a dash while it is not known */
function barCell(icon: string, label: string, percent: number | undefined, length: number, textWidth?: number): Cell {
  if (percent === undefined) return [plain(`${icon} `), dim(`${label} —`)]
  const drawn = length > 0 ? [...bar(percent, length), plain(' ')] : []
  return [plain(`${icon} `), dim(`${label} `), ...drawn, ...percentText(percent, textWidth)]
}

/** Give the width of the longest percentage of the plan limits, so both are aligned without a wide space after them */
export const limitTextWidth = ({ fiveHour, sevenDay }: View['percents']) =>
  Math.max(...[fiveHour, sevenDay].map(percent => (percent === undefined ? 0 : `${Math.round(percent)}%`.length)))

function limitCells({ percents, resets }: View, length: number): Cell[] {
  const limits = [['⏳', '5h', 'fiveHour'], ['📅', '7d', 'sevenDay']] as const
  return limits.filter(([, , key]) => percents[key] !== undefined).map(([icon, label, key]) => {
    const left = resets[key]
    const reset = left === undefined ? [] : [dim(` ↻ ${shortTime(left).padEnd(5)}`)]
    return [...barCell(icon, label, percents[key], length, limitTextWidth(percents)), ...reset]
  })
}

/** Write figures of the machine side by side with the given kind of bar, leaving out the ones not known yet */
function machineCell({ percents }: View, keys: readonly ('ram' | 'swap' | 'cpu' | 'disk')[], draw: typeof uprightBar): Cell {
  const known = keys.flatMap(key => {
    const percent = percents[key]
    return percent === undefined ? [] : [[dim(`${key} `), ...draw(percent), plain(' '), ...percentText(percent)]]
  })
  return known.flatMap((figure, i) => (i === 0 ? figure : [plain(' '), ...figure]))
}

/** Write how many files are staged, modified and untracked */
export function branchCounts({ staged, modified, untracked }: Branch): Part[] {
  return [
    { text: ` +${shortCount(staged)}`, color: GREEN },
    { text: ` ~${shortCount(modified)}`, color: YELLOW },
    dim(` ?${shortCount(untracked)}`),
  ]
}

function folderCell({ folder, branch }: View): Cell {
  const cell: Cell = [plain('📁 '), { text: folder, isBold: true }]
  if (!branch) return cell
  return [
    ...cell,
    DOT,
    plain('🌿 '),
    { text: branch.name, color: ACCENT },
    ...branchCounts(branch),
  ]
}

/** Cut the start of a long folder and then the end of a long branch until the row that shows them fits, only as much as needed */
export function withShortFolder(view: View, width: number, rowOf: (view: View) => Part[] = folderCell): View {
  const extra = (one: View) => Math.max(0, widthOf(rowOf(one)) - width)
  const folderRoom = Math.max(12, view.folder.length - extra(view))
  const folder = view.folder.length > folderRoom ? `…${view.folder.slice(1 - folderRoom)}` : view.folder
  const cut = { ...view, folder }
  if (!view.branch) return cut

  const { name } = view.branch
  const nameRoom = Math.max(6, name.length - extra(cut))
  return { ...cut, branch: { ...view.branch, name: name.length > nameRoom ? `${name.slice(0, nameRoom - 1)}…` : name } }
}

/** Build the cells that stay the same with any length of the bars */
function fixedCells(view: View, draw: typeof uprightBar) {
  const { seconds, cost } = view
  return {
    model: modelCell(view),
    time: [plain(`⏱  ${seconds < 60 ? `${seconds}s` : shortTime(seconds)}`)],
    cost: [plain(`💰 $${cost.toFixed(2)}`)],
    folder: folderCell(view),
    memory: machineCell(view, ['ram', 'swap'], draw),
    processor: machineCell(view, ['cpu', 'disk'], draw),
  }
}

function barCells(view: View, [contextLength, limitLength]: readonly [number, number]) {
  return {
    context: barCell('🧠', 'ctx', view.percents.context, contextLength),
    limits: limitCells(view, limitLength),
  }
}

/** Join rows of cells into aligned columns, each as wide as its widest cell */
function grid(rows: Cell[][]): Part[][] {
  const widths = rows[0]!.map((_, column) => Math.max(...rows.map(row => widthOf(row[column]!))))
  const padded = (cell: Cell, column: number) => [...cell, plain(' '.repeat(widths[column]! - widthOf(cell))), SEPARATOR]
  return rows.map(row => row.flatMap((cell, column) => (column === row.length - 1 ? cell : padded(cell, column))))
}

/**
 * Give the middle columns of the first and the second row, both plan limits and then the spending, or a single limit
 * under the spending, or without limits the time over the cost
 */
function middle({ limits, time, cost }: Cells): [Cell[], Cell[]] {
  const [first, second] = limits
  if (first && second) return [[first, time], [second, cost]]
  return first ? [[[...time, DOT, ...cost]], [first]] : [[time], [cost]]
}

/** Place everything in two rows, with the folder at the end of the first */
function wideForm(cells: Cells): Part[][] {
  const [top, bottom] = middle(cells)
  const machine = [...cells.memory, plain(' '), ...cells.processor]
  return grid([[cells.model, ...top, cells.folder], [cells.context, ...bottom, machine]])
}

/** Place the folder on a row above the same columns */
function mediumForm(cells: Cells): Part[][] {
  const [top, bottom] = middle(cells)
  return [cells.folder, ...grid([[cells.model, ...top, cells.memory], [cells.context, ...bottom, cells.processor]])]
}

/** Place the folder above two columns */
function narrowForm(cells: Cells): Part[][] {
  const [[top, time], [bottom, cost]] = middle(cells)
  const first = [[cells.model, top!], [cells.context, bottom!]]
  const rest = time && cost ? [[time, cells.memory], [cost, cells.processor]] : [[cells.memory, cells.processor]]
  return [cells.folder, ...grid([...first, ...rest])]
}

/** Place one cell per row with the ones that matter most first */
function singleForm({ model, context, limits, folder, time, cost }: Cells): Part[][] {
  return [model, context, ...limits, folder, [...time, DOT, ...cost]]
}

/**
 * Place everything in the first form that fits the given columns and rows
 *
 * The two rows of the wide form always have the longest bars, and the other forms shorten them as much as needed
 */
export function layout(view: View, width: number, maxRows: number): Part[][] {
  const bars = BAR_LENGTHS.map(lengths => barCells(view, lengths))
  const whole = fixedCells(view, uprightBar)
  // These forms place the memory right above the processor
  const short = fixedCells(withShortFolder(view, width), stackedBar)
  const forms = [[wideForm, whole, bars.slice(0, 1)], [mediumForm, short, bars], [narrowForm, short, bars]] as const
  for (const [form, fixed, choices] of forms) {
    for (const cells of choices) {
      const rows = form({ ...fixed, ...cells })
      if (rows.length <= maxRows && rows.every(row => widthOf(row) <= width)) return rows
    }
  }
  return singleForm({ ...short, ...bars.at(-1)! }).slice(0, maxRows)
}
