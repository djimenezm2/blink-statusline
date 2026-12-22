/** The frame of the greeting on screen, or null when it is not playing */
export type Frame = number | null

/** The Git branch with how many files are staged, modified and untracked */
export type Branch = { name: string; staged: number; modified: number; untracked: number }

/** Everything the status line shows as a percentage, absent where there is no figure yet */
export type Percents = Partial<Record<'context' | 'fiveHour' | 'sevenDay' | 'ram' | 'swap' | 'cpu' | 'disk', number>>

/** Everything the status line shows */
export type View = {
  model: string
  effort?: string
  isFast: boolean
  folder: string
  branch?: Branch
  /** How long the session has been open */
  seconds: number
  cost: number
  percents: Percents
  /** The seconds left until each plan limit starts over */
  resets: { fiveHour?: number; sevenDay?: number }
}

declare module 'claude-code' {
  interface PluginState {
    statusline: { frame: Frame; figures: View | null }
  }
}
