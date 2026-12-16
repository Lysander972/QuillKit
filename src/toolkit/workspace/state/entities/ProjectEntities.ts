import { BomPolicy, FileText } from '../../../foundation/text/FileText.ts'
import { RuntimeObservation, RuntimeStage } from '../../compute/performance/RuntimePerformance.ts'
import {
  Failure,
  FailureGroup,
  QuillKitException,
  WorkspaceFailure,
} from '../../../foundation/failures/Failure.ts'
import type { EntityReadBaseline } from '../../../project/LogicalEntities.ts'
import { BaselineConflict } from '../../../project/LogicalEntities.ts'
import type { CanvasDocument } from '../../../canvas/CanvasValues.ts'
import { Option, Result } from 'effect'
import pLimit, { type LimitFunction } from 'p-limit'
import { isDeepStrictEqual } from 'node:util'
import { posix } from 'node:path'
import { WorkspacePaths } from '../../../project/WorkspacePaths.ts'
import {
  EntityFileKind,
  type EntitySnapshot,
  type FileEntity,
} from '../../../project/FileEntities.ts'
import { ProjectSettingsParser } from '../../../project/ProjectSettings.ts'
import type { ProjectSettings } from '../../../project/ProjectSettings.ts'
import {
  LogicalEntityId,
  LogicalEntityKind,
  type EntityFileDeclaration,
  type LogicalScriptEntry,
  type LogicalVariable,
  type LogicalEntityOperation,
  type LogicalEntityQuery,
  type LogicalEntitySnapshot,
} from '../../../project/LogicalEntities.ts'
import {
  LogicalDevice,
  LogicalCarrier,
  LogicalEntity,
  LogicalGuidAsset,
  LogicalGuidEntity,
  LogicalScriptGroup,
} from '../../../project/LogicalEntities.ts'
import { ProjectFiles } from '../files/ProjectFiles.ts'
import type { FileCapture, ProjectFileTree } from '../files/ProjectFileTree.ts'
import { DerivedViewPaths } from '../../../project/DerivedViewPaths.ts'
import { EntitySources } from './sources/EntitySources.ts'
import { EntityState } from './EntityState.ts'
import { DerivedEntityChange, EntityChange } from './transactions/EntityChange.ts'
import { LogicalEntitySources, type SemanticReadInput } from './sources/LogicalEntitySources.ts'
import { EntityOperations } from './transactions/EntityOperations.ts'
import type { FileMetadata } from '../files/FileContracts.ts'
import type { FormatEntity } from './formats/FormatEntity.ts'
import { DeviceEntity } from './formats/DeviceEntity.ts'
import { CanvasEntity } from './formats/CanvasEntity.ts'
import { CarrierViewEntity } from './formats/ToolkitEntity.ts'
import {
  CarrierKind,
  CarrierStructure,
  type CarrierStructureSources,
} from '../../../project/CarrierStructure.ts'
import type { CarrierTsLink } from '../../../project/CarrierTs.ts'
import { LogicalEntityPaths } from '../../../project/LogicalEntityPaths.ts'
import { CanvasConverter } from '../../../canvas/CanvasConverter.ts'
import type { ScriptEntity } from './formats/ScriptEntity.ts'
import { EntityCanvasResources } from './sources/EntityCanvasResources.ts'
import type { FileReference } from '../../../project/FileEntities.ts'
import {
  SemanticAssembly,
  type SemanticAssemblyInput,
  type SemanticDevice,
} from '../../../script/semantic/SemanticAssembly.ts'
import type { EntitySourceFiles } from './sources/EntitySources.ts'
import { WorkspaceMaintenance } from './transactions/WorkspaceMaintenance.ts'
import {
  type EntitySemanticSnapshot,
  type EntityLintSnapshot,
  type ScriptParseFailure,
} from './sources/EntityReadBaseline.ts'
import type { SemanticPlatformInput } from '../../../script/semantic/SdkDocument.ts'
class EntityGeneration {
  readonly #candidates: WeakMap<EntityCandidate, EntityChange> = new WeakMap()
  public readonly canvasResources: EntityCanvasResources
  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner EntityGeneration.semantics
   * @cache-eviction 随文件代释放，仅在同代并发读取间共享一次语义组装。
   */
  private semanticResult: Option.Option<PublishedSemantic> = Option.none()

  public constructor(
    public readonly files: ProjectFileTree,
    public readonly raw: EntitySnapshot,
    public readonly logicalSources: LogicalEntitySources,
  ) {
    this.canvasResources = new EntityCanvasResources(files)
  }

  /**
   * @anchor semantic-read-input
   * @throws {QuillKitException} 已发布语义装载失败。
   */
  public semantics(load: () => PublishedSemantic): PublishedSemantic {
    if (Option.isSome(this.semanticResult)) return this.semanticResult.value
    const result: PublishedSemantic = load()
    this.semanticResult = Option.some(result)
    return result
  }

  /**
   * @anchor entity-candidates
   * @throws {QuillKitException} 候选画布或基线读取失败。
   */
  public issue(change: EntityChange): EntityCandidate {
    const candidate: EntityCandidate = Object.freeze({
      get readBaseline(): EntityReadBaseline {
        return structuredClone(change.readBaseline)
      },
      canvases: change.changedCanvases(),
      includeFiles: change.includeFiles.bind(change),
    })
    this.#candidates.set(candidate, change)
    return candidate
  }

