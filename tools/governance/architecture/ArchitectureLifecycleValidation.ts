import { z } from 'zod'
import { ArchitectureFiles } from '@lilysandros/requirements-trace/ArchitectureFiles'
import { Option } from 'effect'
import ts from 'typescript'
import type { ReadonlyDeep } from 'type-fest'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'
import {
  ArchitectureLifecycle,
  DomainLayer,
  StateKind,
  type ArchitectureContainer,
  type ArchitectureDeclarations,
  type ArchitectureElement,
  type StateDeclaration,
} from '@lilysandros/requirements-trace/ArchitectureRules'

/** @anchor architecture-lifecycle-contract */
export class ArchitectureLifecycleValidation {
  private constructor() {}

  /** @anchor architecture-lifecycle-contract */
  public static domainViolations(model: ReadonlyDeep<ArchitectureDeclarations>): readonly string[] {
    const violations: string[] = []
    const products: Map<string, ReadonlyDeep<ArchitectureContainer>> = new Map()
    const treeContexts: Set<string> = new Set()
    const registerTree: (context: string) => boolean = (context: string): boolean => {
      if (treeContexts.has(context)) return false
      treeContexts.add(context)
      return true
    }
    for (const component of model.containers) {
      if (!component.sourceRelativePath.startsWith('src/')) continue
      products.set(component.id, component)
      violations.push(...ArchitectureLifecycleValidation.stateViolations(component, registerTree))
    }
    for (const edge of model.edges) {
      const from: Option.Option<ReadonlyDeep<ArchitectureContainer>> = Option.fromUndefinedOr(
        products.get(edge.source),
      )
      const to: Option.Option<ReadonlyDeep<ArchitectureContainer>> = Option.fromUndefinedOr(
        products.get(edge.target),
      )
      if (Option.isNone(from) || Option.isNone(to)) continue
      violations.push(...ArchitectureLifecycleValidation.edgeViolations(from.value, to.value))
    }
    return violations.toSorted()
  }

  private static stateViolations(
    component: ReadonlyDeep<ArchitectureContainer>,
    registerTree: (context: string) => boolean,
  ): readonly string[] {
    const violations: string[] = []
    if (Option.isNone(component.domainLayer) || Option.isNone(component.boundedContext))
      violations.push(component.id + ': 产品源码必须声明限界上下文和领域层')
    for (const scope of component.directLifecycle)
      if (
        scope !== ArchitectureLifecycle.Pure &&
        !component.states.some((state: StateDeclaration): boolean => state.lifecycle === scope)
      )
        violations.push(component.id + ': 缺少状态内容、职责及淘汰机制 ' + scope)
    for (const state of component.states)
      violations.push(
        ...ArchitectureLifecycleValidation.stateDeclarationViolations(
          component,
          state,
          registerTree,
        ),
      )
    if (Option.contains(component.domainLayer, DomainLayer.Domain) && component.states.length !== 0)
      violations.push(component.id + ': 领域计算不得持有跨调用状态')
    return violations
  }

  private static stateDeclarationViolations(
    component: ReadonlyDeep<ArchitectureContainer>,
    state: StateDeclaration,
    registerTree: (context: string) => boolean,
  ): readonly string[] {
    const violations: string[] = []
    if (
      state.lifecycle === ArchitectureLifecycle.Pure ||
      !component.directLifecycle.includes(state.lifecycle)
    )
      violations.push(component.id + ': 状态与直接生命周期不符 ' + state.kind)
    if (state.kind !== StateKind.SourceTree) return violations
    if (
      state.lifecycle !== ArchitectureLifecycle.WorkspaceFileGeneration ||
      !Option.contains(component.domainLayer, DomainLayer.Infrastructure)
    )
      violations.push(component.id + ': 唯一文件树必须属于文件代基础设施')
    if (Option.isNone(component.boundedContext)) return violations
    const context: string = component.boundedContext.value
    if (!registerTree(context))
      violations.push(component.id + ': 同一限界上下文不得有第二棵文件正文树')
    return violations
  }

