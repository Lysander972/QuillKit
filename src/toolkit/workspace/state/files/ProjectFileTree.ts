import { createHash } from 'node:crypto'
import { posix } from 'node:path'
import { Option } from 'effect'
import { Failure } from '../../../foundation/failures/Failure.ts'
import { BomPolicy, FileText } from '../../../foundation/text/FileText.ts'
import { TextNormalization } from '../../../foundation/text/TextNormalization.ts'
import { EntityFileKind, type FileReference } from '../../../project/FileEntities.ts'
import { BaselineConflict } from '../../../project/LogicalEntities.ts'
import { WorkspacePaths } from '../../../project/WorkspacePaths.ts'
import { DerivedViewPaths } from '../../../project/DerivedViewPaths.ts'
import type { DeliveredFiles, FileMetadata } from './FileContracts.ts'
interface FileTreeSource {
  directory(
    relativePath: string,
    select: (relativePath: string) => boolean,
  ): Promise<readonly FileMetadata[]>
  read(relativePath: string): Promise<Uint8Array>
}

interface FileNode {
  readonly metadata: FileMetadata
  readonly content: Option.Option<FileReference>
}

export interface FileCapture {
  readonly tree: ProjectFileTree
  readonly changed: boolean
  readonly sourceDirectories: ReadonlySet<string>
}

/** @anchor workspace-file-cache */
export class ProjectFileTree {
  private static readonly binary: ReadonlySet<string> = new Set([
    '.map',
    '.mech',
    '.canvas',
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.skel',
    '.xlsx',
  ])

  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner ProjectFileTree.capture
   * @cache-eviction 文件代切换撤下旧根，最后一个只读引用释放后回收节点。
   */
  readonly #nodes: ReadonlyMap<string, FileNode>
  readonly #directories: ReadonlyMap<string, readonly FileMetadata[]>

  private constructor(
    nodes: ReadonlyMap<string, FileNode>,
    directories: ReadonlyMap<string, readonly FileMetadata[]>,
  ) {
    this.#nodes = nodes
    this.#directories = directories
    Object.freeze(this)
  }