  public claim(candidate: EntityCandidate): EntityChange {
    const change: EntityChange = Option.getOrThrowWith(
      Option.fromUndefinedOr(this.#candidates.get(candidate)),
      (): Error => new BaselineConflict('候选所属文件代已结束', {}),
    )
    return change
  }
}

/** @anchor runtime-convergence-contract */
export interface EntityRefreshResult {
  readonly sourceChanged: boolean
  readonly snapshot: LogicalEntitySnapshot
  readonly baseline: EntityReadBaseline
  readonly updatedEntityIds: readonly string[]
  readonly removedEntityIds: readonly string[]
  readonly derivedViewRelativePaths: readonly string[]
}

/** @anchor entity-runtime */
export interface EntityCommitResult {
  readonly written: boolean
  readonly changedRelativePaths: readonly string[]
  readonly reread: EntityRefreshResult
  readonly baseline: EntityReadBaseline
  readonly snapshot: EntitySnapshot
}

/** @anchor view-source-classification */
export interface EntityFileChanges {
  readonly sourceDirectoryRelativePaths: readonly string[]
  readonly derivedViewRelativePaths: readonly string[]
}

/** @anchor semantic-read-input */
export interface DeviceEditSource {
  readonly device: DeviceEntity
  readonly assembly: SemanticAssemblyInput
}

interface GuidLookup {
  readonly kind: 'guid'
  readonly guids: readonly string[]
}

interface ManagedTextSource {
  readonly owner: LogicalEntity
  readonly text: string
}

export interface ViewCreationTarget {
  readonly kind: LogicalEntityKind
  readonly relativePath: string
}

/** @anchor entity-candidates */
export interface EntityCandidate {
  readonly readBaseline: EntityReadBaseline
  readonly canvases: ReturnType<EntityChange['changedCanvases']>
  includeFiles(files: EntityReadBaseline['files']): void
}

interface NameLookup {
  readonly kind: 'name'
  readonly pattern: string
  readonly kinds: readonly string[]
  readonly limit: number
}

export interface EntityMatch {
  readonly id: string
  readonly kind: LogicalEntityKind
  readonly name: string
  readonly relativePath: string
  readonly guid: Option.Option<string>
}

interface OutlineScript {
  readonly name: string
  readonly private: boolean
  readonly guid: Option.Option<string>
}

interface OutlineGroup {
  readonly group_name: string
  readonly event: Option.Option<string>
  readonly scripts: readonly OutlineScript[]
}

interface OutlineVariable {
  readonly name: string
  readonly type: string
  readonly comment: Option.Option<string>
}

interface DeviceOutline {
  readonly deviceId: string
  readonly deviceRelativePath: string
  readonly groups: readonly OutlineGroup[]
  readonly globals: readonly OutlineVariable[]
}

interface SdkDeclaration {
  readonly text: string
  readonly revision: string
}

interface IndexedSemanticSnapshot extends EntitySemanticSnapshot {
  readonly byId: ReadonlyMap<string, SemanticDevice>
  readonly scriptFiles: ReadonlyMap<string, readonly EntityFileDeclaration[]>
}

interface PublishedSemantic {
  readonly input: SemanticReadInput
  readonly lint: EntityLintSnapshot
  readonly snapshot: Result.Result<IndexedSemanticSnapshot, Error>
}

/** @anchor entity-runtime */
/** @ioc-factory ProjectEntities.make */
export class ProjectEntities {
  private readonly generations: WeakMap<LogicalEntitySnapshot, EntityGeneration> = new WeakMap()
  private readonly origins: WeakMap<FileEntity, EntityGeneration> = new WeakMap()
  public readonly sdkDeclaration: Option.Option<SdkDeclaration>

  private failure: Option.Option<Error> = Option.none()

  private get files(): ProjectFileTree {
    return this.generation.files
  }
  public get canvasResources(): EntityCanvasResources {
    return this.generation.canvasResources
  }

  public canvasResourcesFor(snapshot: LogicalEntitySnapshot): EntityCanvasResources {
    return this.generationFor(snapshot).canvasResources
  }

  private generationFor(snapshot: LogicalEntitySnapshot): EntityGeneration {
    return Option.getOrThrowWith(
      Option.fromUndefinedOr(this.generations.get(snapshot)),
      (): Error => new Failure('project-entities', '逻辑快照未由当前工作区发布', {}),
    )
  }

  private constructor(
    private readonly disk: ProjectFiles,
    private readonly state: EntityState,
    private readonly stateSerial: LimitFunction,
    private generation: EntityGeneration,
    private readonly sdk: Option.Option<SemanticPlatformInput>,
  ) {
    this.bindGeneration(state.logicalSnapshot())
    this.sdkDeclaration = Option.flatMap(
      sdk,
      (input: SemanticPlatformInput): Option.Option<SdkDeclaration> =>
        Option.map(input.declaration, (text: string): SdkDeclaration => ({
          text,
          revision: input.revision,
        })),
    )
  }

  /**
   * @anchor entity-runtime
   * @anchor workspace-entity-refresh-phases
   * @fallback 未注入 SDK 的工作区仍可读取结构与非脚本实体，零件语义读取报告缺失输入。
   * @throws {QuillKitException} 工作区失败。
   */
  public static async make(
    files: ProjectFiles,
    sdk: Option.Option<SemanticPlatformInput>,
  ): Promise<ProjectEntities> {
    const { tree }: FileCapture = await WorkspaceMaintenance.capture(
      files,
      Option.none(),
      Option.none(),
    )
    const raw: EntitySnapshot = new EntitySources(tree).load()
    const sources: LogicalEntitySources = new LogicalEntitySources(tree)
    const logical: LogicalEntitySnapshot = sources.load(raw)
    const state: EntityState = new EntityState()
    const initial: EntitySnapshot = state.replace(raw)
    state.replaceLogical(logical)
    return new ProjectEntities(
      files,
      state,
      pLimit(1),
      new EntityGeneration(tree, initial, sources),
      sdk,
    )
  }

  public [Symbol.asyncDispose](): Promise<void> {
    this.state.close()
    return Promise.resolve()
  }

  /** @anchor entity-runtime */
  public snapshot(): EntitySnapshot {
    if (Option.isSome(this.failure)) throw this.failure.value
    return this.state.snapshot()
  }

  /**
   * @anchor entity-runtime
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-files", { relativePath: string; }>} 快照中没有正文。
   */
  public settings(): ProjectSettings {
    return ProjectSettingsParser.parse(this.files.text(LogicalEntityPaths.settingsRelativePath))
  }

  /**
   * @anchor entity-format-contract
   * @throws {QuillKitException} 工作区失败。
   */
  public device(id: string): DeviceEntity {
    return Option.getOrThrow(Option.fromUndefinedOr(this.devices(this.logicalSnapshot(), [id])[0]))
  }

  /**
   * @anchor semantic-read-input
   * @throws {QuillKitException} 工作区失败。
   */
  public devices(snapshot: LogicalEntitySnapshot, ids: readonly string[]): readonly DeviceEntity[] {
    if (ids.length === 0) return []
    return this.assembleDevices(this.cachedPublishedSemantic(snapshot), ids)
  }

  /**
   * @anchor semantic-read-input
   * @throws {QuillKitException} 工作区失败。
   */
  public readDeviceEdit(id: string): DeviceEditSource {
    const published: PublishedSemantic = this.cachedPublishedSemantic(this.logicalSnapshot())
    return {
      device: Option.getOrThrow(Option.fromUndefinedOr(this.assembleDevices(published, [id])[0])),
      assembly: published.input.assembly,
    }
  }

