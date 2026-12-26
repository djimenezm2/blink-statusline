import { expect, test } from 'claude-code/testing'

import { chart } from './bars'
import { fitCards, withCompanion } from './cards'
import { ACT_MS, ACTS } from './acts'
import type { Act } from './acts'
import { ARRIVALS, companion, COMPANION_WIDTH, DEPARTURES, POSES, STEP_MS, TEXTS } from './companion'
import type { Pose } from './companion'
import { createCompanion, PAUSE_MS } from './motion'
import { widthOf } from './parts'
import type { Part } from './parts'
import { askedOf, STYLES } from './styles'
import type { Companion, View } from '../types'

const VIEW: View = {
  style: 'cards', hasCompanion: true, model: 'Opus 5.6', effort: 'high', isFast: false, isStill: false, path: '~/dev/my-app', seconds: 7800, cost: 12.5,
  branch: { name: 'main', staged: 2, modified: 5, untracked: 1 },
  percents: { context: 31, fiveHour: 40, sevenDay: 88, ram: 53, swap: 19, cpu: 41, disk: 49 },
  resets: { fiveHour: 4200, sevenDay: 388800 },
  history: { cpu: [22, 52, 92, 41], ram: [40, 47, 58, 53] },
}
const { fiveHour, ...ONE_LIMIT } = VIEW.percents
const PET = companion('rests', 0)
const cards = (view: View, width: number, maxRows: number, pet: Part[][]) => {
  const fit = fitCards(view, width, maxRows)
  return fit && withCompanion(fit, pet)
}
const text = (row: Part[]) => row.map(part => part.text).join('')
const drawn = (view: View, width = 160, maxRows = 5) => (cards(view, width, maxRows, PET) ?? []).map(text)

test('the cards are four rows as wide as each other, or nothing where they do not fit', async () => {
  for (let width = 40; width <= 220; width += 1)
    for (const view of [VIEW, { ...VIEW, percents: ONE_LIMIT }, { ...VIEW, percents: { ram: 23 }, resets: {} }]) {
      const rows = cards(view, width, 5, PET)
      if (!rows) continue
      expect(rows.length).toBe(4)
      expect(new Set(rows.map(widthOf)).size).toBe(1)
      expect(widthOf(rows[0]!) <= width).toBe(true)
    }
  expect(cards(VIEW, 60, 5, PET)).toBe(undefined)
  expect(cards(VIEW, 105, 5, PET)?.length).toBe(4)
  expect(cards(VIEW, 160, 3, PET)).toBe(undefined)
})

test('every figure is in the cards', async () => {
  const all = drawn(VIEW).join('\n')
  for (const figure of ['Opus 5.6', 'high', '2h10m UP', '31%', '$12.50', '40%', '↻ 1h10m', '88%', '↻ 4d12h', '41%', '53%', '19%', '49%'])
    expect(all).toContain(figure)
})

const with7d = (sevenDay: number, more: Partial<View> = {}) => ({ ...VIEW, percents: { ...VIEW.percents, fiveHour: sevenDay, sevenDay }, ...more })

test('the names of the figures are in capitals and the plan limits are written as the times they are', async () => {
  const all = drawn(VIEW).join('\n')
  for (const name of [' UP ', ' CTX ', ' 5h ', ' 7d ', ' CPU ', ' RAM ', ' SWP ', ' DSK ']) expect(all).toContain(name)
  expect(all).not.toMatch(/\b(up|ctx|cpu|ram|swap|disk)\b/)
})

test('every lying bar has ten cells, with both plan limits or with one', async () => {
  for (const [view, names] of [[VIEW, ['CTX', '5h', '7d']], [{ ...VIEW, percents: ONE_LIMIT }, ['CTX', '7d']]] as const)
    for (const name of names) expect(drawn(view).join('\n')).toMatch(new RegExp(`${name} [█-▏]{10} \\d`))
})

