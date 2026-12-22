import { atom, read, update } from 'claude-code'
import type { ElementConstructor, EngineInterface, Register, TextProps } from 'claude-code'

import { fitCards, withCompanion } from './cards'
import { companion } from './companion'
import type { Pose } from './companion'
import { folderStrip, isFolderRowFree } from './folder'
import { figureRow, hasDivider, ROWS, textRow, WIDTH } from './greeting'
import { layout } from './layout'
import { createCompanion, createFollower, createGreeter } from './motion'
import { dim, joined, plain } from './parts'
import type { Part } from './parts'
import { createReader, readChoices } from './sources'
import { askedOf, DEFAULTS, styleList } from './styles'
import type { Choices, Frame, View } from '../types'

const frameOnScreen = atom({ plugin: 'statusline', key: 'frame' } as const, null)
const figures = atom({ plugin: 'statusline', key: 'figures' } as const, null)
const companionOnScreen = atom({ plugin: 'statusline', key: 'companion' } as const, { pose: 'rests', frame: 0 })
const hasFolderRow = atom({ plugin: 'statusline', key: 'hasFolderRow' } as const, true)

/** Columns of space on each side, as Claude Code leaves around the rest of the footer */
const MARGIN = 2

/** How long the companion calls the person after a turn ends, before it goes to sleep */
const CALL_MS = 60_000

/** Play the greeting from its first frame */
function greet($: EngineInterface, greeter: ReturnType<typeof createGreeter>) {
  greeter.play((ms, tick) => $.clock.every(ms, tick), frame => void update($, frameOnScreen, () => frame))
}

/** Keep whether what is written in the prompt box leaves free the row of the folder, and save it only when it changes */
function noteDraft($: EngineInterface, { text, cursor }: { text: string; cursor: number }, columns: number, wasFree: boolean) {
  const isFree = isFolderRowFree(text, cursor, columns)
  if (isFree !== wasFree) void update($, hasFolderRow, () => isFree)
  return isFree
}

/** Move the companion to a pose, without a timer when the person asked for less motion, or stop it while it is not drawn */
function move($: EngineInterface, mover: ReturnType<typeof createCompanion>, to: Pose, isDrawn: boolean, isStill: boolean) {
  if (!isDrawn) return mover.stop()
  const every = (ms: number, tick: () => void) => $.clock.every(ms, tick)
  mover.take(to, isStill ? undefined : every, next => void update($, companionOnScreen, () => next))
}

/** The columns and the rows that the status line can use */
type Size = { columns: number; maxRows: number }

/** The rows under the folder that belong to Claude Code, which are the prompt box with its two lines and the mode */
const ROWS_OF_PROMPT = 4

/** Tell whether the greeting is on screen, which needs more room than the figures */
const hasGreeting = (frame: Frame, columns: number, maxRows: number) => frame !== null && maxRows >= ROWS && columns >= WIDTH

/** Place the figures in the style of the person, or in the original one where the cards do not fit */
function figuresIn(view: View, { columns, maxRows }: Size): { rows: Part[][]; hasCompanion: boolean } {
  const width = columns - 2 * MARGIN
  const cards = view.style === 'cards' ? fitCards(view, width, maxRows) : undefined
  return cards ?? { rows: layout(view, width, maxRows), hasCompanion: false }
}

/** Draw the parts of a row */
const draw = (row: Part[], Text: ElementConstructor<TextProps>) =>
  joined(row).map(part => (
    <Text color={part.color} backgroundColor={part.backgroundColor} bold={part.isBold} dimColor={part.isDim} inverse={part.isInverse}>
      {part.text}
    </Text>
  ))

