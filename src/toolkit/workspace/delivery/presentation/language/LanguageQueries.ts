import { Failure } from '../../../../foundation/failures/Failure.ts'
import { BodyFieldKey } from '../../../../script/language/format/local_ast/SourceLayout.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import { Array as EffectArray, Option } from 'effect'
import type {
  TsCallRange,
  TsNameRange,
} from '../../../../script/language/format/ts_text/TsViewText.ts'
import { isDeepStrictEqual } from 'node:util'
import {
  CallSourceFields,
  LocalAstNodes,
  type CallSignature,
} from '../../../../script/language/format/local_ast/LocalAst.ts'
import type {
  NodeSource,
  SourceField,
} from '../../../../script/language/format/local_ast/SourceLayout.ts'
import {
  type CallEdge,
  type CallGraph,
  CallEdgeKind,
} from '../../../../script/analysis/CallGraph.ts'
import type { SymbolMethod, MethodAnalysis } from '../../../../script/analysis/SymbolTable.ts'
import { LogicalEntity } from '../../../../project/LogicalEntities.ts'
import type { EntitySemanticSnapshot } from '../../../state/entities/sources/EntityReadBaseline.ts'
import { type DiagnosticsPort } from '../../inspection/diagnostics/Diagnostics.ts'
import { type ProjectViewsPort, type ViewGeneration } from '../views/ProjectViews.ts'
import { TsViewEntity } from '../../../state/entities/formats/ToolkitEntity.ts'

import type { LintDiagnostic } from '../../../../script/lint/LintContracts.ts'
import { LanguageCallGraph } from './LanguageCallGraph.ts'
import { LanguageSourceLines, LanguageSourceLocations } from './LanguageSourceLocations.ts'
import type {
  LanguageLocation,
  LanguagePosition,
  ScriptLayout,
  SourceLine,
} from './LanguageSourceLocations.ts'

import type { TsLineMapping } from '../../../../script/language/format/ts_text/TsLineMap.ts'
import type { GraphResult } from './LanguageCallGraph.ts'
import { LogicalEntityKind } from '../../../../project/LogicalEntities.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'

/** @anchor language-query-input */
export enum LanguageNavigationKind {
  Definition = 'definition',
  References = 'references',
  Hover = 'hover',
}

/** @anchor language-query-input */
export interface LanguageDocument {
  readonly entityId: string
  readonly documentRelativePath: string
  readonly text: string
  readonly textVersion: number
  readonly baseline: EntityReadBaseline
}

/** @anchor language-query-input */
abstract class DocumentQuery {
  declare private readonly nominal: never

  /** @anchor language-query-input */
  protected constructor(
    public readonly document: LanguageDocument,
    public readonly signal: AbortSignal,
  ) {}
}

/** @anchor language-query-input */
export class NavigationQueryRequest extends DocumentQuery {
  declare private readonly navigationNominal: never

  /** @anchor language-query-input */
  public constructor(
    public readonly kind: LanguageNavigationKind,
    public readonly position: LanguagePosition,
    document: LanguageDocument,
    signal: AbortSignal,
  ) {
    super(document, signal)
  }
}

/** @anchor language-query-input */
export class DocumentDiagnosticsRequest extends DocumentQuery {
  declare private readonly diagnosticsNominal: never

  /** @anchor language-query-input */
  public constructor(document: LanguageDocument, signal: AbortSignal) {
    super(document, signal)
  }
}

export class DocumentStructureRequest extends DocumentQuery {
  declare private readonly structureNominal: never

  public constructor(document: LanguageDocument, signal: AbortSignal) {
    super(document, signal)
  }
}

/** @anchor language-query-input */
export class SignatureQueryRequest extends DocumentQuery {
  declare private readonly signatureNominal: never

  public constructor(
    public readonly position: LanguagePosition,
    document: LanguageDocument,
    signal: AbortSignal,
  ) {
    super(document, signal)
  }
}

/** @anchor language-query-input */
export interface LanguageQueryRequest {
  readonly navigation: NavigationQueryRequest
  readonly diagnostics: DocumentDiagnosticsRequest
  readonly structure: DocumentStructureRequest
  readonly signature: SignatureQueryRequest
}

export enum LanguageQueryStatus {
  Current = 'current',
  Stale = 'stale',
}

