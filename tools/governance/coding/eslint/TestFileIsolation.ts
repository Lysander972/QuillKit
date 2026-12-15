import {
  CALL,
  findVariable,
  getPropertyName,
  getStaticValue,
  getStringIfConstant,
  ReferenceTracker,
  type TraceMap,
  type TrackedReferences,
} from '@eslint-community/eslint-utils'
import { posix, win32 } from 'node:path'
import { Option } from 'effect'
import type { Rule, Scope } from 'eslint'
interface MockReference {
  readonly node: Rule.Node
  readonly info: string
}
interface ConcurrentReference {
  readonly node: Rule.Node
  readonly path: readonly string[]
  readonly info: string
}
interface StaticPath {
  readonly expression: Parameters<typeof getStringIfConstant>[0]
}

/** @anchor test-file-isolation */
export class TestFileIsolation {
  private static readonly firstPath: readonly string[] = [
    'appendFile',
    'chmod',
    'chown',
    'createWriteStream',
    'lchmod',
    'lchown',
    'lutimes',
    'mkdir',
    'mkdtemp',
    'mkdtempDisposable',
    'open',
    'rm',
    'rmdir',
    'truncate',
    'unlink',
    'utimes',
    'writeFile',
  ]
  private static readonly destination: readonly string[] = ['copyFile', 'cp', 'link', 'symlink']
  private static readonly fileModules: readonly string[] = [
    'fs',
    'node:fs',
    'fs/promises',
    'node:fs/promises',
  ]
  private static readonly projectModules: ReadonlyMap<string, string> = new Map([
    ['Host.ts', 'Host'],
    ['PlatformFiles.ts', 'PlatformFiles'],
  ])
  private static readonly sharedPrototypes: ReadonlySet<string> = new Set([
    'PlatformFiles.ts',
    'ProjectFiles.ts',
  ])

  private constructor() {}

  public static readonly rule: Rule.RuleModule = {
    meta: {
      schema: [],
      messages: {
        shared:
          '测试不得将共享路径交给真实文件写入或工作区自愈。请使用隔离 mock 或独占测试工作区。',
        unknown: '并发用例的文件写入必须具有可静态追溯的独占目录或由模块替身处理。',
        concurrent:
          '修改文件模块或文件服务原型的 mock 必须在串行用例中执行，Vitest 文件级隔离继续生效。',
      },
    },
    create(context: Rule.RuleContext): Rule.RuleListener {
      return {
        'Program:exit'(): void {
          TestFileIsolation.check(context)
        },
      }
    },
  }

  private static check(context: Rule.RuleContext): void {
    const native: TraceMap<readonly number[]> = TestFileIsolation.nativeCalls()
    const files: TraceMap<readonly number[]> = { ...native, promises: native }
    const trace: TraceMap<readonly number[]> = {
      fs: files,
      'node:fs': files,
      'fs/promises': native,
      'node:fs/promises': native,
      'write-file-atomic': { [CALL]: [0], sync: { [CALL]: [0] } },
      '@quillkit/host': { Host: { open: { [CALL]: [0] } } },
      ...Object.fromEntries(TestFileIsolation.projectCalls(context)),
    }
    const tracker: ReferenceTracker = new ReferenceTracker(
      context.sourceCode.getScope(context.sourceCode.ast),
      { mode: 'legacy' },
    )
    const mockedMethods: ReadonlySet<string> = TestFileIsolation.mockedMethods(context, tracker)
    const parameterized: TraceMap<string> = { [CALL]: 'options' }
    const explicit: TraceMap<string> = { [CALL]: 'concurrent' }
    const selection: TraceMap<string> = {
      [CALL]: 'options',
      each: parameterized,
      for: parameterized,
      concurrent: { ...explicit, each: explicit, for: explicit },
    }
    const suites: TraceMap<string> = {
      vitest: { test: selection, it: selection, describe: selection },
    }
    const testReferences: readonly ConcurrentReference[] = [...tracker.iterateEsmReferences(suites)]
    const cases: ReadonlySet<object> = new Set(
      testReferences
        .filter(({ path }: ConcurrentReference): boolean => path.at(1) !== 'describe')
        .map(({ node }: ConcurrentReference): object => TestFileIsolation.registration(node)),
    )
    const concurrent: ReadonlySet<object> = new Set(
      testReferences.flatMap(({ node, info }: ConcurrentReference): readonly object[] => {
        const registration: Rule.Node = TestFileIsolation.registration(node)
        return info === 'concurrent' || TestFileIsolation.concurrentOption(context, registration)
          ? [registration]
          : []
      }),
    )
    for (const reference of [
      ...Array.from(tracker.iterateEsmReferences(trace)).filter(
        (reference: TrackedReferences<readonly number[]>): boolean =>
          !mockedMethods.has(reference.path.join('/')),
      ),
      ...tracker.iterateCjsReferences(trace),
    ]) {
      if (reference.node.type !== 'CallExpression') continue
      const ancestors: readonly object[] = context.sourceCode.getAncestors(reference.node)
      const concurrentScope: boolean = ancestors.some((ancestor: object): boolean =>
        concurrent.has(ancestor),
      )
      const testCase: Option.Option<object> = Option.fromUndefinedOr(
        ancestors.findLast((ancestor: object): boolean => cases.has(ancestor)),
      )
      TestFileIsolation.checkPaths(
        context,
        reference.node.arguments,
        Option.fromUndefinedOr(reference.path.at(-1)),
        reference.info,
        concurrentScope,
        testCase,
      )
    }
    if (concurrent.size > 0) TestFileIsolation.checkMockConcurrency(context, tracker)
  }

