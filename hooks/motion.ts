import { FRAMES, FRAME_MS } from './greeting'
import type { Frame, Percents, View } from '../types'

/** Call a function again and again after the given milliseconds */
export type Every = (ms: number, tick: () => void) => { cancel: () => void }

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
        if (!target || isHidden()) return
        percents = slide(percents, target.percents)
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