interface DocumentStructure {
  readonly links: readonly DocumentLink[]
  readonly symbols: readonly DocumentSymbol[]
  readonly tokens: readonly DocumentToken[]
}

export interface LanguageQueryResult extends DocumentStructure {
  readonly status: LanguageQueryStatus
  readonly documentRelativePath: string
  readonly textVersion: number
  readonly baseline: EntityReadBaseline
  readonly locations: readonly LanguageLocation[]
  readonly hover: readonly string[]
  readonly diagnostics: readonly LocatedDiagnostic[]
  readonly signatures: readonly string[]
  readonly activeParameter: number
}
interface DocumentLink {
  readonly range: LanguageLocation
  readonly targetRelativePath: string
}
interface DocumentSymbol {
  readonly name: string
  readonly range: LanguageLocation
}
/** @anchor language-query-contract */
export enum DocumentTokenKind {
  Keyword = 'keyword',
  Function = 'function',
  Type = 'type',
  Variable = 'variable',
  GlobalVariable = 'property',
}

interface DocumentToken {
  readonly range: LanguageLocation
  readonly kind: DocumentTokenKind
}
interface LocatedDiagnostic {
  readonly line: LanguagePosition
  readonly item: LintDiagnostic
}
interface TsCallPosition {
  readonly name: string
  readonly parameter: number
}

interface LanguageViews {
  readonly generation: ViewGeneration
  readonly findTs: ProjectViewsPort['findTs']
}

interface LanguageGeneration {
  readonly views: ViewGeneration
  readonly snapshot: EntitySemanticSnapshot
  readonly layouts: LanguageSourceLocations
  readonly structures: ReadonlyMap<string, DocumentStructure>
  readonly bySource: ReadonlyMap<string, readonly SymbolMethod[]>
  readonly byDevice: ReadonlyMap<string, readonly SymbolMethod[]>
}

/** @anchor language-query-contract */
export interface LanguageQueriesPort {
  publish(): void
  graph(request: Parameters<typeof LanguageCallGraph.query>[1]): GraphResult
  document(
    documentRelativePath: string,
    text: string,
    textVersion: number,
  ): Option.Option<LanguageDocument>
  /**
   * @anchor language-query-contract
   * @throws {Failure<"language-query", {}>} 未知语言查询请求。
   */
  query(request: DocumentQuery): LanguageQueryResult
}

/** @anchor language-query-contract */
/** @ioc-factory DeliveryProviders.register */
export class LanguageQueriesService implements LanguageQueriesPort {
  declare private readonly nominal: never

  /** @anchor language-query-contract */
  public constructor(
    private readonly diagnostics: Pick<DiagnosticsPort, 'evaluateSnapshot'>,
    private readonly views: LanguageViews,
  ) {}

  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner LanguageQueriesService.publish
   * @cache-eviction 每次发布整体替换位置表和着色结果，关闭时随工作区释放。
   */
  private current: Option.Option<LanguageGeneration> = Option.none()

  public publish(): void {
    const views: ViewGeneration = this.views.generation
    this.current = Option.map(
      views.semantics,
      (snapshot: EntitySemanticSnapshot): LanguageGeneration => {
        const graph: CallGraph = snapshot.analysis
        const methods: readonly SymbolMethod[] = graph.table.methods.filter(
          (method: SymbolMethod): boolean => Option.isSome(method.analysis),
        )
        const layouts: LanguageSourceLocations = new LanguageSourceLocations(methods)
        const bySource: ReadonlyMap<string, readonly SymbolMethod[]> = Map.groupBy(
          methods,
          (method: SymbolMethod): string => Option.getOrThrow(method.analysis).sourceKey,
        )
        const byDevice: ReadonlyMap<string, readonly SymbolMethod[]> = Map.groupBy(
          methods,
          (method: SymbolMethod): string => method.deviceKey,
        )
        const edges: ReadonlyMap<string, readonly CallEdge[]> = Map.groupBy(
          graph.edges.filter((edge: CallEdge): boolean => edge.kind === CallEdgeKind.Static),
          (edge: CallEdge): string => edge.location.relativePath,
        )
        const structures: Map<string, DocumentStructure> = new Map()
        for (const [sourceKey, bindings] of bySource) {
          const analysis: MethodAnalysis = Option.getOrThrow(
            Option.getOrThrow(Option.fromUndefinedOr(bindings[0])).analysis,
          )
          const relativePath: string = analysis.sourceRelativePath
          const layout: Option.Option<ScriptLayout> = layouts.findLayout(relativePath)
          if (Option.isNone(layout)) continue
          const globals: Set<string> = new Set()
          for (const binding of bindings) {
            for (const variable of Option.getOrThrow(
              Option.fromUndefinedOr(graph.table.globalVariables.get(binding.deviceKey)),
            ))
              globals.add(variable.name)
          }
          structures.set(
            sourceKey,
            LanguageQueriesService.structure(
              analysis,
              layout.value,
              globals,
              LanguageQueriesService.documentLinks(
                graph,
                Option.getOrElse(
                  Option.fromUndefinedOr(edges.get(relativePath)),
                  (): readonly CallEdge[] => [],
                ),
                layouts,
              ),
            ),
          )
        }
        for (const product of views.products.values()) {
          if (product instanceof TsViewEntity)
            structures.set(product.sourceEntityId, LanguageQueriesService.viewStructure(product))
        }
        return { views, snapshot, layouts, structures, bySource, byDevice }
      },
    )
  }

