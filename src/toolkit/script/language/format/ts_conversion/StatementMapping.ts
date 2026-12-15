import { Failure } from '../../../../foundation/failures/Failure.ts'
import { CallKind } from '../local_ast/LocalAst.ts'
import {
  UnaryExpression,
  TextExpression,
  TsViewCall,
  AssertionExpression,
  AssignmentExpression,
  TsViewType,
  CommentKind,
  ControlKind,
  JumpKind,
  TextExpressionKind,
  UnaryExpressionKind,
} from './TsViewAst.ts'
import { AwaitMode } from './ConversionBasis.ts'
import { Option } from 'effect'
import { BescriptEscapes } from '../vocabulary/BescriptEscapes.ts'
import { VarTypeName, BescriptVocabulary, type ScriptParameter } from '../vocabulary/Vocabulary.ts'
import {
  LocalAstNodes,
  type LocalAst,
  type LocalAstBody,
  type LocalAstNode,
  type CallSignature,
  StatementKind,
} from '../local_ast/LocalAst.ts'
import { ConversionBasis, type PlatformMethod } from './ConversionBasis.ts'
import { VariableMapping } from './VariableMapping.ts'
import { CallMapping, type ResolvedCall } from './CallMapping.ts'
import {
  ControlInstruction,
  CommentStatement,
  ExpressionInstruction,
  InstructionStatement,
  JumpInstruction,
  ReturnInstruction,
  TerminalStatement,
  VariableStatement,
  TsViewExpressions,
  type StatementPosition,
  type StatementSource,
  type TsViewBlock,
  type TsViewExpression,
  type TsViewInstruction,
  type TsViewStatement,
} from './TsViewAst.ts'
import { TsViewNames } from './TsViewNames.ts'
import type { NodePositions } from './MethodOrigins.ts'

/** @anchor bescript-ts-statements */
interface ExpressionMapping {
  readonly call: CallSignature
  readonly kind: StatementKind
}

interface AwaitedCallExpression {
  readonly current: TsViewExpression
  readonly mappedKind: StatementKind
  readonly callAwaited: boolean
}

interface RecoveredStatementPosition {
  readonly sourceRef: Option.Option<number>
  readonly line: number
  readonly depth: number
}

