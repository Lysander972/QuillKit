import { Option } from 'effect'
import ts from 'typescript'

export class FieldPresence {
  private readonly writes: Map<ts.Declaration, boolean> = new Map()

  private constructor(private readonly checker: ts.TypeChecker) {}

  public static check(
    program: ts.Program,
    sources: readonly ts.SourceFile[],
  ): readonly ts.Declaration[] {
    const analysis: FieldPresence = new FieldPresence(program.getTypeChecker())
    for (const source of sources) analysis.visit(source)
    const violations: ts.Declaration[] = []
    for (const [field, present] of analysis.writes) {
      if (present && sources.includes(field.getSourceFile())) violations.push(field)
    }
    return violations
  }

  private visit(node: ts.Node): void {
    if (ts.isPropertyDeclaration(node)) {
      const initial: Option.Option<ts.Expression> = Option.fromUndefinedOr(node.initializer)
      if (Option.isSome(initial)) this.record(node, initial.value)
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken)
      this.assignment(node.left, node.right)
    if (ts.isObjectLiteralExpression(node)) {
      const context: Option.Option<ts.Type> = Option.fromUndefinedOr(
        this.checker.getContextualType(node),
      )
      if (Option.isSome(context)) this.literal(node, context.value)
    }
    if (ts.isCallExpression(node)) this.boxedLiteral(node)
    ts.forEachChild(node, (child: ts.Node): void => {
      this.visit(child)
    })
  }

  private assignment(left: ts.Expression, value: ts.Expression): void {
    let target: ts.Expression = left
    while (ts.isParenthesizedExpression(target)) target = target.expression
    if (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target))
      this.write(
        this.checker.getSymbolAtLocation(
          ts.isPropertyAccessExpression(target) ? target.name : target.argumentExpression,
        ),
        value,
      )
  }

  private boxedLiteral(call: ts.CallExpression): void {
    const argument: Option.Option<ts.Expression> = Option.fromUndefinedOr(call.arguments[0])
    if (Option.isNone(argument) || !ts.isObjectLiteralExpression(argument.value)) return
    const context: Option.Option<ts.Type> = Option.fromUndefinedOr(
      this.checker.getContextualType(call),
    )
    if (Option.isNone(context) || !context.value.isUnion()) return
    for (const part of context.value.types) {
      if (!FieldPresence.variant(part, 'Some')) continue
      const payload: ts.Symbol = Option.getOrThrow(
        Option.fromUndefinedOr(part.getProperty('value')),
      )
      this.literal(argument.value, this.checker.getTypeOfSymbolAtLocation(payload, call))
    }
  }

  private literal(node: ts.ObjectLiteralExpression, context: ts.Type): void {
    for (const member of node.properties) {
      if (ts.isSpreadAssignment(member)) {
        for (const property of this.checker.getTypeAtLocation(member.expression).getProperties())
          this.write(context.getProperty(property.name), member.expression)
      } else if (ts.isPropertyAssignment(member) || ts.isShorthandPropertyAssignment(member)) {
        if (ts.isComputedPropertyName(member.name)) continue
        this.write(
          context.getProperty(member.name.text),
          ts.isPropertyAssignment(member) ? member.initializer : member.name,
        )
      }
    }
  }

  private write(
    symbol: ReturnType<ts.TypeChecker['getSymbolAtLocation']>,
    value: ts.Expression,
  ): void {
    const declarations: Option.Option<readonly ts.Declaration[]> = Option.fromUndefinedOr(
      symbol?.declarations,
    )
    if (Option.isNone(declarations)) return
    for (const field of declarations.value) this.record(field, value)
  }

  private record(field: ts.Declaration, value: ts.Expression): void {
    if (!ts.isPropertyDeclaration(field) && !ts.isPropertySignature(field)) return
    if (this.writes.get(field) === false || field.getSourceFile().isDeclarationFile) return
    const annotation: Option.Option<ts.TypeNode> = Option.fromUndefinedOr(field.type)
    if (Option.isSome(annotation) && ts.isIndexedAccessTypeNode(annotation.value)) {
      const index: ts.TypeNode = annotation.value.indexType
      if (ts.isLiteralTypeNode(index) && ts.isStringLiteral(index.literal)) {
        const owner: ts.Type = this.checker.getTypeFromTypeNode(annotation.value.objectType)
        this.write(owner.getProperty(index.literal.text), value)
        return
      }
    }
    const type: ts.Type = this.checker.getTypeAtLocation(field)
    if (
      !type.isUnion() ||
      !type.types.some((part: ts.Type): boolean => FieldPresence.variant(part, 'None'))
    )
      return
    this.writes.set(field, this.present(value))
  }

  private static variant(type: ts.Type, name: string): boolean {
    const symbol: Option.Option<ts.Symbol> = Option.fromUndefinedOr(type.getSymbol())
    return (
      Option.isSome(symbol) &&
      symbol.value.name === name &&
      symbol.value.declarations?.some(FieldPresence.effectOption) === true
    )
  }

  private static effectOption(this: void, node: ts.Node): boolean {
    return node.getSourceFile().fileName.replaceAll('\\', '/').endsWith('/effect/dist/Option.d.ts')
  }

  private present(expression: ts.Expression): boolean {
    let value: ts.Expression = expression
    while (ts.isParenthesizedExpression(value)) value = value.expression
    if (ts.isConditionalExpression(value))
      return this.present(value.whenTrue) && this.present(value.whenFalse)
    if (ts.isSatisfiesExpression(value) || ts.isAsExpression(value))
      return this.present(value.expression)
    const type: ts.Type = this.checker.getTypeAtLocation(value)
    if (FieldPresence.variant(type, 'Some')) return true
    if (ts.isIdentifier(value)) {
      const binding: Option.Option<ts.Declaration> = Option.fromUndefinedOr(
        this.checker.getSymbolAtLocation(value)?.valueDeclaration,
      )
      if (Option.isNone(binding) || !ts.isVariableDeclaration(binding.value)) return false
      const initial: Option.Option<ts.Expression> = Option.fromUndefinedOr(
        binding.value.initializer,
      )
      return (
        (binding.value.parent.flags & ts.NodeFlags.Const) !== 0 &&
        Option.isSome(initial) &&
        this.present(initial.value)
      )
    }
    return ts.isCallExpression(value) && this.constructsSome(value)
  }

  private constructsSome(value: ts.CallExpression): boolean {
    const signature: Option.Option<ts.SignatureDeclaration> = Option.fromUndefinedOr(
      this.checker.getResolvedSignature(value)?.getDeclaration(),
    )
    if (Option.isNone(signature) || !FieldPresence.effectOption(signature.value)) return false
    const owner: ts.Node = signature.value.parent
    if (!ts.isVariableDeclaration(owner) || !ts.isIdentifier(owner.name)) return false
    if (owner.name.text === 'some') return true
    const argument: Option.Option<ts.Expression> = Option.fromUndefinedOr(value.arguments[0])
    if (Option.isNone(argument)) return false
    const input: ts.Type = this.checker.getTypeAtLocation(argument.value)
    if (
      (input.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter)) !==
      0
    )
      return false
    const nullPossible: boolean = this.checker.isTypeAssignableTo(this.checker.getNullType(), input)
    const undefinedPossible: boolean = this.checker.isTypeAssignableTo(
      this.checker.getUndefinedType(),
      input,
    )
    switch (owner.name.text) {
      case 'fromNullishOr':
        return !nullPossible && !undefinedPossible
      case 'fromUndefinedOr':
        return !undefinedPossible
      case 'fromNullOr':
        return !nullPossible
      default:
        return false
    }
  }
}