  private static registration(node: Rule.Node): Rule.Node {
    const parent: Option.Option<Rule.Node> = Option.fromNullishOr(node.parent)
    if (
      Option.isSome(parent) &&
      parent.value.type === 'CallExpression' &&
      parent.value.callee === node
    )
      return parent.value
    return node
  }

  private static concurrentOption(context: Rule.RuleContext, node: Rule.Node): boolean {
    if (node.type !== 'CallExpression') return false
    return Option.exists(
      Option.fromUndefinedOr(node.arguments.at(1)),
      (options: StaticPath['expression']): boolean => {
        if (options.type !== 'ObjectExpression') return false
        for (const property of options.properties) {
          if (
            property.type === 'Property' &&
            getPropertyName(property, context.sourceCode.getScope(property)) === 'concurrent' &&
            getStaticValue(property.value, context.sourceCode.getScope(property))?.value === true
          )
            return true
        }
        return false
      },
    )
  }

  private static mockedMethods(
    context: Rule.RuleContext,
    tracker: ReferenceTracker,
  ): ReadonlySet<string> {
    const mock: TraceMap<string> = {
      vitest: { vi: { mock: { [CALL]: 'mock' }, fn: { [CALL]: 'fn' } } },
    }
    const references: readonly MockReference[] = [...tracker.iterateEsmReferences(mock)]
    const emptyStubs: ReadonlySet<object> = new Set(
      references
        .filter(
          ({ node, info }: MockReference): boolean =>
            info === 'fn' && node.type === 'CallExpression' && node.arguments.length === 0,
        )
        .map(({ node }: MockReference): object => node),
    )
    const mocks: Set<string> = new Set()
    for (const { node, info } of references) {
      if (
        node.type !== 'CallExpression' ||
        info !== 'mock' ||
        context.sourceCode.getAncestors(node).length !== 2
      )
        continue
      const module: Option.Option<string> = TestFileIsolation.valuePath(
        context,
        Option.fromUndefinedOr(node.arguments.at(0)),
      )
      const factory: Option.Option<Parameters<typeof getStringIfConstant>[0]> =
        Option.fromUndefinedOr(node.arguments.at(1))
      if (
        Option.isNone(module) ||
        !TestFileIsolation.fileModules.includes(module.value) ||
        Option.isNone(factory) ||
        factory.value.type !== 'ArrowFunctionExpression' ||
        factory.value.body.type !== 'ObjectExpression'
      )
        continue
      for (const method of TestFileIsolation.replacedMembers(
        context,
        factory.value.body,
        emptyStubs,
      ))
        mocks.add(module.value + '/' + method)
    }
    return mocks
  }

  private static replacedMembers(
    context: Rule.RuleContext,
    factoryResult: StaticPath['expression'],
    emptyStubs: ReadonlySet<object>,
  ): ReadonlySet<string> {
    const methods: Set<string> = new Set()
    if (factoryResult.type !== 'ObjectExpression') return methods
    for (const property of factoryResult.properties) {
      if (property.type !== 'Property') return new Set()
      const member: Option.Option<string> = Option.fromNullishOr(
        getPropertyName(property, context.sourceCode.getScope(property)),
      )
      if (Option.isNone(member)) return new Set()
      if (emptyStubs.has(property.value)) methods.add(member.value)
      else methods.delete(member.value)
    }
    return methods
  }

