import { bar, chart, percentText, uprightBar } from './bars'
import { ACCENT, branchCounts, layout, limitTextWidth, shortTime, withShortFolder } from './layout'
import { plain, widthOf } from './parts'
import type { Part } from './parts'
import type { View } from '../types'

/** A block of color with two rows of figures */
type Card = [Part[], Part[]]

/** How much each card draws, from everything to only the numbers */
type Size = { context: number; limit: number; hasCharts: boolean }

const SIZES: Size[] = [
  { context: 10, limit: 12, hasCharts: true },
  { context: 8, limit: 8, hasCharts: false },
  { context: 0, limit: 0, hasCharts: false },
]

const LIGHT_CARD = '#303030'
const DARK_CARD = '#262626'
const FREE = '#585858'
const LIMITS = [['5h', 'fiveHour'], ['7d', 'sevenDay']] as const

/** The widest card a folder can have in a terminal where the other cards had to shrink */
const LONGEST_FOLDER_CARD = 30

const label = (text: string): Part => ({ text, color: '#8a8a8a' })
const strong = (text: string): Part => ({ text, color: '#e4e4e4', isBold: true })
const space = (columns: number): Part => plain(' '.repeat(Math.max(0, columns)))

/** Paint two rows as a card of the given width, or as wide as its widest row, with a free row between them if asked */
function paint([top, bottom]: Card, color: string, { width = 0, hasGap = false }): Part[][] {
  const inside = Math.max(width - 2, widthOf(top), widthOf(bottom))
  return [top, ...(hasGap ? [[]] : []), bottom].map(row =>
    [plain(' '), ...row, space(inside - widthOf(row) + 1)].map(part => ({ ...part, backgroundColor: part.backgroundColor ?? color })),
  )
}

/** Write one text at each end of both rows, with the right ones aligned */
function spread(left: Card, right: Card): Card {
  const [leftWidth, rightWidth] = [left, right].map(side => Math.max(...side.map(widthOf)))
  return left.map((row, i) => [...row, space(leftWidth! - widthOf(row) + 2 + rightWidth! - widthOf(right[i]!)), ...right[i]!]) as Card
}

/** Leave a space after a drawing, and nothing in the place of an empty one */
const withSpace = (parts: Part[]): Part[] => (parts.length === 0 ? [] : [...parts, plain(' ')])

/** Draw a bar for a card, or nothing when it has no length */
const cardBar = (percent: number, length: number): Part[] => (length === 0 ? [] : withSpace(bar(percent, length, FREE)))

function modelRows({ model, effort, isFast, seconds, cost, percents: { context } }: View, size: Size): Card {
  const drawn = context === undefined ? [label('—')] : [...cardBar(context, size.context), ...percentText(context)]
  const name = [{ text: model, color: ACCENT, isBold: true }, ...(effort ? [label(` ${effort}`)] : []), ...(isFast ? [label(' fast')] : [])]
  return spread(
    [name, [label('ctx '), ...drawn]],
    [[label(seconds < 60 ? `${seconds}s` : shortTime(seconds))], [label(`$${cost.toFixed(2)}`)]],
  )
}

/** Write a plan limit with the time left until it starts over */
function limitRow({ percents, resets }: View, [name, key]: (typeof LIMITS)[number], length: number): Part[] {
  const [percent, left] = [percents[key], resets[key]]
  if (percent === undefined) return []
  const reset = left === undefined ? [] : [label(` ↻ ${shortTime(left)}`)]
  return [label(`${name} `), ...cardBar(percent, length), ...percentText(percent, limitTextWidth(percents)), ...reset]
}

/** Write the plan limits Claude Code sends, or undefined when it sends none */
function limitRows(view: View, size: Size): Card | undefined {
  const [first, second = []] = LIMITS.map(limit => limitRow(view, limit, size.limit)).filter(row => row.length > 0)
  return first && [first, second]
}

/** Write two figures of the machine in each row, or undefined while none is known */
function machineRows({ percents, history }: View, { hasCharts }: Size): Card | undefined {
  const rows = ([['cpu', 'swap'], ['ram', 'disk']] as const).map(([moving, still]) => {
    const [first, second] = [percents[moving], percents[still]]
    const line = hasCharts ? withSpace(chart(history?.[moving] ?? [])) : []
    const upright = hasCharts && second !== undefined ? withSpace(uprightBar(second)) : []
    return [
      ...(first === undefined ? [] : [label(`${moving} `), ...line, ...percentText(first)]),
      ...(second === undefined ? [] : [label(` ${still.padEnd(4)} `), ...upright, ...percentText(second)]),
    ]
  }) as Card
  return rows.some(row => row.length > 0) ? rows : undefined
}

