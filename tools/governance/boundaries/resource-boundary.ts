import ts from 'typescript'
import { Option } from 'effect'
import { z } from 'zod'
import { TypeScriptSource } from '../source/typescript-source.ts'

interface EslintBindings {
  readonly constructors: ReadonlySet<string>
  readonly namespaces: ReadonlySet<string>
}

/** @anchor resource-boundary */
export class LintFixtureProject {
  public static readonly relativePath: string = 'test/data/lint/tsconfig.json'

  private static readonly fixtureProject: z.ZodType = z.strictObject({
    files: z.tuple([z.literal('../../modules/tools/style_rules.test.ts')]),
    compilerOptions: z.object({ types: z.tuple([]), noResolve: z.literal(true) }),
  })

  private constructor() {}

  /** @anchor resource-boundary */
  public static valid(source: string): boolean {
    return LintFixtureProject.fixtureProject.safeParse(JSON.parse(source)).success
  }
}

/** @anchor resource-boundary */
export class ResourceBoundary {
  private static readonly projectOwners: ReadonlyMap<string, string> = new Map([
    ['test/modules/tools/style_rules.test.ts', LintFixtureProject.relativePath],
  ])
  private static readonly programFactories: ReadonlySet<string> = new Set([
    'createProgram',
    'createIncrementalProgram',
    'createEmitAndSemanticDiagnosticsBuilderProgram',
    'createSemanticDiagnosticsBuilderProgram',
    'createWatchProgram',
    'createSolutionBuilder',
    'createSolutionBuilderWithWatch',
    'createLanguageService',
  ])
  private static readonly architectureFactories: ReadonlySet<string> = new Set([
    'createLanguageServices',
    'fromSource',
    'fromWorkspace',
  ])
  private static readonly ownedFactories: ReadonlyMap<string, ReadonlySet<string>> = new Map([
    ['tools/cli/checks/TypedCheck.ts', new Set(['open'])],
    ['tools/governance/source/TypeScriptPrograms.ts', new Set(['createIncrementalProgram'])],
    ['tools/governance/architecture/derive-rules.ts', ResourceBoundary.architectureFactories],
  ])
  private static readonly phaseOwners: ReadonlyMap<string, readonly string[]> = new Map([
    ['script', ['check', 'ci', 'tools']],
    ['worktree', ['check', 'ci']],
    ['checks', ['gate']],
    ['tools', ['checks', 'worktree']],
  ])
  private constructor() {}

  /** @anchor resource-boundary */
  public static check(source: ts.SourceFile): readonly string[] {
    if (source.fileName === 'vitest.config.mjs' && !ResourceBoundary.adaptiveWorkers(source))
      return [
        'vitest.config.mjs: 必须启用文件并行并由 TestConcurrency.forRun 根据运行资源设置 maxWorkers',
      ]

    const { constructors, namespaces }: EslintBindings = ResourceBoundary.eslintBindings(source)
    const violations: string[] = [...ResourceBoundary.testResources(source)]
    const visitedFactories: Set<string> = new Set()
    const seenFactory: (name: string) => boolean = (name: string): boolean => {
      const seen: boolean = visitedFactories.has(name)
      visitedFactories.add(name)
      return seen
    }
    const report: (node: ts.Node, message: string) => void = (
      node: ts.Node,
      message: string,
    ): void => {
      const line: number = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
      violations.push(`${source.fileName}:${String(line)}: ${message}`)
    }
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      const factory: Option.Option<string> = ResourceBoundary.factoryViolation(
        source.fileName,
        node,
        seenFactory,
      )
      if (Option.isSome(factory)) report(node, factory.value)
      if (ts.isNewExpression(node) && ResourceBoundary.eslint(node, constructors, namespaces)) {
        const options: Option.Option<ts.Expression> = Option.fromUndefinedOr(node.arguments?.[0])
        if (
          Option.isNone(options) ||
          !ts.isObjectLiteralExpression(options.value) ||
          !ResourceBoundary.isolatedConfig(options.value)
        )
          report(node, 'ESLint API 必须显式指定 overrideConfigFile: true，避免隐式加载整仓配置')
      }
      if (
        source.fileName !== 'tools/governance/coding/eslint/CodebaseConfiguration.ts' &&
        (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) &&
        Option.contains(ResourceBoundary.name(Option.some(node.name)), 'parserOptions')
      ) {
        report(node, 'ESLint parserOptions 由共享配置工厂装配')
      }
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === 'CodebaseConfiguration' &&
        node.expression.name.text === 'create' &&
        node.arguments.length > 3 &&
        !ResourceBoundary.borrowedProgram(
          source.fileName,
          Option.fromUndefinedOr(node.arguments[3]),
        ) &&
        !ResourceBoundary.approvedProject(
          Option.fromUndefinedOr(node.arguments[3]),
          Option.fromUndefinedOr(ResourceBoundary.projectOwners.get(source.fileName)),
        )
      ) {
        report(node, 'ESLint 类型图只能由仓库 lint 入口或显式隔离的规则夹具加载')
      }
      if (
        source.fileName === 'tools/cli/checks/CommitCheck.ts' &&
        ts.isPropertyAccessExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'CommitCheck' &&
        ResourceBoundary.phaseOwners.has(node.name.text) &&
        !ResourceBoundary.sequential(node)
      ) {
        report(node, '检查阶段必须直接 await 执行，避免重任务在同一进程调度中重叠')
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    return violations
  }

