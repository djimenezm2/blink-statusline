import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { fitCards } from './cards'
import { COMMANDS } from './styles'
import type { View } from '../types'

const TYPED = { command: 'blink', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 150 } } as const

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

test('a city is chosen with the command, which tells the one it found, and stays when it is not found', async ($, on) => {
  let saved: unknown
  let isUp = true
  let isAway = false
  on('env.get', (_, e) => ({ value: isAway && e.name === 'SSH_CONNECTION' ? '10.0.0.1' : undefined }))
  on('store.get', () => ({ value: saved }))
  on('store.set', (_, e) => {
    saved = e.value
    return { value: undefined }
  })
  on('http.fetch', (_, e) => {
    const found = { name: 'Lima', admin1: 'Lima Province', country: 'Peru', latitude: -12.04, longitude: -77.03, timezone: 'America/Lima' }
    const text = JSON.stringify(/name=Lima&/.test(e.url) ? { results: [found] } : {})
    return { value: isUp ? { ok: true, status: 200, headers: {}, text } : { ok: false, status: 500, headers: {}, text: '' } } as never
  })
  const run = async (args: string) => (await $.command.run({ ...TYPED, args })).text
  expect(await run('weather')).toContain('No city is chosen yet')
  const answer = await run('weather Lima')
  expect(answer).toContain('Weather for Lima, Lima Province, Peru')
  expect(answer).toContain('Weather data by Open-Meteo.com')
  const chosen = saved
  expect((chosen as View).place).toEqual({ city: 'Lima', region: 'Lima Province', country: 'Peru', latitude: -12.04, longitude: -77.03, timezone: 'America/Lima' })
  expect(await run('weather Limaa')).toBe('No city is called Limaa. Did you mean Lima, Lima Province, Peru?')
  expect(await run('weather Xyzxyz')).toContain('so nothing changed')
  isUp = false
  expect(await run('weather Lima')).toContain('did not answer')
  expect(saved).toEqual(chosen)
  // Over SSH the connection is the one of the other computer, so nothing is asked
  isUp = true
  isAway = true
  expect(await run('weather here')).toContain('Over SSH')
  expect(saved).toEqual(chosen)
  // The other choices keep the city
  await run('icons nerd')
  expect(saved).toEqual({ ...(chosen as object), hasFontIcons: true })
  await run('weather off')
  expect((saved as View).place).toBe('off')
})

test('a computer where nobody chose starts with the cards, and keeps the original where it was chosen', async ($, on) => {
  let saved: unknown
  on('store.get', () => ({ value: saved }))
  const list = async () => (await $.command.run({ ...TYPED, args: 'style' })).text
  expect(await list()).toContain('● cards')
  saved = { style: 'original', hasCompanion: true }
  expect(await list()).toContain('● original')
})

