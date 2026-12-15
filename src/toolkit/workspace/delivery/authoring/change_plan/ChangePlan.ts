import { ScriptOrigin } from '../../../../project/LogicalEntities.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { FileText } from '../../../../foundation/text/FileText.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import { EntityBaseline } from '../../../../project/LogicalEntities.ts'
import { posix } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { Option } from 'effect'
import { CanvasConverter, CanvasLegacyPositions } from '../../../../canvas/CanvasConverter.ts'
import {
  CreateFileEntity,
  CreateScriptGroup,
  DeleteEntity,
  LogicalGuidAsset,
  LogicalInlineScript,
  LogicalDevice,
  LogicalScriptGroup,
  UpdateBytes,
  UpdateImageSlice,
  UpdateDeviceFields,
  UpdateScript,
  UpdateScriptList,
  UpdateVariables,
  LogicalEntity,
  type LogicalEntityOperation,
  type LogicalEntitySnapshot,
  type LogicalScriptEntry,
  type LogicalVariable,
} from '../../../../project/LogicalEntities.ts'
import type { CallEdge, CallGraph } from '../../../../script/analysis/CallGraph.ts'
import type { MethodAnalysis, SymbolMethod } from '../../../../script/analysis/SymbolTable.ts'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import {
  ScriptListSchema,
  type ScriptEntry,
} from '../../../../script/language/format/device_context/ScriptList.ts'
import { BescriptWriter } from '../../../../script/language/format/conversion/BescriptConverter.ts'
import type { LocalAst } from '../../../../script/language/format/local_ast/LocalAst.ts'
import type { CanvasEntity } from '../../../state/entities/formats/CanvasEntity.ts'
import type { DeviceEntity } from '../../../state/entities/formats/DeviceEntity.ts'
import type { ScriptEntity } from '../../../state/entities/formats/ScriptEntity.ts'
import type { FileReference } from '../../../../project/FileEntities.ts'
import type { EncodedEntityFile } from '../../../state/entities/formats/FormatEntity.ts'
import {
  ReorderDeviceRequest,
  RenameRefactorRequest,
  WorkspaceRefactorRequest,
  type DeviceOrder,
  type RefactorActions,
  type PreparedCanvasAction,
  type ScriptGroupOrder,
  type SymbolRename,
  type VariableOrder,
  RenameScope,
} from './RefactorRequest.ts'
import { VariableRefactor } from './VariableRefactor.ts'
import { ScriptRefactor } from './ScriptRefactor.ts'
import { CanvasRefactor } from './CanvasRefactor.ts'
import { LogicalEntityId, LogicalEntityKind } from '../../../../project/LogicalEntities.ts'

/** @anchor change-plan-contract */
abstract class ChangePlanCommand {
  declare private readonly nominal: never
}

interface ChangePlanRequest {
  readonly device: DeviceChangePlanRequest
  readonly canvas: CanvasChangePlanRequest
  readonly script: ScriptChangePlanRequest
  readonly operation: OperationChangePlanRequest
  readonly refactor: RefactorChangePlanRequest
}

/** @anchor change-plan-contract */
export class DeviceChangePlanRequest extends ChangePlanCommand {
  declare private readonly deviceNominal: never

  /** @anchor change-plan-contract */
  public constructor(
    public readonly original: DeviceEntity,
    public readonly updated: DeviceEntity,
  ) {
    super()
  }
}

/** @anchor change-plan-contract */
export class CanvasChangePlanRequest extends ChangePlanCommand {
  declare private readonly canvasNominal: never

  /** @anchor change-plan-contract */
  public constructor(
    public readonly original: CanvasEntity,
    public readonly updated: CanvasEntity,
  ) {
    super()
  }
}

/** @anchor change-plan-contract */
export class ScriptChangePlanRequest extends ChangePlanCommand {
  declare private readonly scriptNominal: never

  /** @anchor change-plan-contract */
  public constructor(
    public readonly original: ScriptEntity,
    public readonly updated: ScriptEntity,
  ) {
    super()
  }
}

/** @anchor change-plan-contract */
export class OperationChangePlanRequest extends ChangePlanCommand {
  declare private readonly operationNominal: never

  /** @anchor change-plan-contract */
  public constructor(public readonly operation: LogicalEntityOperation) {
    super()
  }
}

