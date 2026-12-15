import type { CodeFileLayout, ParameterSource, SourceFieldLocation } from '../code_file/CodeFile.ts'
import { Option } from 'effect'
import { z } from 'zod'
import { BescriptSchema } from '../vocabulary/Vocabulary.ts'

/** @anchor bescript-source-layout */
export class BodyFieldKey {
  public static readonly wrapper: string = 'wrapper'
  public static readonly comment: string = 'comment'
  public static readonly returned: string = 'return'
  public static readonly kind: string = 'kind'
  public static readonly returnType: string = 'returnType'
  public static readonly returnName: string = 'returnName'
  public static readonly arguments: string = 'arguments'
  private static readonly typePrefix: string = 'type'
  private static readonly valuePrefix: string = 'value'

  private constructor() {}

  public static argumentType(index: number): string {
    return BodyFieldKey.typePrefix + String(index)
  }

  public static argumentValue(index: number): string {
    return BodyFieldKey.valuePrefix + String(index)
  }

  public static isArgumentPart(key: string): boolean {
    return key.startsWith(BodyFieldKey.typePrefix) || key.startsWith(BodyFieldKey.valuePrefix)
  }
}

/** @anchor bescript-source-layout */
export class BodySignatureField {
  public static readonly key: string = 'signature'

  private constructor() {}

  public static part(index: number): string {
    return BodySignatureField.key + String(index)
  }

  public static isPart(key: string): boolean {
    return key !== BodySignatureField.key && key.startsWith(BodySignatureField.key)
  }
}

/** @anchor bescript-source-layout */
export interface SourceField extends SourceFieldLocation {
  readonly value: string
}

/** @anchor bescript-source-layout */
export interface SourceRange {
  readonly start: number
  readonly end: number
  readonly startLine: number
  readonly endLine: number
}

/** @anchor bescript-source-layout */
export interface NodeSourceCoordinates {
  readonly openingRange: SourceRange
  readonly closingRange: Option.Option<SourceRange>
  readonly id: number
}

/** @anchor bescript-source-layout */
export interface NodeSource extends NodeSourceCoordinates {
  readonly leading: string
  readonly prefix: string
  readonly numberPrefix: string
  readonly depth: number
  readonly disabled: boolean
  readonly disabledStart: number
  readonly command: string
  readonly suffix: string
  readonly fields: readonly SourceField[]
  readonly callKind: string
  readonly argumentCount: number
  readonly hasReturn: boolean
  readonly close: Option.Option<string>
  readonly closePrefixLength: number
  readonly closeNumberPrefix: string
  readonly closeDisabled: boolean
  readonly tail: string
}

/** @anchor bescript-source-layout */
export interface ScriptSource {
  readonly fingerprint: string
  readonly file: CodeFileLayout
  readonly headers: readonly SourceField[]
  readonly nodes: readonly NodeSource[]
  readonly tail: string
}

interface SourceFieldValidators {
  readonly key: z.ZodString
  readonly start: z.ZodType<number>
  readonly end: z.ZodType<number>
}

/** @anchor bescript-source-layout */
export class SourceLayoutSchema {
  private static readonly offset: z.ZodType<number> = z.number().int().min(0)
  private static readonly line: z.ZodType<number> = z.number().int().min(1)

  private static readonly fieldLocation: SourceFieldValidators = {
    key: z.string(),
    start: SourceLayoutSchema.offset,
    end: SourceLayoutSchema.offset,
  }

  // jscpd:ignore-start — 字段、参数、文件和节点区间各有独立的布局契约，位置约束已共用。
  private static readonly header: z.ZodType<SourceFieldLocation> = z.strictObject({
    ...SourceLayoutSchema.fieldLocation,
  })

  private static readonly field: z.ZodType<SourceField> = z.strictObject({
    ...SourceLayoutSchema.fieldLocation,
    value: z.string(),
  })

