import { EntityBaseline, ScriptOrigin } from '../../../../project/LogicalEntities.ts'
import { HjsonDocument } from '../../../../foundation/hjson/HjsonDocument.ts'
import { Failure, WorkspaceFailure } from '../../../../foundation/failures/Failure.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import { posix } from 'node:path'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import { Option, Result } from 'effect'
import { SymbolTableBuilder } from '../../../../script/analysis/SymbolTable.ts'
import { CallGraphBuilder, type PlatformCall } from '../../../../script/analysis/CallGraph.ts'
import { BescriptConverter } from '../../../../script/language/format/conversion/BescriptConverter.ts'
import type { LocalAst } from '../../../../script/language/format/local_ast/LocalAst.ts'
import { CarrierIndex } from '../../../../project/CarrierIndex.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import { ProjectSettingsParser } from '../../../../project/ProjectSettings.ts'
import type { ProjectSettings } from '../../../../project/ProjectSettings.ts'
import { GlobalVariableSchema } from '../../../../script/language/format/device_context/GlobalVariables.ts'
import type { LogicalVariable } from '../../../../project/LogicalEntities.ts'
import type { CarrierDeviceEntry } from '../../../../project/CarrierIndex.ts'
import { DeviceMetadataSchema } from '../../../../script/language/format/device_context/DeviceMetadata.ts'
import type { DeviceMetadata } from '../../../../script/language/format/device_context/DeviceMetadata.ts'
import { ScriptListSchema } from '../../../../script/language/format/device_context/ScriptList.ts'
import type {
  ScriptEntry,
  ScriptGroup,
} from '../../../../script/language/format/device_context/ScriptList.ts'
import {
  type EntitySnapshot,
  type FileEntity,
  type ScannedFileEntity,
  type EntityDiagnostic,
  type EntityFileMetadata,
  EntityFileKind,
} from '../../../../project/FileEntities.ts'
import {
  type LogicalDiagnostic,
  type EntityDeclaration,
  type ChildEntityDeclaration,
  type LogicalScriptEntry,
  LogicalEntityKind,
  type EntityFileDeclaration,
  type EntityDirectoryDeclaration,
} from '../../../../project/LogicalEntities.ts'
import {
  LogicalCarrier,
  LogicalDevice,
  LogicalEntity,
  LogicalScriptGroup,
  LogicalRoot,
  LogicalDirectory,
  LogicalSpine,
  LogicalGuidAsset,
  LogicalRawFile,
  LogicalInlineScript,
  LogicalGuidEntity,
  LogicalEntitySnapshot,
  LogicalDiagnosticKind,
} from '../../../../project/LogicalEntities.ts'
import type { DeviceDeclaration } from '../../../../project/LogicalEntities.ts'
import type { EntitySourceFiles } from './EntitySources.ts'
import type { ScriptParseFailure } from './EntityReadBaseline.ts'
import {
  SdkWorkspace,
  type SemanticPlatformInput,
} from '../../../../script/semantic/SdkDocument.ts'
import type { SemanticAssemblyInput } from '../../../../script/semantic/SemanticAssembly.ts'
import type { ProjectFileTree } from '../../files/ProjectFileTree.ts'
import type { FileReference } from '../../../../project/FileEntities.ts'
import { EntityAssembly, EntityDeclarations } from './EntityAssembly.ts'
import { ScriptEntity } from '../formats/ScriptEntity.ts'
import { RuntimeObservation } from '../../../compute/performance/RuntimePerformance.ts'

/** @anchor semantic-assembly-contract */
export interface SemanticReadInput {
  readonly scripts: ReadonlyMap<string, ScriptSourceRead>
  readonly assembly: SemanticAssemblyInput
  readonly baseline: EntityReadBaseline
  readonly scriptFailures: readonly ScriptParseFailure[]
}

interface ScriptSourceRead {
  published: Option.Option<ScriptEntity>
  readonly entity: LogicalEntity
  readonly files: readonly EntityFileDeclaration[]
  readonly script: Result.Result<LocalAst, Error>
}

interface SemanticSources {
  readonly files: EntityFileDeclaration[]
  readonly directories: readonly EntityDirectoryDeclaration[]
  readonly deviceTypes: ReadonlySet<string>
  readonly sources: readonly LogicalEntity[]
}

