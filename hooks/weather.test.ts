import type { EngineInterface } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { fitCards } from './cards'
import { COMPANION_WIDTH } from './companion'
import { widthOf } from './parts'
import type { Part } from './parts'
import { createReader } from './sources'
import { askedOf, choicesFrom } from './styles'
import { hasIconFont } from './fonts'
import { isRemote } from './remote'
import { cityHere, findCity, readWeather, skyOf, timeIn, wholeName } from './weather'
import type { Place, Sky, View } from '../types'

const LIMA: Place = { city: 'Lima', region: 'Lima Province', country: 'Peru', latitude: -12.04, longitude: -77.03, timezone: 'America/Lima' }
const VIEW: View = {
  style: 'cards', hasCompanion: true, model: 'Opus 5.6', effort: 'high', isFast: false, isStill: false, path: '~/dev/my-app', seconds: 7800, cost: 12.5,
  branch: null, percents: { context: 31, sevenDay: 88, ram: 53, swap: 19, cpu: 41, disk: 49 }, resets: { sevenDay: 388800 },
  history: { cpu: [22, 52, 92, 41], ram: [40, 47, 58, 53] }, session: 'Payments', computer: 'office-desktop',
  time: '14:32', weather: { sky: 'sun', degrees: 19 }, place: LIMA,
}
const text = (row: Part[]) => row.map(part => part.text).join('')

/** Sessions that share what is saved, with a clock moved by hand and a service that answers what it is told */
function service(answer: (url: string) => unknown) {
  const store = new Map<string, unknown>()
  const versions = new Map<string, number>()
  const asked: string[] = []
  const clock = { now: 1_000_000_000 }
  const engine = {
    clock: { now: async () => clock.now },
    store: {
      get: async (key: string, options?: object) => (options ? { value: store.get(key), version: versions.get(key) ?? 0 } : store.get(key)),
      set: async (key: string, value: unknown, options?: { ifVersion: number }) => {
        const version = versions.get(key) ?? 0
        if (options && options.ifVersion !== version) return { isSet: false, version }
        store.set(key, value)
        versions.set(key, version + 1)
        return { isSet: true, version: version + 1 }
      },
    },
    http: {
      fetch: async (url: string) => {
        asked.push(url)
        const body = answer(url)
        return body === undefined ? { ok: false, status: 503, text: '' } : { ok: true, status: 200, text: JSON.stringify(body) }
      },
    },
  } as unknown as EngineInterface
  return { engine, asked, clock, store }
}
const weatherOf = (degrees: number, code = 0, isDay = 1) => ({ current: { temperature_2m: degrees, weather_code: code, is_day: isDay } })
const MINUTE = 60_000

test('the end of each row at the right has the names, the time with the weather, and the city', async () => {
  const ends = (view: View, width = 170) => {
    const { rows, hasCompanion } = fitCards(view, width, 4)!
    expect(rows.map(row => widthOf(row) + (hasCompanion ? COMPANION_WIDTH + 1 : 0))).toEqual(Array(4).fill(width))
    return rows.slice(0, 3).map(row => text(row).split(/ {2,}/).at(-1))
  }
  expect(ends(VIEW)).toEqual(['Payments │ office-desktop', '◷ 14:32 · ☼ 19°', 'Lima, Peru'])
  expect(ends({ ...VIEW, hasFontIcons: true })[1]).toBe('\u{f0150} 14:32 · \u{f0599} 19°')
  expect(ends({ ...VIEW, weather: undefined })[1]).toBe('◷ 14:32')
  expect(ends({ ...VIEW, weather: undefined, place: undefined })).toEqual(['Payments │ office-desktop', '◷ 14:32', 'Set your city with /blink weather here'])
  expect(ends({ ...VIEW, weather: undefined, place: undefined, isRemote: true })[2]).toBe('Set your city with /blink weather <city>')
  const isOff = ends({ ...VIEW, weather: undefined, place: 'off' })
  expect([isOff[1], isOff[2]!.trim()]).toEqual(['◷ 14:32', ''])
})