  private static projectCalls(
    context: Rule.RuleContext,
  ): ReadonlyMap<string, TraceMap<readonly number[]>> {
    const modules: Map<string, TraceMap<readonly number[]>> = new Map()
    for (const statement of context.sourceCode.ast.body) {
      if (statement.type !== 'ImportDeclaration' || typeof statement.source.value !== 'string')
        continue
      const module: string = statement.source.value
      const owner: Option.Option<string> = Option.fromUndefinedOr(
        TestFileIsolation.projectModules.get(posix.basename(module)),
      )
      if (Option.isSome(owner))
        modules.set(module, Object.fromEntries([[owner.value, { open: { [CALL]: [0] } }]]))
    }
    return modules
  }

  private static nativeCalls(): TraceMap<readonly number[]> {
    const trace: Map<string, TraceMap<readonly number[]>> = new Map()
    const mutations: readonly (readonly [readonly string[], readonly number[]])[] = [
      [TestFileIsolation.firstPath, [0]],
      [TestFileIsolation.destination, [1]],
      [['rename'], [0, 1]],
    ]
    for (const [members, paths] of mutations) {
      for (const member of members) {
        const mutation: TraceMap<readonly number[]> = { [CALL]: paths }
        trace.set(member, mutation)
        trace.set(member + 'Sync', mutation)
      }
    }
    return Object.fromEntries(trace)
  }

  private static checkPaths(
    context: Rule.RuleContext,
    arguments_: readonly Parameters<typeof getStringIfConstant>[0][],
    method: Option.Option<string>,
    indexes: readonly number[],
    concurrentScope: boolean,
    testCase: Option.Option<object>,
  ): void {
    const name: string = Option.getOrThrow(method)
    if (name === 'open' || name === 'openSync') {
      const flags: Option.Option<string> = TestFileIsolation.valuePath(
        context,
        Option.fromUndefinedOr(arguments_.at(1)),
      )
      if (Option.contains(flags, 'r') || Option.contains(flags, 'rs')) return
    }
    for (const index of indexes) {
      const argument: Option.Option<Parameters<typeof getStringIfConstant>[0]> =
        Option.fromUndefinedOr(arguments_.at(index))
      if (Option.isNone(argument) || argument.value.type === 'SpreadElement') continue
      const location: Option.Option<string> = TestFileIsolation.location(context, argument.value)
      if (Option.isSome(location) && !TestFileIsolation.sharedDirectorySetup(name, location.value))
        context.report({ node: argument.value, messageId: 'shared' })
      if (
        Option.isNone(location) &&
        concurrentScope &&
        !Option.exists(testCase, (test: object): boolean =>
          TestFileIsolation.isolatedPath(context, argument.value, test),
        )
      )
        context.report({ node: argument.value, messageId: 'unknown' })
    }
  }

  private static sharedDirectorySetup(name: string, location: string): boolean {
    const normalized: string = posix.normalize(location.replaceAll('\\', '/'))
    return (
      (name === 'mkdir' || name === 'mkdirSync' || name.startsWith('mkdtemp')) &&
      (normalized === '_build' || normalized.startsWith('_build/'))
    )
  }

  // 常量和导入绑定使用 ESLint 原生解析，临时目录路径由实际分配决定。
  private static location(
    context: Rule.RuleContext,
    expression: StaticPath['expression'],
  ): Option.Option<string> {
    const value: Option.Option<string> = TestFileIsolation.valuePath(
      context,
      Option.some(expression),
    )
    if (Option.isSome(value)) return value
    if (expression.type === 'Identifier') return TestFileIsolation.initializer(context, expression)
    if (
      expression.type === 'NewExpression' &&
      expression.callee.type === 'Identifier' &&
      expression.callee.name === 'URL'
    )
      return TestFileIsolation.valuePath(
        context,
        Option.fromUndefinedOr(expression.arguments.at(0)),
      )
    if (expression.type !== 'CallExpression') return Option.none()
    if (
      expression.callee.type === 'MemberExpression' &&
      expression.callee.object.type === 'Identifier' &&
      expression.callee.object.name === 'process' &&
      getPropertyName(expression.callee, context.sourceCode.getScope(expression)) === 'cwd'
    )
      return Option.some('.')
    const method: Option.Option<string> = TestFileIsolation.pathMethod(context, expression.callee)
    return Option.flatMap(method, (name: string): Option.Option<string> =>
      TestFileIsolation.pathArguments(context, expression.arguments, name),
    )
  }

