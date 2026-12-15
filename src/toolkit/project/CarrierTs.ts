import ts from 'typescript'
import { Option } from 'effect'
import { z } from 'zod'
import { Failure } from '../foundation/failures/Failure.ts'
import { HjsonDocument } from '../foundation/hjson/HjsonDocument.ts'
import {
  CarrierKind,
  StructureDevice,
  StructureGroup,
  type StructureMember,
  type StructureView,
} from './CarrierStructure.ts'

interface DeviceLiteral {
  readonly id: number
  readonly type: number
  readonly fields: Map<string, z.output<z.ZodJSONSchema>>
}

interface GroupLiteral {
  readonly source: Option.Option<string>
  readonly name: string
  readonly hide: Option.Option<boolean>
  readonly children: readonly StructureMember[]
}

interface MechLiteral {
  readonly kind: CarrierKind.Mech
  readonly name: string
  readonly children: readonly StructureMember[]
}

/** @anchor carrier-structure-ts */
export class CarrierTs {
  private static readonly member: z.ZodType<StructureMember> = z.union([
    z
      .strictObject({
        kind: z.literal('device'),
        id: z.int().nonnegative().max(0x7fffffff),
        type: z.int().nonnegative().max(0x7fffffff),
        fields: HjsonDocument.object,
      })
      .transform(
        (row: DeviceLiteral): StructureDevice => new StructureDevice(row.id, row.type, row.fields),
      ),
    z
      .strictObject({
        kind: z.literal('group'),
        source: z.string().optional().transform(Option.fromUndefinedOr),
        name: z.string(),
        hide: z.boolean().optional().transform(Option.fromUndefinedOr),
        children: z.array(z.lazy((): z.ZodType<StructureMember> => CarrierTs.member)),
      })
      .transform(
        (row: GroupLiteral): StructureGroup =>
          new StructureGroup(row.source, row.name, row.hide, row.children),
      ),
  ])

  private static readonly schema: z.ZodType<StructureView> = z.union([
    z.strictObject({
      kind: z.literal(CarrierKind.Map),
      name: z.string().min(1),
      settings: HjsonDocument.object.transform(Option.some),
      children: z.array(CarrierTs.member),
    }),
    z
      .strictObject({
        kind: z.literal(CarrierKind.Mech),
        name: z.string().min(1),
        children: z.array(CarrierTs.member),
      })
      .transform((row: MechLiteral): StructureView => ({ ...row, settings: Option.none() })),
  ])

  private constructor() {}

  /**
   * @anchor carrier-structure-ts
   * @throws {Failure<string, object>} 载体视图文本或结构无效。
   */
  public static read(text: string): StructureView {
    return CarrierTs.schema.parse(CarrierTsParser.read(text))
  }
}

export class CarrierTsPrinter {
  private constructor() {}

  /**
   * @anchor carrier-structure-ts
   * @throws {Failure<string, object>} 未知结构节点。
   */
  public static print(
    view: StructureView,
    differences: readonly string[] = [],
    links: readonly CarrierTsLink[] = [],
  ): string {
    const factory: ts.NodeFactory = ts.factory
    const source: ts.SourceFile = ts.createSourceFile('structure.ts', '', ts.ScriptTarget.Latest)
    const value: z.output<z.ZodJSONSchema> = {
      kind: view.kind,
      name: view.name,
      ...(Option.isSome(view.settings)
        ? { settings: Object.fromEntries(view.settings.value) }
        : {}),
      children: CarrierTsPrinter.members(view.children),
    }
    const declaration: ts.ExportAssignment = factory.createExportAssignment(
      undefined,
      false,
      factory.createAsExpression(
        CarrierTsPrinter.literal(value),
        factory.createTypeReferenceNode('const', undefined),
      ),
    )
    return [
      ...links.map(
        (link: CarrierTsLink): string => '/// <reference path="' + link.viewRelativePath + '" />',
      ),
      '// 使用 patch_mech_view 写回。改 name 以重命名，删除全文以删除载体。',
      '// 新建载体时把同样的声明 patch 到新 name 对应的空视图。',
      '// children 中增删 device；保留 id 修改 type 或 fields。',
      ...(differences.length > 0 ? ['// Hjson 与二进制字段不同: ' + differences.join(', ')] : []),
      ts.createPrinter().printFile(factory.updateSourceFile(source, [declaration])),
      'export interface DeviceMethods {',
      ...links.map(
        (link: CarrierTsLink): string =>
          '    ' + String(link.id) + ': ' + link.namespaceName + '.' + link.className + ';',
      ),
      '}',
      ...links.flatMap((link: CarrierTsLink): readonly string[] =>
        link.core
          ? [
              'declare global {',
              '    namespace ' + link.namespaceName + ' {',
              '        const CarrierCore: typeof ' +
                link.namespaceName +
                '.' +
                link.className +
                ';',
              '    }',
              '}',
            ]
          : [],
      ),
    ].join('\n')
  }

