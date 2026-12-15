export enum TextPolicy {
  Repository,
  Workspace,
  Artifact,
}

export class TextFormatIssue {
  private readonly lineNumber: number
  public readonly detail: string

  public constructor(line: number, detail: string) {
    this.lineNumber = line
    this.detail = detail
  }

  public get line(): number {
    return this.lineNumber
  }
}

class FormattedText {
  private readonly normalized: string
  public readonly issues: readonly TextFormatIssue[]

  public constructor(text: string, issues: readonly TextFormatIssue[]) {
    this.normalized = text
    this.issues = issues
  }

  public get text(): string {
    return this.normalized
  }
}

/** @anchor text-convergence */
export class TextNormalization {
  private constructor() {}

  public static withoutBom(text: string): string {
    return text.startsWith('\uFEFF') ? text.slice(1) : text
  }

  public static lf(text: string): string {
    return text.replaceAll('\r\n', '\n').replaceAll('\r', '\n')
  }

  public static contentEnd(text: string): number {
    let end: number = text.length
    for (let index: number = end - 1; index >= 0; index -= 1) {
      const unit: string = text.charAt(index)
      if (unit === '\n' || unit === '\r' || unit === '\u2028' || unit === '\u2029') end = index
      else if (unit !== ' ' && unit !== '\t') break
    }
    return end
  }

  public static format(text: string, policy: TextPolicy): string {
    return TextNormalization.analyze(text, policy).text
  }

  public static analyze(text: string, policy: TextPolicy): FormattedText {
    const issues: TextFormatIssue[] = []
    const source: string = TextNormalization.withoutBom(text)
    if (source !== text) issues.push(new TextFormatIssue(1, '存在 UTF-8 BOM'))
    const lf: string = TextNormalization.lf(source)
    if (lf !== source) issues.push(new TextFormatIssue(1, '文件必须使用 LF 换行'))
    const end: number = TextNormalization.contentEnd(lf)
    const body: string = lf.slice(0, end)
    const tail: string = lf.slice(end)
    const lines: readonly string[] = body.split('\n')
    const content: string =
      policy === TextPolicy.Repository
        ? TextNormalization.repositoryBody(lines, issues.push.bind(issues))
        : body
    const ending: string =
      policy !== TextPolicy.Artifact && content.length > 0 && tail.length > 0 ? '\n' : ''
    if (ending !== tail)
      issues.push(
        new TextFormatIssue(
          lines.length,
          policy === TextPolicy.Artifact ? '文件输出不得以换行结束' : '文件尾部存在冗余换行',
        ),
      )
    return new FormattedText(content + ending, issues)
  }

  private static repositoryBody(
    lines: readonly string[],
    appendIssues: (value: TextFormatIssue) => void,
  ): string {
    return lines
      .map((line: string, index: number): string => {
        const clean: string = TextNormalization.withoutHorizontalTail(line)
        if (clean !== line) appendIssues(new TextFormatIssue(index + 1, '行尾存在尾随空白'))
        return clean
      })
      .join('\n')
  }

  private static withoutHorizontalTail(line: string): string {
    let end: number = line.length
    while (end > 0 && (line.charAt(end - 1) === ' ' || line.charAt(end - 1) === '\t')) end -= 1
    return line.slice(0, end)
  }
}
