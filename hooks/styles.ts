import type { Choices, Place, StyleName } from '../types'

/** Every style with the line that describes it in the list */
export const STYLES: Record<StyleName, string> = {
  original: 'aligned columns with bars that move smoothly',
  cards: 'blocks of color with a small companion',
}

export const DEFAULTS: Choices = { style: 'cards', hasCompanion: true }

/** Every command with the line that describes it in the list */
export const COMMANDS: [string, string][] = [
  ['/blink hello', 'plays the greeting again'],
  ['/blink style cards|original', 'changes the style'],
  ['/blink companion on|off', 'shows or hides Blink in the cards'],
  ['/blink weather here', 'finds your city by your internet connection and shows its time and weather'],
  ['/blink weather <city>|off', 'shows the ones of the city you write, or hides the weather'],
  ['/blink icons nerd|simple', 'draws the clock and the weather with the Nerd Fonts or with plain symbols'],
  ['/blink usage on|off', 'saves the plan limits in files for Claude to read, or stops'],
]

/** What a person asks with /blink */
export type Asked =
  | { kind: 'hello' }
  | { kind: 'style'; style: StyleName }
  | { kind: 'list'; unknown?: string }
  | { kind: 'companion'; isOn?: boolean }
  | { kind: 'weather'; city?: string }
  | { kind: 'icons'; hasFontIcons: boolean }
  | { kind: 'usage'; isOn?: boolean }
  | { kind: 'help' }

/** Tell whether a value is the name of a style */
const isStyle = (value: unknown): value is StyleName => typeof value === 'string' && Object.hasOwn(STYLES, value)

/** Tell whether a value is a city with all it needs */
function isPlace(value: unknown): value is Place {
  const { city, latitude, longitude, timezone } = (value ?? {}) as Partial<Record<keyof Place, unknown>>
  return [city, timezone].every(text => typeof text === 'string') && [latitude, longitude].every(Number.isFinite)
}

/** Read the saved choices, with the default in the place of any that is missing or not valid */
export function choicesFrom(saved: unknown): Choices {
  const { style, hasCompanion, place, hasFontIcons, savesUsage } = (saved ?? {}) as Partial<Record<keyof Choices, unknown>>
  return {
    style: isStyle(style) ? style : DEFAULTS.style,
    hasCompanion: typeof hasCompanion === 'boolean' ? hasCompanion : DEFAULTS.hasCompanion,
    ...(place === 'off' || isPlace(place) ? { place } : {}),
    ...(typeof hasFontIcons === 'boolean' ? { hasFontIcons } : {}),
    ...(typeof savesUsage === 'boolean' ? { savesUsage } : {}),
  }
}

/** Read what follows /blink, where anything that is not known asks for the list of commands */
export function askedOf(args: string): Asked {
  const [word, value, ...rest] = args.trim().split(/\s+/)
  // The name of a city can have several words
  if (word === 'weather') {
    const city = value === undefined ? '' : [value, ...rest].join(' ')
    for (const known of ['off', 'here']) if (city.toLowerCase() === known) return { kind: 'weather', city: known }
    // There is nothing to turn on without a city, so this only tells how to choose one
    return city === '' || city.toLowerCase() === 'on' ? { kind: 'weather' } : { kind: 'weather', city }
  }
  if (rest.length > 0) return { kind: 'help' }
  if (word === 'hello') return { kind: 'hello' }
  if (word === 'companion') {
    if (value === undefined) return { kind: 'companion' }
    return value === 'on' || value === 'off' ? { kind: 'companion', isOn: value === 'on' } : { kind: 'help' }
  }
  if (word === 'usage') {
    if (value === undefined) return { kind: 'usage' }
    return value === 'on' || value === 'off' ? { kind: 'usage', isOn: value === 'on' } : { kind: 'help' }
  }
  if (word === 'icons') return value === 'nerd' || value === 'simple' ? { kind: 'icons', hasFontIcons: value === 'nerd' } : { kind: 'help' }
  if (word !== 'style') return { kind: 'help' }
  if (isStyle(value)) return { kind: 'style', style: value }
  return value === undefined ? { kind: 'list' } : { kind: 'list', unknown: value }
}

/** Write the list of styles with a mark on the one in use */
export function styleList(inUse: StyleName): string {
  const rows = Object.entries(STYLES).map(([name, about]) => `${name === inUse ? '●' : '○'} ${name.padEnd(9)} ${about}`)
  return [...rows, '', 'Change it with /blink style <name>'].join('\n')
}

/** Write the list of commands */
export function commandList(): string {
  const width = Math.max(...COMMANDS.map(([command]) => command.length))
  return COMMANDS.map(([command, about]) => `${command.padEnd(width)}  ${about}`).join('\n')
}
