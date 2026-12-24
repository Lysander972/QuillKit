import { ScriptOrigin } from '../../../../project/LogicalEntities.ts'
import { FileText } from '../../../../foundation/text/FileText.ts'
import { TextNormalization, TextPolicy } from '../../../../foundation/text/TextNormalization.ts'
import { HjsonDocument } from '../../../../foundation/hjson/HjsonDocument.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import { EntityBaseline } from '../../../../project/LogicalEntities.ts'
import { AssetGuid } from '../../../../project/GuidFormat.ts'
import { posix } from 'node:path'
import { Option } from 'effect'
import { GuidMetadataParser } from '../../../../project/FileEntities.ts'
import {
  CanvasResourceFormats,
  CanvasResourceKind,
} from '../../../../canvas/render/RenderContracts.ts'
import { DeviceMetadataSchema } from '../../../../script/language/format/device_context/DeviceMetadata.ts'
import { ScriptListSchema } from '../../../../script/language/format/device_context/ScriptList.ts'
import { GlobalVariableSchema } from '../../../../script/language/format/device_context/GlobalVariables.ts'
import { CodeFileReader } from '../../../../script/language/format/code_file/CodeFile.ts'
import { ProjectSettingsParser } from '../../../../project/ProjectSettings.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import {
  LogicalEntity,
  LogicalRoot,
  LogicalGuidAsset,
  LogicalDevice,
  LogicalInlineScript,
  LogicalScriptGroup,
  LogicalCarrier,
  CreateContainer,
  CreateScriptGroup,
  CreateFileEntity,
  CreateSpineGroup,
  CreateCarrier,
  UpdateBytes,
  UpdateImageSlice,
  UpdateScript,
  UpdateSourceText,
  UpdateScriptList,
  UpdateDeviceFields,
  UpdateCarrierStructure,
  UpdateSettings,
  UpdateVariables,
  DeleteEntity,
  MoveEntity,
} from '../../../../project/LogicalEntities.ts'
import type {
  LogicalEntitySnapshot,
  LogicalEntityOperation,
  LogicalScriptEntry,
  EntityFileDeclaration,
  EntityDirectoryDeclaration,
  EntityOperationScope,
} from '../../../../project/LogicalEntities.ts'
import type { EntitySourceFiles } from '../sources/EntitySources.ts'
import { EntityChange } from './EntityChange.ts'
import { LogicalEntityId, LogicalEntityKind } from '../../../../project/LogicalEntities.ts'

/** @anchor logical-entity-operations */
export class EntityOperations {
  private readonly snapshot: LogicalEntitySnapshot
  private readonly change: EntityChange

  private constructor(snapshot: LogicalEntitySnapshot, change: EntityChange) {
    this.snapshot = snapshot
    this.change = change
  }

  /**
   * @anchor logical-entity-operations
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 实体操作准备失败。
   */
  public static prepare(
    files: EntitySourceFiles,
    snapshot: LogicalEntitySnapshot,
    relativePath: string,
    operations: readonly LogicalEntityOperation[],
    baseline: EntityReadBaseline,
  ): EntityChange {
    const declarations: readonly EntityOperationScope[] = operations.map(
      /**
       * @anchor logical-entity-operations
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 操作对象非法或实体禁止独立删除。
       */
      (operation: LogicalEntityOperation): EntityOperationScope => snapshot.scope(operation),
    )
    const operationFiles: readonly EntityFileDeclaration[] = EntityBaseline.merge(
      declarations.flatMap(
        (scope: EntityOperationScope): readonly EntityFileDeclaration[] => scope.files,
      ),
      (file: EntityFileDeclaration): string => file.relativePath,
    )
    const filesInScope: readonly EntityFileDeclaration[] = EntityBaseline.merge(
      [...baseline.files, ...operationFiles],
      (file: EntityFileDeclaration): string => file.relativePath,
    )
    const directories: readonly EntityDirectoryDeclaration[] = EntityBaseline.merge(
      [
        ...baseline.directories,
        ...declarations.flatMap(
          (scope: EntityOperationScope): readonly EntityDirectoryDeclaration[] => scope.directories,
        ),
      ],
      (directory: EntityDirectoryDeclaration): string => directory.relativePath,
    )
    const candidate: EntityChange = EntityChange.open(
      files,
      relativePath,
      filesInScope,
      directories,
      baseline.fixedInputs,
      operationFiles,
    )
    const materializer: EntityOperations = new EntityOperations(snapshot, candidate)
    for (const [index, scope] of declarations.entries())
      materializer.apply(
        Option.getOrThrow(Option.fromUndefinedOr(operations[index])),
        scope.subject,
      )
    return candidate
  }

