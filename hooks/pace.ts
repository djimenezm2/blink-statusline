/** How the use of a plan limit goes against its time */
export type Pace = {
  /** The percentage that would be in use now if it were spent evenly until the limit starts over */
  expected: number
  /** The seconds until nothing is left, present only when that comes before the limit starts over */
  runsOutIn?: number
}

/** The share of the time of a limit that has to pass before its pace means something */
const SETTLED_SHARE = 0.1

/** Compare the percentage in use with the seconds left and the whole seconds of a plan limit */
export function paceOf(percent: number, left: number, whole: number): Pace {
  const passed = Math.min(whole, Math.max(0, whole - left))
  const expected = Math.round((passed / whole) * 100)
  if (passed < whole * SETTLED_SHARE || percent <= 0) return { expected }
  const runsOutIn = Math.floor(((100 - percent) * passed) / percent)
  return runsOutIn < left ? { expected, runsOutIn } : { expected }
}
