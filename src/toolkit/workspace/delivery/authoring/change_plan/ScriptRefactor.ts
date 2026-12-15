import { Failure } from '../../../../foundation/failures/Failure.ts'
import { CallKind } from '../../../../script/language/format/local_ast/LocalAst.ts'
import { posix } from 'node:path'
import { Option } from 'effect'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import {
  type CallEdge,
  type CallGraph,
  CallEdgeKind,
} from '../../../../script/analysis/CallGraph.ts'
import type { MethodAnalysis, SymbolMethod } from '../../../../script/analysis/SymbolTable.ts'
import {
  LogicalGuidAsset,
  LogicalInlineScript,
  LogicalScriptGroup,
  MoveEntity,
  UpdateScript,
  UpdateScriptList,
  type LogicalEntity,
  type LogicalEntityOperation,
  type LogicalEntitySnapshot,
  type LogicalScriptEntry,
} from '../../../../project/LogicalEntities.ts'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import { BescriptWriter } from '../../../../script/language/format/conversion/BescriptConverter.ts'
import {
  LocalAstCallRewriter,
  type CallSignature,
  type LocalAst,
  type LocalAstNode,
} from '../../../../script/language/format/local_ast/LocalAst.ts'
import type { ScriptEntity } from '../../../state/entities/formats/ScriptEntity.ts'

export class ScriptRefactor {
  private constructor() {}

