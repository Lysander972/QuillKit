import { Option } from 'effect'
import ts from 'typescript'
import { Failure } from '../foundation/failures/Failure.ts'
import { TypeScriptSyntax } from '../foundation/typescript/TypeScriptSyntax.ts'
import { CanvasEnums } from './CanvasEnums.ts'
import { CanvasSchema } from './CanvasSchema.ts'
import { CanvasComponentType, CanvasTags } from './CanvasTags.ts'
import { CanvasNames, FieldKind } from './CanvasNames.ts'
import { FloatText } from './FloatText.ts'
import { ImageSlice, type ImageSliceValues } from './ImageSlice.ts'
import {
  BoolVar,
  CanvasDocument,
  CanvasNode,
  ColorVar,
  FloatVar,
  ListVar,
  LongVar,
  StringVar,
  Vector3Var,
  type Var,
} from './CanvasValues.ts'

/** @anchor canvas-tsx */
export class CanvasTypeDeclarations {
  private static readonly kinds: ReadonlyMap<FieldKind, string> = new Map([
    [FieldKind.Bool, 'boolean'],
    [FieldKind.Float, 'number'],
    [FieldKind.Long, 'bigint'],
    [FieldKind.String, 'string'],
    [FieldKind.Vector, 'readonly [number, number, number]'],
    [FieldKind.Color, 'keyof ColorPalette.Entries | CanvasColor'],
    [FieldKind.List, 'readonly string[]'],
  ])

  private constructor() {}

  /** @throws {Failure<string, object>} Canvas 字段声明无效。 */
  public static render(): string {
    const components: string[] = CanvasTags.component.options.map(
      (type: CanvasComponentType): string => {
        const fields: readonly string[] = CanvasTags.fields(type)
        const props: string[] = fields.map(
          /** @throws {Failure<string, object>} 字段无效。 */ (fieldName: string): string => {
            if (fieldName === 'name') return 'name: string'
            const value: string = Option.getOrElse(
              CanvasEnums.domain(fieldName),
              /** @throws {Failure<string, object>} 字段无效。 */ (): string =>
                Option.getOrThrow(
                  Option.fromUndefinedOr(
                    CanvasTypeDeclarations.kinds.get(CanvasSchema.kind(fieldName)),
                  ),
                ),
            )
            return CanvasNames.require(fieldName).viewName + '?: ' + value
          },
        )
        if (CanvasTags.hasField(type, 'slicedPicGuid'))
          props.push(
            'slice?: readonly [number, number, number, number, number, number, number, number]',
            'legacySlice?: readonly [number, number, number, number, number, number, number, number]',
          )
        return (
          'export declare function ' +
          type +
          '(props: { ' +
          props.join('; ') +
          ' } & Children): CanvasElement'
        )
      },
    )
    return [
      'interface CanvasElement { readonly canvasElement: unique symbol }',
      'interface CanvasColor { readonly canvasColor: unique symbol }',
      'interface Children { readonly children?: CanvasElement | readonly CanvasElement[] }',
      'declare global { namespace JSX { interface Element extends CanvasElement {} interface ElementChildrenAttribute { children: unknown } } }',
      'export declare function Canvas(props: { name: string } & Children): CanvasElement',
      'export declare function palette(key: keyof ColorPalette.Entries): CanvasColor',
      'export declare function rgba(r: number, g: number, b: number, a: number): CanvasColor',
      ...CanvasEnums.declarations(),
      ...components,
    ].join('\n')
  }
}

/** @anchor canvas-tsx */
export class CanvasTsx {
  private constructor() {}