/** @anchor change-plan-contract */
export interface ChangePlanInput {
  readonly snapshot: LogicalEntitySnapshot
  readonly baseline: EntityReadBaseline
  readonly analysis: CallGraph
  readonly request: ChangePlanRequest[keyof ChangePlanRequest]
}

/** @anchor change-plan-contract */
export class RefactorChangePlanRequest extends ChangePlanCommand {
  declare private readonly refactorNominal: never

  /** @anchor change-plan-contract */
  public constructor(
    public readonly intent: ReorderDeviceRequest | RenameRefactorRequest | WorkspaceRefactorRequest,
  ) {
    super()
  }
}

/** @anchor change-plan-contract */
interface ChangePlanDiagnostic {
  readonly subjectId: string
  readonly message: string
}

/** @anchor change-plan-contract */
export interface ChangePlanResult {
  readonly operations: readonly LogicalEntityOperation[]
  readonly diagnostics: readonly ChangePlanDiagnostic[]
  readonly baseline: EntityReadBaseline
}

/** @anchor change-plan-contract */
export class ChangePlan {
  private constructor() {}

  /**
   * @anchor change-plan-contract
   * @throws {Failure<string, object>} 变更主体、引用或路径无效。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 图片 GUID 指向多个实体。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static plan(input: ChangePlanInput): ChangePlanResult {
    if (input.request instanceof DeviceChangePlanRequest)
      return ChangePlan.device(input, input.request)
    if (input.request instanceof CanvasChangePlanRequest)
      return ChangePlan.canvas(input.snapshot, input.baseline, input.request)
    if (input.request instanceof ScriptChangePlanRequest)
      return ChangePlan.script(input, input.request)
    if (input.request instanceof OperationChangePlanRequest) {
      input.snapshot.entity(input.request.operation.subjectId)
      return { operations: [input.request.operation], baseline: input.baseline, diagnostics: [] }
    }
    const request: RefactorChangePlanRequest['intent'] = input.request.intent
    if (request instanceof ReorderDeviceRequest) return ChangePlan.reorder(input, request)
    if (request instanceof RenameRefactorRequest)
      return {
        operations: ChangePlan.rename(input, request),
        baseline: input.baseline,
        diagnostics: [],
      }
    return {
      operations: ChangePlan.workspace(input, request),
      baseline: ChangePlan.withDependencies(
        input.baseline,
        [
          ...Option.toArray(request.originalScript),
          ...Option.toArray(request.canvas),
          ...request.referenceScripts,
          ...request.referenceCanvases,
        ].map(({ baseline }: Pick<ScriptEntity, 'baseline'>): EntityReadBaseline => baseline),
      ),
      diagnostics: [],
    }
  }

  /**
   * @throws {import('../../../../project/LogicalEntities.ts').BaselineConflict<{}>} 依赖文件或目录修订冲突。
   */
  private static withDependencies(
    baseline: EntityReadBaseline,
    dependencies: readonly EntityReadBaseline[],
  ): EntityReadBaseline {
    return {
      files: EntityBaseline.merge(
        [baseline, ...dependencies].flatMap(
          (entry: EntityReadBaseline): EntityReadBaseline['files'] => entry.files,
        ),
        (file: EntityReadBaseline['files'][number]): string => file.relativePath,
      ),
      directories: EntityBaseline.merge(
        [baseline, ...dependencies].flatMap(
          (entry: EntityReadBaseline): EntityReadBaseline['directories'] => entry.directories,
        ),
        (directory: EntityReadBaseline['directories'][number]): string => directory.relativePath,
      ),
      fixedInputs: EntityBaseline.merge(
        [baseline, ...dependencies].flatMap(
          (entry: EntityReadBaseline): EntityReadBaseline['fixedInputs'] => entry.fixedInputs,
        ),
        (input: EntityReadBaseline['fixedInputs'][number]): string => input.name,
      ),
    }
  }

