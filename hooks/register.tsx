import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { cards } from './cards'
import { companion } from './companion'
import type { Pose } from './companion'
import { CREATURES } from './creatures'
import { figureRow, hasDivider, ROWS, textRow, WIDTH } from './greeting'
import { layout } from './layout'
import { createCompanion, createFollower, createGreeter } from './motion'
import { dim, joined, plain } from './parts'
import type { Part } from './parts'
import { createReader } from './sources'
import { askedOf, DEFAULTS, styleList } from './styles'
import type { Choices } from '../types'

const frameOnScreen = atom({ plugin: 'statusline', key: 'frame' } as const, null)
const figures = atom({ plugin: 'statusline', key: 'figures' } as const, null)

const companionOnScreen = atom({ plugin: 'statusline', key: 'companion' } as const, { pose: 'rests', frame: 0 })

/** Columns of space on each side, as Claude Code leaves around the rest of the footer */
const MARGIN = 2

/** How long the companion calls the person after a turn ends, before it goes to sleep */
const CALL_MS = 60_000

/** Play the greeting from its first frame */
function greet($: EngineInterface, greeter: ReturnType<typeof createGreeter>) {
  greeter.play((ms, tick) => $.clock.every(ms, tick), frame => void update($, frameOnScreen, () => frame))
}

/** Move the companion to a pose, without a timer when the person asked for less motion, or stop it while it is not drawn */
function move($: EngineInterface, mover: ReturnType<typeof createCompanion>, to: Pose, choices: Choices, isStill: boolean) {
  if (choices.style !== 'cards' || !choices.hasCompanion) return mover.stop()
  const every = (ms: number, tick: () => void) => (isStill ? { cancel: () => {} } : $.clock.every(ms, tick))
  mover.take(to, every, next => void update($, companionOnScreen, () => next))
}

export const register: Register = on => {
  const greeter = createGreeter(() => follower.refill())
  const follower = createFollower(greeter.isPlaying)
  const mover = createCompanion()
  let isStill = false
  let pose: Pose = 'rests'
  let isBusy = false
  let sleepTimer: { cancel: () => void } | undefined
  const choices = () => reader?.choices() ?? DEFAULTS
  let creature = Math.floor(Math.random() * CREATURES.length)
  let version = ''
  let reader: Awaited<ReturnType<typeof createReader>> | undefined

  on('session.start', async ($, e, next) => {
    if (!e.isInteractive) return next(e)

    // The greeting starts first, before anything else is read
    const { prefersReducedMotion } = await $.settings.read()
    isStill = prefersReducedMotion === true
    if (isStill) await update($, frameOnScreen, () => null)
    else greet($, greeter)
    version = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)).version
    const { read: readFigures } = (reader ??= await createReader($))
    follower.start((ms, tick) => $.clock.every(ms, tick), readFigures, view => {
      void update($, figures, () => view)
      // The choices may have changed since the last figures
      move($, mover, pose, view, isStill)
    })
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // Only the steps of the session itself count, not the ones of its subagents
    if (e.agentId !== undefined) return yield* next(e)
    reader?.noteEffort(e.effort === undefined ? undefined : String(e.effort))
    if (isBusy) move($, mover, (pose = 'thinks'), choices(), isStill)
    const result = yield* next(e)
    // After an answer the tools it asked for run, until the next step or the end of the turn
    if (isBusy) move($, mover, (pose = 'works'), choices(), isStill)
    return result
  })

  on('session.state', async ($, e, next) => {
    sleepTimer?.cancel()
    isBusy = e.status === 'busy'
    pose = isBusy ? 'thinks' : 'needsYou'
    move($, mover, pose, choices(), isStill)
    if (e.status === 'idle') sleepTimer = $.clock.after(CALL_MS, () => move($, mover, (pose = 'rests'), choices(), isStill))
    return next(e)
  })

  on('command.describe', { command: 'statusline' }, async ($, e, next) =>
    next({ ...e, description: 'Set up the status line, change its style and companion, or play its greeting', argumentHint: '[hello | style <name> | companion on|off]' }),
  )

  on('command.run', { command: 'statusline' }, async ($, e, next) => {
    const asked = askedOf(e.args ?? '')
    if (asked === undefined) return next(e)
    if (asked.kind === 'list') {
      const list = styleList(choices().style)
      return { text: asked.unknown === undefined ? list : `There is no style called ${asked.unknown}\n\n${list}` }
    }
    if (asked.kind === 'style') {
      await reader?.choose({ style: asked.style })
      return { text: `The status line now has the style ${asked.style} in every session of this computer` }
    }
    if (asked.kind === 'companion') {
      const hasCompanion = asked.isOn ?? !choices().hasCompanion
      await reader?.choose({ hasCompanion })
      const note = choices().style === 'cards' ? '' : ', and it is drawn with /statusline style cards'
      return { text: `The companion is ${hasCompanion ? 'on' : 'off'} in every session of this computer${note}` }
    }
    // Without a number the next creature is any other than the one just shown
    const other = (creature + 1 + Math.floor(Math.random() * (CREATURES.length - 1))) % CREATURES.length
    creature = asked.creature !== undefined && CREATURES[asked.creature] ? asked.creature : other
    greet($, greeter)
    return { text: 'Hello!' }
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const { columns, maxRows } = e.props
    const frame = await read($, frameOnScreen)
    const view = await read($, figures)

    let rows: Part[][]
    if (frame !== null && maxRows >= ROWS && columns >= WIDTH) {
      const margin = plain(' '.repeat(Math.max(0, Math.floor((columns - WIDTH) / 2))))
      rows = Array.from({ length: ROWS }, (_, row) => [
        margin,
        ...figureRow(frame, row, creature),
        dim(hasDivider(frame, row) ? '│  ' : '   '),
        ...textRow(frame, row, creature, version),
      ])
    } else {
      // Nothing is drawn until the first figures are known
      const width = columns - 2 * MARGIN
      if (view?.style === 'cards') {
        const { pose, frame } = await read($, companionOnScreen)
        rows = cards(view, width, maxRows, companion(creature, pose, frame))
      } else {
        rows = view ? layout(view, width, maxRows) : []
      }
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