test('every number has the color of its bar', async () => {
  const figures = { context: 65, fiveHour: 69, sevenDay: 90, cpu: 95, ram: 35, swap: 71, disk: 4 }
  const row = cards({ ...VIEW, percents: figures }, 160, 5, PET)!.flat()
  const colorOf = (figure: string) => row.find(part => part.text === figure)!.color
  expect(['65%', '69%', '90%'].map(colorOf)).toEqual(['#4caf4c', '#4caf4c', '#ffafaf'])
  for (const figure of ['65%', '69%', '90%']) expect(row[row.findIndex(part => part.text === figure) - 4]!.color).toBe(colorOf(figure))
  expect(['95%', '35%', '71%', '4%'].map(colorOf)).toEqual(['#ff7f7f', '#7fd77f', '#ffd7af', '#b2b2b2'])
})

test('a number is as gray as the letters while its bar has nothing in use', async () => {
  const colorsAt = (percent: number) => {
    const row = cards({ ...VIEW, percents: { context: percent, fiveHour: percent, sevenDay: percent, cpu: percent, ram: percent, swap: percent, disk: percent } }, 160, 5, PET)!.flat()
    return row.filter(part => part.text === `${percent}%`).map(part => part.color)
  }
  const [gray, green] = ['#b2b2b2', '#afd7af']
  expect(colorsAt(0)).toEqual(Array(7).fill(gray))
  for (const percent of [1, 8]) {
    const colors = colorsAt(percent)
    expect(colors.filter(color => color === gray).length).toBe(4)
    expect(colors.filter(color => color !== gray).length).toBe(3)
  }
  expect(colorsAt(9).slice(1, 3)).toEqual([green, green])
})

test('no card moves while the plan limits change, also when one is used up', async () => {
  const place = (view: View) => drawn(view)[1]!.indexOf('CPU')
  const resets = [540, 7260, 7140, 51780, 86340, 388800].map(left => ({ fiveHour: 540, sevenDay: left }))
  const places = [0, 9, 10, 99, 100].flatMap(percent => resets.map(reset => place(with7d(percent, { resets: reset }))))
  expect(new Set(places).size).toBe(1)
  expect(place({ ...VIEW, percents: { ...VIEW.percents, fiveHour: 100 } })).toBe(places[0]!)
  const alone = (sevenDay: number) => place({ ...VIEW, percents: { ...ONE_LIMIT, sevenDay } })
  expect(alone(100)).toBe(alone(9))
})

test('the effort and the fast mode have a color of their own', async () => {
  const row = cards({ ...VIEW, effort: 'high', isFast: true }, 160, 5, PET)!.flat()
  expect(row.find(part => part.text === ' high')!.color).toBe('#4cd7d7')
  expect(row.find(part => part.text === ' fast')!.color).toBe('#ffd77f')
})

test('the gray letters can be read over the card', async () => {
  const light = (color: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).map(part => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05
  }
  const { color, backgroundColor } = cards(VIEW, 160, 5, PET)!.flat().find(part => part.text === 'CTX ')!
  expect(light(color!) / light(backgroundColor!) >= 4.5).toBe(true)
})

test('a narrower terminal gets shorter charts first and then no companion', async () => {
  const cardsEnd = (width: number) => drawn(VIEW, width)[0]!.trimEnd().length
  const whole = cardsEnd(160)
  const widths = [whole, whole - 1, whole - 6].map(cardsEnd)
  expect(widths[0]! - widths[1]!).toBe(5)
  expect(widths[1]! - widths[2]!).toBe(COMPANION_WIDTH + 1)
  expect(drawn({ ...VIEW, hasCompanion: false })[1]).toMatch(/^ Opus/)
})

test('every card has the same color behind', async () => {
  for (const row of cards({ ...VIEW, hasCompanion: false }, 160, 5, PET)!.slice(1, 3))
    expect(new Set(row.filter(part => part.text.trim() !== '' && !/^[▁-▏]+$/.test(part.text)).map(part => part.backgroundColor))).toEqual(new Set(['#303030']))
})

