import { bar, chart, levelOf, percentText, stepsInUse, uprightBar } from './bars'
import type { Level } from './bars'
import { ACCENT, branchCounts, layout, shortTime, withShortFolder } from './layout'
import { paceOf } from './pace'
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
const LIMITS = [['5h', 'fiveHour', 5 * 3600], ['7d', 'sevenDay', 7 * 86400]] as const

/** The widest card a folder can have in a terminal where the other cards had to shrink */
const LONGEST_FOLDER_CARD = 30

const label = (text: string): Part => ({ text, color: '#8a8a8a' })
const strong = (text: string): Part => ({ text, color: '#e4e4e4', isBold: true })
const space = (columns: number): Part => plain(' '.repeat(Math.max(0, columns)))

/** Paint two rows as a card of the given width, or as wide as its widest row */
function paint(rows: Card, color: string, width = 0): Card {
  const inside = Math.max(width - 2, ...rows.map(widthOf))
  return rows.map(row =>
    [plain(' '), ...row, space(inside - widthOf(row) + 1)].map(part => ({ ...part, backgroundColor: part.backgroundColor ?? color })),
  ) as Card
}

/** Write one text at each end of both rows, with the right ones aligned */
function spread(left: Card, right: Card): Card {
  const [leftWidth, rightWidth] = [left, right].map(side => Math.max(...side.map(widthOf)))
  return left.map((row, i) => [...row, space(leftWidth! - widthOf(row) + 2 + rightWidth! - widthOf(right[i]!)), ...right[i]!]) as Card
}

/** Write the time that is left at this pace with its largest unit, as ~2d, ~8h or ~54m */
function roughTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  if (minutes >= 1440) return `~${Math.floor(minutes / 1440)}d`
  return minutes >= 60 ? `~${Math.floor(minutes / 60)}h` : `~${minutes}m`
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

/** Draw a bar with a white mark where the use should be now */
function paceBar(percent: number, expected: number, length: number, { color, tip }: Level): Part[] {
  const used = stepsInUse(percent, length)
  const mark = Math.min(length - 1, Math.round((expected / 100) * length))
  return Array.from({ length }, (_, i) => {
    if (i === mark) return { text: '┃', color: '#ffffff', isBold: true }
    return { text: '▆', color: i >= used ? FREE : i === used - 1 && percent < 100 ? tip : color }
  })
}

/** Write a plan limit with its pace, and when it runs out if that comes before it starts over */
function limitRow({ percents, resets }: View, [name, key, whole]: (typeof LIMITS)[number], length: number): Part[] {
  const percent = percents[key]
  if (percent === undefined) return []
  const left = resets[key]
  if (left === undefined) return [label(`${name} `), ...cardBar(percent, length), ...percentText(percent)]

  const { expected, runsOutIn } = paceOf(percent, left, whole)
  // A limit that runs out early is yellow, and red when its use is far ahead of its time
  const level = levelOf(runsOutIn === undefined ? percent : Math.max(percent, percent > expected + 10 ? 90 : 70))
  const end = runsOutIn === undefined ? label(`↻ ${shortTime(left)}`) : { text: `out in ${roughTime(runsOutIn)}`, color: level.color }
  return [
    label(`${name} `),
    ...withSpace(paceBar(percent, expected, length, level)),
    { text: `${Math.round(percent)}%`.padEnd(5), color: level.color, isBold: true },
    end,
  ]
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

const branchOf = ({ branch }: View): Part[] => (branch ? [{ text: branch.name, color: ACCENT }, ...branchCounts(branch)] : [])

/** Write the folder and the branch in one row */
function pathRow(view: View): Part[] {
  return [{ text: view.folder, isBold: true }, ...(view.branch ? [label(' · '), ...branchOf(view)] : [])]
}

const beside = (blocks: Card[]): Part[][] =>
  [0, 1].map(row => blocks.flatMap((block, i) => (i === 0 ? block[row]! : [plain(' '), ...block[row]!])))

/** Place the cards in pairs, one pair under the other, with both columns aligned */
function stacked(blocks: { rows: Card; color: string }[]): Part[][] {
  const widths = [0, 1].map(column =>
    Math.max(0, ...blocks.filter((_, i) => i % 2 === column).map(({ rows }) => 2 + Math.max(...rows.map(widthOf)))),
  )
  const painted = blocks.map(({ rows, color }, i) => paint(rows, color, widths[i % 2]))
  return Array.from({ length: Math.ceil(painted.length / 2) }, (_, i) => beside(painted.slice(2 * i, 2 * i + 2))).flat()
}

/**
 * Place every card in the first form that fits the given columns and rows
 *
 * A folder that fits has its card beside the others, or under them in a narrow terminal, and a long one takes a first
 * row of its own. The bars get shorter first and the companion leaves last, before the cards go one under the other
 */
export function cards(view: View, width: number, maxRows: number, companion: Card): Part[][] {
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
  const inRow = (size: Size, hasFolder: boolean, hasCompanion = view.hasCompanion) =>
    beside([...(hasCompanion ? [companion] : []), ...blocksOf(size, hasFolder).map(({ rows, color }) => paint(rows, color))])
  const inPairs = (size: Size, hasFolder: boolean) => {
    const [model, limits, ...rest] = blocksOf(size, hasFolder)
    // The machine goes under the model and the folder under the plan limits
    return stacked([model!, ...(limits ? [limits] : []), ...rest.reverse()])
  }

  const [largest, ...smaller] = SIZES
  const smallest = SIZES.at(-1)!
  const forms = isShort
    ? [
        ...SIZES.map(size => () => inRow(size, true)),
        () => inRow(smallest, true, false),
        ...SIZES.map(size => () => inPairs(size, true)),
      ]
    : [
        () => inRow(largest!, true),
        () => [path, ...inRow(largest!, false)],
        ...smaller.map(size => () => [path, ...inRow(size, false)]),
        () => [path, ...inRow(smallest, false, false)],
        ...SIZES.map(size => () => [path, ...inPairs(size, false)]),
      ]
  for (const form of forms) {
    const rows = form()
    if (rows.length <= maxRows && rows.every(row => widthOf(row) <= width)) return rows
  }
  return layout(view, width, maxRows)
}
