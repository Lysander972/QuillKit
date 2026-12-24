import ts from 'typescript'
import { TypeScriptPrograms } from '../source/TypeScriptPrograms.ts'
import { posix } from 'node:path'
import { Option } from 'effect'
import {
  StaticExemptionTag,
  TypeScriptLineTags,
} from '@lilysandros/requirements-trace/typescript-source'

interface EnvironmentImports {
  readonly processes: Set<ts.Identifier>
  readonly environments: Set<ts.Identifier>
  readonly registries: Set<ts.Identifier>
  readonly launches: Set<ts.Identifier>
  readonly childProcesses: Set<ts.Identifier>
}

/** @anchor environment-boundary */
interface EnvironmentReference {
  readonly name: string
  readonly line: number
  readonly position: number
}

/** @anchor environment-boundary */
export class EnvironmentScan {
  private constructor() {}

  /** @anchor environment-boundary */
  public static check(
    source: ts.SourceFile,
    registered: readonly string[],
    constants: ReadonlyMap<string, string>,
  ): string[] {
    const relativePath: string = source.fileName
    const references: readonly EnvironmentReference[] = EnvironmentScan.apiReferences(
      source,
      constants,
    )
    const violations: string[] = references
      .filter((reference: EnvironmentReference): boolean => !registered.includes(reference.name))
      .map((reference: EnvironmentReference): string =>
        reference.name === '*'
          ? `${relativePath}:${String(reference.line)}: 环境变量访问未明确名称，必须消除动态读取或登记具体访问用途`
          : `${relativePath}:${String(reference.line)}: 未登记环境变量 ${reference.name}`,
      )
    return [
      ...violations,
      ...EnvironmentScan.suspected(
        source.text,
        relativePath,
        registered,
        Option.some(source),
        references.map((reference: EnvironmentReference): number => reference.position),
      ),
    ]
  }

