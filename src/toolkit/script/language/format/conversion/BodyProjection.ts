import { Failure } from '../../../../foundation/failures/Failure.ts'
import { CallKind } from '../local_ast/LocalAst.ts'
import { Option } from 'effect'
import type { CstNode, IToken } from 'chevrotain'
import { type LocalAstNode, StatementKind } from '../local_ast/LocalAst.ts'
import { BodyFieldKey, type NodeSource, type SourceField } from '../local_ast/SourceLayout.ts'
import { SyntaxTree, TokenOffsets } from './SyntaxTree.ts'
import { CallProjection, type ProjectedCall } from './CallProjection.ts'
import { CallText } from './CallText.ts'

/** @anchor bescript-body-projection */
export interface ProjectedBody {
  readonly nodes: readonly LocalAstNode[]
  readonly tail: string
}

/** @anchor bescript-body-projection */
export class BodyProjection {
  private readonly sources: NodeSource[] = []
  private nextId: number = 0

  /** @anchor bescript-body-projection */
  public constructor(
    private readonly text: string,
    private readonly bodyStart: number,
    private readonly bodyLine: number,
  ) {}

  /** @anchor bescript-body-projection */
  public layouts(): readonly NodeSource[] {
    return this.sources
  }

  /**
   * @anchor bescript-body-projection
   * @throws {Failure<"body-projection", {}>} 缩进与控制结构不一致。
   * @throws {Failure<"call-projection", {}>} 调用投影无效。
   */
  public body(tree: CstNode, depth: number, start: number, end: number): ProjectedBody {
    const nodes: LocalAstNode[] = []
    let cursor: number = start
    for (const line of SyntaxTree.nodes(tree, 'line')) {
      for (const statement of SyntaxTree.nodes(line, 'statement')) {
        const projected: LocalAstNode = this.statement(statement, depth, cursor)
        nodes.push(projected)
        const location: number =
          Option.getOrThrow(Option.fromNullishOr(statement.location?.endOffset)) + 1
        cursor = location
      }
    }
    return { nodes, tail: this.text.slice(cursor, end) }
  }

