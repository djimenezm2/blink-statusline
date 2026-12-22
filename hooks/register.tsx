import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { CREATURES } from './creatures'
import { figureRow, hasDivider, ROWS, textRow, WIDTH } from './greeting'
import { layout } from './layout'
import { createFollower, createGreeter } from './motion'
import { dim, joined, plain } from './parts'
import type { Part } from './parts'
import { createReader } from './sources'

const frameOnScreen = atom({ plugin: 'statusline', key: 'frame' } as const, null)
const figures = atom({ plugin: 'statusline', key: 'figures' } as const, null)

/** Columns of space on each side, as Claude Code leaves around the rest of the footer */
const MARGIN = 2

export const register: Register = on => {
  const greeter = createGreeter(() => follower.refill())
  const follower = createFollower(greeter.isPlaying)
  let creature = Math.floor(Math.random() * CREATURES.length)
  let reader: Awaited<ReturnType<typeof createReader>> | undefined

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    if (!e.isInteractive) return result

    await $.command.register({ name: 'hello', description: 'Play the status line greeting again' })
    const { read: readFigures } = (reader ??= await createReader($))
    follower.start((ms, tick) => $.clock.every(ms, tick), readFigures, view => void update($, figures, () => view))
    const { prefersReducedMotion } = await $.settings.read()
    if (prefersReducedMotion !== true) {
      greeter.play((ms, tick) => $.clock.every(ms, tick), frame => void update($, frameOnScreen, () => frame))
    }
    return result
  })

  on('turn.step', async function* ($, e, next) {
    // A subagent can think with another effort than the session
    if (e.agentId === undefined && e.effort !== undefined) reader?.noteEffort(String(e.effort))
    return yield* next(e)
  })

  on('command.run', { command: 'hello' }, async ($, e) => {
    const asked = Number(e.args) - 1
    // Without a number the next creature is any other than the one just shown
    const other = (creature + 1 + Math.floor(Math.random() * (CREATURES.length - 1))) % CREATURES.length
    creature = CREATURES[asked] ? asked : other
    greeter.play((ms, tick) => $.clock.every(ms, tick), frame => void update($, frameOnScreen, () => frame))
    return { text: 'Hello!' }
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    const { columns, maxRows } = e.props
    const frame = await read($, frameOnScreen)
    const view = await read($, figures)

    let rows: Part[][]
    if (frame !== null && maxRows >= ROWS) {
      const margin = plain(' '.repeat(Math.max(0, Math.floor((columns - WIDTH) / 2))))
      rows = Array.from({ length: ROWS }, (_, row) => [
        margin,
        ...figureRow(frame, row, creature),
        dim(hasDivider(frame, row) ? '│  ' : '   '),
        ...textRow(frame, row, creature),
      ])
    } else if (view) {
      rows = layout(view, columns - 2 * MARGIN, maxRows)
    } else {
      return next(e)
    }
    return (
      <Box flexDirection="column">
        {rows.map(row => (
          <Box>
            {joined(row).map(part => (
              <Text color={part.color} backgroundColor={part.backgroundColor} bold={part.isBold} dimColor={part.isDim}>
                {part.text}
              </Text>
            ))}
          </Box>
        ))}
      </Box>
    )
  })
}