test('the padding is half a row that leaves the color of the terminal outside the card', async () => {
  const rows = cards({ ...VIEW, hasCompanion: false }, 160, 5, PET)!
  expect(rows[0]![0]!.text).toMatch(/^▄+$/)
  expect(rows[3]![0]!.text).toMatch(/^▀+$/)
  expect([...rows[0]!, ...rows[3]!].every(part => part.backgroundColor === undefined)).toBe(true)
})

test('the bars of the machine have nothing behind and leave a gap to the ones above', async () => {
  const full = { ...VIEW, percents: { ...VIEW.percents, ram: 100, swap: 100, cpu: 100, disk: 100 }, history: { cpu: Array(15).fill(100), ram: Array(15).fill(100) } }
  for (const row of cards(full, 160, 5, PET)!.slice(1, 3)) {
    const machine = row.slice(row.findIndex(part => /^(CPU|RAM) $/.test(part.text)))
    const bars = machine.filter(part => /^[▁-█]$/.test(part.text))
    expect(bars.length).toBe(16)
    expect(bars.every(part => part.text === '▆' && part.backgroundColor === '#303030')).toBe(true)
  }
})

test('the plan limits go side by side, so no lying bar touches another one', async () => {
  const [, upper, lower] = drawn(VIEW)
  expect(upper).toMatch(/5h [█-▏]{10} 40%  7d [█-▏]{10} 88% /)
  const places = (row: string) => [...row].flatMap((letter, x) => (/[█-▏]/.test(letter) ? [x] : []))
  expect(places(upper!).filter(x => places(lower!).includes(x))).toEqual([])
})

test('a chart shows the last fifteen readings and keeps its width while the first ones arrive', async () => {
  expect(widthOf(chart([]))).toBe(15)
  expect(text(chart([0, 50, 100]))).toBe(`${' '.repeat(12)}▁▃▆`)
  expect(text(chart(Array.from({ length: 30 }, (_, i) => (i < 15 ? 100 : 50))))).toBe('▃'.repeat(15))
})

test('the time left goes in the middle of its bar, with one limit or with both, also when one reaches 100%', async () => {
  const middles = (row: string, piece: RegExp) => [...row.matchAll(piece)].map(found => found.index + found[0].length / 2)
  for (const percents of [VIEW.percents, ONE_LIMIT, { ...VIEW.percents, fiveHour: 100 }, { ...VIEW.percents, sevenDay: 100 }])
    for (const sevenDay of [30, 540, 7260, 51780, 388800]) {
      const [, upper, lower] = drawn({ ...VIEW, percents, resets: { fiveHour: 4200, sevenDay } })
      const bars = middles(upper!, /(?<=(5h|7d) )[█-▏]{10}/g)
      const resets = middles(lower!, /↻ \S+/g)
      expect(resets.length).toBe(bars.length)
      resets.forEach((middle, i) => expect(Math.abs(middle - bars[i]!) <= 0.5).toBe(true))
    }
})

test('a plan limit without its time left keeps its bar and its place', async () => {
  const [, upper, lower] = drawn({ ...VIEW, resets: { sevenDay: 388800 } })
  expect(upper).toBe(drawn(VIEW)[1])
  expect(lower!.indexOf('↻')).toBe(drawn(VIEW)[2]!.lastIndexOf('↻'))
  expect(drawn({ ...VIEW, percents: { cpu: 5 } }).join('')).not.toContain('↻')
})

test('the companion has every pose in four rows of the same width, and stands in the middle of them', async () => {
  for (const pose of Object.keys(POSES) as Pose[])
    for (let frame = 0; frame < POSES[pose].frames; frame += 1)
      expect(companion(pose, frame).map(widthOf)).toEqual(Array(4).fill(COMPANION_WIDTH))
  // The row of the eyes is in the same place in every pose, whatever it wears and what it has beside
  for (const pose of Object.keys(POSES) as Pose[]) expect(text(companion(pose, 0)[2]!).slice(1, 7)).toBe('▀▀▀▀▀▀')
  expect(text(companion('works', 6)[0]!)).toContain('code')
  expect(text(companion('needsYou', 0)[1]!)).toContain('hey!')
})