  private static edgeViolations(
    source: ReadonlyDeep<ArchitectureContainer>,
    target: ReadonlyDeep<ArchitectureContainer>,
  ): readonly string[] {
    const violations: string[] = []
    const pair: string = source.id + '->' + target.id
    if (
      Option.contains(source.domainLayer, DomainLayer.Domain) &&
      !Option.contains(target.domainLayer, DomainLayer.Domain) &&
      !Option.contains(target.domainLayer, DomainLayer.Shared)
    )
      violations.push(pair + ': 领域层只能依赖领域模型与共享内核')
    if (
      Option.contains(source.domainLayer, DomainLayer.Shared) &&
      !Option.contains(target.domainLayer, DomainLayer.Shared)
    )
      violations.push(pair + ': 共享内核不得反向依赖业务模块')
    if (
      Option.contains(target.domainLayer, DomainLayer.Composition) &&
      !Option.contains(source.domainLayer, DomainLayer.Presentation) &&
      !Option.contains(source.domainLayer, DomainLayer.Composition)
    )
      violations.push(pair + ': 业务层不得取得组合根')
    if (
      Option.contains(source.boundedContext, 'views') &&
      Option.contains(target.boundedContext, 'workspace') &&
      (target.states.some(
        (state: StateDeclaration): boolean => state.kind === StateKind.SourceTree,
      ) ||
        target.id === 'toolkit.workspace.state.entities.transactions')
    )
      violations.push(pair + ': 视图必须经实体聚合入口访问工程和提交变更')
    return violations
  }

  private static readonly LIFECYCLE_ORDER: readonly ArchitectureLifecycle[] = [
    ArchitectureLifecycle.Process,
    ArchitectureLifecycle.Component,
    ArchitectureLifecycle.Workspace,
    ArchitectureLifecycle.WorkspaceFileGeneration,
    ArchitectureLifecycle.Request,
  ]

  private static hasTypeScriptFiles(element: ReadonlyDeep<ArchitectureElement>): boolean {
    return element.files.some(
      (declaration: string): boolean =>
        (declaration.startsWith('src/') ||
          declaration.startsWith('tools/') ||
          declaration.startsWith('test/')) &&
        (declaration.includes('.ts') || declaration.includes('.tsx')),
    )
  }

  /** @anchor architecture-lifecycle-contract */
  public static lifecycleViolations(
    model: ReadonlyDeep<ArchitectureDeclarations>,
  ): readonly string[] {
    const violations: string[] = []

    for (const element of model.elements) {
      if (!ArchitectureLifecycleValidation.hasTypeScriptFiles(element)) continue
      if (!element.lifecycleDeclared) {
        violations.push(`${element.id}: 必须声明 directLifecycle 和 aggregateLifecycle`)
        continue
      }
      ArchitectureLifecycleValidation.validateLifecycleValues(
        element,
        violations.push.bind(violations),
      )
    }
    for (const element of model.elements) {
      if (
        element.files.length === 0 ||
        !element.lifecycleDeclared ||
        !ArchitectureLifecycleValidation.hasTypeScriptFiles(element)
      )
        continue
      ArchitectureLifecycleValidation.validateAggregateScopes(
        model,
        element,
        violations.push.bind(violations),
      )
    }
    return violations.toSorted()
  }

  /** @anchor architecture-lifecycle-facts */
  private static validateAggregateScopes(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    element: ReadonlyDeep<ArchitectureElement>,
    appendViolations: (value: string) => void,
  ): void {
    const children: ReadonlyDeep<ArchitectureElement>[] = model.elements.filter(
      (candidate: ReadonlyDeep<ArchitectureElement>): boolean =>
        Option.contains(candidate.parentId, element.id),
    )
    const childScopes: Set<ArchitectureLifecycle> = new Set(
      children.flatMap(
        (child: ReadonlyDeep<ArchitectureElement>): readonly ArchitectureLifecycle[] =>
          child.aggregateLifecycle.filter(
            (scope: ArchitectureLifecycle): boolean => scope !== ArchitectureLifecycle.Pure,
          ),
      ),
    )
    const directScopes: readonly ArchitectureLifecycle[] = element.directLifecycle.filter(
      (scope: ArchitectureLifecycle): boolean => scope !== ArchitectureLifecycle.Pure,
    )
    for (const scope of directScopes) childScopes.add(scope)
    if (childScopes.size > 0 && element.aggregateLifecycle.includes(ArchitectureLifecycle.Pure))
      appendViolations(`${element.id}: 含有状态子级时 aggregateLifecycle 不能声明 pure`)
    for (const scope of childScopes)
      if (!element.aggregateLifecycle.includes(scope))
        appendViolations(`${element.id}: aggregateLifecycle 必须包含子级生命周期 ${scope}`)
  }

