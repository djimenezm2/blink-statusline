import { ACTS } from './acts'
import type { Act } from './acts'
import { COLORS } from './mascot'
import { plain } from './parts'
import type { Part } from './parts'
import type { Companion } from '../types'

/** What the companion does, which follows what the session does */
export type Pose = Companion['pose']

/** How much each letter of its sleep shines in each frame, where the next one lights up while the one before goes out */
const SNORES = [[1, 0, 0], [3, 0, 0], [2, 2, 0], [1, 3, 1], [0, 2, 2], [0, 1, 3], [0, 0, 2], [0, 0, 1], [0, 0, 0]] as const
const SHINE = [undefined, '#4e4e4e', '#8a8a8a', '#d0d0d0']

/** The frames each pose repeats, the milliseconds each one lasts and the frame drawn when it cannot move, with its whole text */
export const POSES: Record<Pose, { frames: number; ms: number; still: number }> = {
  works: { frames: 8, ms: 300, still: 6 },
  thinks: { frames: 8, ms: 450, still: 6 },
  needsYou: { frames: 8, ms: 225, still: 0 },
  awake: { frames: 1, ms: 900, still: 0 },
  rests: { frames: SNORES.length, ms: 390, still: 3 },
}

const DOTS = '···'
/** What the companion can say in each pose, in four letters so the bubble leaves a space beside the body, or five without it */
export const TEXTS: Record<Pose, string[]> = {
  works: [
    'code', 'edit', 'make', 'type', 'hack', 'wire', 'tidy', 'mix', 'weld', 'glue', 'bolt', 'saw', 'knit', 'sew',
    'cook', 'bake', 'brew', 'stir', 'draw', 'plot', 'wrap', 'fold', 'snap', 'tune', 'spin', 'dig', 'lift', 'pack',
    'sand', 'mold', 'tap', 'pour',
    'sort', 'scan', 'read', 'note', 'list', 'load', 'grab', 'dust', 'buff', 'oil', 'sift', 'chop', 'peel', 'fry',
    'iron', 'comb', 'rake', 'sow', 'hoe', 'zip', 'pin', 'nail', 'pave', 'dye', 'etch', 'cast', 'hem', 'clip',
    'mend', 'roll',
  ],
  thinks: [
    DOTS, 'hmm', 'umm', 'how?', 'why?', 'idea', 'plan', 'so…', 'what', 'who?', 'when', 'if…', 'and…', 'but…', 'or…',
    'wait', 'aha', 'ooh', 'eh…', 'hm?', 'well', 'then', 'also', 'once', 'mull', 'muse', '2+2', 'x=?', '?!', 'wow',
    'er…', 'uhm', 'mm…', 'plus', 'less', 'like', 'such', 'calc', 'pi?', 'a+b', '1+1', 'n+1', 'same', 'else',
    'both', 'ergo', 'thus', 'odd…', 'even', 'case', 'clue', 'sigh', 'whoa', 'gist', 'yet…',
  ],
  needsYou: [
    'hey!', 'psst', 'ready', 'look', 'ding', 'ahem', 'you!', 'hi!', 'yoo!', 'here', 'ping', 'tada', 'ring', 'oi!',
    'back', 'turn', 'go?', 'next', 'so?', 'boop', 'beep', 'pst!', 'come', 'see!', 'toc!', 'dong',
    'yo!', 'done', 'bell', 'bzz!', 'honk', 'toot', 'clap', 'wave', 'poke', 'call', 'ahoy', 'hola', 'oye!', 'ciao',
    'hiya', 'over', 'tick', 'tock', 'yay!', 'ey!', 'alo?', 'pop!',
  ],
  awake: [
    'yawn', 'up!', 'yes?', 'huh?', 'oh!', 'mmm', 'wha?', 'uh?', 'eh?', 'sup?', 'oop!', 'me?', 'oh?', 'okay', 'sure',
    'ah!', 'tea?', 'sun!', '5min', 'nap?',
    'brr', 'hum…', 'mhm', 'boo', 'ooo', 'hop!', 'lala', 'doze', 'cool', 'nice', 'fine', 'neat', 'aaah', 'moon',
    'rain', 'leaf', 'bird', 'bug?', 'sip', 'milk', 'calm', 'mood', 'stay',
  ],
  rests: [],
}

const BODY_WIDTH = 8
const SIGN_WIDTH = 5
export const COMPANION_WIDTH = BODY_WIDTH + SIGN_WIDTH

