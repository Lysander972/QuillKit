import { Option } from 'effect'

export interface TextIssue {
  readonly offset: number
  readonly message: string
}

/** @anchor legacy-text-lint */
export class TextLint {
  private constructor() {}

  public static unsupported(text: string, scope: string): readonly TextIssue[] {
    const issues: TextIssue[] = []
    for (const [offset, line] of text.split('\n').entries()) {
      const codes: Set<number> = new Set()
      for (const character of line) {
        const code: number = Option.getOrThrow(Option.fromUndefinedOr(character.codePointAt(0)))
        if (
          code > 0xffff ||
          (code < 32 && code !== 9 && code !== 13) ||
          (code >= 127 && code <= 159)
        )
          codes.add(code)
      }
      if (codes.size > 0)
        issues.push({
          offset,
          message:
            scope +
            '包含不支持字符: ' +
            [...codes].map((code: number): string => 'U+' + code.toString(16)).join(', '),
        })
    }
    return issues
  }
}
