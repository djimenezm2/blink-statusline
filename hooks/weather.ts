import type { EngineInterface } from 'claude-code'

import type { Place, Sky } from '../types'

const CITIES = 'https://geocoding-api.open-meteo.com/v1/search'
const HERE = 'https://get.geojs.io/v1/ip/geo.json'
const FORECAST = 'https://api.open-meteo.com/v1/forecast'

/** The credit the service asks for */
export const CREDIT = 'Weather data by Open-Meteo.com, https://open-meteo.com/ (CC BY 4.0)'

/** How often the weather is asked for, how long to wait after a failure and how old it can be and still be shown */
const ASK_MS = 30 * 60_000
const RETRY_MS = 5 * 60_000
const OLDEST_MS = 2 * 60 * 60_000

type Weather = { sky: Sky; degrees: number }

/** The last weather read, which every session of the computer shares, and when one of them last asked for it */
type Saved = { place: string; askedAt: number; readAt?: number; weather?: Weather }

/** Tell what the sky looks like from the code of the weather and whether it is day */
export function skyOf(code: number, isDay: boolean): Sky {
  if (code <= 1) return isDay ? 'sun' : 'moon'
  if (code === 2) return isDay ? 'sunAndClouds' : 'moonAndClouds'
  if (code === 3) return 'clouds'
  if (code <= 48) return 'fog'
  if (code >= 95) return 'storm'
  return (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : 'rain'
}

/** Ask the service something and give its answer, or reject when it refuses */
async function ask($: EngineInterface, url: string, query: Record<string, string>) {
  const search = Object.entries(query).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')
  const { ok, status, text } = await $.http.fetch(search === '' ? url : `${url}?${search}`, { timeoutMs: 10_000 })
  if (!ok) throw new Error(`The weather service answered ${status}`)
  return JSON.parse(text)
}

/** Find the best known city with a name, or undefined when there is none, where a country can follow after a comma */
async function cityNamed($: EngineInterface, name: string): Promise<Place | undefined> {
  const [found] = (await ask($, CITIES, { name, count: '1', language: 'en' })).results ?? []
  if (!found) return undefined
  const { name: city, admin1: region, country, latitude, longitude, timezone } = found
  return { city, region, country, latitude, longitude, timezone }
}

/** Find a city, or one with a similar name when there is none, looking for the name without its last letters */
export async function findCity($: EngineInterface, name: string): Promise<{ place?: Place; similar?: Place }> {
  const place = await cityNamed($, name)
  if (place) return { place }
  const [city, ...country] = name.split(',')
  const letters = [...city!.trim()]
  for (let cut = 1; cut <= 3 && letters.length - cut >= 4; cut += 1) {
    const similar = await cityNamed($, [letters.slice(0, -cut).join(''), ...country].join(','))
    if (similar) return { similar }
  }
  return {}
}

/** Find the city of the internet connection of this computer, or undefined when it is not known */
export async function cityHere($: EngineInterface): Promise<Place | undefined> {
  const { city, region, country, latitude, longitude, timezone } = await ask($, HERE, {})
  const place = { city, region, country, latitude: Number(latitude), longitude: Number(longitude), timezone }
  return city && timezone && Number.isFinite(place.latitude) && Number.isFinite(place.longitude) ? place : undefined
}

/** Write the whole name of a city */
export const wholeName = ({ city, region, country }: Place) => [city, region, country].filter(part => part).join(', ')

/**
 * Give the weather of a city, or undefined while there is none recent
 *
 * The first session that finds it old asks for it and saves it for the others
 */
export async function readWeather($: EngineInterface, { latitude, longitude }: Place): Promise<Weather | undefined> {
  const place = `${latitude},${longitude}`
  const [now, { value, version }] = await Promise.all([$.clock.now(), $.store.get('weather', { isVersioned: true })])
  const last = value as Saved | undefined
  let saved: Saved = last?.place === place ? last : { place, askedAt: 0 }
  if (now - saved.askedAt >= ASK_MS) {
    // The turn is taken only when no other session took it, and it is free again after a while without an answer
    const { isSet } = await $.store.set('weather', { ...saved, askedAt: now - ASK_MS + RETRY_MS }, { ifVersion: version })
    if (isSet) {
      try {
        const { current } = await ask($, FORECAST, { latitude: `${latitude}`, longitude: `${longitude}`, current: 'temperature_2m,weather_code,is_day' })
        const { temperature_2m: degrees, weather_code: code, is_day: isDay } = current
        if (![degrees, code].every(Number.isFinite)) throw new Error('The weather service answered without the weather')
        saved = { place, askedAt: now, readAt: now, weather: { sky: skyOf(code, isDay === 1), degrees: Math.round(degrees) } }
        await $.store.set('weather', saved)
      } catch {
        // The last weather stays until it is too old
      }
    }
  }
  return saved.readAt !== undefined && now - saved.readAt < OLDEST_MS ? saved.weather : undefined
}

const formats = new Map<string | undefined, Intl.DateTimeFormat>()

/** Write the hour and the minutes in a time zone, or in the one of the computer without one or when it is not known */
export function timeIn(now: number, timeZone?: string): string {
  let format = formats.get(timeZone)
  if (!format) {
    const hour = { hour: '2-digit', minute: '2-digit' } as const
    try {
      format = new Intl.DateTimeFormat('en-GB', { ...hour, timeZone })
    } catch {
      format = new Intl.DateTimeFormat('en-GB', hour)
    }
    formats.set(timeZone, format)
  }
  return format.format(now)
}
