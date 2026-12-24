import { expect, test } from 'claude-code/testing'

import { fitCards } from './cards'
import { COMPANION_WIDTH } from './companion'
import { folderStrip } from './folder'
import { widthOf } from './parts'
import type { Part } from './parts'
import type { View } from '../types'

const VIEW: View = {
  style: 'cards', hasCompanion: true, model: 'Opus 5.6', isFast: false, isStill: false, path: '~/dev/my-app', seconds: 7800, cost: 12.5,
  branch: { name: 'main', staged: 2, modified: 5, untracked: 1 }, percents: {}, resets: {},
}
const text = (row: Part[]) => row.map(part => part.text).join('')

test('the folder is whole over the prompt, and is cut only when the terminal is narrower', async () => {
  const long = { ...VIEW, path: '~/dev/my-app/worktrees/fix-login-screen/src/components/forms/address' }
  expect(text(folderStrip(long, 150))).toBe(` ${long.path} │ main +2 ~5 ?1 `)
  expect(widthOf(folderStrip(long, 60)) <= 60).toBe(true)
  expect(text(folderStrip({ ...VIEW, branch: null }, 150))).toBe(' ~/dev/my-app │ not in a git repo ')
  expect(text(folderStrip({ ...VIEW, branch: undefined }, 150))).toBe(' ~/dev/my-app ')
})

test('the folder ends at the right edge of the last row of the cards without a color behind, and says so when it does not fit', async () => {
  const long = { ...VIEW, path: '~/dev/my-app/worktrees/fix-login-screen/src/components/forms/address' }
  const last = (view: View, width: number) => {
    const { rows, hasCompanion, hasFolder } = fitCards({ ...view, percents: { context: 31, sevenDay: 88 } }, width, 4)!
    const folder = text(rows[3]!).replace(/^[▀ ]+/, '')
    expect(hasFolder).toBe(folder !== '')
    if (hasFolder) expect(widthOf(rows[3]!) + (hasCompanion ? COMPANION_WIDTH + 1 : 0)).toBe(width)
    expect(rows[3]!.every(part => part.backgroundColor === undefined)).toBe(true)
    return folder
  }
  expect(last(VIEW, 160)).toBe('~/dev/my-app │ main +2 ~5 ?1')
  expect(last({ ...VIEW, branch: null }, 160)).toBe('~/dev/my-app │ not in a git repo')
  expect(last(long, 160)).toBe(`${long.path} │ main +2 ~5 ?1`)
  expect(last(long, 130)).toMatch(/^….+\/address │ main \+2 ~5 \?1$/)
  expect(last(VIEW, 80)).toBe('')
})
