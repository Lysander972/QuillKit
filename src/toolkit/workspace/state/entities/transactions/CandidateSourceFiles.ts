import { posix } from 'node:path'
import { FileText } from '../../../../foundation/text/FileText.ts'
import type { Tree } from '@angular-devkit/schematics'
import { Option } from 'effect'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { EntityBaseline } from '../../../../project/LogicalEntities.ts'
import type {
  EntityReadBaseline,
  FixedInputRevision,
  EntityFileDeclaration,
  EntityDirectoryDeclaration,
} from '../../../../project/LogicalEntities.ts'
import type { FileMetadata } from '../../files/FileContracts.ts'
import type { EntitySourceFiles } from '../sources/EntitySources.ts'
import { EntityFileKind } from '../../../../project/FileEntities.ts'

/** @anchor entity-candidates */
export class CandidateSourceFiles implements EntitySourceFiles {
  private readonly dependencies: Map<string, EntityFileDeclaration>
  private readonly directories: Map<string, EntityDirectoryDeclaration>

  public constructor(
    private readonly files: EntitySourceFiles,
    private readonly tree: Pick<Tree, 'read'>,
    private readonly baseline: EntityReadBaseline,
    private readonly materializedFiles: ReadonlySet<string>,
    private readonly entries: ReadonlyMap<string, Option.Option<FileMetadata>>,
    private readonly createdDirectories: ReadonlySet<string>,
  ) {
    this.dependencies = new Map(
      baseline.files.map((file: EntityFileDeclaration): [string, EntityFileDeclaration] => [
        file.relativePath,
        file,
      ]),
    )
    this.directories = new Map(
      baseline.directories.map(
        (directory: EntityDirectoryDeclaration): [string, EntityDirectoryDeclaration] => [
          directory.relativePath,
          directory,
        ],
      ),
    )
  }

  /**
   * @throws {import('../../../../project/LogicalEntities.ts').BaselineConflict<{}>} 固定输入修订冲突。
   */
  public readBaseline(fixedInputs: EntityReadBaseline['fixedInputs']): EntityReadBaseline {
    return {
      files: [...this.dependencies.values()],
      directories: [...this.directories.values()],
      fixedInputs: EntityBaseline.merge(
        [...this.baseline.fixedInputs, ...fixedInputs],
        (input: FixedInputRevision): string => input.name,
      ),
    }
  }

  public includeBaseline(baseline: EntityReadBaseline): void {
    for (const file of baseline.files)
      if (!this.entries.has(file.relativePath) && !this.dependencies.has(file.relativePath))
        this.dependencies.set(file.relativePath, file)
    for (const directory of baseline.directories)
      if (
        !this.createdDirectories.has(directory.relativePath) &&
        !this.directories.has(directory.relativePath)
      )
        this.directories.set(directory.relativePath, directory)
  }

  public metadata(relativePath: string): FileMetadata {
    const entry: Option.Option<Option.Option<FileMetadata>> = Option.fromUndefinedOr(
      this.entries.get(relativePath),
    )
    if (Option.isSome(entry))
      return Option.getOrThrowWith(
        entry.value,
        (): Error =>
          new Failure('entity-change', '候选路径已删除: ' + relativePath, { relativePath }),
      )
    const file: FileMetadata = this.files.metadata(relativePath)
    if (file.kind === EntityFileKind.File && !this.dependencies.has(relativePath))
      this.dependencies.set(relativePath, { relativePath, revision: file.revision })
    return file
  }

  public text(relativePath: string): string {
    this.metadata(relativePath)
    if (!this.entries.has(relativePath) && !this.materializedFiles.has(relativePath))
      return this.files.text(relativePath)
    return FileText.decode(Option.getOrThrow(Option.fromNullishOr(this.tree.read(relativePath))))
  }

  public read(relativePath: string): Uint8Array<ArrayBuffer> {
    this.metadata(relativePath)
    if (!this.entries.has(relativePath) && !this.materializedFiles.has(relativePath))
      return this.files.read(relativePath)
    return Uint8Array.from(Option.getOrThrow(Option.fromNullishOr(this.tree.read(relativePath))))
  }

  public directory(relativePath: string): readonly FileMetadata[] {
    const created: boolean = this.createdDirectories.has(relativePath)
    const entries: readonly FileMetadata[] = created ? [] : this.files.directory(relativePath)
    const children: Map<string, FileMetadata> = new Map(
      entries.map((entry: FileMetadata): [string, FileMetadata] => [entry.relativePath, entry]),
    )
    if (!created && !this.directories.has(relativePath))
      this.directories.set(relativePath, { relativePath, entries: [...children.keys()] })
    for (const [childRelativePath, entry] of this.entries) {
      if (posix.dirname(childRelativePath) !== relativePath) continue
      if (Option.isSome(entry)) children.set(childRelativePath, entry.value)
      else children.delete(childRelativePath)
    }
    return [...children.values()].sort((left: FileMetadata, right: FileMetadata): number =>
      left.relativePath < right.relativePath
        ? -1
        : Number(left.relativePath !== right.relativePath),
    )
  }
}