test('the companion wears a hat to sleep, to work and to think, and waves its hand to call', async () => {
  const worn = (pose: Pose) => text(companion(pose, 0)[0]!).slice(0, 8).trim()
  expect((['rests', 'works', 'thinks', 'awake', 'needsYou'] as Pose[]).map(worn)).toEqual(['▄▄▄', '▄▄', '▄▄▄▄▄▄', '', ''])
  const hand = (frame: number) => companion('needsYou', frame).map(row => row[0]!.text).join('')
  expect(hand(0) === hand(1)).toBe(false)
  expect(companion('awake', 0).map(row => row[0]!.text).join('').trim()).toBe('')
})

test('the light of the companion is the lamp of its helmet, which turns on once it is in its place', async () => {
  const lamp = (frame: number, move?: 'arrives') => companion('works', frame, move)[1]![3]!.color
  expect(lamp(0)).toBe('#ffd74c')
  const colors = [companion('works', 0, 'arrives')[0]!, companion('works', 1, 'arrives')[0]!].flat().map(part => part.color)
  expect(colors.includes('#ffd74c')).toBe(false)
})

test('every step between two poses takes the place of the companion', async () => {
  for (const pose of Object.keys(POSES) as Pose[]) {
    for (const [move, steps] of [['leaves', DEPARTURES[pose]], ['arrives', ARRIVALS[pose]]] as const)
      for (let step = 0; step < steps; step += 1) expect(companion(pose, step, move).map(widthOf)).toEqual(Array(4).fill(COMPANION_WIDTH))
  }
})

test('the companion wakes up opening one eye, then both, and then its hat goes away', async () => {
  const dark = (step: number) => companion('rests', step, 'leaves')[2]!.filter(part => part.color === '#262626').length
  const eyes = Array.from({ length: DEPARTURES.rests }, (_, step) => dark(step))
  expect(eyes.filter((count, i) => count !== eyes[i - 1])).toEqual([0, 1, 0, 2])
  const last = companion('rests', DEPARTURES.rests - 1, 'leaves')
  expect(text(last[0]!).trim()).toBe('')
})

test('no two texts of the companion say the same', async () => {
  const all = Object.values(TEXTS).flat()
  expect(new Set(all).size).toBe(all.length)
})

for (const pose of Object.keys(POSES) as Pose[])
  test(`every text of the companion fits in its bubble in the pose ${pose}`, async () => {
    for (const said of TEXTS[pose]) {
      const frames = Array.from({ length: POSES[pose].frames }, (_, frame) => companion(pose, frame, undefined, said))
      const steps = Array.from({ length: ARRIVALS[pose] }, (_, step) => companion(pose, step, 'arrives', said))
      expect([...frames, ...steps].every(rows => rows.every(row => widthOf(row) === COMPANION_WIDTH))).toBe(true)
      if (said !== '···') expect([...frames, ...steps].some(rows => rows.some(row => text(row).slice(8).trim() === said))).toBe(true)
    }
  })

test('the companion says something for two seconds after it wakes up, and then keeps quiet', async () => {
  const saying = Array.from({ length: ARRIVALS.awake }, (_, step) => text(companion('awake', step, 'arrives', 'yawn')[1]!).slice(8).trim())
  expect(saying.at(-1)).toBe('')
  expect(saying.filter(word => word === 'yawn').length * STEP_MS >= 2000).toBe(true)
  expect(text(companion('awake', 0, undefined, 'yawn')[1]!).slice(8).trim()).toBe('')
})

test('the companion does not say the same twice in a row, also with other poses in between', async () => {
  const said: Record<string, (string | undefined)[]> = { needsYou: [], awake: [] }
  const mover = createCompanion(() => 0)
  for (let i = 0; i < 4; i += 1)
    for (const pose of ['thinks', 'needsYou', 'rests', 'awake'] as Pose[]) mover.take(pose, undefined, one => said[pose]?.push(one.text))
  for (const texts of Object.values(said)) expect(texts.some((one, i) => i > 0 && one === texts[i - 1])).toBe(false)
})

