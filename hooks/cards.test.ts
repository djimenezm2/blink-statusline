import { expect, test } from 'claude-code/testing'

import { chart } from './bars'
import { fitCards, folderStrip, isFolderRowFree, withCompanion } from './cards'
import { companion, COMPANION_WIDTH, POSES } from './companion'
import type { Pose } from './companion'
import { createCompanion } from './motion'
import { widthOf } from './parts'
import type { Part } from './parts'
import { askedOf, STYLES } from './styles'
import type { View } from '../types'

const VIEW: View = {
  style: 'cards', hasCompanion: true, model: 'Opus 5.6', effort: 'high', isFast: false, isStill: false, folder: 'my-app', path: '~/dev/my-app', seconds: 7800, cost: 12.5,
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
  expect(cards(VIEW, 160, 3, PET)).toBe(undefined)
})

test('every figure is in the cards', async () => {
  const all = drawn(VIEW).join('\n')
  for (const figure of ['Opus 5.6', 'high', '2h10m up', '31%', '$12.50', '40% ↻ 1h10m', '88% ↻ 4d12h', '41%', '53%', '19%', '49%'])
    expect(all).toContain(figure)
})

test('a narrower terminal gets shorter charts first and then no companion', async () => {
  const whole = widthOf(cards(VIEW, 160, 5, PET)![0]!)
  const widths = [whole, whole - 1, whole - 6].map(width => widthOf(cards(VIEW, width, 5, PET)![0]!))
  expect(widths[0]! - widths[1]!).toBe(5)
  expect(widths[1]! - widths[2]!).toBe(COMPANION_WIDTH + 1)
  expect(drawn({ ...VIEW, hasCompanion: false })[1]).toMatch(/^ Opus/)
})

test('the padding above and below a card is a quarter of a row', async () => {
  const rows = cards({ ...VIEW, hasCompanion: false }, 160, 5, PET)!
  expect(rows[0]![0]!.text).toMatch(/^▂+$/)
  expect(rows[3]![0]!.text).toMatch(/^▆+$/)
  expect([rows[0]![0]!.isInverse, rows[3]![0]!.isInverse]).toEqual([undefined, true])
})

test('the bars of the machine have nothing behind and leave a gap to the ones above', async () => {
  const full = { ...VIEW, percents: { ...VIEW.percents, ram: 100, swap: 100, cpu: 100, disk: 100 }, history: { cpu: Array(15).fill(100), ram: Array(15).fill(100) } }
  for (const row of cards(full, 160, 5, PET)!.slice(1, 3)) {
    const machine = row.slice(row.findIndex(part => /^(cpu|ram) $/.test(part.text)))
    const bars = machine.filter(part => /^[▁-█]$/.test(part.text))
    expect(bars.length).toBe(16)
    expect(bars.every(part => part.text === '▆' && part.backgroundColor === '#262626')).toBe(true)
  }
})

test('the bars of the plan limits leave a gap between them', async () => {
  const [, upper, lower] = cards(VIEW, 160, 5, PET)!
  expect(upper!.some(part => /^▁+$/.test(part.text) && part.color === '#262626')).toBe(true)
  expect(lower!.some(part => /^▇+$/.test(part.text) && part.backgroundColor === '#262626')).toBe(true)
})

test('a chart shows the last fifteen readings and keeps its width while the first ones arrive', async () => {
  expect(widthOf(chart([]))).toBe(15)
  expect(text(chart([0, 50, 100]))).toBe(`${' '.repeat(13)}▃▆`)
  expect(text(chart(Array.from({ length: 30 }, (_, i) => (i < 15 ? 100 : 50))))).toBe('▃'.repeat(15))
})

test('one space is left before the reset, also when a limit reaches 100%', async () => {
  const full = drawn({ ...VIEW, percents: { ...VIEW.percents, sevenDay: 100 } })
  expect(full[2]).toContain('100% ↻')
  expect(full[1]!.indexOf('↻')).toBe(full[2]!.indexOf('↻'))
})

test('a single plan limit has its bar over the time left', async () => {
  const rows = drawn({ ...VIEW, percents: ONE_LIMIT })
  expect(rows[1]).toContain('7d ')
  expect(rows[2]).toContain('resets in 4d12h')
  expect(rows.join('')).not.toContain('↻')
  expect(drawn({ ...VIEW, percents: { cpu: 5 } }).join('')).not.toContain('resets')
})