/** @anchor entity-source-assembly */
export class LogicalEntitySources {
  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner LogicalEntitySources.readScript
   * @cache-eviction 每代仅保留当前路径的解析结果，不持有上代文件树或脚本实体。
   */
  private readonly scriptsByPath: Map<string, ScriptSourceRead> = new Map()

  private prepared: Option.Option<SemanticReadInput> = Option.none()

  public constructor(private readonly files: EntitySourceFiles) {}

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本文件版本或父实体读取失败。
   */
  public retainScripts(
    snapshot: LogicalEntitySnapshot,
    previous: LogicalEntitySources,
    prepared: Option.Option<SemanticReadInput> = Option.none(),
  ): void {
    this.prepared = prepared
    const parsed: ReadonlyMap<string, ScriptSourceRead> = Option.match(prepared, {
      onNone: (): ReadonlyMap<string, ScriptSourceRead> => previous.scriptsByPath,
      onSome: (input: SemanticReadInput): ReadonlyMap<string, ScriptSourceRead> => input.scripts,
    })
    for (const entity of snapshot.entities) {
      if (!(
        entity instanceof LogicalInlineScript ||
        entity.kind === LogicalEntityKind.CodeRepositoryScript
      ))
        continue
      const relativePath: string = entity.primaryRelativePath
      const source: Option.Option<ScriptSourceRead> = Option.fromUndefinedOr(
        parsed.get(relativePath),
      )
      if (Option.isNone(source)) continue
      if (
        Option.isNone(prepared) &&
        !source.value.entity.files.some(
          (file: EntityFileDeclaration): boolean =>
            file.relativePath === relativePath &&
            file.revision === this.files.metadata(relativePath).revision,
        )
      )
        continue
      this.scriptsByPath.set(relativePath, {
        published: Option.none(),
        entity,
        files: LogicalEntitySources.scriptFiles(snapshot, entity),
        script: source.value.script,
      })
    }
  }

  /**
   * @anchor semantic-assembly-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本声明或语义输入装配失败。
   */
  public semanticInput(
    snapshot: LogicalEntitySnapshot,
    sdk: SemanticPlatformInput,
  ): SemanticReadInput {
    if (Option.isSome(this.prepared)) {
      const { assembly, baseline, scriptFailures }: SemanticReadInput = this.prepared.value
      this.prepared = Option.none()
      const { analysis, platform }: SemanticAssemblyInput = assembly
      return {
        scripts: this.scriptsByPath,
        baseline: {
          ...baseline,
          files: baseline.files.map(
            ({ relativePath }: EntityFileDeclaration): EntityFileDeclaration => ({
              relativePath,
              revision: this.files.metadata(relativePath).revision,
            }),
          ),
        },
        scriptFailures,
        assembly: {
          entities: snapshot,
          platform,
          analysis: {
            ...analysis,
            table: { ...analysis.table, ...SymbolTableBuilder.scopes(snapshot) },
          },
        },
      }
    }
    const { files, directories, deviceTypes, sources }: SemanticSources =
      LogicalEntitySources.semanticSources(snapshot, sdk)
    const reads: readonly ScriptSourceRead[] = sources.map(
      /**
       * @anchor semantic-assembly-contract
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本文件声明或正文读取失败。
       */
      (entity: LogicalEntity): ScriptSourceRead => this.readScript(snapshot, entity),
    )
    const asts: Map<string, LocalAst> = new Map()
    const scriptFailures: ScriptParseFailure[] = []
    for (const source of reads) {
      files.push(...source.files)
      if (Result.isSuccess(source.script))
        asts.set(source.entity.primaryRelativePath, source.script.success)
      else
        scriptFailures.push({
          sourceRelativePath: source.entity.primaryRelativePath,
          cause: source.script.failure,
        })
    }
    const baseline: EntityReadBaseline = {
      files: EntityBaseline.merge(
        files,
        (file: EntityFileDeclaration): string => file.relativePath,
      ),
      directories,
      fixedInputs: [{ name: 'sdk', revision: sdk.revision }],
    }
    const { platform, callbackRules }: ReturnType<typeof SdkWorkspace.select> = SdkWorkspace.select(
      sdk,
      deviceTypes,
    )
    RuntimeObservation.count('symbolTableCount', 1)
    const table: ReturnType<typeof SymbolTableBuilder.collect> = SymbolTableBuilder.collect({
      entities: snapshot,
      asts,
      coreDeviceTypes: sdk.coreDeviceTypes,
    })
    RuntimeObservation.count('callGraphCount', 1)
    return {
      assembly: {
        entities: snapshot,
        analysis: CallGraphBuilder.build({
          table,
          platformMethods: platform.methods.map(
            (method: SemanticPlatformInput['platform']['methods'][number]): PlatformCall => ({
              kind: method.kind,
              ownerType: method.ownerType,
              methodName: method.besName,
            }),
          ),
          callbackRules,
        }),
        platform,
      },
      scripts: this.scriptsByPath,
      baseline,
      scriptFailures,
    }
  }

