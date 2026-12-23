import { cardBar, CHART_LENGTH, chart, lowBar, percentText } from './bars'
import { COMPANION_WIDTH } from './companion'
import { limitTextWidth, shortTime } from './layout'
import { ACCENT, CARD, cutEnd, label, onCard, plain, widthOf } from './parts'
import type { Part } from './parts'
import type { View } from '../types'

/** A block of color with two rows of figures */
type Card = [Part[], Part[]]

const CONTEXT_LENGTH = 10
const LIMIT_LENGTH = 12
const SHORT_CHART_LENGTH = 10
const LIMITS = [['5h', 'fiveHour'], ['7d', 'sevenDay']] as const

/** The columns the names of the session and the computer keep when they are cut, and the ones between them and the cards */
const SHORTEST_SESSION = 6
const SHORTEST_COMPUTER = 12
const NAMES_GAP = 2

/** How many rows the cards take, two of figures between two of padding */
const CARD_ROWS = 4

const space = (columns: number): Part => plain(' '.repeat(Math.max(0, columns)))

/** Paint two rows as a card as wide as its widest one, with half a row of padding above and below */
function paint(rows: Card): Part[][] {
  const inside = Math.max(...rows.map(widthOf))
  const [top, bottom] = rows.map(row => onCard([plain(' '), ...row, space(inside - widthOf(row) + 1)]))
  return [
    [{ text: '▄'.repeat(inside + 2), color: CARD }],
    top!,
    bottom!,
    [{ text: '▀'.repeat(inside + 2), color: CARD }],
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
  const used = context === undefined ? [label('—')] : [...cardBar(context, CONTEXT_LENGTH, 'lower', true, CARD), plain(' '), ...percentText(context)]
  const time = seconds < 60 ? `${seconds}s` : shortTime(seconds)
  return spread([[...name, plain(' ')], [label('ctx '), ...used]], [label(`${time} up`), label(`$${cost.toFixed(2)}`)])
}

/** Write both plan limits, or the only one with its reset below, or undefined when Claude Code sends none */
function limitRows({ percents, resets }: View): Card | undefined {
  const known = LIMITS.filter(([, key]) => percents[key] !== undefined)
  const rows = known.map(([name, key], i) => {
    const drawn = cardBar(percents[key]!, LIMIT_LENGTH, i === 0 ? 'upper' : 'lower', known.length === 1, CARD)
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

/** Write the name of the session and the one of the computer, cutting the session first, or undefined where their starts do not fit */
function namesRow({ session, computer }: View, width: number): Part[] | undefined {
  const [sessionWidth, computerWidth] = [session, computer].map(name => widthOf([plain(name ?? '')])) as [number, number]
  const divider = session && computer ? [label(' │ ')] : []
  const room = width - widthOf(divider)
  const sessionRoom = Math.min(sessionWidth, Math.max(Math.min(sessionWidth, SHORTEST_SESSION), room - computerWidth))
  const computerRoom = room - sessionRoom
  if (computerRoom < Math.min(computerWidth, SHORTEST_COMPUTER)) return undefined
  return [
    ...(session ? [{ text: cutEnd(session, sessionRoom), color: ACCENT, isBold: true }] : []),
    ...divider,
    ...(computer ? [label(cutEnd(computer, computerRoom))] : []),
  ]
}

/** The color of the sessions that wait for the person */
const CALL = '#ffd74c'

/** Say which sessions wait for the person in the longest way that fits, or undefined where none does */
function waitingRow({ waiting }: View, width: number): Part[] | undefined {
  if (!waiting) return undefined
  const { names, seconds } = waiting
  const called = (text: string): Part => ({ text, color: CALL, isBold: true })
  const list = (count: number): Part[] => {
    const [first, second] = names
    if (names.length === 1) return [called(first!), label(' needs you')]
    if (count === 1) return [called(first!), label(` and ${names.length - 1} more need you`)]
    const others = names.length - 2
    return [called(first!), label(others ? ', ' : ' and '), called(second!), label(`${others ? ` and ${others} more` : ''} need you`)]
  }
  const time = label(`, waiting ${shortTime(seconds)}`)
  const whole = [[...list(2), time], [...list(1), time], list(1)].find(way => widthOf(way) <= width)
  if (whole) return whole
  const [first, words] = list(1) as [Part, Part]
  const room = width - widthOf([words])
  if (room >= SHORTEST_SESSION) return [{ ...first, text: cutEnd(first.text, room) }, words]
  const count = [called(`${names.length} sessions`), label(' need you')]
  return names.length > 1 && widthOf(count) <= width ? count : undefined
}

/** Place blocks with the same number of rows side by side */
const beside = (blocks: Part[][][]): Part[][] =>
  Array.from({ length: CARD_ROWS }, (_, row) => blocks.flatMap((block, i) => (i === 0 ? block[row]! : [plain(' '), ...block[row]!])))

/**
 * Place every card side by side and tell whether the companion fits beside them, or give undefined when the cards do
 * not fit in the given columns and rows
 *
 * The names of the session and the computer go over them at the right edge, and the sessions that wait go below the
 * names. In a narrower terminal the names are cut first, then the charts get shorter, then the companion leaves and at
 * last the names
 */
export function fitCards(view: View, width: number, maxRows: number): { rows: Part[][]; hasCompanion: boolean } | undefined {
  if (maxRows < CARD_ROWS) return undefined
  const [model, limits] = [modelRows(view), limitRows(view)]
  const hasNames = view.session !== undefined || view.computer !== undefined
  const form = (chartLength: number, hasCompanion: boolean, isNamed = hasNames) => {
    const machine = machineRows(view, chartLength)
    const rows = beside([
      paint(model),
      ...(limits ? [paint(limits)] : []),
      ...(machine ? [paint(machine)] : []),
    ])
    const free = width - widthOf(rows[0]!) - (hasCompanion ? COMPANION_WIDTH + 1 : 0)
    if (free < 0) return undefined
    const names = isNamed ? namesRow(view, free - NAMES_GAP) : []
    if (!names) return undefined
    const beyond = [names, waitingRow(view, free - NAMES_GAP) ?? []]
    if (beyond.every(row => row.length === 0)) return { rows, hasCompanion }
    return { rows: rows.map((row, i) => [...row, space(free - widthOf(beyond[i] ?? [])), ...(beyond[i] ?? [])]), hasCompanion }
  }
  return form(CHART_LENGTH, view.hasCompanion) ?? form(SHORT_CHART_LENGTH, view.hasCompanion) ?? form(SHORT_CHART_LENGTH, false) ??
    form(SHORT_CHART_LENGTH, false, false)
}

/** Draw the companion at the left of the cards when it fits beside them */
export const withCompanion = ({ rows, hasCompanion }: { rows: Part[][]; hasCompanion: boolean }, companion: Part[][]): Part[][] =>
  hasCompanion ? beside([companion, rows]) : rows
