import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import type { View } from '../types'

const TYPED = { command: 'statusline', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 150 } } as const

test('a style chosen in a session without a status line is saved', async ($, on) => {
  let saved: unknown
  on('store.get', () => ({ value: saved }))
  on('store.set', (_, e) => {
    saved = e.value
    return { value: undefined }
  })
  const run = async (args: string) => (await $.command.run({ ...TYPED, args })).text
  expect(await run('style cards')).toContain('now has the style cards')
  expect(saved).toEqual({ style: 'cards', hasCompanion: true })
  expect(await run('style')).toContain('● cards')
  await run('companion off')
  expect(saved).toEqual({ style: 'cards', hasCompanion: false })
})

test('a computer where nobody chose starts with the cards, and keeps the original where it was chosen', async ($, on) => {
  let saved: unknown
  on('store.get', () => ({ value: saved }))
  const list = async () => (await $.command.run({ ...TYPED, args: 'style' })).text
  expect(await list()).toContain('● cards')
  saved = { style: 'original', hasCompanion: true }
  expect(await list()).toContain('● original')
})

test('a choice that cannot be saved is told', async ($, on) => {
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => {
    throw new Error('disk full')
  })
  expect((await $.command.run({ ...TYPED, args: 'style cards' })).text).toContain('could not be saved')
})

test('nothing is saved when the choices in use cannot be read', async ($, on) => {
  let saved: unknown
  on('store.get', () => {
    throw new Error('not readable')
  })
  on('store.set', (_, e) => {
    saved = e.value
    return { value: undefined }
  })
  expect((await $.command.run({ ...TYPED, args: 'companion off' })).text).toContain('could not be saved')
  expect(saved).toBe(undefined)
})

const VIEW: View = {
  model: 'Opus 5.6', isFast: false, isStill: false, path: '~/code', branch: null, seconds: 480, cost: 0.53,
  resets: {}, percents: { context: 31 }, style: 'cards', hasCompanion: true,
}
const SURFACE = { plugin: 'statusline', surface: 'terminal', viewport: { columns: 150, rows: 40, isFullscreen: true } } as const
const LINE = { text: null, isManaged: false, isWorking: false, maxRows: 5, view: {} }
const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 150, scroll: { offset: 0, bodyRows: 5 }, view: {} }

/** Stand for the engine with some figures on screen, and give the readers of the two places of the folder */
async function folderPlaces($: Parameters<TestBody>[0], on: Parameters<TestBody>[1], view: View) {
  on('state.get', (_, e, next) => (e.key === 'figures' ? { value: { value: view, version: 1 } } : next(e)))
  on('prompt.change', (_, e) => ({ text: e.text, cursor: e.cursor }) as never)
  on('ui.render', (engine, e) => {
    const { Text } = engine.ui.resolve(e)
    return <Text>nothing</Text>
  })
  /** Count the rows from the folder behind the interface to the end of the window */
  const rowsUnder = async () => {
    const props = { columns: 150, rows: 40, isWorking: false, view: {} }
    const ui = await $.ui.mount({ ...SURFACE, component: 'Underlay', requestId: 'Underlay', props } as never)
    const over = await ui.find({ key: 'over' })
    await ui.unmount()
    return 40 - 1 - Number(over?.props.height)
  }
  const isIn = async (component: 'Underlay' | 'AbovePrompt') => {
    const props = component === 'Underlay' ? { columns: 150, rows: 40, isWorking: false, view: {} } : BAND
    const ui = await $.ui.mount({ ...SURFACE, component, requestId: component, props } as never)
    const found = await ui.find({ type: 'Text', text: /~\/code/ })
    await ui.unmount()
    return found !== undefined && found !== null
  }
  /** Tell whether the band over the prompt leaves an empty row, in the place of what the engine draws */
  const hasEmptyRow = async () => {
    const ui = await $.ui.mount({ ...SURFACE, component: 'AbovePrompt', requestId: 'AbovePrompt', props: BAND } as never)
    const row = await ui.find({ type: 'Text' })
    await ui.unmount()
    return row?.text === ' '
  }
  const draw = async (columns: number) => {
    const ui = await $.ui.mount({ ...SURFACE, component: 'StatusLine', requestId: 'line', props: { ...LINE, columns } } as never)
    await ui.unmount()
  }
  const write = async (text: string) => {
    const { change } = $.prompt as unknown as { change: (box: object) => Promise<unknown> }
    await change({ text, cursor: text.length, origin: { kind: 'engine' } })
  }
  return { isIn, rowsUnder, hasEmptyRow, draw, write }
}

test('the folder goes behind the interface once the cards are drawn, and hides while a menu is open', async ($, on) => {
  const { isIn, hasEmptyRow, draw, write } = await folderPlaces($, on, VIEW)
  expect(await isIn('Underlay')).toBe(false)
  expect(await hasEmptyRow()).toBe(false)
  await draw(150)
  expect(await isIn('Underlay')).toBe(true)
  expect(await isIn('AbovePrompt')).toBe(false)
  expect(await hasEmptyRow()).toBe(true)
  await write('/st')
  expect(await isIn('Underlay')).toBe(false)
  await write('hello')
  expect(await isIn('Underlay')).toBe(true)
})

test('the folder of the original style goes right over the prompt too, whatever rows its figures take', async ($, on) => {
  const { isIn, rowsUnder, hasEmptyRow, draw } = await folderPlaces($, on, { ...VIEW, style: 'original' })
  await draw(150)
  expect(await isIn('Underlay')).toBe(true)
  expect(await hasEmptyRow()).toBe(true)
  // The prompt box and the mode take four rows, and the figures two in a wide terminal
  expect(await rowsUnder()).toBe(6)
})

test('the folder of the cards stays right over the prompt', async ($, on) => {
  const { rowsUnder, draw } = await folderPlaces($, on, VIEW)
  await draw(150)
  expect(await rowsUnder()).toBe(8)
})