  /**
   * @anchor logical-entity-operations
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} GUID 指向多个实体。
   * @throws {Failure<"entity-operations", { guid: string; }>} 目标 GUID 已存在或入口地图仍在使用。
   * @throws {Failure<"entity-operations", { entityId: string; }>} 九宫格切片目标必须是图片资源。
   * @throws {Failure<"entity-operations", {}>} 未知实体操作或操作对象非法。
   * @throws {Failure<"entity-operations", { relativePath: string; }>} 内联条目缺少组内脚本源码。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private apply(operation: LogicalEntityOperation, subject: LogicalEntity): void {
    const change: EntityChange = this.change
    if (operation instanceof CreateContainer || operation instanceof CreateFileEntity) {
      const relativePath: string = this.vacantRelativePath(subject, operation.kind, operation.name)
      if (operation instanceof CreateContainer) this.createContainer(operation, relativePath)
      else this.createFile(operation, subject, relativePath)
    } else if (operation instanceof CreateSpineGroup) {
      const relativePath: string = this.vacantRelativePath(
        subject,
        LogicalEntityKind.Spine,
        operation.name,
      )
      change.createDirectory(relativePath)
      for (const member of operation.members) {
        const memberRelativePath: string = posix.join(relativePath, member.name)
        this.createGuidFile(memberRelativePath, member.bytes, AssetGuid.allocate())
      }
    } else if (operation instanceof CreateCarrier) this.createCarrier(operation, subject)
    else if (operation instanceof UpdateCarrierStructure)
      this.updateCarrier(operation, subject.require(LogicalCarrier))
    else if (operation instanceof DeleteEntity) this.remove(subject)
    else if (operation instanceof MoveEntity) this.move(operation, subject)
    else this.update(operation, subject)
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-operations", { guid: string; }>} 入口地图仍在使用。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private updateCarrier(operation: UpdateCarrierStructure, carrier: LogicalCarrier): void {
    const change: EntityChange = this.change
    const output: UpdateCarrierStructure['output'] = operation.output
    const retained: LogicalEntity[] = [carrier]
    const existingIds: Set<number> = new Set()
    for (const device of this.snapshot.children(carrier)) {
      if (!(device instanceof LogicalDevice)) continue
      existingIds.add(device.deviceId)
      const source: Option.Option<string> = Option.fromUndefinedOr(
        output.devices.get(device.deviceId),
      )
      if (Option.isNone(source)) this.remove(device)
      else {
        change.write(device.deviceJsonRelativePath, source.value)
        retained.push(...this.snapshot.subtree(device))
      }
    }
    change.write(carrier.indexRelativePath, output.index)
    if (Option.isSome(output.map))
      change.write(LogicalEntityPaths.carrierMap(carrier.primaryRelativePath), output.map.value)
    change.write(carrier.primaryRelativePath, output.bytes)
    const parent: LogicalEntity = this.snapshot.entity(carrier.parentEntityId)
    const targetRelativePath: string = carrier.moveRelativePath(
      parent,
      operation.name,
      this.snapshot,
    )
    if (targetRelativePath !== carrier.primaryRelativePath) {
      this.snapshot.requireVacant(targetRelativePath)
      this.moveCarrier(carrier, targetRelativePath, retained)
    }
    for (const [id, source] of output.devices) {
      if (existingIds.has(id)) continue
      const deviceRelativePath: string = posix.join(
        LogicalEntityPaths.carrierDirectory(targetRelativePath),
        String(id),
      )
      this.snapshot.requireVacant(deviceRelativePath)
      change.createDirectory(deviceRelativePath)
      change.create(LogicalEntityPaths.deviceMetadata(deviceRelativePath), source)
    }
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 实体名称、父级、扩展名无效或目标路径已存在。
   */
  private vacantRelativePath(parent: LogicalEntity, kind: LogicalEntityKind, name: string): string {
    const relativePath: string = parent.createRelativePath(kind, name)
    this.snapshot.requireVacant(relativePath)
    return relativePath
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private createContainer(operation: CreateContainer, relativePath: string): void {
    const change: EntityChange = this.change
    if (operation.kind === LogicalEntityKind.ScriptGroup) {
      const baseline: string = HjsonDocument.stringify([])
      ScriptListSchema.read({ directoryName: operation.name, listText: baseline })
      change.createDirectory(relativePath)
      change.create(
        LogicalEntityPaths.scriptList(relativePath),
        operation instanceof CreateScriptGroup
          ? this.scriptList(relativePath, baseline, operation.entries, operation.sources)
          : baseline,
      )
      return
    }
    change.createDirectory(relativePath)
  }

  /**
   * @anchor logical-entity-operations
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} GUID 指向多个实体。
   * @throws {Failure<"entity-operations", { guid: string; }>} 目标 GUID 已存在。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private createFile(
    operation: CreateFileEntity,
    parent: LogicalEntity,
    relativePath: string,
  ): void {
    const change: EntityChange = this.change
    if (operation.kind === LogicalEntityKind.InlineScript) {
      const group: LogicalScriptGroup = parent.require(LogicalScriptGroup)
      change.create(relativePath, EntityOperations.script(FileText.decode(operation.bytes)))
      const entry: LogicalScriptEntry = {
        origin: ScriptOrigin.Inline,
        name: operation.name,
        guid: Option.none(),
        private: false,
        relativePath: Option.some(relativePath),
      }
      change.write(
        group.listRelativePath,
        ScriptListSchema.update(
          [...group.entries, entry],
          group.primaryRelativePath,
          change.readText(group.listRelativePath),
        ),
      )
      return
    }
    const guid: string = Option.getOrElse(operation.guid, AssetGuid.allocate)
    if (Option.isSome(this.snapshot.guidIndex.find(guid)))
      throw new Failure('entity-operations', '目标 GUID 已存在: ' + guid, { guid })
    this.createGuidFile(
      relativePath,
      operation.kind === LogicalEntityKind.CodeRepositoryScript
        ? EntityOperations.script(FileText.decode(operation.bytes))
        : operation.bytes,
      guid,
      operation.imageSlice,
    )
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private createGuidFile(
    relativePath: string,
    contents: Uint8Array | string,
    guid: string,
    slice: Option.Option<
      import('../../../../canvas/ImageSlice.ts').ImageSliceValues
    > = Option.none(),
  ): void {
    const change: EntityChange = this.change
    this.snapshot.requireVacant(LogicalEntityPaths.guid(relativePath))
    change.create(relativePath, contents)
    const metadata: string = GuidMetadataParser.stringify(guid)
    change.create(
      LogicalEntityPaths.guid(relativePath),
      Option.match(slice, {
        onNone: (): string => metadata,
        onSome:
          /**
           * @throws {Failure<string, object>} 切片元数据正文无效。
           */
          (values: import('../../../../canvas/ImageSlice.ts').ImageSliceValues): string =>
            GuidMetadataParser.updateSlice(metadata, values),
      }),
    )
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private createCarrier(operation: CreateCarrier, parent: LogicalEntity): void {
    const change: EntityChange = this.change
    const relativePath: string = parent.createRelativePath(operation.kind, operation.name)
    this.snapshot.requireVacant(relativePath)
    const output: CreateCarrier['output'] = operation.output
    const directoryRelativePath: string = relativePath + '_'
    this.snapshot.requireVacant(directoryRelativePath)
    this.createGuidFile(relativePath, output.bytes, AssetGuid.allocate())
    change.createDirectory(directoryRelativePath)
    change.create(LogicalEntityPaths.carrierIndex(relativePath), output.index)
    for (const [deviceId, source] of output.devices) {
      const deviceRelativePath: string = posix.join(directoryRelativePath, String(deviceId))
      change.createDirectory(deviceRelativePath)
      change.create(LogicalEntityPaths.deviceMetadata(deviceRelativePath), source)
    }
    if (Option.isSome(output.map))
      change.create(LogicalEntityPaths.carrierMap(relativePath), output.map.value)
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-operations", { entityId: string; }>} 九宫格切片目标必须是图片资源。
   * @throws {Failure<"entity-operations", {}>} 未知实体操作或操作对象非法。
   * @throws {Failure<"entity-operations", { relativePath: string; }>} 内联条目缺少组内脚本源码。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private update(operation: LogicalEntityOperation, subject: LogicalEntity): void {
    const change: EntityChange = this.change
    if (operation instanceof UpdateImageSlice) {
      const asset: LogicalGuidAsset = subject.require(LogicalGuidAsset)
      // 切片元数据只属于共享渲染器已经支持的图片格式。
      if (
        asset.kind !== LogicalEntityKind.Resource ||
        !Option.exists(
          // eslint-disable-next-line no-restricted-properties -- 图片格式沿用资源读取入口的大小写不敏感扩展名规则。
          CanvasResourceFormats.kind(posix.extname(asset.primaryRelativePath).toLowerCase()),
          (kind: CanvasResourceKind): boolean => kind === CanvasResourceKind.Image,
        )
      )
        throw new Failure('entity-operations', '九宫格切片目标必须是图片资源', {
          entityId: asset.id,
        })
      change.write(
        asset.guidRelativePath,
        GuidMetadataParser.updateSlice(change.readText(asset.guidRelativePath), operation.slice),
      )
      return
    }
    if (operation instanceof UpdateBytes) {
      this.updateBytes(operation, subject)
      return
    }
    if (operation instanceof UpdateSourceText) {
      change.write(
        operation.relativePath,
        TextNormalization.format(operation.text, FileText.policy(operation.relativePath)),
      )
      return
    }
    if (operation instanceof UpdateScript) {
      this.updateScript(operation, subject)
      return
    }
    if (operation instanceof UpdateScriptList) {
      this.updateScriptList(operation, subject.require(LogicalScriptGroup))
      return
    }
    if (operation instanceof UpdateVariables) {
      this.updateVariables(operation, subject.require(LogicalDevice))
      return
    }
    if (operation instanceof UpdateDeviceFields) {
      const device: LogicalDevice = subject.require(LogicalDevice)
      change.write(
        device.deviceJsonRelativePath,
        DeviceMetadataSchema.update(
          change.readText(device.deviceJsonRelativePath),
          operation.fields,
        ),
      )
      return
    }
    if (operation instanceof UpdateSettings) {
      subject.require(LogicalRoot)
      change.write(
        LogicalEntityPaths.settingsRelativePath,
        ProjectSettingsParser.update(
          change.readText(LogicalEntityPaths.settingsRelativePath),
          operation.name,
          operation.mainMap,
        ),
      )
      return
    }
    throw new Failure('entity-operations', '未知实体操作', {})
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-operations", {}>} 字节替换仅允许独立资产。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private updateBytes(operation: UpdateBytes, subject: LogicalEntity): void {
    if (
      !(subject instanceof LogicalGuidAsset) ||
      subject.kind === LogicalEntityKind.CodeRepositoryScript
    )
      throw new Failure('entity-operations', '字节替换仅允许独立资产', {})
    const change: EntityChange = this.change
    change.write(subject.primaryRelativePath, operation.bytes)
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-operations", {}>} 源码修改仅允许脚本实体。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private updateScript(operation: UpdateScript, subject: LogicalEntity): void {
    if (
      subject.kind !== LogicalEntityKind.InlineScript &&
      subject.kind !== LogicalEntityKind.CodeRepositoryScript
    )
      throw new Failure('entity-operations', '源码修改仅允许脚本实体', {})
    const change: EntityChange = this.change
    change.write(subject.primaryRelativePath, EntityOperations.script(operation.source))
  }

  /**
   * @anchor logical-entity-formats
   * @throws {Failure<string, object>} 脚本源码格式无效。
   */
  private static script(source: string): string {
    const text: string = TextNormalization.format(source, TextPolicy.Artifact)
    CodeFileReader.read(text)
    return text
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-operations", { relativePath: string; }>} 内联条目缺少组内脚本源码。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private updateScriptList(operation: UpdateScriptList, group: LogicalScriptGroup): void {
    const change: EntityChange = this.change
    const source: string = this.scriptList(
      group.primaryRelativePath,
      change.readText(group.listRelativePath),
      operation.entries,
      operation.sources,
    )
    for (const entry of group.entries) {
      if (Option.isNone(entry.relativePath)) continue
      const relativePath: string = entry.relativePath.value
      if (
        operation.entries.some((next: LogicalScriptEntry): boolean =>
          Option.contains(next.relativePath, relativePath),
        )
      )
        continue
      const inline: LogicalEntity = this.snapshot.entity(
        LogicalEntityId.fromPath(LogicalEntityKind.InlineScript, relativePath),
      )
      for (const file of inline.files) change.delete(file.relativePath)
    }
    change.write(group.listRelativePath, source)
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private updateVariables(operation: UpdateVariables, device: LogicalDevice): void {
    const change: EntityChange = this.change
    const relativePath: string = device.variablesRelativePath
    const exists: boolean = device.files.some(
      (file: EntityFileDeclaration): boolean => file.relativePath === relativePath,
    )
    if (Option.isNone(operation.variables)) {
      if (exists) change.delete(relativePath)
      return
    }
    const source: string = GlobalVariableSchema.write(
      operation.variables.value,
      exists ? Option.some(change.readText(relativePath)) : Option.none(),
    )
    if (exists) change.write(relativePath, source)
    else change.create(relativePath, source)
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-operations", { relativePath: string; }>} 内联条目必须有组内脚本源码。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private scriptList(
    groupRelativePath: string,
    original: string,
    entries: readonly LogicalScriptEntry[],
    sources: ReadonlyMap<string, Uint8Array>,
  ): string {
    const change: EntityChange = this.change
    const list: string = ScriptListSchema.update(entries, groupRelativePath, original)
    for (const entry of entries) {
      if (Option.isNone(entry.relativePath)) continue
      const relativePath: string = entry.relativePath.value
      const added: Option.Option<Uint8Array> = Option.fromUndefinedOr(sources.get(relativePath))
      if (Option.isSome(added)) {
        this.snapshot.requireVacant(relativePath)
        change.create(relativePath, EntityOperations.script(FileText.decode(added.value)))
      } else if (
        Option.isNone(
          this.snapshot.findEntity(
            LogicalEntityId.fromPath(LogicalEntityKind.InlineScript, relativePath),
          ),
        )
      )
        throw new Failure('entity-operations', '内联条目必须有组内脚本源码', { relativePath })
    }
    return list
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-operations", { guid: string; }>} 入口地图仍在使用或机械仍被零件引用。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private remove(subject: LogicalEntity): void {
    const change: EntityChange = this.change
    if (subject instanceof LogicalCarrier) {
      this.assertCarrierUnreferenced(subject)
      for (const sidecar of this.snapshot.carrierSidecars(subject))
        for (const file of sidecar.files) change.delete(file.relativePath)
    }
    if (subject instanceof LogicalInlineScript) {
      const group: LogicalScriptGroup = this.snapshot
        .entity(subject.parentEntityId)
        .require(LogicalScriptGroup)
      change.write(
        group.listRelativePath,
        ScriptListSchema.update(
          group.entries.filter(
            (entry: LogicalScriptEntry): boolean =>
              Option.isNone(entry.relativePath) ||
              entry.relativePath.value !== subject.primaryRelativePath,
          ),
          group.primaryRelativePath,
          change.readText(group.listRelativePath),
        ),
      )
    }
    for (const entity of this.snapshot.subtree(subject)) {
      for (const file of entity.files) change.delete(file.relativePath)
      for (const directory of entity.directories) change.deleteDirectory(directory.relativePath)
    }
  }

  /**
   * @anchor logical-entity-operations
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 入口地图仍在使用或机械仍被零件引用。
   */
  private assertCarrierUnreferenced(carrier: LogicalCarrier): void {
    const root: LogicalRoot = this.snapshot.entity(LogicalEntityKind.Root).require(LogicalRoot)
    if (
      Option.exists(
        root.settings,
        (settings: Option.Option.Value<LogicalRoot['settings']>): boolean =>
          settings.mainMap === carrier.guid,
      )
    )
      throw new Failure('entity-operations', '入口地图仍在使用', { guid: carrier.guid })
    for (const entity of this.snapshot.carrierReferences(carrier.guid)) {
      if (entity.parentEntityId !== carrier.id)
        throw new Failure('entity-operations', '机械仍被零件引用', {
          guid: carrier.guid,
          relativePath: entity.primaryRelativePath,
        })
    }
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-operations", {}>} 载体改名须通过结构视图。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private move(operation: MoveEntity, subject: LogicalEntity): void {
    const change: EntityChange = this.change
    if (subject instanceof LogicalCarrier)
      throw new Failure('entity-operations', '载体改名须通过结构视图', {})
    const parent: LogicalEntity = this.snapshot.entity(operation.parentId)
    const targetRelativePath: string = subject.moveRelativePath(
      parent,
      operation.name,
      this.snapshot,
    )
    this.snapshot.requireVacant(targetRelativePath)
    if (subject instanceof LogicalInlineScript) {
      const group: LogicalScriptGroup = parent.require(LogicalScriptGroup)
      change.rename(subject.primaryRelativePath, targetRelativePath)
      const entries: LogicalScriptEntry[] = group.entries.map(
        (entry: LogicalScriptEntry): LogicalScriptEntry =>
          Option.isSome(entry.relativePath) &&
          entry.relativePath.value === subject.primaryRelativePath
            ? { ...entry, name: operation.name, relativePath: Option.some(targetRelativePath) }
            : entry,
      )
      change.write(
        group.listRelativePath,
        ScriptListSchema.update(
          entries,
          group.primaryRelativePath,
          change.readText(group.listRelativePath),
        ),
      )
      return
    }
    if (subject instanceof LogicalGuidAsset)
      this.snapshot.requireVacant(LogicalEntityPaths.guid(targetRelativePath))
    for (const entity of this.snapshot.subtree(subject)) {
      for (const directory of entity.directories) {
        const nextRelativePath: string = posix.join(
          targetRelativePath,
          posix.relative(subject.primaryRelativePath, directory.relativePath),
        )
        change.createDirectory(nextRelativePath)
        change.deleteDirectory(directory.relativePath)
      }
      for (const file of entity.files)
        change.rename(
          file.relativePath,
          subject instanceof LogicalGuidAsset
            ? file.relativePath === subject.guidRelativePath
              ? LogicalEntityPaths.guid(targetRelativePath)
              : targetRelativePath
            : posix.join(
                targetRelativePath,
                posix.relative(subject.primaryRelativePath, file.relativePath),
              ),
        )
    }
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private moveCarrier(
    carrier: LogicalCarrier,
    targetRelativePath: string,
    entities: readonly LogicalEntity[],
  ): void {
    const directoryRelativePath: string = LogicalEntityPaths.carrierDirectory(targetRelativePath)
    const guidRelativePath: string = LogicalEntityPaths.guid(targetRelativePath)
    this.snapshot.requireVacant(directoryRelativePath)
    this.snapshot.requireVacant(guidRelativePath)
    const change: EntityChange = this.change
    this.moveMapSidecars(carrier, targetRelativePath)
    for (const entity of entities) {
      for (const directory of entity.directories) {
        change.createDirectory(
          posix.join(
            directoryRelativePath,
            posix.relative(carrier.derivedDirectoryRelativePath, directory.relativePath),
          ),
        )
        change.deleteDirectory(directory.relativePath)
      }
      for (const file of entity.files) {
        const relativePath: string = file.relativePath
        const target: string =
          relativePath === carrier.primaryRelativePath
            ? targetRelativePath
            : relativePath === carrier.guidRelativePath
              ? guidRelativePath
              : posix.join(
                  directoryRelativePath,
                  posix.relative(carrier.derivedDirectoryRelativePath, relativePath),
                )
        change.rename(relativePath, target)
      }
    }
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private moveMapSidecars(carrier: LogicalCarrier, targetRelativePath: string): void {
    const change: EntityChange = this.change
    for (const sidecar of this.snapshot.carrierSidecars(carrier)) {
      const stemLength: number = carrier.primaryRelativePath.length - '.map'.length
      const targetStemRelativePath: string = targetRelativePath.slice(0, -'.map'.length)
      for (const file of sidecar.files) {
        const sidecarRelativePath: string =
          targetStemRelativePath + file.relativePath.slice(stemLength)
        this.snapshot.requireVacant(sidecarRelativePath)
        change.rename(file.relativePath, sidecarRelativePath)
      }
    }
  }
}
