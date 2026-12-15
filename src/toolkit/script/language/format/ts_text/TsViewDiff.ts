import { Option } from 'effect'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { TextNormalization } from '../../../../foundation/text/TextNormalization.ts'
import type { TsTextEdit } from './TsViewText.ts'

class DiffSearchFailure extends Failure<'diff-search', object> {
  private constructor() {
    super('diff-search', '差异搜索未到达文本末尾', {})
  }

  public static exhausted(): DiffSearchFailure {
    return new DiffSearchFailure()
  }
}

class DiffText {
  public readonly length: number
  private readonly positions: DataView

  public constructor(text: string, end: number) {
    this.positions = new DataView(new ArrayBuffer(end * 8 + 4))
    let length: number = 0
    for (let offset: number = 0; offset < end; length += 1) {
      const first: number = text.charCodeAt(offset)
      offset += 1
      let point: number = first
      if (first >= 0xd800 && first <= 0xdbff && offset < end) {
        const second: number = text.charCodeAt(offset)
        if (second >= 0xdc00 && second <= 0xdfff) {
          point = 0x10000 + (first - 0xd800) * 1024 + second - 0xdc00
          offset += 1
        }
      }
      this.positions.setInt32(length * 8 + 4, point, true)
      this.positions.setInt32((length + 1) * 8, offset, true)
    }
    this.length = length
  }

  public point(index: number): number {
    return this.positions.getInt32(index * 8 + 4, true)
  }

  public offset(index: number): number {
    return this.positions.getInt32(index * 8, true)
  }
}

class DiffFrontier {
  public readonly offsets: DataView
  private readonly paths: DiffMatch[]
  private lower: number
  private upper: number

  public constructor(
    beforeLength: number,
    public readonly center: number,
    afterLength: number,
    first: DiffMatch,
  ) {
    const width: number = beforeLength + center + 2
    this.offsets = new DataView(new ArrayBuffer(width * 4))
    this.paths = new Array<DiffMatch>(width).fill(DiffMatch.origin)
    this.paths[center] = first
    this.offsets.setInt32(center * 4, first.beforeEnd + 1, true)
    this.lower = -afterLength
    this.upper = beforeLength
  }

  public get minimum(): number {
    return this.lower
  }

  public get maximum(): number {
    return this.upper
  }

  public path(index: number): DiffMatch {
    return this.paths[index] as DiffMatch
  }

  public visit(
    index: number,
    diagonal: number,
    beforeEnd: number,
    afterEnd: number,
    beforeLength: number,
    afterLength: number,
    match: DiffMatch,
  ): void {
    this.offsets.setInt32(index * 4, beforeEnd + 1, true)
    this.paths[index] = match
    this.paths[index - 1] = DiffMatch.origin
    if (beforeEnd === beforeLength) this.upper = diagonal - 1
    if (afterEnd === afterLength) this.lower = Math.max(diagonal + 1, this.lower)
  }
}

class DiffMatch {
  public static readonly origin: DiffMatch = new DiffMatch(0, 0, 0)
  private previousMatch: DiffMatch = this

  private constructor(
    public readonly beforeEnd: number,
    public readonly afterEnd: number,
    public readonly count: number,
  ) {}

  public get previous(): DiffMatch {
    return this.previousMatch
  }

  public append(beforeEnd: number, afterEnd: number, count: number): DiffMatch {
    const match: DiffMatch = new DiffMatch(beforeEnd, afterEnd, count)
    match.previousMatch = this
    return match
  }
}

/**
 * @anchor bescript-ts-text
 * 移植 jsdiff 8.0.4 的 Myers 路径选择和对角线裁剪；保留匹配段即可反推出编辑。
 */
export class TsViewDiff {
  private constructor() {}

  /**
   * @throws {DiffSearchFailure} 差异搜索未到达文本末尾。
   */
  public static replace(original: string, updated: string): readonly TsTextEdit[] {
    const ranges: Int32Array = TsViewDiff.ranges(original, updated)
    const positions: DataView = new DataView(ranges.buffer, ranges.byteOffset, ranges.byteLength)
    const edits: TsTextEdit[] = []
    for (let offset: number = 0; offset < positions.byteLength; offset += 12) {
      const start: number = positions.getInt32(offset, true)
      const end: number = start + positions.getInt32(offset + 4, true)
      const text: string = updated.slice(start, positions.getInt32(offset + 8, true))
      edits.push({ start, end, text })
    }
    return edits
  }

