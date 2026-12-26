import { CARD_BAR_LENGTH, cardBar, CHART_LENGTH, chart, isFlat, lowBar, percentText, toneOf } from './bars'
import { COMPANION_WIDTH } from './companion'
import { fittingFolder } from './folder'
import { shortTime } from './layout'
import { ACCENT, CARD, cutEnd, label, LETTERS, onCard, plain, strong, widthOf } from './parts'
import type { Part } from './parts'
import type { Sky, View } from '../types'

/** A block of color with two rows of figures */
type Card = [Part[], Part[]]

const SHORT_CHART_LENGTH = 10
const EFFORT = '#4cd7d7'
const FAST = '#ffd77f'
const LIMITS = [['5h', 'fiveHour'], ['7d', 'sevenDay']] as const
const MACHINE = [[['CPU', 'cpu'], ['SWP', 'swap']], [['RAM', 'ram'], ['DSK', 'disk']]] as const

/** The columns of a plan limit with another one at its right, which leave two spaces after its number and one after 100% */
const LIMIT_COLUMNS = '5h '.length + CARD_BAR_LENGTH + ' 100% '.length

/** The columns the names of the session and the computer keep when they are cut, and the ones between the cards and what goes at their right */
const SHORTEST_SESSION = 6
const SHORTEST_COMPUTER = 12
const END_GAP = 2

/** How many rows the cards take, two of figures between two of padding */
const CARD_ROWS = 4

/** Give the color of the number of a lying bar, the one of the bar or the one of the letters when nothing is in use */
const lyingColor = (percent: number) => (Math.round(percent) <= 0 ? LETTERS : toneOf(percent))

/** Give the color of the number of an upright bar, the one of the bar or the one of the letters when it has no height */
const uprightColor = (percent: number) => (isFlat(percent) ? LETTERS : toneOf(percent))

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
  const name = [{ text: model, color: ACCENT, isBold: true }, ...(effort ? [{ text: ` ${effort}`, color: EFFORT }] : []), ...(isFast ? [{ text: ' fast', color: FAST }] : [])]
  const used = context === undefined ? [label('—')] : [...cardBar(context), plain(' '), ...percentText(context, lyingColor(context))]
  const time = seconds < 60 ? `${seconds}s` : shortTime(seconds)
  return spread([[...name, plain(' ')], [label('CTX '), ...used]], [label(`${time} UP`), label(`$${cost.toFixed(2)}`)])
}

/** Write each plan limit over its time left, which goes in the middle of its bar, or undefined when Claude Code sends none */
function limitRows({ percents, resets }: View): Card | undefined {
  const known = LIMITS.filter(([, key]) => percents[key] !== undefined)
  if (known.length === 0) return undefined
  const columns = known.map(([name, key], i): Card => {
    const [percent, seconds] = [percents[key]!, resets[key]]
    const used = [label(`${name} `), ...cardBar(percent), plain(' '), ...percentText(percent, lyingColor(percent))]
    const left = seconds === undefined ? '' : `↻ ${shortTime(seconds)}`
    const reset = [space(name.length + 1 + Math.floor((CARD_BAR_LENGTH - left.length) / 2)), label(left)]
    const width = i < known.length - 1 ? LIMIT_COLUMNS : widthOf(used)
    return [[...used, space(width - widthOf(used))], [...reset, space(width - widthOf(reset))]]
  })
  return [columns.flatMap(([used]) => used), columns.flatMap(([, reset]) => reset)]
}

