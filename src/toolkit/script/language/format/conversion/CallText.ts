import { Failure } from '../../../../foundation/failures/Failure.ts'
import { StatementKind } from '../local_ast/LocalAst.ts'
import { CallKind } from '../local_ast/LocalAst.ts'
import { CanvasText } from '../../../../canvas/CanvasText.ts'
import { Option } from 'effect'
import { BodyFieldKey, BodySignatureField } from '../local_ast/SourceLayout.ts'
import { BescriptEscapes } from '../vocabulary/BescriptEscapes.ts'
import { BescriptVocabulary } from '../vocabulary/Vocabulary.ts'
import type { CallSignature, LocalAstNode, CallArgument } from '../local_ast/LocalAst.ts'

/** @anchor bescript-call-output */
export class CallText {
  private constructor() {}

  /** @anchor bescript-call-output */
  public static signature(call: CallSignature): readonly string[] {
    if (call.kind === CallKind.Function || call.kind === CallKind.ToolFunction)
      return [call.functionName]
    const requireReceiverField: (value: Option.Option<string>, field: string) => string = (
      value: Option.Option<string>,
      field: string,
    ): string =>
      Option.getOrThrowWith(
        value,
        (): Error =>
          new Failure(
            'call-text',
            '调用缺少接收者' + field + ': ' + call.kind + ' ' + call.functionName,
            {
              kind: call.kind,
              functionName: call.functionName,
            },
          ),
      )
    const owner: string = requireReceiverField(call.ownerName, '名称')
    const type: string = requireReceiverField(call.ownerType, '类型')
    if (call.kind === CallKind.DeviceFunction) return [owner, type, call.functionName]
    return [type, (call.ownerNameIsAlias ? '/' : '') + owner, call.functionName]
  }

  /**
   * @anchor bescript-call-output
   * @fallback 无返回绑定时仅依据显式 discardsReturn 决定等号，未丢弃时不生成返回前缀。
   */
  public static returned(call: CallSignature): string {
    if (Option.isSome(call.returnVariable)) {
      return call.returnVariable.value.typeName + ' ' + call.returnVariable.value.name + '='
    }
    return call.discardsReturn ? '=' : ''
  }

  /**
   * @anchor bescript-call-output
   * @throws {Failure<"call-text", {}>} 内联 Canvas 缺少结束标记。
   */
  public static value(argument: CallArgument): string {
    if (argument.typeName === 'Canvas' && argument.decodedText.startsWith(CanvasText.hjsonPrefix)) {
      if (!argument.decodedText.endsWith(CanvasText.wrapper))
        throw new Failure('call-text', '内联 Canvas 缺少结束标记', {})
      return (
        CanvasText.wrapper +
        argument.decodedText
          .slice(CanvasText.wrapper.length, -CanvasText.wrapper.length)
          .split('\n')
          .map((line: string): string => BescriptVocabulary.encode(line))
          .join('\n') +
        CanvasText.wrapper
      )
    }
    return BescriptVocabulary.encode(argument.decodedText)
  }

  /** @anchor bescript-call-output */
  public static arguments(call: CallSignature): string {
    return call.arguments.map(CallText.argument).join(':')
  }

  /**
   * @anchor bescript-call-output
   * @throws {Failure<"call-text", {}>} 内联 Canvas 缺少结束标记。
   */
  public static argument(this: void, argument: CallArgument): string {
    return argument.typeName + ' ' + CallText.value(argument)
  }

  /** @anchor bescript-call-output */
  public static call(call: CallSignature): string {
    return (
      CallText.returned(call) +
      call.kind +
      ' ' +
      CallText.signature(call).join('.') +
      '(' +
      CallText.arguments(call) +
      ')'
    )
  }

  /** @anchor bescript-call-output */
  public static wrapper(node: LocalAstNode): string {
    if (node.kind === StatementKind.If || node.kind === StatementKind.While) return node.kind + '{'
    if (node.kind === StatementKind.Async || node.kind === StatementKind.Delay)
      return node.kind + ' '
    return ''
  }

  /** @anchor bescript-call-output */
  public static command(node: LocalAstNode): string {
    if (node.kind === StatementKind.Comment || node.kind === StatementKind.Skip) return node.text
    return CallText.wrapper(node) + CallText.call(Option.getOrThrow(node.call))
  }

  public static commentField(node: LocalAstNode): string {
    return node.kind === StatementKind.Comment
      ? BescriptVocabulary.encode(BescriptEscapes.decode(node.text))
      : node.text
  }

  /**
   * @anchor bescript-call-output
   * @fallback 注释语句没有调用，以注释正文为唯一编辑内容，不合成调用。
   */
  public static fields(node: LocalAstNode): ReadonlyMap<string, string> {
    const fields: Map<string, string> = new Map([[BodyFieldKey.wrapper, CallText.wrapper(node)]])
    if (Option.isNone(node.call)) {
      fields.set(BodyFieldKey.comment, CallText.commentField(node))
      return fields
    }
    const call: CallSignature = node.call.value
    fields.set(BodyFieldKey.returned, CallText.returned(call))
    fields.set(BodyFieldKey.kind, call.kind)
    fields.set(BodySignatureField.key, CallText.signature(call).join('.'))
    if (Option.isSome(call.returnVariable)) {
      fields.set(BodyFieldKey.returnType, call.returnVariable.value.typeName)
      fields.set(BodyFieldKey.returnName, call.returnVariable.value.name)
    }
    fields.set(BodyFieldKey.arguments, CallText.arguments(call))
    CallText.signature(call).forEach((part: string, index: number): void => {
      fields.set(BodySignatureField.part(index), part)
    })
    call.arguments.forEach(
      /**
       * @anchor bescript-call-output
       * @throws {Failure<"call-text", {}>} 内联 Canvas 缺少结束标记。
       */
      (argument: CallArgument, index: number): void => {
        fields.set(BodyFieldKey.argumentType(index), argument.typeName)
        fields.set(BodyFieldKey.argumentValue(index), CallText.value(argument))
      },
    )
    return fields
  }
}