test('the companion shows its whole text when it cannot move', async () => {
  for (const pose of ['works', 'thinks'] as Pose[])
    for (const said of TEXTS[pose]) expect(companion(pose, POSES[pose].still, undefined, said).some(row => text(row).slice(8).trim().startsWith(said))).toBe(true)
})

test('the companion changes its text each time it works, and keeps the one it calls with', async () => {
  let tick = () => {}
  const every = (_: number, next: () => void) => {
    tick = next
    return { cancel: () => {} }
  }
  const saidIn = (pose: Pose) => {
    const said: (string | undefined)[] = []
    // The same number every time would give the same text every time
    createCompanion(() => 0).take(pose, every, one => void said.push(one.text))
    for (let frame = 1; frame < POSES[pose].frames * 3; frame += 1) tick()
    return said.filter((one, i) => one !== said[i - 1])
  }
  expect(saidIn('works').length).toBe(3)
  expect(saidIn('needsYou').length).toBe(1)
})

test('the letters of its sleep come out of its head, each one lighting up while the one before goes out', async () => {
  const letters = (frame: number) => companion('rests', frame).slice(0, 3).map(row => text(row).slice(8).trimEnd())
  expect(Array.from({ length: POSES.rests.frames }, (_, frame) => letters(frame))).toEqual([
    ['', 'z', ''], ['', 'z', ''], [' z', 'z', ''], [' z Z', 'z', ''], [' z Z', '', ''], [' z Z', '', ''], ['   Z', '', ''], ['   Z', '', ''], ['', '', ''],
  ])
  // No letter goes from nothing to its brightest color at once
  const light = (frame: number) => companion('rests', frame)[1]!.find(part => part.text === 'z')?.color
  expect([0, 1, 2, 3].map(light)).toEqual(['#4e4e4e', '#d0d0d0', '#8a8a8a', '#4e4e4e'])
})

test('everything the companion does while it is quiet stays in its place and ends where it began', async () => {
  for (const act of Object.keys(ACTS) as Act[]) {
    const frames = ACTS[act].map((_, frame) => companion('awake', frame, undefined, '', act))
    expect(frames.every(rows => rows.length === 4 && rows.every(row => widthOf(row) === COMPANION_WIDTH))).toBe(true)
    expect(new Set(frames.map(rows => JSON.stringify(rows))).size > 2).toBe(true)
    expect(ACTS[act].at(-1)!.shift ?? 0).toBe(0)
  }
})

test('the companion types with one hand and then the other, and each one lights its key', async () => {
  const [hands, keys] = [2, 3].map(row => [0, 1].map(frame => companion('works', frame)[row]!.slice(7, 9)))
  const [left, right] = [hands![0]!, hands![1]!]
  expect(left.map(part => part.text)).toEqual(['▄', '▀'])
  expect(right.map(part => part.text)).toEqual(['▀', '▄'])
  // Each hand keeps its own color
  expect(left[0]!.color).toBe(right[0]!.color)
  expect(left[1]!.color).toBe(right[1]!.color)
  expect(left[0]!.color === left[1]!.color).toBe(false)
  const [pressed, idle] = [keys![0]![0]!.color, keys![0]![1]!.color]
  expect(pressed === idle).toBe(false)
  expect(keys![1]!.map(part => part.color)).toEqual([idle, pressed])
})

test('the companion never has more than one timer, and none while it is off', async () => {
  const timers: { ms: number; tick: () => void; isOn: boolean }[] = []
  const every = (ms: number, tick: () => void) => {
    const timer = { ms, tick, isOn: true }
    timers.push(timer)
    return { cancel: () => void (timer.isOn = false) }
  }
  const running = () => timers.filter(timer => timer.isOn).map(timer => timer.ms)
  const shown: string[] = []
  const show = (one: { pose: Pose; frame: number }) => void shown.push(`${one.pose} ${one.frame}`)
  const mover = createCompanion()
  mover.take('works', every, show)
  timers[0]!.tick()
  mover.take('works', every, show)
  expect(shown).toEqual(['works 0', 'works 1'])
  expect(timers.length).toBe(1)
  mover.take('rests', every, show)
  expect(running()).toEqual([STEP_MS])
  for (let step = 0; step < DEPARTURES.works + ARRIVALS.rests; step += 1) timers[1]!.tick()
  expect(running()).toEqual([POSES.rests.ms])
  mover.stop()
  expect(running()).toEqual([])
})

