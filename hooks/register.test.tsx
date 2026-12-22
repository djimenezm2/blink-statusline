import { expect, test } from 'claude-code/testing'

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

test('a choice that cannot be saved is told', async ($, on) => {
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => {
    throw new Error('disk full')
  })
  expect((await $.command.run({ ...TYPED, args: 'style cards' })).text).toContain('could not be saved')
})