test('with less room the country goes first, and nothing goes over the edge', async () => {
  const seen: string[] = []
  for (let width = 170; width >= 88; width -= 1) {
    const fit = fitCards({ ...VIEW, session: undefined, computer: undefined }, width, 4)
    if (!fit) continue
    expect(fit.rows.every(row => widthOf(row) + (fit.hasCompanion ? COMPANION_WIDTH + 1 : 0) <= width)).toBe(true)
    const [clock, city] = [1, 2].map(row => text(fit.rows[row]!))
    const said = [/19°$/.test(clock!) ? 'weather' : /14:32$/.test(clock!) ? 'time' : '', /Peru$/.test(city!) ? 'country' : /Lima$/.test(city!) ? 'city' : ''].join(' ')
    if (!seen.includes(said)) seen.push(said)
  }
  expect(seen).toEqual(['weather country', 'time country', 'time city', ' city', ' '])
})

test('an icon of the Nerd Fonts counts as one column', async () => {
  expect(widthOf([{ text: '\u{f0599} 19°' }])).toBe(5)
  expect(widthOf([{ text: '支付' }])).toBe(4)
})

test('every code of the weather has its sky', async () => {
  const skies: [Sky, number[]][] = [
    ['sun', [0, 1]], ['sunAndClouds', [2]], ['clouds', [3]], ['fog', [45, 48]], ['rain', [51, 57, 61, 67, 80, 82]], ['snow', [71, 77, 85, 86]], ['storm', [95, 96, 97, 99]],
  ]
  for (const [sky, codes] of skies) expect(codes.map(code => skyOf(code, true))).toEqual(codes.map(() => sky))
  expect([0, 2, 3].map(code => skyOf(code, false))).toEqual(['moon', 'moonAndClouds', 'clouds'])
})

test('the time is the one of the city', async () => {
  const noon = Date.UTC(2026, 11, 23, 12, 5)
  expect(timeIn(noon, 'America/Lima')).toBe('07:05')
  expect(timeIn(noon, 'Asia/Tokyo')).toBe('21:05')
  expect(timeIn(noon, 'Nowhere/Known')).toBe(timeIn(noon))
  expect(timeIn(noon)).toMatch(/^\d\d:\d\d$/)
})

test('a city is found by its name, and one that is not brings a similar one', async () => {
  const found = { name: 'Lima', admin1: 'Lima Province', country: 'Peru', latitude: -12.04, longitude: -77.03, timezone: 'America/Lima' }
  const { engine, asked } = service(url => (/name=(Lima|Lima%2C%20Peru)&/.test(url) ? { results: [found] } : { generationtime_ms: 1 }))
  expect(await findCity(engine, 'Lima, Peru')).toEqual({ place: LIMA })
  expect(wholeName(LIMA)).toBe('Lima, Lima Province, Peru')
  expect(await findCity(engine, 'Limaa')).toEqual({ similar: LIMA })
  asked.length = 0
  expect(await findCity(engine, 'Xyzxyzxyz')).toEqual({})
  expect(asked.length).toBe(4)
  await expect(findCity(service(() => undefined).engine, 'Lima')).rejects.toThrow('503')
})

test('one session asks for the weather every half hour and the others use it', async () => {
  let degrees = 18.6
  const { engine, asked, clock } = service(() => weatherOf(degrees))
  expect(await readWeather(engine, LIMA)).toEqual({ sky: 'sun', degrees: 19 })
  expect(asked[0]).toContain('latitude=-12.04&longitude=-77.03&current=temperature_2m%2Cweather_code%2Cis_day')
  degrees = 12
  clock.now += 29 * MINUTE
  for (let session = 0; session < 5; session += 1) expect((await readWeather(engine, LIMA))?.degrees).toBe(19)
  expect(asked.length).toBe(1)
  clock.now += MINUTE
  expect((await readWeather(engine, LIMA))?.degrees).toBe(12)
  // Several sessions that find it old at the same time ask once
  clock.now += 31 * MINUTE
  await Promise.all(Array.from({ length: 5 }, () => readWeather(engine, LIMA)))
  expect(asked.length).toBe(3)
  // Another city is asked for at once
  expect((await readWeather(engine, { ...LIMA, latitude: 1 }))?.degrees).toBe(12)
  expect(asked.length).toBe(4)
})