  /** @throws {Failure<string, object>} Canvas TSX 数据无效。 */
  public static read(text: string, module: Option.Option<string> = Option.none()): CanvasDocument {
    const source: ts.SourceFile = ts.createSourceFile(
      'canvas.tsx',
      text,
      ts.ScriptTarget.Latest,
      true,
    )
    const diagnostics: readonly ts.Diagnostic[] = TypeScriptSyntax.diagnostics(source, {
      jsx: ts.JsxEmit.Preserve,
    })
    const diagnostic: Option.Option<ts.Diagnostic> = Option.fromUndefinedOr(diagnostics[0])
    if (Option.isSome(diagnostic))
      return CanvasTsx.fail(ts.flattenDiagnosticMessageText(diagnostic.value.messageText, '\n'))

    const statements: readonly ts.Statement[] = CanvasTsx.layoutStatements(source, module)
    if (statements.length !== 1) return CanvasTsx.fail('需要一个 Canvas 根节点')
    const layout: ts.Statement = Option.getOrThrow(Option.fromUndefinedOr(statements[0]))
    const expression: ts.Expression =
      ts.isExportAssignment(layout) && layout.isExportEquals !== true
        ? layout.expression
        : ts.isExpressionStatement(layout)
          ? layout.expression
          : CanvasTsx.fail('需要一个 Canvas 根节点')
    const root: CanvasNode = CanvasTsx.node(CanvasTsx.element(expression), true)
    const name: Var = Option.getOrThrow(root.fields.get('name'))
    if (!(name instanceof StringVar)) return CanvasTsx.fail('Canvas.name 必须是字符串')
    const documentRoot: CanvasNode = new CanvasNode('Canvas')
    for (const child of root.children()) documentRoot.addChild(child)
    return new CanvasDocument(name.value, documentRoot)
  }