test('the folder is whole over the prompt, and is cut only when the terminal is narrower', async () => {
  const long = { ...VIEW, path: '~/dev/my-app/worktrees/fix-login-screen/src/components/forms/address' }
  expect(text(folderStrip(long, 150))).toBe(` ${long.path}  ·  main +2 ~5 ?1 `)
  expect(widthOf(folderStrip(long, 60)) <= 60).toBe(true)
  expect(text(folderStrip({ ...VIEW, branch: null }, 150))).toBe(' ~/dev/my-app  ·  not in a git repo ')
  expect(text(folderStrip({ ...VIEW, branch: undefined }, 150))).toBe(' ~/dev/my-app ')
})

test('the folder leaves its row to the menus of the prompt and to a text of more than one row', async () => {
  const isFree = (draft: string, columns = 100) => isFolderRowFree(draft, draft.length, columns)
  for (const draft of ['', 'fix the login', 'write to ana@example.com', 'see @src/app.ts and fix it', 'a'.repeat(95)]) expect(isFree(draft)).toBe(true)
  for (const draft of ['/sta', '@', 'see @src/ap', 'one\ntwo', 'a'.repeat(96)]) expect(isFree(draft)).toBe(false)
  expect(isFolderRowFree('see @src and go', 8, 100)).toBe(false)
})

test('the free line of a lying bar goes toward the other bar, or to the edge of the card when it is alone', async () => {
  // A bar with its free line above is drawn with ▇, and with ▁ in the color of the card when it is below
  const barsOf = (view: View) => cards(view, 150, 5, PET)!.slice(1, 3).map(row => {
    const line = text(row)
    return ['ctx', '5h', '7d'].flatMap(name => line.match(new RegExp(`${name} ([▇▁])`))?.slice(1).map(glyph => `${name} ${glyph}`) ?? [])
  })
  expect(barsOf(VIEW)).toEqual([['5h ▁'], ['ctx ▁', '7d ▇']])
  expect(barsOf({ ...VIEW, percents: ONE_LIMIT })).toEqual([['7d ▇'], ['ctx ▁']])
})

test('the companion has every pose in four rows of the same width, and stands in the middle of them', async () => {
  for (const pose of Object.keys(POSES) as Pose[])
    for (let frame = 0; frame < POSES[pose].frames; frame += 1)
      expect(companion(pose, frame).map(widthOf)).toEqual(Array(4).fill(COMPANION_WIDTH))
  // The body has the same shape in every pose, whatever its colors and what it has beside
  const outline = (pose: Pose) => companion(pose, 0).map(row => text(row).slice(0, 7))
  expect(outline('rests').map(row => row.trim() !== '')).toEqual([false, true, true, false])
  for (const pose of Object.keys(POSES) as Pose[]) expect(outline(pose)).toEqual(outline('rests'))
  expect(text(companion('works', 6)[0]!)).toContain('code')
  expect(text(companion('needsYou', 0)[1]!)).toContain('hey!')
})

test('the letters of its sleep are born beside it and climb one after another', async () => {
  const letters = (frame: number) => companion('rests', frame).slice(0, 3).map(row => text(row).slice(8).trimEnd())
  expect([0, 1, 2, 3, 4, 5].map(letters)).toEqual([
    ['', '', 'z'], ['', ' z', 'z'], ['  Z', ' z', 'z'], ['  Z', ' z', ''], ['  Z', '', ''], ['', '', ''],
  ])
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
  const shown: string[] = []
  const show = (one: { pose: Pose; frame: number }) => void shown.push(`${one.pose} ${one.frame}`)
  const mover = createCompanion()
  mover.take('works', every, show)
  timers[0]!.tick()
  mover.take('works', every, show)
  expect(timers.length).toBe(1)
  mover.take('rests', every, show)
  expect(timers.filter(timer => timer.isOn).map(timer => timer.ms)).toEqual([POSES.rests.ms])
  mover.stop()
  expect(timers.some(timer => timer.isOn)).toBe(false)
  expect(shown).toEqual(['works 0', 'works 1', 'rests 0'])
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
  expect([true, true, false, false, true].map(runningAfter)).toEqual([1, 1, 0, 0, 1])
})

test('the command understands the greeting and the styles, and leaves the rest to Claude Code', async () => {
  expect(askedOf('hello')).toEqual({ kind: 'hello' })
  expect(askedOf('style')).toEqual({ kind: 'list' })
  expect(askedOf('style cards')).toEqual({ kind: 'style', style: 'cards' })
  expect(askedOf('style nope')).toEqual({ kind: 'list', unknown: 'nope' })
  expect(askedOf('companion off')).toEqual({ kind: 'companion', isOn: false })
  expect(askedOf('companion on')).toEqual({ kind: 'companion', isOn: true })
  expect(askedOf('companion')).toEqual({ kind: 'companion' })
  expect(askedOf('')).toBe(undefined)
  expect(askedOf('show my git branch')).toBe(undefined)
  expect(Object.keys(STYLES)).toEqual(['original', 'cards'])
})