export const register: Register = on => {
  const greeter = createGreeter(() => follower.refill())
  const follower = createFollower(greeter.isPlaying)
  const mover = createCompanion()
  let isStill = false
  let pose: Pose = 'rests'
  let isBusy = false
  let sleepTimer: { cancel: () => void } | undefined
  let version = ''
  /** The size of the status line the last time it was drawn, without rows until then */
  let size: Size = { columns: Infinity, maxRows: 0 }
  let isCompanionDrawn = false
  /** What is written in the prompt box, and whether it leaves free the row of the folder */
  let draft = { text: '', cursor: 0 }
  let isRowFree = true
  let isMouseOff = false
  let reader: Awaited<ReturnType<typeof createReader>> | undefined

  on('session.start', async ($, e, next) => {
    if (!e.isInteractive) return next(e)

    // The greeting starts first, before anything else is read
    const { prefersReducedMotion } = await $.settings.read()
    isStill = prefersReducedMotion === true
    if (isStill) await update($, frameOnScreen, () => null)
    else greet($, greeter)
    isMouseOff = /^(1|true|yes|on)$/i.test((await $.env.get('CLAUDE_CODE_DISABLE_MOUSE')) ?? '')
    // What was already written in the prompt box counts too, as after a reload
    draft = await $.prompt.read()
    isRowFree = isFolderRowFree(draft.text, draft.cursor, size.columns)
    await update($, hasFolderRow, () => isRowFree)
    version = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)).version
    const { read: readFigures } = (reader ??= await createReader($, isStill))
    follower.start((ms, tick) => $.clock.every(ms, tick), readFigures, view => {
      void update($, figures, () => view)
      // The choices, the size of the terminal and the settings may have changed since the last figures
      isStill = view.isStill
      isRowFree = noteDraft($, draft, size.columns, isRowFree)
      move($, mover, pose, isCompanionDrawn, isStill)
    })
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // Only the steps of the session itself count, not the ones of its subagents
    if (e.agentId !== undefined) return yield* next(e)
    reader?.noteEffort(e.effort === undefined ? undefined : String(e.effort))
    if (isBusy) move($, mover, (pose = 'thinks'), isCompanionDrawn, isStill)
    const result = yield* next(e)
    // After an answer the tools it asked for run, until the next step or the end of the turn
    if (isBusy) move($, mover, (pose = 'works'), isCompanionDrawn, isStill)
    return result
  })

  on('session.state', async ($, e, next) => {
    sleepTimer?.cancel()
    isBusy = e.status === 'busy'
    pose = isBusy ? 'thinks' : 'needsYou'
    move($, mover, pose, isCompanionDrawn, isStill)
    if (e.status === 'idle') sleepTimer = $.clock.after(CALL_MS, () => move($, mover, (pose = 'rests'), isCompanionDrawn, isStill))
    return next(e)
  })

  on('command.describe', { command: 'statusline' }, async ($, e, next) =>
    next({ ...e, description: 'Set up the status line, change its style and companion, or play its greeting', argumentHint: '[hello | style <name> | companion on|off]' }),
  )

  on('command.run', { command: 'statusline' }, async ($, e, next) => {
    const asked = askedOf(e.args ?? '')
    if (asked === undefined) return next(e)
    if (asked.kind === 'list') {
      const saved = await readChoices($).catch(() => DEFAULTS)
      const list = styleList(saved.style)
      return { text: asked.unknown === undefined ? list : `There is no style called ${asked.unknown}\n\n${list}` }
    }
    if (asked.kind !== 'hello') {
      let chosen: Choices
      try {
        chosen = await readChoices($)
        if (asked.kind === 'style') chosen = { ...chosen, style: asked.style }
        else chosen = { ...chosen, hasCompanion: asked.isOn ?? !chosen.hasCompanion }
        await $.store.set('choices', chosen)
      } catch {
        return { text: 'The choice could not be saved, so nothing changed' }
      }
      reader?.noteChoices(chosen)
      if (asked.kind === 'style') return { text: `The status line now has the style ${asked.style} in every session of this computer` }
      const note = chosen.style === 'cards' ? '' : ', and it is drawn with /statusline style cards'
      return { text: `The companion is ${chosen.hasCompanion ? 'on' : 'off'} in every session of this computer${note}` }
    }
    greet($, greeter)
    return { text: 'Hello!' }
  })

  on('prompt.edit', async ($, e, next) => {
    draft = await next(e)
    isRowFree = noteDraft($, draft, size.columns, isRowFree)
    return draft
  })

  on('prompt.change', ($, e, next) => {
    draft = { text: e.text, cursor: e.cursor }
    isRowFree = noteDraft($, draft, size.columns, isRowFree)
    return next(e)
  })

  // In fullscreen the folder is drawn behind the window, in the row over the prompt where Claude Code
  // writes its notices at the right, and a notice that needs the place of the folder covers it
  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const view = await read($, figures)
    const frame = await read($, frameOnScreen)
    const isFree = await read($, hasFolderRow)
    // With the mouse off the terminal paints only the background of what goes behind the interface
    if (!view || !isFree || isMouseOff || size.maxRows === 0) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const rowsBelow = ROWS_OF_PROMPT + (hasGreeting(frame, size.columns, size.maxRows) ? ROWS : figuresIn(view, size).rows.length)
    return (
      <Box flexDirection="column">
        <Box key="over" height={Math.max(0, e.props.rows - rowsBelow - 1)} />
        <Box>{draw(folderStrip(view, size.columns), Text)}</Box>
      </Box>
    )
  })

  // The band over the prompt leaves an empty row over the folder, and draws the folder too when it cannot go behind
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const view = await read($, figures)
    const isBehind = e.viewport?.isFullscreen === true && !isStill && !isMouseOff
    if (!view || size.maxRows === 0 || e.surface !== 'terminal' || e.props.hasSurvey) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    // An empty row sets the folder apart from the conversation, wherever the folder is drawn
    if (isBehind) return <Box><Text> </Text></Box>
    return <Box paddingTop={1}>{draw(folderStrip(view, e.props.bodyColumns), Text)}</Box>
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const { columns, maxRows } = e.props
    const frame = await read($, frameOnScreen)
    const view = await read($, figures)

    const { pose, frame: step } = await read($, companionOnScreen)
    size = { columns, maxRows }
    // Nothing is drawn until the first figures are known
    const shown = view ? figuresIn(view, size) : { rows: [], hasCompanion: false }
    isCompanionDrawn = shown.hasCompanion && !hasGreeting(frame, columns, maxRows)

    let rows: Part[][]
    if (frame !== null && hasGreeting(frame, columns, maxRows)) {
      const margin = plain(' '.repeat(Math.max(0, Math.floor((columns - WIDTH) / 2))))
      rows = Array.from({ length: ROWS }, (_, row) => [
        margin,
        ...figureRow(frame, row),
        dim(hasDivider(frame, row) ? ' │ ' : '   '),
        ...textRow(frame, row, version),
      ])
    } else {
      rows = withCompanion(shown, companion(pose, step))
    }
    return <Box flexDirection="column">{rows.map(row => <Box>{draw(row, Text)}</Box>)}</Box>
  })
}