  private static validateLifecycleValues(
    element: ReadonlyDeep<ArchitectureElement>,
    appendViolations: (value: string) => void,
  ): void {
    const normalize: (
      values: readonly ArchitectureLifecycle[],
    ) => readonly ArchitectureLifecycle[] = (
      values: readonly ArchitectureLifecycle[],
    ): readonly ArchitectureLifecycle[] =>
      [...values].toSorted(
        (left: ArchitectureLifecycle, right: ArchitectureLifecycle): number =>
          ArchitectureLifecycleValidation.LIFECYCLE_ORDER.indexOf(left) -
          ArchitectureLifecycleValidation.LIFECYCLE_ORDER.indexOf(right),
      )
    const direct: readonly ArchitectureLifecycle[] = normalize(element.directLifecycle)
    const aggregate: readonly ArchitectureLifecycle[] = normalize(element.aggregateLifecycle)
    if (JSON.stringify(element.directLifecycle) !== JSON.stringify(direct))
      appendViolations(`${element.id}: directLifecycle 必须按正式 Scope 顺序声明`)
    if (JSON.stringify(element.aggregateLifecycle) !== JSON.stringify(aggregate))
      appendViolations(`${element.id}: aggregateLifecycle 必须按正式 Scope 顺序声明`)
    if (new Set(element.directLifecycle).size !== element.directLifecycle.length)
      appendViolations(`${element.id}: directLifecycle 不得重复声明 Scope`)
    if (new Set(element.aggregateLifecycle).size !== element.aggregateLifecycle.length)
      appendViolations(`${element.id}: aggregateLifecycle 不得重复声明 Scope`)
    if (direct.includes(ArchitectureLifecycle.Pure) && direct.length > 1) {
      appendViolations(`${element.id}: pure 不能与 Scope 混合声明`)
    }
    if (aggregate.includes(ArchitectureLifecycle.Pure) && aggregate.length > 1) {
      appendViolations(`${element.id}: aggregateLifecycle 的 pure 不能与 Scope 混合声明`)
    }
    if (
      direct.some(
        (scope: ArchitectureLifecycle): boolean =>
          scope !== ArchitectureLifecycle.Pure && !aggregate.includes(scope),
      )
    ) {
      appendViolations(`${element.id}: aggregateLifecycle 必须包含 directLifecycle`)
    }
  }
  private static cacheScopes(content: string): readonly ArchitectureLifecycle[] {
    const scopes: Set<ArchitectureLifecycle> = new Set()
    const scanner: ts.Scanner = ts.createScanner(
      ts.ScriptTarget.Latest,
      false,
      ts.LanguageVariant.Standard,
      content,
    )
    for (
      let token: ts.SyntaxKind = scanner.scan();
      token !== ts.SyntaxKind.EndOfFileToken;
      token = scanner.scan()
    ) {
      if (
        token !== ts.SyntaxKind.SingleLineCommentTrivia &&
        token !== ts.SyntaxKind.MultiLineCommentTrivia
      )
        continue
      const words: readonly string[] = scanner
        .getTokenText()
        .replaceAll('\r', ' ')
        .replaceAll('\n', ' ')
        .replaceAll('\t', ' ')
        .replaceAll('*', ' ')
        .replaceAll('/', ' ')
        .split(' ')
        .filter((word: string): boolean => word.length > 0)
      const marker: number = words.indexOf('@cache-lifecycle')
      if (marker < 0) continue
      scopes.add(
        z
          .enum(ArchitectureLifecycle)
          .parse(
            Option.getOrThrowWith(
              Option.fromUndefinedOr(words[marker + 1]),
              (): Error => new Failure('derive-rules', '@cache-lifecycle 缺少生命周期', {}),
            ),
          ),
      )
    }
    return [...scopes]
  }

