import { ScriptOrigin } from '../../project/LogicalEntities.ts'
import { Option } from 'effect'
import {
  LogicalCarrier,
  LogicalDevice,
  LogicalInlineScript,
  LogicalScriptGroup,
  LogicalGuidAsset,
  LogicalEntityKind,
} from '../../project/LogicalEntities.ts'
import type {
  LogicalEntity,
  LogicalEntitySnapshot,
  LogicalVariable,
} from '../../project/LogicalEntities.ts'
import {
  LocalAstCalls,
  type LocalAst,
  type VariableBinding,
} from '../language/format/local_ast/LocalAst.ts'
import { ScriptGroupKind } from '../language/format/device_context/ScriptList.ts'

/** @anchor analysis-input */
export interface AnalysisInput {
  readonly entities: LogicalEntitySnapshot
  readonly asts: ReadonlyMap<string, LocalAst>
  readonly coreDeviceTypes: ReadonlyMap<LogicalCarrier['kind'], string>
}

/** @anchor analysis-symbol-table */
export interface SymbolDiagnostic {
  readonly kind: 'missing-source'
  readonly key: string
  readonly candidates: readonly string[]
}

/** @anchor analysis-symbol-table */
export interface SymbolMethod {
  readonly key: string
  readonly groupId: string
  readonly deviceKey: string
  readonly groupKind: ScriptGroupKind
  readonly eventName: Option.Option<string>
  readonly bindingName: string
  readonly declaredPrivate: boolean
  readonly analysis: Option.Option<MethodAnalysis>
}

/** @anchor analysis-symbol-table */
export interface MethodAnalysis {
  readonly sourceKey: string
  readonly sourceGuid: Option.Option<string>
  readonly sourceRelativePath: string
  readonly ast: LocalAst
  readonly effectivePrivate: boolean
  readonly localVariables: readonly VariableBinding[]
}

/** @anchor analysis-symbol-table */
interface SymbolAssembly {
  readonly bindings: Map<LocalAst, readonly VariableBinding[]>
  readonly methods: SymbolMethod[]
  readonly diagnostics: SymbolDiagnostic[]
}

interface SymbolScopes {
  readonly carriers: readonly LogicalCarrier[]
  readonly mechsByGuid: ReadonlyMap<string, LogicalCarrier>
  readonly devices: readonly LogicalDevice[]
  readonly globalVariables: ReadonlyMap<string, readonly LogicalVariable[]>
}

export interface SymbolTable extends SymbolScopes {
  readonly coreDeviceTypes: AnalysisInput['coreDeviceTypes']
  readonly methods: readonly SymbolMethod[]
  readonly methodsByKey: ReadonlyMap<string, SymbolMethod>
  readonly diagnostics: readonly SymbolDiagnostic[]
}

/** @anchor analysis-symbol-table */
export class SymbolTableBuilder {
  private constructor() {}

  /**
   * @anchor analysis-symbol-table
   * @fallback 实体层的 variables=None 表示零件没有 vars.json，全局变量表为空。
   * @fallback GUID 或内联路径没有来源时报告 missing-source。
   * @throws {import('../../project/GuidFormat.ts').GuidConflictFailure} 索引中存在重复 GUID。
   */
  public static build(input: AnalysisInput): SymbolTable {
    input.entities.guidIndex.requireUnique()
    return SymbolTableBuilder.collect(input)
  }

  public static scopes(entities: LogicalEntitySnapshot): SymbolScopes {
    const carriers: readonly LogicalCarrier[] = entities.entities.flatMap(
      (entity: LogicalEntity): LogicalCarrier[] =>
        entity instanceof LogicalCarrier ? [entity] : [],
    )
    const devices: readonly LogicalDevice[] = entities.entities.flatMap(
      (entity: LogicalEntity): LogicalDevice[] => (entity instanceof LogicalDevice ? [entity] : []),
    )
    const globalVariables: ReadonlyMap<string, readonly LogicalVariable[]> = new Map(
      devices.map((device: LogicalDevice): [string, readonly LogicalVariable[]] => [
        device.id,
        Option.getOrElse(device.variables, (): readonly LogicalVariable[] => []),
      ]),
    )
    return {
      carriers,
      devices,
      globalVariables,
      mechsByGuid: new Map(
        carriers
          .filter(
            (carrier: LogicalCarrier): boolean =>
              carrier.kind === LogicalEntityKind.Mech &&
              Option.isSome(entities.guidIndex.unambiguous(carrier.guid)),
          )
          .map((carrier: LogicalCarrier): [string, LogicalCarrier] => [carrier.guid, carrier]),
      ),
    }
  }

