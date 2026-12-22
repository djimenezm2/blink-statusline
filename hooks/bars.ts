import { plain } from './parts'
import type { Part } from './parts'

/** The color of a level and the darker one for the tip of its bar, the same with 256 colors and with all */
type Level = { color: string; tip: string }

const GREEN_LEVEL: Level = { color: '#afd7af', tip: '#7faf7f' }
const YELLOW_LEVEL: Level = { color: '#ffd7af', tip: '#d7af7f' }
const RED_LEVEL: Level = { color: '#ffafaf', tip: '#d77f7f' }
const FREE = '#3a3a3a'

export const GREEN = GREEN_LEVEL.color
export const YELLOW = YELLOW_LEVEL.color

const HEIGHTS = ' ▁▂▃▄▅▆▇█'

/** Give the level of a percentage, green under 70, yellow from 70 and red from 90 */
function levelOf(percent: number): Level {
  const whole = Math.round(percent)
  return whole >= 90 ? RED_LEVEL : whole >= 70 ? YELLOW_LEVEL : GREEN_LEVEL
}

/** Draw a bar of the given length, where the tip is the cell being filled and there is none at 0% nor at 100% */
export function bar(percent: number, length: number): Part[] {
  const { color, tip } = levelOf(percent)
  const reached = Math.ceil((Math.min(100, percent) / 100) * length)
  const tips = percent > 0 && percent < 100 ? 1 : 0
  return [
    { text: '▆'.repeat(reached - tips), color },
    { text: '▆'.repeat(tips), color: tip },
    { text: '▆'.repeat(length - reached), color: FREE },
  ]
}

/** Draw an upright bar one character wide, at the nearest eighth of its height */
export function uprightBar(percent: number): Part[] {
  const height = Math.round((Math.min(100, percent) / 100) * 8)
  return [{ text: HEIGHTS[height]!, color: levelOf(percent).color, backgroundColor: FREE }]
}

/** Draw an upright bar as tall as the lying ones, which leaves a gap to the bar on the row above */
export function stackedBar(percent: number): Part[] {
  const height = Math.round((Math.min(100, percent) / 100) * 6)
  return [height === 0 ? { text: '▁', color: FREE } : { text: HEIGHTS[height]!, color: levelOf(percent).color }]
}

/** Write a percentage in its color, with spaces up to the width of "100%" after it */
export function percentText(percent: number): Part[] {
  const text = `${Math.round(percent)}%`
  return [{ text, color: levelOf(percent).color, isBold: true }, plain(' '.repeat(4 - text.length))]
}
