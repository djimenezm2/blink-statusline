/** The frame of the greeting on screen, or null when it is not playing */
export type Frame = number | null

/** The Git branch with how many files are staged, modified and untracked */
export type Branch = { name: string; staged: number; modified: number; untracked: number }

/** The name of a way to draw the status line */
export type StyleName = 'original' | 'cards'

/** What the person chose for every session of the computer */
export type Choices = { style: StyleName; hasCompanion: boolean }

/** What the companion does and the frame of it on screen */
export type Companion = { pose: 'works' | 'thinks' | 'needsYou' | 'rests'; frame: number }

/** What is written in the prompt box and the place of the cursor in it */
export type Draft = { text: string; cursor: number }

/** Everything the status line shows as a percentage, absent where there is no figure yet */
export type Percents = Partial<Record<'context' | 'fiveHour' | 'sevenDay' | 'ram' | 'swap' | 'cpu' | 'disk', number>>

/** Everything the status line shows */
export type View = Choices & {
  model: string
  effort?: string
  isFast: boolean
  folder: string
  /** The whole folder, which starts with ~ inside the home of the person */
  path: string
  /** The branch, null outside a repository and absent until it is read */
  branch?: Branch | null
  /** How long the session has been open */
  seconds: number
  cost: number
  percents: Percents
  /** The seconds left until each plan limit starts over */
  resets: { fiveHour?: number; sevenDay?: number }
  /** The last readings of the figures that change the most, the newest at the end */
  history?: { cpu: number[]; ram: number[] }
}

declare module 'claude-code' {
  interface PluginState {
    statusline: { frame: Frame; figures: View | null; companion: Companion; draft: Draft }
  }
}