test('without an answer the last weather stays for two hours, and the service is asked again every five minutes', async () => {
  let isUp = true
  const { engine, asked, clock } = service(() => (isUp ? weatherOf(20) : undefined))
  await readWeather(engine, LIMA)
  isUp = false
  for (let minute = 0; minute < 119; minute += 1) {
    clock.now += MINUTE
    expect((await readWeather(engine, LIMA))?.degrees).toBe(20)
  }
  expect(asked.length).toBe(1 + Math.floor((119 - 30) / 5) + 1)
  clock.now += MINUTE
  expect(await readWeather(engine, LIMA)).toBe(undefined)
  isUp = true
  clock.now += 5 * MINUTE
  expect((await readWeather(engine, LIMA))?.degrees).toBe(20)
  // An answer without the weather counts as none
  const odd = service(() => ({ current: {} }))
  expect(await readWeather(odd.engine, LIMA)).toBe(undefined)
})

test('the command takes a city of several words, and a saved city that is not whole does not count', async () => {
  expect(askedOf('weather')).toEqual({ kind: 'weather' })
  for (const off of ['off', 'OFF']) expect(askedOf(`weather ${off}`)).toEqual({ kind: 'weather', city: 'off' })
  expect(askedOf('weather Here')).toEqual({ kind: 'weather', city: 'here' })
  expect(askedOf('weather on')).toEqual({ kind: 'weather' })
  expect(askedOf('weather  New   York, United States ')).toEqual({ kind: 'weather', city: 'New York, United States' })
  expect(askedOf('icons nerd')).toEqual({ kind: 'icons', hasFontIcons: true })
  expect(askedOf('icons simple')).toEqual({ kind: 'icons', hasFontIcons: false })
  expect(askedOf('icons other')).toEqual({ kind: 'help' })
  expect(choicesFrom({ place: LIMA, hasFontIcons: true })).toEqual({ style: 'cards', hasCompanion: true, place: LIMA, hasFontIcons: true })
  expect(choicesFrom({ hasFontIcons: false }).hasFontIcons).toBe(false)
  expect(choicesFrom({ hasFontIcons: 'yes' }).hasFontIcons).toBe(undefined)
  expect(choicesFrom({ place: 'off' }).place).toBe('off')
  expect(choicesFrom({ place: { city: 'Lima' } }).place).toBe(undefined)
})

test('no service is asked without a city, and the weather of another city leaves at once', async () => {
  const { engine, asked, store } = service(() => weatherOf(20))
  Object.assign(engine, {
    session: { info: async () => ({ platform: 'linux' }), id: async () => 'one', model: async () => 'claude-opus-5-6', cwd: async () => '/a', usage: async () => ({ rateLimits: [], startedAt: 0, context: {} }) },
    env: { get: async () => undefined }, settings: { read: async () => ({}) }, process: { run: async () => ({ stdout: '' }) },
    fs: { list: async () => [], stat: async () => ({ mtimeMs: 1 }), read: async () => '' },
  })
  const reader = await createReader(engine)
  const readTimes = async (times: number) => {
    let view = await reader.read()
    for (let i = 1; i < times; i += 1) {
      for (let j = 0; j < 30; j += 1) await Promise.resolve()
      view = await reader.read()
    }
    return view
  }
  const before = await readTimes(12)
  expect([before.weather, before.place, asked.length]).toEqual([undefined, undefined, 0])
  store.set('choices', { style: 'cards', hasCompanion: true, place: LIMA })
  const after = await readTimes(12)
  expect([after.weather?.degrees, after.place, asked.length]).toEqual([20, LIMA, 1])
  expect(after.time).toBe(timeIn(1_000_000_000, 'America/Lima'))
  const chosen = { style: 'cards', hasCompanion: true, place: { ...LIMA, latitude: 5, timezone: 'Asia/Tokyo' } } as const
  store.set('choices', chosen)
  reader.noteChoices(chosen)
  const other = await reader.read()
  expect(other.time).toBe(timeIn(1_000_000_000, 'Asia/Tokyo'))
})

