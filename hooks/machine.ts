/** The processor time counted since the machine started */
export type Ticks = { total: number; idle: number }

/** Ends each reading of the commands below, which print one every second until nobody reads them */
const END = '=='

/** Prints the state of the machine that Git Bash keeps in /proc, without starting a process for it, and the system disk */
const WINDOWS_COMMAND = `exec bash -c 'n=0
while :; do
  IFS= read -r -d "" memory < /proc/meminfo
  IFS= read -r -d "" processor < /proc/stat
  [ $((n % 30)) = 0 ] && disk=$(df -P "\${SYSTEMDRIVE:-}/")
  n=$((n + 1))
  printf "%s\\n%s\\n%s\\n${END}\\n" "$memory" "$processor" "$disk" || exit
  sleep 1
done'`

const MACOS_COMMAND = `while :; do
  vm_stat; sysctl hw.memsize hw.ncpu vm.swapusage; ps -A -o %cpu=
  echo ${END} || exit
  sleep 1
done`

/** The command to keep open on each system, where an alias of Git runs in the shell that Git for Windows brings */
export const MACHINE_COMMANDS = {
  windows: ['git', '-c', `alias.machine=!${WINDOWS_COMMAND}`, 'machine'],
  macos: ['sh', '-c', MACOS_COMMAND],
}

/** Split what a command printed so far into whole readings and the start of the next one */
export function takeReadings(printed: string): { readings: string[]; rest: string } {
  const pieces = printed.replaceAll('\r', '').split(`\n${END}\n`)
  const rest = pieces.pop() ?? ''
  return { readings: pieces, rest }
}

const percent = (part: number, whole: number) => (whole > 0 ? Math.min(100, Math.max(0, (100 * part) / whole)) : 0)

/** Read the memory and swap in use from /proc/meminfo, where Git Bash has no MemAvailable and its MemFree means the same */
export function parseMemory(text: string): { ram: number; swap: number } {
  const value = (name: string) => Number(new RegExp(`^${name}:\\s+(\\d+)`, 'm').exec(text)?.[1] ?? NaN)
  const total = value('MemTotal')
  const available = Number.isNaN(value('MemAvailable')) ? value('MemFree') : value('MemAvailable')
  const swap = value('SwapTotal') || 0
  return { ram: percent(total - available, total), swap: percent(swap - (value('SwapFree') || 0), swap) }
}

/** Read the processor time from the first line of /proc/stat */
export function parseTicks(text: string): Ticks {
  const [user = 0, nice = 0, system = 0, idle = 0, wait = 0, irq = 0, softirq = 0, steal = 0] =
    /^cpu\s+(.*)$/m.exec(text)?.[1]?.trim().split(/\s+/).map(Number) ?? []
  return { total: user + nice + system + idle + wait + irq + softirq + steal, idle: idle + wait }
}

/** Give how busy the processor was between two readings */
export function busyBetween(before: Ticks, after: Ticks): number {
  const total = after.total - before.total
  return percent(total - (after.idle - before.idle), total)
}

/** Read the percentage of the last line of "df -P", which stands before the folder */
export function parseDisk(text: string): number | undefined {
  const found = /(\d+)%[^%]*$/.exec(text.trim())
  return found ? Number(found[1]) : undefined
}

/**
 * Read the output of vm_stat, "sysctl hw.memsize hw.ncpu vm.swapusage" and "ps -A -o %cpu=" on macOS, where the memory in
 * use is the wired, compressed and application memory as in Activity Monitor
 */
export function parseMacos(text: string): { ram: number; swap: number; cpu: number } {
  const number = (pattern: RegExp) => Number(pattern.exec(text)?.[1]?.replace(',', '.') ?? 0)
  const pages =
    number(/Pages wired down:\s+(\d+)/) + number(/Pages occupied by compressor:\s+(\d+)/) +
    number(/Anonymous pages:\s+(\d+)/) - number(/Pages purgeable:\s+(\d+)/)
  const busy = [...text.matchAll(/^\s*(\d+[.,]\d+)\s*$/gm)].reduce((sum, m) => sum + Number(m[1]!.replace(',', '.')), 0)
  return {
    ram: percent(number(/page size of (\d+)/) * pages, number(/hw\.memsize: (\d+)/)),
    swap: percent(number(/used = ([\d.,]+)M/), number(/total = ([\d.,]+)M/)),
    cpu: percent(busy, 100 * number(/hw\.ncpu: (\d+)/)),
  }
}
