import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { z, type ZodSafeParseResult } from 'zod'
import type { CstNode, IToken } from 'chevrotain'
import {
  LocalAstSchema,
  type CallArgument,
  CallKind,
  type CallSignature,
} from '../local_ast/LocalAst.ts'
import { BodyFieldKey, BodySignatureField, type SourceField } from '../local_ast/SourceLayout.ts'
import { BescriptEscapes } from '../vocabulary/BescriptEscapes.ts'
import { BescriptTypes, BescriptNames, type ScriptParameter } from '../vocabulary/Vocabulary.ts'
import { SyntaxTree, TokenOffsets } from './SyntaxTree.ts'
import { CallText } from './CallText.ts'

/** @anchor bescript-call-projection */
export interface ProjectedCall {
  readonly call: CallSignature
  readonly fields: readonly SourceField[]
  readonly start: number
  readonly end: number
}

interface CallOwnership {
  readonly ownerType: Option.Option<string>
  readonly ownerName: Option.Option<string>
  readonly ownerNameIsAlias: boolean
}

/** @anchor bescript-call-projection */
export class CallProjection {
  private constructor() {}

  /**
   * @anchor bescript-call-projection
   * @fallback 无返回声明时，起点按文法属于丢弃返回的等号或调用种类 token。
   * @fallback 等号缺席时起点为调用种类，不添加返回前缀。
   * @throws {Failure<"call-projection", {}>} 属主调用签名必须包含属主、类型和方法。
   */
  public static project(tree: CstNode, text: string): ProjectedCall {
    const kindToken: IToken = SyntaxTree.token(tree, 'CallKind')
    const kind: CallKind = LocalAstSchema.callKind.parse(kindToken.image)
    const signature: readonly IToken[] = SyntaxTree.tokens(
      SyntaxTree.node(tree, 'signature'),
      'Word',
    )
    const names: readonly string[] = signature.map((token: IToken): string => token.image)
    const owned: boolean =
      kind === CallKind.VariableFunction ||
      kind === CallKind.Action ||
      kind === CallKind.DeviceFunction
    if (owned && names.length < 3)
      throw new Failure('call-projection', '属主调用签名必须包含属主、类型和方法', {})
    const ownership: CallOwnership = CallProjection.ownership(kind, names, owned)
    const argumentsList: readonly CstNode[] = SyntaxTree.nodes(tree, 'argument')
    const call: CallSignature = {
      kind,
      functionName: owned ? names.slice(2).join('.') : names.join('.'),
      ...ownership,
      arguments: argumentsList.map(
        /**
         * @anchor bescript-call-projection
         * @throws {Failure<"call-projection", {}>} 变量参数名无效。
         */
        (argument: CstNode, index: number): CallArgument =>
          CallProjection.argument(argument, text, index),
      ),
      returnVariable: CallProjection.returned(tree),
      discardsReturn:
        SyntaxTree.tokens(tree, 'Assign').length !== 0 &&
        SyntaxTree.tokens(tree, 'returnType').length === 0,
    }
    const first: Option.Option<IToken> = Option.fromNullishOr(
      SyntaxTree.tokens(tree, 'returnType')[0],
    )
    const assign: Option.Option<IToken> = Option.fromNullishOr(SyntaxTree.tokens(tree, 'Assign')[0])
    const start: number = Option.isSome(first)
      ? first.value.startOffset
      : Option.isSome(assign)
        ? assign.value.startOffset
        : kindToken.startOffset
    const fields: SourceField[] = [
      {
        key: BodyFieldKey.returned,
        start,
        end: kindToken.startOffset,
        value: CallText.returned(call),
      },
      {
        key: BodyFieldKey.kind,
        start: kindToken.startOffset,
        end: TokenOffsets.end(kindToken),
        value: kind,
      },
    ]
    fields.push({
      key: BodySignatureField.key,
      start: Option.getOrThrow(Option.fromNullishOr(signature[0])).startOffset,
      end: TokenOffsets.end(Option.getOrThrow(Option.fromNullishOr(signature.at(-1)))),
      value: CallText.signature(call).join('.'),
    })
    if (Option.isSome(first)) {
      const returned: ScriptParameter = Option.getOrThrow(call.returnVariable)
      const name: IToken = SyntaxTree.token(tree, 'returnName')
      fields.push({
        key: BodyFieldKey.returnType,
        start: first.value.startOffset,
        end: TokenOffsets.end(first.value),
        value: returned.typeName,
      })
      fields.push({
        key: BodyFieldKey.returnName,
        start: name.startOffset,
        end: TokenOffsets.end(name),
        value: returned.name,
      })
    }
    if (owned) {
      const parts: readonly string[] = CallText.signature(call)
      signature.slice(0, 3).forEach((token: IToken, index: number): void => {
        fields.push({
          key: BodySignatureField.part(index),
          start: token.startOffset,
          end:
            index === 2
              ? TokenOffsets.end(Option.getOrThrow(Option.fromNullishOr(signature.at(-1))))
              : TokenOffsets.end(token),
          value: Option.getOrThrow(Option.fromNullishOr(parts[index])),
        })
      })
    } else {
      fields.push({
        key: BodySignatureField.part(0),
        start: Option.getOrThrow(Option.fromNullishOr(signature[0])).startOffset,
        end: TokenOffsets.end(Option.getOrThrow(Option.fromNullishOr(signature.at(-1)))),
        value: call.functionName,
      })
    }
    argumentsList.forEach(
      /**
       * @anchor bescript-call-projection
       * @throws {Failure<"call-text", {}>} 内联 Canvas 缺少结束标记。
       */
      (argument: CstNode, index: number): void => {
        const head: IToken = SyntaxTree.token(argument, 'ArgumentHead')
        const parsed: CallArgument = Option.getOrThrow(Option.fromNullishOr(call.arguments[index]))
        fields.push({
          key: BodyFieldKey.argumentType(index),
          start: head.startOffset,
          end: TokenOffsets.end(head) - 1,
          value: parsed.typeName,
        })
        fields.push({
          key: BodyFieldKey.argumentValue(index),
          start: TokenOffsets.end(head),
          end: CallProjection.argumentEnd(argument),
          value: CallText.value(parsed),
        })
      },
    )
    fields.push({
      key: BodyFieldKey.arguments,
      start: TokenOffsets.end(SyntaxTree.token(tree, 'Open')),
      end: SyntaxTree.token(tree, 'Close').startOffset,
      value: CallText.arguments(call),
    })
    return { call, fields, start, end: TokenOffsets.end(SyntaxTree.token(tree, 'Close')) }
  }

