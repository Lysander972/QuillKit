/** @anchor bescript-vocabulary */
export class BescriptEscapes {
  private static readonly marks: string = '@123456789'
  private static readonly characters: string = '@:;=()/\\ .'

  private constructor() {}

  public static writes(character: string): boolean {
    return '@:=()'.includes(character)
  }

  public static decode(raw: string): string {
    let start: number = 0
    let at: number = raw.indexOf('@')
    if (at < 0) return raw
    const parts: string[] = []
    while (at >= 0 && at + 1 < raw.length) {
      const next: string = raw.charAt(at + 1)
      const mark: number = BescriptEscapes.marks.indexOf(next)
      if (mark >= 0) {
        parts.push(raw.slice(start, at))
        parts.push(BescriptEscapes.characters.charAt(mark))
        start = at + 2
      }
      at = raw.indexOf('@', at + 2)
    }
    if (start === 0) return raw
    parts.push(raw.slice(start))
    return parts.join('')
  }

  public static encode(raw: string): string {
    let start: number = 0
    const parts: string[] = []
    for (let index: number = 0; index < raw.length; index += 1) {
      const character: string = raw.charAt(index)
      if (BescriptEscapes.writes(character)) {
        parts.push(raw.slice(start, index))
        parts.push(
          '@' + BescriptEscapes.marks.charAt(BescriptEscapes.characters.indexOf(character)),
        )
        start = index + 1
      } else if (character === '\r' || character === '\n') {
        parts.push(raw.slice(start, index))
        start = index + 1
      }
    }
    if (start === 0) return raw
    parts.push(raw.slice(start))
    return parts.join('')
  }
}
