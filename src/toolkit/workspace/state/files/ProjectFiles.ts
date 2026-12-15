import { posix } from 'node:path'
import { Failure } from '../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { ProjectFileTree, type FileCapture } from './ProjectFileTree.ts'
import type { DeliveredFiles, FileMetadata } from './FileContracts.ts'
import { PlatformFiles } from './PlatformFiles.ts'

/**
 * @anchor workspace-file-cache
 * @anchor workspace-file-cache-inventory
 * @ioc-factory ProjectFiles.open
 */
export class ProjectFiles {
  private constructor(
    private readonly platform: PlatformFiles,
    initial: Option.Option<ProjectFileTree>,
  ) {
    this.root = initial
  }
  public static open(
    platform: PlatformFiles,
    initial: Option.Option<ProjectFileTree> = Option.none(),
  ): ProjectFiles {
    return new ProjectFiles(platform, initial)
  }

  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner ProjectFiles.capture
   * @cache-eviction 成功捕获后替换根，旧代读者释放后回收未共享的节点。
   */
  private root: Option.Option<ProjectFileTree>

  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner ProjectFiles.makeDirectory
   * @cache-eviction 成功捕获新根或移除目录时释放提交中新建的目录授权。
   */
  private readonly createdDirectories: Set<string> = new Set()

  /**
   * @anchor workspace-file-cache
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 路径不在工程维护范围或工程相对路径无效。
   */
  private requireDirectory(relativePath: string): void {
    if (
      relativePath !== '.' &&
      !this.createdDirectories.has(relativePath) &&
      !(Option.isSome(this.root) && this.root.value.hasDirectory(relativePath))
    )
      throw new Failure('project-path-ignored', '路径不在工程维护范围: ' + relativePath, {
        relativePath,
      })
  }

  /** @anchor workspace-file-cache */
  public get current(): ProjectFileTree {
    return Option.getOrThrow(this.root)
  }

  /**
   * @anchor workspace-file-cache
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工程扫描或路径校验失败。
   */
  public async capture(
    changed: Option.Option<readonly string[]> = Option.none(),
    delivered: Option.Option<DeliveredFiles> = Option.none(),
    select: (relativePath: string) => boolean = (): boolean => true,
    baseline: Option.Option<ProjectFileTree> = this.root,
  ): Promise<FileCapture> {
    const capture: FileCapture = await ProjectFileTree.capture(
      this.platform,
      baseline,
      changed,
      delivered,
      select,
    )
    this.root = Option.some(capture.tree)
    this.createdDirectories.clear()
    return capture
  }

  /**
   * @anchor workspace-file-writes
   * @passthrough-exempt 事务按声明基准发布并接收落盘修订。
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 路径不在工程维护范围或写入失败。
   */
  public async write(
    relativePath: string,
    bytes: Uint8Array,
    revision: Option.Option<string>,
  ): Promise<string> {
    this.requireDirectory(posix.dirname(relativePath))
    const expected: Option.Option<Pick<FileMetadata, 'revision' | 'mode'>> = Option.map(
      revision,
      /**
       * @anchor workspace-file-writes
       * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 目标文件元数据不存在或路径无效。
       */
      (value: string): Pick<FileMetadata, 'revision' | 'mode'> => ({
        revision: value,
        mode: this.current.metadata(relativePath).mode,
      }),
    )
    return this.platform.write(relativePath, bytes, expected)
  }

  /**
   * @anchor workspace-file-writes
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 不能删除工程根目录或路径无效。
   */
  public async remove(relativePath: string, expectedRevision: string): Promise<void> {
    if (relativePath === '.') throw new Failure('project-files', '不能删除工程根目录', {})
    this.requireDirectory(posix.dirname(relativePath))
    return this.platform.remove(relativePath, expectedRevision)
  }

  /**
   * @anchor workspace-file-writes
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 不能重复创建工程根目录或路径无效。
   */
  public async makeDirectory(relativePath: string): Promise<void> {
    if (relativePath === '.') throw new Failure('project-files', '不能重复创建工程根目录', {})
    this.requireDirectory(posix.dirname(relativePath))
    await this.platform.makeDirectory(relativePath)
    this.createdDirectories.add(relativePath)
  }

  /**
   * @anchor workspace-file-writes
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 不能删除工程根目录或路径无效。
   */
  public async removeDirectory(relativePath: string): Promise<void> {
    if (relativePath === '.') throw new Failure('project-files', '不能删除工程根目录', {})
    this.requireDirectory(relativePath)
    await this.platform.removeDirectory(relativePath)
    this.createdDirectories.delete(relativePath)
  }
}