  private static readonly parameter: z.ZodType<ParameterSource> = z.strictObject({
    typeStart: SourceLayoutSchema.offset,
    typeEnd: SourceLayoutSchema.offset,
    nameStart: SourceLayoutSchema.offset,
    nameEnd: SourceLayoutSchema.offset,
  })

  private static readonly file: z.ZodType<CodeFileLayout> = z.strictObject({
    text: z.string(),
    beginStart: SourceLayoutSchema.offset,
    beginEnd: SourceLayoutSchema.offset,
    linesStart: SourceLayoutSchema.offset,
    bodyStart: SourceLayoutSchema.offset,
    bodyLine: SourceLayoutSchema.line,
    bodyEnd: SourceLayoutSchema.offset,
    fields: z.array(SourceLayoutSchema.header),
    parameters: z.array(SourceLayoutSchema.parameter),
  })

  private static readonly range: z.ZodType<SourceRange> = z.strictObject({
    start: SourceLayoutSchema.offset,
    end: SourceLayoutSchema.offset,
    startLine: SourceLayoutSchema.line,
    endLine: SourceLayoutSchema.line,
  })

  private static readonly node: z.ZodType<NodeSource> = z.strictObject({
    openingRange: SourceLayoutSchema.range,
    closingRange: BescriptSchema.option(SourceLayoutSchema.range),
    id: z.number().int().min(0),
    leading: z.string(),
    prefix: z.string(),
    numberPrefix: z.string(),
    depth: z.number().int().min(0),
    disabled: z.boolean(),
    disabledStart: SourceLayoutSchema.offset,
    command: z.string(),
    suffix: z.string(),
    fields: z.array(SourceLayoutSchema.field),
    callKind: z.string(),
    argumentCount: z.number().int().min(0),
    hasReturn: z.boolean(),
    close: BescriptSchema.option(z.string()),
    closePrefixLength: z.number().int().min(0),
    closeNumberPrefix: z.string(),
    closeDisabled: z.boolean(),
    tail: z.string(),
  })
  // jscpd:ignore-end

  public static readonly source: z.ZodType<ScriptSource> = z
    .strictObject({
      fingerprint: z.string(),
      file: SourceLayoutSchema.file,
      headers: z.array(SourceLayoutSchema.field),
      nodes: z.array(SourceLayoutSchema.node),
      tail: z.string(),
    })
    .superRefine((source: ScriptSource, context: z.RefinementCtx<ScriptSource>): void => {
      SourceLayoutSchema.check(source, context)
    })

  private constructor() {}

  /** @anchor bescript-source-layout */
  private static check(source: ScriptSource, context: z.RefinementCtx<ScriptSource>): void {
    const file: CodeFileLayout = source.file
    SourceLayoutSchema.checkFile(file, context)
    SourceLayoutSchema.checkHeaders(source, context)
    const ids: Set<number> = new Set()
    for (const node of source.nodes) {
      if (ids.has(node.id)) context.addIssue({ code: 'custom', message: '节点来源 ID 重复' })
      ids.add(node.id)
      SourceLayoutSchema.checkNode(node, file, context)
    }
  }

  /** @anchor bescript-source-layout */
  private static checkFile(file: CodeFileLayout, context: z.RefinementCtx<ScriptSource>): void {
    if (!(
      file.beginStart <= file.beginEnd &&
      file.beginEnd <= file.linesStart &&
      file.linesStart <= file.bodyStart &&
      file.bodyStart <= file.bodyEnd &&
      file.bodyEnd <= file.text.length
    ))
      context.addIssue({ code: 'custom', message: '文件来源区间无效' })
    for (const parameter of file.parameters) {
      if (!(
        parameter.typeStart < parameter.typeEnd &&
        parameter.typeEnd < parameter.nameStart &&
        parameter.nameStart < parameter.nameEnd &&
        parameter.nameEnd <= file.linesStart
      ))
        context.addIssue({ code: 'custom', message: '头部参数来源区间无效' })
    }
  }