const LIGHT_ON = '...YY...'
const LIGHT_OFF = '...yy...'
const HEAD = '..LLLM..'
const BASE = '.MMMMMM.'
const NOTHING = '........'
const EYES = { front: '.MEMMEM.', left: '.MEMEMM.', right: '.MMEMEM.', shut: '.MSMMSM.', oneOpen: '.MEMMSM.' }
/** What it wears in some poses, in rows of pixels from the top */
const HATS = {
  nightcap: ['', '..HHH...', '.HHHHH..', 'P.WWWW..'],
  helmet: ['', '...OO...', '..OllO..'],
  graduation: ['', '.QQQQQQ.', '..QqqQT.', '.......T'],
}
/** The hands on the keys, first with the left one down and then the right one */
const TYPING = [
  ['', '', '', '', '........M', '.......D.', '.......o.'],
  ['', '', '', '', '.......D.', '........M', '........o'],
]
/** The hand that calls, first low and then high */
const WAVING = [['', '', '', 'M', 'M'], ['', '', 'M', 'M', 'M']]
/** The columns of the computer, seen from the side with its screen at the right */
const COMPUTER = { left: 7, right: 11 }
const COMPUTER_WIDTH = COMPUTER.right - COMPUTER.left + 1
const SCREEN_HEIGHT = 3

/** The way a bubble looks and the row of text it goes in */
type Bubble = { row: number; color: string; backgroundColor: string; tail: string }
const THOUGHT: Bubble = { row: 1, color: '#ffffff', backgroundColor: '#4e4e4e', tail: '#767676' }
const CALL: Bubble = { row: 1, color: '#262626', backgroundColor: '#ffd74c', tail: '#ffd74c' }
/** One row higher than the others, to leave the place to the computer */
const CODE: Bubble = { row: 0, color: '#7fd77f', backgroundColor: '#3a3a3a', tail: '#767676' }
const GREETING: Bubble = { row: 1, color: '#7fd77f', backgroundColor: '#3a3a3a', tail: '#767676' }
const BUBBLE_WIDTH = 4

/** What is written over the place beside the body in each row, from the top */
type Sign = Part[][]

/** One drawing of the companion, where everything left out is as when it is awake and still */
export type Look = {
  eyes?: keyof typeof EYES
  /** How much of its color it has, from 0 while it sleeps to 1 */
  color?: number
  isLit?: boolean
  /** Whether it is one pixel over the ground */
  isInTheAir?: boolean
  /** What it wears and the pixels it is over its place on the head */
  hat?: { kind: keyof typeof HATS; above: number }
  /** The columns of the computer already in and the pixels its screen is open */
  computer?: { columns: number; screen: number }
  hands?: string[]
  /** The columns it is to the right of its place */
  shift?: number
  /** Loose pixels around it, each with its column, its row and its color */
  things?: [number, number, string][]
  /** The bubble beside it, empty and with the given width while it grows or shrinks */
  bubble?: Bubble & { width?: number }
  /** The letters it has beside */
  sign?: Sign
}

/** Draw a bubble that comes out of the body with a text in it, or only its first dot when it has no width yet */
function drawBubble({ row, color, backgroundColor, tail, width }: NonNullable<Look['bubble']>, said: string): Sign {
  const sign: Sign = [[], [], [], []]
  const columns = width ?? Math.max(BUBBLE_WIDTH, said.length)
  const written = { text: (width === undefined ? said : '').padEnd(columns), color, backgroundColor, isBold: true }
  if (columns > 0) sign[row] = columns < SIGN_WIDTH ? [plain(' '), written] : [written]
  sign[row + 1] = [{ text: '°', color: tail }]
  return sign
}

/** Give the letters of its sleep in a frame */
const snoreIn = (frame: number): Sign => {
  const [first, second, third] = SNORES[frame]!.map((level, i): Part =>
    level === 0 ? plain(' ') : { text: 'zzZ'[i]!, color: SHINE[level], isBold: true })
  return [[plain(' '), second!, plain(' '), third!], [first!]]
}

const OPEN = { columns: COMPUTER_WIDTH, screen: SCREEN_HEIGHT }
const nightcap = (above: number) => ({ kind: 'nightcap', above }) as const
const helmet = (above: number) => ({ kind: 'helmet', above }) as const
const graduation = (above: number) => ({ kind: 'graduation', above }) as const
/** How it falls asleep, with the hat coming down once both eyes are shut */
const FALLING_ASLEEP: Look[] = [
  { color: 0.85, eyes: 'oneOpen' }, { color: 0.85, eyes: 'oneOpen' }, { color: 0.7, eyes: 'shut' }, { color: 0.5, eyes: 'shut' },
  { color: 0.4, eyes: 'shut', hat: nightcap(2) }, { color: 0.3, eyes: 'shut', hat: nightcap(1) }, { color: 0.15, eyes: 'shut', hat: nightcap(0) },
]
/** How it wakes up, with one eye open for a moment and the hat going away at the end */
const WAKING_UP: Look[] = [
  { color: 0.15, eyes: 'shut', hat: nightcap(0) }, { color: 0.3, eyes: 'oneOpen', hat: nightcap(0) },
  { color: 0.4, eyes: 'oneOpen', hat: nightcap(0) }, { color: 0.45, eyes: 'shut', hat: nightcap(0) },
  { color: 0.6, hat: nightcap(0) }, { color: 0.75, hat: nightcap(1) }, { color: 0.9, hat: nightcap(2) }, {},
]
/** The steps its greeting stays, which are two seconds */
const GREETING_STEPS = 29
/** Show every look with the light off for two steps */
const slowly = (looks: Look[]) => looks.flatMap(look => Array<Look>(2).fill({ ...look, isLit: false }))