  /** @anchor semantic-read-input */
  private assembleDevices(
    published: PublishedSemantic,
    ids: readonly string[],
  ): readonly DeviceEntity[] {
    if (Result.isFailure(published.snapshot)) throw published.snapshot.failure
    const {
      entities: snapshot,
      byId,
      scriptFiles,
    }: IndexedSemanticSnapshot = published.snapshot.success
    const tree: ProjectFileTree = this.generationFor(snapshot).files
    return ids.map(
      /**
       * @anchor semantic-read-input
       * @throws {QuillKitException} 零件声明、脚本文件或转换依据读取失败。
       */
      (id: string): DeviceEntity => {
        const declaration: LogicalDevice = snapshot.entity(id).require(LogicalDevice)
        const device: SemanticDevice = Option.getOrThrow(Option.fromUndefinedOr(byId.get(id)))
        const sourceRelativePaths: Set<string> = new Set()
        for (const group of device.context.scriptGroups)
          for (const item of group.entries) sourceRelativePaths.add(item.binding.sourceRelativePath)
        const originals: readonly FileReference[] = [
          ...declaration.files,
          ...snapshot
            .children(declaration)
            .flatMap((child: LogicalEntity): readonly EntityFileDeclaration[] =>
              child instanceof LogicalScriptGroup ? child.files : [],
            ),
          ...Array.from(
            sourceRelativePaths,
            /**
             * @anchor semantic-read-input
             * @throws {QuillKitException} 脚本来源文件声明缺失。
             */
            (relativePath: string): readonly EntityFileDeclaration[] =>
              Option.getOrThrow(Option.fromUndefinedOr(scriptFiles.get(relativePath))),
          ).flat(),
        ].map(
          /**
           * @anchor semantic-read-input
           * @throws {QuillKitException} 零件文件正文不存在。
           */
          (file: EntityFileDeclaration): FileReference => tree.content(file.relativePath),
        )
        return new DeviceEntity(
          declaration,
          device.context,
          originals,
          device.conversionBasis,
          published.input.baseline,
        )
      },
    )
  }

  /**
   * @anchor entity-format-contract
   * @throws {QuillKitException} GUID 未指向独立 Canvas 或指向多个实体。
   */
  public canvas(guid: string): CanvasEntity {
    const snapshot: LogicalEntitySnapshot = this.logicalSnapshot()
    const source: Option.Option<LogicalEntity> = snapshot.guidIndex.find(guid)
    if (
      Option.isSome(source) &&
      source.value instanceof LogicalGuidAsset &&
      source.value.kind === LogicalEntityKind.Canvas
    )
      return this.canvasSource(snapshot, source.value)
    throw new Failure('canvas-guid-unresolved', 'GUID 未指向独立 Canvas: ' + guid, { guid })
  }

  /**
   * @anchor entity-format-contract
   * @throws {Failure<string, object>} Canvas 输入或工程路径无效。
   */
  public canvasSource(snapshot: LogicalEntitySnapshot, source: LogicalGuidAsset): CanvasEntity {
    const result: Result.Result<CanvasEntity, Error> = this.canvasSourceResult(snapshot, source)
    if (Result.isFailure(result)) throw result.failure
    return result.success
  }

  public canvasSourceResult(
    snapshot: LogicalEntitySnapshot,
    source: LogicalGuidAsset,
  ): Result.Result<CanvasEntity, Error> {
    const entity: FileEntity = {
      guid: source.guid,
      relativePath: source.primaryRelativePath,
      revision: Option.getOrThrow(
        Option.fromUndefinedOr(
          source.files.find(
            (file: EntityFileDeclaration): boolean =>
              file.relativePath === source.primaryRelativePath,
          ),
        ),
      ).revision,
      guidRelativePath: source.guidRelativePath,
      guidRevision: Option.getOrThrow(
        Option.fromUndefinedOr(
          source.files.find(
            (file: EntityFileDeclaration): boolean => file.relativePath === source.guidRelativePath,
          ),
        ),
      ).revision,
    }
    return this.readCanvas(snapshot, entity)
  }

  /**
   * @anchor carrier-structure-read
   * @throws {QuillKitException} 载体结构、索引或零件元数据读取失败。
   */
  public carrierView(snapshot: LogicalEntitySnapshot, carrier: LogicalCarrier): CarrierViewEntity {
    const tree: ProjectFileTree = this.generationFor(snapshot).files
    const devices: readonly LogicalDevice[] = snapshot
      .children(carrier)
      .flatMap((child: LogicalEntity): readonly LogicalDevice[] =>
        child instanceof LogicalDevice ? [child] : [],
      )
    const declarations: readonly EntityFileDeclaration[] = [
      ...carrier.files,
      ...devices.flatMap((device: LogicalDevice): readonly EntityFileDeclaration[] =>
        device.files.filter(
          ({ relativePath }: EntityFileDeclaration): boolean =>
            relativePath === device.deviceJsonRelativePath,
        ),
      ),
    ]
    const body: FileReference = tree.content(carrier.primaryRelativePath)
    const index: FileReference = tree.content(carrier.indexRelativePath)
    const map: Option.Option<FileReference> =
      carrier.kind === LogicalEntityKind.Map
        ? Option.some(tree.content(LogicalEntityPaths.carrierMap(carrier.primaryRelativePath)))
        : Option.none()
    const metadata: Map<number, FileReference> = new Map()
    for (const device of devices)
      metadata.set(device.deviceId, tree.content(device.deviceJsonRelativePath))
    const kind: CarrierKind =
      carrier.kind === LogicalEntityKind.Map ? CarrierKind.Map : CarrierKind.Mech
    const sources: CarrierStructureSources = {
      get bytes(): Uint8Array {
        return body.copyBytes()
      },
      index: index.text(BomPolicy.Strip),
      map: Option.map(map, (file: FileReference): string => file.text(BomPolicy.Strip)),
      devices: new Map(
        Array.from(metadata, ([id, file]: [number, FileReference]): [number, string] => [
          id,
          file.text(BomPolicy.Strip),
        ]),
      ),
    }
    return new CarrierViewEntity(
      carrier.id,
      DerivedViewPaths.ts(carrier.primaryRelativePath),
      { files: declarations, directories: carrier.directories, fixedInputs: [] },
      CarrierStructure.decode(
        kind,
        posix.basename(carrier.primaryRelativePath, '.' + kind),
        sources,
      ),
      sources,
      this.carrierLinks(carrier, devices),
    )
  }

