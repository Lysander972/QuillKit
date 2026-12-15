import { Failure, WorkspaceFailure } from '../../../foundation/failures/Failure.ts'
import { EntityBaseline } from '../../../project/LogicalEntities.ts'
import fsPromises, { link, mkdtemp, readdir, rm, rmdir, writeFile } from 'node:fs/promises'
import fs, { lstatSync, unlinkSync, type BigIntStats, type Dirent } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { Option } from 'effect'
import pLimit, { type LimitFunction } from 'p-limit'
import writeFileAtomic from 'write-file-atomic'
import { WorkspacePaths } from '../../../project/WorkspacePaths.ts'
import { EntityFileKind } from '../../../project/FileEntities.ts'
import type { FileMetadata } from './FileContracts.ts'

interface IgnoredProjectPath {
  readonly relativePath: string
}

/**
 * @anchor workspace-file-paths
 * @ioc-factory PlatformFiles.open
 */
export class PlatformFiles {
  private readonly slots: LimitFunction

  public static async open(workspaceFullPath: string, parallelism: number): Promise<PlatformFiles> {
    return new PlatformFiles(await fsPromises.realpath(workspaceFullPath), parallelism)
  }

  private constructor(
    public readonly rootFullPath: string,
    parallelism: number,
  ) {
    this.slots = pLimit(parallelism)
  }

  /**
   * @anchor workspace-file-cache
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径不在工程维护范围。
   */
  public read(relativePath: string): Promise<Uint8Array> {
    return this.atPath(relativePath, (fullPath: string): Promise<Uint8Array> =>
      fsPromises.readFile(fullPath),
    )
  }

  /**
   * @anchor workspace-file-paths
   * @fallback 条目在目录枚举与元数据读取之间被删除时，从本批结果中省略。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径不在工程维护范围。
   * @throws {Failure<"platform-files", { relativePath: string; }>} 不支持的工程文件类型。
   */
  public async directory(
    relativePath: string,
    select: (relativePath: string) => boolean,
  ): Promise<readonly FileMetadata[]> {
    const entries: Dirent[] = await this.atPath(
      relativePath,
      (fullPath: string): Promise<Dirent[]> => readdir(fullPath, { withFileTypes: true }),
    )
    const children: string[] = entries
      .filter(
        (entry: Dirent): boolean =>
          !entry.isSymbolicLink() && !WorkspacePaths.isIgnored(entry.name),
      )
      .map(
        /**
         * @anchor workspace-file-paths
         * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工程相对路径不符合路径规范。
         */
        (entry: Dirent): string => WorkspacePaths.require(posix.join(relativePath, entry.name)),
      )
      .filter(select)
      .sort()
    const metadata: readonly Option.Option<FileMetadata>[] = await Promise.all(
      children.map(
        /**
         * @anchor workspace-file-paths
         * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 子路径校验失败或不受支持。
         */
        async (childRelativePath: string): Promise<Option.Option<FileMetadata>> => {
          try {
            return Option.some(
              await this.atPath(
                childRelativePath,
                /**
                 * @anchor workspace-file-paths
                 * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 路径是符号链接或不支持的工程文件类型。
                 */
                (fullPath: string): Promise<FileMetadata> =>
                  PlatformFiles.metadataAt(fullPath, childRelativePath),
              ),
            )
          } catch (cause: unknown) {
            // jscpd:ignore-start — ENOENT 在目录枚举与单文件读取的 IO 边界按同一合同收敛。
            if (cause instanceof Error) {
              if (WorkspaceFailure.isMissingFile(cause)) return Option.none()
              throw cause
            } else {
              throw cause
            }
            // jscpd:ignore-end
          }
        },
      ),
    )
    return metadata.flatMap(Option.toArray)
  }

  /**
   * @anchor workspace-file-paths
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径是符号链接。
   * @throws {Failure<"platform-files", { relativePath: string; }>} 不支持的工程文件类型。
   */
  public async rootFile(relativePath: string): Promise<Option.Option<FileMetadata>> {
    const fullPath: string = join(this.rootFullPath, WorkspacePaths.require(relativePath))
    try {
      const info: BigIntStats = await fsPromises.lstat(fullPath, { bigint: true })
      return info.isFile() ? Option.some(PlatformFiles.metadata(info, relativePath)) : Option.none()
    } catch (cause: unknown) {
      // jscpd:ignore-start — ENOENT 在目录枚举与单文件读取的 IO 边界按同一合同收敛。
      if (cause instanceof Error) {
        if (WorkspaceFailure.isMissingFile(cause)) return Option.none()
        throw cause
      } else {
        throw cause
      }
      // jscpd:ignore-end
    }
  }
  /**
   * @anchor workspace-file-paths
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径是符号链接。
   * @throws {Failure<"platform-files", { relativePath: string; }>} 不支持的工程文件类型。
   */
  private static async metadataAt(fullPath: string, relativePath: string): Promise<FileMetadata> {
    const info: BigIntStats = await fsPromises.lstat(fullPath, { bigint: true })
    return PlatformFiles.metadata(info, relativePath)
  }
  /**
   * @anchor workspace-file-paths
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径是符号链接。
   * @throws {Failure<"platform-files", { relativePath: string; }>} 不支持的工程文件类型。
   */
  private static metadata(info: BigIntStats, relativePath: string): FileMetadata {
    if (info.isSymbolicLink()) throw PlatformFiles.ignored(relativePath)
    if (!info.isFile() && !info.isDirectory())
      throw new Failure('platform-files', '不支持的工程文件类型: ' + relativePath, { relativePath })
    return {
      relativePath,
      kind: info.isFile() ? EntityFileKind.File : EntityFileKind.Directory,
      revision: PlatformFiles.revision(info),
      size: info.size,
      mode: Number(info.mode & 0o777n),
    }
  }

