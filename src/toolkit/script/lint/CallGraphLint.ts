import { Graph, alg, type Path } from '@dagrejs/graphlib'
import { Option, Record as EffectRecord } from 'effect'
import { type CallGraph, CallEdgeKind } from '../analysis/CallGraph.ts'
import type { SymbolMethod } from '../analysis/SymbolTable.ts'
import type { CallSignature } from '../language/format/local_ast/LocalAst.ts'
import type { LintDiagnostic } from './LintContracts.ts'
import { LintSeverity } from './LintContracts.ts'

interface MethodCallSites {
  readonly diagnostics: Map<CallSignature, LintDiagnostic>
}

/** @anchor lint-layered-pipeline */
export class CallGraphLint {
  private constructor() {}

  /** @anchor lint-layered-pipeline */
  public static inspect(analysis: CallGraph): readonly LintDiagnostic[] {
    const graph: Graph = new Graph({ directed: true })
    for (const edge of analysis.edges)
      if (edge.kind === CallEdgeKind.Static) graph.setEdge(edge.from, edge.to)
    const components: Map<string, number> = new Map()
    for (const [index, component] of alg.tarjan(graph).entries())
      for (const key of component) components.set(key, index)
    const sites: Map<string, MethodCallSites> = new Map()
    for (const method of analysis.table.methods) sites.set(method.key, { diagnostics: new Map() })
    for (const edge of analysis.edges) {
      if (
        edge.kind !== CallEdgeKind.Static ||
        components.get(edge.from) !== components.get(edge.to)
      )
        continue
      const calls: Map<CallSignature, LintDiagnostic> = Option.getOrThrow(
        Option.fromNullishOr(sites.get(edge.from)),
      ).diagnostics
      if (calls.has(edge.call)) continue
      calls.set(edge.call, {
        ruleId: 'LINT-CALL-RECURSION',
        severity: LintSeverity.Error,
        message: '检测到递归调用: ' + CallGraphLint.cycle(graph, analysis, edge.from, edge.to),
        methodKey: edge.from,
        location: {
          sourceRelativePath: edge.location.relativePath,
          line: Option.some(edge.location.line),
          sourceRef: edge.location.sourceRef,
        },
      })
    }
    return [...sites.values()].flatMap((calls: MethodCallSites): LintDiagnostic[] => [
      ...calls.diagnostics.values(),
    ])
  }

  private static cycle(graph: Graph, analysis: CallGraph, from: string, to: string): string {
    const path: string[] = [from]
    if (from !== to) {
      const routes: ReadonlyMap<string, Path> = new Map(
        EffectRecord.toEntries(alg.dijkstra(graph, to)),
      )
      let current: string = from
      while (current !== to) {
        const route: Path = Option.getOrThrow(Option.fromUndefinedOr(routes.get(current)))
        current = Option.getOrThrow(Option.fromUndefinedOr(route.predecessor))
        path.push(current)
      }
      path.reverse()
    }
    path.unshift(from)
    return path
      .map((key: string): string => {
        const method: SymbolMethod = Option.getOrThrow(
          Option.fromUndefinedOr(analysis.table.methodsByKey.get(key)),
        )
        return method.deviceKey + '.' + method.bindingName
      })
      .join(' -> ')
  }
}