  /**
   * @anchor carrier-structure-ts
   * @throws {Failure<string, object>} 未知结构节点。
   */
  private static members(members: readonly StructureMember[]): z.output<z.ZodJSONSchema>[] {
    return members.map(
      /**
       * @throws {Failure<"carrier-ts", {}>} 未知结构节点。
       * @throws {Failure<string, object>} 子节点结构无效。
       */
      (member: StructureMember): z.output<z.ZodJSONSchema> => {
        if (member instanceof StructureDevice)
          return {
            kind: 'device',
            id: member.id,
            type: member.type,
            fields: Object.fromEntries(member.fields),
          }
        if (!(member instanceof StructureGroup)) throw new Failure('carrier-ts', '未知结构节点', {})
        const { source, hide, children, name }: StructureGroup = member
        return {
          kind: 'group',
          name,
          ...(Option.isSome(source) ? { source: source.value } : {}),
          ...(Option.isSome(hide) ? { hide: hide.value } : {}),
          children: CarrierTsPrinter.members(children),
        }
      },
    )
  }

  /** @not-escape 结构属性使用官方 TS AST 字面量，保留 Hjson 字符串内容，不进入 BeScript 转义。 */
  private static literal(value: z.output<z.ZodJSONSchema>): ts.Expression {
    const factory: ts.NodeFactory = ts.factory
    if (typeof value === 'string') return factory.createStringLiteral(value)
    if (typeof value === 'number' && Number.isFinite(value))
      return value < 0 || Object.is(value, -0)
        ? factory.createPrefixUnaryExpression(
            ts.SyntaxKind.MinusToken,
            factory.createNumericLiteral(-value),
          )
        : factory.createNumericLiteral(value)
    if (typeof value === 'boolean') return value ? factory.createTrue() : factory.createFalse()
    if (value === null) return factory.createNull()
    if (Array.isArray(value))
      return factory.createArrayLiteralExpression(
        value.map((item: z.output<z.ZodJSONSchema>): ts.Expression =>
          CarrierTsPrinter.literal(item),
        ),
        value.some(
          (item: z.output<z.ZodJSONSchema>): boolean => item !== null && typeof item === 'object',
        ),
      )
    return factory.createObjectLiteralExpression(
      [...HjsonDocument.object.parse(value)].map(
        ([key, item]: readonly [string, z.output<z.ZodJSONSchema>]): ts.PropertyAssignment =>
          factory.createPropertyAssignment(
            factory.createStringLiteral(key),
            CarrierTsPrinter.literal(item),
          ),
      ),
      true,
    )
  }
}

export interface CarrierTsLink {
  readonly id: number
  readonly viewRelativePath: string
  readonly namespaceName: string
  readonly className: string
  readonly core: boolean
}

class CarrierTsParser {
  private constructor() {}