/** How each pose arrives and leaves, one look in each step */
const MOVES: Record<NonNullable<Companion['move']>, Record<Pose, Look[]>> = {
  arrives: {
    works: [
      { eyes: 'right', computer: { columns: 2, screen: 0 }, hat: helmet(2) },
      { eyes: 'right', computer: { columns: 4, screen: 0 }, hat: helmet(1) },
      { eyes: 'right', computer: { ...OPEN, screen: 1 }, hat: helmet(0) },
      { eyes: 'right', computer: { ...OPEN, screen: 2 }, hat: helmet(0) },
      { eyes: 'right', computer: OPEN, hat: helmet(0) },
      { eyes: 'right', computer: OPEN, hat: helmet(0), bubble: { ...CODE, width: 1 } },
    ],
    thinks: [
      { eyes: 'right', hat: graduation(2) },
      { eyes: 'right', hat: graduation(1), bubble: { ...THOUGHT, width: 0 } },
      { eyes: 'right', hat: graduation(0), bubble: { ...THOUGHT, width: 1 } },
      { eyes: 'right', hat: graduation(0), bubble: { ...THOUGHT, width: 3 } },
    ],
    needsYou: [
      { eyes: 'shut' },
      { eyes: 'shut', bubble: { ...CALL, width: 0 } },
      { isInTheAir: true, hands: WAVING[0], bubble: { ...CALL, width: 2 } },
      { isInTheAir: true, hands: WAVING[1], bubble: CALL },
    ],
    awake: [
      ...[0, 1].map((width): Look => ({ bubble: { ...GREETING, width } })),
      ...Array<Look>(GREETING_STEPS).fill({ bubble: GREETING }),
      ...[1, 0].map((width): Look => ({ bubble: { ...GREETING, width } })),
    ],
    rests: slowly(FALLING_ASLEEP),
  },
  leaves: {
    works: [
      { eyes: 'right', computer: OPEN, hat: helmet(0), bubble: { ...CODE, width: 1 } },
      { eyes: 'right', computer: { ...OPEN, screen: 2 }, hat: helmet(0) },
      { computer: { ...OPEN, screen: 1 }, hat: helmet(1) },
      { computer: { columns: 4, screen: 0 }, hat: helmet(2) },
      { computer: { columns: 2, screen: 0 } },
    ],
    thinks: [
      { eyes: 'right', hat: graduation(0), bubble: { ...THOUGHT, width: 3 } },
      { eyes: 'right', hat: graduation(1), bubble: { ...THOUGHT, width: 1 } },
      { eyes: 'right', hat: graduation(2), bubble: { ...THOUGHT, width: 0 } },
    ],
    needsYou: [3, 1, 0].map((width): Look => ({ bubble: { ...CALL, width } })),
    awake: [],
    rests: slowly(WAKING_UP),
  },
}

/** The milliseconds each step of an arrival or a departure lasts */
export const STEP_MS = 70
const stepsOf = (looks: Record<Pose, Look[]>) =>
  Object.fromEntries(Object.entries(looks).map(([pose, steps]) => [pose, steps.length])) as Record<Pose, number>
/** The steps each pose takes to arrive and to leave */
export const ARRIVALS = stepsOf(MOVES.arrives)
export const DEPARTURES = stepsOf(MOVES.leaves)

/** Give the part of a text that is already said in one of the frames of a pose */
function saidIn(pose: Pose, frame: number, said: string): string {
  if (pose === 'works') {
    // Each letter takes one press of each hand
    const letters = Math.floor(frame / 2) + 1
    return `${said.slice(0, letters)}${letters < BUBBLE_WIDTH ? '▌' : ''}`
  }
  if (pose === 'thinks') return said === DOTS ? '·'.repeat((frame + 1) % 4) : said.slice(0, frame + 1)
  return said
}

