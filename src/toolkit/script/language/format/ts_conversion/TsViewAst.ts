import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import type { ScriptPosition } from './MethodOrigins.ts'

export interface ViewRange {
  readonly start: number
  readonly end: number
}

/** @anchor bescript-ts-source */
export interface StatementSource {
  readonly sourceRef: Option.Option<number>
  readonly opening: Option.Option<ScriptPosition>
  readonly closing: Option.Option<ScriptPosition>
}

export enum TsViewTypeKind {
  Void = 'void',
  Reference = 'reference',
}

export class TsViewType {
  public static readonly voidType: TsViewType = new TsViewType(TsViewTypeKind.Void, 'void', [])
  public readonly arguments: readonly TsViewType[]

  private constructor(
    public readonly kind: TsViewTypeKind,
    public readonly name: string,
    typeArguments: readonly TsViewType[],
  ) {
    this.arguments = typeArguments
  }

  public static reference(name: string, typeArguments: readonly TsViewType[]): TsViewType {
    return new TsViewType(TsViewTypeKind.Reference, name, typeArguments)
  }
}

export abstract class TsViewExpression {
  declare private readonly expressionNode: never
}

export abstract class TsViewInvocation extends TsViewExpression {
  declare private readonly invocationNominal: never
  public readonly arguments: readonly TsViewExpression[]

  public constructor(
    public readonly expression: TsViewExpression,
    public readonly typeArguments: readonly TsViewType[],
    values: readonly TsViewExpression[],
  ) {
    super()
    this.arguments = values
  }
}

export class TsViewCall extends TsViewInvocation {
  declare private readonly tsViewCallNominal: never
}

export class TsViewConstruction extends TsViewInvocation {
  declare private readonly constructionNominal: never
}

export interface TsViewProperty {
  readonly name: string
  readonly initializer: TsViewExpression
  readonly comment: Option.Option<string>
}

export enum TextExpressionKind {
  Identifier = 'identifier',
  String = 'string',
  Number = 'number',
  BigInt = 'bigint',
  Boolean = 'boolean',
  Template = 'template',
}
export enum UnaryExpressionKind {
  Await = 'await',
  Discard = 'discard',
  Parentheses = 'parentheses',
}

export class TextExpression extends TsViewExpression {
  declare private readonly textExpressionNominal: never

  // jscpd:ignore-start 文本表达式构造器仅声明该结点自身的语法数据。
  public constructor(
    public readonly kind: TextExpressionKind,
    public readonly text: string,
  ) {
    super()
  }
  // jscpd:ignore-end
}

export class ThisExpression extends TsViewExpression {
  declare private readonly thisNode: never
  public static readonly instance: ThisExpression = new ThisExpression()

  private constructor() {
    super()
  }
}

export class MemberExpression extends TsViewExpression {
  declare private readonly memberExpressionNominal: never
  public readonly expression: TsViewExpression

  public constructor(
    receiver: TsViewExpression,
    public readonly name: string,
  ) {
    super()
    this.expression = receiver
  }

  /** @anchor bescript-ts-syntax */
  public static fromPath(path: string): TsViewExpression {
    const [head, ...tail]: string[] = path.split('.')
    let expression: TsViewExpression = new TextExpression(
      TextExpressionKind.Identifier,
      Option.getOrThrow(Option.fromUndefinedOr(head)),
    )
    for (const name of tail) expression = new MemberExpression(expression, name)
    return expression
  }
}

export class UnaryExpression extends TsViewExpression {
  declare private readonly unaryExpressionNominal: never

  // jscpd:ignore-start 一元运算构造器声明运算类型与操作数。
  public constructor(
    public readonly kind: UnaryExpressionKind,
    public readonly expression: TsViewExpression,
  ) {
    super()
  }
  // jscpd:ignore-end
}

export class AssertionExpression extends TsViewExpression {
  declare private readonly assertionExpressionNominal: never

  public constructor(
    public readonly expression: TsViewExpression,
    public readonly type: TsViewType,
  ) {
    super()
  }
}

export class AssignmentExpression extends TsViewExpression {
  declare private readonly assignmentExpressionNominal: never

  // jscpd:ignore-start 赋值结点分别保存左值与右值。
  public constructor(
    public readonly left: TsViewExpression,
    public readonly right: TsViewExpression,
  ) {
    super()
  }
  // jscpd:ignore-end
}