  public static lifecycleFactViolations(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    sources: ReadonlyMap<string, string>,
  ): readonly string[] {
    const violations: string[] = []
    const scopesFor: (
      element: ReadonlyDeep<ArchitectureElement>,
    ) => ReadonlySet<ArchitectureLifecycle> = (
      element: ReadonlyDeep<ArchitectureElement>,
    ): ReadonlySet<ArchitectureLifecycle> => {
      const contents: readonly string[] = element.files.flatMap((declaration: string): string[] =>
        [...sources]
          .filter(([path]: [string, string]): boolean =>
            ArchitectureFiles.matches(path, declaration),
          )
          .map(([, content]: [string, string]): string => content),
      )
      const scopes: Set<ArchitectureLifecycle> = new Set()
      for (const content of contents) {
        for (const scope of ArchitectureLifecycleValidation.cacheScopes(content)) scopes.add(scope)
        const source: ts.SourceFile = ts.createSourceFile(
          'architecture-lifecycle.ts',
          content,
          ts.ScriptTarget.Latest,
          true,
        )
        const taskFactories: Set<string> = new Set()
        const resultCaches: ReadonlySet<string> = TypeScriptSource.localImportNames(
          source,
          'lru-cache',
          ['LRUCache'],
        )
        for (const declaration of source.statements) {
          if (
            !ts.isImportDeclaration(declaration) ||
            !ts.isStringLiteral(declaration.moduleSpecifier)
          )
            continue
          if (declaration.moduleSpecifier.text !== 'p-limit') continue
          const factory: Option.Option<ts.Identifier> = Option.fromUndefinedOr(
            declaration.importClause?.name,
          )
          if (Option.isSome(factory)) taskFactories.add(factory.value.text)
        }
        const visit: (node: ts.Node) => void = (node: ts.Node): void => {
          if (
            ts.isPropertyDeclaration(node) &&
            Option.exists(
              Option.fromUndefinedOr(node.initializer),
              (initializer: ts.Expression): boolean =>
                ts.isNewExpression(initializer) &&
                ts.isIdentifier(initializer.expression) &&
                initializer.expression.text === 'AbortController',
            )
          )
            scopes.add(
              element.id.startsWith('frontend.') || element.id.includes('plugin')
                ? ArchitectureLifecycle.Component
                : ArchitectureLifecycle.Workspace,
            )
          if (
            ts.isCallExpression(node) &&
            ts.isIdentifier(node.expression) &&
            taskFactories.has(node.expression.text)
          )
            scopes.add(ArchitectureLifecycle.Workspace)
          if (
            ts.isNewExpression(node) &&
            ts.isIdentifier(node.expression) &&
            resultCaches.has(node.expression.text)
          )
            scopes.add(ArchitectureLifecycle.Workspace)
          if (TypeScriptSource.ownsDisposal(node)) scopes.add(ArchitectureLifecycle.Workspace)
          if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression))
            ArchitectureLifecycleValidation.inspectLifecycleCall(
              node.expression,
              element.id,
              scopes.add.bind(scopes),
              scopes.delete.bind(scopes),
            )
          if (
            ts.isNewExpression(node) &&
            ts.isIdentifier(node.expression) &&
            ['Piscina', 'Worker'].includes(node.expression.text)
          )
            scopes.add(ArchitectureLifecycle.Workspace)
          ts.forEachChild(node, visit)
        }
        visit(source)
      }
      if (scopes.size === 0) scopes.add(ArchitectureLifecycle.Pure)
      return scopes
    }
    for (const element of model.elements) {
      if (
        element.files.length === 0 ||
        !element.lifecycleDeclared ||
        !ArchitectureLifecycleValidation.hasTypeScriptFiles(element)
      )
        continue
      const actual: readonly ArchitectureLifecycle[] = [...scopesFor(element)].toSorted(
        (left: ArchitectureLifecycle, right: ArchitectureLifecycle): number =>
          ArchitectureLifecycleValidation.LIFECYCLE_ORDER.indexOf(left) -
          ArchitectureLifecycleValidation.LIFECYCLE_ORDER.indexOf(right),
      )
      const declared: readonly ArchitectureLifecycle[] = [...element.directLifecycle].toSorted(
        (left: ArchitectureLifecycle, right: ArchitectureLifecycle): number =>
          ArchitectureLifecycleValidation.LIFECYCLE_ORDER.indexOf(left) -
          ArchitectureLifecycleValidation.LIFECYCLE_ORDER.indexOf(right),
      )
      if (JSON.stringify(actual) !== JSON.stringify(declared))
        violations.push(
          `${element.id}: directLifecycle 与源码事实不一致；源码=${actual.join(',')} 架构=${declared.join(',')}`,
        )
    }
    return violations.toSorted()
  }

  private static createsWorkspaceState(receiver: string, member: string): boolean {
    switch (receiver) {
      case 'Cache':
        return ['make', 'makeWith'].includes(member)
      case 'Ref':
      case 'Semaphore':
        return ['make', 'makeUnsafe'].includes(member)
      case 'Queue':
      case 'PubSub':
        return ['make', 'sliding'].includes(member)
      case 'NestFactory':
        return member === 'createApplicationContext'
      default:
        return false
    }
  }

  private static inspectLifecycleCall(
    expression: ts.PropertyAccessExpression,
    id: string,
    addScope: (scope: ArchitectureLifecycle) => void,
    removeScope: (scope: ArchitectureLifecycle) => void,
  ): void {
    const component: boolean = id.startsWith('frontend.') || id.includes('plugin')
    const receiver: ts.Expression = expression.expression
    const receiverName: string = ts.isIdentifier(receiver) ? receiver.text : ''
    const member: string = expression.name.text
    if (receiverName === 'Effect' && ['cached', 'cachedFunction'].includes(member))
      addScope(ArchitectureLifecycle.Request)
    if (receiverName === 'Effect' && ['acquireRelease', 'addFinalizer'].includes(member))
      addScope(component ? ArchitectureLifecycle.Component : ArchitectureLifecycle.Workspace)
    if (ArchitectureLifecycleValidation.createsWorkspaceState(receiverName, member))
      addScope(ArchitectureLifecycle.Workspace)
    if (receiverName === 'Scope' && ['make', 'makeUnsafe', 'fork'].includes(member)) {
      removeScope(ArchitectureLifecycle.Workspace)
      addScope(component ? ArchitectureLifecycle.Component : ArchitectureLifecycle.Workspace)
    }
  }
}
