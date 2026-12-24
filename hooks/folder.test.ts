import { expect, test } from 'claude-code/testing'

import { folderRow, folderStrip } from './folder'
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

test('the folder below the cards ends at the right edge without a color behind, and is cut the same way', async () => {
  const long = { ...VIEW, path: '~/dev/my-app/worktrees/fix-login-screen/src/components/forms/address' }
  for (const view of [VIEW, long, { ...VIEW, branch: null }])
    for (const width of [60, 105, 208]) {
      const row = folderRow(view, width)
      expect(widthOf(row)).toBe(width)
      expect(text(row)).toMatch(/\S$/)
      expect(row.every(part => part.backgroundColor === undefined)).toBe(true)
    }
  expect(text(folderRow(VIEW, 60)).trim()).toBe('~/dev/my-app │ main +2 ~5 ?1')
})