/** Give the look of a pose in one of the frames it repeats */
function lookOf(pose: Pose, frame: number): Look {
  if (pose === 'works') return { eyes: 'right', computer: OPEN, hat: helmet(0), hands: TYPING[frame % 2], bubble: CODE }
  if (pose === 'thinks') return { eyes: frame < 4 ? 'right' : 'left', hat: graduation(0), bubble: THOUGHT }
  if (pose === 'needsYou') {
    // The hand moves in every frame, and the jump and the light last two of them
    const beat = Math.floor(frame / 2)
    return { isLit: beat !== 2, isInTheAir: beat === 1, hands: WAVING[frame % 2], bubble: CALL }
  }
  if (pose === 'awake') return {}
  return { eyes: 'shut', color: 0, isLit: false, hat: nightcap(0), sign: snoreIn(frame) }
}

/** Mix two colors, from the first one at 0 to the second one at 1 */
function mix(from: string, to: string, share: number): string {
  const channel = (color: string, at: number) => parseInt(color.slice(at, at + 2), 16)
  return `#${[1, 3, 5].map(at => {
    const mixed = Math.round(channel(from, at) * (1 - share) + channel(to, at) * share)
    return mixed.toString(16).padStart(2, '0')
  }).join('')}`
}

/** Put a row of pixels over another one, which is seen through the dots */
const over = (top: string, below: string) => [...below].map((pixel, x) => ((top[x] ?? '.') === '.' ? pixel : top[x])).join('')

/** Draw the computer in a row of pixels, with its base in the row under the body */
function computerRow(y: number, { columns, screen }: NonNullable<Look['computer']>): string {
  const base = 6
  if (y === base) return '.'.repeat(COMPUTER.right + 1 - columns) + 'K'.repeat(columns)
  return y < base && y >= base - screen ? `${'.'.repeat(COMPUTER.right)}K` : ''
}

/** Give the eight rows of pixels of a look, centered in the height of the cards */
function rowsOf({ eyes = 'front', isLit = true, isInTheAir = false, hat, computer, hands, shift = 0, things = [] }: Look): string[] {
  const light = isLit ? LIGHT_ON : LIGHT_OFF
  const body = [NOTHING, NOTHING, light, HEAD, EYES[eyes], BASE, NOTHING, NOTHING].map((row, y) => {
    const dressed = hat ? over(HATS[hat.kind][y + hat.above] ?? '', row) : row
    const wide = `${'.'.repeat(shift)}${dressed}`.padEnd(COMPANION_WIDTH, '.').slice(0, COMPANION_WIDTH)
    return over(hands?.[y] ?? '', computer ? over(computerRow(y, computer), wide) : wide)
  })
  const placed = isInTheAir ? [...body.slice(1), NOTHING.padEnd(COMPANION_WIDTH, '.')] : body
  return placed.map((row, y) => things.filter(thing => thing[1] === y).reduce((all, [x, , pixel]) => over('.'.repeat(x) + pixel, all), row))
}

/** Give the colors of a look, where the eyes that are shut are lines that stand out from the body */
function colorsOf({ color = 1, hat }: Look): Record<string, string> {
  return {
    ...COLORS,
    L: mix(COLORS.D!, COLORS.L!, color),
    M: mix(COLORS.D!, COLORS.M!, color),
    S: color === 1 ? COLORS.D! : COLORS.M!,
    H: '#8478b8', W: '#d8d4e8', P: '#f0ecff',
    // The lamp of the helmet turns on when it is in its place
    O: '#f08c1e', l: hat?.above === 0 ? COLORS.Y! : COLORS.y!,
    Q: '#3c4470', q: '#5a66a0', T: '#ffd74c',
    K: '#8a8a8a', o: '#d0d0d0',
    C: '#e4e4e4', c: '#a8a8a8', v: '#767676',
  }
}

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

/** Draw the companion in a frame of a pose or of an act, or in a step of its arrival or its departure, in four rows of text */
export function companion(pose: Pose, frame: number, move?: Companion['move'], said = TEXTS[pose][0] ?? '', act?: Act): Part[][] {
  const step = move && MOVES[move][pose][frame]
  const look = step ?? (act && ACTS[act][frame]) ?? lookOf(pose, frame)
  const sign = look.bubble ? drawBubble(look.bubble, step ? said : saidIn(pose, frame, said)) : look.sign
  return pixels(rowsOf(look), colorsOf(look)).map((row, i) => {
    const beside = sign?.[i] ?? []
    const width = beside.reduce((columns, part) => columns + part.text.length, 0)
    return [...row.slice(0, BODY_WIDTH), ...beside, ...row.slice(BODY_WIDTH + width)]
  })
}