  /**
   * @anchor logical-script-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 实体不是脚本来源或脚本正文读取失败。
   */
  public scripts(
    tree: ProjectFileTree,
    snapshot: LogicalEntitySnapshot,
    ids: readonly string[],
  ): readonly ScriptEntity[] {
    return Array.from(
      new Set(ids),
      /**
       * @anchor logical-script-sources
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 实体不是脚本来源或脚本正文读取失败。
       */
      (id: string): ScriptEntity => {
        const entity: LogicalEntity = snapshot.entity(id)
        if (
          !(entity instanceof LogicalInlineScript) &&
          !(
            entity instanceof LogicalGuidAsset &&
            entity.kind === LogicalEntityKind.CodeRepositoryScript
          )
        )
          throw new Failure('logical-entity-sources', '实体不是脚本来源: ' + id, { id })
        const source: ScriptSourceRead = this.readScript(snapshot, entity)
        if (Result.isFailure(source.script)) throw source.script.failure
        if (Option.isSome(source.published)) return source.published.value
        const published: ScriptEntity = new ScriptEntity(
          entity.id,
          entity.primaryRelativePath,
          { files: source.files, directories: [], fixedInputs: [] },
          source.script.success,
          entity.files.map(
            /**
             * @anchor logical-script-sources
             * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本文件正文不存在。
             */
            (file: EntityFileDeclaration): FileReference => tree.content(file.relativePath),
          ),
        )
        source.published = Option.some(published)
        return published
      },
    )
  }
  /**
   * @anchor entity-source-assembly
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本文件声明或正文读取失败。
   */
  private readScript(snapshot: LogicalEntitySnapshot, entity: LogicalEntity): ScriptSourceRead {
    const relativePath: string = entity.primaryRelativePath
    const parsed: Option.Option<ScriptSourceRead> = Option.fromUndefinedOr(
      this.scriptsByPath.get(relativePath),
    )
    if (Option.isSome(parsed)) return parsed.value
    const source: ScriptSourceRead = {
      published: Option.none(),
      entity,
      files: LogicalEntitySources.scriptFiles(snapshot, entity),
      script: Result.try({
        try:
          /**
           * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
           */
          (): LocalAst => {
            const text: string = this.files.text(relativePath)
            RuntimeObservation.count('scriptParseCount', 1)
            return BescriptConverter.parse(text)
          },
        catch: WorkspaceFailure.from,
      }),
    }
    this.scriptsByPath.set(relativePath, source)
    return source
  }

  /**
   * @anchor entity-source-assembly
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 内联脚本父实体不存在。
   */
  private static scriptFiles(
    snapshot: LogicalEntitySnapshot,
    entity: LogicalEntity,
  ): readonly EntityFileDeclaration[] {
    return entity instanceof LogicalInlineScript
      ? [...entity.files, ...snapshot.entity(entity.parentEntityId).files]
      : entity.files
  }