  /**
   * @anchor carrier-structure-read
   * @throws {QuillKitException} 载体视图链接路径无效。
   */
  private carrierLinks(
    carrier: LogicalCarrier,
    devices: readonly LogicalDevice[],
  ): readonly CarrierTsLink[] {
    if (Option.isNone(this.sdk)) return []
    const namespaceName: string = SemanticAssembly.pathName(carrier.primaryRelativePath)
    const viewDirectoryRelativePath: string = posix.dirname(
      DerivedViewPaths.ts(carrier.primaryRelativePath),
    )
    const coreType: Option.Option<string> = Option.fromUndefinedOr(
      this.sdk.value.coreDeviceTypes.get(carrier.kind),
    )
    const cores: readonly LogicalDevice[] = devices.filter((device: LogicalDevice): boolean =>
      Option.contains(String(device.deviceType))(coreType),
    )
    return devices.map(
      /**
       * @anchor carrier-structure-read
       * @throws {QuillKitException} 零件视图路径无效。
       */
      (device: LogicalDevice): CarrierTsLink => ({
        id: device.deviceId,
        viewRelativePath: posix.relative(
          viewDirectoryRelativePath,
          DerivedViewPaths.ts(device.primaryRelativePath),
        ),
        namespaceName,
        className: SemanticAssembly.className(device),
        core: carrier.kind === LogicalEntityKind.Mech && cores.length === 1 && cores[0] === device,
      }),
    )
  }

  private readCanvas(
    snapshot: LogicalEntitySnapshot,
    entity: FileEntity,
  ): Result.Result<CanvasEntity, Error> {
    try {
      const bodyFile: EntityFileDeclaration = {
        relativePath: entity.relativePath,
        revision: entity.revision,
      }
      const companionFile: EntityFileDeclaration = {
        relativePath: entity.guidRelativePath,
        revision: entity.guidRevision,
      }
      const files: EntityReadBaseline['files'] = [bodyFile, companionFile]
      const tree: ProjectFileTree = this.generationFor(snapshot).files
      const body: FileReference = tree.content(bodyFile.relativePath)
      const companion: FileReference = tree.content(companionFile.relativePath)
      const document: CanvasDocument = CanvasConverter.fromBinary(body.copyBytes()).withImageSlices(
        snapshot.imageSliceReferences(),
      )
      const dependencies: readonly EntityFileDeclaration[] = document.resourceGuids().flatMap(
        /**
         * @anchor entity-format-contract
         * @throws {QuillKitException} 资源 GUID 指向多个实体。
         */
        (guid: string): readonly EntityFileDeclaration[] => {
          const asset: Option.Option<LogicalEntity> = snapshot.guidIndex.find(guid)
          if (Option.isNone(asset) || !(asset.value instanceof LogicalGuidAsset)) return []
          const companionRelativePath: string = asset.value.guidRelativePath
          return asset.value.files.filter(
            (file: EntityFileDeclaration): boolean => file.relativePath === companionRelativePath,
          )
        },
      )
      return Result.succeed(
        new CanvasEntity(entity, document, [body, companion], {
          files: [...files, ...dependencies],
          directories: [],
          fixedInputs: [],
        }),
      )
    } catch (cause: unknown) {
      if (cause instanceof QuillKitException) {
        return Result.fail(cause)
      } else if (cause instanceof Error) {
        return Result.fail(cause)
      } else {
        throw cause
      }
    }
  }

  /**
   * @anchor entity-format-contract
   * @throws {QuillKitException} 实体不是脚本来源或脚本正文读取失败。
   */
  public scripts(snapshot: LogicalEntitySnapshot, ids: readonly string[]): readonly ScriptEntity[] {
    const generation: EntityGeneration = this.generationFor(snapshot)
    return generation.logicalSources.scripts(generation.files, snapshot, ids)
  }

  /**
   * @anchor entity-format-contract
   * @throws {QuillKitException} 仓库脚本 GUID 解析失败或脚本正文读取失败。
   */
  public repositoryScripts(snapshot: LogicalEntitySnapshot): ReadonlyMap<string, ScriptEntity> {
    snapshot.guidIndex.requireUnique()
    const ids: readonly string[] = snapshot.entities
      .filter(
        (entity: LogicalEntity): boolean =>
          entity instanceof LogicalGuidAsset &&
          entity.kind === LogicalEntityKind.CodeRepositoryScript,
      )
      .map((entity: LogicalEntity): string => entity.id)
    return new Map(
      this.scripts(snapshot, ids).map(
        /**
         * @anchor entity-format-contract
         * @throws {QuillKitException} 仓库脚本 GUID 解析失败。
         */
        (script: ScriptEntity): [string, ScriptEntity] => [
          snapshot.entity(script.id).require(LogicalGuidAsset).guid,
          script,
        ],
      ),
    )
  }

  /**
   * @anchor view-source-classification
   * @anchor derived-view-entity-reconciliation
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public classifyChanges(changedRelativePaths: readonly string[]): EntityFileChanges {
    const sourceDirectories: Set<string> = new Set()
    const derivedViews: Set<string> = new Set()
    for (const changedRelativePath of changedRelativePaths) {
      const relativePath: string = WorkspacePaths.require(changedRelativePath)
      if (DerivedViewPaths.isTestSource(relativePath)) continue
      if (DerivedViewPaths.contains(relativePath)) derivedViews.add(relativePath)
      else {
        sourceDirectories.add(posix.dirname(relativePath))
        // 父目录事件可能覆盖整个派生产物目录。
        if (
          relativePath === '.' ||
          relativePath === posix.dirname(DerivedViewPaths.rootRelativePath)
        )
          derivedViews.add(DerivedViewPaths.rootRelativePath)
      }
    }
    return {
      sourceDirectoryRelativePaths: [...sourceDirectories],
      derivedViewRelativePaths: [...derivedViews],
    }
  }

  /** @anchor entity-runtime */
  public logicalSnapshot(): LogicalEntitySnapshot {
    if (Option.isSome(this.failure)) throw this.failure.value
    return this.state.logicalSnapshot()
  }

