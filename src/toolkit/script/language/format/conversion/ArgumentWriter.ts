import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import type { CallArgument } from '../local_ast/LocalAst.ts'
import { BodyFieldKey, type NodeSource, type SourceField } from '../local_ast/SourceLayout.ts'
import { CallText } from './CallText.ts'
import { SourceWriter } from './SourceWriter.ts'

/** @anchor bescript-argument-output */
export class ArgumentWriter {
  private readonly used: Set<number> = new Set()
  private readonly fields: ReadonlyMap<string, SourceField>

  /** @anchor bescript-argument-output */
  // jscpd:ignore-start 参数写出按字段键索引并逐项还原；正文写出按节点来源编号索引。
  public constructor(private readonly source: NodeSource) {
    this.fields = new Map(
      source.fields.map((field: SourceField): [string, SourceField] => [field.key, field]),
    )
  }

  /** @anchor bescript-argument-output */
  public write(argumentsList: readonly CallArgument[]): string {
    return argumentsList
      .map(
        /**
         * @anchor bescript-argument-output
         * @throws {Failure<"argument-writer", {}>} 同一参数来源不能重复使用；新增参数必须使用 None。
         * @throws {Failure<"source-writer", {}>} 来源字段区间重叠或越界。
         * @throws {Failure<"call-text", {}>} 参数文本无法还原。
         */
        (argument: CallArgument): string => this.argument(argument),
      )
      .join(':')
  }
  // jscpd:ignore-end

  /**
   * @anchor bescript-argument-output
   * @fallback 参数 sourceRef=None 是显式新增参数，使用固定参数格式，不继承不存在的原文。
   * @throws {Failure<"argument-writer", {}>} 同一参数来源不能重复使用；新增参数必须使用 None。
   * @throws {Failure<"source-writer", {}>} 来源字段区间重叠或越界。
   * @throws {Failure<"call-text", {}>} 参数文本无法还原。
   */
  private argument(argument: CallArgument): string {
    if (Option.isNone(argument.sourceRef)) return CallText.argument(argument)
    const index: number = argument.sourceRef.value
    if (this.used.has(index))
      throw new Failure('argument-writer', '同一参数来源不能重复使用；新增参数必须使用 None', {})
    this.used.add(index)
    const type: SourceField = Option.getOrThrow(
      Option.fromNullishOr(this.fields.get(BodyFieldKey.argumentType(index))),
    )
    const value: SourceField = Option.getOrThrow(
      Option.fromNullishOr(this.fields.get(BodyFieldKey.argumentValue(index))),
    )
    const start: number =
      index === 0
        ? Option.getOrThrow(Option.fromNullishOr(this.fields.get(BodyFieldKey.arguments))).start
        : Option.getOrThrow(
            Option.fromNullishOr(this.fields.get(BodyFieldKey.argumentValue(index - 1))),
          ).end + 1
    const fields: SourceField[] = [type, value].map((field: SourceField): SourceField => ({
      ...field,
      start: field.start - start,
      end: field.end - start,
    }))
    return SourceWriter.rewrite(
      this.source.command.slice(start, value.end),
      fields,
      new Map([
        [type.key, argument.typeName],
        [value.key, CallText.value(argument)],
      ]),
    )
  }
}
