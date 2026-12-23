/** The frame of the greeting on screen, or null when it is not playing */
export type Frame = number | null

/** The Git branch with how many files are staged, modified and untracked */
export type Branch = { name: string; staged: number; modified: number; untracked: number }

/** The name of a way to draw the status line */
export type StyleName = 'original' | 'cards'

/** A city whose time and weather are shown */
export type Place = { city: string; region?: string; country?: string; latitude: number; longitude: number; timezone: string }

/** What the sky looks like */
export type Sky = 'sun' | 'moon' | 'sunAndClouds' | 'moonAndClouds' | 'clouds' | 'fog' | 'rain' | 'storm' | 'snow'

/** What the person chose for every session of the computer */
export type Choices = {
  style: StyleName
  hasCompanion: boolean
  /** The city of the person, off when they want none, and absent until they choose */
  place?: Place | 'off'
  /** Whether the icons come from the Nerd Fonts, absent until they choose, when it depends on the fonts of the computer */
  hasFontIcons?: boolean
  /** Whether the plan limits are saved in files, which they are until the person turns it off */
  savesUsage?: boolean
}

/** What the companion does and the frame of it on screen, which is a step of its way in or out while it changes */
export type Companion = {
  pose: 'works' | 'thinks' | 'needsYou' | 'awake' | 'rests'
  frame: number
  move?: 'arrives' | 'leaves'
  /** What it does on its own while it is awake, whose frame is then the one on screen */
  act?: 'looks' | 'walks' | 'plays' | 'follows' | 'hums' | 'drinks'
  /** What it says in its bubble */
  text?: string
}

/** Everything the status line shows as a percentage, absent where there is no figure yet */
export type Percents = Partial<Record<'context' | 'fiveHour' | 'sevenDay' | 'ram' | 'swap' | 'cpu' | 'disk', number>>

/** Everything the status line shows */
export type View = Choices & {
  model: string
  /** The name of the session, absent when it has none */
  session?: string
  /** The name of the computer, absent until it is read */
  computer?: string
  /** Whether the person is in another computer, connected over SSH */
  isRemote?: boolean
  /** The hour and the minutes in the city of the person, or in the time zone of the computer without one */
  time?: string
  /** The weather of the city, absent until it is read */
  weather?: { sky: Sky; degrees: number }
  effort?: string
  isFast: boolean
  /** Whether the person asked for less motion */
  isStill: boolean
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
    'blink-statusline': { frame: Frame; figures: View | null; companion: Companion }
  }
}
