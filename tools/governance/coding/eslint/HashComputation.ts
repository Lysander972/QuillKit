import { relative } from 'node:path'
import { Option } from 'effect'
import ts from 'typescript'
import { TypeScriptPrograms } from '../../source/TypeScriptPrograms.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'
import type { Rule } from 'eslint'

/** @anchor hash-computation-whitelist */
export class HashComputation {
  private static readonly factories: ReadonlySet<string> = new Set([
    'createHash',
    'createHmac',
    'hashSync',
  ])
  private static readonly modules: ReadonlySet<string> = new Set([
    'crypto',
    'node:crypto',
    'node:crypto/webcrypto',
  ])

  private constructor() {}

  public static rule(
    repositoryFullPath: string,
    sites: ReadonlyMap<string, readonly string[]>,
  ): Rule.RuleModule {
    return {
      create(context: Rule.RuleContext): Rule.RuleListener {
        const relativePath: string = relative(repositoryFullPath, context.filename).replaceAll(
          '\\',
          '/',
        )
        return {
          Program(): void {
            const source: ts.SourceFile = TypeScriptSource.parse(
              context.sourceCode.text,
              relativePath,
            )
            const selectors: readonly string[] = Option.getOrElse(
              Option.fromUndefinedOr(sites.get(relativePath)),
              (): readonly string[] => [],
            )
            const declarations: readonly ts.Node[] =
              selectors.length === 0
                ? []
                : HashComputation.registeredDeclarations(source, selectors)
            for (const computation of HashComputation.computations(source, selectors.length > 0)) {
              if (HashComputation.within(computation, declarations)) continue
              const { line, character }: ts.LineAndCharacter = source.getLineAndCharacterOfPosition(
                computation.getStart(source),
              )
              context.report({
                loc: { line: line + 1, column: character },
                message:
                  '哈希计算必须是架构登记的白名单站点；文件身份用 revision，禁止再叠一层摘要。',
              })
            }
          },
        }
      },
    }
  }

  public static missingSites(
    sites: ReadonlyMap<string, readonly string[]>,
    sources: ReadonlyMap<string, string>,
  ): string[] {
    const violations: string[] = []
    for (const [relativePath, selectors] of sites) {
      const content: Option.Option<string> = Option.fromUndefinedOr(sources.get(relativePath))
      const found: ReadonlySet<string> = Option.match(content, {
        onNone: (): ReadonlySet<string> => new Set(),
        onSome: (text: string): ReadonlySet<string> =>
          HashComputation.computedSelectors(TypeScriptSource.parse(text, relativePath)),
      })
      for (const selector of selectors)
        if (!found.has(selector))
          violations.push(`${relativePath}#${selector}: 架构登记了哈希站点但源码未计算哈希`)
    }
    return violations
  }

  private static registeredDeclarations(
    source: ts.SourceFile,
    selectors: readonly string[],
  ): readonly ts.Node[] {
    const parsed: ReadonlyMap<string, readonly ts.Node[]> =
      TypeScriptSource.declarationNodes(source)
    return selectors.flatMap((selector: string): readonly ts.Node[] =>
      Option.getOrElse(Option.fromUndefinedOr(parsed.get(selector)), (): readonly ts.Node[] => []),
    )
  }

  private static computedSelectors(source: ts.SourceFile): ReadonlySet<string> {
    const calls: readonly ts.Node[] = HashComputation.computations(source, true).filter(
      (node: ts.Node): boolean =>
        ts.isCallExpression(node) ||
        (ts.isCallExpression(node.parent) && node.parent.expression === node),
    )
    const computed: Set<string> = new Set()
    for (const [selector, declarations] of TypeScriptSource.declarationNodes(source))
      if (calls.some((call: ts.Node): boolean => HashComputation.within(call, declarations)))
        computed.add(selector)
    return computed
  }

  private static within(node: ts.Node, declarations: readonly ts.Node[]): boolean {
    return declarations.some(
      (declaration: ts.Node): boolean => declaration.pos <= node.pos && node.end <= declaration.end,
    )
  }

  private static computations(source: ts.SourceFile, registered: boolean): readonly ts.Node[] {
    const checker: Option.Option<ts.TypeChecker> = registered
      ? Option.some(TypeScriptPrograms.singleSource(source))
      : Option.none()
    const found: ts.Node[] = []
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isImportSpecifier(node)) {
        if (!registered && HashComputation.importsFactory(node)) found.push(node)
        return
      }
      if (
        HashComputation.computation(node) ||
        (ts.isIdentifier(node) &&
          Option.exists(checker, (typeChecker: ts.TypeChecker): boolean =>
            HashComputation.usesImportedFactory(node, typeChecker),
          ))
      )
        found.push(node)
      ts.forEachChild(node, visit)
    }
    visit(source)
    return found
  }

  private static usesImportedFactory(node: ts.Identifier, checker: ts.TypeChecker): boolean {
    return (
      !HashComputation.typePosition(node) &&
      Option.exists(
        Option.fromUndefinedOr(checker.getSymbolAtLocation(node)?.declarations),
        (declarations: readonly ts.Declaration[]): boolean =>
          declarations.some(
            (declaration: ts.Declaration): boolean =>
              ts.isImportSpecifier(declaration) && HashComputation.importsFactory(declaration),
          ),
      )
    )
  }

  /**
   * @fallback 未使用 as 的 TypeScript 导入，其本地名也是原始导出名。
   */
  private static importsFactory(node: ts.ImportSpecifier): boolean {
    if (node.isTypeOnly) return false
    const imported: ts.ModuleExportName = node.propertyName ?? node.name
    const named: ts.Node = node.parent
    if (!ts.isNamedImports(named)) return false
    const clause: ts.ImportClause = named.parent
    if (clause.phaseModifier === ts.SyntaxKind.TypeKeyword) return false
    return (
      HashComputation.factory(imported.text) &&
      HashComputation.cryptoModule(clause.parent.moduleSpecifier)
    )
  }

  private static computation(node: ts.Node): boolean {
    if (ts.isBindingElement(node))
      return Option.exists(
        TypeScriptSource.bindingMemberName(node),
        HashComputation.factories.has.bind(HashComputation.factories),
      )
    if (ts.isIdentifier(node) && HashComputation.factories.has(node.text))
      return (
        !ts.isBindingElement(node.parent) &&
        !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) &&
        !HashComputation.typePosition(node)
      )
    if (ts.isPropertyAccessExpression(node)) {
      if (HashComputation.factories.has(node.name.text)) return true
      return (
        node.name.text === 'hash' &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'crypto'
      )
    }
    if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression))
      return HashComputation.factories.has(node.argumentExpression.text)
    return (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'digest' &&
      ts.isPropertyAccessExpression(node.expression.expression) &&
      node.expression.expression.name.text === 'subtle'
    )
  }

  private static factory(name: string): boolean {
    return HashComputation.factories.has(name) || name === 'hash'
  }

  private static cryptoModule(specifier: ts.Expression): boolean {
    return ts.isStringLiteral(specifier) && HashComputation.modules.has(specifier.text)
  }

  private static typePosition(node: ts.Identifier): boolean {
    const parent: ts.Node = node.parent
    if (ts.isTypeReferenceNode(parent) || ts.isTypeQueryNode(parent)) return true
    if (ts.isImportSpecifier(parent) && parent.isTypeOnly) return true
    return (
      ts.isImportDeclaration(parent) &&
      parent.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword
    )
  }
}
