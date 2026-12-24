import { bar, percentText, stackedBar, tipOf, toneOf, YELLOW } from './bars'
import { ACCENT, dim, plain, widthOf } from './parts'
import type { Part } from './parts'
import type { View } from '../types'

/** The contents of one place of the status line */
type Cell = Part[]

/** Every cell of the status line, where a plan limit is absent when Claude Code does not send it */
type Cells = ReturnType<typeof fixedCells> & ReturnType<typeof barCells>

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
  const [drawn, color] = length > 0 ? [[...bar(percent, length), plain(' ')], tipOf(percent, length)] : [[], toneOf(percent)]
  return [plain(`${icon} `), dim(`${label} `), ...drawn, ...percentText(percent, color, textWidth)]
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

/** Write figures of the machine side by side, leaving out the ones not known yet */
function machineCell({ percents }: View, keys: readonly ('ram' | 'swap' | 'cpu' | 'disk')[]): Cell {
  const known = keys.flatMap(key => {
    const percent = percents[key]
    return percent === undefined ? [] : [[dim(`${key} `), ...stackedBar(percent), plain(' '), ...percentText(percent, toneOf(percent))]]
  })
  return known.flatMap((figure, i) => (i === 0 ? figure : [plain(' '), ...figure]))
}

/** Build the cells that stay the same with any length of the bars */
function fixedCells(view: View) {
  const { seconds, cost } = view
  return {
    model: modelCell(view),
    time: [plain(`⏱  ${seconds < 60 ? `${seconds}s` : shortTime(seconds)}`)],
    cost: [plain(`💰 $${cost.toFixed(2)}`)],
    memory: machineCell(view, ['ram', 'swap']),
    processor: machineCell(view, ['cpu', 'disk']),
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

/** Place everything in two rows with aligned columns */
function wideForm(cells: Cells): Part[][] {
  const [top, bottom] = middle(cells)
  return grid([[cells.model, ...top, cells.memory], [cells.context, ...bottom, cells.processor]])
}

/** Place everything in two columns */
function narrowForm(cells: Cells): Part[][] {
  const [[top, time], [bottom, cost]] = middle(cells)
  const first = [[cells.model, top!], [cells.context, bottom!]]
  const rest = time && cost ? [[time, cells.memory], [cost, cells.processor]] : [[cells.memory, cells.processor]]
  return grid([...first, ...rest])
}

/** Place one cell per row with the ones that matter most first */
function singleForm({ model, context, limits, time, cost }: Cells): Part[][] {
  return [model, context, ...limits, [...time, DOT, ...cost]]
}

/** Place everything in the first form that fits the given columns and rows, with the bars shortened as much as needed */
export function layout(view: View, width: number, maxRows: number): Part[][] {
  const fixed = fixedCells(view)
  const choices = BAR_LENGTHS.map(lengths => ({ ...fixed, ...barCells(view, lengths) }))
  for (const form of [wideForm, narrowForm])
    for (const cells of choices) {
      const rows = form(cells)
      if (rows.length <= maxRows && rows.every(row => widthOf(row) <= width)) return rows
    }
  return singleForm(choices.at(-1)!).slice(0, maxRows)
}
