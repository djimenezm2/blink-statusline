import { cardBar, CHART_LENGTH, chart, lowBar, percentText } from './bars'
import { COMPANION_WIDTH } from './companion'
import { ACCENT, branchCounts, limitTextWidth, shortTime, withShortFolder } from './layout'
import { plain, widthOf } from './parts'
import type { Part } from './parts'
import type { View } from '../types'

/** A block of color with two rows of figures */
type Card = [Part[], Part[]]

const LIGHT_CARD = '#303030'
const DARK_CARD = '#262626'
const CONTEXT_LENGTH = 10
const LIMIT_LENGTH = 12
const SHORT_CHART_LENGTH = 10
/** The columns of the prompt box that its text does not use, with one more for the cursor */
const PROMPT_MARGIN = 4
const LIMITS = [['5h', 'fiveHour'], ['7d', 'sevenDay']] as const

/** How many rows the cards take, two of figures between two of padding */
export const CARD_ROWS = 4

const label = (text: string): Part => ({ text, color: '#8a8a8a' })
const strong = (text: string): Part => ({ text, color: '#e4e4e4', isBold: true })
const space = (columns: number): Part => plain(' '.repeat(Math.max(0, columns)))

/** Paint some parts with the color of a card, except the ones that already have a color behind */
const onCard = (parts: Part[], color: string): Part[] =>
  parts.map(part => ({ ...part, backgroundColor: part.backgroundColor ?? color }))

/** Paint two rows as a card as wide as its widest one, with a quarter of a row of padding above and below */
function paint(rows: Card, color: string): Part[][] {
  const inside = Math.max(...rows.map(widthOf))
  const [top, bottom] = rows.map(row => onCard([plain(' '), ...row, space(inside - widthOf(row) + 1)], color))
  return [
    [{ text: '▂'.repeat(inside + 2), color }],
    top!,
    bottom!,
    // The colors are swapped, so the card is the upper quarter and the rest keeps the color of the terminal
    [{ text: '▆'.repeat(inside + 2), color, isInverse: true }],
  ]
}

/** Write a text at the end of each row, both aligned to the right */
function spread(left: Card, right: [Part, Part]): Card {
  const inside = Math.max(...left.map((row, i) => widthOf(row) + 1 + right[i]!.text.length))
  return left.map((row, i) => [...row, space(inside - widthOf(row) - right[i]!.text.length), right[i]!]) as Card
}

/** Write the model over the context, with how long the session is open and what it cost at the right */
function modelRows({ model, effort, isFast, seconds, cost, percents: { context } }: View): Card {
  const name = [{ text: model, color: ACCENT, isBold: true }, ...(effort ? [label(` ${effort}`)] : []), ...(isFast ? [label(' fast')] : [])]
  const used = context === undefined ? [label('—')] : [...cardBar(context, CONTEXT_LENGTH, 'lower', true, LIGHT_CARD), plain(' '), ...percentText(context)]
  const time = seconds < 60 ? `${seconds}s` : shortTime(seconds)
  return spread([[...name, plain(' ')], [label('ctx '), ...used]], [label(`${time} up`), label(`$${cost.toFixed(2)}`)])
}

/** Write both plan limits, or the only one with its reset below, or undefined when Claude Code sends none */
function limitRows({ percents, resets }: View): Card | undefined {
  const known = LIMITS.filter(([, key]) => percents[key] !== undefined)
  const rows = known.map(([name, key], i) => {
    const drawn = cardBar(percents[key]!, LIMIT_LENGTH, i === 0 ? 'upper' : 'lower', known.length === 1, DARK_CARD)
    return [label(`${name} `), ...drawn, plain(' '), ...percentText(percents[key]!, limitTextWidth(percents))]
  })
  const lefts = known.map(([, key]) => resets[key]).map(left => (left === undefined ? '' : shortTime(left)))
  const [first, second] = rows
  if (!first) return undefined
  if (!second) return [first, lefts[0] ? [label(`resets in ${lefts[0]}`)] : []]
  return rows.map((row, i) => (lefts[i] ? [...row, label(` ↻ ${lefts[i]}`)] : row)) as Card
}

/** Write the processor over the memory and the swap over the disk, or undefined while none is known */
function machineRows({ percents, history }: View, chartLength: number): Card | undefined {
  const rows = ([['cpu', 'swap'], ['ram', 'disk']] as const).map(([moving, still]) => {
    const [first, second] = [percents[moving], percents[still]]
    return [
      ...(first === undefined ? [] : [label(`${moving} `), ...chart(history?.[moving] ?? [], chartLength), plain(' '), ...percentText(first)]),
      ...(second === undefined ? [] : [label(` ${still} `), ...lowBar(second), plain(' '), ...percentText(second)]),
    ]
  }) as Card
  return rows.some(row => row.length > 0) ? rows : undefined
}

/** Write the whole folder and the branch in one row, cut only when they do not fit in the given columns */
export function folderStrip(view: View, width: number): Part[] {
  const rowOf = ({ folder, branch }: View): Part[] => {
    const name = branch ? [{ text: branch.name, color: ACCENT }, ...branchCounts(branch)] : [label('not in a git repo')]
    return [plain(' '), strong(folder), ...(branch === undefined ? [] : [label('  ·  '), ...name]), plain(' ')]
  }
  return onCard(rowOf(withShortFolder({ ...view, folder: view.path }, width, rowOf)), LIGHT_CARD)
}

/**
 * Tell whether the row over the prompt is free, with the prompt box in a single row and no menu over it
 *
 * The menus open while a command that starts with / or a name after @ is being written
 */
export function isFolderRowFree(draft: string, cursor: number, columns: number): boolean {
  const hasMenu = draft.startsWith('/') || /(^|\s)@\S*$/.test(draft.slice(0, cursor))
  return !hasMenu && !draft.includes('\n') && widthOf([plain(draft)]) < columns - PROMPT_MARGIN
}

/** Place blocks with the same number of rows side by side */
const beside = (blocks: Part[][][]): Part[][] =>
  Array.from({ length: CARD_ROWS }, (_, row) => blocks.flatMap((block, i) => (i === 0 ? block[row]! : [plain(' '), ...block[row]!])))

/**
 * Place every card side by side and tell whether the companion fits beside them, or give undefined when the cards do
 * not fit in the given columns and rows
 *
 * In a narrower terminal the charts get shorter first and then the companion leaves
 */
export function fitCards(view: View, width: number, maxRows: number): { rows: Part[][]; hasCompanion: boolean } | undefined {
  if (maxRows < CARD_ROWS) return undefined
  const [model, limits] = [modelRows(view), limitRows(view)]
  const form = (chartLength: number, hasCompanion: boolean) => {
    const machine = machineRows(view, chartLength)
    const rows = beside([
      paint(model, LIGHT_CARD),
      ...(limits ? [paint(limits, DARK_CARD)] : []),
      ...(machine ? [paint(machine, DARK_CARD)] : []),
    ])
    const columns = widthOf(rows[0]!) + (hasCompanion ? COMPANION_WIDTH + 1 : 0)
    return columns <= width ? { rows, hasCompanion } : undefined
  }
  return form(CHART_LENGTH, view.hasCompanion) ?? form(SHORT_CHART_LENGTH, view.hasCompanion) ?? form(SHORT_CHART_LENGTH, false)
}

/** Draw the companion at the left of the cards when it fits beside them */
export const withCompanion = ({ rows, hasCompanion }: { rows: Part[][]; hasCompanion: boolean }, companion: Part[][]): Part[][] =>
  hasCompanion ? beside([companion, rows]) : rows