  private static initializer(
    context: Rule.RuleContext,
    expression: StaticPath['expression'],
  ): Option.Option<string> {
    if (expression.type !== 'Identifier') return Option.none()
    return Option.flatMap(
      TestFileIsolation.boundInitializer(context, expression),
      (node: StaticPath['expression']): Option.Option<string> =>
        TestFileIsolation.location(context, node),
    )
  }

  private static boundInitializer(
    context: Rule.RuleContext,
    expression: StaticPath['expression'],
  ): Option.Option<StaticPath['expression']> {
    if (expression.type !== 'Identifier') return Option.none()
    const binding: Option.Option<Scope.Variable> = Option.fromNullishOr(
      findVariable(context.sourceCode.getScope(expression), expression),
    )
    if (
      Option.isNone(binding) ||
      binding.value.defs.length !== 1 ||
      binding.value.references.some(
        (reference: Scope.Reference): boolean => reference.isWrite() && reference.init !== true,
      )
    )
      return Option.none()
    const definition: Scope.Definition = Option.getOrThrow(
      Option.fromUndefinedOr(binding.value.defs.at(0)),
    )
    if (definition.node.type !== 'VariableDeclarator') return Option.none()
    return Option.filter(
      Option.fromNullishOr(definition.node.init),
      (node: StaticPath['expression']): boolean =>
        context.sourceCode.getIndexFromLoc(
          Option.getOrThrow(Option.fromNullishOr(node.loc)).start,
        ) <
        context.sourceCode.getIndexFromLoc(
          Option.getOrThrow(Option.fromNullishOr(expression.loc)).start,
        ),
    )
  }

  private static isolatedPath(
    context: Rule.RuleContext,
    expression: StaticPath['expression'],
    suite: object,
  ): boolean {
    if (expression.type === 'AwaitExpression')
      return TestFileIsolation.isolatedPath(context, expression.argument, suite)
    if (expression.type === 'Identifier')
      return Option.exists(
        TestFileIsolation.boundInitializer(context, expression),
        (initializer: StaticPath['expression']): boolean =>
          TestFileIsolation.isolatedPath(context, initializer, suite),
      )
    if (expression.type !== 'CallExpression') return false
    if (Option.isSome(TestFileIsolation.pathMethod(context, expression.callee))) {
      const root: Option.Option<StaticPath['expression']> = Option.fromUndefinedOr(
        expression.arguments.at(0),
      )
      return Option.exists(
        root,
        (path: StaticPath['expression']): boolean =>
          path.type !== 'SpreadElement' &&
          TestFileIsolation.isolatedPath(context, path, suite) &&
          expression.arguments
            .slice(1)
            .every((part: StaticPath['expression']): boolean =>
              Option.exists(
                TestFileIsolation.valuePath(context, Option.some(part)),
                (value: string): boolean =>
                  !win32.isAbsolute(value) &&
                  !value.replaceAll('\\', '/').split('/').includes('..'),
              ),
            ),
      )
    }
    if (expression.callee.type !== 'Identifier') return false
    if (
      !context.sourceCode
        .getAncestors(expression)
        .some((ancestor: object): boolean => ancestor === suite)
    )
      return false
    const binding: Option.Option<Scope.Variable> = Option.fromNullishOr(
      findVariable(context.sourceCode.getScope(expression), expression.callee),
    )
    return Option.exists(binding, (variable: Scope.Variable): boolean =>
      variable.defs.some(
        (definition: Scope.Definition): boolean =>
          definition.type === 'ImportBinding' &&
          definition.node.type === 'ImportSpecifier' &&
          definition.node.imported.type === 'Identifier' &&
          ['mkdtemp', 'mkdtempSync'].includes(definition.node.imported.name) &&
          TestFileIsolation.fileModules.includes(String(definition.parent.source.value)),
      ),
    )
  }