/** A companion moved by hand, which tells what it shows */
function movedByHand() {
  let tick: (() => void) | undefined
  let isOver = false
  const every = (ms: number, next: () => void) => {
    isOver = ms !== STEP_MS
    tick = next
    return { cancel: () => void (tick = undefined) }
  }
  const shown: string[] = []
  const mover = createCompanion()
  return {
    shown,
    goTo: (pose: Pose) => mover.take(pose, every, one => void shown.push([one.pose, one.move, one.frame].filter(part => part !== undefined).join(' '))),
    step: (times: number) => { for (let i = 0; i < times; i += 1) tick?.() },
    finish: () => { while (!isOver) tick?.() },
  }
}

/** A quiet companion with a clock moved by hand, which tells what it shows and for how long */
function quietCompanion(random = Math.random) {
  let timer: { ms: number; tick: () => void } | undefined
  const every = (ms: number, tick: () => void) => {
    const own = (timer = { ms, tick })
    return { cancel: () => void (timer === own && (timer = undefined)) }
  }
  const shown: Companion[] = []
  const waits: number[] = []
  const mover = createCompanion(random)
  return {
    shown,
    waits,
    goTo: (pose: Pose) => mover.take(pose, every, one => void shown.push(one)),
    step: (times: number) => { for (let i = 0; i < times; i += 1) if (timer) { waits.push(timer.ms); timer.tick() } },
  }
}

test('a quiet companion does things at random with a pause between them, and never the same surprise twice in a row', async () => {
  const { shown, waits, goTo, step } = quietCompanion()
  goTo('awake')
  step(12_000)
  const done = shown.map(one => one.act).filter((act, i, all) => i === 0 || act !== all[i - 1])
  // It stays still before and after each thing
  expect(done.every((act, i) => (act === undefined) === (i % 2 === 0))).toBe(true)
  const acts = done.filter(act => act !== undefined)
  expect(new Set(acts).size).toBe(Object.keys(ACTS).length)
  const surprises = acts.filter(act => act !== 'looks')
  expect(surprises.some((act, i) => act === surprises[i - 1])).toBe(false)
  expect(acts.some((act, i) => act === 'looks' && acts[i - 1] === 'looks')).toBe(false)
  const share = acts.filter(act => act === 'looks').length / acts.length
  expect(share > 0.2 && share < 0.45).toBe(true)
  expect(new Set(waits)).toEqual(new Set([PAUSE_MS, ACT_MS]))
})

test('the companion greets when it wakes up, and not when it stops calling', async () => {
  const greets = (from: Pose) => {
    const { shown, goTo, step } = quietCompanion()
    goTo(from)
    goTo('awake')
    step(DEPARTURES[from] + ARRIVALS.awake)
    return shown.some(one => one.pose === 'awake' && one.move === 'arrives')
  }
  expect([greets('rests'), greets('needsYou')]).toEqual([true, false])
})

test('a companion called while it walks comes back step by step before it starts', async () => {
  const { shown, goTo, step } = quietCompanion()
  goTo('awake')
  const shiftOf = (one: Companion) => (one.act ? ACTS[one.act][one.frame]!.shift ?? 0 : 0)
  for (let i = 0; i < 9999 && shiftOf(shown.at(-1)!) < 5; i += 1) step(1)
  shown.length = 0
  goTo('thinks')
  step(6)
  expect(shown.slice(0, 6).map(shiftOf)).toEqual([4, 3, 2, 1, 0, 0])
  expect(shown.find(one => one.pose === 'thinks')?.move).toBe('arrives')
})