  public static seed(metadata: FileMetadata, bytes: Uint8Array): ProjectFileTree {
    const file: FileMetadata = Object.freeze(metadata)
    return new ProjectFileTree(
      new Map([[file.relativePath, ProjectFileTree.fileNode(file, bytes)]]),
      new Map([['.', Object.freeze([file])]]),
    )
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public hasDirectory(relativePath: string): boolean {
    return this.#directories.has(WorkspacePaths.require(relativePath))
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static async capture(
    files: FileTreeSource,
    previous: Option.Option<ProjectFileTree>,
    changed: Option.Option<readonly string[]>,
    delivered: Option.Option<DeliveredFiles>,
    select: (relativePath: string) => boolean,
  ): Promise<FileCapture> {
    const nodes: Map<string, FileNode> = new Map()
    const directories: Map<string, readonly FileMetadata[]> = new Map()
    const affected: Set<string> = new Set()
    for (const directory of Option.toArray(changed).flat()) {
      let path: string = WorkspacePaths.require(directory)
      while (!affected.has(path)) {
        affected.add(path)
        path = posix.dirname(path)
      }
    }
    let modified: boolean = Option.isNone(previous)
    const sourceDirectories: Set<string> = new Set()
    const outputParent: string = posix.dirname(DerivedViewPaths.rootRelativePath)
    const affectsSource: (file: FileMetadata) => boolean = (file: FileMetadata): boolean =>
      file.relativePath !== outputParent && !DerivedViewPaths.contains(file.relativePath)
    const visit: (directory: string) => Promise<void> = async (
      directory: string,
    ): Promise<void> => {
      const prior: Option.Option<readonly FileMetadata[]> = Option.flatMap(
        previous,
        (tree: ProjectFileTree): Option.Option<readonly FileMetadata[]> =>
          Option.fromUndefinedOr(tree.#directories.get(directory)),
      )
      const before: readonly FileMetadata[] = Option.isSome(prior) ? prior.value : []
      let entries: readonly FileMetadata[] = before
      if (Option.isNone(changed) || affected.has(directory) || Option.isNone(prior)) {
        const captured: readonly FileMetadata[] = await files.directory(directory, select)
        // 局部提交保留范围外的已发布节点，其他源变化由监听批次独立交付。
        const retained: readonly FileMetadata[] = before.filter(
          (entry: FileMetadata): boolean => !select(entry.relativePath),
        )
        entries =
          retained.length === 0
            ? captured
            : [...captured, ...retained].sort((left: FileMetadata, right: FileMetadata): number =>
                left.relativePath < right.relativePath
                  ? -1
                  : left.relativePath > right.relativePath
                    ? 1
                    : 0,
              )
      }
      let same: boolean = Option.isSome(prior) && entries.length === before.length
      if (entries !== before) {
        for (const [index, file] of entries.entries()) {
          const old: Option.Option<FileMetadata> = Option.fromUndefinedOr(before[index])
          if (
            Option.isSome(old) &&
            old.value.relativePath === file.relativePath &&
            old.value.revision === file.revision &&
            old.value.kind === file.kind
          )
            continue
          same = false
          if (affectsSource(file) && Option.isSome(previous) && !previous.value.includes(file))
            sourceDirectories.add(directory)
        }
        // 父目录的修订也会受派生写入影响。只在条目变化时确认源文件是否移除。
        if (!same && !sourceDirectories.has(directory)) {
          const names: Set<string> = new Set(
            entries.map((file: FileMetadata): string => file.relativePath),
          )
          if (
            before.some(
              (file: FileMetadata): boolean => affectsSource(file) && !names.has(file.relativePath),
            )
          )
            sourceDirectories.add(directory)
        }
      }
      const stable: readonly FileMetadata[] = same ? before : Object.freeze(entries)
      if (!same) {
        modified = true
        if (Option.isNone(prior) && !DerivedViewPaths.contains(directory))
          sourceDirectories.add(directory)
      }
      directories.set(directory, stable)
      const pending: Promise<void>[] = []
      for (const metadata of stable) {
        const { relativePath }: FileMetadata = metadata
        if (same && Option.isSome(previous)) {
          nodes.set(
            relativePath,
            Option.getOrThrow(Option.fromUndefinedOr(previous.value.#nodes.get(relativePath))),
          )
          if (metadata.kind === EntityFileKind.Directory) pending.push(visit(relativePath))
          continue
        }
        Object.freeze(metadata)
        const cached: Option.Option<FileNode> = Option.flatMap(
          previous,
          (tree: ProjectFileTree): Option.Option<FileNode> =>
            Option.fromUndefinedOr(tree.#nodes.get(relativePath)),
        )
        if (
          Option.isSome(cached) &&
          cached.value.metadata.revision === metadata.revision &&
          cached.value.metadata.kind === metadata.kind
        ) {
          nodes.set(relativePath, cached.value)
          if (metadata.kind === EntityFileKind.Directory) pending.push(visit(relativePath))
          continue
        }
        if (metadata.kind === EntityFileKind.Directory) {
          nodes.set(relativePath, { metadata, content: Option.none() })
          affected.add(relativePath)
          pending.push(visit(relativePath))
        } else if (ProjectFileTree.managed(relativePath)) {
          const bytes: Option.Option<Uint8Array> = Option.flatMap(
            delivered,
            (source: DeliveredFiles): Option.Option<Uint8Array> => source.deliveredBytes(metadata),
          )
          if (Option.isSome(bytes))
            nodes.set(relativePath, ProjectFileTree.fileNode(metadata, bytes.value))
          else
            pending.push(
              files.read(relativePath).then((content: Uint8Array): void => {
                nodes.set(relativePath, ProjectFileTree.fileNode(metadata, content))
              }),
            )
        } else nodes.set(relativePath, { metadata, content: Option.none() })
      }
      await Promise.all(pending)
    }
    await visit('.')
    const tree: ProjectFileTree =
      !modified && Option.isSome(previous)
        ? previous.value
        : new ProjectFileTree(nodes, directories)
    return { tree, changed: modified, sourceDirectories }
  }

  private static fileNode(metadata: FileMetadata, bytes: Uint8Array): FileNode {
    return {
      metadata,
      content: Option.some(ProjectFileTree.reference(metadata.relativePath, bytes)),
    }
  }
  public static reference(fileRelativePath: string, bytes: Uint8Array): FileReference {
    /**
     * @cache-lifecycle workspace-file-generation
     * @cache-owner ProjectFileTree.reference
     * @cache-eviction 随文件节点的最后一个引用释放，修订变化建立新节点。
     */
    let decoded: Option.Option<string> = Option.none()
    const content: FileReference = {
      fileRelativePath,
      fingerprint: createHash('sha256').update(bytes).digest('hex'),
      text: (bom: BomPolicy): string => {
        const text: string = Option.getOrElse(decoded, (): string => {
          const source: string = FileText.decode(bytes, BomPolicy.Preserve)
          decoded = Option.some(source)
          return source
        })
        return bom === BomPolicy.Preserve ? text : TextNormalization.withoutBom(text)
      },
      matches: (candidate: Uint8Array): boolean => Buffer.compare(bytes, candidate) === 0,
      copyBytes: (): Uint8Array<ArrayBuffer> => Uint8Array.from(bytes),
    }
    return Object.freeze(content)
  }
  private static managed(relativePath: string): boolean {
    // eslint-disable-next-line no-restricted-properties -- Registry 资源后缀不区分大小写。
    const extension: string = posix.extname(relativePath).toLowerCase()
    // 地图声明树管理体素与植被伴生正文，其他二进制文件只跟踪元数据。
    return (
      FileText.isTextFile(relativePath) ||
      ProjectFileTree.binary.has(extension) ||
      relativePath.endsWith('.voxel.bin') ||
      relativePath.endsWith('.plants.bin')
    )
  }

  public includes(file: FileMetadata): boolean {
    return this.#nodes.get(file.relativePath)?.metadata.revision === file.revision
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public find(relativePath: string): Option.Option<FileMetadata> {
    return Option.map(
      Option.fromUndefinedOr(this.#nodes.get(WorkspacePaths.require(relativePath))),
      (node: FileNode): FileMetadata => node.metadata,
    )
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public metadata(relativePath: string): FileMetadata {
    return Option.getOrThrowWith(
      this.find(relativePath),
      (): Error => new BaselineConflict('快照中没有文件: ' + relativePath, { relativePath }),
    )
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public directory(relativePath: string): readonly FileMetadata[] {
    return Option.getOrThrowWith(
      Option.fromUndefinedOr(this.#directories.get(WorkspacePaths.require(relativePath))),
      (): Error => new BaselineConflict('快照中没有目录: ' + relativePath, { relativePath }),
    )
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-files", { relativePath: string; }>} 快照中没有正文或文件类型不维护正文。
   */
  public text(relativePath: string): string {
    return this.content(relativePath).text(BomPolicy.Strip)
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-files", { relativePath: string; }>} 快照中没有正文或文件类型不维护正文。
   */
  public read(relativePath: string): Uint8Array<ArrayBuffer> {
    return this.content(relativePath).copyBytes()
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-files", { relativePath: string; }>} 快照中没有正文或文件类型不维护正文。
   */
  public content(relativePath: string): FileReference {
    const entry: Option.Option<FileNode> = Option.fromUndefinedOr(
      this.#nodes.get(WorkspacePaths.require(relativePath)),
    )
    if (Option.isNone(entry) || entry.value.metadata.kind !== EntityFileKind.File)
      throw new Failure('project-files', '快照中没有正文: ' + relativePath, { relativePath })
    return Option.getOrThrowWith(
      entry.value.content,
      (): Error =>
        new Failure('project-files', '文件类型不由 Toolkit 维护正文: ' + relativePath, {
          relativePath,
        }),
    )
  }
}