  /**
   * @throws {Failure<string, object>} 改名主体、绑定或脚本无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static rename(
    { snapshot, analysis }: ChangePlanInput,
    request: RenameRefactorRequest,
  ): readonly LogicalEntityOperation[] {
    if (request.scope === RenameScope.LocalVariable) {
      const script: LogicalEntity = snapshot.entity(request.subjectId)
      if (
        script.kind !== LogicalEntityKind.InlineScript &&
        script.kind !== LogicalEntityKind.CodeRepositoryScript
      )
        throw new Failure('change-plan', '局部变量改名目标必须是脚本: ' + request.subjectId, {
          subjectId: request.subjectId,
        })
      return VariableRefactor.plan(snapshot, analysis, {
        kind: 'rename-local-variable',
        scriptRelativePath: script.primaryRelativePath,
        renames: request.renames,
      })
    }
    if (request.scope === RenameScope.GlobalVariable) {
      const device: LogicalDevice = snapshot.entity(request.subjectId).require(LogicalDevice)
      return VariableRefactor.plan(snapshot, analysis, {
        kind: 'rename-global-variable',
        deviceRelativePath: device.primaryRelativePath,
        renames: request.renames,
      })
    }
    const binding: SymbolMethod = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        analysis.table.methods.find(
          (method: SymbolMethod): boolean => method.key === request.subjectId,
        ),
      ),
      (): Error =>
        new Failure('change-plan', '脚本改名目标不是当前方法绑定: ' + request.subjectId, {
          subjectId: request.subjectId,
        }),
    )
    const rename: SymbolRename = Option.getOrThrowWith(
      Option.fromUndefinedOr(request.renames[0]),
      (): Error => new Failure('change-plan', '脚本改名需要一组旧名称和新名称', {}),
    )
    if (request.renames.length !== 1 || rename.oldName !== binding.bindingName)
      throw new Failure('change-plan', '脚本改名必须指定所选绑定的原名称: ' + binding.bindingName, {
        bindingName: binding.bindingName,
      })
    const source: MethodAnalysis = Option.getOrThrowWith(
      binding.analysis,
      (): Error =>
        new Failure('change-plan', '脚本绑定缺少分析来源: ' + binding.bindingName, {
          bindingName: binding.bindingName,
        }),
    )
    return ScriptRefactor.plan(
      snapshot,
      analysis,
      rename.newName,
      { id: source.sourceKey, ast: source.ast },
      Option.some(binding),
    )
  }

  /**
   * @throws {Failure<string, object>} 脚本身份或正文来源无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static script(
    input: ChangePlanInput,
    { original, updated }: ScriptChangePlanRequest,
  ): ChangePlanResult {
    const subject: LogicalEntity = input.snapshot.entity(original.id)
    if (
      !(
        subject instanceof LogicalInlineScript ||
        (subject instanceof LogicalGuidAsset &&
          subject.kind === LogicalEntityKind.CodeRepositoryScript)
      ) ||
      subject.primaryRelativePath !== original.sourceRelativePath ||
      subject.id !== updated.id ||
      subject.primaryRelativePath !== updated.sourceRelativePath ||
      original.ast.header.name !== updated.ast.header.name ||
      !isDeepStrictEqual(original.ast.header.guid, updated.ast.header.guid)
    )
      throw new Failure('change-plan', '脚本身份不一致', {
        entityId: original.id,
        updatedEntityId: updated.id,
      })

    const baseline: EntityReadBaseline = ChangePlan.withDependencies(input.baseline, [
      original.baseline,
    ])
    const source: FileReference = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        original.originals.find(
          (file: FileReference): boolean => file.fileRelativePath === subject.primaryRelativePath,
        ),
      ),
      (): Error =>
        new Failure('change-plan', '脚本实体缺少正文来源: ' + subject.primaryRelativePath, {
          primaryRelativePath: subject.primaryRelativePath,
        }),
    )
    const text: string = BescriptWriter.serialize(updated.ast)
    const operations: readonly UpdateScript[] = source.matches(FileText.encode(text))
      ? []
      : [new UpdateScript(subject.id, text)]
    return { operations, baseline, diagnostics: [] }
  }

  /**
   * @throws {Failure<string, object>} 工作区重构目标、引用或路径无效。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 图片 GUID 指向多个实体。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static workspace(
    { snapshot, analysis }: ChangePlanInput,
    request: WorkspaceRefactorRequest,
  ): readonly LogicalEntityOperation[] {
    const { action, createdGuid, originalScript }: WorkspaceRefactorRequest = request
    switch (action.kind) {
      case 'create-canvas':
        return ChangePlan.createCanvas(snapshot, {
          kind: action.kind,
          canvasRelativePath: action.canvasRelativePath,
          document: Option.getOrThrow(request.createdCanvas),
        })
      case 'extract-canvas':
      case 'inline-canvas':
      case 'bind-canvas':
        return CanvasRefactor.plan(snapshot, request, action)
      case 'rename-local-variable':
      case 'rename-global-variable':
      case 'promote-variable':
      case 'remove-global-variables':
        return VariableRefactor.plan(snapshot, analysis, action)
      case 'rename-script':
        return ScriptRefactor.plan(
          snapshot,
          analysis,
          action.newName,
          Option.getOrThrow(originalScript),
          Option.none(),
        )
      case 'delete-repository-script':
      case 'delete-device-script':
      case 'export-repository-script':
      case 'link-repository-script':
        break
    }
    const groups: readonly LogicalScriptGroup[] = snapshot.entities
      .filter((entity: LogicalEntity): boolean => entity instanceof LogicalScriptGroup)
      .map(
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (entity: LogicalEntity): LogicalScriptGroup => entity.require(LogicalScriptGroup),
      )
    if (action.kind === 'delete-repository-script')
      return ChangePlan.removeRepositoryScript(
        ChangePlan.repositoryScript(snapshot, action.guid),
        groups,
      )
    if (action.kind === 'link-repository-script') ChangePlan.repositoryScript(snapshot, action.guid)
    const deviceId: string = LogicalEntityId.fromPath(
      LogicalEntityKind.Device,
      WorkspacePaths.require(action.deviceRelativePath),
    )
    snapshot.entity(deviceId).require(LogicalDevice)
    const existingGroup: Option.Option<LogicalScriptGroup> = Option.fromUndefinedOr(
      groups.find(
        (entry: LogicalScriptGroup): boolean =>
          entry.parentEntityId === deviceId &&
          posix.basename(entry.primaryRelativePath) === action.groupName,
      ),
    )
    if (Option.isNone(existingGroup) && action.kind === 'link-repository-script')
      return [
        new CreateScriptGroup(
          deviceId,
          action.groupName,
          [
            {
              name: action.scriptName,
              origin: ScriptOrigin.Repository,
              guid: Option.some(action.guid),
              private: false,
              relativePath: Option.none(),
            },
          ],
          new Map(),
        ),
      ]
    const group: LogicalScriptGroup = Option.getOrThrowWith(
      existingGroup,
      (): Error =>
        new Failure('change-plan', '脚本组不存在: ' + action.groupName, {
          groupName: action.groupName,
        }),
    )
    const index: number = group.entries.findIndex(
      (entry: LogicalScriptEntry): boolean => entry.name === action.scriptName,
    )
    const entries: LogicalScriptEntry[] = [...group.entries]
    if (action.kind === 'delete-device-script')
      return ChangePlan.removeDeviceScript(analysis, deviceId, group, entries, index, action)
    if (action.kind === 'export-repository-script')
      return ChangePlan.exportRepository(
        snapshot,
        analysis,
        group,
        entries,
        index,
        action,
        createdGuid,
      )
    {
      const existing: Option.Option<LogicalScriptEntry> = Option.fromUndefinedOr(entries[index])
      if (Option.isSome(existing) && Option.contains(existing.value.guid, action.guid)) return []
      if (Option.isSome(existing) && !action.force)
        throw new Failure('change-plan', '脚本条目已存在: ' + action.scriptName, {
          scriptName: action.scriptName,
        })
      entries.splice(index < 0 ? entries.length : index, index < 0 ? 0 : 1, {
        name: action.scriptName,
        origin: ScriptOrigin.Repository,
        guid: Option.some(action.guid),
        private: Option.exists(existing, (entry: LogicalScriptEntry): boolean => entry.private),
        relativePath: Option.none(),
      })
    }
    return [new UpdateScriptList(group.id, entries)]
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static repositoryScript(snapshot: LogicalEntitySnapshot, guid: string): LogicalEntity {
    return Option.getOrThrowWith(
      Option.fromUndefinedOr(
        snapshot.query({
          kind: Option.some(LogicalEntityKind.CodeRepositoryScript),
          primaryRelativePath: Option.none(),
          guid: Option.some(guid),
          parentId: Option.none(),
        })[0],
      ),
      (): Error => new Failure('change-plan', '仓库脚本不存在: ' + guid, { guid }),
    )
  }

  /**
   * @throws {Failure<"script-still-referenced", { references: readonly string[]; }>} 仓库脚本仍被引用。
   */
  private static removeRepositoryScript(
    repository: LogicalEntity,
    groups: readonly LogicalScriptGroup[],
  ): readonly LogicalEntityOperation[] {
    const references: readonly string[] = groups.flatMap(
      /**
       * @throws {Failure<string, object>} 仓库脚本 GUID 解析失败。
       */
      (group: LogicalScriptGroup): string[] =>
        group.entries
          .filter(
            /**
             * @throws {Failure<string, object>} 仓库脚本 GUID 解析失败。
             */
            (entry: LogicalScriptEntry): boolean =>
              Option.contains(entry.guid, repository.require(LogicalGuidAsset).guid),
          )
          .map((entry: LogicalScriptEntry): string => group.primaryRelativePath + '/' + entry.name),
    )
    if (references.length > 0)
      throw new Failure('script-still-referenced', '仓库脚本仍被引用', { references })
    return [new DeleteEntity(repository.id)]
  }