test('the companion does nothing on its own when it cannot move', async () => {
  const shown: Companion[] = []
  createCompanion().take('awake', undefined, one => void shown.push(one))
  expect(shown.map(one => [one.pose, one.act, one.move])).toEqual([['awake', undefined, undefined]])
})

test('a pose leaves step by step before the next one arrives', async () => {
  const { shown, goTo, finish } = movedByHand()
  goTo('thinks')
  goTo('works')
  finish()
  const steps = (move: string, count: number, pose: Pose) => Array.from({ length: count }, (_, step) => `${pose} ${move} ${step}`)
  expect(shown).toEqual(['thinks 0', ...steps('leaves', DEPARTURES.thinks, 'thinks'), ...steps('arrives', ARRIVALS.works, 'works'), 'works 0'])
})

test('a pose that is still arriving goes back from where it is', async () => {
  const { shown, goTo, step, finish } = movedByHand()
  goTo('thinks')
  goTo('works')
  // Two of the steps of its arrival are on screen
  step(DEPARTURES.thinks + 1)
  shown.length = 0
  goTo('thinks')
  finish()
  const left = shown.filter(one => one.startsWith('works leaves'))
  expect(left.length > 0 && left.length < DEPARTURES.works).toBe(true)
  expect(left.at(-1)).toBe(`works leaves ${DEPARTURES.works - 1}`)
  expect(shown.at(-1)).toBe('thinks 0')
})

test('a pose that is still leaving comes back from where it is', async () => {
  const { shown, goTo, step, finish } = movedByHand()
  goTo('thinks')
  goTo('works')
  step(1)
  shown.length = 0
  goTo('thinks')
  finish()
  expect(shown.every(one => one.startsWith('thinks'))).toBe(true)
  expect(shown.length <= ARRIVALS.thinks).toBe(true)
  expect(shown.at(-1)).toBe('thinks 0')
})

test('only the last of several quick changes arrives', async () => {
  const { shown, goTo, step, finish } = movedByHand()
  goTo('thinks')
  goTo('works')
  step(1)
  goTo('needsYou')
  goTo('rests')
  finish()
  expect(shown.some(one => /works|needsYou/.test(one))).toBe(false)
  expect(shown.at(-1)).toBe('rests 0')
})

test('the companion stops or starts moving in the same pose when the person asks for less motion', async () => {
  let running = 0
  const every = () => {
    running += 1
    return { cancel: () => void (running -= 1) }
  }
  const mover = createCompanion()
  const runningAfter = (canMove: boolean) => {
    mover.take('rests', canMove ? every : undefined, () => {})
    return running
  }
  // Without movement a new pose is drawn at once
  const shown: string[] = []
  const still = createCompanion()
  for (const pose of ['thinks', 'works'] as Pose[]) still.take(pose, undefined, one => void shown.push(`${one.pose} ${one.move} ${one.frame}`))
  expect(shown).toEqual([`thinks undefined ${POSES.thinks.still}`, `works undefined ${POSES.works.still}`])
  expect([true, true, false, false, true].map(runningAfter)).toEqual([1, 1, 0, 0, 1])
})

test('the command understands the greeting and the styles, and anything else asks for the list', async () => {
  expect(askedOf('hello')).toEqual({ kind: 'hello' })
  expect(askedOf('style')).toEqual({ kind: 'list' })
  expect(askedOf('style cards')).toEqual({ kind: 'style', style: 'cards' })
  expect(askedOf('style nope')).toEqual({ kind: 'list', unknown: 'nope' })
  expect(askedOf('companion off')).toEqual({ kind: 'companion', isOn: false })
  expect(askedOf('companion on')).toEqual({ kind: 'companion', isOn: true })
  expect(askedOf('companion')).toEqual({ kind: 'companion' })
  for (const other of ['', 'show my git branch', 'companion maybe', 'usage maybe', 'nope']) expect(askedOf(other)).toEqual({ kind: 'help' })
  expect(askedOf('usage')).toEqual({ kind: 'usage' })
  expect(askedOf('usage off')).toEqual({ kind: 'usage', isOn: false })
  expect(Object.keys(STYLES)).toEqual(['original', 'cards'])
})