  private static pathMethod(
    context: Rule.RuleContext,
    expression: StaticPath['expression'],
  ): Option.Option<string> {
    const scope: ReturnType<Rule.RuleContext['sourceCode']['getScope']> =
      context.sourceCode.getScope(expression)
    const target: StaticPath['expression'] =
      expression.type === 'MemberExpression' ? expression.object : expression
    if (target.type !== 'Identifier') return Option.none()
    const binding: Option.Option<Scope.Variable> = Option.fromNullishOr(findVariable(scope, target))
    const declaration: Option.Option<Scope.Definition> = Option.flatMap(
      binding,
      (variable: Scope.Variable): Option.Option<Scope.Definition> =>
        Option.fromUndefinedOr(variable.defs.at(0)),
    )
    if (
      Option.isNone(declaration) ||
      declaration.value.type !== 'ImportBinding' ||
      !['path', 'node:path'].includes(String(declaration.value.parent.source.value))
    )
      return Option.none()
    const specifier: Scope.Definition['node'] = declaration.value.node
    const name: Option.Option<string> =
      expression.type === 'MemberExpression'
        ? Option.fromNullishOr(getPropertyName(expression, scope))
        : specifier.type === 'ImportSpecifier' && specifier.imported.type === 'Identifier'
          ? Option.some(specifier.imported.name)
          : Option.none()
    return Option.filter(name, (value: string): boolean => value === 'join' || value === 'resolve')
  }

  private static pathArguments(
    context: Rule.RuleContext,
    arguments_: readonly StaticPath['expression'][],
    method: string,
  ): Option.Option<string> {
    let root: Option.Option<string> = Option.none()
    for (const argument of arguments_) {
      if (argument.type === 'SpreadElement') return Option.none()
      const part: Option.Option<string> = TestFileIsolation.location(context, argument)
      if (Option.isNone(part)) return root
      root = Option.some(
        Option.match(root, {
          onNone: (): string => part.value,
          onSome: (base: string): string =>
            method === 'resolve' && win32.isAbsolute(part.value)
              ? part.value
              : posix.join(base, part.value),
        }),
      )
    }
    return root
  }

  private static valuePath(
    context: Rule.RuleContext,
    expression: Option.Option<StaticPath['expression']>,
  ): Option.Option<string> {
    return Option.flatMap(expression, (value: StaticPath['expression']): Option.Option<string> =>
      Option.fromNullishOr(getStringIfConstant(value, context.sourceCode.getScope(value))),
    )
  }

  private static checkMockConcurrency(context: Rule.RuleContext, tracker: ReferenceTracker): void {
    const mocks: TraceMap<string> = {
      vitest: {
        vi: { spyOn: { [CALL]: 'spy' }, mock: { [CALL]: 'module' }, doMock: { [CALL]: 'module' } },
      },
      'node:test': { mock: { method: { [CALL]: 'spy' }, module: { [CALL]: 'module' } } },
    }
    for (const { node, info } of tracker.iterateEsmReferences(mocks)) {
      if (node.type !== 'CallExpression') continue
      if (info === 'module') {
        const module: Option.Option<string> = TestFileIsolation.valuePath(
          context,
          Option.fromUndefinedOr(node.arguments.at(0)),
        )
        if (
          Option.exists(module, (name: string): boolean =>
            TestFileIsolation.fileModules.includes(name),
          )
        )
          context.report({ node, messageId: 'concurrent' })
        continue
      }
      if (
        Option.exists(
          Option.fromUndefinedOr(node.arguments.at(0)),
          (target: StaticPath['expression']): boolean =>
            TestFileIsolation.sharedSpy(context, target),
        )
      )
        context.report({ node, messageId: 'concurrent' })
    }
  }

  private static sharedSpy(context: Rule.RuleContext, target: StaticPath['expression']): boolean {
    const receiver: StaticPath['expression'] =
      target.type === 'MemberExpression' ? target.object : target
    if (receiver.type !== 'Identifier') return false
    const scope: Scope.Scope = context.sourceCode.getScope(receiver)
    const prototype: boolean =
      target.type === 'MemberExpression' && getPropertyName(target, scope) === 'prototype'
    const binding: Option.Option<Scope.Variable> = Option.fromNullishOr(
      findVariable(scope, receiver),
    )
    return Option.exists(binding, (variable: Scope.Variable): boolean =>
      variable.defs.some((definition: Scope.Definition): boolean => {
        if (definition.type !== 'ImportBinding') return false
        const module: string = String(definition.parent.source.value)
        return (
          TestFileIsolation.fileModules.includes(module) ||
          (prototype && TestFileIsolation.sharedPrototypes.has(posix.basename(module)))
        )
      }),
    )
  }
}
