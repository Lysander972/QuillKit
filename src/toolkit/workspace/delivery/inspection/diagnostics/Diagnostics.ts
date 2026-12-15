import type { CellValue, Row } from 'read-excel-file/node'
import { QuillKitException, WorkspaceFailure } from '../../../../foundation/failures/Failure.ts'
import { type EntityReadBaseline, LogicalEntityKind } from '../../../../project/LogicalEntities.ts'
import { LogicalRawFile, LogicalScriptGroup } from '../../../../project/LogicalEntities.ts'
import {
  LogicalDiagnosticKind,
  type LogicalDiagnostic,
} from '../../../../project/LogicalEntities.ts'
import { Option, Result } from 'effect'
import { posix } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import type { ProjectEntities } from '../../../state/entities/ProjectEntities.ts'
import type {
  EntityLintSnapshot,
  ScriptParseFailure,
} from '../../../state/entities/sources/EntityReadBaseline.ts'
import {
  CallDiagnosticKind,
  type CallGraph,
  type UnresolvedCall,
} from '../../../../script/analysis/CallGraph.ts'
import { ScriptLint } from '../../../../script/lint/ScriptLint.ts'
import { CallGraphLint } from '../../../../script/lint/CallGraphLint.ts'
import type { LintDiagnostic, LintLocation } from '../../../../script/lint/LintContracts.ts'
import type {
  MethodAnalysis,
  SymbolMethod,
  SymbolDiagnostic,
} from '../../../../script/analysis/SymbolTable.ts'
import type { SemanticDevice } from '../../../../script/semantic/SemanticAssembly.ts'
import type { LogicalDevice, LogicalVariable } from '../../../../project/LogicalEntities.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import { TsCompilerDiagnostics, type TsCompilerResult } from './TsCompilerDiagnostics.ts'
import { LogicalGuidAsset } from '../../../../project/LogicalEntities.ts'
import { CanvasConverter } from '../../../../canvas/CanvasConverter.ts'
import { CallKind, LocalAstCalls } from '../../../../script/language/format/local_ast/LocalAst.ts'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'
import { CanvasRenderer } from '../../../../canvas/render/CanvasRenderer.ts'
import type { StaticWorkspaceResources } from '../../resources/StaticWorkspaceResources.ts'
import type { CanvasEntity } from '../../../state/entities/formats/CanvasEntity.ts'
import { LintSeverity } from '../../../../script/lint/LintContracts.ts'
import {
  ConversionBasis,
  type PlatformEvent,
} from '../../../../script/language/format/ts_conversion/ConversionBasis.ts'
import {
  BescriptNames,
  type ScriptParameter,
} from '../../../../script/language/format/vocabulary/Vocabulary.ts'
import type { WorkbookRows } from '../../../../canvas/render/WorkbookReader.ts'
import type { LogicalEntity, LogicalScriptEntry } from '../../../../project/LogicalEntities.ts'
import type { EntityRefreshResult } from '../../../state/entities/ProjectEntities.ts'
import type { FormatEntity } from '../../../state/entities/formats/FormatEntity.ts'
import { WorkbookLint } from '../../../../script/lint/WorkbookLint.ts'
import { CanvasLint } from '../../../../script/lint/CanvasLint.ts'
import { TextLint } from '../../../../script/lint/TextLint.ts'

/** @anchor diagnostics-service-contract */
export interface DiagnosticRequest {
  readonly entityIds: readonly string[]
  readonly baseline: EntityReadBaseline
}

/** @anchor diagnostics-service-contract */
interface DiagnosticResult {
  readonly baseline: EntityReadBaseline
  readonly analysis: CallGraph
  readonly diagnostics: readonly LintDiagnostic[]
  readonly scriptDiagnostics: readonly LintDiagnostic[]
}

export interface WorkspaceLintDiagnostic extends Omit<LintDiagnostic, 'methodKey'> {
  readonly methodKey: Option.Option<string>
}

interface InspectedCanvas {
  readonly document: CanvasDocument
  readonly layout: Result.Result<ReturnType<typeof CanvasRenderer.layout>, Error>
}

interface InlineCanvas {
  readonly parsed: Result.Result<InspectedCanvas, Error>
  readonly location: LintLocation
}

interface LintSources {
  readonly lintSnapshot: ProjectEntities['lintSnapshot']
  readonly canvasSourceResult: ProjectEntities['canvasSourceResult']
  readonly canvasResourcesFor: ProjectEntities['canvasResourcesFor']
  readonly scriptListSource: ProjectEntities['scriptListSource']
}

export interface WorkspaceLintResult extends Omit<DiagnosticResult, 'diagnostics'> {
  readonly diagnostics: readonly WorkspaceLintDiagnostic[]
  readonly tsc: TsCompilerResult
}

class DiagnosticWork {
  private readonly controller: AbortController = new AbortController()
  private readonly result: Promise<Result.Result<WorkspaceLintResult, Error>>

  public constructor(
    previous: Option.Option<DiagnosticWork>,
    task: (signal: AbortSignal) => Promise<WorkspaceLintResult>,
  ) {
    this.result = this.evaluate(previous, task)
  }

  private async evaluate(
    previous: Option.Option<DiagnosticWork>,
    task: (signal: AbortSignal) => Promise<WorkspaceLintResult>,
  ): Promise<Result.Result<WorkspaceLintResult, Error>> {
    if (Option.isSome(previous)) await previous.value.cancel()
    try {
      this.controller.signal.throwIfAborted()
      return Result.succeed(await task(this.controller.signal))
    } catch (error: unknown) {
      return Result.fail(WorkspaceFailure.from(error))
    }
  }

