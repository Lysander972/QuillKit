import { Failure } from '../../../../foundation/failures/Failure.ts'
import { TypeScriptSyntax } from '../../../../foundation/typescript/TypeScriptSyntax.ts'
import {
  ObjectExpression,
  TextExpression,
  ThisExpression,
  MemberExpression,
  TsViewCall,
  TsViewConstruction,
  TsViewInvocation,
  UnaryExpression,
  AssertionExpression,
  AssignmentExpression,
  ArrayExpression,
  TsViewMethod,
  TsViewField,
  type TsViewMember,
  TsViewType,
  TsViewTypeKind,
  CommentKind,
  CommentStatement,
  ControlInstruction,
  ControlKind,
  ExpressionInstruction,
  InstructionStatement,
  JumpInstruction,
  JumpKind,
  MethodVisibility,
  ReturnInstruction,
  TerminalStatement,
  VariableStatement,
  TextExpressionKind,
  UnaryExpressionKind,
} from '../ts_conversion/TsViewAst.ts'
import { Option } from 'effect'
import ts from 'typescript'
import { TsViewStrings } from '../ts_conversion/TsViewStrings.ts'
import type {
  TsViewAst,
  TsViewClass,
  TsViewEvent,
  TsViewBlock,
  TsViewStatement,
  TsViewInstruction,
  TsViewExpression,
  TsViewProperty,
  TsViewMethodParameter,
  LocalAssignment,
} from '../ts_conversion/TsViewAst.ts'

interface DisabledFrame {
  readonly opening: TsViewStatement
  readonly parent: TsViewStatement[]
}

interface BlockProjection {
  statements: TsViewStatement[]
  readonly frames: DisabledFrame[]
}

interface DisabledInstruction {
  readonly opening: TsViewStatement
  readonly shell: boolean
}

interface BoundControlSyntax {
  readonly binding: ts.VariableStatement
  readonly condition: ts.IfStatement
  readonly body: ts.Block
}

interface UnsupportedSyntax {
  readonly kind: string
}

export class TsSyntaxFailure<Details extends object = object> extends Failure<
  'ts-syntax',
  Details
> {
  declare private readonly nominal: never

  public constructor(message: string, details: Details) {
    super('ts-syntax', message, details)
  }
}

interface DuplicateScriptMethodDetails {
  readonly relativePath: string
}

class DuplicateScriptMethodFailure extends Failure<
  'game-test-method',
  DuplicateScriptMethodDetails
> {
  declare private readonly nominal: never

  public constructor(name: string, relativePath: string) {
    super('game-test-method', '零件视图脚本方法不唯一: ' + name, { relativePath })
  }
}

interface ScriptImplementation extends ts.Expression {
  readonly body: ts.Node
  readonly parameters: readonly ts.ParameterDeclaration[]
}

interface ScriptExpression {
  readonly metadata: readonly TsViewProperty[]
  readonly implementation: ScriptImplementation
}

interface EventRegistration {
  readonly name: string
  readonly handlers: readonly ts.ObjectLiteralElementLike[]
}

interface EventHandler {
  readonly node: ts.PropertyAssignment
  readonly name: string
  readonly implementation: ts.FunctionExpression
  readonly metadata: readonly TsViewProperty[]
}

export interface TsScriptPosition {
  readonly name: string
  readonly node: ts.NamedDeclaration
  readonly identifier: ts.PropertyName
  readonly parameters: readonly ts.ParameterDeclaration[]
  readonly body: ts.Block
}

export interface TsScriptDeclaration {
  readonly node: ts.PropertyDeclaration
  readonly body: ts.Block
  readonly signature: TsViewMethod
}

export interface TsNamespace {
  readonly name: string
  readonly declaration: ts.ModuleDeclaration
  readonly block: ts.ModuleBlock
}

/** @anchor bescript-ts-syntax */
export class TsSyntax {
  private static readonly brand: string = '__concreteBrand'
  /** @anchor bescript-ts-syntax */
  private constructor() {}

  /**
   * @anchor bescript-ts-syntax
   * @throws {TsSyntaxFailure} TS 视图语法无效。
   */
  public static parse(this: void, text: string): ts.SourceFile {
    const file: ts.SourceFile = TsSyntax.syntax(text)
    const diagnostics: readonly ts.Diagnostic[] = TypeScriptSyntax.diagnostics(file)
    if (diagnostics.length > 0) throw new TsSyntaxFailure('TS 视图语法无效', { diagnostics })
    return file
  }

  /**
   * @anchor bescript-ts-syntax
   * @fallback 官方节点没有修饰符集合时按空集合处理。
   */
  private static modifiers(node: ts.Node): readonly ts.Modifier[] {
    return ts.canHaveModifiers(node)
      ? Option.getOrElse(
          Option.fromNullishOr(ts.getModifiers(node)),
          (): readonly ts.Modifier[] => [],
        )
      : []
  }