  /**
   * @anchor entity-source-assembly
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 逻辑实体装配失败。
   */
  public load(raw: EntitySnapshot): LogicalEntitySnapshot {
    const listings: Map<string, readonly EntityFileMetadata[]> = new Map()
    const files: Map<string, EntityFileMetadata> = new Map()
    for (const directory of raw.directories) {
      listings.set(directory.relativePath, directory.entries)
      for (const entry of directory.entries)
        if (entry.kind === EntityFileKind.File) files.set(entry.relativePath, entry)
    }
    const assembly: EntityAssembly = new EntityAssembly(new EntityDeclarations(listings, files))
    const settingsRelativePath: string = LogicalEntityPaths.settingsRelativePath
    const settings: Option.Option<ProjectSettings> = files.has(settingsRelativePath)
      ? this.readStructure(settingsRelativePath, assembly, (source: string): ProjectSettings =>
          Object.freeze(ProjectSettingsParser.parse(source)),
        )
      : Option.none()
    assembly.add(
      new LogicalRoot(
        assembly.declarations.declare('.', [
          '.',
          ...[settingsRelativePath, LogicalEntityPaths.guid(settingsRelativePath)].filter(
            (relativePath: string): boolean => files.has(relativePath),
          ),
        ]),
        settings,
      ),
    )
    const assetsByDirectory: ReadonlyMap<string, ScannedFileEntity[]> = Map.groupBy(
      raw.entities,
      (file: ScannedFileEntity): string => posix.dirname(file.relativePath),
    )
    for (const directoryRelativePath of [...listings.keys()].sort(WorkspacePaths.compareDepth)) {
      LogicalEntitySources.declareDirectory(assembly, directoryRelativePath)
      for (const asset of Option.getOrElse(
        Option.fromUndefinedOr(assetsByDirectory.get(directoryRelativePath)),
        (): readonly ScannedFileEntity[] => [],
      )) {
        if (assembly.declarations.claimed.has(asset.relativePath)) continue
        this.loadAsset(asset, assembly, files)
      }
    }
    LogicalEntitySources.declareRawFiles(assembly, files.values())
    return assembly.finish(
      raw.diagnostics.map((diagnostic: EntityDiagnostic): LogicalDiagnostic => ({
        kind: diagnostic.kind,
        relativePath: diagnostic.relativePath,
        relatedRelativePaths: diagnostic.relatedRelativePaths,
        detail: diagnostic.detail,
      })),
    )
  }

  /**
   * @anchor logical-entity-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本绑定引用收集失败。
   */
  private static semanticSources(
    snapshot: LogicalEntitySnapshot,
    sdk: SemanticPlatformInput,
  ): SemanticSources {
    const repositoryGuids: Set<string> = new Set()
    const inlineRelativePaths: Set<string> = new Set()
    const files: EntityFileDeclaration[] = []
    const directories: EntityDirectoryDeclaration[] = []
    const deviceTypes: Set<string> = new Set(sdk.coreDeviceTypes.values())
    for (const entity of snapshot.entities) {
      if (entity instanceof LogicalGuidAsset && entity.kind === LogicalEntityKind.Resource)
        files.push(
          ...entity.files.filter(
            (file: EntityFileDeclaration): boolean => file.relativePath === entity.guidRelativePath,
          ),
        )
      if (entity instanceof LogicalDevice) deviceTypes.add(String(entity.deviceType))
      if (entity instanceof LogicalCarrier) {
        files.push(
          ...entity.files.filter(
            (file: EntityFileDeclaration): boolean =>
              file.relativePath === entity.indexRelativePath ||
              file.relativePath === entity.guidRelativePath,
          ),
        )
        directories.push(...entity.directories)
        continue
      }
      if (entity instanceof LogicalDevice || entity instanceof LogicalScriptGroup) {
        files.push(...entity.files)
        directories.push(...entity.directories)
      }
      if (!(entity instanceof LogicalScriptGroup)) continue
      LogicalEntitySources.collectScriptReferences(
        entity,
        repositoryGuids.add.bind(repositoryGuids),
        inlineRelativePaths.add.bind(inlineRelativePaths),
      )
    }
    const sources: readonly LogicalEntity[] = snapshot.entities.filter(
      (entity: LogicalEntity): boolean =>
        (entity instanceof LogicalInlineScript &&
          inlineRelativePaths.has(entity.primaryRelativePath)) ||
        (entity instanceof LogicalGuidAsset &&
          entity.kind === LogicalEntityKind.CodeRepositoryScript &&
          repositoryGuids.has(entity.guid)),
    )
    return { files, directories, deviceTypes, sources }
  }