  /**
   * @throws {Failure<string, object>} Canvas 目标路径或目录无效。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 图片 GUID 指向多个实体。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static createCanvas(
    snapshot: LogicalEntitySnapshot,
    action: PreparedCanvasAction,
  ): readonly LogicalEntityOperation[] {
    const canvasRelativePath: string = WorkspacePaths.require(action.canvasRelativePath)
    const parentRelativePath: string = posix.dirname(canvasRelativePath)
    const parent: LogicalEntity = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        snapshot.entities.find(
          (entity: LogicalEntity): boolean => entity.primaryRelativePath === parentRelativePath,
        ),
      ),
      (): Error =>
        new Failure('change-plan', 'Canvas 目标目录不存在: ' + parentRelativePath, {
          parentRelativePath,
        }),
    )
    const { document }: typeof action = action
    CanvasLegacyPositions.requireWritablePositions(document, Option.none())
    return [
      ...ChangePlan.imageSlices(
        snapshot,
        document.imageSliceEdits(snapshot.imageSliceReferences()),
      ),
      new CreateFileEntity(
        parent.id,
        LogicalEntityKind.Canvas,
        posix.basename(canvasRelativePath),
        CanvasConverter.toBinary(document),
      ),
    ]
  }

  /**
   * @throws {Failure<"change-plan", { scriptName: string; }>} 零件脚本不存在。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static removeDeviceScript(
    analysis: CallGraph,
    deviceId: string,
    group: LogicalScriptGroup,
    originalEntries: readonly LogicalScriptEntry[],
    index: number,
    action: RefactorActions['delete-device-script'],
  ): readonly LogicalEntityOperation[] {
    if (index < 0)
      throw new Failure('change-plan', '脚本不存在: ' + action.scriptName, {
        scriptName: action.scriptName,
      })
    const method: SymbolMethod = Option.getOrThrow(
      Option.fromUndefinedOr(
        analysis.table.methods.find(
          (binding: SymbolMethod): boolean =>
            binding.deviceKey === deviceId &&
            binding.bindingName === action.scriptName &&
            isDeepStrictEqual(binding.eventName, group.eventName),
        ),
      ),
    )
    const callers: readonly string[] = analysis.edges
      .filter((edge: CallEdge): boolean => edge.to === method.key && edge.from !== method.key)
      .map(
        (edge: CallEdge): string => edge.location.relativePath + ':' + String(edge.location.line),
      )
    if (!action.force && callers.length > 0)
      throw new Failure('script-still-called', '脚本仍被调用', { callers })
    const entries: readonly LogicalScriptEntry[] = originalEntries.toSpliced(index, 1)
    if (entries.length === 0) return [new DeleteEntity(group.id)]
    return [new UpdateScriptList(group.id, entries)]
  }

  /**
   * @throws {Failure<"change-plan", { scriptName: string; }>} 脚本不存在或已绑定仓库。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static exportRepository(
    snapshot: LogicalEntitySnapshot,
    analysis: CallGraph,
    group: LogicalScriptGroup,
    originalEntries: readonly LogicalScriptEntry[],
    index: number,
    action: RefactorActions['export-repository-script'],
    createdGuid: Option.Option<string>,
  ): readonly LogicalEntityOperation[] {
    const entry: LogicalScriptEntry = Option.getOrThrowWith(
      Option.fromUndefinedOr(originalEntries[index]),
      (): Error =>
        new Failure('change-plan', '脚本不存在: ' + action.scriptName, {
          scriptName: action.scriptName,
        }),
    )
    if (entry.origin !== ScriptOrigin.Inline)
      throw new Failure('change-plan', '脚本已经绑定到仓库: ' + action.scriptName, {
        scriptName: action.scriptName,
      })
    const scriptRelativePath: string = Option.getOrThrow(entry.relativePath)
    const ast: LocalAst = Option.getOrThrow(
      Option.fromUndefinedOr(
        analysis.table.methods.flatMap((method: SymbolMethod): LocalAst[] =>
          Option.isSome(method.analysis) &&
          method.analysis.value.sourceRelativePath === scriptRelativePath
            ? [method.analysis.value.ast]
            : [],
        )[0],
      ),
    )
    const guid: string = Option.getOrThrow(createdGuid)
    const text: string = BescriptWriter.serialize({
      ...ast,
      header: { ...ast.header, guid: Option.some(guid) },
    })
    const entries: readonly LogicalScriptEntry[] = originalEntries.with(index, {
      ...entry,
      origin: ScriptOrigin.Repository,
      guid: Option.some(guid),
      relativePath: Option.none(),
    })
    const root: LogicalEntity = Option.getOrThrow(
      Option.fromUndefinedOr(
        snapshot.entities.find(
          (entity: LogicalEntity): boolean => entity.kind === LogicalEntityKind.Root,
        ),
      ),
    )
    return [
      new CreateFileEntity(
        root.id,
        LogicalEntityKind.CodeRepositoryScript,
        LogicalEntityPaths.codeFileName(action.scriptName),
        FileText.encode(text),
        Option.some(guid),
      ),
      new UpdateScriptList(group.id, entries),
    ]
  }

  /**
   * @throws {Failure<"change-plan", {}>} 大纲必须完整、唯一地列出原有成员。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static reorder(input: ChangePlanInput, request: ReorderDeviceRequest): ChangePlanResult {
    const device: LogicalDevice = input.snapshot.entity(request.subjectId).require(LogicalDevice)
    const groups: readonly LogicalScriptGroup[] = input.snapshot.entities
      .filter(
        (entity: LogicalEntity): boolean =>
          entity instanceof LogicalScriptGroup && entity.parentEntityId === device.id,
      )
      .map(
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (entity: LogicalEntity): LogicalScriptGroup => entity.require(LogicalScriptGroup),
      )
    const variables: readonly LogicalVariable[] = Option.toArray(device.variables).flat()
    const current: DeviceOrder = {
      script_groups: groups.map((group: LogicalScriptGroup): ScriptGroupOrder => ({
        group_name: posix.basename(group.primaryRelativePath),
        ordered_names: group.entries
          .map((entry: LogicalScriptEntry): string => entry.name)
          .toSorted(),
      })),
      global_variables: variables
        .map((variable: LogicalVariable): string => variable.name)
        .toSorted()
        .map((name: string): VariableOrder => ({ name })),
    }
    const desired: DeviceOrder = Option.getOrElse(request.order, (): DeviceOrder => current)
    const orderedGroups: readonly ScriptGroupOrder[] = ChangePlan.orderByName(
      desired.script_groups,
      current.script_groups.map((group: ScriptGroupOrder): string => group.group_name),
      (group: ScriptGroupOrder): string => group.group_name,
    )
    const operations: LogicalEntityOperation[] = []
    for (const [index, group] of groups.entries()) {
      const order: ScriptGroupOrder = Option.getOrThrow(
        Option.fromUndefinedOr(orderedGroups.at(index)),
      )
      const entries: readonly LogicalScriptEntry[] = ChangePlan.orderByName(
        group.entries,
        order.ordered_names,
        (entry: LogicalScriptEntry): string => entry.name,
      )
      if (!isDeepStrictEqual(group.entries, entries))
        operations.push(new UpdateScriptList(group.id, entries))
    }
    const nextVariables: readonly LogicalVariable[] = ChangePlan.orderByName(
      variables,
      desired.global_variables.map((variable: VariableOrder): string => variable.name),
      (variable: LogicalVariable): string => variable.name,
    )
    if (!isDeepStrictEqual(variables, nextVariables))
      operations.push(new UpdateVariables(device.id, Option.some(nextVariables)))
    return { operations, baseline: input.baseline, diagnostics: [] }
  }

  /**
   * @throws {Failure<"change-plan", {}>} 大纲必须完整、唯一地列出原有成员。
   */
  private static orderByName<Entry>(
    entries: readonly Entry[],
    names: readonly string[],
    nameOf: (entry: Entry) => string,
  ): readonly Entry[] {
    const indexed: ReadonlyMap<string, Entry> = new Map(
      entries.map((entry: Entry): [string, Entry] => [nameOf(entry), entry]),
    )
    if (
      names.length !== entries.length ||
      new Set(names).size !== names.length ||
      indexed.size !== entries.length
    )
      throw new Failure('change-plan', '大纲必须完整、唯一地列出原有成员', {})
    return names.map((name: string): Entry =>
      Option.getOrThrowWith(
        Option.fromUndefinedOr(indexed.get(name)),
        (): Error => new Failure('change-plan', '大纲包含未知成员: ' + name, { name }),
      ),
    )
  }