  /**
   * @anchor entity-runtime
   * @throws {import('../../../project/GuidFormat.ts').GuidConflictFailure} GUID 指向多个实体。
   */
  public find(request: GuidLookup | NameLookup): readonly EntityMatch[] {
    const snapshot: LogicalEntitySnapshot = this.logicalSnapshot()

    if (request.kind === 'guid')
      return request.guids.flatMap(
        /**
         * @anchor entity-runtime
         * @throws {import('../../../project/GuidFormat.ts').GuidConflictFailure} GUID 指向多个实体。
         */
        (guid: string): readonly EntityMatch[] =>
          Option.toArray(Option.map(snapshot.guidIndex.find(guid), ProjectEntities.match)),
      )
    const results: EntityMatch[] = []
    for (const entity of snapshot.entities) {
      if (results.length === request.limit) break
      if (request.kinds.length > 0 && !request.kinds.includes(entity.kind)) continue
      const match: EntityMatch = ProjectEntities.match(entity)
      if (match.name.includes(request.pattern)) results.push(match)
    }
    return results
  }

  private static match(this: void, entity: LogicalEntity): EntityMatch {
    return {
      id: entity.id,
      kind: entity.kind,
      name:
        entity instanceof LogicalDevice && Option.isSome(entity.fields.logicName)
          ? entity.fields.logicName.value
          : posix.parse(entity.primaryRelativePath).name,
      relativePath: entity.primaryRelativePath,
      guid: entity instanceof LogicalGuidEntity ? Option.some(entity.guid) : Option.none(),
    }
  }

  /**
   * @anchor entity-runtime
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public outline(deviceRelativePath: string): DeviceOutline {
    const snapshot: LogicalEntitySnapshot = this.logicalSnapshot()

    const device: LogicalDevice = snapshot
      .entity(
        LogicalEntityId.fromPath(
          LogicalEntityKind.Device,
          WorkspacePaths.require(deviceRelativePath),
        ),
      )
      .require(LogicalDevice)
    return {
      deviceId: device.id,
      deviceRelativePath: device.primaryRelativePath,
      groups: snapshot.children(device).flatMap((entity: LogicalEntity): DeviceOutline['groups'] =>
        entity instanceof LogicalScriptGroup
          ? [
              {
                group_name: posix.basename(entity.primaryRelativePath),
                event: entity.eventName,
                scripts: entity.entries.map(
                  (
                    entry: LogicalScriptEntry,
                  ): DeviceOutline['groups'][number]['scripts'][number] => ({
                    name: entry.name,
                    private: entry.private,
                    guid: entry.guid,
                  }),
                ),
              },
            ]
          : [],
      ),
      globals: Option.toArray(device.variables)
        .flat()
        .map((variable: LogicalVariable): DeviceOutline['globals'][number] => ({
          name: variable.name,
          type: variable.typeName,
          comment: variable.comment,
        })),
    }
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  public lintSnapshot(
    snapshot: LogicalEntitySnapshot = this.state.logicalSnapshot(),
  ): EntityLintSnapshot {
    return this.cachedPublishedSemantic(snapshot).lint
  }

  /**
   * @anchor entity-runtime
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-files", { relativePath: string; }>} 快照中没有正文。
   */
  public scriptListSource(snapshot: LogicalEntitySnapshot, group: LogicalScriptGroup): string {
    return this.generationFor(snapshot).files.text(group.listRelativePath)
  }

  /**
   * @anchor game-test-source-read
   * @throws {Failure<"game-test-missing", { relativePath: string; }>} 找不到测试文件。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"game-test-source", { relativePath: string; }>} 测试用例必须是保留区内的 TS 文件。
   * @throws {Failure<"project-files", { relativePath: string; }>} 快照中没有正文。
   */
  public readGameTestSource(relativePath: string): string {
    const sourceRelativePath: string = ProjectEntities.gameTestFile(relativePath)
    if (Option.isNone(this.files.find(sourceRelativePath)))
      throw new Failure('game-test-missing', '找不到测试文件', { relativePath })
    return this.files.content(sourceRelativePath).text(BomPolicy.Preserve)
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} 逻辑快照属主查询失败。
   */
  public managedSource(relativePath: string): boolean {
    return Option.exists(
      this.logicalSnapshot().owner(relativePath),
      (owner: LogicalEntity): boolean =>
        owner.kind !== LogicalEntityKind.Resource &&
        owner.kind !== LogicalEntityKind.RawFile &&
        owner.files.some(
          (file: EntityFileDeclaration): boolean => file.relativePath === relativePath,
        ),
    )
  }

  /**
   * @anchor entity-runtime
   * @throws {Failure<"editing", { relativePath: string; }>} 二进制工程文件请通过对应视图修改。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-files", { relativePath: string; }>} 快照中没有正文。
   */
  public textSource(snapshot: LogicalEntitySnapshot, relativePath: string): ManagedTextSource {
    const owner: LogicalEntity = Option.getOrThrow(snapshot.owner(relativePath))
    if (!FileText.isTextFile(relativePath))
      throw new Failure('editing', '二进制工程文件请通过对应视图修改。', {
        relativePath,
      })
    return {
      owner,
      text: this.generationFor(snapshot).files.text(relativePath),
    }
  }

  /**
   * @anchor game-test-source-read
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"game-test-source", { relativePath: string; }>} 测试用例必须是保留区内的 TS 文件。
   */
  private static gameTestFile(relativePath: string): string {
    const sourceRelativePath: string = WorkspacePaths.require(relativePath)
    if (!DerivedViewPaths.isTestFile(sourceRelativePath))
      throw new Failure('game-test-source', '测试用例必须是保留区内的 TS 文件', { relativePath })
    return sourceRelativePath
  }

