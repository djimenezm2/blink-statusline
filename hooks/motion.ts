import { ACT_MS, ACTS, nextAct, wayHome } from './acts'
import type { Act } from './acts'
import { ARRIVALS, DEPARTURES, POSES, STEP_MS, TEXTS } from './companion'
import type { Pose } from './companion'
import { FRAMES, FRAME_MS } from './greeting'
import type { Companion, Frame, Percents, View } from '../types'

/** Call a function again and again after the given milliseconds */
export type Every = (ms: number, tick: () => void) => { cancel: () => void }

/** How long the companion stays still between the things it does on its own */
export const PAUSE_MS = 2500

const READ_MS = 1000
const SLIDE_MS = 100
/** The share of the way to its new value a percentage moves in each step */
const SLIDE_SHARE = 0.4

/** Move every percentage part of the way to its new value, or all of it when a point or less is missing */
export function slide(shown: Percents, target: Percents): Percents {
  const moved = Object.entries(target).map(([key, to]) => {
    const from = shown[key as keyof Percents] ?? 0
    return [key, Math.abs(to - from) <= 1 ? to : from + (to - from) * SLIDE_SHARE]
  })
  return Object.fromEntries(moved)
}

/** Give the same percentages at zero */
const emptied = (percents: Percents): Percents => Object.fromEntries(Object.keys(percents).map(key => [key, 0]))

/** Keep only the percentages with the given names */
const only = (keys: (keyof Percents)[], percents: Percents): Percents =>
  Object.fromEntries(Object.entries(percents).filter(([key]) => keys.includes(key as keyof Percents)))

/** Make the player of the greeting, which shows every frame in order and then calls the given function */
export function createGreeter(whenOver: () => void) {
  let timer: { cancel: () => void } | undefined
  return {
    isPlaying: () => timer !== undefined,
    play(every: Every, show: (frame: Frame) => void) {
      timer?.cancel()
      let frame = 0
      show(frame)
      timer = every(FRAME_MS, () => {
        frame += 1
        if (frame < FRAMES) return show(frame)
        timer?.cancel()
        timer = undefined
        whenOver()
        show(null)
      })
    },
  }
}

/**
 * Give the steps from what the companion shows to another pose, first the way out of one and then the way in of the other
 *
 * A pose that was still arriving leaves from where it got to, and one that was still leaving comes back from there. The
 * companion comes back to its place when it was walking, and it greets only when it wakes up
 */
function wayTo(pose: Pose, { pose: shown, frame, move, act }: Companion): Companion[] {
  const steps = (move: 'arrives' | 'leaves', of: Pose, from: number): Companion[] => {
    const count = (move === 'arrives' ? ARRIVALS : DEPARTURES)[of]
    return Array.from({ length: count }, (_, step) => ({ pose: of, frame: step, move })).slice(from)
  }
  if (move === 'leaves') {
    if (pose === shown) return steps('arrives', pose, Math.round((1 - (frame + 1) / DEPARTURES[shown]) * ARRIVALS[pose]))
    return [...steps('leaves', shown, frame + 1), ...(pose === 'awake' && shown !== 'rests' ? [] : steps('arrives', pose, 0))]
  }
  const gone = move === 'arrives' ? Math.round((1 - (frame + 1) / ARRIVALS[shown]) * DEPARTURES[shown]) : 0
  const home = act ? wayHome(act, frame).map((step): Companion => ({ pose: shown, frame: step, act })) : []
  return [...home, ...steps('leaves', shown, gone), ...(pose === 'awake' && shown !== 'rests' ? [] : steps('arrives', pose, 0))]
}

/**
 * Make the mover of the companion, which runs a timer only while it can move and has something to move
 *
 * The given function returns a number from 0 to less than 1 to choose what the companion says
 */
export function createCompanion(random: () => number = Math.random) {
  let timer: { cancel: () => void } | undefined
  let current: Pose | undefined
  let shown: Companion | undefined
  let couldMove = false
  let said: string | undefined
  const lastSaid = new Map<Pose, string | undefined>()
  const lastDone: { act?: Act; surprise?: Act } = {}
  /** Choose a text of a pose, never the one it said the last time */
  const choose = (pose: Pose) => {
    const others = TEXTS[pose].filter(one => one !== lastSaid.get(pose))
    said = others[Math.floor(random() * others.length)]
    lastSaid.set(pose, said)
  }
  return {
    /** Go to a pose step by step with the given clock, or draw its first frame at once without one */
    take(pose: Pose, every: Every | undefined, show: (companion: Companion) => void) {
      const canMove = every !== undefined
      if (pose === current && canMove === couldMove) return
      const way = every && shown && pose !== current ? wayTo(pose, shown) : []
      current = pose
      couldMove = canMove
      choose(pose)
      const draw = (next: Companion) => show((shown = { ...next, text: said }))
      /** Stay still for a moment, do something and start again */
      const liveQuietly = (every: Every) => {
        timer?.cancel()
        draw({ pose, frame: 0 })
        timer = every(PAUSE_MS, () => {
          timer?.cancel()
          const act = nextAct(lastDone, random)
          lastDone.act = act
          if (act !== 'looks') lastDone.surprise = act
          let frame = 0
          draw({ pose, frame, act })
          timer = every(ACT_MS, () => {
            frame += 1
            if (frame < ACTS[act].length) draw({ pose, frame, act })
            else liveQuietly(every)
          })
        })
      }
      const repeat = () => {
        timer?.cancel()
        timer = undefined
        if (every && pose === 'awake') return liveQuietly(every)
        const { frames, ms, still } = POSES[pose]
        let frame = every ? 0 : still
        draw({ pose, frame })
        if (every && frames > 1) {
          timer = every(ms, () => {
            frame = (frame + 1) % frames
            // What it types or thinks changes each time, and what it calls with stays
            if (frame === 0 && (pose === 'works' || pose === 'thinks')) choose(pose)
            draw({ pose, frame })
          })
        }
      }
      const [first, ...rest] = way
      if (!every || !first) return repeat()
      timer?.cancel()
      draw(first)
      timer = every(STEP_MS, () => {
        const next = rest.shift()
        if (next) draw(next)
        else repeat()
      })
    },
    /** Stop the timer, so the next pose starts again without a way to it */
    stop() {
      timer?.cancel()
      timer = current = shown = undefined
    },
  }
}

/** Make the follower of the figures, which reads them every second and slides the bars on screen to their new length */
export function createFollower(isHidden: () => boolean) {
  let percents: Percents = {}
  let timers: { cancel: () => void }[] = []
  return {
    /** Empty the bars so they fill up again */
    refill: () => (percents = {}),
    start(every: Every, read: () => Promise<View>, show: (view: View) => void) {
      timers.forEach(timer => timer.cancel())
      let target: View | undefined
      let isReading = false
      let drawn = ''

      const refresh = async () => {
        if (isReading) return
        isReading = true
        target = await read().catch(() => target)
        isReading = false
      }
      const draw = () => {
        if (!target) return
        // The bars wait where they are while they are hidden, or empty when they were not drawn yet
        percents = isHidden() ? { ...emptied(target.percents), ...percents } : slide(percents, target.percents)
        // In the cards the processor and the memory go with their charts, which change once in each reading
        if (target.style === 'cards' && !isHidden()) percents = { ...percents, ...only(['cpu', 'ram'], target.percents) }
        const view = { ...target, percents }
        const text = JSON.stringify(view)
        if (text !== drawn) show(view)
        drawn = text
      }
      void refresh()
      timers = [every(READ_MS, () => void refresh()), every(SLIDE_MS, draw)]
    },
  }
}
