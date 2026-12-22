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

/** Stand for the engine with some figures on screen, and give what draws the status line and reads the band over the prompt */
async function onScreen($: Parameters<TestBody>[0], on: Parameters<TestBody>[1], view: View) {
  on('state.get', (_, e, next) => (e.key === 'figures' ? { value: { value: view, version: 1 } } : next(e)))
  on('ui.render', (engine, e) => {
    const { Text } = engine.ui.resolve(e)
    return <Text>nothing</Text>
  })
  const draw = async () => {
    const ui = await $.ui.mount({ ...SURFACE, component: 'StatusLine', requestId: 'line', props: { ...LINE, columns: 150 } } as never)
    await ui.unmount()
  }
  /** Give the place of the folder in the band over the prompt, or undefined when the band is left to the engine */
  const folderPlace = async (props: object = {}) => {
    const ui = await $.ui.mount({ ...SURFACE, component: 'AbovePrompt', requestId: 'AbovePrompt', props: { ...BAND, ...props } } as never)
    const folder = await ui.find({ key: 'folder', text: /~\/code/ })
    await ui.unmount()
    return folder?.props
  }
  return { draw, folderPlace }
}

for (const style of ['cards', 'original'] as const)
  test(`the folder goes at the right of the band over the prompt in the style ${style}, once the figures are drawn`, async ($, on) => {
    const { draw, folderPlace } = await onScreen($, on, { ...VIEW, style })
    expect(await folderPlace()).toBe(undefined)
    await draw()
    const place = await folderPlace()
    expect([place?.justifyContent, place?.width]).toEqual(['flex-end', BAND.bodyColumns])
    expect(await folderPlace({ hasSurvey: true })).toBe(undefined)
  })