export class ArrayExpression extends TsViewExpression {
  declare private readonly arrayExpressionNominal: never

  public constructor(public readonly elements: readonly TsViewExpression[]) {
    super()
  }
}

export class ObjectExpression extends TsViewExpression {
  declare private readonly objectExpressionNominal: never

  public constructor(
    public readonly properties: readonly TsViewProperty[],
    public readonly multiline: boolean,
  ) {
    super()
  }
}

export enum ControlKind {
  If = 'if',
  While = 'while',
}
export enum JumpKind {
  Break = 'break',
  Continue = 'continue',
}

export abstract class TsViewInstruction {
  declare private readonly instructionNode: never
}

export class ExpressionInstruction extends TsViewInstruction {
  declare private readonly expressionInstructionNominal: never

  public constructor(public readonly expression: TsViewExpression) {
    super()
  }
}

export interface LocalAssignment {
  readonly name: string
  readonly initializer: TsViewExpression
}

export class ControlInstruction extends TsViewInstruction {
  declare private readonly controlInstructionNominal: never

  public constructor(
    public readonly kind: ControlKind,
    public readonly expression: TsViewExpression,
    public readonly body: TsViewBlock,
    public readonly bindingType: Option.Option<TsViewType> = Option.none(),
  ) {
    super()
  }

  public withBody(body: TsViewBlock): ControlInstruction {
    return new ControlInstruction(this.kind, this.expression, body, this.bindingType)
  }

  /**
   * @anchor bescript-ts-statements
   * @throws {Failure<"ts-view-ast", {}>} 条件初始化必须绑定局部变量。
   */
  public localAssignment(): LocalAssignment {
    const value: TsViewExpression = this.expression
    if (
      !(value instanceof AssignmentExpression) ||
      !(value.left instanceof TextExpression) ||
      value.left.kind !== TextExpressionKind.Identifier
    )
      throw new Failure('ts-view-ast', '条件初始化必须绑定局部变量', {})
    return { name: value.left.text, initializer: value.right }
  }
}

export class JumpInstruction extends TsViewInstruction {
  declare private readonly jumpInstructionNominal: never

  public constructor(public readonly kind: JumpKind) {
    super()
  }
}

export class ReturnInstruction extends TsViewInstruction {
  declare private readonly returnInstructionNominal: never

  public constructor(public readonly expression: Option.Option<TsViewExpression>) {
    super()
  }
}

export interface StatementPosition {
  readonly source: Option.Option<StatementSource>
  readonly range: Option.Option<ViewRange>
}

/** @anchor bescript-ts-statements */
export abstract class TsViewStatement implements StatementPosition {
  declare private readonly tsViewStatementNominal: never

  protected constructor(
    public readonly source: Option.Option<StatementSource>,
    public readonly range: Option.Option<ViewRange>,
  ) {}

  public abstract withSource(source: Option.Option<StatementSource>): TsViewStatement
}

export class InstructionStatement extends TsViewStatement {
  declare private readonly instructionStatementNominal: never

  public constructor(
    public readonly instruction: TsViewInstruction,
    public readonly disabled: boolean,
    position: StatementPosition,
  ) {
    super(position.source, position.range)
  }

  public override withSource(source: Option.Option<StatementSource>): InstructionStatement {
    return new InstructionStatement(this.instruction, this.disabled, { source, range: this.range })
  }
}

export enum CommentKind {
  Comment = 'comment',
  Skip = 'skip',
}

export class CommentStatement extends TsViewStatement {
  declare private readonly commentStatementNominal: never

  // jscpd:ignore-start 注释结点改写来源时须保留自身的注释类别、文本和禁用状态。
  public constructor(
    public readonly kind: CommentKind,
    public readonly text: string,
    public readonly disabled: boolean,
    position: StatementPosition,
  ) {
    super(position.source, position.range)
  }

  public override withSource(source: Option.Option<StatementSource>): CommentStatement {
    return new CommentStatement(this.kind, this.text, this.disabled, { source, range: this.range })
  }
  // jscpd:ignore-end
}

export class VariableStatement extends TsViewStatement {
  declare private readonly variableStatementNominal: never