  public static collect(input: AnalysisInput): SymbolTable {
    const scopes: SymbolScopes = SymbolTableBuilder.scopes(input.entities)
    const sources: ReadonlyMap<string, LogicalInlineScript> = new Map(
      input.entities.entities.flatMap((entity: LogicalEntity): [string, LogicalInlineScript][] =>
        entity instanceof LogicalInlineScript
          ? [[JSON.stringify([entity.parentEntityId, entity.primaryRelativePath]), entity]]
          : [],
      ),
    )
    const bindings: Map<LocalAst, readonly VariableBinding[]> = new Map()
    const globalsByDevice: ReadonlyMap<string, ReadonlySet<string>> = new Map(
      [...scopes.globalVariables].map(
        ([key, variables]: [string, readonly LogicalVariable[]]): [string, ReadonlySet<string>] => [
          key,
          new Set(variables.map((variable: LogicalVariable): string => variable.name)),
        ],
      ),
    )
    const diagnostics: SymbolDiagnostic[] = []
    const methods: SymbolMethod[] = []
    for (const group of input.entities.entities.flatMap(
      (entity: LogicalEntity): LogicalScriptGroup[] =>
        entity instanceof LogicalScriptGroup ? [entity] : [],
    )) {
      const globals: ReadonlySet<string> = Option.getOrThrow(
        Option.fromNullishOr(globalsByDevice.get(group.parentEntityId)),
      )
      SymbolTableBuilder.bindGroup(input, group, globals, sources, {
        bindings,
        methods,
        diagnostics,
      })
    }
    return {
      ...scopes,
      coreDeviceTypes: input.coreDeviceTypes,
      methods,
      methodsByKey: new Map(
        methods.map((method: SymbolMethod): [string, SymbolMethod] => [method.key, method]),
      ),
      diagnostics,
    }
  }

  private static bindGroup(
    input: AnalysisInput,
    group: LogicalScriptGroup,
    globals: ReadonlySet<string>,
    sources: ReadonlyMap<string, LogicalInlineScript>,
    { bindings, methods, diagnostics }: SymbolAssembly,
  ): void {
    for (const [index, binding] of group.entries.entries()) {
      const key: string = group.methodKey(index)
      const method: SymbolMethod = {
        key,
        groupId: group.id,
        deviceKey: group.parentEntityId,
        groupKind: Option.isSome(group.eventName) ? ScriptGroupKind.Event : ScriptGroupKind.Custom,
        eventName: group.eventName,
        bindingName: binding.name,
        declaredPrivate: binding.private,
        analysis: Option.none(),
      }
      const candidates: readonly LogicalEntity[] =
        binding.origin === ScriptOrigin.Repository
          ? Option.toArray(binding.guid).flatMap((guid: string): readonly LogicalEntity[] =>
              input.entities.guidIndex.candidates(guid),
            )
          : Option.toArray(
              Option.flatMap(
                binding.relativePath,
                (relativePath: string): Option.Option<LogicalInlineScript> =>
                  Option.fromNullishOr(sources.get(JSON.stringify([group.id, relativePath]))),
              ),
            )
      const source: Option.Option<LogicalEntity> = Option.filter(
        Option.fromUndefinedOr(candidates[0]),
        (entity: LogicalEntity): boolean =>
          candidates.length === 1 &&
          (entity.kind === LogicalEntityKind.InlineScript ||
            entity.kind === LogicalEntityKind.CodeRepositoryScript),
      )
      if (Option.isNone(source)) {
        diagnostics.push({
          kind: 'missing-source',
          key,
          candidates: SymbolTableBuilder.ambiguousCandidates(candidates),
        })
        methods.push(method)
        continue
      }
      const ast: Option.Option<LocalAst> = Option.fromNullishOr(
        input.asts.get(source.value.primaryRelativePath),
      )
      if (Option.isNone(ast)) {
        diagnostics.push({ kind: 'missing-source', key, candidates: [source.value.id] })
        methods.push(method)
        continue
      }
      if (!bindings.has(ast.value)) bindings.set(ast.value, LocalAstCalls.bindings(ast.value))
      methods.push({
        ...method,
        analysis: Option.some({
          sourceKey: source.value.id,
          sourceGuid:
            source.value instanceof LogicalGuidAsset
              ? Option.some(source.value.guid)
              : Option.none(),
          sourceRelativePath: source.value.primaryRelativePath,
          ast: ast.value,
          effectivePrivate:
            Option.isSome(group.eventName) || binding.private || ast.value.header.isPrivate,
          localVariables: Option.getOrThrow(Option.fromNullishOr(bindings.get(ast.value))).filter(
            (variable: VariableBinding): boolean => !globals.has(variable.name),
          ),
        }),
      })
    }
  }

  private static ambiguousCandidates(candidates: readonly LogicalEntity[]): readonly string[] {
    return candidates.length > 1
      ? candidates.map((candidate: LogicalEntity): string => candidate.id)
      : []
  }
}
