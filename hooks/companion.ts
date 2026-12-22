import { plain } from './parts'
import type { Part } from './parts'

/** What the companion does, which follows what the session does */
export type Pose = 'works' | 'thinks' | 'needsYou' | 'rests'

/** The frames of each pose and the milliseconds each one lasts */
export const POSES: Record<Pose, { frames: number; ms: number }> = {
  works: { frames: 4, ms: 450 },
  thinks: { frames: 4, ms: 450 },
  needsYou: { frames: 2, ms: 900 },
  rests: { frames: 1, ms: 0 },
}

const BODY_WIDTH = 8
const SIGN_WIDTH = 9
export const COMPANION_WIDTH = BODY_WIDTH + SIGN_WIDTH

/** A small creature seen from the front, where E is an eye and each other letter is a pixel of its color */
type Body = { colors: Record<string, string>; asleep: string; rows: [string, string, string, string] }

/** The small bodies, in the same order as the creatures of the greeting */
const BODIES: Body[] = [
  // ghost
  { colors: { W: '#eeeeee', E: '#262626' }, asleep: '#a8a8a8', rows: ['.WWWWWW.', '.WEWWEW.', '.WWWWWW.', '.W.WW.W.'] },
  // axolotl
  {
    colors: { W: '#ffafd7', R: '#ff5f87', E: '#262626' }, asleep: '#d75f87',
    rows: ['R.WWWW.R', 'RWEWWEWR', 'R.WWWW.R', '..W..W..'],
  },
  // cat
  { colors: { W: '#ffaf5f', L: '#ffffd7', E: '#262626' }, asleep: '#af5f00', rows: ['W.WWWW.W', 'WWEWWEWW', 'WWWLLWWW', '.WWWWWW.'] },
  // penguin
  {
    colors: { W: '#5f87d7', L: '#ffffff', Y: '#ffaf00', E: '#262626' }, asleep: '#afafd7',
    rows: ['.WWWWWW.', '.WELLEW.', '.WLYYLW.', '.WLLLLW.'],
  },
]

/** The back of the computer, which covers the lower half of the body */
const COMPUTER = { colors: { K: '#8a8a8a', k: '#5f5f5f', o: '#d0d0d0' }, rows: ['.KKKKKK.', 'kKKooKKk'] }

/** Draw rows of pixels in half as many rows of text, two pixels in each character */
function pixels(rows: string[], colors: Record<string, string>): Part[][] {
  return Array.from({ length: rows.length / 2 }, (_, y) =>
    [...rows[2 * y]!].map((letter, x) => {
      const [top, bottom] = [colors[letter], colors[rows[2 * y + 1]![x]!]]
      if (top) return { text: '▀', color: top, backgroundColor: bottom }
      return bottom ? { text: '▄', color: bottom } : plain(' ')
    }),
  )
}

const sign = (text: string, color: string, backgroundColor: string): Part[] => [
  plain(' '),
  { text: ` ${text} `, color, backgroundColor, isBold: true },
]

/** Give what is written beside the body in its two rows */
function signOf(pose: Pose, frame: number): [Part[], Part[]] {
  if (pose === 'works') return [sign(`${'code'.slice(0, frame + 1)}▌`.padEnd(5), '#87d787', '#303030'), []]
  if (pose === 'thinks') return [sign('·'.repeat((frame + 1) % 4).padEnd(3), '#ffffff', '#4e4e4e'), [{ text: '°', color: '#767676' }]]
  if (pose === 'needsYou') return [sign('hey!', '#262626', frame === 0 ? '#ffd75f' : '#ffaf00'), []]
  return [[{ text: '   Z', color: '#8a8a8a', isBold: true }], [{ text: ' z', color: '#8a8a8a' }]]
}

/** Draw a creature in a pose, in two rows of text */
export function companion(creature: number, pose: Pose, frame: number): [Part[], Part[]] {
  const { colors, asleep, rows } = BODIES[creature]!
  const body =
    pose === 'works'
      ? pixels([...rows.slice(0, 2), ...COMPUTER.rows], { ...colors, ...COMPUTER.colors })
      : pixels(rows, pose === 'rests' ? { ...colors, E: asleep } : colors)
  const signs = signOf(pose, frame).map(row => {
    const width = row.reduce((columns, part) => columns + part.text.length, 0)
    return [...row, plain(' '.repeat(SIGN_WIDTH - width))]
  })
  return [[...body[0]!, ...signs[0]!], [...body[1]!, ...signs[1]!]]
}