  /**
   * @anchor environment-text
   * @format-exempt environment-text-patterns
   */
  public static suspected(
    text: string,
    relativePath: string,
    registered: readonly string[],
    parsed: Option.Option<ts.SourceFile>,
    exactPositions: readonly number[],
  ): string[] {
    const violations: string[] = []
    const report: (content: string, line: number) => void = (
      content: string,
      line: number,
    ): void => {
      const pattern: RegExp = Option.isSome(parsed)
        ? /^[A-Z][A-Z0-9]*_[A-Z0-9_]*$/g
        : /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g
      for (const match of content.matchAll(pattern)) {
        if (!registered.includes(match[0])) {
          violations.push(
            `${relativePath}:${String(line)}: 疑似环境变量 ${match[0]}，需登记、删除或标记 @non-environment-variable`,
          )
        }
      }
    }
    if (Option.isNone(parsed)) {
      text.split('\n').forEach((line: string, index: number): void => {
        // eslint-disable-next-line no-restricted-properties -- 外部文本的缩进注释由首个非空白字符 # 标记。
        const content: string = line.trimStart()
        if (
          !content.startsWith('#') &&
          !TypeScriptLineTags.explains(content, StaticExemptionTag.EnvironmentVariable)
        ) {
          report(line, index + 1)
        }
      })
      return violations
    }
    const source: ts.SourceFile = parsed.value
    const lineTagRanges: readonly (readonly [number, number])[] = TypeScriptLineTags.lineTagRanges(
      source,
      StaticExemptionTag.EnvironmentVariable,
    )
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (
        ts.isStringLiteralLike(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)
      ) {
        const parent: ts.Node = node.parent
        const key: boolean =
          (ts.isPropertyAssignment(parent) ||
            ts.isMethodDeclaration(parent) ||
            ts.isPropertyDeclaration(parent) ||
            ts.isPropertySignature(parent)) &&
          parent.name === node
        const module: boolean = ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)
        const exempt: boolean = lineTagRanges.some(
          ([start, end]: readonly [number, number]): boolean =>
            node.getStart(source) >= start && node.end <= end,
        )
        if (!key && !module && !exempt && !exactPositions.includes(node.getStart(source))) {
          report(node.text, source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    return violations
  }

  /** @anchor environment-boundary */
  private static apiReferences(
    source: ts.SourceFile,
    constants: ReadonlyMap<string, string>,
  ): readonly EnvironmentReference[] {
    const { processes, environments, registries, launches, childProcesses }: EnvironmentImports =
      EnvironmentScan.imports(source)
    const references: EnvironmentReference[] = []
    let checker: Option.Option<ts.TypeChecker> = Option.none()
    const typeChecker: () => ts.TypeChecker = (): ts.TypeChecker => {
      if (Option.isSome(checker)) return checker.value
      const created: ts.TypeChecker = TypeScriptPrograms.singleSource(source)
      checker = Option.some(created)
      return created
    }
    const boundTo: (identifier: ts.Identifier, bindings: ReadonlySet<ts.Identifier>) => boolean = (
      identifier: ts.Identifier,
      bindings: ReadonlySet<ts.Identifier>,
    ): boolean =>
      bindings.size > 0 &&
      typeChecker()
        .getSymbolAtLocation(identifier)
        ?.declarations?.some(
          (declaration: ts.Declaration): boolean =>
            (ts.isImportSpecifier(declaration) ||
              ts.isImportClause(declaration) ||
              ts.isNamespaceImport(declaration)) &&
            Option.exists(
              Option.fromUndefinedOr(declaration.name),
              (name: ts.Identifier): boolean => bindings.has(name),
            ),
        ) === true
    // noLib 下 TS 仍合成 globalThis 符号（declarations 为空），未绑定判定须看声明有无。
    const unboundGlobal: (identifier: ts.Identifier) => boolean = (
      identifier: ts.Identifier,
    ): boolean => {
      const symbol: Option.Option<ts.Symbol> = Option.fromNullishOr(
        typeChecker().getSymbolAtLocation(identifier),
      )
      return (
        Option.isNone(symbol) ||
        !Option.exists(
          Option.fromUndefinedOr(symbol.value.declarations),
          (declarations: readonly ts.Declaration[]): boolean => declarations.length > 0,
        )
      )
    }
    const constantName: (node: ts.Node) => string = (node: ts.Node): string => {
      if (ts.isStringLiteralLike(node)) {
        return node.text
      }
      if (
        ts.isPropertyAccessExpression(node) &&
        ts.isIdentifier(node.expression) &&
        boundTo(node.expression, registries)
      ) {
        const name: Option.Option<string> = Option.fromNullishOr(
          constants.get('EnvironmentVariables.' + node.name.text),
        )
        if (Option.isSome(name)) {
          return name.value
        }
      }
      return '*'
    }
    const report: (node: ts.Node, name: string) => void = (node: ts.Node, name: string): void => {
      references.push({
        name,
        line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
        position: node.getStart(source),
      })
    }
    const objectProperties: (
      expression: ts.Expression,
      visited: ReadonlySet<ts.Symbol>,
    ) => readonly (ts.ObjectLiteralElementLike | ts.Expression)[] = (
      expression: ts.Expression,
      visited: ReadonlySet<ts.Symbol>,
    ): readonly (ts.ObjectLiteralElementLike | ts.Expression)[] => {
      if (
        ts.isParenthesizedExpression(expression) ||
        ts.isAsExpression(expression) ||
        ts.isSatisfiesExpression(expression)
      ) {
        return objectProperties(expression.expression, visited)
      }
      if (ts.isIdentifier(expression)) {
        const symbol: Option.Option<ts.Symbol> = Option.fromNullishOr(
          ts.isShorthandPropertyAssignment(expression.parent)
            ? typeChecker().getShorthandAssignmentValueSymbol(expression.parent)
            : typeChecker().getSymbolAtLocation(expression),
        )
        const declaration: Option.Option<ts.Declaration> = Option.flatMap(
          symbol,
          (resolved: ts.Symbol): Option.Option<ts.Declaration> =>
            Option.fromNullishOr(resolved.valueDeclaration),
        )
        if (
          Option.isSome(symbol) &&
          !visited.has(symbol.value) &&
          Option.isSome(declaration) &&
          ts.isVariableDeclaration(declaration.value)
        ) {
          const initializer: Option.Option<ts.Expression> = Option.fromUndefinedOr(
            declaration.value.initializer,
          )
          if (Option.isSome(initializer))
            return objectProperties(initializer.value, new Set([...visited, symbol.value]))
        }
      }
      if (ts.isObjectLiteralExpression(expression)) {
        return expression.properties.flatMap(
          (
            property: ts.ObjectLiteralElementLike,
          ): readonly (ts.ObjectLiteralElementLike | ts.Expression)[] =>
            ts.isSpreadAssignment(property)
              ? objectProperties(property.expression, visited)
              : [property],
        )
      }
      return [expression]
    }
    const propertyName: (name: ts.PropertyName) => string = (name: ts.PropertyName): string =>
      ts.isIdentifier(name)
        ? name.text
        : constantName(ts.isComputedPropertyName(name) ? name.expression : name)
    const collectLaunchEnvironment: (environment: ts.Expression) => void = (
      environment: ts.Expression,
    ): void => {
      if (EnvironmentScan.isCleanEnvironment(environment)) return
      for (const entry of objectProperties(environment, new Set())) {
        const value: ts.Node = ts.isSpreadAssignment(entry) ? entry.expression : entry
        if (EnvironmentScan.isCleanEnvironment(value)) continue
        if (ts.isPropertyAssignment(entry) || ts.isShorthandPropertyAssignment(entry))
          report(entry.name, propertyName(entry.name))
        else report(entry, '*')
      }
    }
    const scanLaunchOptions: (node: ts.CallExpression) => void = (
      node: ts.CallExpression,
    ): void => {
      for (const argument of node.arguments)
        for (const option of objectProperties(argument, new Set()))
          if (
            (ts.isPropertyAssignment(option) || ts.isShorthandPropertyAssignment(option)) &&
            propertyName(option.name) === 'env'
          )
            collectLaunchEnvironment(
              ts.isShorthandPropertyAssignment(option) ? option.name : option.initializer,
            )
    }
    const isProcess: (owner: ts.Expression) => boolean = (owner: ts.Expression): boolean => {
      if (ts.isIdentifier(owner))
        return (
          boundTo(owner, processes) ||
          (owner.text === 'process' &&
            Option.isNone(Option.fromUndefinedOr(typeChecker().getSymbolAtLocation(owner))))
        )
      return (
        ts.isPropertyAccessExpression(owner) &&
        owner.name.text === 'process' &&
        ts.isIdentifier(owner.expression) &&
        owner.expression.text === 'globalThis' &&
        unboundGlobal(owner.expression)
      )
    }
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ((ts.isIdentifier(node.expression) && boundTo(node.expression, launches)) ||
          (ts.isPropertyAccessExpression(node.expression) &&
            ts.isIdentifier(node.expression.expression) &&
            EnvironmentScan.launchNames.includes(node.expression.name.text) &&
            boundTo(node.expression.expression, childProcesses)))
      )
        scanLaunchOptions(node)
      const processOwner: Option.Option<ts.Expression> = EnvironmentScan.environmentOwner(node)
      if (
        Option.exists(processOwner, isProcess) ||
        (ts.isIdentifier(node) &&
          boundTo(node, environments) &&
          !ts.isImportSpecifier(node.parent) &&
          !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node))
      )
        references.push(EnvironmentScan.access(node, source, constantName))
      ts.forEachChild(node, visit)
    }
    visit(source)
    return [
      ...new Map(
        references.map((reference: EnvironmentReference): [string, EnvironmentReference] => [
          String(reference.position) + ':' + reference.name,
          reference,
        ]),
      ).values(),
    ]
  }

  private static readonly launchNames: readonly string[] = [
    'spawn',
    'spawnSync',
    'exec',
    'execSync',
    'execFile',
    'execFileSync',
    'fork',
  ]

  private static isCleanEnvironment(node: ts.Node): boolean {
    return (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'cleanEnv'
    )
  }

  private static environmentOwner(node: ts.Node): Option.Option<ts.Expression> {
    if (ts.isPropertyAccessExpression(node) && node.name.text === 'env')
      return Option.some(node.expression)
    if (
      ts.isElementAccessExpression(node) &&
      ts.isStringLiteral(node.argumentExpression) &&
      node.argumentExpression.text === 'env'
    )
      return Option.some(node.expression)
    return Option.none()
  }

  private static access(
    node: ts.Node,
    source: ts.SourceFile,
    constantName: (node: ts.Node) => string,
  ): EnvironmentReference {
    const access: ts.Node = node.parent
    const line: number = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
    const position: number = ts.isElementAccessExpression(access)
      ? access.argumentExpression.getStart(source)
      : node.getStart(source)
    if (ts.isPropertyAccessExpression(access) && access.expression === node)
      return { name: access.name.text, line, position }
    if (ts.isElementAccessExpression(access) && access.expression === node)
      return { name: constantName(access.argumentExpression), line, position }
    return { name: '*', line, position }
  }

  private static imports(source: ts.SourceFile): EnvironmentImports {
    const imports: EnvironmentImports = {
      processes: new Set(),
      environments: new Set(),
      registries: new Set(),
      launches: new Set(),
      childProcesses: new Set(),
    }
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
        continue
      const imported: Option.Option<ts.ImportClause> = Option.fromUndefinedOr(
        statement.importClause,
      )
      if (Option.isNone(imported) || imported.value.phaseModifier === ts.SyntaxKind.TypeKeyword)
        continue
      const clause: ts.ImportClause = imported.value
      const moduleName: string = statement.moduleSpecifier.text
      const bindings: readonly ts.ImportSpecifier[] = EnvironmentScan.namedBindings(
        Option.fromUndefinedOr(clause.namedBindings),
      )
      EnvironmentScan.addImport(moduleName, clause, bindings, source.fileName, imports)
    }
    return imports
  }

  private static addImport(
    moduleName: string,
    clause: ts.ImportClause,
    bindings: readonly ts.ImportSpecifier[],
    relativePath: string,
    imports: EnvironmentImports,
  ): void {
    switch (moduleName) {
      case 'child_process':
      case 'node:child_process':
        for (const binding of EnvironmentScan.namespaceBindings(clause))
          imports.childProcesses.add(binding)
        for (const binding of bindings)
          if (EnvironmentScan.launchNames.includes(EnvironmentScan.importedName(binding)))
            imports.launches.add(binding.name)
        return
      case 'process':
      case 'node:process':
        for (const binding of EnvironmentScan.namespaceBindings(clause))
          imports.processes.add(binding)
        EnvironmentScan.processBindings(bindings, imports)
        return
    }
    // @non-manual-path 集中环境变量登记模块的导入身份
    if (
      posix.join(posix.dirname(relativePath), moduleName) !==
      'tools/cli/runtime/EnvironmentVariables.ts'
    )
      return
    for (const binding of bindings)
      if (EnvironmentScan.importedName(binding) === 'EnvironmentVariables')
        imports.registries.add(binding.name)
  }

  private static processBindings(
    bindings: readonly ts.ImportSpecifier[],
    { processes, environments }: EnvironmentImports,
  ): void {
    for (const binding of bindings) {
      switch (EnvironmentScan.importedName(binding)) {
        case 'env':
          environments.add(binding.name)
          break
        case 'default':
          processes.add(binding.name)
          break
      }
    }
  }

  private static namespaceBindings(clause: ts.ImportClause): readonly ts.Identifier[] {
    const target: ts.Identifier[] = Option.toArray(Option.fromUndefinedOr(clause.name))
    const bindings: Option.Option<ts.NamedImportBindings> = Option.fromUndefinedOr(
      clause.namedBindings,
    )
    if (Option.isSome(bindings) && ts.isNamespaceImport(bindings.value))
      target.push(bindings.value.name)
    return target
  }

  private static namedBindings(
    bindings: Option.Option<ts.NamedImportBindings>,
  ): readonly ts.ImportSpecifier[] {
    if (Option.isNone(bindings) || !ts.isNamedImports(bindings.value)) return []
    return bindings.value.elements.filter(
      (binding: ts.ImportSpecifier): boolean => !binding.isTypeOnly,
    )
  }
  /**
   * @anchor environment-boundary
   * @fallback TypeScript ImportSpecifier 未起别名时 name 即原始导入名。
   */
  private static importedName(binding: ts.ImportSpecifier): string {
    const original: Option.Option<ts.ModuleExportName> = Option.fromNullishOr(binding.propertyName)
    return Option.isSome(original) ? original.value.text : binding.name.text
  }
}
