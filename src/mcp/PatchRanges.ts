import { Option } from 'effect'
import { TextNormalization } from '@quillkit/host/text-normalization'

export class PatchRange {
  private readonly first: number
  public readonly end: number

  public constructor(start: number, end: number) {
    this.first = start
    this.end = end
  }

  public get start(): number {
    return this.first
  }
}

interface SourceOffsets {
  original(offset: number): number
}

class IdentityOffsets implements SourceOffsets {
  private constructor() {}
  public static readonly instance: IdentityOffsets = new IdentityOffsets()

  public original(offset: number): number {
    return offset
  }
}

class ProjectedText implements SourceOffsets {
  public readonly text: string
  private readonly boundaries: DataView

  public constructor(text: string, boundaries: DataView) {
    this.text = text
    this.boundaries = boundaries
  }

  public original(offset: number): number {
    return this.boundaries.getInt32(offset * 4, true)
  }
}

/** @anchor patch-matching-contract */
export class PatchRanges {
  private static readonly hexDigits: string = '0123456789ABCDEF'

  private constructor() {}

  /**
   * @fallback 单点精确零命中后依次校正换行、行首缩进和双向 Unicode 转义。
   * @not-escape Unicode 拼写只用于搜索投影，不编码 TS 或 BES。
   */
  public static match(
    text: string,
    needle: string,
    replaceAll: boolean,
    exact: boolean = false,
  ): PatchRange[] {
    if (exact) return PatchRanges.find(text, needle, IdentityOffsets.instance)
    if (!replaceAll) {
      const exact: PatchRange[] = PatchRanges.find(text, needle, IdentityOffsets.instance)
      if (exact.length > 0) return exact
    }

    const normalized: string = TextNormalization.lf(needle)
    const projected: ProjectedText = PatchRanges.project(text, false)
    const lineMatches: PatchRange[] = PatchRanges.find(projected.text, normalized, projected)
    if (lineMatches.length > 0 || replaceAll) return lineMatches

    const unindented: ProjectedText = PatchRanges.project(text, true)
    const indentMatches: PatchRange[] = PatchRanges.find(
      unindented.text,
      PatchRanges.project(normalized, true).text,
      unindented,
    )
    if (indentMatches.length > 0) return indentMatches.length === 1 ? indentMatches : []

    const decoded: string = PatchRanges.decodeEscapes(normalized)
    const encoded: string = PatchRanges.encodeEscapes(normalized)
    const decodedMatches: PatchRange[] =
      decoded === normalized ? [] : PatchRanges.find(projected.text, decoded, projected)
    const encodedMatches: PatchRange[] =
      encoded === normalized || encoded === decoded
        ? []
        : PatchRanges.find(projected.text, encoded, projected)
    if (decodedMatches.length + encodedMatches.length !== 1) return []
    return decodedMatches.length === 1 ? decodedMatches : encodedMatches
  }

  private static find(text: string, needle: string, offsets: SourceOffsets): PatchRange[] {
    const matches: PatchRange[] = []
    if (needle.length === 0) return matches
    for (
      let start: number = text.indexOf(needle);
      start >= 0;
      start = text.indexOf(needle, start + 1)
    )
      matches.push(new PatchRange(offsets.original(start), offsets.original(start + needle.length)))
    return matches
  }

  /** @not-escape 将字面 Unicode 搜索串投影到原文位置，不解析或改写程序。 */
  private static decodeEscapes(text: string): string {
    const parts: string[] = []
    for (let offset: number = 0; offset < text.length; offset += 1) {
      if (text.startsWith('\\\\', offset)) {
        parts.push('\\\\')
        offset += 1
        continue
      }
      if (text.startsWith('\\u', offset) && offset + 6 <= text.length) {
        const decoded: Option.Option<number> = PatchRanges.decodeHexCodeUnit(text, offset + 2)
        if (Option.isSome(decoded)) {
          parts.push(String.fromCodePoint(decoded.value))
          offset += 5
          continue
        }
      }
      parts.push(text.charAt(offset))
    }
    return parts.join('')
  }

  /** @not-escape 匹配字面 Unicode 搜索串的四位十六进制内容。 */
  private static decodeHexCodeUnit(text: string, start: number): Option.Option<number> {
    let value: number = 0
    for (let offset: number = start; offset < start + 4; offset += 1) {
      const unit: string = text.charAt(offset)
      const digit: number = PatchRanges.hexDigits.indexOf(unit)
      if (digit >= 0) {
        value = value * 16 + digit
        continue
      }
      const lowerDigit: number = 'abcdef'.indexOf(unit)
      if (lowerDigit < 0) return Option.none()
      value = value * 16 + lowerDigit + 10
    }
    return Option.some(value)
  }

  /** @not-escape 生成旧版 Unicode 转义的字面搜索变体。 */
  private static encodeEscapes(text: string): string {
    const parts: string[] = []
    for (let offset: number = 0; offset < text.length; offset += 1) {
      const unit: string = text.charAt(offset)
      const value: number = text.charCodeAt(offset)
      if (value > 0x7f) {
        // eslint-disable-next-line no-restricted-properties -- 旧版匹配要求每个 UTF-16 单元使用大写十六进制。
        parts.push('\\u' + value.toString(16).toUpperCase().padStart(4, '0'))
      } else {
        parts.push(unit)
      }
    }
    return parts.join('')
  }

  private static project(text: string, stripIndent: boolean): ProjectedText {
    const boundaries: DataView = new DataView(new ArrayBuffer((text.length + 1) * 4))
    const parts: string[] = []
    let lineStart: boolean = true
    for (let offset: number = 0; offset < text.length; offset += 1) {
      const unit: string = text.charAt(offset)
      if (stripIndent && lineStart && (unit === ' ' || unit === '\t')) continue
      lineStart = unit === '\r' || unit === '\n'
      if (unit === '\r' && text.charAt(offset + 1) === '\n') offset += 1
      parts.push(lineStart ? '\n' : unit)
      boundaries.setInt32(parts.length * 4, offset + 1, true)
    }
    return new ProjectedText(parts.join(''), boundaries)
  }
}
