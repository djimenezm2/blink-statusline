import { expect, test } from 'claude-code/testing'

import { cards } from './cards'
import { companion, COMPANION_WIDTH, POSES } from './companion'
import type { Pose } from './companion'
import { createCompanion } from './motion'
import { widthOf } from './parts'
import type { Part } from './parts'
import { askedOf, STYLES } from './styles'
import type { View } from '../types'

const VIEW: View = {
  style: 'cards', hasCompanion: true, model: 'Opus 5.6', effort: 'high', isFast: false, folder: 'my-app', seconds: 7800, cost: 12.5,
  branch: { name: 'main', staged: 2, modified: 5, untracked: 1 },
  percents: { context: 31, fiveHour: 40, sevenDay: 88, ram: 53, swap: 19, cpu: 41, disk: 49 },
  resets: { fiveHour: 4200, sevenDay: 388800 },
}
const LONG = { ...VIEW, folder: 'my-app/worktrees/fix-login-screen/src/components/forms/address' }
const PET = companion('rests', 0)
const text = (row: Part[]) => row.map(part => part.text).join('')
const drawn = (view: View, width: number, maxRows = 5) => cards(view, width, maxRows, PET).map(text)

test('no card is wider than the terminal and no form has too many rows', async () => {
  for (let width = 44; width <= 220; width += 4)
    for (const maxRows of [2, 3, 5])
      for (const view of [VIEW, LONG, { ...VIEW, resets: {}, percents: { ram: 23 } }]) {
        const rows = cards(view, width, maxRows, PET)
        expect(rows.length > 0 && rows.length <= maxRows).toBe(true)
        if (maxRows === 5) expect(Math.max(...rows.map(widthOf)) <= width).toBe(true)
      }
})

test('every figure is present in every form wide enough for it', async () => {
  for (let width = 60; width <= 200; width += 5)
    for (const view of [VIEW, LONG]) {
      const all = drawn(view, width).join('\n')
      for (const figure of ['Opus 5.6', 'high', '31%', '2h10m', '$12.50', '40%', '88%', '41%', '53%', '19%', '49%', 'main', '+2', '~5', '?1'])
        expect(all).toContain(figure)
    }
})

test('a short folder has its own card, beside the others or under the plan limits in a narrow terminal', async () => {
  expect(drawn(VIEW, 160).length).toBe(2)
  expect(drawn(VIEW, 110).length).toBe(2)
  const narrow = drawn(VIEW, 62)
  expect(narrow.length).toBe(4)
  expect(narrow[0]).toContain('Opus 5.6')
  expect(narrow[2]).toContain('cpu')
  expect(narrow[2]!.indexOf('my-app')).toBe(narrow[0]!.indexOf('5h'))
})

test('the cards take the place of a companion that is off', async () => {
  for (const width of [160, 110]) {
    const rows = cards({ ...VIEW, hasCompanion: false }, width, 5, PET).map(text)
    expect(rows.length).toBe(2)
    expect(rows[0]).toMatch(/^ Opus/)
  }
})

test('the machine shows its use with bars as the other cards do, so nothing touches the row above', async () => {
  const rows = cards(VIEW, 200, 5, PET)
  const [top, bottom] = rows.map(row => text(row).slice(text(row).indexOf(row === rows[0] ? 'cpu' : 'ram')))
  expect(top!.trimEnd()).toBe('cpu ▆▆▆▆▆▆▆▆ 41%  swap ▆▆▆▆▆▆▆▆ 19%')
  expect(bottom!.trimEnd()).toBe('ram ▆▆▆▆▆▆▆▆ 53%  disk ▆▆▆▆▆▆▆▆ 49%')
})

test('one space is left before the reset, also when a limit reaches 100%', async () => {
  expect(drawn(VIEW, 160).join('\n')).toContain('88% ↻')
  const full = drawn({ ...VIEW, percents: { ...VIEW.percents, sevenDay: 100 } }, 160)
  expect(full[1]).toContain('100% ↻')
  expect(full[0]!.indexOf('↻')).toBe(full[1]!.indexOf('↻'))
})

test('a long folder takes the first row and is cut only when it does not fit there', async () => {
  for (const width of [150, 110, 90]) {
    const rows = drawn(LONG, width)
    expect(rows.length).toBe(3)
    expect(rows[0]).toContain(LONG.folder)
  }
  expect(drawn(LONG, 60)[0]).toMatch(/^…/)
})

test('a plan limit shows when it starts over and nothing else', async () => {
  const all = drawn(VIEW, 160).join('\n')
  expect(all).toContain('88% ↻ 4d12h')
  expect(all).toContain('40% ↻ 1h10m')
  expect(all).not.toContain('out in')
})

test('a folder outside a repository says so, and says nothing until that is known', async () => {
  for (const view of [VIEW, LONG]) {
    expect(drawn({ ...view, branch: null }, 160).join('\n')).toContain('no repo')
    expect(drawn({ ...view, branch: undefined }, 160).join('\n')).not.toContain('no repo')
  }
})

test('the companion has every pose in two rows of the same width', async () => {
  for (const pose of Object.keys(POSES) as Pose[])
    for (let frame = 0; frame < POSES[pose].frames; frame += 1)
      expect(companion(pose, frame).map(widthOf)).toEqual([COMPANION_WIDTH, COMPANION_WIDTH])
  expect(text(companion('works', 3)[0])).toContain('code')
  expect(text(companion('needsYou', 0)[0])).toContain('hey!')
})

test('the companion moves only while something happens', async () => {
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
  expect(timers.some(timer => timer.isOn)).toBe(false)
  expect(shown).toEqual(['works 0', 'works 1', 'rests 0'])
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
