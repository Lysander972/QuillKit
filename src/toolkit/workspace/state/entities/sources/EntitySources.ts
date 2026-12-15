import { QuillKitException } from '../../../../foundation/failures/Failure.ts'
import { LogicalDiagnosticKind } from '../../../../project/LogicalEntities.ts'
import { posix } from 'node:path'
import { Option } from 'effect'
import { GuidMetadataParser, EntityFileKind } from '../../../../project/FileEntities.ts'
import { DerivedViewPaths } from '../../../../project/DerivedViewPaths.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import { GuidIndex } from '../../../../project/GuidFormat.ts'
import type {
  EntityDiagnostic,
  EntitySnapshot,
  ScannedFileEntity,
  EntityDirectoryListing,
  EntityFileMetadata,
} from '../../../../project/FileEntities.ts'
import type { FileMetadata } from '../../files/FileContracts.ts'

/** @anchor entity-sources */
export interface EntitySourceFiles {
  metadata(relativePath: string): FileMetadata
  directory(relativePath: string): readonly FileMetadata[]
  read(relativePath: string): Uint8Array<ArrayBuffer>
  text(relativePath: string): string
}

interface EntityScan {
  readonly entities: ScannedFileEntity[]
  readonly diagnostics: EntityDiagnostic[]
}

interface EntityFileRead {
  readonly entity: Option.Option<ScannedFileEntity>
  readonly diagnostic: Option.Option<EntityDiagnostic>
}

/** @anchor entity-sources */
export class EntitySources {
  declare private readonly nominal: never

  /** @anchor entity-sources */
  public constructor(private readonly files: EntitySourceFiles) {}

  /**
   * @anchor entity-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} 资产 GUID 或路径无效。
   */
  public load(): EntitySnapshot {
    return this.reconcile({ entities: [], diagnostics: [], directories: [] })
  }

  /**
   * @anchor entity-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} 资产 GUID 或路径无效。
   */
  public refreshMany(previous: EntitySnapshot, directories: readonly string[]): EntitySnapshot {
    return this.reconcile(previous, Option.some(new Set(directories)))
  }

  /**
   * @anchor entity-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} 资产 GUID 或路径无效。
   */
  public reconcile(
    previous: EntitySnapshot,
    changed: Option.Option<ReadonlySet<string>> = Option.none(),
  ): EntitySnapshot {
    const previousListings: ReadonlyMap<string, EntityDirectoryListing> = new Map(
      previous.directories.map(
        (listing: EntityDirectoryListing): [string, EntityDirectoryListing] => [
          listing.relativePath,
          listing,
        ],
      ),
    )
    const pending: string[] = ['.']
    const retained: Set<string> = new Set()
    const listings: EntityDirectoryListing[] = []
    const entities: ScannedFileEntity[] = []
    const diagnostics: EntityDiagnostic[] = []
    for (const relativePath of pending) {
      const prior: Option.Option<EntityDirectoryListing> = Option.fromUndefinedOr(
        previousListings.get(relativePath),
      )
      const reuse: boolean = Option.isSome(changed) && !changed.value.has(relativePath)
      const listing: EntityDirectoryListing =
        reuse && Option.isSome(prior) ? prior.value : this.enumerate(relativePath)
      listings.push(listing)
      for (const entry of listing.entries)
        if (entry.kind === EntityFileKind.Directory) pending.push(entry.relativePath)
      if (Option.isSome(prior) && prior.value === listing) retained.add(relativePath)
      else this.reload(listing, { entities, diagnostics })
    }
    for (const entity of previous.entities)
      if (retained.has(posix.dirname(entity.relativePath))) entities.push(entity)
    for (const diagnostic of previous.diagnostics)
      if (retained.has(posix.dirname(diagnostic.relativePath))) diagnostics.push(diagnostic)
    return EntitySources.assemble(entities, diagnostics, listings)
  }

  private enumerate(relativePath: string): EntityDirectoryListing {
    const entries: readonly FileMetadata[] = this.files.directory(relativePath)
    return {
      relativePath,
      entries: entries.filter(
        (file: FileMetadata): boolean => file.relativePath !== DerivedViewPaths.rootRelativePath,
      ),
    }
  }

