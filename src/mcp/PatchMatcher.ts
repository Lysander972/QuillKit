import { PatchRanges, PatchRange } from './PatchRanges.ts'
import { Failure } from '@quillkit/host/failures'

/** @anchor patch-matching-contract */
export interface PatchEdit {
  readonly oldText: string
  readonly newText: string
  readonly replaceAll: boolean
}

enum PatchMatchIssue {
  Empty = 'patch-empty-old-text',
  NoMatch = 'patch-no-match',
  Overlap = 'patch-overlapping-matches',
  Ambiguous = 'patch-ambiguous-match',
}

interface PatchMatchDetails {
  readonly editNumber: number
  readonly offsets: readonly number[]
}

interface TextRange {
  readonly start: number
  readonly end: number
}

interface AppliedEdit extends TextRange {
  readonly text: string
}

export class PatchMatchFailure extends Failure<PatchMatchIssue, PatchMatchDetails> {
  declare private readonly patchMatchBrand: never

  public constructor(
    code: PatchMatchIssue,
    message: string,
    editNumber: number,
    offsets: readonly number[],
    lines: readonly number[] = [],
  ) {
    super(
      code,
      `整次编辑未写入。第 ${String(editNumber)} 项${message}${
        lines.length > 0 ? `命中行 ${[...new Set(lines)].join('、')}。` : ''
      }`,
      { editNumber, offsets },
    )
  }
}

/** @anchor patch-matching-contract */
export class PatchMatcher {
  private constructor() {}

  /**
   * @anchor patch-matching-contract
   * @throws {Failure<string, object>} 编辑集合为空。
   * @throws {PatchMatchFailure} 待替换原文未匹配、存在歧义或区间重叠。
   */
  public static apply(
    originalText: string,
    edits: readonly PatchEdit[],
    record: (edit: AppliedEdit) => void = (): void => {},
    exact: boolean = false,
  ): string {
    if (edits.length === 0) throw new Failure('patch-no-edits', '编辑集合不能为空', {})
    let result: string = originalText
    let editNumber: number = 0
    for (const edit of edits) {
      editNumber += 1
      const matches: readonly PatchRange[] = PatchMatcher.checkedMatches(
        result,
        edit,
        editNumber,
        exact,
      )
      const parts: string[] = []
      let copiedEnd: number = 0
      let shift: number = 0
      for (const match of matches) {
        parts.push(result.slice(copiedEnd, match.start), edit.newText)
        record({ start: match.start + shift, end: match.end + shift, text: edit.newText })
        shift += edit.newText.length - (match.end - match.start)
        copiedEnd = match.end
      }
      parts.push(result.slice(copiedEnd))
      result = parts.join('')
    }
    return result
  }

  /** @throws {PatchMatchFailure} 待替换原文未匹配、存在歧义或区间重叠。 */
  private static checkedMatches(
    result: string,
    edit: PatchEdit,
    editNumber: number,
    exact: boolean,
  ): readonly PatchRange[] {
    if (edit.oldText.length === 0)
      throw new PatchMatchFailure(
        PatchMatchIssue.Empty,
        '缺少待替换原文。请从当前视图复制。',
        editNumber,
        [],
      )
    const matches: readonly PatchRange[] = PatchRanges.match(
      result,
      edit.oldText,
      edit.replaceAll,
      exact,
    )
    if (matches.length === 0)
      throw new PatchMatchFailure(
        PatchMatchIssue.NoMatch,
        '未找到原文。请重新读取目标并复制待替换片段。',
        editNumber,
        [],
      )
    let previousEnd: number = 0
    for (const match of matches) {
      if (match.start < previousEnd)
        throw new PatchMatchFailure(
          PatchMatchIssue.Overlap,
          '命中区间重叠。缩短待替换片段。',
          editNumber,
          matches.map((range: TextRange): number => range.start),
          PatchMatcher.matchLines(result, matches),
        )
      previousEnd = match.end
    }
    if (!edit.replaceAll && matches.length !== 1)
      throw new PatchMatchFailure(
        PatchMatchIssue.Ambiguous,
        '命中多处。扩大匹配上下文，或在确需全部替换时使用 replace_all。',
        editNumber,
        matches.map((match: TextRange): number => match.start),
        PatchMatcher.matchLines(result, matches),
      )
    return matches
  }

  private static matchLines(text: string, matches: readonly TextRange[]): readonly number[] {
    const lines: number[] = []
    let line: number = 1
    let position: number = 0
    for (const match of matches) {
      for (; position < match.start; position += 1)
        if (
          text.charAt(position) === '\n' ||
          (text.charAt(position) === '\r' && text.charAt(position + 1) !== '\n')
        )
          line += 1
      lines.push(line)
    }
    return lines
  }
}