  private static factoryViolation(
    relativePath: string,
    node: ts.Node,
    seen: (factory: string) => boolean,
  ): Option.Option<string> {
    if (ResourceBoundary.unownedProgramFactory(relativePath, node))
      return Option.some('自举检查只能从 TypeScriptPrograms 创建 Program')
    if (
      relativePath !== 'tools/governance/architecture/derive-rules.ts' &&
      ResourceBoundary.architectureFactory(node)
    )
      return Option.some('LikeC4 语言服务和模型必须由 ArchitectureRules 构造')
    if (!ts.isCallExpression(node)) return Option.none()
    const owned: Option.Option<ReadonlySet<string>> = Option.fromUndefinedOr(
      ResourceBoundary.ownedFactories.get(relativePath),
    )
    if (Option.isNone(owned)) return Option.none()
    const target: ts.Expression = node.expression
    const member: ts.Expression = ts.isPropertyAccessExpression(target) ? target.name : target
    if (ts.isIdentifier(member) && owned.value.has(member.text) && seen(member.text))
      return Option.some('重对象在其所有者中只能有一个构造点：' + member.text)
    return Option.none()
  }

  private static unownedProgramFactory(relativePath: string, node: ts.Node): boolean {
    if (
      !relativePath.startsWith('tools/') ||
      relativePath === 'tools/governance/source/TypeScriptPrograms.ts'
    )
      return false
    if (
      ts.isImportSpecifier(node) &&
      TypeScriptSource.importedName(node) === 'RepositoryTypeScript'
    )
      return relativePath !== 'tools/cli/checks/TypedCheck.ts'
    return ResourceBoundary.factoryReference(node, ResourceBoundary.programFactories)
  }

  private static architectureFactory(node: ts.Node): boolean {
    if (ts.isStringLiteralLike(node))
      return node.text === 'likec4' || node.text === '@likec4/language-server'
        ? ts.isImportDeclaration(node.parent) ||
            ts.isExportDeclaration(node.parent) ||
            (ts.isCallExpression(node.parent) &&
              (node.parent.expression.kind === ts.SyntaxKind.ImportKeyword ||
                (ts.isIdentifier(node.parent.expression) &&
                  node.parent.expression.text === 'require')))
        : false
    return (
      ts.isImportSpecifier(node) &&
      ResourceBoundary.factoryReference(node, ResourceBoundary.architectureFactories)
    )
  }