  /** @anchor bescript-ts-syntax */
  private static hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
    return TsSyntax.modifiers(node).some((modifier: ts.Modifier): boolean => modifier.kind === kind)
  }

  /** @anchor bescript-ts-syntax */
  private static print(node: ts.Node): string {
    return ts
      .createPrinter()
      .printNode(
        ts.EmitHint.Unspecified,
        node,
        ts.createSourceFile('view.ts', '', ts.ScriptTarget.Latest, false, ts.ScriptKind.TS),
      )
  }

  /** @throws {TsSyntaxFailure} TS 视图根节点无效。 */
  public static namespace(file: ts.SourceFile): TsNamespace {
    const node: ts.Statement = Option.getOrThrow(Option.fromUndefinedOr(file.statements[0]))
    if (
      file.statements.length !== 1 ||
      !ts.isModuleDeclaration(node) ||
      TsSyntax.modifiers(node).length !== 0 ||
      (node.flags & ts.NodeFlags.Namespace) === 0
    )
      throw TsSyntax.unsupported(node)
    const names: string[] = []
    let current: ts.ModuleDeclaration = node
    for (;;) {
      const body: Option.Option<ts.ModuleBody> = Option.fromUndefinedOr(current.body)
      if (!ts.isIdentifier(current.name) || Option.isNone(body)) throw TsSyntax.unsupported(current)
      names.push(current.name.text)
      if (ts.isModuleBlock(body.value))
        return { name: names.join('.'), declaration: node, block: body.value }
      if (!ts.isModuleDeclaration(body.value)) throw TsSyntax.unsupported(body.value)
      current = body.value
    }
  }

  /** @throws {TsSyntaxFailure} TS 视图包含不支持的声明或语句。 */
  public static lift(file: ts.SourceFile): TsViewAst {
    const { name, declaration, block }: TsNamespace = TsSyntax.namespace(file)
    return {
      namespace: name,
      documentation: TsSyntax.readDoc(declaration),
      classes: block.statements.map(
        /** @throws {TsSyntaxFailure} TS 视图类声明无效。 */
        (entry: ts.Statement): TsViewClass => TsSyntax.liftClass(entry, file),
      ),
    }
  }

  /** @throws {TsSyntaxFailure} TS 视图类品牌声明无效。 */
  private static checkBrand(node: ts.ClassDeclaration): void {
    const brand: ts.ClassElement = Option.getOrThrow(Option.fromUndefinedOr(node.members[0]))
    if (!ts.isPropertyDeclaration(brand)) throw TsSyntax.unsupported(brand)
    const type: Option.Option<ts.TypeNode> = Option.fromUndefinedOr(brand.type)
    if (
      !ts.isIdentifier(brand.name) ||
      brand.name.text !== TsSyntax.brand ||
      Option.isNone(type) ||
      !ts.isLiteralTypeNode(type.value) ||
      type.value.literal.kind !== ts.SyntaxKind.TrueKeyword ||
      Option.isSome(Option.fromUndefinedOr(brand.initializer)) ||
      Option.isSome(Option.fromUndefinedOr(brand.questionToken)) ||
      Option.isSome(Option.fromUndefinedOr(brand.exclamationToken)) ||
      TsSyntax.modifiers(brand).length !== 3 ||
      !TsSyntax.hasModifier(brand, ts.SyntaxKind.PublicKeyword) ||
      !TsSyntax.hasModifier(brand, ts.SyntaxKind.DeclareKeyword) ||
      !TsSyntax.hasModifier(brand, ts.SyntaxKind.ReadonlyKeyword)
    )
      throw TsSyntax.unsupported(brand)
  }

  /** @throws {TsSyntaxFailure} TS 视图属性声明无效。 */
  public static liftProperty(member: ts.ClassElement, file: ts.SourceFile): TsViewMember {
    if (!ts.isPropertyDeclaration(member)) throw TsSyntax.unsupported(member)
    const initializer: Option.Option<ts.Expression> = Option.fromUndefinedOr(member.initializer)
    if (
      Option.isNone(initializer) ||
      Option.isSome(Option.fromUndefinedOr(member.type)) ||
      Option.isSome(Option.fromUndefinedOr(member.questionToken)) ||
      Option.isSome(Option.fromUndefinedOr(member.exclamationToken))
    )
      throw TsSyntax.unsupported(member)
    if (!ts.isPrivateIdentifier(member.name))
      return TsSyntax.liftScript(member, initializer.value, file).signature
    if (
      TsSyntax.modifiers(member).length !== 1 ||
      !TsSyntax.hasModifier(member, ts.SyntaxKind.ReadonlyKeyword)
    )
      throw TsSyntax.unsupported(member)
    return new TsViewField(member.name.text, TsSyntax.liftExpression(initializer.value, file, true))
  }

  /** @throws {TsSyntaxFailure} TS 视图类声明无效。 */
  private static liftClass(node: ts.Statement, file: ts.SourceFile): TsViewClass {
    if (!ts.isClassDeclaration(node)) throw TsSyntax.unsupported(node)
    if (
      Option.isSome(Option.fromUndefinedOr(node.typeParameters)) ||
      node.heritageClauses?.length !== 1
    )
      throw TsSyntax.unsupported(node)
    const name: ts.Identifier = Option.getOrThrowWith(
      Option.fromUndefinedOr(node.name),
      (): Error => TsSyntax.unsupported(node),
    )
    const modifiers: readonly ts.Modifier[] = TsSyntax.modifiers(node)
    const clause: ts.HeritageClause = Option.getOrThrow(
      Option.fromUndefinedOr(node.heritageClauses[0]),
    )
    const base: ts.ExpressionWithTypeArguments = Option.getOrThrow(
      Option.fromUndefinedOr(clause.types[0]),
    )
    if (
      modifiers.some(
        (modifier: ts.Modifier): boolean => modifier.kind !== ts.SyntaxKind.ExportKeyword,
      ) ||
      modifiers.length > 1 ||
      clause.token !== ts.SyntaxKind.ExtendsKeyword ||
      clause.types.length !== 1 ||
      Option.isSome(Option.fromUndefinedOr(base.typeArguments))
    )
      throw TsSyntax.unsupported(node)
    TsSyntax.checkBrand(node)
    const members: TsViewMember[] = []
    let events: readonly TsViewEvent[] = []
    for (const member of node.members.slice(1)) {
      if (ts.isSemicolonClassElement(member)) continue
      if (ts.isClassStaticBlockDeclaration(member)) {
        if (events.length > 0) throw TsSyntax.unsupported(member)
        events = TsSyntax.liftEvents(member, file, name.text, (method: TsViewMethod): void => {
          members.push(method)
        })
      } else members.push(TsSyntax.liftProperty(member, file))
    }
    TsSyntax.checkDecorator(node, events)
    return {
      name: name.text,
      exported: modifiers.length === 1,
      base: TsSyntax.liftExpression(base.expression, file),
      members,
      events,
    }
  }

  /** @throws {TsSyntaxFailure} TS 视图方法参数无效。 */
  private static liftParameter(
    parameter: ts.ParameterDeclaration,
    file: ts.SourceFile,
  ): TsViewMethodParameter {
    const type: Option.Option<ts.TypeNode> = Option.fromUndefinedOr(parameter.type)
    if (
      !ts.isIdentifier(parameter.name) ||
      Option.isNone(type) ||
      Option.isSome(Option.fromUndefinedOr(parameter.initializer)) ||
      Option.isSome(Option.fromUndefinedOr(parameter.questionToken)) ||
      Option.isSome(Option.fromUndefinedOr(parameter.dotDotDotToken)) ||
      TsSyntax.modifiers(parameter).length !== 0
    )
      throw TsSyntax.unsupported(parameter)
    return { name: parameter.name.text, type: TsSyntax.liftType(type.value, file) }
  }

  private static readDoc(node: ts.Node): readonly string[] {
    const lines: string[] = []
    for (const doc of ts.getJSDocCommentsAndTags(node)) {
      if (ts.isJSDoc(doc) && typeof doc.comment === 'string') lines.push(...doc.comment.split('\n'))
    }
    return lines
  }

  /** @throws {TsSyntaxFailure} TS 视图脚本表达式无效。 */
  private static scriptExpression(node: ts.Expression, file: ts.SourceFile): ScriptExpression {
    if (
      !ts.isCallExpression(node) ||
      !ts.isCallExpression(node.expression) ||
      !ts.isIdentifier(node.expression.expression) ||
      node.arguments.length !== 1 ||
      node.expression.arguments.length !== 1 ||
      Option.isSome(Option.fromUndefinedOr(node.typeArguments)) ||
      Option.isSome(Option.fromUndefinedOr(node.expression.typeArguments))
    )
      throw TsSyntax.unsupported(node)
    const implementation: ts.Expression = Option.getOrThrow(
      Option.fromUndefinedOr(node.arguments[0]),
    )
    const expression: TsViewExpression = TsSyntax.liftExpression(
      Option.getOrThrow(Option.fromUndefinedOr(node.expression.arguments[0])),
      file,
    )
    if (
      (!ts.isArrowFunction(implementation) && !ts.isFunctionExpression(implementation)) ||
      !(expression instanceof ObjectExpression) ||
      node.expression.expression.text !==
        (TsSyntax.hasModifier(implementation, ts.SyntaxKind.AsyncKeyword)
          ? 'BeScriptAsync'
          : 'BeScript')
    )
      throw TsSyntax.unsupported(node)
    return { implementation, metadata: expression.properties }
  }

  /** @throws {TsSyntaxFailure} TS 视图脚本位置无效。 */
  public static bodyOf(member: ts.ClassElement, file: ts.SourceFile): Option.Option<ts.Block> {
    return Option.map(
      TsSyntax.scriptPosition(member, file),
      (position: TsScriptPosition): ts.Block => position.body,
    )
  }

  /** @throws {TsSyntaxFailure} TS 视图脚本位置无效。 */
  private static scriptPosition(
    member: ts.ClassElement,
    file: ts.SourceFile,
  ): Option.Option<TsScriptPosition> {
    if (!ts.isPropertyDeclaration(member) || !ts.isIdentifier(member.name)) return Option.none()
    const initializer: Option.Option<ts.Expression> = Option.fromUndefinedOr(member.initializer)
    if (Option.isNone(initializer)) return Option.none()
    const { implementation }: ScriptExpression = TsSyntax.scriptExpression(initializer.value, file)
    if (!ts.isBlock(implementation.body)) throw TsSyntax.unsupported(implementation)
    return Option.some({
      name: member.name.text,
      node: member,
      identifier: member.name,
      parameters: implementation.parameters,
      body: implementation.body,
    })
  }

  public static formatView(text: string): string {
    const scanner: ts.Scanner = ts.createScanner(
      ts.ScriptTarget.Latest,
      true,
      ts.LanguageVariant.Standard,
      text,
    )
    const templateLines: Set<number> = new Set()
    let offset: number = text.indexOf('\n')
    let line: number = 0
    for (
      let kind: ts.SyntaxKind = scanner.scan();
      kind !== ts.SyntaxKind.EndOfFileToken;
      kind = scanner.scan()
    ) {
      while (offset >= 0 && offset < scanner.getTokenEnd()) {
        line += 1
        if (
          kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral &&
          offset >= scanner.getTokenStart()
        )
          templateLines.add(line)
        offset = text.indexOf('\n', offset + 1)
      }
    }
    const lines: string[] = text.split('\n').map((line: string, index: number): string => {
      if (templateLines.has(index)) return line
      let leading: number = 0
      while (line.charAt(leading) === ' ') leading += 1
      const content: string = line.slice(leading)
      if (content === '//' + TsSyntax.blank || content === ';') return ''
      return ' '.repeat(Math.floor(leading / 4) * 2 + (leading % 4)) + content
    })
    return lines
      .filter(
        (line: string, index: number): boolean =>
          line.length !== 0 ||
          templateLines.has(index) ||
          ![
            Option.fromUndefinedOr(lines[index - 1]),
            Option.fromUndefinedOr(lines[index + 1]),
          ].some((neighbor: Option.Option<string>): boolean =>
            Option.exists(
              neighbor,
              (text: string): boolean =>
                text.includes('[Globals]') ||
                text.includes('[Script]') ||
                text.includes('[Events]'),
            ),
          ),
      )
      .join('\n')
  }

  /**
   * @throws {TsSyntaxFailure} 脚本声明不符合视图语法。
   * @throws {DuplicateScriptMethodFailure} 同名脚本声明重复。
   */
  public static scriptDeclarations(
    owner: ts.ClassDeclaration,
    file: ts.SourceFile,
  ): ReadonlyMap<string, TsScriptDeclaration> {
    const declarations: Map<string, TsScriptDeclaration> = new Map()
    for (const member of owner.members) {
      if (
        !ts.isPropertyDeclaration(member) ||
        !ts.isIdentifier(member.name) ||
        member.name.text === TsSyntax.brand
      )
        continue
      const initializer: ts.Expression = Option.getOrThrow(
        Option.fromUndefinedOr(member.initializer),
      )
      const script: TsScriptDeclaration = TsSyntax.liftScript(member, initializer, file)
      if (declarations.has(script.signature.name))
        throw new DuplicateScriptMethodFailure(script.signature.name, file.fileName)
      declarations.set(script.signature.name, script)
    }
    return declarations
  }

  /** @throws {TsSyntaxFailure} TS 视图脚本声明无效。 */
  private static liftScript(
    node: ts.PropertyDeclaration,
    initializer: ts.Expression,
    file: ts.SourceFile,
  ): TsScriptDeclaration {
    const visibility: TsViewMethod['visibility'] = TsSyntax.hasModifier(
      node,
      ts.SyntaxKind.PublicKeyword,
    )
      ? MethodVisibility.Public
      : MethodVisibility.Protected
    const modifier: ts.SyntaxKind =
      visibility === MethodVisibility.Public
        ? ts.SyntaxKind.PublicKeyword
        : ts.SyntaxKind.ProtectedKeyword
    if (
      !ts.isIdentifier(node.name) ||
      TsSyntax.modifiers(node).length !== 1 ||
      !TsSyntax.hasModifier(node, modifier)
    )
      throw TsSyntax.unsupported(node)
    const { metadata, implementation }: ScriptExpression = TsSyntax.scriptExpression(
      initializer,
      file,
    )
    if (
      !ts.isArrowFunction(implementation) ||
      !ts.isBlock(implementation.body) ||
      Option.isSome(Option.fromUndefinedOr(implementation.type)) ||
      Option.isSome(Option.fromUndefinedOr(implementation.typeParameters))
    )
      throw TsSyntax.unsupported(implementation)
    const asynchronous: boolean = TsSyntax.hasModifier(implementation, ts.SyntaxKind.AsyncKeyword)
    const retVar: Option.Option<TsViewProperty> = Option.fromUndefinedOr(
      metadata.find((property: TsViewProperty): boolean => property.name === 'retVarType'),
    )
    let returned: TsViewType = TsViewType.voidType
    if (Option.isSome(retVar)) {
      if (
        !(retVar.value.initializer instanceof TextExpression) ||
        retVar.value.initializer.kind !== TextExpressionKind.String
      )
        throw TsSyntax.unsupported(initializer)
      returned = TsViewType.reference(retVar.value.initializer.text, [])
    }
    const signature: TsViewMethod = new TsViewMethod(
      node.name.text,
      visibility,
      asynchronous,
      implementation.parameters.map(
        /** @throws {TsSyntaxFailure} TS 视图方法参数无效。 */
        (parameter: ts.ParameterDeclaration): TsViewMethodParameter =>
          TsSyntax.liftParameter(parameter, file),
      ),
      asynchronous ? TsViewType.reference('Promise', [returned]) : returned,
      TsSyntax.methodBody(implementation.body, file),
      metadata,
      TsSyntax.readDoc(node),
    )
    return { node, body: implementation.body, signature }
  }

  /** @throws {TsSyntaxFailure} TS 视图事件装饰器无效。 */
  private static checkDecorator(node: ts.ClassDeclaration, events: readonly TsViewEvent[]): void {
    const decorators: Option.Option<readonly ts.Decorator[]> = Option.fromUndefinedOr(
      ts.getDecorators(node),
    )
    if (Option.isNone(decorators) && events.length === 0) return
    const list: readonly ts.Decorator[] = Option.getOrThrow(decorators)
    const decorator: ts.Decorator = Option.getOrThrow(Option.fromUndefinedOr(list[0]))
    const call: ts.Expression = decorator.expression
    if (
      list.length !== 1 ||
      !ts.isCallExpression(call) ||
      !ts.isIdentifier(call.expression) ||
      call.expression.text !== 'events' ||
      call.arguments.length !== events.length ||
      call.arguments.some(
        (argument: ts.Expression, index: number): boolean =>
          !ts.isStringLiteral(argument) || argument.text !== events[index]?.registrationName,
      )
    )
      throw TsSyntax.unsupported(decorator)
  }

  /** @throws {TsSyntaxFailure} TS 视图事件注册无效。 */
  private static liftEvents(
    node: ts.ClassStaticBlockDeclaration,
    file: ts.SourceFile,
    className: string,
    addMethod: (method: TsViewMethod) => void,
  ): readonly TsViewEvent[] {
    return node.body.statements.map(
      /** @throws {TsSyntaxFailure} TS 视图事件注册或处理器无效。 */
      (statement: ts.Statement): TsViewEvent => {
        const registration: EventRegistration = TsSyntax.eventRegistration(statement)
        return {
          name: registration.name,
          registrationName: registration.name,
          summary: Option.fromUndefinedOr(TsSyntax.readDoc(statement)[1]),
          handlers: registration.handlers.map(
            /** @throws {TsSyntaxFailure} TS 视图事件处理器无效。 */
            (property: ts.ObjectLiteralElementLike): TsViewEvent['handlers'][number] => {
              const { name, implementation, metadata }: EventHandler = TsSyntax.eventHandler(
                property,
                file,
              )
              const parameters: readonly ts.ParameterDeclaration[] =
                implementation.parameters.slice(1)
              const target: Option.Option<ts.ParameterDeclaration> = Option.fromUndefinedOr(
                implementation.parameters.at(0),
              )
              if (
                Option.isSome(Option.fromUndefinedOr(implementation.name)) ||
                Option.isSome(Option.fromUndefinedOr(implementation.type)) ||
                Option.isSome(Option.fromUndefinedOr(implementation.typeParameters)) ||
                Option.isSome(Option.fromUndefinedOr(implementation.asteriskToken)) ||
                Option.isNone(target)
              )
                throw TsSyntax.unsupported(implementation)
              const receiver: TsViewMethodParameter = TsSyntax.liftParameter(target.value, file)
              if (
                receiver.name !== 'this' ||
                receiver.type.kind !== TsViewTypeKind.Reference ||
                receiver.type.name !== className ||
                receiver.type.arguments.length !== 0
              )
                throw TsSyntax.unsupported(target.value)
              const asynchronous: boolean = TsSyntax.hasModifier(
                implementation,
                ts.SyntaxKind.AsyncKeyword,
              )
              const methodName: string = registration.name + '.' + name
              addMethod(
                new TsViewMethod(
                  methodName,
                  MethodVisibility.Event,
                  asynchronous,
                  parameters.map(
                    /** @throws {TsSyntaxFailure} TS 视图方法参数无效。 */
                    (parameter: ts.ParameterDeclaration): TsViewMethodParameter =>
                      TsSyntax.liftParameter(parameter, file),
                  ),
                  asynchronous
                    ? TsViewType.reference('Promise', [TsViewType.voidType])
                    : TsViewType.voidType,
                  TsSyntax.methodBody(implementation.body, file),
                  metadata,
                  TsSyntax.readDoc(property),
                ),
              )
              return { name, methodName }
            },
          ),
        }
      },
    )
  }

  /** @throws {TsSyntaxFailure} TS 视图事件处理器无效。 */
  private static eventHandler(
    property: ts.ObjectLiteralElementLike,
    file: ts.SourceFile,
  ): EventHandler {
    if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name))
      throw TsSyntax.unsupported(property)
    const { implementation, metadata }: ScriptExpression = TsSyntax.scriptExpression(
      property.initializer,
      file,
    )
    if (!ts.isFunctionExpression(implementation)) throw TsSyntax.unsupported(implementation)
    return { name: property.name.text, node: property, implementation, metadata }
  }

  /** @throws {TsSyntaxFailure} TS 视图事件注册无效。 */
  private static eventRegistration(statement: ts.Statement): EventRegistration {
    if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression))
      throw TsSyntax.unsupported(statement)
    const { expression, arguments: operands }: ts.CallExpression = statement.expression
    const [target, handlerExpression]: readonly ts.Expression[] = operands
    const handlers: Option.Option<ts.Expression> = Option.fromUndefinedOr(handlerExpression)
    const prefix: string = 'registerEvent_'
    if (
      !ts.isPropertyAccessExpression(expression) ||
      !expression.name.text.startsWith(prefix) ||
      expression.expression.kind !== ts.SyntaxKind.ThisKeyword ||
      operands.length !== 2 ||
      target?.kind !== ts.SyntaxKind.ThisKeyword ||
      Option.isNone(handlers) ||
      !ts.isObjectLiteralExpression(handlers.value)
    )
      throw TsSyntax.unsupported(statement)
    return { name: expression.name.text.slice(prefix.length), handlers: handlers.value.properties }
  }

  /** @throws {TsSyntaxFailure} TS 视图脚本位置无效。 */
  public static scriptPositions(
    declaration: ts.ClassDeclaration,
    file: ts.SourceFile,
  ): readonly TsScriptPosition[] {
    const positions: TsScriptPosition[] = []
    for (const member of declaration.members) {
      if (ts.isClassStaticBlockDeclaration(member)) {
        for (const statement of member.body.statements) {
          const registration: EventRegistration = TsSyntax.eventRegistration(statement)
          for (const property of registration.handlers) {
            const { name, node, implementation }: EventHandler = TsSyntax.eventHandler(
              property,
              file,
            )
            positions.push({
              name: registration.name + '.' + name,
              node,
              identifier: node.name,
              parameters: implementation.parameters.slice(1),
              body: implementation.body,
            })
          }
        }
      } else {
        positions.push(...Option.toArray(TsSyntax.scriptPosition(member, file)))
      }
    }
    return positions
  }

  /** @throws {TsSyntaxFailure} TS 视图方法语句无效。 */
  private static methodBody(block: ts.Block, file: ts.SourceFile): TsViewBlock {
    const body: TsViewBlock = TsSyntax.liftBlock(block, file)
    const statements: TsViewStatement[] = [...body.statements]
    const last: Option.Option<TsViewStatement> = Option.fromUndefinedOr(statements.at(-1))
    if (
      Option.isSome(last) &&
      last.value instanceof InstructionStatement &&
      !last.value.disabled &&
      last.value.instruction instanceof ReturnInstruction
    )
      statements[statements.length - 1] = new TerminalStatement(last.value.instruction.expression, {
        source: last.value.source,
        range: last.value.range,
      })
    return { ...body, statements }
  }

  /** @throws {TsSyntaxFailure} TS 视图类型无效。 */
  private static liftType(node: ts.TypeNode, file: ts.SourceFile): TsViewType {
    if (node.kind === ts.SyntaxKind.VoidKeyword) return TsViewType.voidType
    if (!ts.isTypeReferenceNode(node)) throw TsSyntax.unsupported(node)
    return TsViewType.reference(
      node.typeName.getText(file),
      Array.from(
        Option.toArray(Option.fromUndefinedOr(node.typeArguments)).flat(),
        /** @throws {TsSyntaxFailure} TS 视图类型参数无效。 */
        (entry: ts.TypeNode): TsViewType => TsSyntax.liftType(entry, file),
      ),
    )
  }

  private static liftLiteral(
    node: ts.Expression,
    file: ts.SourceFile,
  ): Option.Option<TsViewExpression> {
    if (ts.isIdentifier(node))
      return Option.some(new TextExpression(TextExpressionKind.Identifier, node.text))
    if (ts.isStringLiteral(node))
      return Option.some(new TextExpression(TextExpressionKind.String, node.text))
    if (ts.isNoSubstitutionTemplateLiteral(node))
      return Option.some(new TextExpression(TextExpressionKind.Template, node.text))
    if (node.kind === ts.SyntaxKind.ThisKeyword) return Option.some(ThisExpression.instance)
    if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword)
      return Option.some(
        new TextExpression(
          TextExpressionKind.Boolean,
          node.kind === ts.SyntaxKind.TrueKeyword ? 'true' : 'false',
        ),
      )
    const negative: boolean =
      ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken
    const literal: ts.Expression =
      negative && ts.isPrefixUnaryExpression(node) ? node.operand : node
    const sign: string = negative ? '-' : ''
    if (ts.isNumericLiteral(literal))
      return Option.some(
        new TextExpression(TextExpressionKind.Number, sign + literal.getText(file)),
      )
    if (ts.isBigIntLiteral(literal))
      return Option.some(
        new TextExpression(TextExpressionKind.BigInt, sign + literal.getText(file)),
      )
    return Option.none()
  }

  private static liftAccess(
    node: ts.Expression,
    lift: (entry: ts.Expression) => TsViewExpression,
  ): Option.Option<MemberExpression> {
    if (
      ts.isPropertyAccessExpression(node) &&
      Option.isNone(Option.fromUndefinedOr(node.questionDotToken))
    )
      return Option.some(new MemberExpression(lift(node.expression), node.name.text))
    return Option.none()
  }

  /** @throws {TsSyntaxFailure} TS 视图表达式无效。 */
  private static liftExpression(
    node: ts.Expression,
    file: ts.SourceFile,
    globals: boolean = false,
  ): TsViewExpression {
    /** @throws {TsSyntaxFailure} TS 视图子表达式无效。 */
    const lift: (entry: ts.Expression) => TsViewExpression = (
      entry: ts.Expression,
    ): TsViewExpression => TsSyntax.liftExpression(entry, file)
    const literal: Option.Option<TsViewExpression> = TsSyntax.liftLiteral(node, file)
    if (Option.isSome(literal)) return literal.value
    const access: Option.Option<MemberExpression> = TsSyntax.liftAccess(node, lift)
    if (Option.isSome(access)) return access.value
    if (ts.isCallExpression(node) && Option.isNone(Option.fromUndefinedOr(node.questionDotToken)))
      return new TsViewCall(
        lift(node.expression),
        Array.from(
          Option.toArray(Option.fromUndefinedOr(node.typeArguments)).flat(),
          /** @throws {TsSyntaxFailure} TS 视图调用类型参数无效。 */
          (entry: ts.TypeNode): TsViewType => TsSyntax.liftType(entry, file),
        ),
        node.arguments.map(lift),
      )
    if (ts.isNewExpression(node))
      return new TsViewConstruction(
        lift(node.expression),
        Array.from(
          Option.toArray(Option.fromUndefinedOr(node.typeArguments)).flat(),
          /** @throws {TsSyntaxFailure} TS 视图构造类型参数无效。 */
          (type: ts.TypeNode): TsViewType => TsSyntax.liftType(type, file),
        ),
        Option.getOrThrowWith(Option.fromUndefinedOr(node.arguments), (): Error =>
          TsSyntax.unsupported(node),
        ).map(lift),
      )
    if (ts.isAwaitExpression(node))
      return new UnaryExpression(UnaryExpressionKind.Await, lift(node.expression))
    if (ts.isVoidExpression(node))
      return new UnaryExpression(UnaryExpressionKind.Discard, lift(node.expression))
    if (ts.isParenthesizedExpression(node))
      return new UnaryExpression(UnaryExpressionKind.Parentheses, lift(node.expression))
    if (ts.isAsExpression(node))
      return new AssertionExpression(lift(node.expression), TsSyntax.liftType(node.type, file))

    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken)
      return new AssignmentExpression(lift(node.left), lift(node.right))
    if (ts.isArrayLiteralExpression(node)) return new ArrayExpression(node.elements.map(lift))
    if (ts.isObjectLiteralExpression(node))
      return new ObjectExpression(
        node.properties.map(
          /** @throws {TsSyntaxFailure} TS 视图对象属性无效。 */
          (entry: ts.ObjectLiteralElementLike): TsViewProperty => {
            if (
              !ts.isPropertyAssignment(entry) ||
              (!ts.isIdentifier(entry.name) && (globals || !ts.isStringLiteral(entry.name)))
            )
              throw TsSyntax.unsupported(entry)
            const notes: readonly ts.CommentRange[] = globals
              ? TsSyntax.trivia(file, entry.getFullStart(), entry.getStart(file))
              : []
            if (
              notes.some(
                (note: ts.CommentRange): boolean =>
                  note.kind !== ts.SyntaxKind.SingleLineCommentTrivia,
              )
            )
              throw TsSyntax.unsupported(entry)
            return {
              name: entry.name.text,
              initializer: lift(entry.initializer),
              comment:
                notes.length === 0
                  ? Option.none()
                  : Option.some(
                      notes
                        .map((note: ts.CommentRange): string => TsSyntax.commentText(file, note))
                        .join('\n'),
                    ),
            }
          },
        ),
        globals,
      )
    throw TsSyntax.unsupported(node)
  }

  /** @throws {TsSyntaxFailure} TS 视图语句无效。 */
  private static liftBlock(block: ts.Block, file: ts.SourceFile): TsViewBlock {
    const root: TsViewStatement[] = []
    const projection: BlockProjection = { statements: root, frames: [] }
    const scanner: ts.Scanner = ts.createScanner(ts.ScriptTarget.Latest, false)
    let cursor: number = block.getStart(file) + 1
    const close: ts.Node = Option.getOrThrow(Option.fromUndefinedOr(block.getLastToken(file)))
    for (let index: number = 0; index <= block.statements.length; index += 1) {
      const current: Option.Option<ts.Statement> = Option.fromUndefinedOr(block.statements[index])
      const token: ts.Node = Option.isSome(current) ? current.value : close
      const start: number = token.getStart(file)
      for (const range of TsSyntax.trivia(file, cursor, start, scanner)) {
        projection.statements = TsSyntax.liftTrivia(file, range, projection)
      }
      cursor = token.end
      if (Option.isNone(current)) break
      projection.statements.push(
        TsSyntax.liftBlockStatement(
          current.value,
          file,
          false,
          Option.some({ start, end: token.end }),
        ),
      )
    }
    if (projection.frames.length !== 0) throw new TsSyntaxFailure('禁用控制壳缺少结束标记', {})
    return {
      statements: root,
      multiline:
        file.getLineAndCharacterOfPosition(block.getStart(file)).line !==
        file.getLineAndCharacterOfPosition(close.getStart(file)).line,
    }
  }

  /** @throws {TsSyntaxFailure} TS 视图注释壳无效。 */
  private static liftTrivia(
    file: ts.SourceFile,
    range: ts.CommentRange,
    projection: BlockProjection,
  ): TsViewStatement[] {
    const { statements, frames }: BlockProjection = projection
    const raw: string = TsSyntax.commentText(file, range)
    const position: TsViewStatement['range'] = Option.some({ start: range.pos, end: range.end })
    const source: TsViewStatement['source'] = Option.none()
    if (range.kind === ts.SyntaxKind.SingleLineCommentTrivia) {
      statements.push(
        new CommentStatement(CommentKind.Comment, raw, false, { source, range: position }),
      )
      return statements
    }
    // eslint-disable-next-line no-restricted-properties -- 注释外壳不属于内嵌 TS 语法。
    const text: string = raw.trim()
    if (text.startsWith('@bescript:')) throw new TsSyntaxFailure('TS 视图不接受额外的来源数据', {})
    if (text === '}') return TsSyntax.closeDisabledFrame(projection, range.end)
    const disabled: Option.Option<DisabledInstruction> = TsSyntax.disabledInstruction(
      text,
      position,
    )
    if (Option.isNone(disabled)) {
      statements.push(
        new CommentStatement(CommentKind.Skip, raw, false, { source, range: position }),
      )
      return statements
    }
    if (!disabled.value.shell) {
      statements.push(disabled.value.opening)
      return statements
    }
    frames.push({ opening: disabled.value.opening, parent: statements })
    return []
  }

  /** @throws {TsSyntaxFailure} TS 视图注释壳未配对。 */
  private static closeDisabledFrame(projection: BlockProjection, end: number): TsViewStatement[] {
    const { statements, frames }: BlockProjection = projection
    const frame: Option.Option<DisabledFrame> = Option.fromUndefinedOr(frames.pop())
    if (Option.isNone(frame)) throw new TsSyntaxFailure('禁用控制壳不配对', {})
    const opening: TsViewStatement = frame.value.opening
    if (!(
      opening instanceof InstructionStatement && opening.instruction instanceof ControlInstruction
    ))
      throw new TsSyntaxFailure('禁用开壳必须是控制语句', {})
    frame.value.parent.push(
      new InstructionStatement(
        opening.instruction.withBody({ statements, multiline: true }),
        opening.disabled,
        {
          source: opening.source,
          range: Option.some({
            start: Option.getOrThrow(opening.range).start,
            end,
          }),
        },
      ),
    )
    return frame.value.parent
  }

  /** @throws {TsSyntaxFailure} 禁用代码注释无效。 */
  private static disabledInstruction(
    text: string,
    position: TsViewStatement['range'],
  ): Option.Option<DisabledInstruction> {
    const source: TsViewStatement['source'] = Option.none()
    const scanner: ts.Scanner = ts.createScanner(
      ts.ScriptTarget.Latest,
      true,
      ts.LanguageVariant.Standard,
      text,
    )
    const first: ts.SyntaxKind = scanner.scan()
    const control: boolean =
      first === ts.SyntaxKind.IfKeyword || first === ts.SyntaxKind.WhileKeyword
    const shell: boolean = (control || first === ts.SyntaxKind.VarKeyword) && text.endsWith('{')
    const parsed: ts.SourceFile = TsSyntax.syntax(shell ? text + '}' : text)
    const candidate: Option.Option<ts.Statement> = Option.fromUndefinedOr(parsed.statements[0])
    if (Option.isNone(candidate)) return Option.none()
    if (ts.isVariableStatement(candidate.value) && shell) {
      const condition: ts.Statement = Option.getOrThrow(
        Option.fromUndefinedOr(parsed.statements[1]),
      )
      if (
        parsed.statements.length !== 2 ||
        !(ts.isIfStatement(condition) || ts.isWhileStatement(condition))
      )
        throw TsSyntax.unsupported(candidate.value)
      return Option.some({
        opening: new InstructionStatement(
          TsSyntax.liftConditionBinding(
            candidate.value,
            condition.expression,
            ts.isIfStatement(condition) ? condition.thenStatement : condition.statement,
            parsed,
            ts.isWhileStatement(condition),
          ),
          true,
          { source, range: position },
        ),
        shell,
      })
    }
    if (
      ts.isVariableStatement(candidate.value) ||
      control ||
      ts.isBreakOrContinueStatement(candidate.value) ||
      ts.isReturnStatement(candidate.value) ||
      (ts.isExpressionStatement(candidate.value) && !ts.isIdentifier(candidate.value.expression))
    ) {
      if (parsed.statements.length !== 1) throw new TsSyntaxFailure('禁用块必须是一个语句', {})
      return Option.some({
        opening: TsSyntax.liftBlockStatement(candidate.value, parsed, true, position),
        shell,
      })
    }
    return Option.none()
  }

  /** @throws {TsSyntaxFailure} TS 视图语句无效。 */
  private static liftBlockStatement(
    statement: ts.Statement,
    file: ts.SourceFile,
    disabled: boolean = false,
    range: TsViewStatement['range'] = Option.some({
      start: statement.getStart(file),
      end: statement.end,
    }),
  ): TsViewStatement {
    const source: TsViewStatement['source'] = Option.none()
    if (ts.isVariableStatement(statement)) {
      const declaration: ts.VariableDeclaration = Option.getOrThrow(
        Option.fromUndefinedOr(statement.declarationList.declarations[0]),
      )
      const type: Option.Option<ts.TypeNode> = Option.fromUndefinedOr(declaration.type)
      if (
        (statement.declarationList.flags & ts.NodeFlags.BlockScoped) !== 0 ||
        statement.declarationList.declarations.length !== 1 ||
        TsSyntax.modifiers(statement).length !== 0 ||
        !ts.isIdentifier(declaration.name) ||
        Option.isNone(type) ||
        Option.isSome(Option.fromUndefinedOr(declaration.exclamationToken))
      )
        throw TsSyntax.unsupported(statement)
      return new VariableStatement(
        declaration.name.text,
        TsSyntax.liftType(type.value, file),
        { source, range },
        Option.map(
          Option.fromUndefinedOr(declaration.initializer),
          /** @throws {TsSyntaxFailure} 初始化表达式无效。 */
          (initializer: ts.Expression): TsViewExpression =>
            TsSyntax.liftExpression(initializer, file),
        ),
        disabled,
      )
    }
    return new InstructionStatement(TsSyntax.liftInstruction(statement, file), disabled, {
      source,
      range,
    })
  }

  /** @throws {TsSyntaxFailure} TS 视图指令无效。 */
  private static liftInstruction(node: ts.Statement, file: ts.SourceFile): TsViewInstruction {
    if (ts.isExpressionStatement(node))
      return new ExpressionInstruction(TsSyntax.liftExpression(node.expression, file))
    if (ts.isReturnStatement(node))
      return new ReturnInstruction(
        Option.map(
          Option.fromUndefinedOr(node.expression),
          /** @throws {TsSyntaxFailure} 返回表达式无效。 */
          (value: ts.Expression): TsViewExpression => TsSyntax.liftExpression(value, file),
        ),
      )
    if (ts.isBreakOrContinueStatement(node) && Option.isNone(Option.fromUndefinedOr(node.label)))
      return new JumpInstruction(ts.isBreakStatement(node) ? JumpKind.Break : JumpKind.Continue)
    const control: Option.Option<BoundControlSyntax> = TsSyntax.boundControl(node)
    if (Option.isSome(control)) {
      const { binding, condition, body }: BoundControlSyntax = control.value
      return TsSyntax.liftConditionBinding(
        binding,
        condition.expression,
        body,
        file,
        ts.isWhileStatement(node),
      )
    }
    if (ts.isIfStatement(node) || ts.isWhileStatement(node)) {
      const body: ts.Statement = ts.isIfStatement(node) ? node.thenStatement : node.statement
      if (
        !ts.isBlock(body) ||
        (ts.isIfStatement(node) && Option.isSome(Option.fromUndefinedOr(node.elseStatement)))
      )
        throw TsSyntax.unsupported(node)
      return new ControlInstruction(
        ts.isIfStatement(node) ? ControlKind.If : ControlKind.While,
        TsSyntax.liftExpression(node.expression, file),
        TsSyntax.liftBlock(body, file),
      )
    }
    throw TsSyntax.unsupported(node)
  }

  public static boundControl(statement: ts.Statement): Option.Option<BoundControlSyntax> {
    const block: ts.Statement =
      ts.isWhileStatement(statement) && statement.expression.kind === ts.SyntaxKind.TrueKeyword
        ? statement.statement
        : statement
    if (!ts.isBlock(block) || block.statements.length !== 2) return Option.none()
    const binding: Option.Option<ts.Statement> = Option.fromUndefinedOr(block.statements.at(0))
    const condition: Option.Option<ts.Statement> = Option.fromUndefinedOr(block.statements.at(1))
    if (
      Option.isNone(binding) ||
      !ts.isVariableStatement(binding.value) ||
      Option.isNone(condition) ||
      !ts.isIfStatement(condition.value) ||
      !ts.isBlock(condition.value.thenStatement)
    )
      return Option.none()
    const alternative: Option.Option<ts.Statement> = Option.fromUndefinedOr(
      condition.value.elseStatement,
    )
    if (ts.isWhileStatement(statement)) {
      if (
        Option.isNone(alternative) ||
        !ts.isBreakStatement(alternative.value) ||
        Option.isSome(Option.fromUndefinedOr(alternative.value.label))
      )
        return Option.none()
    } else if (Option.isSome(alternative)) {
      return Option.none()
    }
    return Option.some({
      binding: binding.value,
      condition: condition.value,
      body: condition.value.thenStatement,
    })
  }

  /** @throws {TsSyntaxFailure} TS 视图条件绑定无效。 */
  private static liftConditionBinding(
    binding: ts.VariableStatement,
    condition: ts.Expression,
    body: ts.Statement,
    file: ts.SourceFile,
    loop: boolean,
  ): ControlInstruction {
    const variable: TsViewStatement = TsSyntax.liftBlockStatement(binding, file)
    if (
      !(variable instanceof VariableStatement) ||
      Option.isNone(variable.initializer) ||
      !ts.isIdentifier(condition) ||
      condition.text !== variable.name ||
      !ts.isBlock(body)
    )
      throw TsSyntax.unsupported(condition)
    return new ControlInstruction(
      loop ? ControlKind.While : ControlKind.If,
      new AssignmentExpression(
        new TextExpression(TextExpressionKind.Identifier, variable.name),
        variable.initializer.value,
      ),
      TsSyntax.liftBlock(body, file),
      Option.some(variable.type),
    )
  }

  public static syntax(text: string, relativePath: string = 'view.ts'): ts.SourceFile {
    return ts.createSourceFile(relativePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  }

  public static trivia(
    file: ts.SourceFile,
    start: number,
    end: number,
    scanner: ts.Scanner = ts.createScanner(ts.ScriptTarget.Latest, false),
  ): readonly ts.CommentRange[] {
    if (start === end) return []
    scanner.setText(file.text, start, end - start)
    const ranges: ts.CommentRange[] = []
    for (
      let kind: ts.SyntaxKind = scanner.scan();
      kind !== ts.SyntaxKind.EndOfFileToken;
      kind = scanner.scan()
    )
      if (
        kind === ts.SyntaxKind.SingleLineCommentTrivia ||
        kind === ts.SyntaxKind.MultiLineCommentTrivia
      )
        ranges.push({
          kind,
          pos: scanner.getTokenStart(),
          end: scanner.getTokenEnd(),
          hasTrailingNewLine: false,
        })
    return ranges
  }

  private static commentText(file: ts.SourceFile, range: ts.CommentRange): string {
    return file.text.slice(
      range.pos + 2,
      range.end - (range.kind === ts.SyntaxKind.MultiLineCommentTrivia ? 2 : 0),
    )
  }

  private static unsupported(node: ts.Node): TsSyntaxFailure<UnsupportedSyntax> {
    return new TsSyntaxFailure('TS 节点不属于零件视图子集', { kind: String(node.kind) })
  }

  /** @throws {TsSyntaxFailure} 视图包含无法转换的语法。 */
  public static lower(view: TsViewAst, references: readonly string[] = []): ts.SourceFile {
    const [root, ...segments]: string[] = view.namespace.split('.')
    let body: ts.NamespaceBody = ts.factory.createModuleBlock(view.classes.map(TsSyntax.lowerClass))
    for (const segment of segments.reverse()) {
      const identifier: ts.Identifier = ts.factory.createIdentifier(segment)
      const nested: ts.ModuleDeclaration = ts.factory.createModuleDeclaration(
        undefined,
        identifier,
        body,
        ts.NodeFlags.Namespace | ts.NodeFlags.NestedNamespace,
      )
      body = Object.assign(nested, { name: identifier, body })
    }
    const namespace: ts.ModuleDeclaration = ts.factory.createModuleDeclaration(
      undefined,
      ts.factory.createIdentifier(Option.getOrThrow(Option.fromUndefinedOr(root))),
      body,
      ts.NodeFlags.Namespace,
    )
    for (const relativePath of references)
      ts.addSyntheticLeadingComment(
        namespace,
        ts.SyntaxKind.SingleLineCommentTrivia,
        '/ <reference path="' + relativePath + '" />',
        true,
      )
    TsSyntax.document(namespace, view.documentation)
    ts.addSyntheticLeadingComment(
      namespace,
      ts.SyntaxKind.SingleLineCommentTrivia,
      TsSyntax.blank,
      true,
    )
    return ts.factory.updateSourceFile(TsSyntax.syntax(''), [namespace])
  }

  /**
   * @throws {TsSyntaxFailure} 类包含无法转换的成员或基类表达式。
   * @throws {Failure<"ts-view-strings", {}>} TS 字符串生成必须产生一个官方字面量。
   */
  private static lowerClass(this: void, node: TsViewClass): ts.ClassDeclaration {
    const modifiers: ts.ModifierLike[] = []
    if (node.events.length > 0)
      modifiers.push(
        ts.factory.createDecorator(
          ts.factory.createCallExpression(
            ts.factory.createIdentifier('events'),
            undefined,
            node.events.map(
              /**
               * @throws {Failure<"ts-view-strings", {}>} TS 字符串生成必须产生一个官方字面量。
               */
              (event: TsViewEvent): ts.StringLiteral =>
                TsViewStrings.literal(event.registrationName),
            ),
          ),
        ),
      )
    if (node.exported) modifiers.push(ts.factory.createModifier(ts.SyntaxKind.ExportKeyword))
    const fields: ts.ClassElement[] = []
    const scripts: ts.ClassElement[] = []
    const events: ts.ClassElement[] = []
    for (const member of node.members) {
      if (member instanceof TsViewField)
        fields.push(
          ts.factory.createPropertyDeclaration(
            [ts.factory.createModifier(ts.SyntaxKind.ReadonlyKeyword)],
            ts.factory.createPrivateIdentifier(member.name),
            undefined,
            undefined,
            TsSyntax.lowerExpression(member.initializer),
          ),
        )
      else if (member instanceof TsViewMethod && member.visibility !== MethodVisibility.Event)
        scripts.push(TsSyntax.lowerScript(member))
    }
    if (node.events.length > 0) events.push(TsSyntax.lowerEvents(node))
    return ts.factory.createClassDeclaration(
      modifiers,
      node.name,
      undefined,
      [
        ts.factory.createHeritageClause(ts.SyntaxKind.ExtendsKeyword, [
          ts.factory.createExpressionWithTypeArguments(
            TsSyntax.lowerExpression(node.base),
            undefined,
          ),
        ]),
      ],
      [
        ts.factory.createPropertyDeclaration(
          [
            ts.factory.createModifier(ts.SyntaxKind.PublicKeyword),
            ts.factory.createModifier(ts.SyntaxKind.DeclareKeyword),
            ts.factory.createModifier(ts.SyntaxKind.ReadonlyKeyword),
          ],
          TsSyntax.brand,
          undefined,
          ts.factory.createLiteralTypeNode(ts.factory.createTrue()),
          undefined,
        ),
        ...TsSyntax.section('Globals', fields),
        ...TsSyntax.section('Script', scripts),
        ...TsSyntax.section('Events', events),
      ],
    )
  }

  private static section(
    name: string,
    members: readonly ts.ClassElement[],
  ): readonly ts.ClassElement[] {
    return [
      TsSyntax.sectionBoundary(TsSyntax.blank),
      TsSyntax.sectionBoundary(' [' + name + '] BEGIN'),
      ...members,
      TsSyntax.sectionBoundary(' [' + name + '] END'),
    ]
  }

  private static sectionBoundary(text: string): ts.SemicolonClassElement {
    return ts.addSyntheticLeadingComment(
      ts.factory.createSemicolonClassElement(),
      ts.SyntaxKind.SingleLineCommentTrivia,
      text,
      true,
    )
  }

  /** @throws {TsSyntaxFailure} 脚本包含无法转换的语句或元数据。 */
  private static lowerScript(node: TsViewMethod): ts.PropertyDeclaration {
    const implementation: ts.ArrowFunction = ts.factory.createArrowFunction(
      TsSyntax.asyncModifier(node.asynchronous),
      undefined,
      node.parameters.map(TsSyntax.lowerParameter),
      undefined,
      undefined,
      TsSyntax.lowerBlock(node.body),
    )
    const property: ts.PropertyDeclaration = ts.factory.createPropertyDeclaration(
      [
        ts.factory.createModifier(
          node.visibility === MethodVisibility.Public
            ? ts.SyntaxKind.PublicKeyword
            : ts.SyntaxKind.ProtectedKeyword,
        ),
      ],
      node.name,
      undefined,
      undefined,
      TsSyntax.lowerScriptExpression(node, implementation),
    )
    return TsSyntax.document(property, node.documentation)
  }

  private static asyncModifier(asynchronous: boolean): readonly ts.Modifier[] {
    return asynchronous ? [ts.factory.createModifier(ts.SyntaxKind.AsyncKeyword)] : []
  }

  private static lowerParameter(
    this: void,
    node: TsViewMethod['parameters'][number],
  ): ts.ParameterDeclaration {
    return ts.factory.createParameterDeclaration(
      undefined,
      undefined,
      node.name,
      undefined,
      TsSyntax.lowerType(node.type),
    )
  }

  /** @throws {TsSyntaxFailure} 脚本元数据包含无法转换的表达式。 */
  private static lowerScriptExpression(
    node: TsViewMethod,
    implementation: ScriptImplementation,
  ): ts.CallExpression {
    const wrapper: ts.CallExpression = ts.factory.createCallExpression(
      ts.factory.createIdentifier(node.asynchronous ? 'BeScriptAsync' : 'BeScript'),
      undefined,
      [ts.factory.createObjectLiteralExpression(node.metadata.map(TsSyntax.lowerProperty), false)],
    )
    return ts.factory.createCallExpression(wrapper, undefined, [implementation])
  }

  /** @throws {TsSyntaxFailure} 事件脚本包含无法转换的语句或元数据。 */
  private static lowerEvents(node: TsViewClass): ts.ClassStaticBlockDeclaration {
    const methods: Map<string, TsViewMethod> = new Map()
    for (const member of node.members)
      if (member instanceof TsViewMethod && member.visibility === MethodVisibility.Event)
        methods.set(member.name, member)
    const statements: ts.Statement[] = []
    for (const event of node.events) {
      if (statements.length > 0) statements.push(TsSyntax.lowerComment(TsSyntax.blank, false))
      const members: readonly ts.PropertyAssignment[] = event.handlers.map(
        /** @throws {TsSyntaxFailure} 事件处理器包含无法转换的语句或元数据。 */
        (handler: TsViewEvent['handlers'][number]): ts.PropertyAssignment => {
          const method: TsViewMethod = Option.getOrThrow(
            Option.fromUndefinedOr(methods.get(handler.methodName)),
          )
          const args: ts.ParameterDeclaration[] = [
            TsSyntax.lowerParameter({
              name: 'this',
              type: TsViewType.reference(node.name, []),
            }),
            ...method.parameters.map(TsSyntax.lowerParameter),
          ]
          const implementation: ts.FunctionExpression = ts.factory.createFunctionExpression(
            TsSyntax.asyncModifier(method.asynchronous),
            undefined,
            undefined,
            undefined,
            args,
            undefined,
            TsSyntax.lowerBlock(method.body),
          )
          return TsSyntax.document(
            ts.factory.createPropertyAssignment(
              handler.name,
              TsSyntax.lowerScriptExpression(method, implementation),
            ),
            method.documentation,
          )
        },
      )
      const statement: ts.ExpressionStatement = ts.factory.createExpressionStatement(
        ts.factory.createCallExpression(
          ts.factory.createPropertyAccessExpression(
            ts.factory.createThis(),
            'registerEvent_' + event.registrationName,
          ),
          undefined,
          [
            ts.factory.createThis(),
            ts.factory.createObjectLiteralExpression(members, members.length > 0),
          ],
        ),
      )
      statements.push(
        TsSyntax.document(statement, ['event: ' + event.name, ...Option.toArray(event.summary)]),
      )
    }
    return ts.factory.createClassStaticBlockDeclaration(ts.factory.createBlock(statements, true))
  }

  private static readonly blank: string = ' @toolkit-view-blank'

  private static document<Node extends ts.Node>(node: Node, lines: readonly string[]): Node {
    if (lines.length > 0)
      ts.addSyntheticLeadingComment(
        node,
        ts.SyntaxKind.MultiLineCommentTrivia,
        '*\n' +
          lines.map((line: string): string => ' * ' + line.replaceAll('*/', '* /')).join('\n') +
          '\n ',
        true,
      )
    return node
  }

  private static lowerType(this: void, node: TsViewType): ts.TypeNode {
    if (node.kind === TsViewTypeKind.Void)
      return ts.factory.createKeywordTypeNode(ts.SyntaxKind.VoidKeyword)
    const [head, ...tail]: string[] = node.name.split('.')
    const name: ts.EntityName = tail.reduce(
      (left: ts.EntityName, right: string): ts.EntityName =>
        ts.factory.createQualifiedName(left, right),
      ts.factory.createIdentifier(Option.getOrThrow(Option.fromUndefinedOr(head))),
    )
    return ts.factory.createTypeReferenceNode(
      name,
      node.arguments.length > 0 ? node.arguments.map(TsSyntax.lowerType) : undefined,
    )
  }

  /**
   * @throws {Failure<"ts-view-strings", {}>} TS 字符串生成必须产生一个官方字面量。
   */
  private static lowerText(node: TextExpression): ts.Expression {
    switch (node.kind) {
      case TextExpressionKind.Identifier:
        return ts.factory.createIdentifier(node.text)
      case TextExpressionKind.String:
        return TsViewStrings.literal(node.text)
      case TextExpressionKind.Number:
      case TextExpressionKind.BigInt: {
        const negative: boolean = node.text.startsWith('-')
        const text: string = negative ? node.text.slice(1) : node.text
        const literal: ts.Expression =
          node.kind === TextExpressionKind.BigInt
            ? ts.factory.createBigIntLiteral(text)
            : ts.factory.createNumericLiteral(text)
        return negative
          ? ts.factory.createPrefixUnaryExpression(ts.SyntaxKind.MinusToken, literal)
          : literal
      }
      case TextExpressionKind.Boolean:
        return node.text === 'true' ? ts.factory.createTrue() : ts.factory.createFalse()
      case TextExpressionKind.Template:
        return ts.setEmitFlags(
          ts.factory.createNoSubstitutionTemplateLiteral(node.text),
          ts.EmitFlags.NoAsciiEscaping,
        )
    }
  }

  /**
   * @throws {TsSyntaxFailure} 成员的接收者表达式无法转换。
   * @throws {Failure<"ts-view-strings", {}>} TS 字符串生成必须产生一个官方字面量。
   */
  private static lowerMember(node: MemberExpression): ts.Expression {
    const owner: ts.Expression = TsSyntax.lowerExpression(node.expression)
    return ts.factory.createPropertyAccessExpression(
      owner,
      node.name.startsWith('#') ? ts.factory.createPrivateIdentifier(node.name) : node.name,
    )
  }

  /**
   * @throws {TsSyntaxFailure} TS 视图表达式无效。
   * @throws {Failure<"ts-view-strings", {}>} 字符串字面量无法往返。
   */
  private static lowerExpression(this: void, node: TsViewExpression): ts.Expression {
    if (node instanceof TextExpression) return TsSyntax.lowerText(node)
    if (node instanceof ThisExpression) return ts.factory.createThis()
    if (node instanceof MemberExpression) return TsSyntax.lowerMember(node)
    if (node instanceof TsViewInvocation) {
      const callee: ts.Expression = TsSyntax.lowerExpression(node.expression)
      const typeArguments: Parameters<typeof ts.factory.createCallExpression>[1] =
        node.typeArguments.length === 0 ? undefined : node.typeArguments.map(TsSyntax.lowerType)
      const values: readonly ts.Expression[] = node.arguments.map(TsSyntax.lowerExpression)
      return node instanceof TsViewConstruction
        ? ts.factory.createNewExpression(callee, typeArguments, values)
        : ts.factory.createCallExpression(callee, typeArguments, values)
    }
    if (node instanceof UnaryExpression) {
      const expression: ts.Expression = TsSyntax.lowerExpression(node.expression)
      switch (node.kind) {
        case UnaryExpressionKind.Await:
          return ts.factory.createAwaitExpression(expression)
        case UnaryExpressionKind.Discard:
          return ts.factory.createVoidExpression(expression)
        case UnaryExpressionKind.Parentheses:
          return ts.factory.createParenthesizedExpression(expression)
      }
    }
    if (node instanceof AssertionExpression)
      return ts.factory.createAsExpression(
        TsSyntax.lowerExpression(node.expression),
        TsSyntax.lowerType(node.type),
      )
    if (node instanceof AssignmentExpression)
      return ts.factory.createAssignment(
        TsSyntax.lowerExpression(node.left),
        TsSyntax.lowerExpression(node.right),
      )
    if (node instanceof ArrayExpression)
      return ts.factory.createArrayLiteralExpression(
        node.elements.map(TsSyntax.lowerExpression),
        true,
      )
    if (node instanceof ObjectExpression)
      return ts.factory.createObjectLiteralExpression(
        ts.factory.createNodeArray(node.properties.map(TsSyntax.lowerProperty), node.multiline),
        node.multiline,
      )
    throw new TsSyntaxFailure('未知的视图表达式', {})
  }

  /**
   * @throws {TsSyntaxFailure} 属性的初始化表达式无法转换。
   * @throws {Failure<"ts-view-strings", {}>} TS 字符串生成必须产生一个官方字面量。
   */
  private static lowerProperty(this: void, node: TsViewProperty): ts.PropertyAssignment {
    const property: ts.PropertyAssignment = ts.factory.createPropertyAssignment(
      node.name,
      TsSyntax.lowerExpression(node.initializer),
    )
    if (Option.isSome(node.comment))
      for (const line of node.comment.value.split('\n'))
        ts.addSyntheticLeadingComment(property, ts.SyntaxKind.SingleLineCommentTrivia, line, true)
    return property
  }

  /** @throws {TsSyntaxFailure} 语句块包含无法转换的语句。 */
  private static lowerBlock(this: void, body: TsViewBlock): ts.Block {
    const block: ts.Block = ts.factory.createBlock(
      body.statements.flatMap(TsSyntax.lowerStatement),
      body.multiline,
    )
    return body.multiline ? block : ts.setEmitFlags(block, ts.EmitFlags.SingleLine)
  }

  /**
   * @throws {TsSyntaxFailure} TS 视图语句无效。
   * @throws {Failure<"ts-view-ast", {}>} 语句块或指令无法投影。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 语句降低失败。
   */
  private static lowerStatement(this: void, node: TsViewStatement): readonly ts.Statement[] {
    if (node instanceof TerminalStatement)
      return [TsSyntax.lowerInstruction(new ReturnInstruction(node.expression))]
    if (node instanceof VariableStatement) {
      const variable: ts.VariableStatement = TsSyntax.lowerVariable(
        ts.factory.createIdentifier(node.name),
        node.type,
        Option.map(node.initializer, TsSyntax.lowerExpression),
      )
      return [
        node.disabled
          ? TsSyntax.lowerComment(' ' + TsSyntax.print(variable) + ' ', true)
          : variable,
      ]
    }
    if (node instanceof CommentStatement)
      return [TsSyntax.lowerComment(node.text, node.kind === CommentKind.Skip || node.disabled)]
    if (!(node instanceof InstructionStatement)) throw new TsSyntaxFailure('未知的视图语句', {})
    const instruction: TsViewInstruction = node.instruction
    if (instruction instanceof ControlInstruction && Option.isSome(instruction.bindingType))
      return TsSyntax.lowerBoundControl(instruction, instruction.bindingType.value, node.disabled)
    if (!node.disabled) return [TsSyntax.lowerInstruction(instruction)]
    if (instruction instanceof ControlInstruction) {
      const opening: string = TsSyntax.print(
        TsSyntax.lowerInstruction(instruction.withBody({ statements: [], multiline: false })),
      )
      return [
        TsSyntax.lowerComment(' ' + opening.slice(0, -1) + ' ', true),
        ...instruction.body.statements.flatMap(TsSyntax.lowerStatement),
        TsSyntax.lowerComment(' } ', true),
      ]
    }
    return [
      TsSyntax.lowerComment(
        ' ' + TsSyntax.print(TsSyntax.lowerInstruction(instruction)) + ' ',
        true,
      ),
    ]
  }

  private static lowerVariable(
    name: ts.Identifier,
    type: TsViewType,
    initializer: Option.Option<ts.Expression>,
  ): ts.VariableStatement {
    return ts.factory.createVariableStatement(
      undefined,
      ts.factory.createVariableDeclarationList([
        ts.factory.createVariableDeclaration(
          name,
          undefined,
          TsSyntax.lowerType(type),
          Option.getOrUndefined(initializer),
        ),
      ]),
    )
  }

  /**
   * @throws {TsSyntaxFailure} 条件绑定或语句块无法转换。
   * @throws {Failure<"ts-view-ast", {}>} 条件初始化必须绑定局部变量。
   * @throws {Failure<"ts-view-strings", {}>} TS 字符串生成必须产生一个官方字面量。
   */
  private static lowerBoundControl(
    node: ControlInstruction,
    type: TsViewType,
    disabled: boolean,
  ): readonly ts.Statement[] {
    const { name, initializer }: LocalAssignment = node.localAssignment()
    const variable: ts.Identifier = ts.factory.createIdentifier(name)
    const binding: ts.VariableStatement = TsSyntax.lowerVariable(
      variable,
      type,
      Option.some(TsSyntax.lowerExpression(initializer)),
    )
    const loop: boolean = node.kind === ControlKind.While
    if (disabled) {
      const empty: ts.Block = ts.factory.createBlock([], false)
      const shell: ts.Statement = loop
        ? ts.factory.createWhileStatement(variable, empty)
        : ts.factory.createIfStatement(variable, empty)
      return [
        TsSyntax.lowerComment(
          ' ' + TsSyntax.print(binding) + ' ' + TsSyntax.print(shell).slice(0, -1) + ' ',
          true,
        ),
        ...node.body.statements.flatMap(TsSyntax.lowerStatement),
        TsSyntax.lowerComment(' } ', true),
      ]
    }
    const guarded: ts.IfStatement = ts.factory.createIfStatement(
      variable,
      TsSyntax.lowerBlock(node.body),
      loop ? ts.factory.createBreakStatement() : undefined,
    )
    const block: ts.Block = ts.factory.createBlock([binding, guarded], true)
    // Keep initialization inside the loop so continue also reevaluates the original call.
    return [loop ? ts.factory.createWhileStatement(ts.factory.createTrue(), block) : block]
  }

  /**
   * @throws {TsSyntaxFailure} TS 视图指令无效。
   * @throws {Failure<"ts-view-strings", {}>} TS 字符串生成必须产生一个官方字面量。
   */
  private static lowerInstruction(this: void, node: TsViewInstruction): ts.Statement {
    if (node instanceof ExpressionInstruction)
      return ts.factory.createExpressionStatement(TsSyntax.lowerExpression(node.expression))
    if (node instanceof ControlInstruction) {
      const expression: ts.Expression = TsSyntax.lowerExpression(node.expression)
      const body: ts.Block = TsSyntax.lowerBlock(node.body)
      return node.kind === ControlKind.If
        ? ts.factory.createIfStatement(expression, body)
        : ts.factory.createWhileStatement(expression, body)
    }
    if (node instanceof JumpInstruction)
      return node.kind === JumpKind.Break
        ? ts.factory.createBreakStatement()
        : ts.factory.createContinueStatement()
    if (node instanceof ReturnInstruction)
      return ts.factory.createReturnStatement(
        Option.getOrUndefined(Option.map(node.expression, TsSyntax.lowerExpression)),
      )
    throw new TsSyntaxFailure('未知的视图指令', {})
  }

  /** @throws {TsSyntaxFailure} TS 视图注释无效。 */
  private static lowerComment(text: string, multiline: boolean): ts.Statement {
    if (multiline && text.includes('*/'))
      throw new TsSyntaxFailure('禁用块注释正文不能含有块注释结束符', {})
    return ts.addSyntheticLeadingComment(
      ts.factory.createNotEmittedStatement(ts.factory.createEmptyStatement()),
      multiline ? ts.SyntaxKind.MultiLineCommentTrivia : ts.SyntaxKind.SingleLineCommentTrivia,
      text,
      true,
    )
  }
}
