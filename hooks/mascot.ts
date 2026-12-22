/** The color of the line and the cursor of the greeting, the same as the body of the mascot */
export const ACCENT = '#7fd7d7'

/** The color of each pixel, where Y is the light on the head, y the same light off and E an eye */
export const COLORS: Record<string, string> = {
  M: ACCENT, L: '#afffff', D: '#4cafaf', E: '#262626', Y: '#ffd74c', y: '#7f4c00',
}

const BODY = '.MMMMMMMMMMMM.'

/** The two rows of the eyes when they look to the front, to the text beside them and when they close to a line */
export const LOOKS = {
  front: ['.MMEEMMMMEEMM.', '.MMEEMMMMEEMM.'],
  aside: ['.MMMEEMMMMEEM.', '.MMMEEMMMMEEM.'],
  shut: [BODY, '.MMEEMMMMEEMM.'],
}

/** Draw Blink, a small round creature with a light on its head, with each letter as a pixel */
export const mascot = (look: keyof typeof LOOKS, isLightOn: boolean): string[] => [
  isLightOn ? '.....YYYY.....' : '.....yyyy.....',
  '...LLLLLLMM...',
  '..LMMMMMMMMM..',
  ...LOOKS[look],
  BODY,
  BODY,
  '..DDDDDDDDDD..',
]