  /**
   * @anchor workspace-file-writes
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径不在工程维护范围。
   */
  public write(
    relativePath: string,
    bytes: Uint8Array,
    expected: Option.Option<Pick<FileMetadata, 'revision' | 'mode'>>,
  ): Promise<string> {
    return this.atPath(
      relativePath,
      /**
       * @throws {import('../../../project/LogicalEntities.ts').BaselineConflict<{}>} 候选文件基准已变化。
       */
      async (fullPath: string): Promise<string> => {
        const directoryFullPath: string = await mkdtemp(join(dirname(fullPath), '.toolkit-write-'))
        const stagedFullPath: string = join(directoryFullPath, 'content')
        try {
          if (Option.isNone(expected)) {
            await writeFile(stagedFullPath, bytes, { flag: 'wx', flush: true })
          } else {
            const content: Buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
            await writeFileAtomic(stagedFullPath, content, { mode: expected.value.mode })
          }
          const staged: string = PlatformFiles.revision(
            await fsPromises.lstat(stagedFullPath, { bigint: true }),
          )
          if (Option.isNone(expected)) await link(stagedFullPath, fullPath)
          else {
            PlatformFiles.requireRevision(fullPath, relativePath, expected.value.revision)
            fs.renameSync(stagedFullPath, fullPath)
          }
          return staged
        } finally {
          await rm(directoryFullPath, { recursive: true })
        }
      },
    )
  }

  private static revision(info: BigIntStats): string {
    // 链接计数改变 ctime，不改变创建时间或正文修订。
    return [info.dev, info.ino, info.birthtimeNs, info.mtimeNs, info.size].join(':')
  }

  /**
   * @throws {import('../../../project/LogicalEntities.ts').BaselineConflict<{}>} 候选文件基准已变化。
   */
  private static requireRevision(fullPath: string, relativePath: string, expected: string): void {
    const actual: string = PlatformFiles.revision(lstatSync(fullPath, { bigint: true }))
    EntityBaseline.requireMatch(relativePath, expected, actual, '候选文件基准已变化')
  }

  /**
   * @anchor workspace-file-writes
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径不在工程维护范围。
   */
  public remove(relativePath: string, revision: string): Promise<void> {
    return this.atPath(
      relativePath,
      /**
       * @throws {import('../../../project/LogicalEntities.ts').BaselineConflict<{}>} 候选文件基准已变化。
       */
      (fullPath: string): Promise<void> => {
        PlatformFiles.requireRevision(fullPath, relativePath, revision)
        unlinkSync(fullPath)
        return Promise.resolve()
      },
    )
  }

  /**
   * @anchor workspace-file-writes
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径不在工程维护范围。
   */
  public makeDirectory(relativePath: string): Promise<void> {
    return this.atPath(relativePath, (fullPath: string): Promise<void> =>
      fsPromises.mkdir(fullPath),
    )
  }

  /**
   * @anchor workspace-file-writes
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径不在工程维护范围。
   */
  public removeDirectory(relativePath: string): Promise<void> {
    return this.atPath(relativePath, (fullPath: string): Promise<void> => rmdir(fullPath))
  }

  /**
   * @anchor workspace-file-paths
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"project-path-ignored", IgnoredProjectPath>} 路径不在工程维护范围。
   */
  private atPath<Value>(
    relativePath: string,
    operation: (fullPath: string) => Promise<Value>,
  ): Promise<Value> {
    WorkspacePaths.require(relativePath)
    if (WorkspacePaths.isIgnored(relativePath)) throw PlatformFiles.ignored(relativePath)
    return this.slots(operation, join(this.rootFullPath, relativePath))
  }

  private static ignored(
    relativePath: string,
  ): Failure<'project-path-ignored', IgnoredProjectPath> {
    return new Failure('project-path-ignored', '路径不在工程维护范围: ' + relativePath, {
      relativePath,
    })
  }
}
