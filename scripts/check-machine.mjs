// Read the memory, the processor and the disk of this computer the way the status line does, and fail on odd figures
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

import {
  busyBetween, MACHINE_COMMANDS, parseDisk, parseMacos, parseMemory, parseTicks, takeReadings,
} from '../hooks/machine.ts'

const READINGS = 3
const TIMEOUT_MS = 30_000

/** Collect some readings of the command that stays open on Windows and macOS */
function readCommand([command, ...args]) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args)
    const timer = setTimeout(() => finish(new Error(`only got: ${printed}`)), TIMEOUT_MS)
    let printed = ''
    let errors = ''
    const finish = result => {
      clearTimeout(timer)
      child.kill()
      child.stdout.destroy()
      result instanceof Error ? reject(result) : resolve(result)
    }
    child.stderr.on('data', data => (errors += data))
    child.on('error', finish)
    child.on('close', () => finish(new Error(`the command ended: ${errors}`)))
    child.stdout.on('data', data => {
      printed += data
      const { readings } = takeReadings(printed)
      if (readings.length >= READINGS) finish(readings)
    })
  })
}

async function readProc() {
  const read = () => `${readFileSync('/proc/meminfo', 'utf8')}\n${readFileSync('/proc/stat', 'utf8')}`
  const first = read()
  await wait(1000)
  return [first, read()]
}

const fromProc = readings => ({
  ...parseMemory(readings.at(-1)),
  cpu: busyBetween(parseTicks(readings.at(-2)), parseTicks(readings.at(-1))),
})
const readDisk = folder => parseDisk(execFileSync('df', ['-P', folder], { encoding: 'utf8' }))

const readers = {
  linux: async () => ({ ...fromProc(await readProc()), disk: readDisk('/') }),
  win32: async () => {
    const readings = await readCommand(MACHINE_COMMANDS.windows)
    return { ...fromProc(readings), disk: parseDisk(readings.at(-1)) }
  },
  darwin: async () => {
    const readings = await readCommand(MACHINE_COMMANDS.macos)
    return { ...parseMacos(readings.at(-1)), disk: readDisk('/System/Volumes/Data') }
  },
}

const figures = await readers[process.platform]()
console.log(process.platform, figures)

const isPercent = value => typeof value === 'number' && value >= 0 && value <= 100
const odd = ['ram', 'swap', 'cpu', 'disk'].filter(name => !isPercent(figures[name]))
if (figures.ram === 0) odd.push('ram')
if (figures.disk === 0) odd.push('disk')
if (odd.length > 0) {
  console.error(`odd figures: ${odd.join(', ')}`)
  process.exit(1)
}
process.exit(0)
