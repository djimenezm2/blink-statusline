import { plain } from './parts'
import type { Part } from './parts'

/** A color with its light, middle and full tones, from a percentage up to the one where the next color starts */
type Level = { from: number; to: number; tones: readonly [light: string, middle: string, full: string] }

// Each tone turns into a different one of the 256 colors in a terminal without more
const GREEN_LEVEL: Level = { from: 0, to: 70, tones: ['#afd7af', '#7fd77f', '#4caf4c'] }
const YELLOW_LEVEL: Level = { from: 70, to: 90, tones: ['#ffd7af', '#ffd77f', '#ffaf4c'] }
const RED_LEVEL: Level = { from: 90, to: 101, tones: ['#ffafaf', '#ff7f7f', '#ff4c4c'] }
const FREE = '#3a3a3a'
const CARD_FREE = '#585858'

export const GREEN = GREEN_LEVEL.tones[0]
export const YELLOW = YELLOW_LEVEL.tones[0]

const HEIGHTS = ' ▁▂▃▄▅▆▇█'

/** Round a percentage as it is written, between 0 and 100 */
const wholeOf = (percent: number) => Math.max(0, Math.min(100, Math.round(percent)))

/** Give the level of a percentage, green under 70, yellow from 70 and red from 90 */
const levelOf = (percent: number): Level => [RED_LEVEL, YELLOW_LEVEL].find(({ from }) => wholeOf(percent) >= from) ?? GREEN_LEVEL

/** Give the tone of a percentage, which gets nearer to the full one as the next color gets nearer */
export function toneOf(percent: number): string {
  const { from, to, tones } = levelOf(percent)
  return tones[Math.floor(((wholeOf(percent) - from) * 3) / (to - from))]!
}

/** Give how many steps of an upright bar are in use, the nearest to the percentage */
const stepsInUse = (percent: number, steps: number) => Math.round((wholeOf(percent) / 100) * steps)

/**
 * Draw a bar of the given length as its cells in use, the one that is filling up and the free ones
 *
 * The cell that is filling up is light in its first half and middle in the second, and only 100% fills the whole bar
 */
export function bar(percent: number, length: number): [Part, Part, Part] {
  const [light, middle, full] = levelOf(percent).tones
  const used = wholeOf(percent) * length
  const [whole, rest] = [Math.floor(used / 100), used % 100]
  const filling = rest > 0 ? 1 : 0
  return [
    { text: '▆'.repeat(whole), color: full },
    { text: '▆'.repeat(filling), color: rest <= 50 ? light : middle },
    { text: '▆'.repeat(length - whole - filling), color: FREE },
  ]
}

/** Give the color of the last cell in use of a lying bar, or the light tone when none is */
export function tipOf(percent: number, length: number): string {
  const [whole, filling] = bar(percent, length)
  return (filling.text || !whole.text ? filling : whole).color!
}

/** Draw an upright bar as tall as the lying ones, which leaves a gap to the bar on the row above */
export function stackedBar(percent: number): Part[] {
  const height = stepsInUse(percent, 6)
  return [height === 0 ? { text: '▁', color: FREE } : { text: HEIGHTS[height]!, color: toneOf(percent) }]
}

/** The cells of a lying bar in a card, each one ten percent */
export const CARD_BAR_LENGTH = 10

const EIGHTHS = ' ▏▎▍▌▋▊▉'

/**
 * Draw a lying bar in a card as its cells in use, the one that is filling up from left to right and the free ones
 *
 * Every cell is as tall as its row, so two of these bars one over the other would touch
 */
export function cardBar(percent: number): Part[] {
  const used = wholeOf(percent) * CARD_BAR_LENGTH
  const [whole, rest] = [Math.floor(used / 100), used % 100]
  const [color, filling] = [toneOf(percent), rest > 0 ? 1 : 0]
  return [
    { text: '█'.repeat(whole), color },
    { text: EIGHTHS[Math.round((rest * 8) / 100)]!.repeat(filling), color, backgroundColor: CARD_FREE },
    { text: '█'.repeat(CARD_BAR_LENGTH - whole - filling), color: CARD_FREE },
  ]
}

/** Tell if an upright bar in a card has no height, which happens up to 8% */
export const isFlat = (percent: number) => stepsInUse(percent, 6) === 0

/** Draw an upright bar in a card, which leaves a gap to the bar on the row above and is a gray line when it has no height */
export function lowBar(percent: number): Part[] {
  return [isFlat(percent) ? { text: '▁', color: CARD_FREE } : { text: HEIGHTS[stepsInUse(percent, 6)]!, color: toneOf(percent) }]
}

/** How many readings a chart shows */
export const CHART_LENGTH = 15

/** Draw the last readings of a figure as upright bars side by side, the newest at the end and nothing before the first */
export function chart(percents: number[], length = CHART_LENGTH): Part[] {
  const shown = percents.slice(-length)
  return [plain(' '.repeat(length - shown.length)), ...shown.flatMap(lowBar)]
}

/** Write a percentage in the color of its bar, with spaces after it up to the given width, which is the one of "100%" by default */
export function percentText(percent: number, color: string, width = 4): Part[] {
  const text = `${Math.round(percent)}%`
  return [{ text, color, isBold: true }, plain(' '.repeat(Math.max(0, width - text.length)))]
}