  private generation(): LanguageGeneration {
    return Option.getOrThrowWith(
      this.current,
      (): Error => new Failure('workspace-sdk-missing', '工作区缺少 SDK 平台输入', {}),
    )
  }

  public graph(request: Parameters<typeof LanguageCallGraph.query>[1]): GraphResult {
    return LanguageCallGraph.query(this.generation().snapshot.analysis, request)
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public document(
    documentRelativePath: string,
    text: string,
    textVersion: number,
  ): Option.Option<LanguageDocument> {
    const generation: LanguageGeneration = this.generation()
    if (!LogicalEntityPaths.isCode(documentRelativePath))
      return Option.map(
        this.views.findTs(documentRelativePath),
        (view: TsViewEntity): LanguageDocument => ({
          entityId: view.sourceEntityId,
          documentRelativePath,
          text,
          textVersion,
          baseline: view.baseline,
        }),
      )
    const { snapshot }: LanguageGeneration = generation
    const entity: Option.Option<LogicalEntity> = Option.fromUndefinedOr(
      snapshot.entities.entities.find(
        (item: LogicalEntity): boolean =>
          item.primaryRelativePath === documentRelativePath &&
          (item.kind === LogicalEntityKind.InlineScript ||
            item.kind === LogicalEntityKind.CodeRepositoryScript),
      ),
    )
    return Option.map(entity, (item: LogicalEntity): LanguageDocument => ({
      entityId: item.id,
      documentRelativePath,
      text,
      textVersion,
      baseline: snapshot.baseline,
    }))
  }

  /**
   * @anchor language-query-contract
   * @throws {Failure<"language-query", {}>} 未知语言查询请求。
   */
  public query(
    request: Parameters<LanguageQueriesPort['query']>[0],
  ): ReturnType<LanguageQueriesPort['query']> {
    const generation: LanguageGeneration = this.generation()
    const view: Option.Option<TsViewEntity> = this.views.findTs(
      request.document.documentRelativePath,
    )
    return this.answer(request, generation, view)
  }

  /**
   * @throws {Failure<"language-query", {}>} 未知语言查询请求。
   */
  private answer(
    request: Parameters<LanguageQueriesPort['query']>[0],
    generation: LanguageGeneration,
    view: Option.Option<TsViewEntity>,
  ): LanguageQueryResult {
    const document: LanguageDocument = request.document
    const { snapshot, layouts: sourceLayouts }: LanguageGeneration = generation
    const methods: readonly SymbolMethod[] = Option.getOrElse(
      Option.fromUndefinedOr(
        (Option.isSome(view) ? generation.byDevice : generation.bySource).get(document.entityId),
      ),
      (): readonly SymbolMethod[] => [],
    )
    const result: LanguageQueryResult = {
      ...document,
      status: LanguageQueryStatus.Current,
      locations: [],
      hover: [],
      diagnostics: [],
      links: [],
      symbols: [],
      tokens: [],
      signatures: [],
      activeParameter: 0,
    }
    if (
      Option.isSome(view)
        ? view.value.text !== document.text
        : methods.some((method: SymbolMethod): boolean =>
            Option.exists(
              Option.getOrThrow(method.analysis).ast.source,
              (source: Option.Option.Value<MethodAnalysis['ast']['source']>): boolean =>
                source.file.text !== document.text,
            ),
          )
    )
      return { ...result, status: LanguageQueryStatus.Stale }
    if (request instanceof DocumentStructureRequest) {
      return Option.match(Option.fromUndefinedOr(generation.structures.get(document.entityId)), {
        onNone: (): LanguageQueryResult => result,
        onSome: (structure: DocumentStructure): LanguageQueryResult => ({
          ...result,
          ...structure,
        }),
      })
    }
    if (request instanceof SignatureQueryRequest)
      return LanguageQueriesService.signatures(
        request,
        snapshot.platform,
        methods,
        sourceLayouts,
        view,
        result,
      )
    if (request instanceof DocumentDiagnosticsRequest)
      return this.documentDiagnostics(snapshot, methods, sourceLayouts, view, result)
    if (!(request instanceof NavigationQueryRequest))
      throw new Failure('language-query', '未知语言查询请求', {})
    return LanguageQueriesService.navigation(
      request,
      snapshot.analysis,
      methods,
      sourceLayouts,
      view,
      result,
    )
  }

  private static signatures(
    request: SignatureQueryRequest,
    platform: EntitySemanticSnapshot['platform'],
    methods: readonly SymbolMethod[],
    sourceLayouts: LanguageSourceLocations,
    view: Option.Option<TsViewEntity>,
    result: LanguageQueryResult,
  ): LanguageQueryResult {
    const document: LanguageDocument = request.document
    const sites: readonly SourceLine[] = LanguageSourceLines.resolve(
      document.documentRelativePath,
      request.position.line + 1,
      view,
    )
    const calls: Set<string> = new Set()
    let activeParameter: number = 0
    const tsCall: Option.Option<TsCallPosition> = Option.flatMap(
      view,
      (entity: TsViewEntity): Option.Option<TsCallPosition> => {
        const offset: number =
          EffectArray.getUnsafe(entity.language.lines, request.position.line) +
          request.position.character
        const match: Option.Option<TsCallRange> = Option.fromUndefinedOr(
          entity.language.calls.find(
            (call: TsCallRange): boolean => call.start <= offset && offset <= call.end,
          ),
        )
        return Option.map(match, (call: TsCallRange): TsCallPosition => ({
          name: call.name,
          parameter: Math.max(
            0,
            call.arguments.findLastIndex((start: number): boolean => start <= offset),
          ),
        }))
      },
    )
    if (Option.isSome(view) && Option.isNone(tsCall)) return result
    for (const method of methods) {
      const source: MethodAnalysis = Option.getOrThrow(method.analysis)
      const layout: ScriptLayout = sourceLayouts.requireLayout(source.sourceRelativePath)
      activeParameter = LanguageQueriesService.collectSourceSignatures(
        source,
        layout,
        sites,
        request,
        view,
        tsCall,
        platform.methods,
        calls.add.bind(calls),
        activeParameter,
      )
    }
    return { ...result, signatures: [...calls], activeParameter }
  }

  private static collectSourceSignatures(
    source: MethodAnalysis,
    layout: ScriptLayout,
    sites: readonly SourceLine[],
    request: SignatureQueryRequest,
    view: Option.Option<TsViewEntity>,
    tsCall: Option.Option<TsCallPosition>,
    methods: EntitySemanticSnapshot['platform']['methods'],
    addCalls: (value: string) => void,
    initialParameter: number,
  ): number {
    let activeParameter: number = initialParameter
    for (const { node, call } of LocalAstNodes.callsByLevel(source.ast.nodes)) {
      if (
        !sites.some(
          (site: SourceLine): boolean =>
            site.relativePath === source.sourceRelativePath &&
            site.line === layout.bodyLine + node.line,
        )
      )
        continue
      if (Option.isNone(view)) {
        const sourceNode: NodeSource = Option.getOrThrow(
          Option.fromUndefinedOr(
            layout.source.nodes.find((item: NodeSource): boolean =>
              Option.contains(node.sourceRef, item.id),
            ),
          ),
        )
        const parameter: Option.Option<number> = new CallSourceFields(sourceNode).argumentAt(
          request.position.character,
        )
        if (Option.isNone(parameter)) continue
        activeParameter = parameter.value
      }
      const available: readonly string[] = LanguageQueriesService.platformSignatures(
        methods,
        call,
        view,
        tsCall,
      )
      for (const signature of available) addCalls(signature)
      if (available.length > 0 && Option.isSome(tsCall)) activeParameter = tsCall.value.parameter
    }
    return activeParameter
  }

  private static platformSignatures(
    methods: EntitySemanticSnapshot['platform']['methods'],
    call: CallSignature,
    view: Option.Option<TsViewEntity>,
    tsCall: Option.Option<TsCallPosition>,
  ): readonly string[] {
    const formatted: string[] = []
    for (const method of methods) {
      if (
        method.kind !== call.kind ||
        method.besName !== call.functionName ||
        !isDeepStrictEqual(method.ownerType, call.ownerType)
      )
        continue
      const name: string = Option.isSome(view)
        ? method.receiver + '.' + method.tsName
        : method.besName
      if (Option.isSome(tsCall) && tsCall.value.name !== name) continue
      const ordered: readonly number[] = Option.isSome(tsCall)
        ? method.argumentOrder
        : Array.from(method.parameters.keys())
      const values: readonly string[] = ordered.map(
        (index: number): string => EffectArray.getUnsafe(method.parameters, index).valueType,
      )
      const parameters: string = values.join(', ')
      const returned: string = Option.isSome(method.returnType)
        ? ': ' + method.returnType.value
        : ''
      formatted.push(name + '(' + parameters + ')' + returned)
    }
    return formatted
  }

  private documentDiagnostics(
    snapshot: EntitySemanticSnapshot,
    methods: readonly SymbolMethod[],
    sourceLayouts: LanguageSourceLocations,
    view: Option.Option<TsViewEntity>,
    result: LanguageQueryResult,
  ): LanguageQueryResult {
    const keys: ReadonlySet<string> = new Set(
      methods.map((method: SymbolMethod): string => method.key),
    )
    if (methods.length === 0) return result
    const diagnostics: ReturnType<DiagnosticsPort['evaluateSnapshot']> =
      this.diagnostics.evaluateSnapshot(
        snapshot,
        new Set(methods.map((method: SymbolMethod): string => method.deviceKey)),
      )
    return {
      ...result,
      diagnostics: diagnostics.diagnostics.flatMap(
        (item: LintDiagnostic): LanguageQueryResult['diagnostics'] => {
          if (!keys.has(item.methodKey) || Option.isNone(item.location.line)) return []
          const sourceLine: number =
            item.location.line.value +
            sourceLayouts.requireLayout(item.location.sourceRelativePath).bodyLine
          if (Option.isNone(view)) return [{ line: { line: sourceLine - 1, character: 0 }, item }]
          return view.value.lineMap.flatMap(
            (mapping: TsLineMapping): LanguageQueryResult['diagnostics'] =>
              Option.isSome(mapping.source) &&
              mapping.source.value.scriptRelativePath === item.location.sourceRelativePath &&
              mapping.source.value.startLine === sourceLine
                ? [{ line: { line: mapping.view.startLine - 1, character: 0 }, item }]
                : [],
          )
        },
      ),
    }
  }

  private static navigation(
    request: NavigationQueryRequest,
    graph: CallGraph,
    methods: readonly SymbolMethod[],
    sourceLayouts: LanguageSourceLocations,
    view: Option.Option<TsViewEntity>,
    result: LanguageQueryResult,
  ): LanguageQueryResult {
    const document: LanguageDocument = request.document
    const keys: ReadonlySet<string> = new Set(
      methods.map((method: SymbolMethod): string => method.key),
    )
    const line: number = request.position.line + 1
    const sourceLines: readonly SourceLine[] = LanguageSourceLines.resolve(
      document.documentRelativePath,
      line,
      view,
    )
    const selected: readonly CallEdge[] = graph.edges.filter(
      (edge: CallEdge): boolean =>
        keys.has(edge.from) &&
        sourceLines.some(
          (source: SourceLine): boolean =>
            source.relativePath === edge.location.relativePath &&
            source.line ===
              edge.location.line + sourceLayouts.requireLayout(edge.location.relativePath).bodyLine,
        ) &&
        (Option.isSome(view) ||
          Option.exists(
            sourceLayouts.callRange(edge),
            (range: LanguageLocation): boolean =>
              range.start.character <= request.position.character &&
              request.position.character < range.end.character,
          )),
    )
    const targets: ReadonlySet<string> = new Set(selected.map((edge: CallEdge): string => edge.to))
    const symbols: readonly SymbolMethod[] = graph.table.methods.filter(
      (method: SymbolMethod): boolean => targets.has(method.key),
    )
    switch (request.kind) {
      case LanguageNavigationKind.Definition:
        return {
          ...result,
          locations: symbols.flatMap((method: SymbolMethod): LanguageLocation[] => {
            if (Option.isNone(method.analysis) || Option.isNone(method.analysis.value.ast.source))
              return []
            const layout: ScriptLayout = sourceLayouts.requireLayout(
              method.analysis.value.sourceRelativePath,
            )
            const name: SourceField = Option.getOrThrow(
              Option.fromUndefinedOr(
                layout.source.headers.find((field: SourceField): boolean => field.key === 'name'),
              ),
            )
            return [
              {
                relativePath: method.analysis.value.sourceRelativePath,
                start: layout.parser.getLineAndCharacterOfPosition(
                  name.end - method.analysis.value.ast.header.name.length,
                ),
                end: layout.parser.getLineAndCharacterOfPosition(name.end),
              },
            ]
          }),
        }
      case LanguageNavigationKind.References:
        return {
          ...result,
          locations: graph.edges
            .filter((edge: CallEdge): boolean => targets.has(edge.to))
            .flatMap((edge: CallEdge): readonly LanguageLocation[] =>
              Option.toArray(sourceLayouts.callRange(edge)),
            ),
        }
      case LanguageNavigationKind.Hover:
        return {
          ...result,
          hover: symbols.map(
            (method: SymbolMethod): string => method.deviceKey + ' · ' + method.bindingName,
          ),
        }
    }
  }

  private static viewStructure(view: TsViewEntity): DocumentStructure {
    const tokens: DocumentToken[] = []
    const symbols: DocumentSymbol[] = []
    const location: (name: TsNameRange) => LanguageLocation = ({
      start,
      end,
    }: TsNameRange): LanguageLocation => ({ relativePath: view.viewRelativePath, start, end })
    for (const script of view.language.scripts) {
      const range: LanguageLocation = location(script)
      symbols.push({ name: script.name, range })
      tokens.push({ kind: DocumentTokenKind.Function, range })
    }
    for (const global of view.language.globals)
      tokens.push({ kind: DocumentTokenKind.GlobalVariable, range: location(global) })
    for (const variable of view.language.variables)
      tokens.push({ kind: DocumentTokenKind.Variable, range: location(variable) })
    return { tokens, symbols, links: [] }
  }

  private static structure(
    analysis: MethodAnalysis,
    layout: ScriptLayout,
    globals: ReadonlySet<string>,
    links: readonly DocumentLink[],
  ): DocumentStructure {
    const { ast, sourceRelativePath: relativePath }: MethodAnalysis = analysis
    const { parser, source, bodyLine }: ScriptLayout = layout
    const absolute: (start: number, end: number) => LanguageLocation = (
      start: number,
      end: number,
    ): LanguageLocation => ({
      start: parser.getLineAndCharacterOfPosition(start),
      end: parser.getLineAndCharacterOfPosition(end),
      relativePath,
    })
    const symbols: DocumentSymbol[] = []
    const tokens: DocumentToken[] = [
      {
        kind: DocumentTokenKind.Keyword,
        range: absolute(source.file.beginStart, source.file.beginEnd),
      },
    ]
    for (const header of source.headers) {
      tokens.push({
        kind: DocumentTokenKind.Keyword,
        range: absolute(header.start, header.start + header.key.length),
      })
      if (header.key === 'name') {
        const range: LanguageLocation = absolute(header.end - ast.header.name.length, header.end)
        symbols.push({ name: ast.header.name, range })
        tokens.push({ kind: DocumentTokenKind.Function, range })
      }
    }
    for (const parameter of source.file.parameters) {
      tokens.push({
        kind: DocumentTokenKind.Type,
        range: absolute(parameter.typeStart, parameter.typeEnd),
      })
      tokens.push({
        kind: DocumentTokenKind.Variable,
        range: absolute(parameter.nameStart, parameter.nameEnd),
      })
    }
    const visibleGlobals: Set<string> = new Set(globals)
    for (const parameter of ast.header.parameters) visibleGlobals.delete(parameter.name)
    LanguageQueriesService.projectStatementTokens(
      ast,
      visibleGlobals,
      source,
      bodyLine,
      relativePath,
      tokens.push.bind(tokens),
      symbols.push.bind(symbols),
    )
    return {
      links,
      symbols,
      tokens,
    }
  }

  private static projectStatementTokens(
    ast: MethodAnalysis['ast'],
    globals: ReadonlySet<string>,
    source: ScriptLayout['source'],
    bodyLine: number,
    relativePath: string,
    appendTokens: (value: DocumentToken) => void,
    appendSymbols: (value: DocumentSymbol) => void,
  ): void {
    const locations: Map<number, NodeSource> = new Map(
      source.nodes.map((item: NodeSource): [number, NodeSource] => [item.id, item]),
    )
    for (const { node, call } of LocalAstNodes.callsByLevel(ast.nodes)) {
      const layout: NodeSource = Option.getOrThrow(
        Option.fromUndefinedOr(locations.get(Option.getOrThrow(node.sourceRef))),
      )
      const variables: ReadonlyMap<string, string> = LanguageQueriesService.callVariables(call)
      const methodField: Option.Option<string> = Option.map(
        new CallSourceFields(layout).name(call.kind),
        (field: SourceField): string => field.key,
      )
      for (const field of layout.fields) {
        const kind: Option.Option<DocumentToken['kind']> = LanguageQueriesService.callTokenKind(
          field.key,
          methodField,
          variables,
          globals,
        )
        if (Option.isNone(kind)) continue
        const line: number = bodyLine + node.line - 1
        const range: LanguageLocation = {
          relativePath,
          start: { line, character: layout.prefix.length + field.start },
          end: { line, character: layout.prefix.length + field.end },
        }
        appendTokens({ kind: kind.value, range })
        if (Option.contains(methodField, field.key))
          appendSymbols({ name: call.functionName, range })
      }
    }
  }

  private static callVariables(call: CallSignature): ReadonlyMap<string, string> {
    const variables: Map<string, string> = new Map()
    for (const [index, argument] of call.arguments.entries())
      if (argument.variable) variables.set(BodyFieldKey.argumentValue(index), argument.decodedText)
    if (Option.isSome(call.returnVariable))
      variables.set(BodyFieldKey.returnName, call.returnVariable.value.name)
    return variables
  }

  private static callTokenKind(
    key: string,
    methodField: Option.Option<string>,
    variables: ReadonlyMap<string, string>,
    globals: ReadonlySet<string>,
  ): Option.Option<DocumentToken['kind']> {
    if (Option.contains(methodField, key)) return Option.some(DocumentTokenKind.Function)
    if (key === 'kind') return Option.some(DocumentTokenKind.Keyword)
    if (key === 'returnType' || key.startsWith(DocumentTokenKind.Type))
      return Option.some(DocumentTokenKind.Type)
    const variable: Option.Option<string> = Option.fromUndefinedOr(variables.get(key))
    if (Option.isSome(variable))
      return Option.some(
        globals.has(variable.value) ? DocumentTokenKind.GlobalVariable : DocumentTokenKind.Variable,
      )
    return Option.none()
  }

  private static documentLinks(
    graph: CallGraph,
    edges: readonly CallEdge[],
    layouts: LanguageSourceLocations,
  ): readonly DocumentLink[] {
    const targets: ReadonlyMap<string, SymbolMethod> = graph.table.methodsByKey
    const sites: ReadonlyMap<number, readonly CallEdge[]> = Map.groupBy(
      edges,
      (edge: CallEdge): number => Option.getOrThrow(edge.location.sourceRef),
    )
    const links: DocumentLink[] = []
    for (const edges of sites.values()) {
      const paths: ReadonlySet<string> = new Set(
        edges.flatMap((edge: CallEdge): string[] => {
          const target: SymbolMethod = Option.getOrThrow(
            Option.fromUndefinedOr(targets.get(edge.to)),
          )
          return Option.isSome(target.analysis) ? [target.analysis.value.sourceRelativePath] : []
        }),
      )
      if (paths.size !== 1) continue
      const range: Option.Option<LanguageLocation> = layouts.callRange(
        Option.getOrThrow(Option.fromUndefinedOr(edges[0])),
      )
      if (Option.isSome(range))
        links.push({
          range: range.value,
          targetRelativePath: Option.getOrThrow(Option.fromUndefinedOr([...paths][0])),
        })
    }
    return links
  }
}