  /** @anchor bescript-call-projection */
  /** @format-exempt bescript-scalar-text */
  private static ownership(
    kind: CallKind,
    names: readonly string[],
    owned: boolean,
  ): CallOwnership {
    if (!owned)
      return { ownerType: Option.none(), ownerName: Option.none(), ownerNameIsAlias: false }
    const owner: string = Option.getOrThrow(
      Option.fromNullishOr(names[kind === CallKind.DeviceFunction ? 0 : 1]),
    )
    const alias: boolean =
      kind === CallKind.Action &&
      (owner.startsWith('/') ||
        (owner !== 'this' &&
          !z
            .string()
            .regex(/^[0-9]+$/u)
            .safeParse(owner).success))
    return {
      ownerType: Option.some(
        Option.getOrThrow(Option.fromNullishOr(names[kind === CallKind.DeviceFunction ? 1 : 0])),
      ),
      ownerName: Option.some(
        kind === CallKind.Action && owner.startsWith('/') ? owner.slice(1) : owner,
      ),
      ownerNameIsAlias: alias,
    }
  }

  private static returned(tree: CstNode): Option.Option<ScriptParameter> {
    const type: Option.Option<IToken> = Option.fromNullishOr(
      SyntaxTree.tokens(tree, 'returnType')[0],
    )
    if (Option.isNone(type)) return Option.none()
    return Option.some({
      typeName: BescriptTypes.varType.parse(type.value.image),
      name: SyntaxTree.token(tree, 'returnName').image,
    })
  }

  /**
   * @anchor bescript-call-projection
   * @fallback 空常量参数合法，其值区间结束于参数头后，不补造参数值。
   */
  private static argumentEnd(tree: CstNode): number {
    const canvas: Option.Option<IToken> = Option.fromNullishOr(
      SyntaxTree.tokens(tree, 'CanvasEnd')[0],
    )
    if (Option.isSome(canvas)) return TokenOffsets.end(canvas.value)
    const raw: Option.Option<IToken> = Option.fromNullishOr(SyntaxTree.tokens(tree, 'RawValue')[0])
    return Option.isSome(raw)
      ? TokenOffsets.end(raw.value)
      : TokenOffsets.end(SyntaxTree.token(tree, 'ArgumentHead'))
  }

  /**
   * @anchor bescript-call-projection
   * @throws {Failure<"call-projection", {}>} 变量参数名无效。
   */
  private static argument(tree: CstNode, text: string, index: number): CallArgument {
    const head: IToken = SyntaxTree.token(tree, 'ArgumentHead')
    const typeName: string = head.image.slice(0, -1)
    const rawText: string = text.slice(TokenOffsets.end(head), CallProjection.argumentEnd(tree))
    const parsed: ZodSafeParseResult<ReturnType<typeof BescriptTypes.varType.parse>> =
      BescriptTypes.varType.safeParse(typeName)
    const variable: boolean = typeName === 'var'
    if (variable && (rawText.length === 0 || BescriptNames.rejectsName(rawText)))
      throw new Failure('call-projection', '变量参数名无效', {})
    return {
      sourceRef: Option.some(index),
      variable,
      typeName,
      decodedText: BescriptEscapes.decode(rawText),
      varType: !variable && parsed.success ? Option.some(parsed.data) : Option.none(),
    }
  }
}
