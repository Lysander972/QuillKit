import { Option } from 'effect'
import {
  type CallEdge,
  type CallGraph,
  CallEdgeKind,
} from '../../../../script/analysis/CallGraph.ts'
import type { MethodAnalysis, SymbolMethod } from '../../../../script/analysis/SymbolTable.ts'
import { LogicalEntityId, LogicalEntityKind } from '../../../../project/LogicalEntities.ts'
import { ScriptGroupKind } from '../../../../script/language/format/device_context/ScriptList.ts'
import { z } from 'zod'

interface GraphStatsQuery {
  readonly kind: 'stats'
}
interface GraphCallsQuery {
  readonly kind: 'calls'
  readonly name: string
}
export enum GraphDeviceKind {
  Entries = 'entries',
  Dead = 'dead',
}
interface GraphDeviceQuery {
  readonly kind: GraphDeviceKind
  readonly deviceRelativePath: Option.Option<string>
  readonly limit: number
}
export interface GraphMethod {
  readonly key: string
  readonly deviceId: string
  readonly name: string
  readonly event: Option.Option<string>
}
export interface GraphCall {
  readonly from: string
  readonly to: string
  readonly kind: CallEdge['kind']
  readonly relativePath: string
  readonly line: number
}
interface GraphStats {
  readonly methods: number
  readonly calls: number
  readonly entries: number
  readonly potentialDead: number
}
export interface GraphResult {
  readonly methods: readonly GraphMethod[]
  readonly calls: readonly GraphCall[]
  readonly stats: GraphStats
}

export interface GraphQueries {
  readonly stats: GraphStatsQuery
  readonly calls: GraphCallsQuery
  readonly device: GraphDeviceQuery
}

/** @anchor language-query-contract */
export class LanguageCallGraph {
  public static readonly edgeKindSchema: z.ZodEnum<typeof CallEdgeKind> = z.enum(CallEdgeKind)

  private constructor() {}

  public static query(analysis: CallGraph, request: GraphQueries[keyof GraphQueries]): GraphResult {
    const entryKeys: ReadonlySet<string> = new Set([
      ...analysis.table.methods
        .filter((method: SymbolMethod): boolean => method.groupKind === ScriptGroupKind.Event)
        .map((method: SymbolMethod): string => method.key),
      ...analysis.edges
        .filter((edge: CallEdge): boolean => edge.kind !== CallEdgeKind.Static)
        .map((edge: CallEdge): string => edge.to),
    ])
    const reachable: Set<string> = new Set(entryKeys)
    const adjacency: ReadonlyMap<string, readonly CallEdge[]> = Map.groupBy(
      analysis.edges,
      (edge: CallEdge): string => edge.from,
    )
    for (const key of reachable)
      for (const edge of Option.toArray(Option.fromUndefinedOr(adjacency.get(key))).flat())
        reachable.add(edge.to)
    const active: readonly SymbolMethod[] = analysis.table.methods.filter(
      (method: SymbolMethod): boolean =>
        Option.exists(
          method.analysis,
          (source: MethodAnalysis): boolean => !source.ast.header.skip,
        ),
    )
    const selected: readonly SymbolMethod[] = active
      .filter((method: SymbolMethod): boolean => {
        if (request.kind === 'stats') return false
        if (request.kind === 'calls') return method.bindingName === request.name
        if (
          Option.isSome(request.deviceRelativePath) &&
          method.deviceKey !==
            LogicalEntityId.fromPath(LogicalEntityKind.Device, request.deviceRelativePath.value)
        )
          return false
        return request.kind === GraphDeviceKind.Entries
          ? entryKeys.has(method.key)
          : !reachable.has(method.key)
      })
      .slice(
        0,
        request.kind === GraphDeviceKind.Entries || request.kind === GraphDeviceKind.Dead
          ? request.limit
          : active.length,
      )
    const selectedKeys: ReadonlySet<string> = new Set(
      selected.map((method: SymbolMethod): string => method.key),
    )
    const calls: CallGraph['edges'] =
      request.kind === 'calls'
        ? analysis.edges.filter(
            (edge: CallEdge): boolean => selectedKeys.has(edge.from) || selectedKeys.has(edge.to),
          )
        : []
    return {
      methods: selected.map((method: SymbolMethod): GraphMethod => ({
        key: method.key,
        deviceId: method.deviceKey,
        name: method.bindingName,
        event: method.eventName,
      })),
      calls: calls.map((edge: CallEdge): GraphCall => ({
        from: edge.from,
        to: edge.to,
        kind: edge.kind,
        relativePath: edge.location.relativePath,
        line: edge.location.line,
      })),
      stats: {
        methods: active.length,
        calls: analysis.edges.length,
        entries: active.filter((method: SymbolMethod): boolean => entryKeys.has(method.key)).length,
        potentialDead: active.filter((method: SymbolMethod): boolean => !reachable.has(method.key))
          .length,
      },
    }
  }
}
