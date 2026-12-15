/** @anchor bescript-ts-syntax */
export class TsViewQuotes {
  private static readonly controls: string =
    '\u0000\u0001\u0002\u0003\u0004\u0005\u0006\u0007\u0008\u0009\u000A\u000B\u000C\u000D\u000E\u000F' +
    '\u0010\u0011\u0012\u0013\u0014\u0015\u0016\u0017\u0018\u0019\u001A\u001B\u001C\u001D\u001E\u001F'
  private static readonly hex: string = '0123456789ABCDEF'

  private constructor() {}

  public static quote(text: string): string {
    let literal: string = '"'
    for (let offset: number = 0; offset < text.length; offset += 1) {
      const character: string = text.charAt(offset)
      switch (character) {
        case '"':
          literal += '\\"'
          break
        case '\\':
          literal += '\\\\'
          break
        case '\n':
          literal += '\\n'
          break
        case '\r':
          literal += '\\r'
          break
        case '\t':
          literal += '\\t'
          break
        case '“':
          literal += '\\u201c'
          break
        case '”':
          literal += '\\u201d'
          break
        default:
          if (character < ' ') {
            const code: number = TsViewQuotes.controls.indexOf(character)
            literal +=
              '\\x' + TsViewQuotes.hex.charAt(code >>> 4) + TsViewQuotes.hex.charAt(code & 15)
          } else {
            literal += character
          }
      }
    }
    return literal + '"'
  }
}