  /**
   * @anchor entity-source-assembly
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} GUID 资产或载体装配失败。
   */
  private loadAsset(
    asset: ScannedFileEntity,
    assembly: EntityAssembly,
    files: ReadonlyMap<string, EntityFileMetadata>,
  ): void {
    const kind: LogicalEntityKind = LogicalGuidEntity.kind(asset.relativePath, true)
    if (
      (kind === LogicalEntityKind.Map || kind === LogicalEntityKind.Mech) &&
      this.carrier(asset, kind, assembly, files)
    )
      return
    assembly.add(
      new LogicalGuidAsset(
        {
          ...assembly.declarations.declare(asset.relativePath, [
            asset.relativePath,
            asset.guidRelativePath,
          ]),
          kind: LogicalGuidEntity.kind(asset.relativePath, false),
          parentId: assembly.parent(asset.relativePath),
          guid: asset.guid,
        },
        asset.imageSlices,
      ),
    )
  }

  /**
   * @anchor entity-source-assembly
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本绑定引用收集失败。
   */
  private static collectScriptReferences(
    group: LogicalScriptGroup,
    addRepositoryGuids: (value: string) => void,
    addInlineRelativePaths: (value: string) => void,
  ): void {
    for (const binding of group.entries) {
      if (Option.isSome(binding.guid)) addRepositoryGuids(binding.guid.value)
      if (Option.isSome(binding.relativePath)) addInlineRelativePaths(binding.relativePath.value)
    }
  }

  /**
   * @anchor entity-source-assembly
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 未认领文件无法声明为原始文件。
   */
  private static declareRawFiles(
    assembly: EntityAssembly,
    files: Iterable<EntityFileMetadata>,
  ): void {
    for (const file of files) {
      if (assembly.declarations.claimed.has(file.relativePath)) continue
      assembly.add(
        new LogicalRawFile({
          ...assembly.declarations.declare(file.relativePath, [file.relativePath]),
          parentId: assembly.parent(file.relativePath),
        }),
      )
    }
  }

  /**
   * @anchor entity-source-assembly
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 目录实体声明失败。
   */
  private static declareDirectory(assembly: EntityAssembly, directoryRelativePath: string): void {
    if (directoryRelativePath === '.' || assembly.declarations.claimed.has(directoryRelativePath))
      return
    const spine: boolean = directoryRelativePath.endsWith('.spine_')
    const declaration: ChildEntityDeclaration = {
      ...assembly.declarations.declare(directoryRelativePath, [directoryRelativePath]),
      parentId: assembly.parent(directoryRelativePath),
    }
    const directory: LogicalEntity = spine
      ? new LogicalSpine(declaration)
      : new LogicalDirectory(declaration)
    assembly.add(directory)
  }

