import type { Choices, Place, StyleName } from '../types'

/** Every style with the line that describes it in the list */
export const STYLES: Record<StyleName, string> = {
  original: 'aligned columns with bars that move smoothly',
  cards: 'blocks of color with a small companion',
}

export const DEFAULTS: Choices = { style: 'cards', hasCompanion: true }

/** What a person asks with /statusline */
export type Asked =
  | { kind: 'hello' }
  | { kind: 'style'; style: StyleName }
  | { kind: 'list'; unknown?: string }
  | { kind: 'companion'; isOn?: boolean }
  | { kind: 'weather'; city?: string }
  | { kind: 'icons'; hasFontIcons: boolean }

/** Tell whether a value is the name of a style */
const isStyle = (value: unknown): value is StyleName => typeof value === 'string' && Object.hasOwn(STYLES, value)

/** Tell whether a value is a city with all it needs */
function isPlace(value: unknown): value is Place {
  const { city, latitude, longitude, timezone } = (value ?? {}) as Partial<Record<keyof Place, unknown>>
  return [city, timezone].every(text => typeof text === 'string') && [latitude, longitude].every(Number.isFinite)
}

/** Read the saved choices, with the default in the place of any that is missing or not valid */
export function choicesFrom(saved: unknown): Choices {
  const { style, hasCompanion, place, hasFontIcons } = (saved ?? {}) as Partial<Record<keyof Choices, unknown>>
  return {
    style: isStyle(style) ? style : DEFAULTS.style,
    hasCompanion: typeof hasCompanion === 'boolean' ? hasCompanion : DEFAULTS.hasCompanion,
    ...(place === 'off' || isPlace(place) ? { place } : {}),
    ...(typeof hasFontIcons === 'boolean' ? { hasFontIcons } : {}),
  }
}

/** Read what follows /statusline, or undefined when it is for the command of Claude Code with the same name */
export function askedOf(args: string): Asked | undefined {
  const [word, value, ...rest] = args.trim().split(/\s+/)
  // The name of a city can have several words
  if (word === 'weather') {
    const city = value === undefined ? '' : [value, ...rest].join(' ')
    if (city.toLowerCase() === 'off') return { kind: 'weather', city: 'off' }
    // There is nothing to turn on without a city, so this only tells how to choose one
    return city === '' || city.toLowerCase() === 'on' ? { kind: 'weather' } : { kind: 'weather', city }
  }
  if (rest.length > 0) return undefined
  if (word === 'hello') return { kind: 'hello' }
  if (word === 'companion') {
    if (value === undefined) return { kind: 'companion' }
    return value === 'on' || value === 'off' ? { kind: 'companion', isOn: value === 'on' } : undefined
  }
  if (word === 'icons') return value === 'nerd' || value === 'simple' ? { kind: 'icons', hasFontIcons: value === 'nerd' } : undefined
  if (word !== 'style') return undefined
  if (isStyle(value)) return { kind: 'style', style: value }
  return value === undefined ? { kind: 'list' } : { kind: 'list', unknown: value }
}

/** Write the list of styles with a mark on the one in use */
export function styleList(inUse: StyleName): string {
  const rows = Object.entries(STYLES).map(([name, about]) => `${name === inUse ? '●' : '○'} ${name.padEnd(9)} ${about}`)
  return [...rows, '', 'Change it with /statusline style <name>'].join('\n')
}