/** @anchor bescript-ts-statements */
export class StatementMapping {
  private readonly calls: CallMapping
  private readonly used: Set<number> = new Set()
  private readonly originals: Map<number, LocalAstNode> = new Map()
  /** @anchor bescript-ts-statements */
  public constructor(
    private readonly basis: ConversionBasis,
    private readonly variables: VariableMapping,
    private readonly returned: Option.Option<ScriptParameter>,
  ) {
    this.calls = new CallMapping(basis, variables)
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 语句映射无效。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 语句转换失败。
   */
  public toTs(ast: LocalAstBody, positions: ReadonlyMap<number, NodePositions>): TsViewBlock {
    this.variables.collect(ast)
    const enabledWrites: Set<string> = new Set()
    for (const { node, call } of LocalAstNodes.callsByLevel(ast.nodes)) {
      if (!node.disabled && Option.isSome(call.returnVariable))
        enabledWrites.add(call.returnVariable.value.name)
    }
    const statements: TsViewStatement[] = []
    if (Option.isSome(this.returned) && !enabledWrites.has(this.returned.value.name)) {
      const declaration: Option.Option<TsViewStatement> = this.variables.declaration(
        this.returned.value.name,
      )
      if (Option.isSome(declaration)) statements.push(declaration.value)
    }
    statements.push(...this.emitNodes(ast.nodes, 0, positions, enabledWrites))
    statements.push(
      new TerminalStatement(this.returnExpression(), {
        source: Option.none(),
        range: Option.none(),
      }),
    )
    return { statements, multiline: true }
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 局部变量声明必须带初始化式。
   * @throws {Failure<"variable-mapping", {}>} 局部绑定类型冲突或重复声明。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 语句还原失败。
   */
  public fromTs(block: TsViewBlock, baseline: LocalAst): readonly LocalAstNode[] {
    for (const node of LocalAstNodes.byLevel(baseline.nodes))
      if (Option.isSome(node.sourceRef)) this.originals.set(node.sourceRef.value, node)
    this.readBindings(block, 0)
    return this.readNodes(block, 0, 0)
  }

  /**
   * @throws {Failure<"statement-mapping", {}>} continue 必须在启用的循环内。
   * @throws {Failure<"call-mapping", {}>} 调用参数数量不匹配。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 语句树写出失败。
   */
  private emitNodes(
    nodes: readonly LocalAstNode[],
    loopDepth: number,
    positions: ReadonlyMap<number, NodePositions>,
    enabledWrites: ReadonlySet<string>,
  ): readonly TsViewStatement[] {
    const statements: TsViewStatement[] = []
    for (const node of nodes) {
      const origin: Option.Option<NodePositions> = Option.flatMap(
        node.sourceRef,
        (id: number): Option.Option<NodePositions> => Option.fromUndefinedOr(positions.get(id)),
      )
      const source: Option.Option<StatementSource> = Option.some({
        sourceRef: node.sourceRef,
        opening: Option.flatMap(
          origin,
          (value: NodePositions): NodePositions['opening'] => value.opening,
        ),
        closing: Option.flatMap(
          origin,
          (value: NodePositions): NodePositions['closing'] => value.closing,
        ),
      })
      if (node.kind === StatementKind.Comment || node.kind === StatementKind.Skip) {
        statements.push(StatementMapping.emitComment(node, source))
        continue
      }
      const call: CallSignature = Option.getOrThrow(node.call)
      const declaration: Option.Option<VariableStatement> = Option.flatMap(
        call.returnVariable,
        /**
         * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
         */
        (parameter: ScriptParameter): Option.Option<VariableStatement> =>
          node.disabled && enabledWrites.has(parameter.name)
            ? Option.none()
            : this.variables.declaration(parameter.name),
      )
      const children: readonly TsViewStatement[] = this.emitNodes(
        node.children,
        loopDepth + (node.kind === StatementKind.While && !node.disabled ? 1 : 0),
        positions,
        enabledWrites,
      )
      const instruction: TsViewInstruction = this.emit(node, loopDepth, {
        statements: children,
        multiline: true,
      })
      const position: StatementPosition = { source, range: Option.none() }
      if (
        Option.isSome(declaration) &&
        instruction instanceof ExpressionInstruction &&
        instruction.expression instanceof AssignmentExpression
      ) {
        statements.push(
          new VariableStatement(
            declaration.value.name,
            declaration.value.type,
            position,
            Option.some(instruction.expression.right),
            node.disabled,
          ),
        )
      } else if (Option.isSome(declaration) && instruction instanceof ControlInstruction)
        statements.push(
          new InstructionStatement(
            new ControlInstruction(
              instruction.kind,
              instruction.expression,
              instruction.body,
              Option.some(declaration.value.type),
            ),
            node.disabled,
            position,
          ),
        )
      else statements.push(new InstructionStatement(instruction, node.disabled, position))
    }
    return statements
  }

  private returnExpression(): Option.Option<TsViewExpression> {
    return Option.map(
      this.returned,
      /**
       * @throws {Failure<"variable-mapping", {}>} 变量没有声明来源。
       * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
       */
      (parameter: ScriptParameter): TsViewExpression => this.variables.expression(parameter.name),
    )
  }

  /** @anchor bescript-ts-statements */
  private static emitComment(
    node: LocalAstNode,
    source: Option.Option<StatementSource>,
  ): CommentStatement {
    const comment: boolean = node.kind === StatementKind.Comment
    return new CommentStatement(
      comment ? CommentKind.Comment : CommentKind.Skip,
      comment ? BescriptEscapes.decode(node.text.slice(2)) : node.text,
      node.disabled,
      { source, range: Option.none() },
    )
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} continue 必须在启用的循环内。
   * @throws {Failure<"call-mapping", {}>} 调用参数数量不匹配。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {Failure<"variable-mapping", {}>} 变量没有声明来源。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 语句写出失败。
   */
  private emit(node: LocalAstNode, loopDepth: number, body: TsViewBlock): TsViewInstruction {
    if (node.kind === StatementKind.Break)
      return loopDepth > 0
        ? new JumpInstruction(JumpKind.Break)
        : new ReturnInstruction(this.returnExpression())
    if (node.kind === StatementKind.Continue) {
      if (loopDepth === 0 && !node.disabled)
        throw new Failure('statement-mapping', 'continue 必须在启用的循环内', {})
      return new JumpInstruction(JumpKind.Continue)
    }
    const call: CallSignature = Option.getOrThrow(node.call)
    const method: PlatformMethod = Option.getOrThrowWith(
      CallMapping.signature(call, this.basis),
      (): Error =>
        new Failure(
          'conversion-basis',
          '缺少平台方法映射: ' +
            call.kind +
            ' ' +
            Option.match(call.ownerType, {
              onNone: (): string => '',
              onSome: (owner: string): string => owner + '.',
            }) +
            call.functionName,
          {
            kind: call.kind,
            ownerType: call.ownerType,
            functionName: call.functionName,
          },
        ),
    )
    this.checkCondition(node.kind, method.returnType, call.discardsReturn)
    let expression: TsViewExpression = this.calls.toTs(call, method)
    if (method.awaitMode !== AwaitMode.Sync)
      expression = new UnaryExpression(UnaryExpressionKind.Await, expression)
    if (node.kind === StatementKind.Delay)
      expression = new UnaryExpression(
        UnaryExpressionKind.Await,
        new TsViewCall(
          new TextExpression(TextExpressionKind.Identifier, 'delay'),
          [],
          [expression],
        ),
      )
    expression = this.emitReturnValue(call, method, expression)
    if (node.kind === StatementKind.If || node.kind === StatementKind.While)
      return new ControlInstruction(
        node.kind === StatementKind.If ? ControlKind.If : ControlKind.While,
        expression,
        body,
      )
    return new ExpressionInstruction(expression)
  }

  /**
   * @throws {Failure<"conversion-basis", {}>} 平台类型不兼容。
   * @throws {Failure<"variable-mapping", {}>} 变量没有声明来源。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  private emitReturnValue(
    call: CallSignature,
    method: PlatformMethod,
    value: TsViewExpression,
  ): TsViewExpression {
    let expression: TsViewExpression = value
    if (Option.isSome(call.returnVariable)) {
      const platformType: VarTypeName = Option.getOrThrow(method.returnType)
      const declaredType: VarTypeName = call.returnVariable.value.typeName
      this.basis.assignable(platformType, declaredType)
      this.basis.assignable(declaredType, this.variables.type(call.returnVariable.value.name))
      if (declaredType !== platformType)
        expression = new AssertionExpression(
          expression,
          TsViewType.reference(this.basis.type(declaredType), []),
        )
      expression = new AssignmentExpression(
        this.variables.expression(call.returnVariable.value.name),
        expression,
      )
    } else if (call.discardsReturn)
      expression = new UnaryExpression(UnaryExpressionKind.Discard, expression)
    return expression
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 局部变量声明必须带初始化式。
   * @throws {Failure<"variable-mapping", {}>} 局部绑定类型冲突或重复声明。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 局部绑定读取失败。
   */
  private readBindings(block: TsViewBlock, depth: number): void {
    for (const statement of block.statements) {
      if (statement instanceof VariableStatement) {
        const name: string = TsViewNames.decode(statement.name)
        if (
          Option.isNone(statement.initializer) &&
          (depth !== 0 ||
            statement.disabled ||
            !Option.exists(this.returned, (slot: ScriptParameter): boolean => slot.name === name))
        )
          throw new Failure('statement-mapping', '局部变量声明必须带初始化式: ' + name, {})
        this.variables.declare({ name, typeName: this.basis.fromType(statement.type) })
      }
      if (
        statement instanceof InstructionStatement &&
        statement.instruction instanceof ControlInstruction
      ) {
        const { bindingType, body }: ControlInstruction = statement.instruction
        if (Option.isSome(bindingType)) {
          this.variables.declare({
            name: TsViewNames.decode(statement.instruction.localAssignment().name),
            typeName: this.basis.fromType(bindingType.value),
          })
        }
        this.readBindings(body, depth + 1)
      }
    }
  }

  /**
   * @throws {Failure<"statement-mapping", {}>} 语句映射无效。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {Failure<"variable-mapping", {}>} 变量没有声明来源。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 语句树读取失败。
   */
  private readNodes(block: TsViewBlock, depth: number, loopDepth: number): readonly LocalAstNode[] {
    const nodes: LocalAstNode[] = []
    for (const statement of block.statements) {
      if (statement instanceof VariableStatement) {
        const name: string = TsViewNames.decode(statement.name)
        if (Option.isSome(statement.initializer))
          nodes.push(
            this.readStatement(
              new InstructionStatement(
                new ExpressionInstruction(
                  new AssignmentExpression(
                    this.variables.expression(name),
                    statement.initializer.value,
                  ),
                ),
                statement.disabled,
                statement,
              ),
              depth,
              loopDepth,
            ),
          )
        continue
      }
      if (statement instanceof TerminalStatement) {
        this.checkReturn(statement.expression)
        continue
      }
      nodes.push(this.readStatement(statement, depth, loopDepth))
    }
    return nodes
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 未知的视图语句。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 语句还原失败。
   */
  private readStatement(
    statement: TsViewStatement,
    depth: number,
    loopDepth: number,
  ): LocalAstNode {
    const sourceRef: Option.Option<number> = Option.flatMap(
      statement.source,
      (source: StatementSource): Option.Option<number> => source.sourceRef,
    )
    this.claim(sourceRef)
    const original: Option.Option<LocalAstNode> = Option.map(
      sourceRef,
      (id: number): LocalAstNode =>
        Option.getOrThrowWith(
          Option.fromUndefinedOr(this.originals.get(id)),
          (): Error => new Failure('statement-mapping', '语句来源不属于当前脚本基准', { id }),
        ),
    )
    const line: number = Option.match(original, {
      onNone: (): number => 1,
      onSome: (node: LocalAstNode): number => node.line,
    })
    const base: RecoveredStatementPosition = {
      sourceRef,
      line,
      depth,
    }
    if (statement instanceof CommentStatement) {
      return {
        ...base,
        disabled: statement.disabled,
        kind: statement.kind === CommentKind.Comment ? StatementKind.Comment : StatementKind.Skip,
        text:
          statement.kind === CommentKind.Comment
            ? '//' + BescriptVocabulary.encode(statement.text)
            : statement.text,
        children: [],
        call: Option.none(),
      }
    }
    if (!(statement instanceof InstructionStatement))
      throw new Failure('statement-mapping', '未知的视图语句', {})
    return this.readInstruction(statement, base, original, loopDepth)
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 未知的视图指令。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {Failure<"call-mapping", {}>} 调用参数数量不匹配。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 指令还原失败。
   */
  private readInstruction(
    statement: InstructionStatement,
    base: RecoveredStatementPosition,
    original: Option.Option<LocalAstNode>,
    loopDepth: number,
  ): LocalAstNode {
    const instruction: TsViewInstruction = statement.instruction
    if (instruction instanceof JumpInstruction || instruction instanceof ReturnInstruction)
      return this.readJump(statement, base, loopDepth)
    if (!(
      instruction instanceof ExpressionInstruction || instruction instanceof ControlInstruction
    ))
      throw new Failure('statement-mapping', '未知的视图指令', {})
    const decoded: ExpressionMapping = this.readExpression(
      instruction.expression,
      instruction instanceof ControlInstruction
        ? instruction.kind === ControlKind.If
          ? StatementKind.If
          : StatementKind.While
        : StatementKind.Call,
      Option.flatMap(original, (node: LocalAstNode): LocalAstNode['call'] => node.call),
    )
    const children: readonly LocalAstNode[] =
      instruction instanceof ControlInstruction
        ? this.readNodes(
            instruction.body,
            base.depth + 1,
            loopDepth + (instruction.kind === ControlKind.While && !statement.disabled ? 1 : 0),
          )
        : []
    return {
      ...base,
      disabled: statement.disabled,
      kind: decoded.kind,
      text: '',
      children,
      call: Option.some(decoded.call),
    }
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 循环跳转或 return 位置无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 跳转还原失败。
   */
  private readJump(
    statement: InstructionStatement,
    base: RecoveredStatementPosition,
    loopDepth: number,
  ): LocalAstNode {
    const instruction: TsViewInstruction = statement.instruction
    if (instruction instanceof ReturnInstruction) {
      if (loopDepth > 0)
        throw new Failure('statement-mapping', '循环内 return 无法映射为 BEScript break', {})
      this.checkReturn(instruction.expression)
    } else if (loopDepth === 0 && !statement.disabled)
      throw new Failure('statement-mapping', '循环跳转必须位于启用循环内', {})
    const kind: StatementKind =
      instruction instanceof JumpInstruction && instruction.kind === JumpKind.Continue
        ? StatementKind.Continue
        : StatementKind.Break
    return {
      ...base,
      disabled: statement.disabled,
      kind,
      text: '',
      children: [],
      call: Option.some(
        CallMapping.empty(CallKind.Function, kind, Option.none(), Option.none(), false),
      ),
    }
  }

  /**
   * @anchor bescript-ts-statements
   * @fallback 未显式断言的赋值采用平台返回类型，这是 TS 调用本身的类型。
   * @throws {Failure<"statement-mapping", {}>} 调用等待语义与平台方法不一致。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {Failure<"call-mapping", {}>} 调用参数数量不匹配。
   * @throws {Failure<"ts-syntax", {}>} 此位置必须是调用。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 表达式还原失败。
   */
  private readExpression(
    expression: TsViewExpression,
    kind: StatementKind,
    origin: Option.Option<CallSignature>,
  ): ExpressionMapping {
    let current: TsViewExpression = TsViewExpressions.unwrap(expression)
    let returnVariable: Option.Option<ScriptParameter> = Option.none()
    let assignmentType: Option.Option<VarTypeName> = Option.none()
    let discardsReturn: boolean = false
    if (current instanceof AssignmentExpression) {
      returnVariable = Option.some(this.variables.fromExpression(current.left))
      current = TsViewExpressions.unwrap(current.right)
      if (current instanceof AssertionExpression) {
        assignmentType = Option.some(this.basis.fromType(current.type))
        current = TsViewExpressions.unwrap(current.expression)
      }
    } else if (current instanceof UnaryExpression && current.kind === UnaryExpressionKind.Discard) {
      discardsReturn = true
      current = TsViewExpressions.unwrap(current.expression)
    }
    const unwrapped: AwaitedCallExpression = StatementMapping.unwrapAwait(current, kind)
    const { callAwaited }: AwaitedCallExpression = unwrapped
    let mappedKind: StatementKind = unwrapped.mappedKind
    current = unwrapped.current
    const { call, method: signature }: ResolvedCall = this.calls.fromTs(current, origin)
    if (callAwaited !== (signature.awaitMode !== AwaitMode.Sync))
      throw new Failure(
        'statement-mapping',
        callAwaited ? '同步调用不能等待' : '异步调用必须等待',
        {},
      )
    if (Option.isSome(returnVariable)) {
      const resultType: VarTypeName = Option.getOrElse(assignmentType, (): VarTypeName =>
        Option.getOrThrow(signature.returnType),
      )
      this.basis.assignable(Option.getOrThrow(signature.returnType), resultType)
      this.basis.assignable(resultType, returnVariable.value.typeName)
      returnVariable = Option.some({ ...returnVariable.value, typeName: resultType })
    }
    if (mappedKind === StatementKind.Call && signature.awaitMode === AwaitMode.Async)
      mappedKind = StatementKind.Async
    this.checkCondition(
      kind,
      signature.returnType,
      discardsReturn || mappedKind === StatementKind.Delay,
    )
    return { call: { ...call, returnVariable, discardsReturn }, kind: mappedKind }
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} delay 必须等待且携带唯一调用。
   */
  private static unwrapAwait(value: TsViewExpression, kind: StatementKind): AwaitedCallExpression {
    let current: TsViewExpression = value
    let awaited: boolean = false
    if (current instanceof UnaryExpression && current.kind === UnaryExpressionKind.Await) {
      awaited = true
      current = TsViewExpressions.unwrap(current.expression)
    }
    let mappedKind: StatementKind = kind
    let callAwaited: boolean = awaited
    if (
      current instanceof TsViewCall &&
      current.expression instanceof TextExpression &&
      current.expression.kind === TextExpressionKind.Identifier &&
      current.expression.text === 'delay'
    ) {
      if (!awaited || current.arguments.length !== 1)
        throw new Failure('statement-mapping', 'delay 必须等待且携带唯一调用', {})
      mappedKind = StatementKind.Delay
      current = TsViewExpressions.unwrap(
        Option.getOrThrow(Option.fromNullishOr(current.arguments[0])),
      )
      callAwaited = current instanceof UnaryExpression && current.kind === UnaryExpressionKind.Await
      if (current instanceof UnaryExpression && current.kind === UnaryExpressionKind.Await)
        current = TsViewExpressions.unwrap(current.expression)
    }
    return { current, mappedKind, callAwaited }
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 控制调用必须产生 Bool 结果且不能丢弃。
   * @throws {Failure<"conversion-basis", {}>} 平台类型不兼容。
   */
  private checkCondition(
    kind: StatementKind,
    returnType: Option.Option<VarTypeName>,
    discardsResult: boolean,
  ): void {
    if (kind !== StatementKind.If && kind !== StatementKind.While) return
    if (discardsResult || Option.isNone(returnType))
      throw new Failure('statement-mapping', '控制调用必须产生 Bool 结果且不能丢弃', {})
    this.basis.assignable(returnType.value, VarTypeName.Bool)
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 返回表达式与脚本头不一致。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 返回变量还原失败。
   */
  private checkReturn(expression: Option.Option<TsViewExpression>): void {
    if (Option.isSome(this.returned) !== Option.isSome(expression))
      throw new Failure('statement-mapping', '返回表达式与脚本头不一致', {})
    if (
      Option.isSome(expression) &&
      Option.isSome(this.returned) &&
      this.variables.fromExpression(expression.value).name !== this.returned.value.name
    )
      throw new Failure('statement-mapping', '返回变量与脚本头不一致', {})
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"statement-mapping", {}>} 同一语句来源不能重复使用。
   */
  private claim(sourceRef: Option.Option<number>): void {
    if (Option.isNone(sourceRef)) return
    const id: number = sourceRef.value
    if (this.used.has(id)) throw new Failure('statement-mapping', '同一语句来源不能重复使用', {})
    this.used.add(id)
  }
}

/** @anchor bescript-ts-statements */
export class StatementAwait {
  private constructor() {}

  public static hasAwait(block: TsViewBlock): boolean {
    return block.statements.some((statement: TsViewStatement): boolean => {
      if (statement instanceof VariableStatement)
        return (
          !statement.disabled &&
          Option.exists(statement.initializer, StatementAwait.expressionAwaits)
        )
      if (!(statement instanceof InstructionStatement) || statement.disabled) return false
      const instruction: TsViewInstruction = statement.instruction
      if (instruction instanceof ExpressionInstruction)
        return StatementAwait.expressionAwaits(instruction.expression)
      if (instruction instanceof ControlInstruction)
        return (
          StatementAwait.expressionAwaits(instruction.expression) ||
          StatementAwait.hasAwait(instruction.body)
        )
      return false
    })
  }

  private static expressionAwaits(this: void, expression: TsViewExpression): boolean {
    if (expression instanceof UnaryExpression && expression.kind === UnaryExpressionKind.Await)
      return true
    if (
      expression instanceof AssertionExpression ||
      (expression instanceof UnaryExpression &&
        expression.kind === UnaryExpressionKind.Parentheses) ||
      (expression instanceof UnaryExpression && expression.kind === UnaryExpressionKind.Discard)
    )
      return StatementAwait.expressionAwaits(expression.expression)
    if (expression instanceof AssignmentExpression)
      return StatementAwait.expressionAwaits(expression.right)
    return false
  }
}