  /**
   * @anchor entity-source-assembly
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 载体目录、索引或零件装配失败。
   */
  private carrier(
    asset: FileEntity,
    kind: LogicalEntityKind,
    assembly: EntityAssembly,
    files: ReadonlyMap<string, EntityFileMetadata>,
  ): boolean {
    const derivedDirectoryRelativePath: string = LogicalEntityPaths.carrierDirectory(
      asset.relativePath,
    )
    const listing: Option.Option<readonly EntityFileMetadata[]> = Option.fromUndefinedOr(
      assembly.declarations.listings.get(derivedDirectoryRelativePath),
    )
    if (Option.isNone(listing)) return false
    const indexRelativePath: string = LogicalEntityPaths.carrierIndex(asset.relativePath)
    if (!files.has(indexRelativePath)) {
      if (
        !listing.value.some(
          /**
           * @anchor entity-source-assembly
           * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 零件目录路径无效。
           */
          (child: EntityFileMetadata): boolean =>
            child.kind === EntityFileKind.Directory &&
            LogicalEntitySources.isDeviceDirectory(child.relativePath) &&
            files.has(LogicalEntityPaths.deviceMetadata(child.relativePath)),
        )
      )
        return false
      assembly.diagnose(
        LogicalDiagnosticKind.MissingCarrierIndex,
        indexRelativePath,
        [asset.relativePath],
        '载体缺少索引: ' + indexRelativePath,
      )
      return false
    }
    const index: Option.Option<CarrierIndex> = this.readStructure(
      indexRelativePath,
      assembly,
      /**
       * @anchor entity-source-assembly
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 载体索引解析失败。
       */
      (source: string): CarrierIndex => CarrierIndex.read(source),
    )
    if (Option.isNone(index)) return false
    const entries: readonly CarrierDeviceEntry[] = index.value.entries
    const mapRelativePath: string = LogicalEntityPaths.carrierMap(asset.relativePath)
    const declared: readonly string[] = [
      asset.relativePath,
      asset.guidRelativePath,
      derivedDirectoryRelativePath,
      indexRelativePath,
      ...[mapRelativePath].filter((relativePath: string): boolean => files.has(relativePath)),
    ]
    const declaration: EntityDeclaration = assembly.declarations.declare(
      asset.relativePath,
      declared,
    )
    if (files.has(mapRelativePath))
      this.readStructure(mapRelativePath, assembly, (source: string): HjsonDocument =>
        HjsonDocument.read(source),
      )
    const carrier: LogicalCarrier = new LogicalCarrier({
      ...declaration,
      kind,
      parentId: assembly.parent(asset.relativePath),
      guid: asset.guid,
    })
    assembly.add(carrier)
    for (const entry of entries) this.device(carrier, entry, assembly, files)
    const indexedDevices: ReadonlySet<string> = new Set(
      entries.map((entry: CarrierDeviceEntry): string => String(entry.deviceId)),
    )
    for (const child of listing.value) {
      if (
        child.kind === EntityFileKind.Directory &&
        LogicalEntitySources.isDeviceDirectory(child.relativePath) &&
        !indexedDevices.has(posix.basename(child.relativePath))
      )
        assembly.diagnose(
          LogicalDiagnosticKind.UnindexedDevice,
          child.relativePath,
          [indexRelativePath],
          '零件目录未在索引中声明',
        )
    }
    return true
  }

  /**
   * @anchor logical-entity-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 零件元数据、变量或脚本组装配失败。
   */
  private device(
    carrier: LogicalCarrier,
    entry: CarrierDeviceEntry,
    assembly: EntityAssembly,
    files: ReadonlyMap<string, EntityFileMetadata>,
  ): void {
    const relativePath: string = posix.join(
      carrier.derivedDirectoryRelativePath,
      String(entry.deviceId),
    )
    const deviceJsonRelativePath: string = LogicalEntityPaths.deviceMetadata(relativePath)
    if (!assembly.declarations.listings.has(relativePath)) {
      assembly.diagnose(
        LogicalDiagnosticKind.MissingDevice,
        relativePath,
        [carrier.indexRelativePath],
        '索引零件缺少目录',
      )
      return
    }
    if (!files.has(deviceJsonRelativePath)) {
      assembly.diagnose(
        LogicalDiagnosticKind.MissingDeviceMetadata,
        deviceJsonRelativePath,
        [carrier.indexRelativePath],
        '索引零件缺少 device.json',
      )
      return
    }
    const parsed: Option.Option<DeviceMetadata> = this.readStructure(
      deviceJsonRelativePath,
      assembly,
      DeviceMetadataSchema.read.bind(DeviceMetadataSchema),
    )
    if (Option.isNone(parsed)) return
    const metadata: DeviceMetadata = parsed.value
    if (metadata.deviceType !== entry.deviceType)
      assembly.diagnose(
        LogicalDiagnosticKind.InvalidDevice,
        deviceJsonRelativePath,
        [carrier.indexRelativePath],
        '零件类型与索引不一致',
      )
    const varsRelativePath: string = LogicalEntityPaths.deviceVariables(relativePath)
    const variables: Option.Option<readonly LogicalVariable[]> = files.has(varsRelativePath)
      ? this.readStructure(
          varsRelativePath,
          assembly,
          /**
           * @throws {Failure<"global-variables", {}>} 全局变量正文无效。
           */
          (source: string): readonly LogicalVariable[] => GlobalVariableSchema.read(source),
        )
      : Option.none()
    const declaration: DeviceDeclaration = {
      ...assembly.declarations.declare(relativePath, [
        relativePath,
        deviceJsonRelativePath,
        ...[varsRelativePath].filter((varsFileRelativePath: string): boolean =>
          files.has(varsFileRelativePath),
        ),
      ]),
      parentId: carrier.id,
      deviceId: entry.deviceId,
      deviceType: entry.deviceType,
      variables,
      fields: {
        logicName: metadata.logicName,
        mechFileGuid: metadata.mechFileGuid,
        stickToBone: metadata.stickToBone,
      },
    }
    const device: LogicalDevice = new LogicalDevice(declaration)
    for (const child of Option.getOrThrow(
      Option.fromNullishOr(assembly.declarations.listings.get(relativePath)),
    )) {
      const name: string = posix.basename(child.relativePath)
      if (child.kind === EntityFileKind.Directory && LogicalEntityPaths.isScriptGroupName(name)) {
        this.group(child.relativePath, device, assembly, files)
      }
    }
    assembly.add(device)
  }

