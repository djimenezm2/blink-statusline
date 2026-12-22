import { COLORS } from './mascot'
import { plain } from './parts'
import type { Part } from './parts'

/** What the companion does, which follows what the session does */
export type Pose = 'works' | 'thinks' | 'needsYou' | 'rests'

/** The frames of each pose and the milliseconds each one lasts */
export const POSES: Record<Pose, { frames: number; ms: number }> = {
  works: { frames: 4, ms: 450 },
  thinks: { frames: 8, ms: 450 },
  needsYou: { frames: 4, ms: 450 },
  rests: { frames: 1, ms: 0 },
}

const BODY_WIDTH = 8
const SIGN_WIDTH = 9
export const COMPANION_WIDTH = BODY_WIDTH + SIGN_WIDTH

const CURSOR_ON = '...YY...'
const CURSOR_OFF = '...yy...'
const HEAD = '..LLLM..'
const EYES = '.MEMMEM.'
const EYES_LEFT = '.MEMEMM.'
const EYES_RIGHT = '.MMEMEM.'
const CHEEKS = '.CMMMMC.'
/** The back of the computer, which covers the lower half of the body */
const COMPUTER = ['.KKKKKK.', 'kKKooKKk']
const COMPUTER_COLORS = { K: '#8a8a8a', k: '#5f5f5f', o: '#d0d0d0' }
const ASLEEP_COLORS = { L: COLORS.D!, M: COLORS.D!, E: COLORS.M!, C: '#af7f7f' }

/** Draw rows of pixels in half as many rows of text, two pixels in each character */
export function pixels(rows: string[], colors: Record<string, string>): Part[][] {
  return Array.from({ length: rows.length / 2 }, (_, y) =>
    [...rows[2 * y]!].map((letter, x): Part => {
      const [top, bottom] = [colors[letter], colors[rows[2 * y + 1]![x]!]]
      if (top) return bottom ? { text: '▀', color: top, backgroundColor: bottom } : { text: '▀', color: top }
      return bottom ? { text: '▄', color: bottom } : plain(' ')
    }),
  )
}

const sign = (text: string, color: string, backgroundColor: string): Part[] => [
  plain(' '),
  { text: ` ${text} `, color, backgroundColor, isBold: true },
]

/** Give the body and what is written beside it, in two rows */
function scene(pose: Pose, frame: number): { body: Part[][]; signs: [Part[], Part[]] } {
  if (pose === 'works') {
    // The eyes follow the letters it writes
    const body = pixels([HEAD, frame < 2 ? EYES_LEFT : EYES_RIGHT, ...COMPUTER], { ...COLORS, ...COMPUTER_COLORS })
    return { body, signs: [sign(`${'code'.slice(0, frame + 1)}▌`.padEnd(5), '#7fd77f', '#303030'), []] }
  }
  if (pose === 'thinks') {
    const body = pixels([frame % 4 < 2 ? CURSOR_ON : CURSOR_OFF, HEAD, frame < 4 ? EYES_RIGHT : EYES_LEFT, CHEEKS], COLORS)
    const dots = '·'.repeat((frame + 1) % 4).padEnd(3)
    return { body, signs: [sign(dots, '#ffffff', '#4e4e4e'), [{ text: '°', color: '#767676' }]] }
  }
  if (pose === 'needsYou') {
    // The second frame is a small jump, one pixel up
    const body = frame === 1 ? [HEAD, EYES, CHEEKS, '........'] : [frame === 2 ? CURSOR_OFF : CURSOR_ON, HEAD, EYES, CHEEKS]
    return { body: pixels(body, COLORS), signs: [sign('hey!', '#262626', '#ffd74c'), []] }
  }
  const body = pixels([CURSOR_OFF, HEAD, EYES, CHEEKS], { ...COLORS, ...ASLEEP_COLORS })
  return { body, signs: [[{ text: '   Z', color: '#8a8a8a', isBold: true }], [{ text: ' z', color: '#8a8a8a' }]] }
}

/** Draw the companion in a pose, in two rows of text */
export function companion(pose: Pose, frame: number): [Part[], Part[]] {
  const { body, signs } = scene(pose, frame)
  const [top, bottom] = signs.map((row, i) => {
    const width = row.reduce((columns, part) => columns + part.text.length, 0)
    return [...body[i]!, ...row, plain(' '.repeat(SIGN_WIDTH - width))]
  })
  return [top!, bottom!]
}