test('the icons of the Nerd Fonts are used where the computer has a font with them', async () => {
  const computer = (folders: Record<string, string[]>, env: Record<string, string> = {}, fonts?: string) => ({
    env: { get: async (name: string) => env[name] },
    fs: { list: async (folder: string) => {
      if (!folders[folder]) throw new Error('no such folder')
      return folders[folder].map(name => ({ name, kind: 'file' }))
    } },
    process: { run: async () => {
      if (fonts === undefined) throw new Error('no such command')
      return { stdout: fonts }
    } },
  }) as unknown as EngineInterface
  const mac = '/Users/me/Library/Fonts'
  expect(await hasIconFont(computer({ [mac]: ['HackNerdFont-Regular.ttf'] }), 'macos', '/Users/me')).toBe(true)
  expect(await hasIconFont(computer({ '/Library/Fonts': ['CascadiaMonoNF.ttf'] }), 'macos', '/Users/me')).toBe(true)
  // A font of version 2, or with another name that ends in NF, does not count
  expect(await hasIconFont(computer({ [mac]: ['Hack Regular Nerd Font Complete.ttf', 'MesloLGS NF Regular.ttf', 'CascadiaMono.ttf'] }), 'macos', '/Users/me')).toBe(false)
  expect(await hasIconFont(computer({ 'C:/Users/me/AppData/Local/Microsoft/Windows/Fonts': ['CascadiaCodeNF.ttf'] }), 'windows', 'C:/Users/me')).toBe(true)
  expect(await hasIconFont(computer({ 'D:/Win/Fonts': ['FiraCodeNerdFontMono-Regular.ttf'] }, { SystemRoot: 'D:/Win' }), 'windows', 'C:/Users/me')).toBe(true)
  expect(await hasIconFont(computer({}), 'windows', 'C:/Users/me')).toBe(false)
  expect(await hasIconFont(computer({}, {}, 'Hack Nerd Font\n'), 'linux', '/home/me')).toBe(true)
  expect(await hasIconFont(computer({}, {}, ''), 'linux', '/home/me')).toBe(false)
  expect(await hasIconFont(computer({}), 'linux', '/home/me')).toBe(false)
})

test('the fonts are looked at once, and what the person chose counts more', async () => {
  let looks = 0
  const { engine, store } = service(() => undefined)
  Object.assign(engine, {
    session: { info: async () => ({ platform: 'linux' }), id: async () => 'one', model: async () => 'claude-opus-5-6', cwd: async () => '/a', usage: async () => ({ rateLimits: [], startedAt: 0, context: {} }) },
    env: { get: async () => undefined }, settings: { read: async () => ({}) },
    process: { run: async ([command]: string[]) => (command === 'fc-list' ? { stdout: `Hack Nerd Font ${(looks += 1)}` } : { stdout: '' }) },
    fs: { list: async () => [], stat: async () => ({ mtimeMs: 1 }), read: async () => '' },
  })
  const reader = await createReader(engine)
  const icons = async () => {
    let view = await reader.read()
    for (let i = 0; i < 12; i += 1) {
      for (let j = 0; j < 30; j += 1) await Promise.resolve()
      view = await reader.read()
    }
    return view.hasFontIcons
  }
  expect(await icons()).toBe(true)
  expect(looks).toBe(1)
  store.set('choices', { style: 'cards', hasCompanion: true, hasFontIcons: false })
  expect(await icons()).toBe(false)
  expect(looks).toBe(1)
  // Over SSH the fonts of this computer are not looked at
  store.set('choices', { style: 'cards', hasCompanion: true })
  Object.assign(engine, { env: { get: async (name: string) => (name === 'SSH_CONNECTION' ? '10.0.0.1' : undefined) } })
  const away = await createReader(engine)
  await away.read()
  for (let j = 0; j < 60; j += 1) await Promise.resolve()
  const { hasFontIcons, isRemote: isAway } = await away.read()
  expect([hasFontIcons, isAway, looks]).toEqual([false, true, 1])
})