  /**
   * @anchor logical-script-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本清单或内联路径装配失败。
   */
  private group(
    relativePath: string,
    device: LogicalDevice,
    assembly: EntityAssembly,
    files: ReadonlyMap<string, EntityFileMetadata>,
  ): void {
    const listRelativePath: string = LogicalEntityPaths.scriptList(relativePath)
    if (!files.has(listRelativePath)) {
      assembly.diagnose(
        LogicalDiagnosticKind.MissingFile,
        listRelativePath,
        [],
        '脚本清单缺失，保留原始目录',
      )
      return
    }
    const parsed: Option.Option<ScriptGroup<ScriptEntry>> = this.readStructure(
      listRelativePath,
      assembly,
      /**
       * @throws {Failure<string, object>} 脚本清单正文无效。
       */
      (source: string): ScriptGroup<ScriptEntry> =>
        ScriptListSchema.read({ directoryName: posix.basename(relativePath), listText: source }),
    )
    if (Option.isNone(parsed)) return
    const entries: LogicalScriptEntry[] = parsed.value.entries.map(
      /**
       * @anchor logical-script-sources
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 内联脚本路径无效。
       */
      (entry: ScriptEntry): LogicalScriptEntry => ({
        name: entry.name,
        origin: entry.origin,
        guid: entry.guid,
        private: entry.isPrivate,
        relativePath:
          entry.origin === ScriptOrigin.Inline
            ? Option.some(LogicalEntityPaths.inlineScript(relativePath, entry.name))
            : Option.none(),
      }),
    )
    const group: LogicalScriptGroup = new LogicalScriptGroup({
      ...assembly.declarations.declare(relativePath, [relativePath, listRelativePath]),
      parentId: device.id,
      eventName: parsed.value.eventName,
      entries,
    })
    assembly.add(group)
    for (const entry of entries) {
      if (Option.isNone(entry.relativePath)) continue
      const sourceRelativePath: string = entry.relativePath.value
      if (!files.has(sourceRelativePath)) {
        assembly.diagnose(
          LogicalDiagnosticKind.MissingFile,
          sourceRelativePath,
          [listRelativePath],
          '清单声明的内联脚本不存在',
        )
        continue
      }
      if (assembly.declarations.claimed.has(sourceRelativePath)) {
        assembly.error(
          sourceRelativePath,
          new Failure('logical-entity-sources', '脚本清单重复名称', {}),
        )
        continue
      }
      assembly.add(
        new LogicalInlineScript({
          ...assembly.declarations.declare(sourceRelativePath, [sourceRelativePath]),
          parentId: group.id,
        }),
      )
    }
  }

  private readStructure<Value>(
    relativePath: string,
    assembly: EntityAssembly,
    parse: (text: string) => Value,
  ): Option.Option<Value> {
    const source: string = this.files.text(relativePath)
    const parsed: Result.Result<Value, Error> = Result.try({
      try: (): Value => parse(source),
      catch: WorkspaceFailure.from,
    })
    if (Result.isSuccess(parsed)) return Option.some(parsed.success)
    assembly.error(relativePath, parsed.failure)
    return Option.none()
  }

  /** @anchor logical-entity-sources */
  private static isDeviceDirectory(relativePath: string): boolean {
    const name: string = posix.basename(relativePath)
    const value: number = Number(name)
    return Number.isInteger(value) && value >= 0 && String(value) === name
  }
}