  private static factoryReference(node: ts.Node, names: ReadonlySet<string>): boolean {
    if (ts.isPropertyAccessExpression(node)) return names.has(node.name.text)
    if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression))
      return names.has(node.argumentExpression.text)
    if (ts.isImportSpecifier(node)) return names.has(TypeScriptSource.importedName(node))
    return (
      ts.isBindingElement(node) &&
      Option.exists(TypeScriptSource.bindingMemberName(node), (name: string): boolean =>
        names.has(name),
      )
    )
  }

  private static borrowedProgram(
    relativePath: string,
    input: Option.Option<ts.Expression>,
  ): boolean {
    if (
      relativePath !== 'tools/governance/coding/eslint/workspace.mjs' ||
      Option.isNone(input) ||
      !ts.isCallExpression(input.value)
    )
      return false
    const options: Option.Option<ts.Expression> = Option.fromUndefinedOr(input.value.arguments[0])
    if (Option.isNone(options) || !ts.isObjectLiteralExpression(options.value)) return false
    const entries: ts.NodeArray<ts.ObjectLiteralElementLike> = options.value.properties
    return (
      entries.length === 1 &&
      Option.isSome(ResourceBoundary.configProperty(options, 'tsconfigRootDir'))
    )
  }

  /** @anchor test-concurrency */
  private static adaptiveWorkers(source: ts.SourceFile): boolean {
    const entry: Option.Option<ts.ExportAssignment> = Option.fromUndefinedOr(
      source.statements.find(ts.isExportAssignment),
    )
    if (Option.isNone(entry) || !ts.isCallExpression(entry.value.expression)) return false
    const config: Option.Option<ts.Expression> = Option.fromUndefinedOr(
      entry.value.expression.arguments[0],
    )
    const test: Option.Option<ts.Expression> = ResourceBoundary.configProperty(config, 'test')
    if (
      !Option.exists(
        ResourceBoundary.configProperty(test, 'fileParallelism'),
        (value: ts.Expression): boolean => value.kind === ts.SyntaxKind.TrueKeyword,
      )
    )
      return false
    const workers: Option.Option<ts.Expression> = ResourceBoundary.configProperty(
      test,
      'maxWorkers',
    )
    return Option.exists(
      workers,
      (value: ts.Expression): boolean =>
        ts.isCallExpression(value) &&
        ts.isPropertyAccessExpression(value.expression) &&
        ts.isIdentifier(value.expression.expression) &&
        value.expression.expression.text === 'TestConcurrency' &&
        value.expression.name.text === 'forRun' &&
        value.arguments.length === 1,
    )
  }

  private static configProperty(
    input: Option.Option<ts.Expression>,
    key: string,
  ): Option.Option<ts.Expression> {
    if (Option.isNone(input) || !ts.isObjectLiteralExpression(input.value)) return Option.none()
    const property: Option.Option<ts.ObjectLiteralElementLike> = Option.fromUndefinedOr(
      input.value.properties.findLast(
        (entry: ts.ObjectLiteralElementLike): boolean =>
          ts.isSpreadAssignment(entry) ||
          ts.isComputedPropertyName(entry.name) ||
          Option.contains(ResourceBoundary.name(Option.fromUndefinedOr(entry.name)), key),
      ),
    )
    return Option.flatMap(
      property,
      (entry: ts.ObjectLiteralElementLike): Option.Option<ts.Expression> =>
        ts.isPropertyAssignment(entry) ? Option.some(entry.initializer) : Option.none(),
    )
  }

  /** @anchor resource-boundary */
  private static testResources(source: ts.SourceFile): readonly string[] {
    if (!source.fileName.startsWith('test/modules/')) return []
    const browsers: ReadonlySet<string> = TypeScriptSource.localImportNames(source, 'playwright', [
      'chromium',
      'firefox',
      'webkit',
    ])
    const unzip: ReadonlySet<string> = TypeScriptSource.localImportNames(source, 'fflate', [
      'unzip',
      'unzipSync',
      'Unzip',
    ])
    if (browsers.size === 0 && unzip.size === 0) return []
    const violations: string[] = []
    let launches: number = 0
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isIdentifier(node) && !ts.isImportSpecifier(node.parent)) {
        const parent: ts.Node = node.parent
        if (browsers.has(node.text)) {
          launches += 1
          if (launches > 1 || !ResourceBoundary.browserSuiteLaunch(node))
            violations.push('浏览器启动只能出现在套件共用的单次 beforeAll')
        }
        if (
          unzip.has(node.text) &&
          (!ts.isCallExpression(parent) ||
            parent.expression !== node ||
            !ResourceBoundary.budgetedUnzip(node, source.fileName))
        )
          violations.push('测试解包须使用有成员数和字节预算的 VSIX 入口')
      }
      if (
        browsers.size > 0 &&
        ts.isPropertyAccessExpression(node) &&
        node.name.text === 'concurrent'
      )
        violations.push('持有浏览器的套件须依次执行用例')
      ts.forEachChild(node, visit)
    }
    visit(source)
    return violations.map((violation: string): string => `${source.fileName}: ${violation}`)
  }

  private static eslintBindings(source: ts.SourceFile): EslintBindings {
    const constructors: ReadonlySet<string> = TypeScriptSource.localImportNames(source, 'eslint', [
      'ESLint',
    ])
    const namespaces: Set<string> = new Set()
    for (const statement of source.statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        statement.moduleSpecifier.text !== 'eslint'
      )
        continue
      const bindings: Option.Option<ts.NamedImportBindings> = Option.fromUndefinedOr(
        statement.importClause?.namedBindings,
      )
      if (Option.isSome(bindings) && ts.isNamespaceImport(bindings.value))
        namespaces.add(bindings.value.name.text)
    }
    return { constructors, namespaces }
  }

  private static browserSuiteLaunch(engine: ts.Identifier): boolean {
    const member: ts.Node = engine.parent
    if (
      !ts.isPropertyAccessExpression(member) ||
      member.expression !== engine ||
      member.name.text !== 'launch'
    )
      return false
    const launch: ts.Node = member.parent
    if (!ts.isCallExpression(launch) || launch.expression !== member) return false
    let owner: ts.Node = launch.parent
    while (!ts.isFunctionLike(owner) && !ts.isSourceFile(owner)) {
      if (ts.isIterationStatement(owner, false)) return false
      owner = owner.parent
    }
    const hook: ts.Node = owner.parent
    if (
      !ts.isArrowFunction(owner) ||
      !ts.isCallExpression(hook) ||
      !ts.isIdentifier(hook.expression) ||
      hook.expression.text !== 'beforeAll' ||
      !ts.isExpressionStatement(hook.parent) ||
      !ts.isBlock(hook.parent.parent)
    )
      return false
    const suite: ts.Node = hook.parent.parent.parent
    if (ts.isClassStaticBlockDeclaration(suite)) return true
    return (
      ts.isArrowFunction(suite) &&
      ts.isCallExpression(suite.parent) &&
      ts.isIdentifier(suite.parent.expression) &&
      suite.parent.expression.text === 'describe' &&
      ts.isExpressionStatement(suite.parent.parent) &&
      ts.isBlock(suite.parent.parent.parent) &&
      ts.isClassStaticBlockDeclaration(suite.parent.parent.parent.parent)
    )
  }

  private static budgetedUnzip(node: ts.Node, relativePath: string): boolean {
    let owner: ts.Node = node.parent
    while (!ts.isFunctionLike(owner) && !ts.isSourceFile(owner)) owner = owner.parent
    return (
      relativePath === 'test/modules/vscode-frontend/extension.test.ts' &&
      ts.isMethodDeclaration(owner) &&
      ts.isIdentifier(owner.name) &&
      owner.name.text === 'unpack'
    )
  }

  private static eslint(
    node: ts.NewExpression,
    constructors: ReadonlySet<string>,
    namespaces: ReadonlySet<string>,
  ): boolean {
    const target: ts.Expression = node.expression
    return (
      (ts.isIdentifier(target) && constructors.has(target.text)) ||
      (ts.isPropertyAccessExpression(target) &&
        ts.isIdentifier(target.expression) &&
        namespaces.has(target.expression.text) &&
        target.name.text === 'ESLint')
    )
  }

  private static isolatedConfig(options: ts.ObjectLiteralExpression): boolean {
    const last: Option.Option<ts.ObjectLiteralElementLike> = Option.fromUndefinedOr(
      options.properties.findLast(
        (entry: ts.ObjectLiteralElementLike): boolean =>
          ts.isSpreadAssignment(entry) ||
          Option.contains(
            ResourceBoundary.name(Option.fromUndefinedOr(entry.name)),
            'overrideConfigFile',
          ),
      ),
    )
    return (
      Option.isSome(last) &&
      ts.isPropertyAssignment(last.value) &&
      last.value.initializer.kind === ts.SyntaxKind.TrueKeyword
    )
  }

  private static approvedProject(
    argument: Option.Option<ts.Expression>,
    project: Option.Option<string>,
  ): boolean {
    if (Option.isNone(argument) || Option.isNone(project) || !ts.isCallExpression(argument.value))
      return false
    const options: Option.Option<ts.Expression> = Option.fromUndefinedOr(
      argument.value.arguments[0],
    )
    return (
      Option.isSome(options) &&
      ts.isObjectLiteralExpression(options.value) &&
      options.value.properties.every(
        (entry: ts.ObjectLiteralElementLike): boolean =>
          ts.isPropertyAssignment(entry) &&
          ResourceBoundary.approvedProjectOption(entry, project.value),
      )
    )
  }

  private static approvedProjectOption(entry: ts.PropertyAssignment, project: string): boolean {
    const name: Option.Option<string> = ResourceBoundary.name(Option.some(entry.name))
    if (Option.contains(name, 'project'))
      return ts.isStringLiteral(entry.initializer) && entry.initializer.text === project
    return (
      Option.contains(name, 'tsconfigRootDir') ||
      Option.contains(name, 'disallowAutomaticSingleRunInference')
    )
  }

  private static sequential(member: ts.PropertyAccessExpression): boolean {
    if (!ts.isCallExpression(member.parent) || member.parent.expression !== member) return false
    if (!ts.isAwaitExpression(member.parent.parent)) return false
    let owner: ts.Node = member.parent.parent
    while (!ts.isFunctionLike(owner) && !ts.isSourceFile(owner)) owner = owner.parent
    return (
      ts.isMethodDeclaration(owner) &&
      ts.isClassDeclaration(owner.parent) &&
      Option.exists(ResourceBoundary.name(Option.some(owner.name)), (name: string): boolean =>
        Option.exists(
          Option.fromUndefinedOr(ResourceBoundary.phaseOwners.get(member.name.text)),
          (owners: readonly string[]): boolean => owners.includes(name),
        ),
      )
    )
  }

  private static name(name: Option.Option<ts.PropertyName>): Option.Option<string> {
    return Option.flatMap(name, (node: ts.PropertyName): Option.Option<string> =>
      ts.isIdentifier(node) || ts.isStringLiteralLike(node)
        ? Option.some(node.text)
        : Option.none(),
    )
  }
}
