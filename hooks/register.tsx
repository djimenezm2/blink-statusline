import { atom, read, update } from 'claude-code'
import type { ElementConstructor, EngineInterface, Register, TextProps } from 'claude-code'

import { fitCards, withCompanion } from './cards'
import { companion } from './companion'
import type { Pose } from './companion'
import { folderRow, folderStrip } from './folder'
import { figureRow, hasDivider, ROWS, textRow, WIDTH } from './greeting'
import { layout } from './layout'
import { createCompanion, createFollower, createGreeter } from './motion'
import { dim, joined, plain } from './parts'
import type { Part } from './parts'
import { createReader, readChoices } from './sources'
import { isRemote } from './remote'
import { askedOf, commandList, DEFAULTS, styleList } from './styles'
import { usageFolder } from './usage'
import { cityHere, CREDIT, findCity, wholeName } from './weather'
import type { Choices, Frame, Place, View } from '../types'

const frameOnScreen = atom({ plugin: 'blink-statusline', key: 'frame' } as const, null)
const figures = atom({ plugin: 'blink-statusline', key: 'figures' } as const, null)
const companionOnScreen = atom({ plugin: 'blink-statusline', key: 'companion' } as const, { pose: 'rests', frame: 0 })

/** Columns of space on each side, as Claude Code leaves around the rest of the footer */
const MARGIN = 2

/** How long the companion calls after a turn ends */
const CALL_MS = 5000
/** How long it stays up after it calls or after the last letter is written, before it goes to sleep */
const UP_MS = 60_000

/** Play the greeting from its first frame */
function greet($: EngineInterface, greeter: ReturnType<typeof createGreeter>) {
  greeter.play((ms, tick) => $.clock.every(ms, tick), frame => void update($, frameOnScreen, () => frame))
}

/** What the companion does and what decides it */
type Life = {
  pose: Pose
  /** What the session does, where waiting is an answer that Claude needs in the middle of a turn */
  status: 'busy' | 'waiting' | 'idle'
  /** Whether it is on screen */
  isDrawn: boolean
  /** Whether the person asked for less motion */
  isStill: boolean
  /** What waits to end its call or to send it to sleep */
  timer?: { cancel: () => void }
}

/** Move the companion to its pose, without a timer when the person asked for less motion, or stop it while it is not drawn */
function move($: EngineInterface, mover: ReturnType<typeof createCompanion>, life: Life) {
  if (!life.isDrawn) return mover.stop()
  const every = (ms: number, tick: () => void) => $.clock.every(ms, tick)
  mover.take(life.pose, life.isStill ? undefined : every, next => void update($, companionOnScreen, () => next))
}

/** Send the companion to sleep in a minute, counted again from now */
function sleepLater($: EngineInterface, mover: ReturnType<typeof createCompanion>, life: Life) {
  life.timer?.cancel()
  life.timer = $.clock.after(UP_MS, () => {
    life.pose = 'rests'
    move($, mover, life)
  })
}

/** Leave the companion quiet once it called for a few seconds, and then send it to sleep */
function settleLater($: EngineInterface, mover: ReturnType<typeof createCompanion>, life: Life) {
  life.timer?.cancel()
  life.timer = $.clock.after(CALL_MS, () => {
    life.pose = 'awake'
    move($, mover, life)
    sleepLater($, mover, life)
  })
}

/** Keep the companion up while the person writes, unless Claude works or waits for an answer or the companion still calls */
function wake($: EngineInterface, mover: ReturnType<typeof createCompanion>, life: Life) {
  if (life.status !== 'idle' || life.pose === 'needsYou') return
  life.pose = 'awake'
  move($, mover, life)
  sleepLater($, mover, life)
}

/** Tell whether the greeting is on screen, which needs more room than the figures */
const hasGreeting = (frame: Frame, columns: number, maxRows: number) => frame !== null && maxRows >= ROWS && columns >= WIDTH

/** What is on screen, where the folder is a row below the cards or absent when it goes over the prompt */
type Shown = { rows: Part[][]; hasCompanion: boolean; folder?: Part[] }