test('the list of commands comes for anything that is not one', async $ => {
  const list = (await $.command.run({ ...TYPED, args: '' })).text
  expect((await $.command.run({ ...TYPED, args: 'nope' })).text).toBe(list)
  for (const [command, about] of COMMANDS) {
    expect(list).toContain(command)
    expect(list).toContain(about)
  }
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
const SURFACE = { plugin: 'blink-statusline', surface: 'terminal', viewport: { columns: 150, rows: 40, isFullscreen: true } } as const
const LINE = { text: null, isManaged: false, isWorking: false, maxRows: 5, view: {} }
const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 150, scroll: { offset: 0, bodyRows: 5 }, view: {} }

/** Stand for the engine with some figures on screen, and give what draws the status line and reads the band over the prompt */
async function onScreen($: Parameters<TestBody>[0], on: Parameters<TestBody>[1], view: View) {
  on('state.get', (_, e, next) => (e.key === 'figures' ? { value: { value: view, version: 1 } } : next(e)))
  on('ui.render', (engine, e) => {
    const { Text } = engine.ui.resolve(e)
    return <Text>nothing</Text>
  })
  /** Draw the status line and tell whether the folder is in it */
  const draw = async (maxRows = LINE.maxRows) => {
    const ui = await $.ui.mount({ ...SURFACE, component: 'StatusLine', requestId: 'line', props: { ...LINE, maxRows, columns: 150 } } as never)
    const folder = await ui.find({ text: /^~\/code$/ })
    await ui.unmount()
    return folder !== undefined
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

for (const [style, maxRows] of [['original', 5], ['cards', 4]] as const)
  test(`the folder goes at the right of the band over the prompt in the style ${style} with ${maxRows} rows, once the figures are drawn`, async ($, on) => {
    const { draw, folderPlace } = await onScreen($, on, { ...VIEW, style })
    expect(await folderPlace()).toBe(undefined)
    expect(await draw(maxRows)).toBe(false)
    const place = await folderPlace()
    expect([place?.justifyContent, place?.width]).toEqual(['flex-end', BAND.bodyColumns])
    expect(await folderPlace({ hasSurvey: true })).toBe(undefined)
  })

test('the folder goes below the cards where there is a row for it, and then the band over the prompt is left to the engine', async ($, on) => {
  const { draw, folderPlace } = await onScreen($, on, VIEW)
  expect(await draw(5)).toBe(true)
  expect(await folderPlace()).toBe(undefined)
  // It goes back over the prompt when a notice takes that row
  expect(await draw(4)).toBe(false)
  expect(await folderPlace()).not.toBe(undefined)
})

test('the names over the cards reach the right edge of the status line', async ($, on) => {
  const view = { ...VIEW, session: 'Payments migration', computer: 'office-desktop' }
  await onScreen($, on, view)
  const isWhole = (columns: number) => fitCards(view, columns, 5)?.rows[0]!.some(part => part.text === view.session) === true
  let columns = 40
  while (!isWhole(columns)) columns += 1
  const ui = await $.ui.mount({ ...SURFACE, component: 'StatusLine', requestId: 'line', props: { ...LINE, columns } } as never)
  expect(await ui.find({ text: /^Payments migration$/ })).not.toBe(undefined)
  await ui.unmount()
})

test('the companion wakes up while something is written, and sleeps again a minute after the last letter', async ($, on) => {
  const clock = mock.clock(on)
  const { draw } = await onScreen($, on, VIEW)
  on('prompt.change', (_, e) => ({ text: e.text }))
  let pose = 'rests'
  on('state.set', (_, e, next) => {
    if (e.key === 'companion') pose = (e.value as { pose: string }).pose
    return next(e)
  })
  const write = async (text: string) => {
    const { change } = $.prompt as unknown as { change: (box: object) => Promise<unknown> }
    await change({ text, cursor: text.length, origin: { kind: 'engine' } })
    // Lets what the event started end
    await clock.advance(1)
  }
  await draw()
  expect(pose).toBe('rests')
  await write('h')
  expect(pose).toBe('awake')
  await clock.advance(50_000)
  await write('he')
  await clock.advance(50_000)
  expect(pose).toBe('awake')
  // It may have to walk back to its place first
  await clock.advance(10_500)
  expect(pose).toBe('rests')
  // An empty box, as after a message is sent, wakes nobody
  await write('')
  expect(pose).toBe('rests')
})

test('the companion calls for five seconds when a turn ends, stays up for a minute and sleeps, and keeps calling while Claude waits', async ($, on) => {
  const clock = mock.clock(on)
  const { draw } = await onScreen($, on, VIEW)
  on('prompt.change', (_, e) => ({ text: e.text }))
  on('session.state', (_, e) => ({ status: e.status }) as never)
  let pose = 'rests'
  on('state.set', (_, e, next) => {
    if (e.key === 'companion') pose = (e.value as { pose: string }).pose
    return next(e)
  })
  const { state } = $.session as unknown as { state: (args: object) => Promise<unknown> }
  const become = async (status: string) => {
    await state({ status })
    await clock.advance(1)
  }
  await draw()
  await become('waiting')
  await clock.advance(62_000)
  expect(pose).toBe('needsYou')
  await become('busy')
  await clock.advance(1000)
  await become('idle')
  await clock.advance(2000)
  // Writing does not end its call before time
  const { change } = $.prompt as unknown as { change: (box: object) => Promise<unknown> }
  await change({ text: 'h', cursor: 1, origin: { kind: 'engine' } })
  await clock.advance(2500)
  expect(pose).toBe('needsYou')
  await clock.advance(1500)
  expect(pose).toBe('awake')
  await clock.advance(55_000)
  expect(pose).toBe('awake')
  await clock.advance(6000)
  expect(pose).toBe('rests')
})