  /**
   * @anchor game-test-source-read
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public gameTestSources(): readonly string[] {
    const root: Option.Option<FileMetadata> = this.files.find(
      DerivedViewPaths.testSourcesRelativePath,
    )
    if (Option.isNone(root)) return []
    const pending: string[] = [root.value.relativePath]
    const found: string[] = []
    for (const directory of pending) {
      const entries: readonly FileMetadata[] = this.files.directory(directory)
      for (const entry of entries) {
        if (entry.kind === EntityFileKind.Directory) pending.push(entry.relativePath)
        else if (DerivedViewPaths.isTestFile(entry.relativePath)) found.push(entry.relativePath)
      }
    }
    return found.sort()
  }

  /**
   * @anchor game-test-source-read
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"game-test-source", { relativePath: string; }>} 测试用例必须是保留区内的 TS 文件。
   */
  public patchGameTestSource(
    relativePath: string,
    transform: (text: string) => Promise<string>,
    creation: Option.Option<string>,
  ): Promise<boolean> {
    return this.stateSerial(
      /**
       * @anchor game-test-source-read
       * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
       * @throws {Failure<"game-test-source", { relativePath: string; }>} 测试用例必须是保留区内的 TS 文件。
       * @throws {QuillKitException} 工作区失败。
       */
      async (): Promise<boolean> => {
        const sourceRelativePath: string = ProjectEntities.gameTestFile(relativePath)
        const parentRelativePath: string = posix.dirname(sourceRelativePath)
        await this.publish([parentRelativePath])
        const existing: Option.Option<FileMetadata> = this.files.find(sourceRelativePath)
        const missing: string[] = []
        let directory: string = parentRelativePath
        while (!this.files.hasDirectory(directory)) {
          missing.push(directory)
          directory = posix.dirname(directory)
        }
        const change: EntityChange = EntityChange.open(
          this.files,
          sourceRelativePath,
          Option.toArray(existing),
          [
            {
              relativePath: directory,
              entries: this.files
                .directory(directory)
                .map((entry: FileMetadata): string => entry.relativePath),
            },
          ],
        )
        if (Option.isNone(existing)) {
          const text: string = Option.getOrThrowWith(
            creation,
            (): Error => new Failure('game-test-missing', '找不到测试文件', { relativePath }),
          )
          for (const ancestor of missing.reverse()) change.createDirectory(ancestor)
          change.create(sourceRelativePath, FileText.encode(text, BomPolicy.Preserve))
        } else {
          const text: string = await transform(
            FileText.decode(change.readBytes(sourceRelativePath), BomPolicy.Preserve),
          )
          change.write(sourceRelativePath, FileText.encode(text, BomPolicy.Preserve))
        }
        try {
          return (await change.commit(this.disk)).length > 0
        } finally {
          await this.publish([parentRelativePath], Option.some(change))
        }
      },
    )
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  public readPublishedSemantics(snapshot: LogicalEntitySnapshot): EntitySemanticSnapshot {
    const result: Result.Result<EntitySemanticSnapshot, Error> =
      this.cachedPublishedSemantic(snapshot).snapshot
    if (Result.isFailure(result)) throw result.failure
    return result.success
  }

  /**
   * @anchor semantic-read-input
   * @throws {QuillKitException} 工作区缺少 SDK 或已发布语义装载失败。
   */
  private cachedPublishedSemantic(snapshot: LogicalEntitySnapshot): PublishedSemantic {
    const sdk: SemanticPlatformInput = Option.getOrThrowWith(
      this.sdk,
      (): Error => new Failure('workspace-sdk-missing', '工作区缺少 SDK 平台输入', {}),
    )
    const generation: EntityGeneration = this.generationFor(snapshot)
    return generation.semantics(
      /**
       * @anchor semantic-read-input
       * @throws {QuillKitException} 已发布语义快照装配失败。
       */
      (): PublishedSemantic =>
        ProjectEntities.readPublishedSemantic(
          generation.logicalSources.semanticInput(snapshot, sdk),
        ),
    )
  }

  /**
   * @anchor semantic-read-input
   * @throws {QuillKitException} 已发布语义快照装配失败。
   */
  private static readPublishedSemantic(input: SemanticReadInput): PublishedSemantic {
    const lint: EntityLintSnapshot = {
      entities: input.assembly.entities,
      analysis: input.assembly.analysis,
      platform: input.assembly.platform,
      devices: SemanticAssembly.devices(input.assembly),
      baseline: input.baseline,
      scriptFailures: input.scriptFailures,
    }
    return {
      input,
      lint,
      snapshot: Result.try({
        try:
          /**
           * @anchor semantic-read-input
           * @throws {QuillKitException} 脚本解析失败或语义解析失败。
           */
          (): IndexedSemanticSnapshot => {
            const failure: Option.Option<ScriptParseFailure> = Option.fromUndefinedOr(
              input.scriptFailures[0],
            )
            if (Option.isSome(failure)) throw failure.value.cause
            const snapshot: LogicalEntitySnapshot = lint.entities
            const devices: EntitySemanticSnapshot['devices'] = SemanticAssembly.resolve(
              input.assembly,
              lint.devices,
            )
            const byId: Map<string, SemanticDevice> = new Map(
              devices.map((device: SemanticDevice): [string, SemanticDevice] => [
                device.declaration.id,
                device,
              ]),
            )
            const scriptFiles: ReadonlyMap<string, readonly EntityFileDeclaration[]> = new Map(
              snapshot.entities
                .filter(
                  (entity: LogicalEntity): boolean =>
                    entity.kind === LogicalEntityKind.InlineScript ||
                    entity.kind === LogicalEntityKind.CodeRepositoryScript,
                )
                .map((entity: LogicalEntity): [string, readonly EntityFileDeclaration[]] => [
                  entity.primaryRelativePath,
                  entity.files,
                ]),
            )
            return { ...lint, devices, byId, scriptFiles }
          },
        catch: WorkspaceFailure.from,
      }),
    }
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  public publishedSemanticSnapshot(): EntitySemanticSnapshot {
    return this.readPublishedSemantics(this.logicalSnapshot())
  }

  /** @anchor entity-runtime */
  public fail(cause: Error): Promise<void> {
    return this.stateSerial((): void => {
      this.failure = Option.some(cause)
    })
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} GUID 指向多个实体。
   */
  public query(query: LogicalEntityQuery): readonly LogicalEntity[] {
    return this.logicalSnapshot().query(query)
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} 实体操作准备失败。
   */
  public prepareOperation(
    baseline: LogicalEntitySnapshot,
    operation: LogicalEntityOperation,
  ): EntityCandidate {
    return this.prepareOperations(
      baseline,
      baseline.entity(operation.subjectId).primaryRelativePath,
      [operation],
      {
        files: [],
        directories: [],
        fixedInputs: [],
      },
    )
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} 实体操作准备失败。
   */
  public prepareOperations(
    snapshot: LogicalEntitySnapshot,
    relativePath: string,
    operations: readonly LogicalEntityOperation[],
    baseline: EntityReadBaseline,
  ): EntityCandidate {
    const generation: EntityGeneration = this.generationFor(snapshot)
    return generation.issue(
      EntityOperations.prepare(generation.files, snapshot, relativePath, operations, baseline),
    )
  }

  /**
   * @anchor entity-candidates
   * @throws {QuillKitException} 候选分析或语义读取失败。
   */
  public analyzeCandidate(candidate: EntityCandidate): SemanticAssemblyInput {
    const generation: EntityGeneration = this.generation
    const sdk: SemanticPlatformInput = Option.getOrThrowWith(
      this.sdk,
      (): Error => new Failure('project-entities', '候选分析缺少工作区 SDK 平台输入', {}),
    )
    const change: EntityChange = generation.claim(candidate)
    return change.analyze(
      /**
       * @anchor entity-candidates
       * @throws {QuillKitException} 候选语义输入装配失败。
       */
      (files: EntitySourceFiles): SemanticReadInput =>
        this.candidateInput(files, generation, change.affectedDirectories(), sdk),
    )
  }

  /**
   * @anchor entity-candidates
   * @throws {QuillKitException} 候选逻辑快照或语义输入装配失败。
   */
  private candidateInput(
    files: EntitySourceFiles,
    previous: EntityGeneration,
    directories: readonly string[],
    sdk: SemanticPlatformInput,
  ): SemanticReadInput {
    const logical: LogicalEntitySources = new LogicalEntitySources(files)
    const snapshot: LogicalEntitySnapshot = logical.load(
      new EntitySources(files).refreshMany(previous.raw, directories),
    )
    logical.retainScripts(snapshot, previous.logicalSources)
    return logical.semanticInput(snapshot, sdk)
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} 实体状态未就绪。
   */
  public resolve(guid: string): Option.Option<FileEntity> {
    this.snapshot()
    return this.state.resolve(guid)
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} 实体正文读取失败。
   */
  public read(entity: FileEntity): Uint8Array {
    return Option.getOrThrow(Option.fromUndefinedOr(this.origins.get(entity))).files.read(
      entity.relativePath,
    )
  }

  private bindGeneration(snapshot: LogicalEntitySnapshot): void {
    this.generations.set(snapshot, this.generation)
    for (const entity of this.generation.raw.entities) this.origins.set(entity, this.generation)
  }

  /**
   * @anchor host-preview-display
   * @throws {QuillKitException} Canvas 实体未命中。
   */
  public canvasId(canvasRelativePath: string): string {
    return Option.getOrThrowWith(
      this.findCanvasId(canvasRelativePath),
      (): Error =>
        new Failure('project-entities', 'Canvas 实体未命中：' + canvasRelativePath, {
          relativePath: canvasRelativePath,
        }),
    )
  }

  /**
   * @anchor host-preview-display
   * @throws {QuillKitException} 视图来源路径无效。
   */
  public viewCreationTarget(viewRelativePath: string): Option.Option<ViewCreationTarget> {
    const carrier: Option.Option<string> = DerivedViewPaths.carrierSource(viewRelativePath)
    if (Option.isSome(carrier))
      return Option.some({
        kind: LogicalGuidEntity.kind(carrier.value, true),
        relativePath: carrier.value,
      })
    const canvas: Option.Option<string> = DerivedViewPaths.canvasSource(viewRelativePath)
    if (Option.isNone(canvas) || Option.isSome(this.findCanvasId(canvas.value)))
      return Option.none()
    return Option.some({ kind: LogicalEntityKind.Canvas, relativePath: canvas.value })
  }

  /**
   * @anchor host-preview-display
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范或 Canvas 来源无效。
   */
  private findCanvasId(canvasRelativePath: string): Option.Option<string> {
    const snapshot: EntitySnapshot = this.snapshot()

    const relativePath: string = WorkspacePaths.require(canvasRelativePath)
    if (posix.extname(relativePath) !== '.canvas')
      throw new Failure('project-entities', 'Canvas 展示来源必须是独立 Canvas', {})
    return Option.map(
      Option.fromUndefinedOr(
        snapshot.entities.find(
          (entity: FileEntity): boolean => entity.relativePath === relativePath,
        ),
      ),
      (entity: FileEntity): string => entity.guid,
    )
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} 候选范围或写入路径无效。
   */
  public prepare(entity: FileEntity, bytes: Uint8Array): EntityCandidate {
    const generation: EntityGeneration = Option.getOrThrow(
      Option.fromUndefinedOr(this.origins.get(entity)),
    )
    return generation.issue(EntityChange.prepare(generation.files, entity, bytes))
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} 实体写入、刷新或提交组合失败。
   */
  public async commit(
    candidate: EntityCandidate,
    onReread: Option.Option<(result: EntityRefreshResult) => Promise<void>> = Option.none(),
  ): Promise<EntityCommitResult> {
    let reread: Option.Option<EntityRefreshResult> = Option.none()
    try {
      return await this.stateSerial(
        /**
         * @anchor entity-runtime
         * @throws {QuillKitException} 实体写入、刷新或提交组合失败。
         */
        async (): Promise<EntityCommitResult> => {
          const change: EntityChange = this.generation.claim(candidate)
          const previous: LogicalEntitySnapshot = this.state.logicalSnapshot()
          const write: Result.Result<readonly string[], Error> = await RuntimeObservation.measure(
            RuntimeStage.SourceWrite,
            /**
             * @anchor entity-runtime
             * @throws {QuillKitException} 候选提交写入失败。
             */
            (): Promise<readonly string[]> => change.commit(this.disk),
          ).then(Result.succeed, (error: unknown): Result.Result<never, Error> =>
            Result.fail(WorkspaceFailure.from(error)),
          )
          try {
            await RuntimeObservation.measure(
              RuntimeStage.EntityRefresh,
              /**
               * @anchor entity-runtime
               * @throws {QuillKitException} 提交后刷新失败。
               */
              async (): Promise<void> => {
                const sourceChanged: boolean = await this.publish(
                  change.affectedDirectories(),
                  Option.some(change),
                )
                reread = Option.some(
                  this.changesBetween(
                    Option.some(previous),
                    this.state.logicalSnapshot(),
                    [],
                    sourceChanged,
                  ),
                )
              },
            )
          } catch (cause: unknown) {
            if (cause instanceof Error) {
              if (Result.isFailure(write))
                throw new FailureGroup(
                  'entity-commit',
                  '实体写入和刷新均失败',
                  [write.failure, cause],
                  { cause },
                )
              throw cause
            } else {
              throw cause
            }
          }
          if (Result.isFailure(write)) throw write.failure
          const changedRelativePaths: readonly string[] = write.success
          return {
            written: changedRelativePaths.length !== 0,
            changedRelativePaths,
            reread: Option.getOrThrow(reread),
            baseline: change.readBaseline,
            snapshot: this.state.snapshot(),
          }
        },
      )
    } finally {
      if (Option.isSome(reread) && Option.isSome(onReread)) await onReread.value(reread.value)
    }
  }

  /**
   * @anchor derived-view-entity-reconciliation
   * @throws {QuillKitException} 产物超出派生目录、编码失败或写入失败。
   */
  public commitDerived(products: ReadonlyMap<string, Promise<FormatEntity>>): Promise<void> {
    return this.stateSerial(
      /**
       * @anchor derived-view-entity-reconciliation
       * @throws {QuillKitException} 产物超出派生目录、编码失败或写入失败。
       */
      (): Promise<void> => new DerivedEntityChange(this.disk).commit(products),
    )
  }

  /**
   * @anchor entity-runtime
   * @anchor workspace-entity-refresh-phases
   * @throws {QuillKitException} 工程扫描、自愈或路径校验失败。
   */
  public refresh(
    changedRelativePaths: readonly string[],
    reconcile: boolean = false,
  ): Promise<EntityRefreshResult> {
    return this.stateSerial(
      /**
       * @anchor workspace-entity-refresh-phases
       * @throws {QuillKitException} 工程扫描、自愈或路径校验失败。
       */
      async (): Promise<EntityRefreshResult> => {
        const changes: EntityFileChanges = this.classifyChanges(changedRelativePaths)
        const previous: LogicalEntitySnapshot = this.state.logicalSnapshot()
        const directories: string[] = [
          ...changes.sourceDirectoryRelativePaths,
          ...changedRelativePaths
            .filter((path: string): boolean => DerivedViewPaths.isTestSource(path))
            .map((relativePath: string): string => posix.dirname(relativePath)),
        ]
        const affected: readonly string[] = [
          ...directories,
          ...changes.derivedViewRelativePaths.map((relativePath: string): string =>
            posix.dirname(relativePath),
          ),
        ]
        const recovering: boolean = Option.isSome(this.failure)
        const previousFiles: ProjectFileTree = this.disk.current
        const sourceChanged: boolean = await this.publish(affected, Option.none(), reconcile)
        const verifyDelivery: boolean =
          recovering || (reconcile && previousFiles !== this.disk.current)
        return this.changesBetween(
          Option.some(previous),
          this.state.logicalSnapshot(),
          verifyDelivery ? [DerivedViewPaths.rootRelativePath] : changes.derivedViewRelativePaths,
          sourceChanged,
        )
      },
    )
  }

  /** @anchor workspace-entity-refresh-phases */
  public initialViewChanges(): EntityRefreshResult {
    const current: LogicalEntitySnapshot = this.logicalSnapshot()
    RuntimeObservation.count('entityCount', current.entities.length)
    RuntimeObservation.count(
      'scriptCount',
      current.entities.filter(
        (entity: LogicalEntity): boolean =>
          entity.kind === LogicalEntityKind.InlineScript ||
          entity.kind === LogicalEntityKind.CodeRepositoryScript,
      ).length,
    )
    RuntimeObservation.count(
      'canvasCount',
      current.entities.filter(
        (entity: LogicalEntity): boolean => entity.kind === LogicalEntityKind.Canvas,
      ).length,
    )
    return this.changesBetween(Option.none(), current, [DerivedViewPaths.rootRelativePath], true)
  }

  /** @anchor workspace-entity-refresh-phases */
  private changesBetween(
    previous: Option.Option<LogicalEntitySnapshot>,
    current: LogicalEntitySnapshot,
    derivedViewRelativePaths: readonly string[],
    sourceChanged: boolean,
  ): EntityRefreshResult {
    const updatedEntityIds: string[] = []
    const removedEntityIds: string[] = []
    if (sourceChanged) {
      for (const entity of current.entities) {
        if (
          Option.isNone(previous) ||
          !Option.exists(previous.value.findEntity(entity.id), (prior: LogicalEntity): boolean =>
            isDeepStrictEqual(prior, entity),
          )
        )
          updatedEntityIds.push(entity.id)
      }
      if (Option.isSome(previous))
        for (const entity of previous.value.entities)
          if (Option.isNone(current.findEntity(entity.id))) removedEntityIds.push(entity.id)
    }
    return {
      snapshot: current,
      sourceChanged,
      baseline: {
        files: current.entities.flatMap(
          (entity: LogicalEntity): EntityReadBaseline['files'] => entity.files,
        ),
        directories: current.entities.flatMap(
          (entity: LogicalEntity): EntityReadBaseline['directories'] => entity.directories,
        ),
        fixedInputs: Option.toArray(
          Option.map(
            this.sdk,
            (sdk: SemanticPlatformInput): EntityReadBaseline['fixedInputs'][number] => ({
              name: 'sdk',
              revision: sdk.revision,
            }),
          ),
        ),
      },
      derivedViewRelativePaths,
      updatedEntityIds,
      removedEntityIds,
    }
  }

  /**
   * @anchor entity-runtime
   * @throws {QuillKitException} 工程扫描、自愈或路径校验失败。
   */
  private async publish(
    directoryRelativePaths: readonly string[],
    delivered: Option.Option<EntityChange> = Option.none(),
    reconcile: boolean = false,
  ): Promise<boolean> {
    try {
      const { tree, sourceDirectories }: FileCapture = await WorkspaceMaintenance.capture(
        this.disk,
        Option.some(Option.isSome(this.failure) ? this.files : this.disk.current),
        reconcile || Option.isSome(this.failure)
          ? Option.none()
          : Option.some(directoryRelativePaths),
        delivered,
      )
      const sourceChanged: boolean = sourceDirectories.size > 0
      if (sourceChanged) this.publishTree(tree, [...sourceDirectories], delivered)
      this.failure = Option.none()
      return sourceChanged
    } catch (cause: unknown) {
      if (cause instanceof Error) {
        this.failure = Option.some(cause)
        throw cause
      } else {
        throw cause
      }
    }
  }

  /**
   * @throws {QuillKitException} 工作区失败。
   */
  private publishTree(
    tree: ProjectFileTree,
    directories: readonly string[],
    delivered: Option.Option<EntityChange>,
  ): void {
    const raw: EntitySnapshot = new EntitySources(tree).refreshMany(
      this.state.snapshot(),
      directories,
    )
    const sources: LogicalEntitySources = new LogicalEntitySources(tree)
    const logical: LogicalEntitySnapshot = sources.load(raw)
    sources.retainScripts(
      logical,
      this.generation.logicalSources,
      Option.flatMap(delivered, (change: EntityChange): Option.Option<SemanticReadInput> =>
        change.publishedInput(logical),
      ),
    )
    const publishedRaw: EntitySnapshot = this.state.replace(raw)
    const published: LogicalEntitySnapshot = this.state.replaceLogical(logical)
    this.generation = new EntityGeneration(tree, publishedRaw, sources)
    this.bindGeneration(published)
  }
}
