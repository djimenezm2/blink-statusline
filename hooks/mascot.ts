/** The color of the line and the cursor of the greeting, the same as the body of the mascot */
export const ACCENT = '#7fd7d7'

/** The color of each pixel, where Y is the cursor on the head, y the same cursor off, W the shine of an eye and E its dark part */
export const COLORS: Record<string, string> = {
  M: ACCENT, L: '#afffff', D: '#4cafaf', C: '#ffafaf', W: '#ffffff', E: '#262626', Y: '#ffd74c', y: '#7f4c00',
}

/** Blink, a small creature with a cursor on its head, with each letter as a pixel and the hand down */
export const ROWS_HAND_DOWN = [
  '......YY.........',
  '......YY.........',
  '...LLLLLLMM......',
  '..LMMMMMMMMM.....',
  '.MMWEMMMMWEMM....',
  '.MMEEMMMMEEMM.MM.',
  '.MCCMMEEMMCCMMMM.',
  '.MMMMMMMMMMMM....',
  '..DDDDDDDDDD.....',
  '...DD....DD......',
]

/** The same creature with the hand up */
export const ROWS_HAND_UP = [
  ...ROWS_HAND_DOWN.slice(0, 3),
  '..LMMMMMMMMM..MM.',
  '.MMWEMMMMWEMM.MM.',
  '.MMEEMMMMEEMMMM..',
  '.MCCMMEEMMCCM....',
  ...ROWS_HAND_DOWN.slice(7),
]