  /**
   * @anchor carrier-structure-ts
   * @throws {Failure<string, object>} 载体视图文本或结构无效。
   */
  public static read(text: string): z.output<z.ZodJSONSchema> {
    const input: ts.SourceFile = ts.createSourceFile(
      'structure.ts',
      text,
      ts.ScriptTarget.Latest,
      true,
    )
    const result: ts.TranspileOutput = ts.transpileModule(text, {
      fileName: input.fileName,
      reportDiagnostics: true,
      compilerOptions: { target: ts.ScriptTarget.ES2022, types: [] },
    })
    const diagnostic: Option.Option<ts.Diagnostic> = Option.fromUndefinedOr(result.diagnostics?.[0])
    if (Option.isSome(diagnostic))
      throw new Failure(
        'carrier-ts',
        ts.flattenDiagnosticMessageText(diagnostic.value.messageText, '\n'),
        {
          offset: diagnostic.value.start,
        },
      )
    const [first, ...links]: readonly ts.Statement[] = input.statements
    const statement: Option.Option<ts.Statement> = Option.fromUndefinedOr(first)
    if (
      Option.isNone(statement) ||
      !ts.isExportAssignment(statement.value) ||
      statement.value.isExportEquals === true ||
      links.some((link: ts.Statement): boolean => !CarrierTsParser.isLink(link))
    )
      throw new Failure('carrier-ts', '需要一个 export default 对象声明', {})
    return CarrierTsParser.value(statement.value.expression)
  }

  private static isLink(statement: ts.Statement): boolean {
    if (ts.isInterfaceDeclaration(statement)) return statement.name.text === 'DeviceMethods'
    return (
      ts.isModuleDeclaration(statement) && (statement.flags & ts.NodeFlags.GlobalAugmentation) !== 0
    )
  }

  /**
   * @anchor carrier-structure-ts
   * @throws {Failure<string, object>} 载体视图只接受字面量。
   */
  private static value(node: ts.Expression): z.output<z.ZodJSONSchema> {
    if (
      ts.isAsExpression(node) &&
      ts.isTypeReferenceNode(node.type) &&
      ts.isIdentifier(node.type.typeName) &&
      node.type.typeName.text === 'const'
    )
      return CarrierTsParser.value(node.expression)
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
    if (ts.isNumericLiteral(node)) return Number(node.text)
    if (
      ts.isPrefixUnaryExpression(node) &&
      node.operator === ts.SyntaxKind.MinusToken &&
      ts.isNumericLiteral(node.operand)
    )
      return -Number(node.operand.text)
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false
    if (node.kind === ts.SyntaxKind.NullKeyword) return null
    if (ts.isArrayLiteralExpression(node))
      return node.elements.map(
        /**
         * @throws {Failure<string, object>} 载体视图只接受字面量。
         */
        (element: ts.Expression): z.output<z.ZodJSONSchema> => CarrierTsParser.value(element),
      )
    if (ts.isObjectLiteralExpression(node)) return CarrierTsParser.object(node)
    throw new Failure('carrier-ts', '载体视图只接受字面量', { offset: node.getStart() })
  }

  /**
   * @anchor carrier-structure-ts
   * @throws {Failure<string, object>} 载体视图属性无效。
   */
  private static object(
    node: ts.ObjectLiteralExpression,
  ): Record<string, z.output<z.ZodJSONSchema>> {
    const entries: Map<string, z.output<z.ZodJSONSchema>> = new Map()
    for (const property of node.properties) {
      if (!ts.isPropertyAssignment(property))
        throw new Failure('carrier-ts', '载体视图只接受显式属性', { offset: property.getStart() })
      const name: ts.PropertyName = property.name
      if (!ts.isIdentifier(name) && !ts.isStringLiteral(name) && !ts.isNumericLiteral(name))
        throw new Failure('carrier-ts', '属性名必须是字面值', { offset: name.getStart() })
      if (entries.has(name.text))
        throw new Failure('carrier-ts', '属性名重复 ' + name.text, { offset: name.getStart() })
      entries.set(name.text, CarrierTsParser.value(property.initializer))
    }
    return Object.fromEntries(entries)
  }
}