/** Write the branch, or that there is no repository, or nothing while neither is known */
function branchOf({ branch }: View): Part[] {
  if (branch) return [{ text: branch.name, color: ACCENT }, ...branchCounts(branch)]
  return branch === null ? [label('no repo')] : []
}

/** Write the folder and the branch in one row */
function pathRow(view: View): Part[] {
  return [{ text: view.folder, isBold: true }, ...(view.branch === undefined ? [] : [label(' · '), ...branchOf(view)])]
}

/** Place blocks with the same number of rows side by side */
const beside = (blocks: Part[][][]): Part[][] =>
  blocks[0]!.map((_, row) => blocks.flatMap((block, i) => (i === 0 ? block[row]! : [plain(' '), ...block[row]!])))

/** Place the cards in pairs, one pair under the other, with both columns aligned */
function stacked(blocks: { rows: Card; color: string }[]): Part[][] {
  const widths = [0, 1].map(column =>
    Math.max(0, ...blocks.filter((_, i) => i % 2 === column).map(({ rows }) => 2 + Math.max(...rows.map(widthOf)))),
  )
  const painted = blocks.map(({ rows, color }, i) => paint(rows, color, { width: widths[i % 2] }))
  return Array.from({ length: Math.ceil(painted.length / 2) }, (_, i) => beside(painted.slice(2 * i, 2 * i + 2))).flat()
}

/**
 * Place every card in the first form that fits the given columns and rows
 *
 * A folder that fits has its card beside the others, or under them in a narrow terminal, and a long one takes a first
 * row of its own. The bars get shorter first and the companion leaves last, before the cards go one under the other.
 * Cards in one line have a free row between their figures when the terminal gives enough rows, and only then there is
 * room for the companion
 */
export function cards(view: View, width: number, maxRows: number, companion: Part[][]): Part[][] {
  const folder: Card = [[strong(view.folder)], branchOf(view)]
  const path = pathRow(withShortFolder(view, width, pathRow))
  const isShort = Math.max(...folder.map(widthOf)) + 2 <= LONGEST_FOLDER_CARD

  const blocksOf = (size: Size, hasFolder: boolean) => {
    const blocks = [
      { rows: modelRows(view, size), color: LIGHT_CARD },
      { rows: limitRows(view, size), color: DARK_CARD },
      { rows: hasFolder ? folder : undefined, color: LIGHT_CARD },
      { rows: machineRows(view, size), color: DARK_CARD },
    ]
    return blocks.filter((block): block is { rows: Card; color: string } => block.rows !== undefined)
  }
  const inLine = (size: Size, hasFolder: boolean, hasCompanion = view.hasCompanion) => {
    const hasGap = maxRows >= (hasFolder ? 3 : 4)
    const painted = blocksOf(size, hasFolder).map(({ rows, color }) => paint(rows, color, { hasGap }))
    return beside([...(hasCompanion && hasGap ? [companion] : []), ...painted])
  }
  const inPairs = (size: Size, hasFolder: boolean) => {
    const [model, limits, ...rest] = blocksOf(size, hasFolder)
    // The machine goes under the model and the folder under the plan limits
    return stacked([model!, ...(limits ? [limits] : []), ...rest.reverse()])
  }

  const [largest, ...smaller] = SIZES
  const smallest = SIZES.at(-1)!
  const forms = isShort
    ? [
        ...SIZES.map(size => () => inLine(size, true)),
        () => inLine(smallest, true, false),
        ...SIZES.map(size => () => inPairs(size, true)),
      ]
    : [
        () => inLine(largest!, true),
        () => [path, ...inLine(largest!, false)],
        ...smaller.map(size => () => [path, ...inLine(size, false)]),
        () => [path, ...inLine(smallest, false, false)],
        ...SIZES.map(size => () => [path, ...inPairs(size, false)]),
      ]
  for (const form of forms) {
    const rows = form()
    if (rows.length <= maxRows && rows.every(row => widthOf(row) <= width)) return rows
  }
  return layout(view, width, maxRows)
}