  public async read(): Promise<WorkspaceLintResult> {
    const result: Result.Result<WorkspaceLintResult, Error> = await this.result
    if (Result.isFailure(result)) throw result.failure
    return result.success
  }

  public async cancel(): Promise<void> {
    this.controller.abort()
    await this.result
  }
}

/** @anchor diagnostics-service-contract */
export interface DiagnosticsPort {
  scriptSyntax(relativePath: string): Promise<ReturnType<TsCompilerDiagnostics['sourceFile']>>
  /** @anchor diagnostics-service-contract */
  inspect(request: DiagnosticRequest): DiagnosticResult
  evaluateSnapshot(snapshot: EntityLintSnapshot, entityIds: ReadonlySet<string>): DiagnosticResult
  read(): Promise<WorkspaceLintResult>
  refresh(update: EntityRefreshResult, products: ReadonlyMap<string, FormatEntity>): void
}

/** @anchor diagnostics-service-contract */
/** @ioc-factory DiagnosticsService.open */
export class DiagnosticsService implements DiagnosticsPort {
  declare private readonly nominal: never
  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner DiagnosticsService.refresh
   * @cache-eviction 新代发布或工作区关闭时取消前一代任务，旧任务无权回写当前结果。
   */
  private current: Option.Option<DiagnosticWork> = Option.none()
  // jscpd:ignore-start 结构诊断到 Lint 编号的映射与 Canvas 二进制字段表独立。
  private static readonly structureRules: ReadonlyMap<LogicalDiagnosticKind, string> = new Map([
    [LogicalDiagnosticKind.MissingCarrierIndex, 'LINT-STRUCT-MECH-MISSING-JSON'],
    [LogicalDiagnosticKind.MissingDevice, 'LINT-STRUCT-MECH-DEVICE-NOT-FOUND'],
    [LogicalDiagnosticKind.MissingDeviceMetadata, 'LINT-STRUCT-DEVICE-MISSING-JSON'],
    [LogicalDiagnosticKind.UnindexedDevice, 'LINT-STRUCT-MECH-ORPHAN-DEVICE'],
    [LogicalDiagnosticKind.DuplicateGuid, 'LINT-STRUCT-GUID-DUPLICATE'],
  ])
  // jscpd:ignore-end

  /** @anchor diagnostics-service-contract */
  public static open(
    entities: ProjectEntities,
    resources: StaticWorkspaceResources,
  ): DiagnosticsService {
    return new DiagnosticsService(entities, new TsCompilerDiagnostics(), resources.textInspection)
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    if (Option.isSome(this.current)) await this.current.value.cancel()
    this.compiler.close()
  }

  private constructor(
    private readonly entities: LintSources,
    private readonly compiler: TsCompilerDiagnostics,
    private readonly textInspection: StaticWorkspaceResources['textInspection'],
  ) {}

  /**
   * @anchor diagnostics-service-contract
   * @throws {QuillKitException} 工作区失败。
   */
  public inspect(request: DiagnosticRequest): DiagnosticResult {
    return this.evaluateSnapshot(this.entities.lintSnapshot(), new Set(request.entityIds))
  }

  public read(): Promise<WorkspaceLintResult> {
    return Option.getOrThrow(this.current).read()
  }

  public async scriptSyntax(
    relativePath: string,
  ): Promise<ReturnType<TsCompilerDiagnostics['sourceFile']>> {
    await this.read()
    return this.compiler.sourceFile(relativePath)
  }