/** Place the figures in the style of the person, or in the original one where the cards do not fit, with the folder below the cards where there is a row for it */
function figuresIn(view: View, columns: number, maxRows: number): Shown {
  const cards = view.style === 'cards' ? fitCards(view, columns, maxRows) : undefined
  if (!cards) return { rows: layout(view, columns - 2 * MARGIN, maxRows), hasCompanion: false }
  return maxRows > cards.rows.length ? { ...cards, folder: folderRow(view, columns) } : cards
}

/** Draw the parts of a row */
const draw = (row: Part[], Text: ElementConstructor<TextProps>) =>
  joined(row).map(part => (
    <Text color={part.color} backgroundColor={part.backgroundColor} bold={part.isBold} dimColor={part.isDim}>
      {part.text}
    </Text>
  ))

export const register: Register = on => {
  const greeter = createGreeter(() => follower.refill())
  const follower = createFollower(greeter.isPlaying)
  const mover = createCompanion()
  const life: Life = { pose: 'rests', status: 'idle', isDrawn: false, isStill: false }
  let version = ''
  /** Whether the figures are on screen without the folder, which then goes over the prompt */
  let isFolderOver = false
  let reader: Awaited<ReturnType<typeof createReader>> | undefined

  on('session.start', async ($, e, next) => {
    if (!e.isInteractive) return next(e)

    // The greeting starts first, before anything else is read
    const { prefersReducedMotion } = await $.settings.read()
    life.isStill = prefersReducedMotion === true
    if (life.isStill) await update($, frameOnScreen, () => null)
    else greet($, greeter)
    // Another command can already have the name, and the status line is drawn without it too
    const command = { name: 'blink', description: 'Set up the status line, or list everything it can do', argumentHint: '[hello | style | companion | weather | icons | usage]' }
    await $.command.register(command).catch(() => {})
    version = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)).version
    const { read: readFigures } = (reader ??= await createReader($, life.isStill))
    follower.start((ms, tick) => $.clock.every(ms, tick), readFigures, view => {
      void update($, figures, () => view)
      // The choices and the settings may have changed since the last figures
      life.isStill = view.isStill
      move($, mover, life)
    })
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // The answers of the subagents bring plan limits too
    const endStep = reader?.startStep()
    let isAnswered = false
    try {
      // The companion follows only the steps of the session itself, not the ones of its subagents
      const isMain = e.agentId === undefined
      if (isMain) reader?.noteEffort(e.effort === undefined ? undefined : String(e.effort))
      if (isMain && life.status === 'busy') {
        life.pose = 'thinks'
        move($, mover, life)
      }
      const result = yield* next(e)
      isAnswered = result.usage !== null
      // After an answer the tools it asked for run, until the next step or the end of the turn
      if (isMain && life.status === 'busy') {
        life.pose = 'works'
        move($, mover, life)
      }
      return result
    } finally {
      void endStep?.(isAnswered).catch(() => {})
    }
  })

  on('session.state', async ($, e, next) => {
    life.timer?.cancel()
    life.status = e.status
    life.pose = e.status === 'busy' ? 'thinks' : 'needsYou'
    move($, mover, life)
    if (e.status === 'idle') settleLater($, mover, life)
    return next(e)
  })

  on('prompt.edit', ($, e, next) => {
    wake($, mover, life)
    return next(e)
  })

  // Dictation and a message brought back from the history also count as writing, and an empty box does not
  on('prompt.change', ($, e, next) => {
    if (e.text !== '') wake($, mover, life)
    return next(e)
  })

  on('command.run', { command: 'blink' }, async ($, e) => {
    const asked = askedOf(e.args ?? '')
    if (asked.kind === 'help') return { text: commandList() }
    if (asked.kind === 'usage' && asked.isOn !== false) {
      const folder = await usageFolder($).catch(() => undefined)
      if (!folder) return { text: 'The plan limits cannot be saved, because the data folder of the plugin could not be made' }
      if (asked.isOn === undefined) {
        const { savesUsage } = await readChoices($).catch(() => DEFAULTS)
        return { text: savesUsage === false ? 'The plan limits are not saved. Turn it on with /blink usage on' : `The plan limits are saved in ${folder.path}, one file for each session. Turn it off with /blink usage off` }
      }
    }
    if (asked.kind === 'list') {
      const saved = await readChoices($).catch(() => DEFAULTS)
      const list = styleList(saved.style)
      return { text: asked.unknown === undefined ? list : `There is no style called ${asked.unknown}\n\n${list}` }
    }
    if (asked.kind === 'weather' && asked.city === undefined) {
      const { place } = await readChoices($).catch(() => DEFAULTS)
      const now = place === 'off' ? 'The weather is off' : place ? `Weather for ${wholeName(place)}` : 'No city is chosen yet'
      return { text: `${now}\n\nChange it with /blink weather here or /blink weather <city>, or turn it off with /blink weather off\n${CREDIT}` }
    }
    let place: Place | 'off' | undefined
    if (asked.kind === 'weather') {
      try {
        if (asked.city === 'here' && (await isRemote($))) return { text: 'Over SSH your connection cannot be seen from this computer, so write your city, as in /blink weather Bogota' }
        const found = asked.city === 'off' ? undefined : asked.city === 'here' ? { place: await cityHere($) } : await findCity($, asked.city!)
        if (asked.city === 'here' && !found?.place) return { text: 'Your city was not found, so write it, as in /blink weather Bogota' }
        if (found && !found.place) return { text: `No city is called ${asked.city}${'similar' in found && found.similar ? `. Did you mean ${wholeName(found.similar)}?` : ', so nothing changed'}` }
        place = found?.place ?? 'off'
      } catch {
        return { text: 'The weather service did not answer, so nothing changed' }
      }
    }
    if (asked.kind !== 'hello') {
      let chosen: Choices
      try {
        chosen = await readChoices($)
        if (asked.kind === 'style') chosen = { ...chosen, style: asked.style }
        else if (asked.kind === 'weather') chosen = { ...chosen, place }
        else if (asked.kind === 'icons') chosen = { ...chosen, hasFontIcons: asked.hasFontIcons }
        else if (asked.kind === 'usage') chosen = { ...chosen, savesUsage: asked.isOn }
        else chosen = { ...chosen, hasCompanion: asked.isOn ?? !chosen.hasCompanion }
        await $.store.set('choices', chosen)
      } catch {
        return { text: 'The choice could not be saved, so nothing changed' }
      }
      reader?.noteChoices(chosen)
      if (asked.kind === 'style') return { text: `The status line now has the style ${asked.style} in every session of this computer` }
      if (asked.kind === 'usage') return { text: asked.isOn ? 'The plan limits are saved in files in every session of this computer, from the next message of each account' : 'The plan limits are no longer saved in any session of this computer' }
      const note = chosen.style === 'cards' ? '' : ', and it is drawn with /blink style cards'
      if (asked.kind === 'weather') return { text: place && place !== 'off' ? `Weather for ${wholeName(place)} in every session of this computer${note}\n\n${CREDIT}` : 'The weather is off in every session of this computer' }
      if (asked.kind === 'icons') return { text: chosen.hasFontIcons ? 'The icons now come from the Nerd Fonts. If they look like empty boxes, go back with /blink icons simple' : 'The icons are now simple symbols' }
      return { text: `The companion is ${chosen.hasCompanion ? 'on' : 'off'} in every session of this computer${note}` }
    }
    greet($, greeter)
    return { text: 'Hello!' }
  })

  // The folder that is not below the cards goes at the right of the band over the prompt, which Claude Code moves together with the prompt
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const view = await read($, figures)
    if (!view || !isFolderOver || e.surface !== 'terminal' || e.props.hasSurvey) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const { bodyColumns } = e.props
    return <Box key="folder" width={bodyColumns} justifyContent="flex-end">{draw(folderStrip(view, bodyColumns), Text)}</Box>
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const { columns, maxRows } = e.props
    const frame = await read($, frameOnScreen)
    const view = await read($, figures)

    const { pose, frame: step, move: way, text: said, act } = await read($, companionOnScreen)
    // Nothing is drawn until the first figures are known
    const shown: Shown = view ? figuresIn(view, columns, maxRows) : { rows: [], hasCompanion: false }
    isFolderOver = view !== null && !shown.folder
    life.isDrawn = shown.hasCompanion && !hasGreeting(frame, columns, maxRows)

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
      rows = [...withCompanion(shown, companion(pose, step, way, said, act)), ...(shown.folder ? [shown.folder] : [])]
    }
    return <Box flexDirection="column">{rows.map(row => <Box>{draw(row, Text)}</Box>)}</Box>
  })
}