  /**
   * @anchor bescript-body-projection
   * @fallback comment 产生式没有调用，明确生成 None 而不制造调用。
   * @fallback 命令起点由 comment/condition/modifier/call 的文法分支确定。
   * @fallback condition 不存在时起点属于 modifier 或 call，不解释额外结构。
   * @fallback modifier 不存在时由 call token 提供必需起点。
   * @fallback 无行号的命令前缀从物理行首开始，行号缺席不补造行号。
   * @fallback 注释以 Comment token 结束，其余命令以必需的调用右括号结束。
   * @fallback 块的开头在首个换行结束，普通语句使用自己的完整区间。
   * @fallback 普通语句没有 CloseBrace，其子树区间为空。
   * @fallback 注释不带调用字段，只保存其正文作为编辑字段。
   * @fallback 注释来源不附调用种类，以空文本记录实际缺席。
   * @fallback 注释没有参数，以零记录实际数量。
   * @fallback 没有块尾的普通语句没有块尾前缀，其长度为零。
   * @fallback 没有块尾行号时其来源前缀为空，不合成行号。
   * @fallback 未禁用节点没有 Disabled token，禁用标记的新增位置是行号后的原始前缀起点。
   * @throws {Failure<"body-projection", { startLine: number | undefined; startColumn: number | undefined; }>} 缩进与控制结构不一致。
   * @throws {Failure<"call-projection", {}>} 属主调用签名必须包含属主、类型和方法。
   */
  private statement(tree: CstNode, depth: number, cursor: number): LocalAstNode {
    const comment: Option.Option<IToken> = Option.fromNullishOr(
      SyntaxTree.tokens(tree, 'Comment')[0],
    )
    const call: Option.Option<ProjectedCall> = Option.isSome(comment)
      ? Option.none()
      : Option.some(CallProjection.project(SyntaxTree.node(tree, 'call'), this.text))
    const condition: Option.Option<IToken> = Option.fromNullishOr(
      SyntaxTree.tokens(tree, 'Condition')[0],
    )
    const modifier: Option.Option<IToken> = Option.fromNullishOr(
      SyntaxTree.tokens(tree, 'Modifier')[0],
    )
    const first: IToken = Option.getOrElse(
      Option.orElse(
        Option.orElse(comment, (): Option.Option<IToken> => condition),
        (): Option.Option<IToken> => modifier,
      ),
      (): IToken => SyntaxTree.token(SyntaxTree.node(tree, 'call'), 'CallKind'),
    )
    const commandStart: number =
      Option.isSome(call) && Option.isNone(condition) && Option.isNone(modifier)
        ? call.value.start
        : first.startOffset
    const lineStart: number =
      first.startOffset - Option.getOrThrow(Option.fromNullishOr(first.startColumn)) + 1
    const prefixTree: CstNode = SyntaxTree.node(tree, 'prefix')
    const disabled: boolean = SyntaxTree.tokens(prefixTree, 'Disabled').length !== 0
    const prefix: string = this.text.slice(lineStart, commandStart)
    const number: Option.Option<IToken> = Option.fromNullishOr(
      SyntaxTree.tokens(prefixTree, 'LineNumber')[0],
    )
    const numberEnd: number = Option.isSome(number) ? TokenOffsets.end(number.value) : lineStart
    const spaces: number = this.text.slice(numberEnd, commandStart).split(' ').length - 1
    if (Math.floor(spaces / 2) !== depth)
      throw new Failure(
        'body-projection',
        '正文 ' +
          String(first.startLine) +
          ':' +
          String(first.startColumn) +
          ' 缩进与控制结构不一致',
        { startLine: first.startLine, startColumn: first.startColumn },
      )
    const newlines: readonly IToken[] = SyntaxTree.tokens(tree, 'Newline')
    const commandEnd: number = Option.isSome(comment)
      ? TokenOffsets.end(comment.value)
      : Option.getOrThrow(call).end
    const statementEnd: number =
      Option.getOrThrow(Option.fromNullishOr(tree.location?.endOffset)) + 1
    const statementEndLine: number = Option.getOrThrow(Option.fromNullishOr(tree.location?.endLine))
    const openingBreak: Option.Option<IToken> = Option.isSome(condition)
      ? Option.some(Option.getOrThrow(Option.fromUndefinedOr(newlines[0])))
      : Option.none()
    const openingEnd: number = Option.isSome(openingBreak)
      ? TokenOffsets.end(openingBreak.value)
      : statementEnd
    const openingEndLine: number = Option.isSome(openingBreak)
      ? Option.getOrThrow(Option.fromUndefinedOr(openingBreak.value.startLine))
      : statementEndLine
    const id: number = this.nextId++
    const kind: StatementKind = this.kind(comment, condition, modifier, call)
    const closing: Option.Option<IToken> = Option.fromNullishOr(
      SyntaxTree.tokens(tree, 'CloseBrace')[0],
    )
    const closeStart: number = Option.isSome(closing)
      ? closing.value.startOffset -
        Option.getOrThrow(Option.fromNullishOr(closing.value.startColumn)) +
        1
      : openingEnd
    const children: ProjectedBody = this.body(tree, depth + 1, openingEnd, closeStart)
    const node: LocalAstNode = {
      sourceRef: Option.some(id),
      kind,
      line: Option.getOrThrow(Option.fromNullishOr(first.startLine)),
      depth,
      disabled,
      text: Option.isSome(comment) ? comment.value.image : '',
      children: children.nodes,
      call: Option.map(call, (projected: ProjectedCall): typeof projected.call => projected.call),
    }
    const closePrefix: Option.Option<CstNode> = Option.fromNullishOr(
      SyntaxTree.nodes(tree, 'closePrefix')[0],
    )
    const closeNumber: Option.Option<IToken> = Option.flatMap(
      closePrefix,
      (closingPrefix: CstNode): Option.Option<IToken> =>
        Option.fromNullishOr(SyntaxTree.tokens(closingPrefix, 'LineNumber')[0]),
    )
    this.sources.push({
      id,
      openingRange: this.range(lineStart, openingEnd, node.line, openingEndLine),
      closingRange: Option.map(closing, (token: IToken): NodeSource['openingRange'] =>
        this.range(
          closeStart,
          statementEnd,
          Option.getOrThrow(Option.fromUndefinedOr(token.startLine)),
          statementEndLine,
        ),
      ),
      leading: this.text.slice(cursor, lineStart),
      prefix,
      numberPrefix: this.text.slice(lineStart, numberEnd),
      depth,
      disabled,
      command: this.text.slice(commandStart, commandEnd),
      disabledStart: Option.match(
        Option.fromNullishOr(SyntaxTree.tokens(prefixTree, 'Disabled')[0]),
        {
          onSome: (token: IToken): number => token.startOffset - lineStart,
          onNone: (): number => numberEnd - lineStart,
        },
      ),
      suffix: this.text.slice(commandEnd, openingEnd),
      fields: BodyProjection.editableFields(node, call, commandStart, commandEnd),
      callKind: Option.match(call, {
        onSome: (item: ProjectedCall): string => item.call.kind,
        onNone: (): string => '',
      }),
      argumentCount: Option.getOrElse(
        Option.map(call, (item: ProjectedCall): number => item.call.arguments.length),
        (): number => 0,
      ),
      hasReturn: Option.exists(call, (item: ProjectedCall): boolean =>
        Option.isSome(item.call.returnVariable),
      ),
      close: Option.map(closing, (): string => this.text.slice(closeStart, statementEnd)),
      closePrefixLength: Option.getOrElse(
        Option.map(closing, (token: IToken): number => token.startOffset - closeStart),
        (): number => 0,
      ),
      closeNumberPrefix: Option.getOrElse(
        Option.map(closeNumber, (token: IToken): string =>
          this.text.slice(closeStart, TokenOffsets.end(token)),
        ),
        (): string => '',
      ),
      closeDisabled: Option.exists(
        closePrefix,
        (prefix: CstNode): boolean => SyntaxTree.tokens(prefix, 'Disabled').length !== 0,
      ),
      tail: children.tail,
    })
    return node
  }

