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
  rests: { frames: 4, ms: 900 },
}

const BODY_WIDTH = 8
const SIGN_WIDTH = 5
export const COMPANION_WIDTH = BODY_WIDTH + SIGN_WIDTH

const LIGHT_ON = '...YY...'
const LIGHT_OFF = '...yy...'
const HEAD = '..LLLM..'
const EYES = '.MEMMEM.'
const EYES_LEFT = '.MEMEMM.'
const EYES_RIGHT = '.MMEMEM.'
/** The lower half of the body, from the cheeks to the ground */
const BASE = ['.CMMMMC.', 'MMMMMMMM', '.DDDDDD.']
const NOTHING = '........'
/** The back of the computer, which covers the lower half of the body */
const COMPUTER = ['.KKKKKK.', '.KKooKK.', 'kkkkkkkk']
const COMPUTER_COLORS = { K: '#8a8a8a', k: '#5f5f5f', o: '#d0d0d0' }
const ASLEEP_COLORS = { L: COLORS.D!, M: COLORS.D!, E: COLORS.M!, C: '#af7f7f', D: '#4c7f7f' }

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

/** What is written beside the body in each row, from the top */
type Sign = Part[][]

/** Write a word in a bubble that comes out of the body */
function bubble(word: string, color: string, backgroundColor: string, tail = '#767676'): Sign {
  return [[plain(' '), { text: word.padEnd(4), color, backgroundColor, isBold: true }], [{ text: '°', color: tail }]]
}

/** Give the rows of pixels of the body and what is written beside it */
function scene(pose: Pose, frame: number): { body: string[]; colors: Record<string, string>; sign: Sign } {
  if (pose === 'works') {
    // The eyes follow the letters it writes
    const word = `${'code'.slice(0, frame + 1)}${frame < 3 ? '▌' : ''}`
    return {
      body: [LIGHT_ON, HEAD, frame < 2 ? EYES_LEFT : EYES_RIGHT, ...COMPUTER],
      colors: { ...COLORS, ...COMPUTER_COLORS },
      sign: bubble(word, '#7fd77f', '#3a3a3a'),
    }
  }
  if (pose === 'thinks') {
    const body = [frame % 4 < 2 ? LIGHT_ON : LIGHT_OFF, HEAD, frame < 4 ? EYES_RIGHT : EYES_LEFT, ...BASE]
    return { body, colors: COLORS, sign: bubble('·'.repeat((frame + 1) % 4), '#ffffff', '#4e4e4e') }
  }
  if (pose === 'needsYou') {
    // The second frame is a small jump, one pixel up
    const body = frame === 1 ? [HEAD, EYES, ...BASE, NOTHING] : [frame === 2 ? LIGHT_OFF : LIGHT_ON, HEAD, EYES, ...BASE]
    return { body, colors: COLORS, sign: bubble('hey!', '#262626', '#ffd74c', '#ffd74c') }
  }
  const letter = (text: string, from: number): Part[] => (frame < from ? [] : [{ text, color: '#8a8a8a', isBold: true }])
  return {
    body: [LIGHT_OFF, HEAD, EYES, ...BASE],
    colors: { ...COLORS, ...ASLEEP_COLORS },
    sign: [letter('   Z', 2), letter('  z', 1), letter(' z', 0)],
  }
}

/** Draw the companion in a pose, in three rows of text */
export function companion(pose: Pose, frame: number): Part[][] {
  const { body, colors, sign } = scene(pose, frame)
  return pixels(body, colors).map((row, i) => {
    const beside = sign[i] ?? []
    const width = beside.reduce((columns, part) => columns + part.text.length, 0)
    return [...row, ...beside, plain(' '.repeat(SIGN_WIDTH - width))]
  })
}
