import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { z } from 'zod'
import { GuidFormat } from '../../../../project/GuidFormat.ts'
import {
  BescriptTypes,
  BescriptNames,
  type RgbColor,
  type ScriptHeader,
  type ScriptParameter,
  VarTypeName,
} from '../vocabulary/Vocabulary.ts'
import { BescriptEscapes } from '../vocabulary/BescriptEscapes.ts'

export enum CodeFileVersion {
  V1 = 'v1',
  V2 = 'v2',
}

/** @anchor bescript-code-file */
export interface CodeFileDocument {
  readonly version: CodeFileVersion
  readonly header: ScriptHeader
  readonly sourceText: string
  readonly layout: CodeFileLayout
}

/** @anchor bescript-code-file */
export interface SourceFieldLocation {
  readonly key: string
  readonly start: number
  readonly end: number
}

/** @anchor bescript-code-file */
export interface CodeFileLayout {
  readonly text: string
  readonly beginStart: number
  readonly beginEnd: number
  readonly linesStart: number
  readonly bodyStart: number
  readonly bodyLine: number
  readonly bodyEnd: number
  readonly fields: readonly SourceFieldLocation[]
  readonly parameters: readonly ParameterSource[]
}

/** @anchor bescript-code-file */
export interface ParameterSource {
  readonly typeStart: number
  readonly typeEnd: number
  readonly nameStart: number
  readonly nameEnd: number
}

interface LineSpan {
  readonly text: string
  readonly start: number
}

/** @anchor bescript-code-file */
enum HeaderKey {
  Name = 'name',
  Comment = 'comment',
  Guid = 'guid',
  Color = 'color',
  Params = 'params',
  Return = 'return',
  Lines = 'lines',
  Debug = 'debug',
  Skip = 'skip',
  Private = 'private',
}

/** @anchor bescript-code-file */
export class CodeFileReader {
  public static readonly terminator: string = 'endcode'
  private static readonly keys: z.ZodEnum<typeof HeaderKey> = z.enum(HeaderKey)

