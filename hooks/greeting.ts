import { pixels } from './companion'
import { ACCENT, COLORS, ROWS_HAND_DOWN, ROWS_HAND_UP } from './mascot'
import { joined } from './parts'
import type { Part } from './parts'

const PIXEL_ROWS = 10
const FIGURE_COLUMNS = 17
/** How many rows below the top the text starts, which centers it on the figure */
const TEXT_TOP = 1

const TITLE = 'Status Line'
const TEXTS = [TITLE, 'by David Jimenez', 'github.com/djimenezm2']
/** The letters a version usually adds to the title, as in " v1.0.1" */
const VERSION_LETTERS = 7
const COLUMNS = Math.max(...TEXTS.map(text => text.length))
const SHINE_COLUMNS = 3

const RISE_PIXELS_PER_FRAME = 2
const RISE_FRAMES = PIXEL_ROWS / RISE_PIXELS_PER_FRAME
const LETTERS_PER_FRAME = 4
const TYPE_FRAMES = Math.ceil((TEXTS.join('').length + VERSION_LETTERS) / LETTERS_PER_FRAME)
const SHINE_START = RISE_FRAMES + TYPE_FRAMES + 1
const SHINE_COLUMNS_PER_FRAME = 3
const SHINE_FRAMES = Math.ceil((COLUMNS + SHINE_COLUMNS) / SHINE_COLUMNS_PER_FRAME)

/** How long each frame stays on screen in milliseconds, the shortest time in which the terminal draws every one */
export const FRAME_MS = 100

/** How many frames the greeting has, the last three hold the finished drawing */
export const FRAMES = SHINE_START + SHINE_FRAMES + 3

/** How many terminal columns the greeting takes, the figure, the divider and the text */
export const WIDTH = FIGURE_COLUMNS + 3 + COLUMNS

/** How many terminal rows the greeting takes */
export const ROWS = PIXEL_ROWS / 2

/** Draw one terminal row of the mascot, two pixels high, while it rises from below, waves, blinks and its cursor turns on and off */
export function figureRow(frame: number, row: number): Part[] {
  const drawing = Math.floor(frame / 3) % 2 === 1 ? ROWS_HAND_UP : ROWS_HAND_DOWN
  const isBlinking = frame % 14 >= 12
  const isCursorOff = Math.floor(frame / 4) % 2 === 1
  const hidden = Math.max(0, RISE_FRAMES - 1 - frame) * RISE_PIXELS_PER_FRAME
  const line = (y: number) => {
    const letters = [...(drawing[y - hidden] ?? '.'.repeat(FIGURE_COLUMNS))]
    return letters.map((letter, x) => {
      // The upper half of an eye takes the color of the body, so the eyes close to a line
      if (isBlinking && 'WE'.includes(letter) && drawing[y - hidden + 1]?.[x] === 'E') return 'M'
      return isCursorOff && letter === 'Y' ? 'y' : letter
    })
  }
  return joined(pixels([line(row * 2).join(''), line(row * 2 + 1).join('')], COLORS)[0]!)
}

/** Tell whether the divider already reaches a row, it grows down as the figure rises */
export function hasDivider(frame: number, row: number): boolean {
  return frame >= row * 2
}

/**
 * Draw one row of the text in the colors of the terminal, with the version beside the title, written letter by letter and
 * then crossed by a shine, over a line of the color of the mascot that draws itself
 */
export function textRow(frame: number, screenRow: number, version: string): Part[] {
  const row = screenRow - TEXT_TOP
  if (row < 0) return []
  const elapsed = Math.max(0, frame - RISE_FRAMES)
  const texts = version ? [`${TITLE} v${version}`, ...TEXTS.slice(1)] : TEXTS
  const text = texts[row]
  if (text === undefined) {
    return [{ text: '━'.repeat(Math.min(COLUMNS, Math.floor((elapsed * COLUMNS) / TYPE_FRAMES))), color: ACCENT }]
  }

  const written = elapsed * LETTERS_PER_FRAME - texts.slice(0, row).join('').length
  const isWriting = frame >= RISE_FRAMES && written >= 0 && written < text.length
  const shineAt = (frame - SHINE_START) * SHINE_COLUMNS_PER_FRAME - SHINE_COLUMNS
  const cells = [...text.slice(0, Math.max(0, written))].map((letter, x): Part => {
    const isShining = x >= shineAt && x < shineAt + SHINE_COLUMNS && frame >= SHINE_START
    return isShining
      ? { text: letter, color: ACCENT, isBold: true }
      : { text: letter, isBold: row === 0 && x < TITLE.length, isDim: row === TEXTS.length - 1 || (row === 0 && x >= TITLE.length) }
  })
  return joined(isWriting ? [...cells, { text: '▌', color: ACCENT }] : cells)
}