  public refresh(
    { snapshot }: EntityRefreshResult,
    products: ReadonlyMap<string, FormatEntity>,
  ): void {
    this.current = Option.some(
      new DiagnosticWork(
        this.current,
        /**
         * @throws {QuillKitException} 工作区失败。
         */
        async (signal: AbortSignal): Promise<WorkspaceLintResult> => {
          const input: EntityLintSnapshot = this.entities.lintSnapshot(snapshot)
          const diagnostics: Omit<WorkspaceLintResult, 'tsc'> = await this.scriptLint(input)
          // 编译属于本代后台诊断，先让发布视图的写入请求交付结果。
          await setImmediate(undefined, { signal })
          signal.throwIfAborted()
          return { ...diagnostics, tsc: this.compiler.read(products) }
        },
      ),
    )
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private async scriptLint(
    snapshot: EntityLintSnapshot,
  ): Promise<Omit<WorkspaceLintResult, 'tsc'>> {
    const workbooks: Promise<readonly WorkspaceLintDiagnostic[]> = this.workbookIssues(snapshot)
    const inline: ReadonlyMap<string, readonly InlineCanvas[]> = DiagnosticsService.inlineCanvases(
      snapshot.analysis.table.methods,
    )
    const canvas: readonly WorkspaceLintDiagnostic[] = this.canvasWarnings(snapshot, inline)
    const lists: readonly WorkspaceLintDiagnostic[] = this.listText(snapshot)

    const scripts: DiagnosticResult = this.evaluateMethods(
      snapshot,
      snapshot.analysis.table.methods,
      inline,
    )
    return {
      ...scripts,
      diagnostics: [
        ...scripts.diagnostics.map((diagnostic: LintDiagnostic): WorkspaceLintDiagnostic => ({
          ...diagnostic,
          methodKey: Option.some(diagnostic.methodKey),
        })),
        ...DiagnosticsService.missingSignatures(snapshot.analysis),
        ...DiagnosticsService.globalClashes(snapshot),
        ...DiagnosticsService.unusedGlobals(snapshot),
        ...DiagnosticsService.duplicateLogicNames(snapshot.analysis),
        ...DiagnosticsService.eventGroups(snapshot),
        ...DiagnosticsService.deviceText(snapshot),
        ...DiagnosticsService.unlistedScripts(snapshot),
        ...DiagnosticsService.missingScripts(snapshot),
        ...DiagnosticsService.carrierStructure(snapshot.entities.diagnostics),
        ...snapshot.scriptFailures.map((failure: ScriptParseFailure): WorkspaceLintDiagnostic => ({
          ruleId: 'LINT-AST-PARSE-ERROR',
          severity: LintSeverity.Error,
          message: failure.cause.message,
          methodKey: Option.none(),
          location: {
            sourceRelativePath: failure.sourceRelativePath,
            line: Option.none(),
            sourceRef: Option.none(),
          },
        })),
        ...canvas,
        ...(await workbooks),
        ...lists,
      ],
    }
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private async workbookIssues(
    snapshot: EntityLintSnapshot,
  ): Promise<readonly WorkspaceLintDiagnostic[]> {
    const resources: ReturnType<ProjectEntities['canvasResourcesFor']> =
      this.entities.canvasResourcesFor(snapshot.entities)
    const { guid }: ReturnType<typeof resources.paletteSource> = resources.paletteSource(
      snapshot.entities,
    )
    const assets: readonly LogicalGuidAsset[] = snapshot.entities.entities
      .flatMap((item: LogicalEntity): readonly LogicalGuidAsset[] =>
        item instanceof LogicalGuidAsset ? [item] : [],
      )
      .filter(
        (entity: LogicalGuidAsset): boolean =>
          entity.kind === LogicalEntityKind.Resource &&
          (posix.extname(entity.primaryRelativePath) === '.xlsx' ||
            Option.contains(entity.guid)(guid)) &&
          Option.isSome(snapshot.entities.guidIndex.unambiguous(entity.guid)),
      )
    const reports: readonly (readonly WorkspaceLintDiagnostic[])[] = await Promise.all(
      assets.map(
        /**
         * @throws {QuillKitException} 工作区失败。
         */
        async (entity: LogicalGuidAsset): Promise<readonly WorkspaceLintDiagnostic[]> => {
          const { content }: ReturnType<typeof resources.resource> = resources.resource(entity)
          let rows: Result.Result<WorkbookRows, string>
          try {
            rows = Result.succeed(await resources.workbook(content))
          } catch (cause: unknown) {
            if (cause instanceof QuillKitException) {
              rows = Result.fail(String(cause))
            } else {
              throw cause
            }
          }
          const diagnostics: WorkspaceLintDiagnostic[] = []
          const report: (ruleId: string, line: number, message: string) => void = (
            ruleId: string,
            line: number,
            message: string,
          ): void => {
            diagnostics.push({
              ruleId,
              severity: LintSeverity.Error,
              message,
              methodKey: Option.none(),
              location: {
                sourceRelativePath: entity.primaryRelativePath,
                line: Option.some(line),
                sourceRef: Option.none(),
              },
            })
          }
          if (posix.extname(entity.primaryRelativePath) === '.xlsx')
            for (const issue of Option.toArray(DiagnosticsService.workbookFormat(rows)))
              report(issue.ruleId, issue.line, issue.message)
          if (Option.contains(entity.guid)(guid)) {
            try {
              await resources.palette(content)
            } catch (cause: unknown) {
              if (cause instanceof QuillKitException) {
                report('LINT-STRUCT-COLOR-PALETTE-FORMAT', 1, String(cause))
              } else {
                throw cause
              }
            }
          }
          return diagnostics
        },
      ),
    )
    return reports.flat()
  }

  private static workbookFormat(
    rows: Result.Result<WorkbookRows, string>,
  ): ReturnType<typeof WorkbookLint.inspect> {
    if (Result.isFailure(rows))
      return Option.some({
        ruleId: 'LINT-STRUCT-TABLE-FORMAT',
        line: 1,
        message: rows.failure,
      })
    return WorkbookLint.inspect(
      rows.success.map((row: Row): readonly Option.Option<string>[] =>
        row.map((cell: ReturnType<typeof Option.getOrNull<CellValue>>): Option.Option<string> =>
          Option.map(Option.fromNullishOr(cell), String),
        ),
      ),
    )
  }

  private listText(snapshot: EntityLintSnapshot): readonly WorkspaceLintDiagnostic[] {
    return snapshot.entities.entities.flatMap(
      /**
       * @throws {QuillKitException} 工作区失败。
       */
      (entity: LogicalEntity): readonly WorkspaceLintDiagnostic[] =>
        entity instanceof LogicalScriptGroup
          ? [
              ...DiagnosticsService.textDiagnostics(
                entity.listRelativePath,
                '脚本清单',
                this.entities.scriptListSource(snapshot.entities, entity),
              ),
            ]
          : [],
    )
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private static carrierStructure(
    items: readonly LogicalDiagnostic[],
  ): readonly WorkspaceLintDiagnostic[] {
    const diagnostics: WorkspaceLintDiagnostic[] = []
    for (const item of items) {
      const rule: Option.Option<string> = Option.fromUndefinedOr(
        DiagnosticsService.structureRules.get(item.kind),
      )
      if (Option.isNone(rule)) continue
      const duplicateGuid: boolean = item.kind === LogicalDiagnosticKind.DuplicateGuid
      const firstRelativePath: Option.Option<string> = Option.fromUndefinedOr(
        item.relatedRelativePaths[0],
      )
      if (duplicateGuid && Option.contains(item.relativePath)(firstRelativePath)) continue
      diagnostics.push({
        ruleId: rule.value,
        severity:
          item.kind === LogicalDiagnosticKind.UnindexedDevice
            ? LintSeverity.Warning
            : LintSeverity.Error,
        message: duplicateGuid
          ? item.detail +
            '，已存在于 ' +
            LogicalEntityPaths.guid(Option.getOrThrow(firstRelativePath))
          : item.detail,
        methodKey: Option.none(),
        location: {
          sourceRelativePath: duplicateGuid
            ? LogicalEntityPaths.guid(item.relativePath)
            : item.relativePath,
          line: duplicateGuid ? Option.some(1) : Option.none(),
          sourceRef: Option.none(),
        },
      })
    }
    return diagnostics
  }

  private static missingSignatures(analysis: CallGraph): readonly WorkspaceLintDiagnostic[] {
    return analysis.unresolved.flatMap(
      (item: UnresolvedCall): readonly WorkspaceLintDiagnostic[] => {
        if (
          item.reason !== CallDiagnosticKind.UnknownPlatform ||
          (item.call.kind !== CallKind.Function && item.call.kind !== CallKind.VariableFunction)
        )
          return []
        const { relativePath, line, sourceRef }: typeof item.location = item.location
        return [
          {
            ruleId: 'LINT-LINT-ERROR',
            severity: LintSeverity.Error,
            message: '内置方法签名未登记: ' + item.call.functionName,
            methodKey: Option.some(item.from),
            location: { sourceRelativePath: relativePath, line: Option.some(line), sourceRef },
          },
        ]
      },
    )
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private static globalClashes(snapshot: EntityLintSnapshot): readonly WorkspaceLintDiagnostic[] {
    const { analysis, platform }: EntityLintSnapshot = snapshot
    const eventParameters: ReadonlySet<string> = new Set(
      platform.events.flatMap((event: PlatformEvent): readonly string[] =>
        event.parameters.map((parameter: ScriptParameter): string => parameter.name),
      ),
    )
    const methods: ReadonlyMap<string, readonly SymbolMethod[]> = Map.groupBy(
      analysis.table.methods,
      (method: SymbolMethod): string => method.deviceKey,
    )
    const diagnostics: WorkspaceLintDiagnostic[] = []
    for (const device of analysis.table.devices) {
      if (Option.isNone(device.variables)) continue
      const names: ReadonlySet<string> = new Set(
        Option.toArray(Option.fromUndefinedOr(methods.get(device.id)))
          .flat()
          .map((method: SymbolMethod): string => method.bindingName),
      )
      const location: LintLocation = {
        sourceRelativePath: LogicalEntityPaths.deviceVariables(device.primaryRelativePath),
        line: Option.none(),
        sourceRef: Option.none(),
      }
      const globals: ReadonlySet<string> = new Set(
        device.variables.value.map((variable: LogicalVariable): string => variable.name),
      )
      for (const name of globals) {
        if (names.has(name))
          diagnostics.push({
            ruleId: 'LINT-GLOBAL-CLASH-SCRIPT-NAME',
            severity: LintSeverity.Warning,
            message: '全局变量与本零件脚本同名: ' + name,
            methodKey: Option.none(),
            location,
          })
        if (eventParameters.has(name))
          diagnostics.push({
            ruleId: 'LINT-GLOBAL-CLASH-BUILTIN-PARAM',
            severity: LintSeverity.Error,
            message: '全局变量与内置事件参数同名: ' + name,
            methodKey: Option.none(),
            location,
          })
      }
    }
    return diagnostics
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private static duplicateLogicNames(analysis: CallGraph): readonly WorkspaceLintDiagnostic[] {
    const diagnostics: WorkspaceLintDiagnostic[] = []
    const names: ReadonlyMap<string, readonly LogicalDevice[]> = Map.groupBy(
      analysis.table.devices.filter((device: LogicalDevice): boolean =>
        Option.exists(device.fields.logicName, (name: string): boolean => name !== ''),
      ),
      (device: LogicalDevice): string =>
        JSON.stringify([device.parentEntityId, Option.getOrThrow(device.fields.logicName)]),
    )
    for (const devices of names.values()) {
      if (devices.length < 2) continue
      for (const device of devices)
        diagnostics.push({
          ruleId: 'LINT-STRUCT-DEVICE-LOGICNAME-DUPLICATE',
          severity: LintSeverity.Warning,
          message: '载体内零件逻辑别名重复: ' + Option.getOrThrow(device.fields.logicName),
          methodKey: Option.none(),
          location: {
            sourceRelativePath: LogicalEntityPaths.deviceMetadata(device.primaryRelativePath),
            line: Option.none(),
            sourceRef: Option.none(),
          },
        })
    }
    return diagnostics
  }

  private static eventGroups(snapshot: EntityLintSnapshot): readonly WorkspaceLintDiagnostic[] {
    const events: ReadonlySet<string> = new Set(
      snapshot.platform.events.map((event: PlatformEvent): string => event.name),
    )
    const groups: readonly LogicalScriptGroup[] = snapshot.entities.entities.flatMap(
      (entity: LogicalEntity): readonly LogicalScriptGroup[] =>
        entity instanceof LogicalScriptGroup && Option.isSome(entity.eventName) ? [entity] : [],
    )
    const groupsByDevice: ReadonlyMap<string, readonly LogicalScriptGroup[]> = Map.groupBy(
      groups,
      (group: LogicalScriptGroup): string => group.parentEntityId,
    )
    const diagnostics: WorkspaceLintDiagnostic[] = []
    for (const device of snapshot.devices) {
      const configured: readonly LogicalScriptGroup[] = Option.toArray(
        Option.fromUndefinedOr(groupsByDevice.get(device.declaration.id)),
      ).flat()
      const core: SemanticDevice['conversionBasis']['identity']['internalCore'] =
        device.conversionBasis.identity.internalCore
      const target: Option.Option<SemanticDevice> = Option.flatMap(
        core,
        (identity: Option.Option.Value<typeof core>): Option.Option<SemanticDevice> =>
          Option.fromUndefinedOr(
            snapshot.devices.find(
              (candidate: SemanticDevice): boolean =>
                candidate.declaration.parentEntityId === identity.scope &&
                String(candidate.declaration.deviceId) === identity.id,
            ),
          ),
      )
      for (const group of configured) {
        const name: string = Option.getOrThrow(group.eventName)
        const location: LintLocation = {
          sourceRelativePath: group.listRelativePath,
          line: Option.some(1),
          sourceRef: Option.none(),
        }
        const signature: Option.Option<PlatformEvent> = Option.fromUndefinedOr(
          device.conversionBasis.events.find(
            (event: PlatformEvent): boolean => event.name === name,
          ),
        )
        if (Option.isSome(signature) && Option.isSome(target))
          diagnostics.push(
            ...DiagnosticsService.injectedEvents(
              target.value,
              signature.value,
              groupsByDevice,
              group,
              location,
            ),
          )
        if (Option.isNone(signature))
          diagnostics.push(DiagnosticsService.unregisteredEvent(events.has(name), name, location))
      }
    }
    return diagnostics
  }

  private static unregisteredEvent(
    registered: boolean,
    name: string,
    location: LintLocation,
  ): WorkspaceLintDiagnostic {
    return {
      ruleId: registered ? 'LINT-EVENT-DEVICE-MISMATCH' : 'LINT-LINT-ERROR',
      severity: LintSeverity.Error,
      message: registered ? '该零件类型不允许使用事件: ' + name : '事件签名未注册: ' + name,
      methodKey: Option.none(),
      location,
    }
  }

  private static injectedEvents(
    target: SemanticDevice,
    event: PlatformEvent,
    groupsByDevice: ReadonlyMap<string, readonly LogicalScriptGroup[]>,
    group: LogicalScriptGroup,
    location: LintLocation,
  ): readonly WorkspaceLintDiagnostic[] {
    const coreEvents: ReadonlySet<string> = new Set(
      target.conversionBasis.events
        .filter(
          (coreEvent: PlatformEvent): boolean =>
            coreEvent.registrationName === event.registrationName,
        )
        .map((event: PlatformEvent): string => event.name),
    )
    const coreGroups: readonly LogicalScriptGroup[] = Option.toArray(
      Option.fromUndefinedOr(groupsByDevice.get(target.declaration.id)),
    ).flat()
    const coreNames: ReadonlySet<string> = new Set(
      coreGroups.flatMap((candidate: LogicalScriptGroup): readonly string[] =>
        Option.exists(candidate.eventName, (event: string): boolean => coreEvents.has(event))
          ? candidate.entries.map((entry: LogicalScriptEntry): string => entry.name)
          : [],
      ),
    )
    const diagnostics: WorkspaceLintDiagnostic[] = []
    for (const [index, entry] of group.entries.entries())
      if (coreNames.has(entry.name))
        diagnostics.push({
          ruleId: 'LINT-BIRTH-BUILDING-EVENT-CLASH-CORE',
          severity: LintSeverity.Warning,
          message: '产生器事件 ' + event.name + ' 与目标机械核心的事件脚本同名: ' + entry.name,
          methodKey: Option.some(group.methodKey(index)),
          location,
        })
    return diagnostics
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private static deviceText(snapshot: EntityLintSnapshot): readonly WorkspaceLintDiagnostic[] {
    const diagnostics: WorkspaceLintDiagnostic[] = []
    for (const device of snapshot.analysis.table.devices) {
      const inputs: (readonly [string, string, string])[] = []
      for (const name of Option.toArray(device.fields.logicName))
        inputs.push([device.deviceJsonRelativePath, '零件逻辑名', name])
      const variablesRelativePath: string = LogicalEntityPaths.deviceVariables(
        device.primaryRelativePath,
      )
      for (const variable of Option.toArray(device.variables).flat()) {
        inputs.push([variablesRelativePath, '全局变量名', variable.name])
        diagnostics.push(
          ...Option.toArray(DiagnosticsService.globalName(variable.name, variablesRelativePath)),
        )
        for (const comment of Option.toArray(variable.comment))
          inputs.push([variablesRelativePath, '全局变量注释', comment])
      }
      for (const [sourceRelativePath, scope, text] of inputs)
        diagnostics.push(...DiagnosticsService.textDiagnostics(sourceRelativePath, scope, text))
    }
    return diagnostics
  }

  private static globalName(
    name: string,
    sourceRelativePath: string,
  ): Option.Option<WorkspaceLintDiagnostic> {
    const reserved: boolean = BescriptNames.isReservedName(name)
    if (!reserved && !name.includes("'")) return Option.none()
    return Option.some({
      ruleId: reserved ? 'LINT-NAME-KEYWORD' : 'LINT-NAME-APOSTROPHE',
      severity: reserved ? LintSeverity.Error : LintSeverity.Info,
      message:
        (reserved ? '全局变量名使用了脚本关键字: ' : "全局变量名包含分组符号 '，建议使用 _: ") +
        name,
      methodKey: Option.none(),
      location: {
        sourceRelativePath,
        line: Option.some(1),
        sourceRef: Option.none(),
      },
    })
  }

  private static textDiagnostics(
    sourceRelativePath: string,
    scope: string,
    text: string,
  ): readonly WorkspaceLintDiagnostic[] {
    const issues: WorkspaceLintDiagnostic[] = []
    for (const { offset, message } of TextLint.unsupported(text, scope))
      issues.push({
        ruleId: 'LINT-TEXT-UNSUPPORTED-CHARACTER',
        severity: LintSeverity.Error,
        message,
        methodKey: Option.none(),
        location: {
          sourceRelativePath,
          line: Option.some(offset + 1),
          sourceRef: Option.none(),
        },
      })
    return issues
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private static unusedGlobals(snapshot: EntityLintSnapshot): readonly WorkspaceLintDiagnostic[] {
    const methods: ReadonlyMap<string, readonly SymbolMethod[]> = Map.groupBy(
      snapshot.analysis.table.methods,
      (method: SymbolMethod): string => method.deviceKey,
    )
    const diagnostics: WorkspaceLintDiagnostic[] = []
    for (const device of snapshot.devices) {
      if (device.context.globalVariables.length === 0) continue
      const bound: readonly SymbolMethod[] = Option.toArray(
        Option.fromUndefinedOr(methods.get(device.declaration.id)),
      ).flat()
      if (bound.some((method: SymbolMethod): boolean => Option.isNone(method.analysis))) continue
      const reads: ReadonlySet<string> = DiagnosticsService.globalReads(bound)
      for (const variable of device.context.globalVariables) {
        if (reads.has(variable.name)) continue
        diagnostics.push({
          ruleId: 'LINT-VAR-UNUSED',
          severity: LintSeverity.Warning,
          message: '全局变量未被读取: ' + variable.name,
          methodKey: Option.none(),
          location: {
            sourceRelativePath: LogicalEntityPaths.deviceVariables(
              device.declaration.primaryRelativePath,
            ),
            line: Option.none(),
            sourceRef: Option.none(),
          },
        })
      }
    }
    return diagnostics
  }

  private static globalReads(methods: readonly SymbolMethod[]): ReadonlySet<string> {
    const reads: Set<string> = new Set()
    for (const method of methods) {
      const { ast }: MethodAnalysis = Option.getOrThrow(method.analysis)
      if (ast.header.skip) continue
      const parameters: ReadonlySet<string> = new Set(
        ast.header.parameters.map((parameter: ScriptParameter): string => parameter.name),
      )
      for (const name of LocalAstCalls.readVariables(ast.nodes))
        if (!parameters.has(name)) reads.add(name)
    }
    return reads
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private static unlistedScripts(snapshot: EntityLintSnapshot): readonly WorkspaceLintDiagnostic[] {
    const diagnostics: WorkspaceLintDiagnostic[] = []
    for (const group of snapshot.entities.entities) {
      if (!(group instanceof LogicalScriptGroup)) continue
      const location: LintLocation = {
        sourceRelativePath: group.listRelativePath,
        line: Option.some(1),
        sourceRef: Option.none(),
      }
      for (const item of snapshot.entities.children(group)) {
        if (
          !(item instanceof LogicalRawFile) ||
          !LogicalEntityPaths.isCode(item.primaryRelativePath)
        )
          continue
        diagnostics.push({
          ruleId: 'LINT-STRUCT-SCRIPT-ORPHAN',
          severity: LintSeverity.Warning,
          message: '脚本文件未登记在清单中: ' + item.primaryRelativePath,
          methodKey: Option.none(),
          location,
        })
      }
    }
    return diagnostics
  }

  private static missingScripts(snapshot: EntityLintSnapshot): readonly WorkspaceLintDiagnostic[] {
    return snapshot.analysis.table.diagnostics
      .filter((missing: SymbolDiagnostic): boolean => missing.candidates.length === 0)
      .map(
        /**
         * @throws {QuillKitException} 工作区失败。
         */
        (missing: SymbolDiagnostic): WorkspaceLintDiagnostic => {
          const { groupId, bindingName }: SymbolMethod = Option.getOrThrow(
            Option.fromUndefinedOr(snapshot.analysis.table.methodsByKey.get(missing.key)),
          )
          const group: LogicalScriptGroup = snapshot.entities
            .entity(groupId)
            .require(LogicalScriptGroup)
          return {
            ruleId: 'LINT-STRUCT-SCRIPT-ORPHAN',
            severity: LintSeverity.Warning,
            message: '脚本清单条目缺少源码: ' + bindingName,
            methodKey: Option.some(missing.key),
            location: {
              sourceRelativePath: group.listRelativePath,
              line: Option.some(1),
              sourceRef: Option.none(),
            },
          }
        },
      )
  }

  private static inspectCanvas(document: CanvasDocument): InspectedCanvas {
    return {
      document,
      layout: Result.try({
        try: (): ReturnType<typeof CanvasRenderer.layout> =>
          CanvasRenderer.layout({ document, viewport: CanvasRenderer.textInspectionViewport }),
        catch: WorkspaceFailure.from,
      }),
    }
  }

  private canvasWarnings(
    snapshot: EntityLintSnapshot,
    inline: ReadonlyMap<string, readonly InlineCanvas[]>,
  ): readonly WorkspaceLintDiagnostic[] {
    const session: StaticWorkspaceResources['textInspection'] = this.textInspection
    const resourceGuids: ReadonlySet<string> = DiagnosticsService.resourceGuids(snapshot)
    const paths: Set<string> = new Set()
    const inspect: (
      canvas: InspectedCanvas,
      location: LintLocation,
      methodKey: Option.Option<string>,
      reportLayout: boolean,
    ) => readonly WorkspaceLintDiagnostic[] = (
      { document, layout }: InspectedCanvas,
      location: LintLocation,
      methodKey: Option.Option<string>,
      reportLayout: boolean,
    ): readonly WorkspaceLintDiagnostic[] => {
      for (const path of CanvasLint.paths(document)) paths.add(path)
      const diagnostics: WorkspaceLintDiagnostic[] = []
      for (const { offset, message } of CanvasLint.unsupportedText(document))
        diagnostics.push({
          ruleId: 'LINT-TEXT-UNSUPPORTED-CHARACTER',
          severity: LintSeverity.Error,
          message,
          methodKey,
          location: {
            ...location,
            line: Option.map(location.line, (line: number): number => line + offset),
          },
        })
      if (Result.isFailure(layout)) {
        if (reportLayout)
          diagnostics.push({
            ruleId: 'LINT-STRUCT-CANVAS-MALFORMED',
            severity: LintSeverity.Error,
            message: 'Canvas 布局错误: ' + String(layout.failure),
            methodKey,
            location,
          })
        return diagnostics
      }
      if (Option.isNone(session)) return diagnostics
      for (const diagnostic of CanvasRenderer.inspectLayoutText(layout.success, session.value))
        diagnostics.push({
          ruleId: diagnostic.code,
          severity: LintSeverity.Warning,
          message: diagnostic.message,
          methodKey,
          location,
        })
      return diagnostics
    }
    const diagnostics: WorkspaceLintDiagnostic[] = []
    const canvases: readonly LogicalGuidAsset[] = snapshot.entities.entities
      .flatMap((item: LogicalEntity): readonly LogicalGuidAsset[] =>
        item instanceof LogicalGuidAsset ? [item] : [],
      )
      .filter((entity: LogicalEntity): boolean => entity.kind === LogicalEntityKind.Canvas)
    for (const entity of canvases) {
      const parsed: Result.Result<CanvasEntity, Error> = this.entities.canvasSourceResult(
        snapshot.entities,
        entity,
      )

      if (Result.isFailure(parsed)) {
        diagnostics.push({
          ruleId: 'LINT-STRUCT-CANVAS-MALFORMED',
          severity: LintSeverity.Error,
          message: 'Canvas 结构错误: ' + parsed.failure.message,
          methodKey: Option.none(),
          location: {
            sourceRelativePath: entity.primaryRelativePath,
            line: Option.some(1),
            sourceRef: Option.none(),
          },
        })
        continue
      }
      const canvas: CanvasEntity = parsed.success
      const location: LintLocation = {
        sourceRelativePath: canvas.sourceRelativePath,
        line: Option.some(1),
        sourceRef: Option.none(),
      }
      diagnostics.push(
        ...DiagnosticsService.missingResources(canvas.document, resourceGuids, location).map(
          (item: Omit<LintDiagnostic, 'methodKey'>): WorkspaceLintDiagnostic => ({
            ...item,
            methodKey: Option.none(),
          }),
        ),
        ...inspect(
          DiagnosticsService.inspectCanvas(canvas.document),
          location,
          Option.none(),
          true,
        ),
      )
    }

    const seen: Set<readonly InlineCanvas[]> = new Set()
    for (const [methodKey, canvases] of inline) {
      if (seen.has(canvases)) continue
      seen.add(canvases)
      for (const { parsed, location } of canvases)
        if (Result.isSuccess(parsed))
          diagnostics.push(...inspect(parsed.success, location, Option.some(methodKey), false))
    }
    for (const method of snapshot.analysis.table.methods)
      for (const item of CanvasLint.missingPaths(method, paths))
        diagnostics.push({ ...item, methodKey: Option.some(item.methodKey) })
    return diagnostics
  }

  private static inlineCanvases(
    methods: readonly SymbolMethod[],
  ): ReadonlyMap<string, readonly InlineCanvas[]> {
    const bySource: Map<string, readonly InlineCanvas[]> = new Map()
    const byMethod: Map<string, readonly InlineCanvas[]> = new Map()
    for (const method of methods) {
      if (Option.isNone(method.analysis) || method.analysis.value.ast.header.skip) continue
      const source: MethodAnalysis = method.analysis.value
      if (!bySource.has(source.sourceRelativePath))
        bySource.set(source.sourceRelativePath, DiagnosticsService.readCanvases(source))
      byMethod.set(
        method.key,
        Option.getOrThrow(Option.fromUndefinedOr(bySource.get(source.sourceRelativePath))),
      )
    }
    return byMethod
  }

  private static readCanvases(analysis: MethodAnalysis): readonly InlineCanvas[] {
    const result: InlineCanvas[] = []
    for (const { node, argument } of LocalAstCalls.canvasArguments(analysis.ast.nodes)) {
      if (node.disabled || argument.variable || !CanvasConverter.isInline(argument.decodedText))
        continue
      result.push({
        parsed: Result.try({
          /**
           * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} 内联 Canvas 无法解析。
           */
          try: (): InspectedCanvas =>
            DiagnosticsService.inspectCanvas(CanvasConverter.fromInline(argument.decodedText)),
          catch: WorkspaceFailure.from,
        }),
        location: {
          sourceRelativePath: analysis.sourceRelativePath,
          line: Option.some(node.line),
          sourceRef: node.sourceRef,
        },
      })
    }
    return result
  }

  private static resourceGuids(snapshot: EntityLintSnapshot): ReadonlySet<string> {
    const guids: Set<string> = new Set()
    for (const entity of snapshot.entities.entities)
      if (entity instanceof LogicalGuidAsset && entity.kind === LogicalEntityKind.Resource)
        guids.add(entity.guid)
    return guids
  }

  private static missingResources(
    document: CanvasDocument,
    guids: ReadonlySet<string>,
    location: LintLocation,
  ): readonly Omit<LintDiagnostic, 'methodKey'>[] {
    return document
      .resourceGuids()
      .flatMap((guid: string): readonly Omit<LintDiagnostic, 'methodKey'>[] =>
        guids.has(guid)
          ? []
          : [
              {
                ruleId: 'LINT-CANVAS-RESOURCE-GUID-MISSING',
                severity: LintSeverity.Warning,
                message: 'Canvas 资源 GUID 未命中: ' + guid,
                location,
              },
            ],
      )
  }

  public evaluateSnapshot(
    snapshot: EntityLintSnapshot,
    entityIds: ReadonlySet<string>,
  ): DiagnosticResult {
    const selected: readonly SymbolMethod[] = snapshot.analysis.table.methods.filter(
      (method: SymbolMethod): boolean => entityIds.has(method.deviceKey),
    )
    return this.evaluateMethods(snapshot, selected, DiagnosticsService.inlineCanvases(selected))
  }

  private evaluateMethods(
    snapshot: EntityLintSnapshot,
    selected: readonly SymbolMethod[],
    inline: ReadonlyMap<string, readonly InlineCanvas[]>,
  ): DiagnosticResult {
    const { analysis, baseline }: EntityLintSnapshot = snapshot
    const methodKeys: ReadonlySet<string> = new Set(
      selected.map((method: SymbolMethod): string => method.key),
    )
    const devices: ReadonlyMap<string, SemanticDevice> = new Map(
      snapshot.devices.map((device: SemanticDevice): [string, SemanticDevice] => [
        device.declaration.id,
        device,
      ]),
    )
    const resourceGuids: ReadonlySet<string> = DiagnosticsService.resourceGuids(snapshot)
    const canvasDiagnostics: LintDiagnostic[] = []
    const resourceFilenames: ReadonlySet<string> = new Set(
      snapshot.entities.entities.flatMap((entity: LogicalEntity): readonly string[] =>
        entity instanceof LogicalGuidAsset && entity.kind === LogicalEntityKind.Resource
          ? [posix.basename(entity.primaryRelativePath)]
          : [],
      ),
    )
    const bases: Map<string, ConversionBasis> = new Map()
    const collidableDevices: ReadonlySet<string> = new Set(
      snapshot.devices
        .filter((device: SemanticDevice): boolean => device.conversionBasis.identity.collidable)
        .map((device: SemanticDevice): string => device.declaration.id),
    )
    const scriptDiagnostics: readonly LintDiagnostic[] = selected.flatMap(
      /**
       * @throws {QuillKitException} 工作区失败。
       */
      (method: SymbolMethod): readonly LintDiagnostic[] => {
        if (Option.isNone(method.analysis) || method.analysis.value.ast.header.skip) return []
        for (const { parsed, location } of Option.getOrThrow(
          Option.fromUndefinedOr(inline.get(method.key)),
        )) {
          if (Result.isFailure(parsed)) {
            canvasDiagnostics.push({
              ruleId: 'LINT-STRUCT-CANVAS-MALFORMED',
              severity: LintSeverity.Error,
              message: '内联 Canvas 结构错误: ' + String(parsed.failure),
              methodKey: method.key,
              location,
            })
            continue
          }
          const { layout, document }: InspectedCanvas = parsed.success
          if (Result.isFailure(layout))
            canvasDiagnostics.push({
              ruleId: 'LINT-STRUCT-CANVAS-MALFORMED',
              severity: LintSeverity.Error,
              message: 'Canvas 布局错误: ' + String(layout.failure),
              methodKey: method.key,
              location,
            })
          for (const item of DiagnosticsService.missingResources(document, resourceGuids, location))
            canvasDiagnostics.push({ ...item, methodKey: method.key })
        }
        const device: SemanticDevice = Option.getOrThrow(
          Option.fromUndefinedOr(devices.get(method.deviceKey)),
        )
        let basis: Option.Option<ConversionBasis> = Option.fromUndefinedOr(
          bases.get(method.deviceKey),
        )
        if (Option.isNone(basis)) {
          const created: ConversionBasis = ConversionBasis.create(device.conversionBasis)
          bases.set(method.deviceKey, created)
          basis = Option.some(created)
        }
        return ScriptLint.inspect({
          methodKey: method.key,
          ast: method.analysis.value.ast,
          context: device.context,
          analysis,
          basis: Option.getOrThrow(basis),
          collidableDevices,
          resourceFilenames,
        })
      },
    )
    return {
      baseline,
      analysis,
      scriptDiagnostics,
      diagnostics: [
        ...scriptDiagnostics,
        ...canvasDiagnostics,
        ...CallGraphLint.inspect(analysis).filter((item: LintDiagnostic): boolean =>
          methodKeys.has(item.methodKey),
        ),
      ],
    }
  }
}
