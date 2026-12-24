/** A piece of a row drawn in one style */
export type Part = { text: string; color?: string; backgroundColor?: string; isBold?: boolean; isDim?: boolean }

const WIDE = /\p{Emoji_Presentation}|[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]/u

export const plain = (text: string): Part => ({ text })
export const dim = (text: string): Part => ({ text, isDim: true })

/** The color of the model and of the branch */
export const ACCENT = '#afafff'

/** The color behind the folder and the cards */
export const CARD = '#303030'

/** The color of the letters around the figures of the cards */
export const LETTERS = '#b2b2b2'

export const label = (text: string): Part => ({ text, color: LETTERS })
export const strong = (text: string): Part => ({ text, color: '#e4e4e4', isBold: true })

/** Paint some parts with the color of the cards, except the ones that already have a color behind */
export const onCard = (parts: Part[]): Part[] =>
  parts.map(part => ({ ...part, backgroundColor: part.backgroundColor ?? CARD }))

/** Count the terminal columns some parts take, two for each wide character */
export function widthOf(parts: Part[]): number {
  const text = parts.map(part => part.text).join('')
  return [...text].reduce((columns, letter) => columns + (WIDE.test(letter) ? 2 : 1), 0)
}

/** Cut the end of a text that takes more than the given columns */
export function cutEnd(text: string, columns: number): string {
  if (widthOf([plain(text)]) <= columns) return text
  const letters = [...text]
  while (letters.length > 0 && widthOf([plain(letters.join(''))]) > columns - 1) letters.pop()
  return `${letters.join('')}…`
}

/** Join neighbors drawn the same way, so a row is drawn with few elements */
export function joined(row: Part[]): Part[] {
  const parts: Part[] = []
  for (const part of row) {
    const last = parts.at(-1)
    const isSame =
      last?.color === part.color &&
      last?.backgroundColor === part.backgroundColor &&
      last?.isBold === part.isBold &&
      last?.isDim === part.isDim
    if (last && isSame) last.text += part.text
    else if (part.text !== '') parts.push({ ...part })
  }
  return parts
}