  /**
   * @anchor entity-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} 资产 GUID 或路径无效。
   */
  private reload(listing: EntityDirectoryListing, target: EntityScan): void {
    if (!LogicalEntityPaths.isAssetDirectory(listing.relativePath)) return
    const files: Map<string, EntityFileMetadata> = new Map()
    for (const entry of listing.entries)
      if (entry.kind === EntityFileKind.File) files.set(entry.relativePath, entry)
    for (const file of files.values()) {
      const result: EntityFileRead = this.readAsset(file, files)
      if (Option.isSome(result.entity)) target.entities.push(result.entity.value)
      if (Option.isSome(result.diagnostic)) target.diagnostics.push(result.diagnostic.value)
    }
  }

  /**
   * @anchor entity-sources
   * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} 资产 GUID 或路径无效。
   */
  private readAsset(
    file: EntityFileMetadata,
    filesByPath: ReadonlyMap<string, EntityFileMetadata>,
  ): EntityFileRead {
    if (LogicalEntityPaths.isGuid(file.relativePath)) {
      const sourceRelativePath: string = LogicalEntityPaths.guidPrimary(file.relativePath)
      return {
        entity: Option.none(),
        diagnostic:
          filesByPath.has(sourceRelativePath) && LogicalEntityPaths.needsGuid(sourceRelativePath)
            ? Option.none()
            : Option.some({
                kind: LogicalDiagnosticKind.OrphanGuid,
                relativePath: file.relativePath,
                guid: Option.none(),
                relatedRelativePaths: [sourceRelativePath],
                detail: '伴生 GUID 没有需要身份的主体文件',
              }),
      }
    }
    if (!LogicalEntityPaths.needsGuid(file.relativePath))
      return { entity: Option.none(), diagnostic: Option.none() }
    const guidRelativePath: string = LogicalEntityPaths.guid(file.relativePath)
    const companion: Option.Option<EntityFileMetadata> = Option.fromUndefinedOr(
      filesByPath.get(guidRelativePath),
    )
    if (Option.isNone(companion))
      return {
        entity: Option.none(),
        diagnostic: Option.some({
          kind: LogicalDiagnosticKind.MissingGuid,
          relativePath: file.relativePath,
          guid: Option.none(),
          relatedRelativePaths: [guidRelativePath],
          detail: '独立资产缺少 GUID 伴生文件',
        }),
      }
    try {
      const guidSource: string = this.files.text(guidRelativePath)
      return {
        entity: Option.some({
          guid: GuidMetadataParser.parse(guidSource),
          relativePath: file.relativePath,
          revision: file.revision,
          guidRelativePath,
          guidRevision: companion.value.revision,
          imageSlices: GuidMetadataParser.imageSlices(guidSource),
        }),
        diagnostic: Option.none(),
      }
    } catch (cause: unknown) {
      if (cause instanceof QuillKitException) {
        return {
          entity: Option.none(),
          diagnostic: Option.some({
            kind: LogicalDiagnosticKind.InvalidGuid,
            relativePath: guidRelativePath,
            guid: Option.none(),
            relatedRelativePaths: [file.relativePath],
            detail: String(cause),
          }),
        }
      } else {
        throw cause
      }
    }
  }

  /** @anchor entity-sources */
  private static assemble(
    entities: readonly ScannedFileEntity[],
    diagnostics: readonly EntityDiagnostic[],
    directories: readonly EntityDirectoryListing[],
  ): EntitySnapshot {
    const index: GuidIndex<ScannedFileEntity> = new GuidIndex(entities)
    const conflicts: EntityDiagnostic[] = []
    for (const [guid, members] of index.conflicts) {
      const relatedRelativePaths: readonly string[] = members
        .map((entity: ScannedFileEntity): string => entity.relativePath)
        .sort((left: string, right: string): number => left.localeCompare(right))
      for (const entity of members)
        conflicts.push({
          kind: LogicalDiagnosticKind.DuplicateGuid,
          relativePath: entity.relativePath,
          guid: Option.some(guid),
          relatedRelativePaths,
          detail: 'GUID 重复: ' + guid,
        })
    }
    return {
      entities: [...entities].sort((left: ScannedFileEntity, right: ScannedFileEntity): number =>
        left.relativePath.localeCompare(right.relativePath),
      ),
      diagnostics: [
        ...diagnostics.filter(
          (diagnostic: EntityDiagnostic): boolean =>
            diagnostic.kind !== LogicalDiagnosticKind.DuplicateGuid,
        ),
        ...conflicts,
      ].sort((left: EntityDiagnostic, right: EntityDiagnostic): number =>
        left.relativePath.localeCompare(right.relativePath),
      ),
      directories: [...directories].sort(
        (left: EntityDirectoryListing, right: EntityDirectoryListing): number =>
          left.relativePath.localeCompare(right.relativePath),
      ),
    }
  }
}
