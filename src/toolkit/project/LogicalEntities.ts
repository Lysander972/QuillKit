import { Failure } from '../foundation/failures/Failure.ts'
import { isDeepStrictEqual } from 'node:util'
import { posix } from 'node:path'
import { Option } from 'effect'
import type { ProjectSettings } from './ProjectSettings.ts'
import { WorkspacePaths } from './WorkspacePaths.ts'
import { GuidFormat, GuidIndex } from './GuidFormat.ts'
import { LogicalEntityPaths } from './LogicalEntityPaths.ts'
import {
  CarrierKind,
  CarrierStructure,
  type CarrierStructureSources,
  type StructureView,
} from './CarrierStructure.ts'

/** @anchor logical-entity-shape */
export enum LogicalEntityKind {
  Root = 'root',
  Directory = 'directory',
  Map = 'map',
  Mech = 'mech',
  Device = 'device',
  ScriptGroup = 'script-group',
  InlineScript = 'inline-script',
  CodeRepositoryScript = 'code-repo-script',
  Canvas = 'canvas',
  Resource = 'resource',
  Spine = 'spine',
  RawFile = 'raw-file',
}
/** @anchor logical-script-model */
export enum ScriptOrigin {
  Inline = 'inline',
  Repository = 'repository',
}

/** @anchor logical-entity-shape */
export interface EntityFileDeclaration {
  readonly relativePath: string
  readonly revision: string
}
/** @anchor logical-entity-shape */
export interface EntityDirectoryDeclaration {
  readonly relativePath: string
  readonly entries: readonly string[]
}
/** @anchor semantic-assembly-contract */
export interface FixedInputRevision {
  readonly name: string
  readonly revision: string
}

/** @anchor semantic-assembly-contract */
export interface EntityReadBaseline {
  readonly files: readonly EntityFileDeclaration[]
  readonly directories: readonly EntityDirectoryDeclaration[]
  readonly fixedInputs: readonly FixedInputRevision[]
}

export class BaselineConflict<Details extends object> extends Failure<
  'baseline-conflict',
  Details
> {
  declare private readonly baselineConflictBrand: never
  public override readonly name: string = 'BaselineConflict'

  public constructor(message: string, details: Details) {
    super('baseline-conflict', message, details)
  }
}

export class EntityBaseline {
  private constructor() {}

  public static identity(
    baseline: EntityReadBaseline,
  ): readonly [
    readonly (readonly [string, string])[],
    readonly (readonly [string, readonly string[]])[],
    readonly (readonly [string, string])[],
  ] {
    return [
      baseline.files.map(
        ({ relativePath, revision }: EntityFileDeclaration): readonly [string, string] => [
          relativePath,
          revision,
        ],
      ),
      baseline.directories.map(
        ({
          relativePath,
          entries,
        }: EntityDirectoryDeclaration): readonly [string, readonly string[]] => [
          relativePath,
          entries,
        ],
      ),
      baseline.fixedInputs.map(
        ({ name, revision }: FixedInputRevision): readonly [string, string] => [name, revision],
      ),
    ]
  }

  /**
   * @anchor logical-entity-shape
   * @throws {BaselineConflict<{ relativePath: string; expected: Value; actual: Value; }>} 读取基准声明冲突。
   */
  public static requireMatch<Value>(
    subject: string,
    expected: Value,
    actual: Value,
    reason: string,
  ): void {
    if (!isDeepStrictEqual(expected, actual))
      throw new BaselineConflict(reason + ': ' + subject, {
        relativePath: subject,
        expected,
        actual,
      })
  }

  /**
   * @anchor logical-entity-shape
   * @throws {BaselineConflict<{ relativePath: string; expected: Entry; actual: Entry; }>} 读取基准声明冲突。
   */
  public static merge<Entry>(
    entries: Iterable<Entry>,
    keyOf: (entry: Entry) => string,
  ): readonly Entry[] {
    const merged: Map<string, Entry> = new Map()
    for (const entry of entries) {
      const key: string = keyOf(entry)
      if (merged.has(key))
        EntityBaseline.requireMatch(key, merged.get(key), entry, '读取基准声明冲突')
      merged.set(key, entry)
    }
    return [...merged.values()]
  }
}

/** @anchor logical-entity-shape */
export interface EntityDeclaration {
  readonly primaryRelativePath: string
  readonly files: readonly EntityFileDeclaration[]
  readonly directories: readonly EntityDirectoryDeclaration[]
}
/** @anchor logical-entity-shape */
export interface ChildEntityDeclaration extends EntityDeclaration {
  readonly parentId: string
}

/** @anchor logical-entity-shape */
export class LogicalEntityId {
  private constructor() {}

  public static fromPath(kind: LogicalEntityKind, relativePath: string): string {
    return kind === LogicalEntityKind.Root ? LogicalEntityKind.Root : kind + ':' + relativePath
  }

  public static hasKind(id: string, kind: LogicalEntityKind): boolean {
    return kind === LogicalEntityKind.Root
      ? id === LogicalEntityId.fromPath(LogicalEntityKind.Root, '')
      : id.startsWith(LogicalEntityId.fromPath(kind, ''))
  }

  public static relativePath(id: string, kind: LogicalEntityKind): Option.Option<string> {
    return kind !== LogicalEntityKind.Root && LogicalEntityId.hasKind(id, kind)
      ? Option.some(id.slice(LogicalEntityId.fromPath(kind, '').length))
      : Option.none()
  }
}