  /** @throws {Failure<string, object>} Canvas 节点无效。 */
  public static write(document: CanvasDocument, module: Option.Option<string>): string {
    const root: ReturnType<ts.NodeFactory['createJsxElement' | 'createJsxSelfClosingElement']> =
      CanvasTsx.writeNode(document.root, 0, [
        CanvasTsx.prop('name', CanvasTsx.string(document.name)),
      ])
    const source: ts.SourceFile = ts.createSourceFile('canvas.tsx', '', ts.ScriptTarget.Latest)
    const printer: ts.Printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed })
    if (Option.isNone(module)) return printer.printNode(ts.EmitHint.Expression, root, source)
    const names: Set<string> = new Set()
    const collect: (node: ts.Node) => void = (node: ts.Node): void => {
      if (
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        ts.isIdentifier(node.tagName)
      )
        names.add(node.tagName.text)
      if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression))
        names.add(node.expression.text)
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression))
        names.add(node.expression.text)
      ts.forEachChild(node, collect)
    }
    collect(root)
    const imports: ts.ImportDeclaration = ts.factory.createImportDeclaration(
      undefined,
      ts.factory.createImportClause(
        undefined,
        undefined,
        ts.factory.createNamedImports(
          Array.from(names)
            .sort()
            .map((name: string): ts.ImportSpecifier =>
              ts.factory.createImportSpecifier(false, undefined, ts.factory.createIdentifier(name)),
            ),
        ),
      ),
      CanvasTsx.string(module.value),
    )
    const layout: ts.ExportAssignment = ts.factory.createExportAssignment(undefined, false, root)
    return printer.printFile(ts.factory.updateSourceFile(source, [imports, layout])).slice(0, -1)
  }

  /** @throws {Failure<string, object>} 导入或布局语句无效。 */
  private static layoutStatements(
    source: ts.SourceFile,
    module: Option.Option<string>,
  ): readonly ts.Statement[] {
    const layouts: ts.Statement[] = []
    let imported: boolean = false
    const allowed: ReadonlySet<string> = new Set([
      'Canvas',
      'palette',
      'rgba',
      ...CanvasTags.component.options,
      ...CanvasEnums.domainNames(),
    ])
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement)) {
        layouts.push(statement)
        continue
      }
      if (
        imported ||
        layouts.length > 0 ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        Option.isSome(Option.fromUndefinedOr(statement.attributes)) ||
        (Option.isSome(module) && statement.moduleSpecifier.text !== module.value) ||
        !statement.moduleSpecifier.text.startsWith('.') ||
        !statement.moduleSpecifier.text.endsWith('/canvas.ts')
      )
        return CanvasTsx.fail('只能从当前布局的相对 Canvas 类型模块导入')
      const clause: Option.Option<ts.ImportClause> = Option.fromUndefinedOr(statement.importClause)
      if (
        Option.isNone(clause) ||
        Option.isSome(Option.fromUndefinedOr(clause.value.name)) ||
        clause.value.phaseModifier === ts.SyntaxKind.TypeKeyword
      )
        return CanvasTsx.fail('Canvas 只允许原生名称的具名导入')
      const bindings: Option.Option<ts.NamedImportBindings> = Option.fromUndefinedOr(
        clause.value.namedBindings,
      )
      if (Option.isNone(bindings) || !ts.isNamedImports(bindings.value))
        return CanvasTsx.fail('Canvas 只允许原生名称的具名导入')
      const seen: Set<string> = new Set()
      for (const binding of bindings.value.elements) {
        if (
          binding.isTypeOnly ||
          Option.isSome(Option.fromUndefinedOr(binding.propertyName)) ||
          !allowed.has(binding.name.text) ||
          seen.has(binding.name.text)
        )
          return CanvasTsx.fail('不支持的 Canvas 导入：' + binding.name.text)
        seen.add(binding.name.text)
      }
      imported = true
    }
    return layouts
  }

  /** @throws {Failure<string, object>} 布局表达式无效。 */
  private static element(
    expression: ts.Expression,
  ): ReturnType<ts.NodeFactory['createJsxElement' | 'createJsxSelfClosingElement']> {
    if (ts.isParenthesizedExpression(expression)) return CanvasTsx.element(expression.expression)
    if (ts.isJsxElement(expression) || ts.isJsxSelfClosingElement(expression)) return expression
    return CanvasTsx.fail('布局只能包含 Canvas JSX 节点')
  }

  /** @throws {Failure<string, object>} Canvas 节点无效。 */
  private static node(
    element: ReturnType<ts.NodeFactory['createJsxElement' | 'createJsxSelfClosingElement']>,
    root: boolean,
  ): CanvasNode {
    const opening: ts.JsxOpeningLikeElement = ts.isJsxElement(element)
      ? element.openingElement
      : element
    if (!ts.isIdentifier(opening.tagName)) return CanvasTsx.fail('节点标签必须是原生节点名')
    const typeName: string = opening.tagName.text
    if (!CanvasTags.supported(typeName) || root !== (typeName === 'Canvas'))
      return CanvasTsx.fail('当前位置不支持节点 ' + typeName)
    const node: CanvasNode = new CanvasNode(typeName)
    if (!root) node.fields.set('type', StringVar.of(typeName))
    CanvasTsx.readAttributes(node, opening.attributes, root)
    if (Option.isNone(node.fields.get('name'))) return CanvasTsx.fail(typeName + ' 缺少 name')
    if (ts.isJsxElement(element)) CanvasTsx.readChildren(node, element.children)
    return node
  }

  /** @throws {Failure<string, object>} 属性值无效。 */
  private static initializer(attribute: ts.JsxAttribute): ts.Expression {
    const initializer: Option.Option<ts.JsxAttributeValue> = Option.fromUndefinedOr(
      attribute.initializer,
    )
    if (Option.isNone(initializer)) return ts.factory.createTrue()
    if (ts.isStringLiteral(initializer.value)) return initializer.value
    if (!ts.isJsxExpression(initializer.value)) return CanvasTsx.fail('属性需要 TS 字面量')
    const expression: Option.Option<ts.Expression> = Option.fromUndefinedOr(
      initializer.value.expression,
    )
    if (Option.isNone(expression)) return CanvasTsx.fail('属性需要 TS 字面量')
    return expression.value
  }

  /** @throws {Failure<string, object>} Canvas 属性无效。 */
  private static readAttributes(
    node: CanvasNode,
    attributes: ts.JsxAttributes,
    root: boolean,
  ): void {
    const typeName: string = node.typeName
    const seen: Set<string> = new Set()
    for (const attribute of attributes.properties) {
      if (!ts.isJsxAttribute(attribute) || !ts.isIdentifier(attribute.name))
        return CanvasTsx.fail('节点属性必须直接使用 TSX 字段名')
      const viewName: string = attribute.name.text
      if (seen.has(viewName)) return CanvasTsx.fail('重复字段 ' + viewName)
      seen.add(viewName)
      if (viewName === 'slice' || viewName === 'legacySlice') {
        CanvasTsx.readSlice(node, viewName, attribute)
        continue
      }
      const name: string = Option.getOrThrowWith(
        CanvasNames.fromView(viewName),
        (): Error => new Failure('canvas-tsx', typeName + ' 不支持字段 ' + viewName, {}),
      )
      if (Option.isSome(node.fields.get(name))) return CanvasTsx.fail('重复字段 ' + name)
      if (!CanvasTags.hasField(typeName, name) || (root && name !== 'name'))
        return CanvasTsx.fail(typeName + ' 不支持字段 ' + name)
      node.fields.set(name, CanvasTsx.value(name, CanvasTsx.initializer(attribute)))
    }
  }

  /** @throws {Failure<string, object>} 切片属性无效。 */
  private static readSlice(node: CanvasNode, viewName: string, attribute: ts.JsxAttribute): void {
    if (!CanvasTags.hasField(node.typeName, 'slicedPicGuid'))
      return CanvasTsx.fail(node.typeName + ' 不支持字段 ' + viewName)
    const expression: ts.Expression = CanvasTsx.initializer(attribute)
    if (!ts.isArrayLiteralExpression(expression)) return CanvasTsx.fail(viewName + ' 需要八个数值')
    const values: ImageSliceValues = ImageSlice.values.parse(
      expression.elements.map(
        /** @throws {Failure<string, object>} 切片坐标无效。 */ (element: ts.Expression): number =>
          FloatText.parseDecimal(CanvasTsx.numericText(element, ts.isNumericLiteral), viewName),
      ),
    )
    node.setImageSlices(
      viewName === 'slice'
        ? { ...node.imageSlices, slice: Option.some(values) }
        : { ...node.imageSlices, legacySlice: Option.some(values) },
    )
  }

  /** @throws {Failure<string, object>} Canvas 子节点无效。 */
  private static readChildren(node: CanvasNode, children: readonly ts.JsxChild[]): void {
    for (const child of children) {
      if (ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces) continue
      if (ts.isJsxExpression(child) && Option.isNone(Option.fromUndefinedOr(child.expression)))
        continue
      if (!ts.isJsxElement(child) && !ts.isJsxSelfClosingElement(child))
        return CanvasTsx.fail(node.typeName + ' 的子项必须是 Canvas 节点')
      node.addChild(CanvasTsx.node(child, false))
    }
  }

  /** @throws {Failure<string, object>} 字段类型或值无效。 */
  private static value(name: string, expression: ts.Expression): Var {
    switch (CanvasSchema.kind(name)) {
      case FieldKind.String:
        if (ts.isStringLiteral(expression)) return StringVar.of(expression.text)
        break
      case FieldKind.Bool:
        if (
          expression.kind === ts.SyntaxKind.TrueKeyword ||
          expression.kind === ts.SyntaxKind.FalseKeyword
        )
          return BoolVar.of(expression.kind === ts.SyntaxKind.TrueKeyword)
        break
      case FieldKind.Float:
        return FloatVar.of(
          FloatText.parse(CanvasTsx.numericText(expression, ts.isNumericLiteral), name),
        )
      case FieldKind.Long:
        if (CanvasEnums.isEnum(name)) return LongVar.of(CanvasTsx.enumValue(name, expression))
        return LongVar.of(CanvasTsx.long(expression))
      case FieldKind.Vector:
        if (ts.isArrayLiteralExpression(expression)) return CanvasTsx.vector(name, expression)
        break
      case FieldKind.Color:
        if (ts.isStringLiteral(expression) && expression.text.length > 0)
          return StringVar.of(expression.text)
        return CanvasTsx.color(expression)
      case FieldKind.List:
        if (ts.isArrayLiteralExpression(expression))
          return ListVar.of(
            expression.elements.map(
              /** @throws {Failure<string, object>} 列表项必须是字符串。 */
              (item: ts.Expression): StringVar =>
                ts.isStringLiteral(item)
                  ? StringVar.of(item.text)
                  : CanvasTsx.fail('列表项必须是字符串'),
            ),
          )
        break
    }
    return CanvasTsx.fail('字段 ' + name + ' 的值类型不正确')
  }

  /** @throws {Failure<string, object>} 向量字段无效。 */
  private static vector(name: string, expression: ts.ArrayLiteralExpression): Vector3Var {
    const elements: readonly ts.Expression[] = expression.elements
    if (elements.length !== 3) return CanvasTsx.fail('向量需要三个数值字面量')
    const coordinates: readonly number[] = elements.map(
      /** @throws {Failure<string, object>} 向量坐标无效。 */ (item: ts.Expression): number =>
        FloatText.parse(CanvasTsx.numericText(item, ts.isNumericLiteral), name),
    )
    return Vector3Var.of(
      Option.getOrThrow(Option.fromUndefinedOr(coordinates[0])),
      Option.getOrThrow(Option.fromUndefinedOr(coordinates[1])),
      Option.getOrThrow(Option.fromUndefinedOr(coordinates[2])),
    )
  }

  /** @throws {Failure<string, object>} 整数字段无效。 */
  private static long(expression: ts.Expression): bigint {
    const value: bigint = BigInt(CanvasTsx.numericText(expression, ts.isBigIntLiteral).slice(0, -1))
    if (BigInt.asIntN(64, value) !== value) return CanvasTsx.fail('整数超出有符号 64 位范围')
    return value
  }

  /** @throws {Failure<string, object>} 枚举字段无效。 */
  private static enumValue(name: string, expression: ts.Expression): bigint {
    const domain: string = Option.getOrThrow(CanvasEnums.domain(name))
    if (
      ts.isPropertyAccessExpression(expression) &&
      Option.isNone(Option.fromUndefinedOr(expression.questionDotToken)) &&
      ts.isIdentifier(expression.expression) &&
      expression.expression.text === domain &&
      ts.isIdentifier(expression.name)
    )
      return Option.getOrThrowWith(
        CanvasEnums.toValue(name, expression.name.text),
        (): Error =>
          new Failure('canvas-tsx', '未知枚举成员 ' + expression.getText(), { name, domain }),
      )
    if (ts.isStringLiteral(expression)) {
      const known: Option.Option<bigint> = CanvasEnums.toValue(name, expression.text)
      if (Option.isSome(known)) return known.value
    }
    if (
      ts.isNumericLiteral(expression) ||
      ts.isBigIntLiteral(expression) ||
      ts.isPrefixUnaryExpression(expression)
    ) {
      const raw: string = CanvasTsx.numericText(
        expression,
        (literal: ts.Node): boolean => ts.isNumericLiteral(literal) || ts.isBigIntLiteral(literal),
      )
      const number: string = raw.endsWith('n') ? raw.slice(0, -1) : raw
      const numeric: number = Number(number)
      if (Number.isSafeInteger(numeric)) {
        const value: bigint = BigInt(numeric)
        if (Option.isSome(CanvasEnums.toName(name, value))) return value
      }
    }
    return CanvasTsx.fail(name + ' 必须使用 ' + domain + ' 的有效成员')
  }

  /** @throws {Failure<string, object>} 表达式不是数值字面量。 */
  private static numericText(
    expression: ts.Expression,
    literal: (node: ts.Node) => boolean,
  ): string {
    if (literal(expression)) return expression.getText()
    if (
      ts.isPrefixUnaryExpression(expression) &&
      expression.operator === ts.SyntaxKind.MinusToken &&
      literal(expression.operand)
    )
      return '-' + expression.operand.getText()
    return CanvasTsx.fail('属性需要数值字面量')
  }

  /** @throws {Failure<string, object>} 颜色字段无效。 */
  private static color(expression: ts.Expression): ColorVar {
    if (
      !ts.isCallExpression(expression) ||
      Option.isSome(Option.fromUndefinedOr(expression.questionDotToken)) ||
      Option.isSome(Option.fromUndefinedOr(expression.typeArguments)) ||
      !ts.isIdentifier(expression.expression)
    )
      return CanvasTsx.fail('颜色需要颜色表键、palette 或 rgba')
    if (expression.expression.text === 'palette') {
      const key: Option.Option<ts.Expression> = Option.fromUndefinedOr(expression.arguments[0])
      if (
        expression.arguments.length === 1 &&
        Option.isSome(key) &&
        ts.isStringLiteral(key.value) &&
        key.value.text.length > 0
      )
        return ColorVar.named(key.value.text)
      return CanvasTsx.fail('palette 需要一个非空颜色表键')
    }
    if (expression.expression.text === 'rgba') {
      const channels: readonly number[] = expression.arguments.map(
        /** @throws {Failure<string, object>} 颜色通道无效。 */ (item: ts.Expression): number =>
          FloatText.parseDecimal(CanvasTsx.numericText(item, ts.isNumericLiteral), 'rgba'),
      )
      if (
        channels.length === 4 &&
        channels.every((channel: number): boolean => channel >= 0 && channel <= 255)
      )
        return ColorVar.rgba(
          Option.getOrThrow(Option.fromUndefinedOr(channels[0])) / 255,
          Option.getOrThrow(Option.fromUndefinedOr(channels[1])) / 255,
          Option.getOrThrow(Option.fromUndefinedOr(channels[2])) / 255,
          Option.getOrThrow(Option.fromUndefinedOr(channels[3])) / 255,
        )
      return CanvasTsx.fail('rgba 需要四个 0..255 通道')
    }
    return CanvasTsx.fail('颜色需要颜色表键、palette 或 rgba')
  }

  /** @throws {Failure<string, object>} Canvas 节点或字段无效。 */
  private static writeNode(
    node: CanvasNode,
    depth: number,
    properties: ts.JsxAttribute[] = [],
  ): ReturnType<ts.NodeFactory['createJsxElement' | 'createJsxSelfClosingElement']> {
    const name: ts.Identifier = ts.factory.createIdentifier(node.typeName)
    if (node.typeName !== 'Canvas') {
      for (const [field, value] of node.fields.payload()) {
        properties.push(
          CanvasTsx.prop(CanvasNames.require(field).viewName, CanvasTsx.expression(field, value)),
        )
      }
      const slices: readonly (readonly [string, Option.Option<ImageSliceValues>])[] = [
        ['slice', node.imageSlices.slice],
        ['legacySlice', node.imageSlices.legacySlice],
      ]
      for (const [field, values] of slices) {
        if (Option.isSome(values))
          properties.push(
            CanvasTsx.prop(
              field,
              ts.factory.createArrayLiteralExpression(
                values.value.map((value: number): ts.Expression => CanvasTsx.number(String(value))),
              ),
            ),
          )
      }
    }
    const attributes: ts.JsxAttributes = ts.factory.createJsxAttributes(properties)
    const children: readonly CanvasNode[] = node.children()
    if (children.length === 0 && node.typeName !== 'Canvas')
      return ts.factory.createJsxSelfClosingElement(name, undefined, attributes)
    return ts.factory.createJsxElement(
      ts.factory.createJsxOpeningElement(name, undefined, attributes),
      [
        ...children.flatMap(
          /** @throws {Failure<string, object>} 子节点无效。 */ (
            child: CanvasNode,
          ): ts.JsxChild[] => [
            ts.factory.createJsxText('\n' + '  '.repeat(depth + 1), true),
            CanvasTsx.writeNode(child, depth + 1),
          ],
        ),
        ts.factory.createJsxText('\n' + '  '.repeat(depth), true),
      ],
      ts.factory.createJsxClosingElement(name),
    )
  }

  private static prop(name: string, expression: ts.Expression): ts.JsxAttribute {
    return ts.factory.createJsxAttribute(
      ts.factory.createIdentifier(name),
      expression.kind === ts.SyntaxKind.TrueKeyword
        ? undefined
        : ts.factory.createJsxExpression(undefined, expression),
    )
  }

  /** @throws {Failure<string, object>} Canvas 字段无效。 */
  private static expression(name: string, value: Var): ts.Expression {
    if (value instanceof StringVar) return CanvasTsx.string(value.value)
    if (value instanceof BoolVar)
      return value.value ? ts.factory.createTrue() : ts.factory.createFalse()
    if (value instanceof FloatVar) return CanvasTsx.number(FloatText.format(value.value))
    if (value instanceof LongVar) {
      const domain: Option.Option<string> = CanvasEnums.domain(name)
      if (Option.isSome(domain))
        return ts.factory.createPropertyAccessExpression(
          ts.factory.createIdentifier(domain.value),
          Option.getOrThrow(CanvasEnums.toName(name, value.value)),
        )
      return CanvasTsx.number(value.value.toString() + 'n')
    }
    if (value instanceof Vector3Var)
      return ts.factory.createArrayLiteralExpression(
        [value.x, value.y, value.z].map(
          /** @throws {Failure<string, object>} 向量坐标无效。 */ (item: number): ts.Expression =>
            CanvasTsx.number(FloatText.format(item)),
        ),
      )
    if (value instanceof ColorVar)
      return Option.match(value.palette, {
        /** @throws {Failure<string, object>} 颜色通道无效。 */
        onNone: (): ts.Expression =>
          ts.factory.createCallExpression(
            ts.factory.createIdentifier('rgba'),
            undefined,
            [value.red, value.green, value.blue, value.alpha].map(
              /** @throws {Failure<string, object>} 颜色通道无效。 */ (
                item: number,
              ): ts.Expression => CanvasTsx.number(FloatText.formatChannel(item)),
            ),
          ),
        onSome: (key: string): ts.Expression =>
          ts.factory.createCallExpression(ts.factory.createIdentifier('palette'), undefined, [
            CanvasTsx.string(key),
          ]),
      })
    if (value instanceof ListVar)
      return ts.factory.createArrayLiteralExpression(
        value.items.map(
          /** @throws {Failure<string, object>} 列表项无效。 */ (item: Var): ts.Expression =>
            CanvasTsx.expression(name, item),
        ),
      )
    return CanvasTsx.fail('无法写出字段 ' + name)
  }

  /** @not-escape TypeScript 打印器负责 JSX 属性值的序列化。 */
  private static string(value: string): ts.StringLiteral {
    return ts.setEmitFlags(ts.factory.createStringLiteral(value), ts.EmitFlags.NoAsciiEscaping)
  }

  private static number(text: string): ts.Expression {
    const negative: boolean = text.startsWith('-')
    const magnitude: string = negative ? text.slice(1) : text
    const literal: ts.Expression = magnitude.endsWith('n')
      ? ts.factory.createBigIntLiteral(magnitude)
      : ts.factory.createNumericLiteral(magnitude)
    return negative
      ? ts.factory.createPrefixUnaryExpression(ts.SyntaxKind.MinusToken, literal)
      : literal
  }

  /** @throws {Failure<string, object>} Canvas TSX 数据无效。 */
  private static fail(message: string): never {
    throw new Failure('canvas-tsx', message, {})
  }
}