  private range(
    start: number,
    end: number,
    startLine: number,
    endLine: number,
  ): NodeSource['openingRange'] {
    return {
      start: this.bodyStart + start,
      end: this.bodyStart + end - Number(this.text.charAt(end - 1) === '\n'),
      startLine: this.bodyLine + startLine,
      endLine: this.bodyLine + endLine,
    }
  }

  private static editableFields(
    node: LocalAstNode,
    call: Option.Option<ProjectedCall>,
    commandStart: number,
    commandEnd: number,
  ): readonly SourceField[] {
    if (Option.isNone(call)) {
      return [
        {
          key: BodyFieldKey.comment,
          start: 0,
          end: commandEnd - commandStart,
          value: CallText.commentField(node),
        },
      ]
    }
    return [
      {
        key: BodyFieldKey.wrapper,
        start: 0,
        end: call.value.start - commandStart,
        value: CallText.wrapper(node),
      },
      ...call.value.fields.map((field: SourceField): SourceField => ({
        ...field,
        start: field.start - commandStart,
        end: field.end - commandStart,
      })),
    ]
  }

  /** @anchor bescript-body-projection */
  private kind(
    comment: Option.Option<IToken>,
    condition: Option.Option<IToken>,
    modifier: Option.Option<IToken>,
    call: Option.Option<ProjectedCall>,
  ): StatementKind {
    if (Option.isSome(comment)) return StatementKind.Comment
    if (Option.isSome(condition))
      return condition.value.image === 'if' ? StatementKind.If : StatementKind.While
    if (Option.isSome(modifier))
      return modifier.value.image === 'delay' ? StatementKind.Delay : StatementKind.Async
    const signature: ProjectedCall = Option.getOrThrow(call)
    if (signature.call.kind === CallKind.Function && signature.call.functionName === 'break')
      return StatementKind.Break
    if (signature.call.kind === CallKind.Function && signature.call.functionName === 'continue')
      return StatementKind.Continue
    return StatementKind.Call
  }
}