test('a person over SSH is known by the variable, or by tmux when the session is older than the connection', async () => {
  const computer = (env: Record<string, string>, tmux?: string) => ({
    env: { get: async (name: string) => env[name] },
    process: { run: async () => {
      if (tmux === undefined) throw new Error('no such command')
      return { stdout: tmux }
    } },
  }) as unknown as EngineInterface
  expect(await isRemote(computer({ SSH_CONNECTION: '10.0.0.1' }))).toBe(true)
  expect(await isRemote(computer({ TMUX: '/tmp/tmux' }, 'SSH_CONNECTION=10.0.0.1\n'))).toBe(true)
  // tmux writes a minus before a variable that was removed
  expect(await isRemote(computer({ TMUX: '/tmp/tmux' }, '-SSH_CONNECTION\n'))).toBe(false)
  expect(await isRemote(computer({ TMUX: '/tmp/tmux' }))).toBe(false)
  expect(await isRemote(computer({ TMUX: '/tmp/tmux', SSH_CONNECTION: '10.0.0.1' }, '-SSH_CONNECTION\n'))).toBe(false)
  expect(await isRemote(computer({ TMUX: '/tmp/tmux', SSH_CONNECTION: '10.0.0.1' }))).toBe(true)
  expect(await isRemote(computer({}, 'SSH_CONNECTION=10.0.0.1\n'))).toBe(false)
})

test('the city of the connection is found, and one that is not known is not guessed', async () => {
  const answer = { city: 'Lima', region: 'Lima Province', country: 'Peru', latitude: '-12.04', longitude: '-77.03', timezone: 'America/Lima', ip: '203.0.113.7' }
  const { engine, asked } = service(() => answer)
  expect(await cityHere(engine)).toEqual(LIMA)
  expect(asked).toEqual(['https://get.geojs.io/v1/ip/geo.json'])
  expect(await cityHere(service(() => ({ ...answer, city: undefined })).engine)).toBe(undefined)
  expect(await cityHere(service(() => ({ ...answer, latitude: 'nil' })).engine)).toBe(undefined)
})

test('the choices made with the old name of the plugin are kept, and never over the ones of now', async () => {
  const OLD = { style: 'original', hasCompanion: false, place: LIMA, hasFontIcons: true }
  const { engine, store } = service(() => undefined)
  Object.assign(engine, {
    session: { info: async () => ({ platform: 'linux' }), id: async () => 'one', model: async () => 'claude-opus-5-6', cwd: async () => '/a', usage: async () => ({ rateLimits: [], startedAt: 0, context: {} }) },
    env: { get: async (name: string) => (name === 'HOME' ? '/home/me' : undefined) }, settings: { read: async () => ({}) }, process: { run: async () => ({ stdout: '' }) },
    fs: {
      list: async (folder: string) => (folder === '/home/me/.claude/plugins/store' ? ['other-1.json', 'statusline_inline-2.json', 'statusline_claude-code-statusline-3.json'].map(name => ({ name, kind: 'file', mtimeMs: 1 })) : []),
      stat: async () => ({ mtimeMs: 1 }),
      read: async (path: string) => (path.endsWith('statusline_claude-code-statusline-3.json') ? JSON.stringify({ choices: OLD, weather: {} }) : ''),
    },
  })
  const { style, place, hasFontIcons } = await (await createReader(engine)).read()
  expect({ style, place, hasFontIcons }).toEqual({ style: 'original', place: LIMA, hasFontIcons: true })
  expect(store.get('choices')).toEqual(OLD)
  store.set('choices', { style: 'cards', hasCompanion: true })
  expect((await (await createReader(engine)).read()).style).toBe('cards')
})