  /**
   * @throws {DiffSearchFailure} 差异搜索未到达文本末尾。
   */
  private static ranges(original: string, updated: string): Int32Array {
    if (original === updated) return new Int32Array(0)
    const beforeEnd: number = TextNormalization.contentEnd(original)
    const afterEnd: number = TextNormalization.contentEnd(updated)
    const before: DiffText = new DiffText(original, beforeEnd)
    const after: DiffText = new DiffText(updated, afterEnd)
    let match: DiffMatch = TsViewDiff.matches(before, after)
    let previousBefore: number = beforeEnd
    let previousAfter: number = afterEnd
    const reversed: number[] = []
    if (original.slice(beforeEnd) !== updated.slice(afterEnd)) {
      reversed.push(updated.length)
      reversed.push(original.length - beforeEnd)
      reversed.push(afterEnd)
    }
    for (;;) {
      const oldEnd: number = before.offset(match.beforeEnd)
      const newEnd: number = after.offset(match.afterEnd)
      if (oldEnd < previousBefore || newEnd < previousAfter) {
        reversed.push(previousAfter)
        reversed.push(previousBefore - oldEnd)
        reversed.push(newEnd)
      }
      if (match.count === 0) break
      previousBefore = before.offset(match.beforeEnd - match.count)
      previousAfter = after.offset(match.afterEnd - match.count)
      match = match.previous
    }
    const ranges: Int32Array = new Int32Array(reversed.length)
    reversed.reverse().reduce((output: DataView, value: number, index: number): DataView => {
      output.setInt32(index * 4, value, true)
      return output
    }, new DataView(ranges.buffer))
    return ranges
  }

  private static advanceDiagonal(
    before: DiffText,
    after: DiffText,
    frontier: DiffFrontier,
    diagonal: number,
  ): Option.Option<DiffMatch> {
    const { offsets, center }: DiffFrontier = frontier
    const index: number = center + diagonal
    const remove: number = offsets.getInt32((index - 1) * 4, true) - 1
    const add: number = offsets.getInt32((index + 1) * 4, true) - 1
    offsets.setInt32((index - 1) * 4, 0, true)
    const canRemove: boolean = remove >= 0 && remove < before.length
    const canAdd: boolean = add >= 0 && add - diagonal > 0 && add - diagonal <= after.length
    if (!canRemove && !canAdd) {
      offsets.setInt32(index * 4, 0, true)
      return Option.none()
    }
    const insert: boolean = !canRemove || (canAdd && remove < add)
    const beforeStart: number = insert ? add : remove + 1
    const afterStart: number = beforeStart - diagonal
    const count: number = TsViewDiff.common(before, after, beforeStart, afterStart)
    const beforeEnd: number = beforeStart + count
    const afterEnd: number = afterStart + count
    const previous: DiffMatch = frontier.path(insert ? index + 1 : index - 1)
    const match: DiffMatch = count === 0 ? previous : previous.append(beforeEnd, afterEnd, count)
    if (beforeEnd === before.length && afterEnd === after.length) return Option.some(match)
    frontier.visit(index, diagonal, beforeEnd, afterEnd, before.length, after.length, match)
    return Option.none()
  }

  private static advance(
    before: DiffText,
    after: DiffText,
    frontier: DiffFrontier,
    distance: number,
  ): Option.Option<DiffMatch> {
    let diagonal: number = frontier.minimum > -distance ? frontier.minimum : -distance
    diagonal += (distance - diagonal) & 1
    for (; diagonal <= frontier.maximum && diagonal <= distance; diagonal += 2) {
      const match: Option.Option<DiffMatch> = TsViewDiff.advanceDiagonal(
        before,
        after,
        frontier,
        diagonal,
      )
      if (Option.isSome(match)) return match
    }
    return Option.none()
  }

  /**
   * @anchor bescript-ts-text
   * @throws {DiffSearchFailure} 差异搜索未到达文本末尾。
   */
  private static matches(before: DiffText, after: DiffText): DiffMatch {
    const prefix: number = TsViewDiff.common(before, after, 0, 0)
    const origin: DiffMatch = DiffMatch.origin
    const first: DiffMatch = prefix === 0 ? origin : origin.append(prefix, prefix, prefix)
    if (prefix === before.length && prefix === after.length) return first
    const center: number = after.length + 1
    const frontier: DiffFrontier = new DiffFrontier(before.length, center, after.length, first)
    for (let distance: number = 1; distance <= before.length + after.length; distance += 1) {
      const match: Option.Option<DiffMatch> = TsViewDiff.advance(before, after, frontier, distance)
      if (Option.isSome(match)) return match.value
    }
    throw DiffSearchFailure.exhausted()
  }

  private static common(
    before: DiffText,
    after: DiffText,
    beforeStart: number,
    afterStart: number,
  ): number {
    const beforeRemaining: number = before.length - beforeStart
    const afterRemaining: number = after.length - afterStart
    const limit: number = beforeRemaining < afterRemaining ? beforeRemaining : afterRemaining
    let count: number = 0
    while (count < limit && before.point(beforeStart + count) === after.point(afterStart + count))
      count += 1
    return count
  }
}