/** @anchor logical-entity-shape */
export abstract class LogicalEntity {
  declare private readonly nominal: never
  public abstract readonly parentId: Option.Option<string>
  public readonly id: string
  public readonly primaryRelativePath: string
  public readonly ownedRelativePaths: readonly string[]
  public readonly files: readonly EntityFileDeclaration[]
  public readonly directories: readonly EntityDirectoryDeclaration[]

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 实体声明或工程相对路径无效。
   */
  protected constructor(
    public readonly kind: LogicalEntityKind,
    declaration: EntityDeclaration,
    additionalRelativePaths: readonly string[] = [],
  ) {
    this.primaryRelativePath = WorkspacePaths.require(declaration.primaryRelativePath)
    this.id = LogicalEntityId.fromPath(kind, this.primaryRelativePath)
    const files: EntityFileDeclaration[] = []
    for (const file of declaration.files) {
      files.push({
        relativePath: file.relativePath,
        revision: file.revision,
      })
    }
    this.files = files
    const directories: EntityDirectoryDeclaration[] = []
    for (const directory of declaration.directories) {
      const entries: string[] = []
      for (const entry of directory.entries) entries.push(entry)
      directories.push({
        relativePath: directory.relativePath,
        entries,
      })
    }
    this.directories = directories
    const ownedRelativePaths: string[] = []
    for (const file of files) ownedRelativePaths.push(WorkspacePaths.require(file.relativePath))
    for (const directory of directories)
      ownedRelativePaths.push(WorkspacePaths.require(directory.relativePath))
    this.ownedRelativePaths = ownedRelativePaths
    if (
      new Set(this.ownedRelativePaths).size !== this.ownedRelativePaths.length ||
      !this.ownedRelativePaths.includes(this.primaryRelativePath)
    )
      throw new Failure('logical-entities', '实体声明必须唯一覆盖主体', {})
    const directory: boolean = [
      LogicalEntityKind.Root,
      LogicalEntityKind.Directory,
      LogicalEntityKind.Spine,
      LogicalEntityKind.Device,
      LogicalEntityKind.ScriptGroup,
    ].includes(kind)
    if (
      kind !== LogicalEntityKind.Root &&
      this.ownedRelativePaths.some(
        (relativePath: string): boolean =>
          relativePath !== this.primaryRelativePath &&
          !(directory && relativePath.startsWith(this.primaryRelativePath + '/')) &&
          !additionalRelativePaths.includes(relativePath),
      )
    )
      throw new Failure('logical-entities', '实体声明覆盖了主体范围外的路径', {})
    if (
      directory !==
      this.directories.some(
        (declaration: EntityDirectoryDeclaration): boolean =>
          declaration.relativePath === this.primaryRelativePath,
      )
    )
      throw new Failure('logical-entities', '实体主体形状与类型不一致', {})
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 实体类型不符。
   */
  public require<EntityType extends LogicalEntity>(
    type: abstract new (...args: never[]) => EntityType,
  ): EntityType {
    if (!(this instanceof type))
      throw new Failure('logical-entities', `实体类型不符: ${this.kind}`, { kind: this.kind })
    return this
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 实体名称、父级或扩展名无效。
   */
  public createRelativePath(kind: LogicalEntityKind, name: string): string {
    WorkspacePaths.require(name)
    if (name === '.' || name.includes('/'))
      throw new Failure('logical-entities', '实体名称必须是单一路径片段', {})
    if (kind === LogicalEntityKind.InlineScript) this.require(LogicalScriptGroup)
    else if (kind === LogicalEntityKind.ScriptGroup) this.require(LogicalDevice)
    else if (!(this instanceof LogicalRoot || this instanceof LogicalDirectoryContainer))
      throw new Failure('logical-entities', '独立资产父级必须是工程根或资源目录', {})
    const relativePath: string = posix.join(
      this.primaryRelativePath,
      kind === LogicalEntityKind.InlineScript ? LogicalEntityPaths.codeFileName(name) : name,
    )
    const extension: string = posix.extname(name)
    if (kind === LogicalEntityKind.Directory || kind === LogicalEntityKind.Spine) {
      if (
        LogicalEntityPaths.isCarrierDirectory(name) ||
        (kind === LogicalEntityKind.Spine) !== (extension === '.spine_')
      )
        throw new Failure('logical-entities', '目录名称与实体类型不一致', {})
    } else if (
      kind !== LogicalEntityKind.InlineScript &&
      kind !== LogicalEntityKind.ScriptGroup &&
      (extension === '.guid' || !LogicalGuidEntity.matchesKind(relativePath, kind))
    )
      throw new Failure('logical-entities', '文件扩展名与实体类型不一致', {})
    return relativePath
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 实体禁止移动或重命名路径无效。
   */
  public moveRelativePath(
    parent: LogicalEntity,
    name: string,
    snapshot: LogicalEntitySnapshot,
  ): string {
    if (this instanceof LogicalInlineScript) {
      if (parent.id !== this.parentEntityId)
        throw new Failure('logical-entities', '内联脚本只能在同组重命名', {})
      return parent.createRelativePath(LogicalEntityKind.InlineScript, name)
    }
    if (!(
      this instanceof LogicalGuidAsset ||
      this instanceof LogicalDirectory ||
      this instanceof LogicalCarrier
    ))
      throw new Failure('logical-entities', `实体禁止移动或重命名: ${this.kind}`, {
        kind: this.kind,
      })
    if (
      this instanceof LogicalDirectory &&
      snapshot
        .subtree(this)
        .some(
          (entity: LogicalEntity): boolean =>
            entity instanceof LogicalCarrier || entity instanceof LogicalSpine,
        )
    )
      throw new Failure('logical-entities', '目录移动不能改变固定实体的位置', {})
    const targetRelativePath: string = parent.createRelativePath(this.kind, name)
    if (
      (this instanceof LogicalGuidAsset || this instanceof LogicalCarrier) &&
      posix.extname(targetRelativePath) !== posix.extname(this.primaryRelativePath)
    )
      throw new Failure('logical-entities', '重命名必须保持资产扩展名', {})
    if (targetRelativePath.startsWith(this.primaryRelativePath + '/'))
      throw new Failure('logical-entities', '目录不能移动到自身子目录', {})
    return targetRelativePath
  }
}

/** @anchor logical-entity-shape */
export abstract class LogicalChildEntity extends LogicalEntity {
  declare private readonly childNominal: never
  public readonly parentEntityId: string
  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 实体声明或工程相对路径无效。
   */
  protected constructor(
    kind: LogicalEntityKind,
    declaration: ChildEntityDeclaration,
    additionalRelativePaths: readonly string[] = [],
  ) {
    super(kind, declaration, additionalRelativePaths)
    this.parentEntityId = declaration.parentId
  }

  /** @anchor logical-entity-shape */
  public get parentId(): Option.Option<string> {
    return Option.some(this.parentEntityId)
  }
}
/** @anchor logical-entity-shape */
export abstract class LogicalDirectoryContainer extends LogicalChildEntity {
  declare private readonly containerNominal: never
}

/** @anchor logical-entity-model */
export class LogicalRoot extends LogicalEntity {
  declare private readonly rootNominal: never
  public readonly parentId: Option.Option<never> = Option.none()
  /**
   * @anchor logical-entity-model
   * @throws {Failure<string, object>} 工程根声明无效。
   */
  public constructor(
    declaration: EntityDeclaration,
    public readonly settings: Option.Option<ProjectSettings>,
  ) {
    super(LogicalEntityKind.Root, declaration)
    if (this.primaryRelativePath !== '.')
      throw new Failure('logical-entities', '工程根必须使用根目录声明', {})
    Object.freeze(this)
  }
}
/** @anchor logical-entity-model */
export class LogicalDirectory extends LogicalDirectoryContainer {
  declare private readonly directoryNominal: never
  /**
   * @anchor logical-entity-model
   * @throws {Failure<string, object>} 实体声明或工程相对路径无效。
   */
  public constructor(declaration: ChildEntityDeclaration) {
    super(LogicalEntityKind.Directory, declaration)
    Object.freeze(this)
  }
}
/** @anchor logical-entity-shape */
export interface GuidEntityDeclaration extends ChildEntityDeclaration {
  readonly guid: string
}
/** @anchor logical-entity-shape */
export abstract class LogicalGuidEntity extends LogicalChildEntity {
  declare private readonly guidNominal: never
  public readonly guid: string
  public readonly guidRelativePath: string
  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} GUID 实体身份、伴生声明或路径无效。
   */
  protected constructor(
    kind: LogicalEntityKind,
    declaration: GuidEntityDeclaration,
    additionalRelativePaths: readonly string[] = [],
  ) {
    super(kind, declaration, [
      LogicalEntityPaths.guid(declaration.primaryRelativePath),
      ...additionalRelativePaths,
    ])
    this.guid = declaration.guid
    this.guidRelativePath = LogicalEntityPaths.guid(this.primaryRelativePath)
    if (
      !GuidFormat.validate(this.guid) ||
      !this.files.some(
        (file: EntityFileDeclaration): boolean => file.relativePath === this.guidRelativePath,
      ) ||
      !LogicalGuidEntity.matchesKind(this.primaryRelativePath, kind)
    )
      throw new Failure('logical-entities', 'GUID 实体身份或伴生声明不符', {})
  }

  /** @anchor logical-entity-shape */
  public static kind(relativePath: string, hasCarrierIndex: boolean): LogicalEntityKind {
    switch (posix.extname(relativePath)) {
      case '.code':
        return LogicalEntityKind.CodeRepositoryScript
      case '.canvas':
        return LogicalEntityKind.Canvas
      case '.map':
        return hasCarrierIndex ? LogicalEntityKind.Map : LogicalEntityKind.Resource
      case '.mech':
        return hasCarrierIndex ? LogicalEntityKind.Mech : LogicalEntityKind.Resource
      default:
        return LogicalEntityKind.Resource
    }
  }

  public static matchesKind(relativePath: string, kind: LogicalEntityKind): boolean {
    return (
      LogicalGuidEntity.kind(
        relativePath,
        kind === LogicalEntityKind.Map || kind === LogicalEntityKind.Mech,
      ) === kind
    )
  }
}
/** @anchor logical-entity-model */
export interface CarrierDeclaration extends GuidEntityDeclaration {
  readonly kind: LogicalEntityKind
}
/** @anchor logical-entity-model */
export class LogicalCarrier extends LogicalGuidEntity {
  declare private readonly carrierNominal: never
  public readonly derivedDirectoryRelativePath: string
  public readonly indexRelativePath: string
  /**
   * @anchor logical-entity-model
   * @throws {Failure<string, object>} GUID 实体身份、伴生声明或路径无效。
   */
  public constructor(declaration: CarrierDeclaration) {
    super(declaration.kind, declaration, [
      LogicalEntityPaths.carrierDirectory(declaration.primaryRelativePath),
      LogicalEntityPaths.carrierIndex(declaration.primaryRelativePath),
      LogicalEntityPaths.carrierMap(declaration.primaryRelativePath),
    ])
    this.derivedDirectoryRelativePath = LogicalEntityPaths.carrierDirectory(
      this.primaryRelativePath,
    )
    this.indexRelativePath = LogicalEntityPaths.carrierIndex(this.primaryRelativePath)
    Object.freeze(this)
  }
}
/** @anchor logical-entity-model */
export interface LogicalDeviceFields {
  readonly logicName: Option.Option<string>
  readonly mechFileGuid: Option.Option<string>
  readonly stickToBone: Option.Option<string>
}
/** @anchor logical-entity-model */
export interface DeviceDeclaration extends ChildEntityDeclaration {
  readonly deviceId: number
  readonly deviceType: number
  readonly fields: LogicalDeviceFields
  readonly variables: Option.Option<readonly LogicalVariable[]>
}
/** @anchor logical-script-model */
export interface LogicalVariable {
  readonly name: string
  readonly typeName: string
  readonly comment: Option.Option<string>
}
/** @anchor logical-entity-model */
export class LogicalDevice extends LogicalChildEntity {
  declare private readonly deviceNominal: never
  public readonly deviceId: number
  public readonly deviceType: number
  public readonly deviceJsonRelativePath: string
  public readonly variablesRelativePath: string
  public readonly fields: LogicalDeviceFields
  public readonly variables: Option.Option<readonly LogicalVariable[]>
  public get isMechGenerator(): boolean {
    return this.deviceType === 1110
  }
  /**
   * @anchor logical-entity-model
   * @throws {Failure<string, object>} 零件目录名称或实体声明无效。
   */
  public constructor(declaration: DeviceDeclaration) {
    super(LogicalEntityKind.Device, declaration)
    if (posix.basename(this.primaryRelativePath) !== String(declaration.deviceId))
      throw new Failure('logical-entities', '零件目录名称与索引 ID 不一致', {})
    this.deviceId = declaration.deviceId
    this.deviceType = declaration.deviceType
    this.deviceJsonRelativePath = LogicalEntityPaths.deviceMetadata(this.primaryRelativePath)
    this.variablesRelativePath = LogicalEntityPaths.deviceVariables(this.primaryRelativePath)
    this.fields = {
      logicName: declaration.fields.logicName,
      mechFileGuid: declaration.fields.mechFileGuid,
      stickToBone: declaration.fields.stickToBone,
    }
    this.variables = Option.map(
      declaration.variables,
      (variables: readonly LogicalVariable[]): readonly LogicalVariable[] => {
        const copied: LogicalVariable[] = []
        for (const variable of variables) {
          copied.push({
            name: variable.name,
            typeName: variable.typeName,
            comment: variable.comment,
          })
        }
        return copied
      },
    )
    Object.freeze(this)
  }
}
/** @anchor logical-script-model */
export interface LogicalScriptEntry {
  readonly name: string
  readonly origin: ScriptOrigin
  readonly guid: Option.Option<string>
  readonly private: boolean
  readonly relativePath: Option.Option<string>
}
/** @anchor logical-script-model */
export interface ScriptGroupDeclaration extends ChildEntityDeclaration {
  readonly eventName: Option.Option<string>
  readonly entries: readonly LogicalScriptEntry[]
}
/** @anchor logical-script-model */
export class LogicalScriptGroup extends LogicalChildEntity {
  public methodKey(index: number): string {
    return `${this.id}:${String(index)}`
  }
  declare private readonly groupNominal: never
  public readonly listRelativePath: string
  public readonly eventName: Option.Option<string>
  public readonly entries: readonly LogicalScriptEntry[]
  /**
   * @anchor logical-script-model
   * @throws {Failure<string, object>} 实体声明或工程相对路径无效。
   */
  public constructor(declaration: ScriptGroupDeclaration) {
    super(LogicalEntityKind.ScriptGroup, declaration)
    this.listRelativePath = LogicalEntityPaths.scriptList(this.primaryRelativePath)
    this.eventName = declaration.eventName
    const entries: LogicalScriptEntry[] = []
    for (const entry of declaration.entries) {
      entries.push({
        name: entry.name,
        origin: entry.origin,
        guid: entry.guid,
        private: entry.private,
        relativePath: entry.relativePath,
      })
    }
    this.entries = entries
    Object.freeze(this)
  }
}
/** @anchor logical-script-model */
export class LogicalInlineScript extends LogicalChildEntity {
  declare private readonly inlineNominal: never
  /**
   * @anchor logical-script-model
   * @throws {Failure<string, object>} 实体声明或工程相对路径无效。
   */
  public constructor(declaration: ChildEntityDeclaration) {
    super(LogicalEntityKind.InlineScript, declaration)
    Object.freeze(this)
  }
}
/** @anchor logical-entity-model */
export interface GuidAssetDeclaration extends GuidEntityDeclaration {
  readonly kind: LogicalEntityKind
}
/** @anchor logical-entity-model */
export class LogicalGuidAsset extends LogicalGuidEntity {
  declare private readonly assetNominal: never
  // jscpd:ignore-start GUID 资产与目录容器分别初始化并冻结各自的实体实例。
  /**
   * @anchor logical-entity-model
   * @throws {Failure<string, object>} GUID 实体身份、伴生声明或路径无效。
   */
  public constructor(
    declaration: GuidAssetDeclaration,
    public readonly imageSlices: import('../canvas/ImageSlice.ts').ImageSlices = {
      slice: Option.none(),
      legacySlice: Option.none(),
    },
  ) {
    super(declaration.kind, declaration)
    Object.freeze(this)
  }
  // jscpd:ignore-end
}
/** @anchor logical-entity-model */
export class LogicalSpine extends LogicalDirectoryContainer {
  declare private readonly spineNominal: never
  /**
   * @anchor logical-entity-model
   * @throws {Failure<string, object>} 实体声明或工程相对路径无效。
   */
  public constructor(declaration: ChildEntityDeclaration) {
    super(LogicalEntityKind.Spine, declaration)
    Object.freeze(this)
  }
}
/** @anchor logical-entity-model */
export class LogicalRawFile extends LogicalChildEntity {
  declare private readonly rawNominal: never
  /**
   * @anchor logical-entity-model
   * @throws {Failure<string, object>} 实体声明或工程相对路径无效。
   */
  public constructor(declaration: ChildEntityDeclaration) {
    super(LogicalEntityKind.RawFile, declaration)
    Object.freeze(this)
  }
}
/** @anchor logical-entity-model */
// jscpd:ignore-start 实体结构故障的词表与实体类型、性能阶段及语法词表独立。
export enum LogicalDiagnosticKind {
  MissingFile = 'missing-file',
  InvalidStructure = 'invalid-structure',
  OrphanFile = 'orphan-file',
  UnindexedDevice = 'unindexed-device',
  MissingDevice = 'missing-device',
  MissingDeviceMetadata = 'missing-device-metadata',
  MissingCarrierIndex = 'missing-carrier-index',
  InvalidDevice = 'invalid-device',
  MissingGuid = 'missing-guid',
  OrphanGuid = 'orphan-guid',
  InvalidGuid = 'invalid-guid',
  DuplicateGuid = 'duplicate-guid',
}
// jscpd:ignore-end

/** @anchor logical-entity-model */
export interface LogicalDiagnostic {
  readonly kind: LogicalDiagnosticKind
  readonly relativePath: string
  readonly relatedRelativePaths: readonly string[]
  readonly detail: string
}
/** @anchor logical-entity-shape */
export class LogicalEntitySnapshot {
  declare private readonly snapshotNominal: never
  public readonly entities: readonly LogicalEntity[]
  public readonly diagnostics: readonly LogicalDiagnostic[]
  public readonly guidIndex: GuidIndex<LogicalGuidEntity>
  private readonly slices: readonly import('../canvas/ImageSlice.ts').ImageSliceReference[]
  private readonly owners: ReadonlyMap<string, LogicalEntity>
  private readonly entitiesById: ReadonlyMap<string, LogicalEntity>
  private readonly childrenByParent: ReadonlyMap<string, readonly LogicalChildEntity[]>
  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 实体身份、文件归属或层级无效。
   */
  public constructor(
    entities: readonly LogicalEntity[],
    diagnostics: readonly LogicalDiagnostic[],
  ) {
    const copiedEntities: LogicalEntity[] = []
    for (const entity of entities) copiedEntities.push(entity)
    this.entities = copiedEntities
    const copiedDiagnostics: LogicalDiagnostic[] = []
    for (const diagnostic of diagnostics) {
      const relatedRelativePaths: string[] = []
      for (const relativePath of diagnostic.relatedRelativePaths)
        relatedRelativePaths.push(relativePath)
      copiedDiagnostics.push({
        kind: diagnostic.kind,
        relativePath: diagnostic.relativePath,
        relatedRelativePaths,
        detail: diagnostic.detail,
      })
    }
    this.diagnostics = copiedDiagnostics
    const byId: Map<string, LogicalEntity> = new Map()
    for (const entity of entities) {
      if (byId.has(entity.id))
        throw new Failure('logical-entities', `重复实体身份: ${entity.id}`, { id: entity.id })
      byId.set(entity.id, entity)
    }
    const slices: import('../canvas/ImageSlice.ts').ImageSliceReference[] = []
    for (const entity of entities) {
      if (entity instanceof LogicalGuidAsset && entity.kind === LogicalEntityKind.Resource)
        slices.push({
          guid: entity.guid,
          slice: entity.imageSlices.slice,
          legacySlice: entity.imageSlices.legacySlice,
        })
    }
    this.slices = Object.freeze(slices)
    this.entitiesById = byId
    this.guidIndex = new GuidIndex(
      this.entities.flatMap((entity: LogicalEntity): LogicalGuidEntity[] =>
        entity instanceof LogicalGuidEntity ? [entity] : [],
      ),
    )
    this.childrenByParent = Map.groupBy(
      this.entities.flatMap((entity: LogicalEntity): LogicalChildEntity[] =>
        entity instanceof LogicalChildEntity ? [entity] : [],
      ),
      (entity: LogicalChildEntity): string => entity.parentEntityId,
    )
    this.owners = this.validateEntities(entities)
    if (
      entities.length > 0 &&
      this.subtree(this.entity('root').require(LogicalRoot)).length !== entities.length
    )
      throw new Failure('logical-entities', '实体层级必须连通工程根', {})
    Object.freeze(this)
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 文件被多个实体声明归属或父级关系无效。
   */
  private validateEntities(entities: readonly LogicalEntity[]): Map<string, LogicalEntity> {
    const owners: Map<string, LogicalEntity> = new Map()
    for (const entity of entities) {
      for (const relativePath of entity.ownedRelativePaths) {
        if (owners.has(relativePath))
          throw new Failure('logical-entities', `重复文件归属: ${relativePath}`, { relativePath })
        owners.set(relativePath, entity)
      }
      if (entity instanceof LogicalChildEntity) this.validateParent(entity)
    }
    return owners
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 父级实体或子实体路径无效。
   */
  private validateParent(entity: LogicalChildEntity): void {
    const parent: LogicalEntity = this.entity(entity.parentEntityId)
    if (!(
      parent instanceof LogicalRoot ||
      parent instanceof LogicalDirectoryContainer ||
      parent instanceof LogicalCarrier ||
      parent instanceof LogicalDevice ||
      parent instanceof LogicalScriptGroup
    ))
      throw new Failure('logical-entities', '父级实体必须是容器', {})
    const directoryRelativePath: string =
      parent instanceof LogicalCarrier
        ? parent.derivedDirectoryRelativePath
        : parent.primaryRelativePath
    if (posix.dirname(entity.primaryRelativePath) !== directoryRelativePath)
      throw new Failure('logical-entities', '子实体路径不属于声明父级', {})
    if (entity instanceof LogicalDevice) parent.require(LogicalCarrier)
    else if (entity instanceof LogicalScriptGroup) parent.require(LogicalDevice)
    else if (entity instanceof LogicalInlineScript) parent.require(LogicalScriptGroup)
    else if (
      entity instanceof LogicalGuidEntity &&
      !(parent instanceof LogicalRoot || parent instanceof LogicalDirectoryContainer)
    )
      throw new Failure('logical-entities', 'GUID 实体必须属于资源容器', {})
  }
  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程实体不存在。
   */
  public entity(id: string): LogicalEntity {
    return Option.getOrThrowWith(
      this.findEntity(id),
      (): Error => new Failure('logical-entities', '工程实体不存在: ' + id, { id }),
    )
  }

  public findEntity(id: string): Option.Option<LogicalEntity> {
    return Option.fromUndefinedOr(this.entitiesById.get(id))
  }

  /** @anchor logical-entity-shape */
  public subtree(subject: LogicalEntity): readonly LogicalEntity[] {
    const selected: LogicalEntity[] = [subject]
    for (const parent of selected) for (const child of this.children(parent)) selected.push(child)
    return selected
  }

  public children(parent: LogicalEntity): readonly LogicalChildEntity[] {
    return Option.toArray(Option.fromUndefinedOr(this.childrenByParent.get(parent.id))).flat()
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public owner(relativePath: string): Option.Option<LogicalEntity> {
    return Option.fromUndefinedOr(this.owners.get(WorkspacePaths.require(relativePath)))
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 目标已存在或路径非法。
   */
  public requireVacant(relativePath: string): void {
    if (Option.isSome(this.owner(relativePath)))
      throw new Failure('target-exists', `目标已存在: ${relativePath}`, { relativePath })
  }

  /**
   * @anchor logical-entity-shape
   * @throws {import('./GuidFormat.ts').GuidConflictFailure} GUID 对应多个实体。
   */
  public query(query: LogicalEntityQuery): readonly LogicalEntity[] {
    const candidates: readonly LogicalEntity[] = Option.match(query.guid, {
      onNone: (): readonly LogicalEntity[] => this.entities,
      /**
       * @anchor logical-entity-shape
       * @throws {import('./GuidFormat.ts').GuidConflictFailure} GUID 对应多个实体。
       */
      onSome: (guid: string): readonly LogicalEntity[] => Option.toArray(this.guidIndex.find(guid)),
    })
    const matches: readonly LogicalEntity[] = candidates.filter(
      (entity: LogicalEntity): boolean =>
        (Option.isNone(query.kind) || query.kind.value === entity.kind) &&
        (Option.isNone(query.primaryRelativePath) ||
          query.primaryRelativePath.value === entity.primaryRelativePath) &&
        (Option.isNone(query.parentId) ||
          (Option.isSome(entity.parentId) && query.parentId.value === entity.parentId.value)),
    )
    return matches
  }

  public imageSliceReferences(): readonly import('../canvas/ImageSlice.ts').ImageSliceReference[] {
    return this.slices
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 实体禁止独立删除或不存在。
   */
  public scope(operation: LogicalEntityOperation): EntityOperationScope {
    const subject: LogicalEntity = this.entity(operation.subjectId)
    if (
      operation instanceof DeleteEntity &&
      (subject instanceof LogicalRoot ||
        subject instanceof LogicalRawFile ||
        subject instanceof LogicalDevice)
    )
      throw new Failure('logical-entities', `实体禁止独立删除: ${subject.kind}`, {
        kind: subject.kind,
      })
    const selected: LogicalEntity[] =
      operation instanceof DeleteEntity ||
      operation instanceof UpdateCarrierStructure ||
      operation instanceof MoveEntity ||
      operation instanceof UpdateScriptList
        ? [...this.subtree(subject)]
        : [subject]
    if (
      (operation instanceof DeleteEntity ||
        operation instanceof MoveEntity ||
        operation instanceof UpdateCarrierStructure) &&
      subject instanceof LogicalChildEntity
    )
      selected.push(this.entity(subject.parentEntityId))
    if (operation instanceof MoveEntity) selected.push(this.entity(operation.parentId))
    selected.push(...this.carrierOperationSidecars(subject, operation))
    const files: Map<string, EntityFileDeclaration> = new Map()
    const directories: Map<string, EntityDirectoryDeclaration> = new Map()
    for (const entity of selected) {
      for (const file of entity.files) files.set(file.relativePath, file)
      for (const directory of entity.directories) directories.set(directory.relativePath, directory)
    }
    if (operation instanceof DeleteEntity && subject instanceof LogicalCarrier)
      for (const file of this.carrierReferenceFiles()) files.set(file.relativePath, file)
    return { subject, files: [...files.values()], directories: [...directories.values()] }
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 根实体或零件声明缺失。
   */
  private carrierReferenceFiles(): readonly EntityFileDeclaration[] {
    return [
      ...this.entity(LogicalEntityKind.Root).files,
      ...this.entities.flatMap((entity: LogicalEntity): readonly EntityFileDeclaration[] =>
        entity instanceof LogicalDevice
          ? entity.files.filter(
              (file: EntityFileDeclaration): boolean =>
                file.relativePath === entity.deviceJsonRelativePath,
            )
          : [],
      ),
    ]
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 载体附属实体无法解析。
   */
  private carrierOperationSidecars(
    subject: LogicalEntity,
    operation: LogicalEntityOperation,
  ): readonly LogicalEntity[] {
    return subject instanceof LogicalCarrier &&
      (operation instanceof DeleteEntity ||
        (operation instanceof UpdateCarrierStructure &&
          operation.name !== posix.basename(subject.primaryRelativePath)))
      ? this.carrierSidecars(subject)
      : []
  }

  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 载体父实体不存在。
   */
  public carrierSidecars(carrier: LogicalCarrier): readonly LogicalEntity[] {
    if (carrier.kind !== LogicalEntityKind.Map) return []
    const stemRelativePath: string = carrier.primaryRelativePath.slice(0, -'.map'.length)
    const paths: ReadonlySet<string> = new Set(
      ['.terrain.webp', '.voxel.bin', '.plants.bin'].map(
        (suffix: string): string => stemRelativePath + suffix,
      ),
    )
    return this.children(this.entity(carrier.parentEntityId)).filter(
      (entity: LogicalEntity): boolean => paths.has(entity.primaryRelativePath),
    )
  }

  public carrierReferences(guid: string): readonly LogicalDevice[] {
    return this.entities.flatMap((entity: LogicalEntity): readonly LogicalDevice[] =>
      entity instanceof LogicalDevice && Option.contains(guid)(entity.fields.mechFileGuid)
        ? [entity]
        : [],
    )
  }
}
/** @anchor logical-entity-model */
export interface LogicalEntityQuery {
  readonly kind: Option.Option<LogicalEntityKind>
  readonly primaryRelativePath: Option.Option<string>
  readonly guid: Option.Option<string>
  readonly parentId: Option.Option<string>
}

/** @anchor logical-entity-operations */
export interface EntityOperationScope {
  readonly subject: LogicalEntity
  readonly files: readonly EntityFileDeclaration[]
  readonly directories: readonly EntityDirectoryDeclaration[]
}

/** @anchor logical-entity-operations */
export abstract class LogicalEntityOperation {
  declare private readonly nominal: never
  /** @anchor logical-entity-operations */
  protected constructor(public readonly subjectId: string) {}
}
/** @anchor logical-entity-operations */
export class CreateContainer extends LogicalEntityOperation {
  declare private readonly createContainerNominal: never
  // jscpd:ignore-start 创建容器的操作参数与更新操作各自定义。
  /** @anchor logical-entity-operations */
  public constructor(
    parentId: string,
    public readonly kind: LogicalEntityKind,
    public readonly name: string,
  ) {
    super(parentId)
  }
  // jscpd:ignore-end
}

export class CreateScriptGroup extends CreateContainer {
  declare private readonly scriptGroupNominal: never

  public constructor(
    deviceId: string,
    name: string,
    public readonly entries: readonly LogicalScriptEntry[],
    public readonly sources: ReadonlyMap<string, Uint8Array>,
  ) {
    super(deviceId, LogicalEntityKind.ScriptGroup, name)
  }
}
/** @anchor logical-entity-operations */
export class CreateFileEntity extends LogicalEntityOperation {
  declare private readonly createFileNominal: never
  public readonly bytes: Uint8Array
  /** @anchor logical-entity-operations */
  public constructor(
    parentId: string,
    public readonly kind: LogicalEntityKind,
    public readonly name: string,
    bytes: Uint8Array,
    public readonly guid: Option.Option<string> = Option.none(),
    public readonly imageSlice: Option.Option<
      import('../canvas/ImageSlice.ts').ImageSliceValues
    > = Option.none(),
  ) {
    super(parentId)
    this.bytes = Uint8Array.from(bytes)
  }
}
/** @anchor logical-entity-operations */
export interface SpineGroupMember {
  readonly name: string
  readonly bytes: Uint8Array
}

/** @anchor logical-entity-operations */
export class CreateSpineGroup extends LogicalEntityOperation {
  declare private readonly createSpineNominal: never

  public constructor(
    parentId: string,
    public readonly name: string,
    public readonly members: readonly SpineGroupMember[],
  ) {
    super(parentId)
  }
}
/** @anchor logical-entity-operations */
export class CreateCarrier extends LogicalEntityOperation {
  declare private readonly createCarrierNominal: never
  public readonly kind: LogicalEntityKind
  public readonly name: string
  public readonly output: CarrierStructureSources
  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 载体结构无法从视图创建。
   */
  public constructor(parentId: string, view: StructureView) {
    super(parentId)
    this.kind = view.kind === CarrierKind.Map ? LogicalEntityKind.Map : LogicalEntityKind.Mech
    this.name = view.name + '.' + view.kind
    this.output = CarrierStructure.create(view)
  }
  // jscpd:ignore-end
}
/** @anchor logical-update-operations */
export class UpdateCarrierStructure extends LogicalEntityOperation {
  declare private readonly updateCarrierNominal: never
  public readonly name: string
  public readonly output: CarrierStructureSources
  /**
   * @anchor logical-update-operations
   * @throws {Failure<string, object>} 载体结构无法编码。
   */
  public constructor(
    id: string,
    previous: StructureView,
    sources: CarrierStructureSources,
    next: StructureView,
  ) {
    super(id)
    this.name = next.name + '.' + next.kind
    this.output = CarrierStructure.encode(previous, sources, next)
  }
}
/** @anchor logical-update-operations */
export class UpdateBytes extends LogicalEntityOperation {
  declare private readonly updateBytesNominal: never
  public readonly bytes: Uint8Array
  /** @anchor logical-update-operations */
  public constructor(id: string, bytes: Uint8Array) {
    super(id)
    this.bytes = Uint8Array.from(bytes)
  }
}

/** @anchor logical-update-operations */
export class UpdateImageSlice extends LogicalEntityOperation {
  declare private readonly updateImageSliceNominal: never
  public constructor(
    id: string,
    public readonly slice: import('../canvas/ImageSlice.ts').ImageSliceValues,
  ) {
    super(id)
  }
}
/** @anchor logical-update-operations */
export class UpdateScript extends LogicalEntityOperation {
  declare private readonly updateScriptNominal: never
  /** @anchor logical-entity-operations */
  public constructor(
    id: string,
    public readonly source: string,
  ) {
    super(id)
  }
}

export class UpdateSourceText extends LogicalEntityOperation {
  declare private readonly sourceTextNominal: never
  /**
   * @anchor logical-entity-operations
   * @throws {Failure<string, object>} 目标文件不属于当前实体。
   */
  public constructor(
    owner: LogicalEntity,
    public readonly relativePath: string,
    public readonly text: string,
  ) {
    super(owner.id)
    if (
      !owner.files.some(
        (file: EntityFileDeclaration): boolean => file.relativePath === relativePath,
      )
    )
      throw new Failure('logical-entities', '目标文件不属于当前实体', { relativePath })
  }
}
/** @anchor logical-update-operations */
export class UpdateScriptList extends LogicalEntityOperation {
  declare private readonly updateListNominal: never
  /** @anchor logical-entity-operations */
  public constructor(
    id: string,
    public readonly entries: readonly LogicalScriptEntry[],
    public readonly sources: ReadonlyMap<string, Uint8Array> = new Map(),
  ) {
    super(id)
  }
}
/** @anchor logical-update-operations */
export class UpdateDeviceFields extends LogicalEntityOperation {
  declare private readonly updateDeviceNominal: never
  /** @anchor logical-entity-operations */
  public constructor(
    id: string,
    public readonly fields: LogicalDeviceFields,
  ) {
    super(id)
  }
}
/** @anchor logical-update-operations */
export class UpdateSettings extends LogicalEntityOperation {
  declare private readonly updateSettingsNominal: never
  /** @anchor logical-entity-operations */
  public constructor(
    id: string,
    public readonly name: string,
    public readonly mainMap: string,
  ) {
    super(id)
  }
}
/** @anchor logical-update-operations */
export class UpdateVariables extends LogicalEntityOperation {
  declare private readonly updateVariablesNominal: never
  /** @anchor logical-update-operations */
  public constructor(
    id: string,
    public readonly variables: Option.Option<readonly LogicalVariable[]>,
  ) {
    super(id)
  }
}
/** @anchor logical-entity-operations */
export class DeleteEntity extends LogicalEntityOperation {
  declare private readonly deleteNominal: never
  /** @anchor logical-entity-operations */
  public constructor(id: string) {
    super(id)
  }
}
/** @anchor logical-entity-operations */
export class MoveEntity extends LogicalEntityOperation {
  declare private readonly moveNominal: never
  /** @anchor logical-entity-operations */
  public constructor(
    id: string,
    public readonly parentId: string,
    public readonly name: string,
  ) {
    super(id)
  }
}
