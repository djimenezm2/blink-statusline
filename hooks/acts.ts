import type { Look } from './companion'
import type { Companion } from '../types'

/** Something the companion does on its own while it is quiet */
export type Act = NonNullable<Companion['act']>

/** The milliseconds each frame of an act lasts */
export const ACT_MS = 130

const times = (count: number, look: Look): Look[] => Array<Look>(count).fill(look)

/** Look to each side and blink twice */
const looks: Look[] = [
  ...times(7, { eyes: 'left' }), ...times(2, {}), ...times(7, { eyes: 'right' }), ...times(2, {}), { eyes: 'shut' }, ...times(2, {}), { eyes: 'shut' }, {},
]

/** Jump to the next column */
const hopTo = (shift: number, eyes: Look['eyes']): Look[] => [{ eyes, shift, isInTheAir: true }, ...times(2, { eyes, shift })]
/** Go to the other side of its place, look around and come back */
const walks: Look[] = [
  ...[1, 2, 3, 4, 5].flatMap(shift => hopTo(shift, 'right')),
  ...times(4, { shift: 5 }), { shift: 5, eyes: 'shut' }, ...times(3, { shift: 5 }),
  ...[4, 3, 2, 1, 0].flatMap(shift => hopTo(shift, 'left')),
]

/** Bounce a ball to the edge and back three times, with a jump each time it arrives */
const BOUNCE = [[8, 5], [9, 3], [10, 2], [11, 3], [12, 5], [11, 3], [10, 2], [9, 3]] as const
const plays: Look[] = [0, 1, 2].flatMap(() => BOUNCE.map(([x, y], i): Look => ({ eyes: 'right', isInTheAir: i === 0, things: [[x, y, 'O']] })))

/** Follow with its eyes a firefly that goes around its head and blinks */
const FLIGHT = [
  [12, 3], [11, 2], [10, 1], [9, 1], [8, 0], [6, 0], [4, 0], [2, 0], [1, 1], [0, 2],
  [0, 1], [1, 0], [3, 0], [5, 0], [7, 1], [8, 2], [9, 3], [10, 2], [11, 1], [12, 0],
] as const
const follows: Look[] = FLIGHT.flatMap(([x, y], i) =>
  [0, 1].map((half): Look => ({ eyes: x > 6 ? 'right' : x < 3 ? 'left' : 'front', things: [[x, y, (i + half) % 3 === 0 ? 'y' : 'Y']] })),
)

/** Hum to a beat of three frames, with notes that are born one after another and climb for three beats */
const NOTES = [{ beat: 0, column: 0, text: '♪', color: '#afafff' }, { beat: 2, column: 2, text: '♫', color: '#7fd7d7' }, { beat: 4, column: 0, text: '♪', color: '#afafff' }]
const hums: Look[] = Array.from({ length: 8 }, (_, beat) => beat).flatMap(beat => {
  const sign = [0, 1, 2].map(row => NOTES.filter(note => beat - note.beat === 2 - row).map(({ column, text, color }) =>
    ({ text: `${' '.repeat(column + ((2 - row) % 2))}${text}`, color, isBold: true })))
  return times(3, { eyes: beat % 4 < 2 ? 'left' : 'right', isInTheAir: beat % 2 === 1, sign })
})

/** Drink from a mug that steams beside it */
const mugAt = (left: number, top: number): NonNullable<Look['things']> => [
  ...[0, 1, 2].flatMap(x => [0, 1].map(y => [left + x, top + y, 'C'] as [number, number, string])), [left + 3, top, 'c'],
]
const steaming = (count: number, eyes: Look['eyes']) => Array.from({ length: count }, (_, i): Look => {
  const [low, high] = i % 4 < 2 ? [9, 10] : [10, 9]
  return { eyes, things: [...mugAt(8, 4), [low, 2, 'v'], [high, 1, 'v']] }
})
const drinks: Look[] = [...steaming(10, 'right'), ...times(8, { eyes: 'shut', things: mugAt(7, 3) }), ...steaming(8, 'front')]

export const ACTS: Record<Act, Look[]> = { looks, walks, plays, follows, hums, drinks }

/** Give the frames that bring the companion back to its place from a frame of an act, one in each column */
export function wayHome(act: Act, frame: number): number[] {
  const shift = ACTS[act][frame]?.shift ?? 0
  return Array.from({ length: shift }, (_, i) => ACTS[act].findLastIndex(look => look.shift === shift - 1 - i))
}

/** Choose what to do after the last things, where looking around takes about one turn in three and never two in a row */
export function nextAct(last: { act?: Act; surprise?: Act }, random: () => number): Act {
  if (last.act !== 'looks' && last.act !== undefined && random() < 0.5) return 'looks'
  const others = (Object.keys(ACTS) as Act[]).filter(act => act !== 'looks' && act !== last.surprise)
  return others[Math.floor(random() * others.length)]!
}