  /** @anchor bescript-source-layout */
  private static checkHeaders(source: ScriptSource, context: z.RefinementCtx<ScriptSource>): void {
    const file: CodeFileLayout = source.file
    if (source.headers.length !== file.fields.length)
      context.addIssue({ code: 'custom', message: '头部字段与读取来源数量不一致' })
    const headerKeys: Set<string> = new Set()
    for (const [index, field] of source.headers.entries()) {
      const original: Option.Option<SourceFieldLocation> = Option.fromNullishOr(
        file.fields.at(index),
      )
      if (
        Option.isNone(original) ||
        original.value.key !== field.key ||
        original.value.start !== field.start ||
        original.value.end !== field.end
      )
        context.addIssue({ code: 'custom', message: '头部字段与读取来源关联不一致' })
      if (headerKeys.has(field.key))
        context.addIssue({ code: 'custom', message: '头部来源字段重复' })
      headerKeys.add(field.key)
      if (field.start < file.beginEnd || field.start > field.end || field.end > file.linesStart)
        context.addIssue({ code: 'custom', message: '头部来源区间无效' })
    }
    if (!headerKeys.has('name')) context.addIssue({ code: 'custom', message: '来源缺少 name 头部' })
  }

  /** @anchor bescript-source-layout */
  private static checkNode(
    node: NodeSource,
    file: CodeFileLayout,
    context: z.RefinementCtx<ScriptSource>,
  ): void {
    const ranges: readonly SourceRange[] = [node.openingRange, ...Option.toArray(node.closingRange)]
    for (const range of ranges)
      if (
        range.start < file.bodyStart ||
        range.start >= range.end ||
        range.end > file.bodyEnd ||
        range.startLine <= file.bodyLine ||
        range.endLine < range.startLine
      )
        context.addIssue({ code: 'custom', message: '语句来源区间无效' })
    if (
      Option.isSome(node.close) !== Option.isSome(node.closingRange) ||
      (Option.isSome(node.closingRange) && node.openingRange.end > node.closingRange.value.start)
    )
      context.addIssue({ code: 'custom', message: '块尾来源区间无效' })
    const expected: Set<string> = SourceLayoutSchema.expectedFields(node)
    for (const field of node.fields) {
      if (!expected.delete(field.key))
        context.addIssue({ code: 'custom', message: '节点来源字段未知或重复: ' + field.key })
      if (field.start > field.end || field.end > node.command.length)
        context.addIssue({ code: 'custom', message: '节点来源字段区间无效' })
    }
    if (expected.size !== 0)
      context.addIssue({ code: 'custom', message: '节点来源字段缺失: ' + [...expected].join(',') })
    if (node.disabledStart > node.prefix.length)
      context.addIssue({ code: 'custom', message: '禁用前缀来源位置无效' })
    if (Option.isSome(node.close) && node.closePrefixLength > node.close.value.length)
      context.addIssue({ code: 'custom', message: '块尾来源前缀长度无效' })
  }

  /** @anchor bescript-source-layout */
  private static expectedFields(node: NodeSource): Set<string> {
    const expected: Set<string> = new Set()
    if (node.callKind === '') {
      expected.add(BodyFieldKey.comment)
    } else {
      for (const key of [
        BodyFieldKey.wrapper,
        BodyFieldKey.returned,
        BodyFieldKey.kind,
        BodySignatureField.key,
        BodyFieldKey.arguments,
      ])
        expected.add(key)
      const count: number = node.callKind === 'fun' || node.callKind === 'toolf' ? 1 : 3
      for (let index: number = 0; index < count; index += 1)
        expected.add(BodySignatureField.part(index))
      if (node.hasReturn) {
        expected.add(BodyFieldKey.returnType)
        expected.add(BodyFieldKey.returnName)
      }
      for (let index: number = 0; index < node.argumentCount; index += 1) {
        expected.add(BodyFieldKey.argumentType(index))
        expected.add(BodyFieldKey.argumentValue(index))
      }
    }
    return expected
  }
}