  /**
   * @anchor change-plan-contract
   * @throws {Failure<"change-plan", { entityId: string; updatedEntityId: string; }>} Canvas 身份不一致。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 图片 GUID 指向多个实体。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static canvas(
    snapshot: LogicalEntitySnapshot,
    baseline: EntityReadBaseline,
    request: CanvasChangePlanRequest,
  ): ChangePlanResult {
    const { original, updated }: CanvasChangePlanRequest = request
    const subject: LogicalGuidAsset = snapshot
      .entity(LogicalEntityId.fromPath(LogicalEntityKind.Canvas, original.sourceRelativePath))
      .require(LogicalGuidAsset)
    if (subject.guid !== original.id || updated.id !== original.id)
      throw new Failure('change-plan', 'Canvas 身份不一致', {
        entityId: original.id,
        updatedEntityId: updated.id,
      })

    CanvasLegacyPositions.requireWritablePositions(updated.document, Option.some(original.document))
    const operations: LogicalEntityOperation[] = [
      ...ChangePlan.imageSlices(
        snapshot,
        updated.document.imageSliceEdits(snapshot.imageSliceReferences()),
      ),
    ]
    for (const file of updated.encode()) {
      if (file.fileRelativePath !== subject.primaryRelativePath) continue
      const source: FileReference = Option.getOrThrow(
        Option.fromNullishOr(
          original.originals.find(
            (item: FileReference): boolean => item.fileRelativePath === file.fileRelativePath,
          ),
        ),
      )
      if (!source.matches(file.bytes)) operations.push(new UpdateBytes(subject.id, file.bytes))
    }
    return { operations, diagnostics: [], baseline }
  }

  /**
   * @throws {Failure<"change-plan", { guid: string; }>} 同一图片的九宫格修改互相冲突。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 图片 GUID 指向多个实体。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static imageSlices(
    snapshot: LogicalEntitySnapshot,
    edits: readonly import('../../../../canvas/ImageSlice.ts').ImageSliceReference[],
  ): readonly UpdateImageSlice[] {
    const slices: Map<string, import('../../../../canvas/ImageSlice.ts').ImageSliceValues> =
      new Map()
    const operations: UpdateImageSlice[] = []
    for (const edit of edits) {
      const slice: import('../../../../canvas/ImageSlice.ts').ImageSliceValues = Option.getOrThrow(
        edit.slice,
      )
      const existing: Option.Option<import('../../../../canvas/ImageSlice.ts').ImageSliceValues> =
        Option.fromUndefinedOr(slices.get(edit.guid))
      if (Option.isSome(existing)) {
        if (!isDeepStrictEqual(existing.value, slice))
          throw new Failure('change-plan', '同一图片的九宫格修改互相冲突', { guid: edit.guid })
        continue
      }
      slices.set(edit.guid, slice)
      const asset: LogicalGuidAsset = Option.getOrThrow(snapshot.guidIndex.find(edit.guid)).require(
        LogicalGuidAsset,
      )
      operations.push(new UpdateImageSlice(asset.id, slice))
    }
    return operations
  }

  /** @anchor change-plan-contract */
  private static changedDeviceScripts(
    input: ChangePlanInput,
    original: DeviceEntity,
    before: ReadonlyMap<string, FileReference>,
    after: ReadonlyMap<string, Uint8Array>,
  ): readonly UpdateScript[] {
    const operations: UpdateScript[] = []
    const sources: Map<string, string> = new Map()
    for (const method of input.analysis.table.methods) {
      if (Option.isNone(method.analysis)) continue
      sources.set(method.analysis.value.sourceRelativePath, method.analysis.value.sourceKey)
    }
    const ownSources: Set<string> = new Set()
    for (const group of original.context.scriptGroups)
      for (const item of group.entries) ownSources.add(item.binding.sourceRelativePath)
    for (const relativePath of ownSources) {
      const bytes: Option.Option<Uint8Array> = Option.fromNullishOr(after.get(relativePath))
      if (Option.isNone(bytes)) continue
      const source: Option.Option<FileReference> = Option.fromUndefinedOr(before.get(relativePath))
      if (Option.isSome(source) && source.value.matches(bytes.value)) continue
      const sourceId: string = Option.getOrThrowWith(
        Option.fromNullishOr(sources.get(relativePath)),
        (): Error =>
          new Failure('change-plan', '变更脚本缺少同次分析来源: ' + relativePath, { relativePath }),
      )
      operations.push(new UpdateScript(sourceId, FileText.decode(bytes.value)))
    }
    return operations
  }

