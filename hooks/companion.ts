import { COLORS } from './mascot'
import { plain } from './parts'
import type { Part } from './parts'

/** What the companion does, which follows what the session does */
export type Pose = 'works' | 'thinks' | 'needsYou' | 'awake' | 'rests'

/** The frames of each pose and the milliseconds each one lasts */
export const POSES: Record<Pose, { frames: number; ms: number }> = {
  works: { frames: 8, ms: 300 },
  thinks: { frames: 8, ms: 450 },
  needsYou: { frames: 4, ms: 450 },
  awake: { frames: 1, ms: 900 },
  rests: { frames: 7, ms: 900 },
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
const BASE = '.MMMMMM.'
const NOTHING = '........'
/** The lower half of the body with its hands on an open computer seen from the side, first with the left one down and then the right one */
const TYPING = [
  ['.MMEMEM.M..K.', '.MMMMMMD...K.', '.......oKKKK.'],
  ['.MMEMEMD...K.', '.MMMMMM.M..K.', '.......KoKKK.'],
]
/** The computer and the key that a hand presses */
const COMPUTER_COLORS = { K: '#8a8a8a', o: '#d0d0d0' }
const ASLEEP_COLORS = { L: COLORS.D!, M: COLORS.D!, E: COLORS.M! }

/** Place the body without the computer, two pixels from the top */
const standing = (light: string, eyes: string) => [NOTHING, NOTHING, light, HEAD, eyes, BASE, NOTHING, NOTHING]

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

/** What is written over the place beside the body in each row, from the top */
type Sign = Part[][]

/** Write a word in a bubble that comes out of the body */
function bubble(word: string, color: string, backgroundColor: string, tail = '#767676'): Sign {
  return [[], [plain(' '), { text: word.padEnd(4), color, backgroundColor, isBold: true }], [{ text: '°', color: tail }]]
}

/** Give the rows of pixels of the body, centered in the height of the cards, and what is written beside it */
function scene(pose: Pose, frame: number): { body: string[]; colors: Record<string, string>; sign: Sign } {
  if (pose === 'works') {
    // Each letter takes one press of each hand
    const letters = Math.floor(frame / 2) + 1
    const word = `${'code'.slice(0, letters)}${letters < 4 ? '▌' : ''}`
    return {
      body: [NOTHING, NOTHING, LIGHT_ON, `${HEAD}...K.`, ...TYPING[frame % 2]!, NOTHING],
      colors: { ...COLORS, ...COMPUTER_COLORS },
      // The bubble goes one row higher to leave the place to the computer
      sign: bubble(word, '#7fd77f', '#3a3a3a').slice(1),
    }
  }
  if (pose === 'thinks') {
    const body = standing(frame % 4 < 2 ? LIGHT_ON : LIGHT_OFF, frame < 4 ? EYES_RIGHT : EYES_LEFT)
    return { body, colors: COLORS, sign: bubble('·'.repeat((frame + 1) % 4), '#ffffff', '#4e4e4e') }
  }
  if (pose === 'needsYou') {
    // The second frame is a small jump, one pixel up
    const still = standing(frame === 2 ? LIGHT_OFF : LIGHT_ON, EYES)
    const body = frame === 1 ? [...still.slice(1), NOTHING] : still
    return { body, colors: COLORS, sign: bubble('hey!', '#262626', '#ffd74c', '#ffd74c') }
  }
  if (pose === 'awake') return { body: standing(LIGHT_ON, EYES), colors: COLORS, sign: [] }
  // Each letter is born beside the head and climbs away, one after another
  const letter = (text: string, from: number, color: string): Part[] =>
    frame < from || frame >= from + 3 ? [] : [{ text, color, isBold: true }]
  return {
    body: standing(LIGHT_OFF, EYES),
    colors: { ...COLORS, ...ASLEEP_COLORS },
    sign: [letter('  Z', 2, '#8a8a8a'), letter(' z', 1, '#a8a8a8'), letter('z', 0, '#d0d0d0')],
  }
}

/** Draw the companion in a pose, in four rows of text */
export function companion(pose: Pose, frame: number): Part[][] {
  const { body, colors, sign } = scene(pose, frame)
  return pixels(body.map(row => row.padEnd(COMPANION_WIDTH, '.')), colors).map((row, i) => {
    const beside = sign[i] ?? []
    const width = beside.reduce((columns, part) => columns + part.text.length, 0)
    return [...row.slice(0, BODY_WIDTH), ...beside, ...row.slice(BODY_WIDTH + width)]
  })
}