  /**
   * @throws {Failure<string, object>} 脚本名称、路径或绑定无效。
   */
  public static plan(
    snapshot: LogicalEntitySnapshot,
    analysis: CallGraph,
    requestedName: string,
    original: Pick<ScriptEntity, 'id' | 'ast'>,
    binding: Option.Option<SymbolMethod>,
  ): readonly LogicalEntityOperation[] {
    const newName: string = WorkspacePaths.require(requestedName)
    if (newName === '.' || newName.includes('/'))
      throw new Failure('script-refactor', '脚本名称必须是单一路径片段', {})
    const oldName: string = Option.isSome(binding)
      ? binding.value.bindingName
      : original.ast.header.name
    if (oldName === newName) throw new Failure('script-refactor', '新名称与旧名称相同', {})
    const script: LogicalEntity = snapshot.entity(original.id)
    const bindings: readonly SymbolMethod[] = Option.isSome(binding)
      ? [binding.value]
      : analysis.table.methods.filter(
          (method: SymbolMethod): boolean =>
            Option.exists(
              method.analysis,
              (source: MethodAnalysis): boolean => source.sourceKey === script.id,
            ) && method.bindingName === oldName,
        )
    const renameSource: boolean = Option.isNone(binding) || script instanceof LogicalInlineScript
    const targets: ReadonlySet<string> = new Set(
      bindings.map((method: SymbolMethod): string => method.key),
    )
    const calls: ReadonlyMap<string, ReadonlySet<number>> = ScriptRefactor.callSites(
      analysis,
      targets,
    )
    const scripts: Map<string, LocalAst> = new Map()
    if (renameSource)
      scripts.set(script.id, {
        ...original.ast,
        header: { ...original.ast.header, name: newName },
      })
    ScriptRefactor.renameCalls(
      analysis,
      targets,
      calls,
      scripts,
      scripts.set.bind(scripts),
      newName,
    )
    const operations: LogicalEntityOperation[] = Array.from(
      scripts,
      /**
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      ([id, ast]: [string, LocalAst]): UpdateScript =>
        new UpdateScript(id, BescriptWriter.serialize(ast)),
    )
    if (script instanceof LogicalInlineScript) {
      operations.push(new MoveEntity(script.id, script.parentEntityId, newName))
    } else {
      const asset: LogicalGuidAsset = script.require(LogicalGuidAsset)
      if (renameSource)
        operations.push(
          new MoveEntity(asset.id, asset.parentEntityId, LogicalEntityPaths.codeFileName(newName)),
        )
      ScriptRefactor.renameEntries(
        snapshot,
        binding,
        asset,
        oldName,
        newName,
        operations.push.bind(operations),
      )
    }
    return operations
  }

  private static callSites(
    analysis: CallGraph,
    targets: ReadonlySet<string>,
  ): ReadonlyMap<string, ReadonlySet<number>> {
    const byMethod: ReadonlyMap<string, SymbolMethod> = analysis.table.methodsByKey
    const calls: Map<string, Set<number>> = new Map()
    for (const edge of analysis.edges) {
      if (
        edge.kind !== CallEdgeKind.Static ||
        edge.call.kind !== CallKind.Action ||
        !targets.has(edge.to)
      )
        continue
      const method: SymbolMethod = Option.getOrThrow(
        Option.fromUndefinedOr(byMethod.get(edge.from)),
      )
      const source: MethodAnalysis = Option.getOrThrow(method.analysis)
      const ref: number = Option.getOrThrow(edge.location.sourceRef)
      const sites: Set<number> = Option.getOrElse(
        Option.fromUndefinedOr(calls.get(source.sourceKey)),
        (): Set<number> => new Set(),
      )
      sites.add(ref)
      calls.set(source.sourceKey, sites)
    }
    return calls
  }

  /**
   * @throws {Failure<"script-refactor", { sourceRelativePath: string; }>} 共享脚本的调用绑定到了不同目标。
   */
  private static renameCalls(
    analysis: CallGraph,
    targets: ReadonlySet<string>,
    calls: ReadonlyMap<string, ReadonlySet<number>>,
    scripts: ReadonlyMap<string, LocalAst>,
    setScript: (id: string, ast: LocalAst) => void,
    newName: string,
  ): void {
    for (const method of analysis.table.methods) {
      if (Option.isNone(method.analysis)) continue
      const source: MethodAnalysis = method.analysis.value
      const sites: Option.Option<ReadonlySet<number>> = Option.fromUndefinedOr(
        calls.get(source.sourceKey),
      )
      if (Option.isNone(sites)) continue
      const conflicts: boolean = [...sites.value].some(
        (ref: number): boolean =>
          !analysis.edges.some(
            (edge: CallEdge): boolean =>
              edge.from === method.key &&
              edge.kind === CallEdgeKind.Static &&
              edge.call.kind === CallKind.Action &&
              Option.contains(edge.location.sourceRef, ref) &&
              targets.has(edge.to),
          ),
      )
      if (conflicts)
        throw new Failure(
          'script-refactor',
          '共享脚本的调用在其他零件中绑定到了不同目标: ' + source.sourceRelativePath,
          { sourceRelativePath: source.sourceRelativePath },
        )
      const ast: LocalAst = Option.getOrElse(
        Option.fromUndefinedOr(scripts.get(source.sourceKey)),
        (): LocalAst => source.ast,
      )
      setScript(source.sourceKey, {
        ...ast,
        nodes: LocalAstCallRewriter.map(
          ast.nodes,
          (call: CallSignature, node: LocalAstNode): CallSignature =>
            Option.exists(node.sourceRef, (ref: number): boolean => sites.value.has(ref))
              ? { ...call, functionName: newName }
              : call,
        ),
      })
    }
  }

  /**
   * @throws {Failure<"script-refactor-name-conflict", { name: string; }>} 脚本组已包含同名条目。
   */
  private static renameEntries(
    snapshot: LogicalEntitySnapshot,
    binding: Option.Option<SymbolMethod>,
    asset: LogicalGuidAsset,
    oldName: string,
    newName: string,
    appendOperations: (value: LogicalEntityOperation) => void,
  ): void {
    for (const entity of snapshot.entities) {
      if (
        !(entity instanceof LogicalScriptGroup) ||
        Option.exists(binding, (method: SymbolMethod): boolean => method.groupId !== entity.id)
      )
        continue
      const entries: readonly LogicalScriptEntry[] = entity.entries.map(
        (entry: LogicalScriptEntry): LogicalScriptEntry =>
          Option.contains(entry.guid, asset.guid) && entry.name === oldName
            ? { ...entry, name: newName }
            : entry,
      )
      if (
        entries.some(
          (entry: LogicalScriptEntry, index: number): boolean => entry !== entity.entries[index],
        )
      ) {
        if (
          new Set(entries.map((entry: LogicalScriptEntry): string => entry.name)).size !==
          entries.length
        )
          throw new Failure('script-refactor-name-conflict', '脚本组已包含同名条目', {
            name: posix.basename(entity.primaryRelativePath),
          })
        appendOperations(new UpdateScriptList(entity.id, entries))
      }
    }
  }
}