  /**
   * @throws {Failure<"change-plan", { entityId: string; updatedEntityId: string; }>} 零件身份不一致。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 图片 GUID 指向多个实体。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static device(
    input: ChangePlanInput,
    request: DeviceChangePlanRequest,
  ): ChangePlanResult {
    const original: DeviceEntity = request.original
    const updated: DeviceEntity = request.updated
    if (
      original.id !== updated.id ||
      original.declaration.deviceType !== updated.declaration.deviceType ||
      input.snapshot.entity(original.id).kind !== LogicalEntityKind.Device
    )
      throw new Failure('change-plan', '零件身份不一致', {
        entityId: original.id,
        updatedEntityId: updated.id,
      })

    const operations: LogicalEntityOperation[] = [
      ...ChangePlan.imageSlices(input.snapshot, updated.imageSliceEdits),
    ]
    if (!isDeepStrictEqual(original.declaration.fields, updated.declaration.fields))
      operations.push(new UpdateDeviceFields(original.id, updated.declaration.fields))
    if (!isDeepStrictEqual(original.declaration.variables, updated.declaration.variables))
      operations.push(new UpdateVariables(original.id, updated.declaration.variables))

    const before: ReadonlyMap<string, FileReference> = new Map(
      original.originals.map((file: FileReference): [string, FileReference] => [
        file.fileRelativePath,
        file,
      ]),
    )
    const after: ReadonlyMap<string, Uint8Array> = new Map(
      updated
        .encode()
        .map((file: EncodedEntityFile): [string, Uint8Array] => [
          file.fileRelativePath,
          file.bytes,
        ]),
    )
    operations.push(...ChangePlan.changedDeviceScripts(input, original, before, after))

    for (const group of input.snapshot.subtree(original.declaration)) {
      if (group instanceof LogicalScriptGroup && !after.has(group.listRelativePath))
        operations.push(new DeleteEntity(group.id))
    }
    for (const group of updated.context.scriptGroups) {
      const directoryName: string = LogicalEntityPaths.scriptGroupName(group.eventName)
      const groupRelativePath: string = original.declaration.createRelativePath(
        LogicalEntityKind.ScriptGroup,
        directoryName,
      )
      const listRelativePath: string = LogicalEntityPaths.scriptList(groupRelativePath)
      const bytes: Uint8Array = Option.getOrThrow(
        Option.fromUndefinedOr(after.get(listRelativePath)),
      )
      const list: Option.Option<FileReference> = Option.fromUndefinedOr(
        before.get(listRelativePath),
      )
      if (Option.isSome(list) && list.value.matches(bytes)) continue
      const additions: Map<string, Uint8Array> = new Map()
      const entries: readonly ScriptEntry[] = ScriptListSchema.read({
        directoryName,
        listText: FileText.decode(bytes),
      }).entries
      const bindings: readonly LogicalScriptEntry[] = entries.map(
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (entry: ScriptEntry): LogicalScriptEntry => {
          const relativePath: Option.Option<string> =
            entry.origin === ScriptOrigin.Inline
              ? Option.some(LogicalEntityPaths.inlineScript(groupRelativePath, entry.name))
              : Option.none()
          if (Option.isSome(relativePath) && !before.has(relativePath.value))
            additions.set(
              relativePath.value,
              Option.getOrThrow(Option.fromUndefinedOr(after.get(relativePath.value))),
            )
          return {
            name: entry.name,
            origin: entry.origin,
            guid: entry.guid,
            private: entry.isPrivate,
            relativePath,
          }
        },
      )
      operations.push(
        before.has(listRelativePath)
          ? new UpdateScriptList(
              LogicalEntityId.fromPath(LogicalEntityKind.ScriptGroup, groupRelativePath),
              bindings,
              additions,
            )
          : new CreateScriptGroup(original.id, directoryName, bindings, additions),
      )
    }
    return { operations, diagnostics: [], baseline: input.baseline }
  }
}