  public constructor(
    public readonly name: string,
    public readonly type: TsViewType,
    position: StatementPosition,
    public readonly initializer: Option.Option<TsViewExpression>,
    public readonly disabled: boolean = false,
  ) {
    super(position.source, position.range)
  }

  public override withSource(source: Option.Option<StatementSource>): VariableStatement {
    return new VariableStatement(
      this.name,
      this.type,
      { source, range: this.range },
      this.initializer,
      this.disabled,
    )
  }
}

export class TerminalStatement extends TsViewStatement {
  declare private readonly terminalStatementNominal: never

  public constructor(
    public readonly expression: Option.Option<TsViewExpression>,
    position: StatementPosition,
  ) {
    super(position.source, position.range)
  }

  public override withSource(source: Option.Option<StatementSource>): TerminalStatement {
    return new TerminalStatement(this.expression, { source, range: this.range })
  }
}

export interface TsViewBlock {
  readonly multiline: boolean
  readonly statements: readonly TsViewStatement[]
}

export enum MethodVisibility {
  Public = 'public',
  Protected = 'protected',
  Event = 'event',
}

export interface TsViewMethodParameter {
  readonly name: string
  readonly type: TsViewType
}

export abstract class TsViewMember {
  declare private readonly tsViewMemberNominal: never

  protected constructor(public readonly name: string) {}
}

export class TsViewMethod extends TsViewMember {
  declare private readonly tsViewMethodNominal: never

  public constructor(
    name: string,
    public readonly visibility: MethodVisibility,
    public readonly asynchronous: boolean,
    public readonly parameters: readonly TsViewMethodParameter[],
    public readonly type: TsViewType,
    public readonly body: TsViewBlock,
    public readonly metadata: readonly TsViewProperty[],
    public readonly documentation: readonly string[],
  ) {
    super(name)
  }

  public withBody(body: TsViewBlock): TsViewMethod {
    return new TsViewMethod(
      this.name,
      this.visibility,
      this.asynchronous,
      this.parameters,
      this.type,
      body,
      this.metadata,
      this.documentation,
    )
  }
}

export class TsViewField extends TsViewMember {
  declare private readonly tsViewFieldNominal: never

  // jscpd:ignore-start 类字段的构造器声明其名称及初始化表达式。
  public constructor(
    name: string,
    public readonly initializer: TsViewExpression,
  ) {
    super(name)
  }
  // jscpd:ignore-end
}

export interface TsViewClass {
  readonly name: string
  readonly base: TsViewExpression
  readonly exported: boolean
  readonly members: readonly TsViewMember[]
  readonly events: readonly TsViewEvent[]
}

interface TsViewEventHandler {
  readonly name: string
  readonly methodName: string
}

export interface TsViewEvent {
  readonly name: string
  readonly summary: Option.Option<string>
  readonly registrationName: string
  readonly handlers: readonly TsViewEventHandler[]
}

/** @anchor bescript-ts-source */
export interface TsViewAst {
  readonly namespace: string
  readonly classes: readonly TsViewClass[]
  readonly documentation: readonly string[]
}

/** @anchor bescript-ts-syntax */
export class TsViewExpressions {
  private constructor() {}

  public static unwrap(expression: TsViewExpression): TsViewExpression {
    let current: TsViewExpression = expression
    while (current instanceof UnaryExpression && current.kind === UnaryExpressionKind.Parentheses)
      current = current.expression
    return current
  }

  /**
   * @anchor bescript-ts-syntax
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   */
  public static pathName(expression: TsViewExpression): string {
    const value: TsViewExpression = TsViewExpressions.unwrap(expression)
    if (value instanceof TextExpression && value.kind === TextExpressionKind.Identifier)
      return value.text
    if (value instanceof ThisExpression) return 'this'
    if (value instanceof MemberExpression)
      return TsViewExpressions.pathName(value.expression) + '.' + value.name
    throw new Failure('ts-syntax', '不支持的调用属主或成员表达式', {})
  }

  /**
   * @anchor bescript-ts-syntax
   * @throws {Failure<"ts-syntax", {}>} 此位置必须是调用。
   */
  public static call(expression: TsViewExpression): TsViewCall {
    const value: TsViewExpression = TsViewExpressions.unwrap(expression)
    if (!(value instanceof TsViewCall)) throw new Failure('ts-syntax', '此位置必须是调用', {})
    return value
  }
}