  private readonly lines: readonly LineSpan[]
  private name: Option.Option<string> = Option.none()
  private comment: Option.Option<string> = Option.none()
  private guid: Option.Option<string> = Option.none()
  private color: Option.Option<RgbColor> = Option.none()
  private readonly parameters: ScriptParameter[] = []
  private readonly fields: SourceFieldLocation[] = []
  private readonly parameterSources: ParameterSource[] = []
  private bodyEnd: number = 0
  private paramsSeen: boolean = false
  private parametersOpen: boolean = false
  private returnParameter: Option.Option<ScriptParameter> = Option.none()
  private debug: boolean = false
  private skip: boolean = false
  private isPrivate: boolean = false

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} BEScript 文件只允许 LF 换行。
   */
  private constructor(private readonly source: string) {
    if (source.includes('\r')) {
      throw new Failure('code-file', 'BEScript 文件只允许 LF 换行', {})
    }
    const lines: LineSpan[] = []
    let start: number = 0
    while (start < source.length) {
      const lineBreak: number = source.indexOf('\n', start)
      const end: number = lineBreak < 0 ? source.length : lineBreak
      lines.push({ text: source.slice(start, end), start })
      start = end + 1
    }
    this.lines = lines
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} BEScript 文件格式无效。
   */
  public static read(source: string): CodeFileDocument {
    return new CodeFileReader(source).parse()
  }

  /**
   * @throws {Failure<"code-file", {}>} BEScript 文件格式无效。
   */
  public static readGuid(source: string): Option.Option<string> {
    const reader: CodeFileReader = new CodeFileReader(source)
    const begin: number = reader.beginLine()
    reader.versionAt(begin)
    reader.readHeader(begin + 1)
    return reader.guid
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} BEScript 文件格式无效。
   */
  private parse(): CodeFileDocument {
    const begin: number = this.beginLine()
    const version: CodeFileVersion = this.versionAt(begin)
    const linesHeader: number = this.readHeader(begin + 1)
    const sourceText: string = this.sourceText(linesHeader)
    return {
      version,
      header: this.header(),
      sourceText,
      layout: {
        text: this.source,
        beginStart: this.lineAt(begin).start,
        beginEnd: this.lineAt(begin).start + this.lineAt(begin).text.length,
        linesStart: this.lineAt(linesHeader).start,
        bodyStart: this.lineAt(linesHeader).start + this.lineAt(linesHeader).text.length + 1,
        bodyLine: linesHeader + 1,
        bodyEnd: this.bodyEnd,
        fields: this.fields,
        parameters: this.parameterSources,
      },
    }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} BEScript 文件必须以 begincode 或 begincodeV2 开始，或缺少 begincode 起始行。
   */
  private beginLine(): number {
    for (let index: number = 0; index < this.lines.length; index += 1) {
      const line: LineSpan = this.lineAt(index)
      if (line.text.length === 0) {
        continue
      }
      if (line.text === 'begincode' || line.text === 'begincodeV2') {
        return index
      }
      throw new Failure('code-file', 'BEScript 文件必须以 begincode 或 begincodeV2 开始', {})
    }
    throw new Failure('code-file', 'BEScript 文件缺少 begincode 起始行', {})
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} BEScript 文件版本无法识别。
   */
  private versionAt(index: number): CodeFileVersion {
    const line: LineSpan = this.lineAt(index)
    if (line.text === 'begincodeV2') {
      return CodeFileVersion.V2
    }
    if (line.text === 'begincode') {
      return CodeFileVersion.V1
    }
    throw new Failure('code-file', 'BEScript 文件版本无法识别', {})
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} BEScript 头部存在无法识别的行，或文件缺少 lines: 头。
   */
  private readHeader(start: number): number {
    let index: number = start
    while (index < this.lines.length) {
      const line: LineSpan = this.lineAt(index)
      if (line.text.length === 0) {
        index += 1
        continue
      }
      const key: Option.Option<HeaderKey> = CodeFileReader.headerKey(line.text)
      if (Option.isNone(key)) {
        if (this.parametersOpen) {
          this.appendParameters(line.text, line.start)
          const previous: SourceFieldLocation = Option.getOrThrow(
            Option.fromNullishOr(this.fields.pop()),
          )
          this.fields.push({ ...previous, end: line.start + line.text.length })
          index += 1
          continue
        }
        throw new Failure('code-file', 'BEScript 头部存在无法识别的行', {})
      }
      const value: string = line.text.slice(key.value.length + 1)
      this.parametersOpen = key.value === HeaderKey.Params
      if (key.value === HeaderKey.Lines) {
        this.requireEmpty(value, 'lines')
        return index
      }
      this.apply(key.value, value, line.start + key.value.length + 1)
      this.fields.push({ key: key.value, start: line.start, end: line.start + line.text.length })
      index += 1
    }
    throw new Failure('code-file', 'BEScript 文件缺少 lines: 头', {})
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} endcode 之后不允许再有内容，或文件缺少 endcode。
   */
  private sourceText(linesHeader: number): string {
    const header: LineSpan = this.lineAt(linesHeader)
    const sourceStart: number = header.start + header.text.length + 1
    for (let index: number = this.lines.length - 1; index > linesHeader; index -= 1) {
      const line: LineSpan = this.lineAt(index)
      if (line.text.length === 0) continue
      if (line.text !== CodeFileReader.terminator) {
        throw new Failure('code-file', 'endcode 之后不允许再有内容或文件缺少 endcode', {})
      }
      this.requireTailBlank(index + 1)
      this.bodyEnd = line.start
      return this.source.slice(sourceStart, line.start)
    }
    throw new Failure('code-file', 'BEScript 文件缺少 endcode', {})
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} endcode 之后不允许再有内容。
   */
  private requireTailBlank(start: number): void {
    for (let index: number = start; index < this.lines.length; index += 1) {
      if (this.lineAt(index).text.length !== 0) {
        throw new Failure('code-file', 'endcode 之后不允许再有内容', {})
      }
    }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} BEScript 文件缺少 name。
   */
  private header(): ScriptHeader {
    if (Option.isNone(this.name)) {
      throw new Failure('code-file', 'BEScript 文件缺少 name', {})
    }
    return {
      name: this.name.value,
      comment: this.comment,
      debug: this.debug,
      skip: this.skip,
      isPrivate: this.isPrivate,
      guid: this.guid,
      color: this.color,
      parameters: this.parameters,
      returnParameter: this.returnParameter,
    }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} params 重复，或 lines 头不能作为普通字段重复进入。
   */
  private apply(key: HeaderKey, value: string, valueStart: number): void {
    switch (key) {
      case HeaderKey.Name:
        this.rejectDuplicate(this.name, 'name')
        this.name = Option.some(this.plainName(value, '脚本名'))
        return
      case HeaderKey.Comment:
        this.rejectDuplicate(this.comment, 'comment')
        this.comment = Option.some(BescriptEscapes.decode(value))
        return
      case HeaderKey.Guid:
        this.guid = Option.some(this.guidValue(value))
        return
      case HeaderKey.Color:
        this.color = Option.some(this.colorValue(value))
        return
      case HeaderKey.Params:
        if (this.paramsSeen) {
          throw new Failure('code-file', 'params 重复', {})
        }
        this.paramsSeen = true
        this.appendParameters(value, valueStart)
        return
      case HeaderKey.Return:
        this.rejectDuplicate(this.returnParameter, 'return')
        this.returnParameter = Option.some(this.parameter(value, '返回'))
        return
      case HeaderKey.Debug:
        this.debug = this.flag(value, 'debug')
        return
      case HeaderKey.Skip:
        this.skip = this.flag(value, 'skip')
        return
      case HeaderKey.Private:
        this.isPrivate = this.flag(value, 'private')
        return
      case HeaderKey.Lines:
        throw new Failure('code-file', 'lines 头不能作为普通字段重复进入', {})
    }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", { label: string; }>} 字段重复。
   */
  private rejectDuplicate<Value>(current: Option.Option<Value>, label: string): void {
    if (Option.isSome(current)) {
      throw new Failure('code-file', label + ' 重复', { label })
    }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} 参数必须是“类型 名称”。
   */
  private appendParameters(value: string, valueStart: number): void {
    let start: number = valueStart
    for (const segment of value.split(',')) {
      if (segment.length !== 0) {
        this.parameters.push(this.parameter(segment, '参数'))
        const offsets: number[] = []
        let offset: number = start
        for (const word of segment.split(' ')) {
          if (word.length !== 0) offsets.push(offset)
          offset += word.length + 1
        }
        const parameter: ScriptParameter = Option.getOrThrow(
          Option.fromNullishOr(this.parameters.at(-1)),
        )
        const typeStart: number = Option.getOrThrow(Option.fromNullishOr(offsets[0]))
        const nameStart: number = Option.getOrThrow(Option.fromNullishOr(offsets[1]))
        this.parameterSources.push({
          typeStart,
          typeEnd: typeStart + parameter.typeName.length,
          nameStart,
          nameEnd: nameStart + parameter.name.length,
        })
      }
      start += segment.length + 1
    }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", { label: string; }>} 必须是“类型 名称”。
   */
  private parameter(value: string, label: string): ScriptParameter {
    const words: readonly string[] = CodeFileReader.words(value)
    const typeName: Option.Option<string> = Option.fromNullishOr(words[0])
    const name: Option.Option<string> = Option.fromNullishOr(words[1])
    if (words.length !== 2 || Option.isNone(typeName) || Option.isNone(name)) {
      throw new Failure('code-file', label + ' 必须是“类型 名称”', { label })
    }
    const parsed: VarTypeName = BescriptTypes.varType.parse(typeName.value)
    return { typeName: parsed, name: this.plainName(name.value, label + '名') }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", { label: string; }>} 为空或包含保留前缀、需要转义的字符。
   */
  private plainName(value: string, label: string): string {
    if (value.length === 0 || BescriptNames.rejectsName(value)) {
      throw new Failure('code-file', label + ' 为空或包含保留前缀、需要转义的字符', { label })
    }
    return value
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} guid 重复，或 guid 必须是 32 位小写十六进制。
   */
  private guidValue(value: string): string {
    if (Option.isSome(this.guid)) {
      throw new Failure('code-file', 'guid 重复', {})
    }
    if (!GuidFormat.validate(value)) {
      throw new Failure('code-file', 'guid 必须是 32 位小写十六进制', {})
    }
    return value
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} color 重复，或 color 必须是红,绿,蓝三个整数。
   */
  private colorValue(value: string): RgbColor {
    if (Option.isSome(this.color)) {
      throw new Failure('code-file', 'color 重复', {})
    }
    const parts: readonly string[] = value.split(',')
    if (parts.length !== 3) {
      throw new Failure('code-file', 'color 必须是红,绿,蓝三个整数', {})
    }
    return {
      red: this.channel(this.partAt(parts, 0)),
      green: this.channel(this.partAt(parts, 1)),
      blue: this.channel(this.partAt(parts, 2)),
    }
  }

  /**
   * @anchor bescript-code-file
   * @format-exempt bescript-scalar-text
   */
  private channel(text: string): number {
    return z
      .string()
      .regex(/^[0-9]{1,3}$/u)
      .transform((value: string): number => Number(value))
      .pipe(z.number().int().min(0).max(255))
      .parse(text)
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", { label: string; }>} 标志的值必须是 1。
   */
  private flag(value: string, label: string): boolean {
    this.requireEmptyFlag(label)
    if (value !== '1') {
      throw new Failure('code-file', label + ' 的值必须是 1', { label })
    }
    return true
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", { label: string; }>} 标志重复。
   */
  private requireEmptyFlag(label: string): void {
    if (
      (label === 'debug' && this.debug) ||
      (label === 'skip' && this.skip) ||
      (label === 'private' && this.isPrivate)
    ) {
      throw new Failure('code-file', label + ' 重复', { label })
    }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", { label: string; }>} 不允许携带值。
   */
  private requireEmpty(value: string, label: string): void {
    if (value.length !== 0) {
      throw new Failure('code-file', label + ' 不允许携带值', { label })
    }
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} BEScript 行号超出文件。
   */
  private lineAt(index: number): LineSpan {
    const line: Option.Option<LineSpan> = Option.fromNullishOr(this.lines[index])
    if (Option.isNone(line)) {
      throw new Failure('code-file', 'BEScript 行号超出文件', {})
    }
    return line.value
  }

  /**
   * @anchor bescript-code-file
   * @throws {Failure<"code-file", {}>} 颜色通道缺失。
   */
  private partAt(parts: readonly string[], index: number): string {
    const part: Option.Option<string> = Option.fromNullishOr(parts[index])
    if (Option.isNone(part)) {
      throw new Failure('code-file', '颜色通道缺失', {})
    }
    return part.value
  }

  /** @anchor bescript-code-file */
  private static headerKey(line: string): Option.Option<HeaderKey> {
    const end: number = line.indexOf(':')
    if (end < 0) return Option.none()
    const key: z.ZodSafeParseResult<HeaderKey> = CodeFileReader.keys.safeParse(line.slice(0, end))
    return key.success ? Option.some(key.data) : Option.none()
  }

  /** @anchor bescript-code-file */
  private static words(value: string): readonly string[] {
    return value.split(' ').filter((word: string): boolean => word.length > 0)
  }
}
