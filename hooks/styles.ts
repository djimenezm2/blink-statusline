import type { Choices, StyleName } from '../types'

/** Every style with the line that describes it in the list */
export const STYLES: Record<StyleName, string> = {
  original: 'aligned columns with bars that move smoothly',
  cards: 'blocks of color with the pace of the plan limits, charts of the machine and a companion',
}

export const DEFAULTS: Choices = { style: 'original', hasCompanion: true }

/** What a person asks with /statusline */
export type Asked =
  | { kind: 'hello'; creature?: number }
  | { kind: 'style'; style: StyleName }
  | { kind: 'list'; unknown?: string }
  | { kind: 'companion'; isOn?: boolean }

/** Tell whether a value is the name of a style */
const isStyle = (value: unknown): value is StyleName => typeof value === 'string' && Object.hasOwn(STYLES, value)

/** Read the saved choices, with the default in the place of any that is missing or not valid */
export function choicesFrom(saved: unknown): Choices {
  const { style, hasCompanion } = (saved ?? {}) as Partial<Record<keyof Choices, unknown>>
  return {
    style: isStyle(style) ? style : DEFAULTS.style,
    hasCompanion: typeof hasCompanion === 'boolean' ? hasCompanion : DEFAULTS.hasCompanion,
  }
}

/** Read what follows /statusline, or undefined when it is for the command of Claude Code with the same name */
export function askedOf(args: string): Asked | undefined {
  const [word, value, ...rest] = args.trim().split(/\s+/)
  if (rest.length > 0) return undefined
  if (word === 'hello') return /^[1-9]$/.test(value ?? '') ? { kind: 'hello', creature: Number(value) - 1 } : { kind: 'hello' }
  if (word === 'companion') {
    if (value === undefined) return { kind: 'companion' }
    return value === 'on' || value === 'off' ? { kind: 'companion', isOn: value === 'on' } : undefined
  }
  if (word !== 'style') return undefined
  if (isStyle(value)) return { kind: 'style', style: value }
  return value === undefined ? { kind: 'list' } : { kind: 'list', unknown: value }
}

/** Write the list of styles with a mark on the one in use */
export function styleList(inUse: StyleName): string {
  const rows = Object.entries(STYLES).map(([name, about]) => `${name === inUse ? '●' : '○'} ${name.padEnd(9)} ${about}`)
  return [...rows, '', 'Change it with /statusline style <name>'].join('\n')
}
