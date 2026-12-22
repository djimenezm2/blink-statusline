import { plain } from './parts'
import type { Part } from './parts'

/** The color of a level and the darker one for the last half cell of its bar, the same with 256 colors and with all */
type Level = { color: string; tip: string }

const GREEN_LEVEL: Level = { color: '#afd7af', tip: '#7faf7f' }
const YELLOW_LEVEL: Level = { color: '#ffd7af', tip: '#d7af7f' }
const RED_LEVEL: Level = { color: '#ffafaf', tip: '#d77f7f' }
const FREE = '#3a3a3a'
const CARD_FREE = '#585858'

export const GREEN = GREEN_LEVEL.color
export const YELLOW = YELLOW_LEVEL.color

const HEIGHTS = ' ▁▂▃▄▅▆▇█'

/** Give the level of a percentage, green under 70, yellow from 70 and red from 90 */
function levelOf(percent: number): Level {
  const whole = Math.round(percent)
  return whole >= 90 ? RED_LEVEL : whole >= 70 ? YELLOW_LEVEL : GREEN_LEVEL
}

/** Give how many steps of a bar are in use, the nearest to the percentage */
const stepsInUse = (percent: number, steps: number) => Math.round((Math.min(percent, 100) / 100) * steps)

/** Draw a bar of the given length to the nearest half cell, where a darker cell at the end is half a cell */
export function bar(percent: number, length: number, free = FREE): Part[] {
  const { color, tip } = levelOf(percent)
  const halves = stepsInUse(percent, length * 2)
  const [whole, half] = [Math.floor(halves / 2), halves % 2]
  return [
    { text: '▆'.repeat(whole), color },
    { text: '▆'.repeat(half), color: tip },
    { text: '▆'.repeat(length - whole - half), color: free },
  ]
}

/** Draw an upright bar one character wide, at the nearest eighth of its height */
export function uprightBar(percent: number): Part[] {
  return [{ text: HEIGHTS[stepsInUse(percent, 8)]!, color: levelOf(percent).color, backgroundColor: FREE }]
}

/** Draw an upright bar as tall as the lying ones, which leaves a gap to the bar on the row above */
export function stackedBar(percent: number): Part[] {
  const height = stepsInUse(percent, 6)
  return [height === 0 ? { text: '▁', color: FREE } : { text: HEIGHTS[height]!, color: levelOf(percent).color }]
}

/**
 * Draw a lying bar in one of the two rows of a card, which leaves an eighth of its row free
 *
 * The free line goes toward the bar of the other row, or to the edge of the card when the bar is alone
 */
export function cardBar(percent: number, length: number, row: 'upper' | 'lower', isAlone: boolean, card: string): Part[] {
  const isFreeBelow = (row === 'upper') !== isAlone
  return bar(percent, length, CARD_FREE).map(({ text, color }) =>
    isFreeBelow
      ? { text: '▁'.repeat(text.length), color: card, backgroundColor: color }
      : { text: '▇'.repeat(text.length), color },
  )
}

/** Draw an upright bar with nothing behind it, which leaves a gap to the bar on the row above */
export function lowBar(percent: number): Part[] {
  return [{ text: HEIGHTS[stepsInUse(percent, 6)]!, color: levelOf(percent).color }]
}

/** How many readings a chart shows */
export const CHART_LENGTH = 15

/** Draw the last readings of a figure as upright bars side by side, the newest at the end and nothing before the first */
export function chart(percents: number[], length = CHART_LENGTH): Part[] {
  const shown = percents.slice(-length)
  return [plain(' '.repeat(length - shown.length)), ...shown.flatMap(lowBar)]
}

/** Write a percentage in its color, with spaces after it up to the given width, which is the one of "100%" by default */
export function percentText(percent: number, width = 4): Part[] {
  const text = `${Math.round(percent)}%`
  return [{ text, color: levelOf(percent).color, isBold: true }, plain(' '.repeat(Math.max(0, width - text.length)))]
}
