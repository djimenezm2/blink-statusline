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

/** Give how many steps of a bar are in use, the nearest to the percentage, with none only at 0% and all only at 100% */
function stepsInUse(percent: number, steps: number): number {
  if (percent <= 0) return 0
  if (percent >= 100) return steps
  return Math.min(steps - 1, Math.max(1, Math.round((percent / 100) * steps)))
}

/** Draw a bar of the given length, where the tip is the last cell in use and there is none at 0% nor at 100% */
export function bar(percent: number, length: number, free = FREE): Part[] {
  const { color, tip } = levelOf(percent)
  const used = stepsInUse(percent, length)
  const tips = percent > 0 && percent < 100 ? 1 : 0
  return [
    { text: '▆'.repeat(used - tips), color },
    { text: '▆'.repeat(tips), color: tip },
    { text: '▆'.repeat(length - used), color: free },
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

/** How many readings a chart shows */
export const CHART_LENGTH = 12

/** Draw the last readings of a figure as a line of upright bars, the newest at the end and spaces before the first */
export function chart(percents: number[]): Part[] {
  const shown = percents.slice(-CHART_LENGTH)
  return [plain(' '.repeat(CHART_LENGTH - shown.length)), ...shown.map(percent => ({ text: HEIGHTS[Math.max(1, stepsInUse(percent, 8))]!, color: levelOf(percent).color }))]
}

/** Write a percentage in its color, with spaces after it up to the given width, which is the one of "100%" by default */
export function percentText(percent: number, width = 4): Part[] {
  const text = `${Math.round(percent)}%`
  return [{ text, color: levelOf(percent).color, isBold: true }, plain(' '.repeat(Math.max(0, width - text.length)))]
}