/** Write the processor over the memory and the swap over the disk, or undefined while none is known */
function machineRows({ percents, history }: View, chartLength: number): Card | undefined {
  const rows = MACHINE.map(([[movingName, moving], [stillName, still]]) => {
    const [first, second] = [percents[moving], percents[still]]
    return [
      ...(first === undefined ? [] : [label(`${movingName} `), ...chart(history?.[moving] ?? [], chartLength), plain(' '), ...percentText(first, uprightColor(first))]),
      ...(second === undefined ? [] : [label(` ${stillName} `), ...lowBar(second), plain(' '), ...percentText(second, uprightColor(second))]),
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

/** The icon of each sky from the Nerd Fonts, the one any font has, and its color */
const SKIES: Record<Sky, [string, string, string]> = {
  sun: ['\u{f0599}', '☼', '#ffd74c'],
  moon: ['\u{f0594}', '☾', '#e8e2c4'],
  sunAndClouds: ['\u{f0595}', '≈', '#ffd74c'],
  moonAndClouds: ['\u{f0f31}', '≈', '#e8e2c4'],
  clouds: ['\u{f0590}', '≈', '#b8c0c8'],
  fog: ['\u{f0591}', '≡', '#b8c0c8'],
  rain: ['\u{f0597}', '⋮', '#7fb8dd'],
  storm: ['\u{f0593}', 'ϟ', '#ffd74c'],
  snow: ['\u{f0598}', '❆', '#d8eef8'],
}
const CLOCK = ['\u{f0150}', '◷'] as const

/** Give the first way to write something that fits, or nothing */
const fitting = (ways: Part[][], width: number): Part[] => ways.find(way => widthOf(way) <= width) ?? []

/** Give the ways to write the city, with its country and alone, or how to choose one until the person does */
function placeTexts({ place, isRemote }: View): string[] {
  if (place === 'off') return []
  if (place) return [[place.city, place.country].filter(part => part).join(', '), place.city]
  // Over SSH the city of the connection is the one of the other computer, so it is written by hand
  const command = `/blink weather ${isRemote ? '<city>' : 'here'}`
  return [`Set your city with ${command}`, command]
}

/** Write the time, the weather and the city, leaving out the country, then the city and then the weather where they do not fit */
function clockRow(view: View, width: number): Part[] {
  const { time, weather, hasFontIcons } = view
  if (time === undefined) return []
  const divider = label(' · ')
  const clock = [label(`${CLOCK[hasFontIcons ? 0 : 1]} `), strong(time)]
  const [icon, symbol, color] = weather ? SKIES[weather.sky] : []
  const now = weather ? [...clock, divider, { text: (hasFontIcons ? icon : symbol)!, color }, strong(` ${weather.degrees}°`)] : clock
  return fitting([...placeTexts(view).map(place => [...now, divider, label(place)]), now, clock], width)
}

/** Place blocks with the same number of rows side by side */
const beside = (blocks: Part[][][]): Part[][] =>
  Array.from({ length: CARD_ROWS }, (_, row) => blocks.flatMap((block, i) => (i === 0 ? block[row]! : [plain(' '), ...block[row]!])))

/** The rows of the cards, with whether the companion fits beside them and whether the folder is in them */
export type Cards = { rows: Part[][]; hasCompanion: boolean; hasFolder: boolean }

/**
 * Place every card side by side, or give undefined when they do not fit in the given columns and rows
 *
 * At the right edge go the names of the session and the computer, below them the time with the weather and the city,
 * and in the last row the folder with its branch, which is left out where it does not fit even when it is cut. In a
 * narrower terminal the names are cut first, then the charts get shorter, then the companion leaves and at last the names
 */
export function fitCards(view: View, width: number, maxRows: number): Cards | undefined {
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
    const names = isNamed ? namesRow(view, free - END_GAP) : []
    if (!names) return undefined
    const folder = fitting([fittingFolder(view, free - END_GAP)], free - END_GAP)
    const beyond = [names, clockRow(view, free - END_GAP), [], folder]
    const hasFolder = folder.length > 0
    if (beyond.every(row => row.length === 0)) return { rows, hasCompanion, hasFolder }
    return { rows: rows.map((row, i) => [...row, space(free - widthOf(beyond[i]!)), ...beyond[i]!]), hasCompanion, hasFolder }
  }
  return form(CHART_LENGTH, view.hasCompanion) ?? form(SHORT_CHART_LENGTH, view.hasCompanion) ?? form(SHORT_CHART_LENGTH, false) ??
    form(SHORT_CHART_LENGTH, false, false)
}

/** Draw the companion at the left of the cards when it fits beside them */
export const withCompanion = ({ rows, hasCompanion }: Cards, companion: Part[][]): Part[][] =>
  hasCompanion ? beside([companion, rows]) : rows
