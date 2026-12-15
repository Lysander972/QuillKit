import type {} from '../../../../foundation/failures/Failure.ts'
import { Option, Result } from 'effect'
import { GuidMetadataParser, EntityFileKind } from '../../../../project/FileEntities.ts'
import { AssetGuid, GuidFormat } from '../../../../project/GuidFormat.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import { DerivedViewPaths } from '../../../../project/DerivedViewPaths.ts'
import { CodeFileReader } from '../../../../script/language/format/code_file/CodeFile.ts'
import { BomPolicy, FileText } from '../../../../foundation/text/FileText.ts'
import { TextNormalization } from '../../../../foundation/text/TextNormalization.ts'
import type { ProjectFiles } from '../../files/ProjectFiles.ts'
import type { DeliveredFiles, FileMetadata } from '../../files/FileContracts.ts'
import type { FileCapture, ProjectFileTree } from '../../files/ProjectFileTree.ts'
import { EntityChange } from './EntityChange.ts'
import type {
  EntityDirectoryDeclaration,
  EntityFileDeclaration,
} from '../../../../project/LogicalEntities.ts'

/** @anchor workspace-source-maintenance */
export class WorkspaceMaintenance {
  private readonly baseline: EntityFileDeclaration[] = []
  private readonly directories: EntityDirectoryDeclaration[] = []
  private readonly materialized: EntityFileDeclaration[] = []
  private readonly declarations: ((change: EntityChange) => void)[] = []

  private constructor(private readonly tree: ProjectFileTree) {}

  /**
   * @anchor workspace-source-maintenance
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工程扫描、自愈写入或路径校验失败。
   */
  public static async capture(
    disk: ProjectFiles,
    previous: Option.Option<ProjectFileTree>,
    changed: Option.Option<readonly string[]>,
    delivered: Option.Option<DeliveredFiles> = Option.none(),
  ): Promise<FileCapture> {
    // 启动沿用预读的设置文件。失败后的全量重读只信任已发布代，避免跳过未完成的自愈。
    const capture: FileCapture =
      Option.isNone(changed) && Option.isSome(previous)
        ? await disk.capture(changed, delivered, undefined, previous)
        : await disk.capture(changed, delivered)
    const maintenance: WorkspaceMaintenance = new WorkspaceMaintenance(capture.tree)
    maintenance.declare(previous, capture.sourceDirectories)
    if (maintenance.declarations.length === 0) return capture
    const repaired: FileCapture = await maintenance.commit(disk)
    return {
      tree: repaired.tree,
      changed: true,
      sourceDirectories: new Set([...capture.sourceDirectories, ...repaired.sourceDirectories]),
    }
  }

  /**
   * @anchor workspace-source-maintenance
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 目录对账或 GUID 伴生文件维护失败。
   */
  private declare(
    previous: Option.Option<ProjectFileTree>,
    directories: ReadonlySet<string>,
  ): void {
    for (const directory of directories) {
      // 派生产物由视图声明对账，测试源码保留用户格式。
      if (DerivedViewPaths.contains(directory)) continue
      const normalizeText: boolean = !DerivedViewPaths.isTestSource(directory)
      const entries: readonly FileMetadata[] = this.tree.directory(directory)
      const start: number = this.declarations.length
      const files: Set<string> = new Set()
      const expectedGuids: Set<string> = new Set()
      for (const { relativePath, kind } of entries) {
        if (kind !== EntityFileKind.File) continue
        files.add(relativePath)
        if (LogicalEntityPaths.needsGuid(relativePath))
          expectedGuids.add(LogicalEntityPaths.guid(relativePath))
      }
      for (const file of entries)
        if (file.kind === EntityFileKind.File)
          this.reconcileFile(file, files, expectedGuids, normalizeText, previous)
      if (this.declarations.length !== start)
        this.directories.push({
          relativePath: directory,
          entries: entries
            .map((entry: FileMetadata): string => entry.relativePath)
            .filter(
              (relativePath: string): boolean => relativePath !== DerivedViewPaths.rootRelativePath,
            ),
        })
    }
  }

  /**
   * @anchor workspace-source-maintenance
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} GUID 伴生文件或文本规范化失败。
   */
  private reconcileFile(
    file: FileMetadata,
    files: ReadonlySet<string>,
    expectedGuids: ReadonlySet<string>,
    normalizeText: boolean,
    previous: Option.Option<ProjectFileTree>,
  ): void {
    const { relativePath, revision }: FileMetadata = file
    if (LogicalEntityPaths.isGuid(relativePath) && !expectedGuids.has(relativePath)) {
      const declaration: EntityFileDeclaration = { relativePath, revision }
      this.baseline.push(declaration)
      this.materialized.push(declaration)
      this.declarations.push(
        /**
         * @anchor workspace-source-maintenance
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 孤立 GUID 文件删除失败。
         */
        (change: EntityChange): void => {
          change.delete(relativePath)
        },
      )
      return
    }
    const start: number = this.declarations.length
    const normalize: boolean =
      normalizeText &&
      FileText.isTextFile(relativePath) &&
      !Option.exists(previous, (tree: ProjectFileTree): boolean => tree.includes(file))
    const text: Option.Option<string> = normalize
      ? Option.some(this.normalize(file))
      : Option.none()
    const companion: string = LogicalEntityPaths.guid(relativePath)
    if (expectedGuids.has(companion) && !files.has(companion)) {
      const guid: string = this.guid(relativePath, text)
      this.declarations.push(
        /**
         * @anchor workspace-source-maintenance
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} GUID 伴生文件创建失败。
         */
        (change: EntityChange): void => {
          change.create(companion, GuidMetadataParser.stringify(guid))
        },
      )
    }
    if (this.declarations.length !== start) this.baseline.push({ relativePath, revision })
  }

  /**
   * @anchor workspace-source-maintenance
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 文本规范化或候选写入声明失败。
   */
  private normalize({ relativePath, revision }: FileMetadata): string {
    const source: string = this.tree.content(relativePath).text(BomPolicy.Preserve)
    if (!source.startsWith('\uFEFF') && !source.includes('\r')) return source
    const normalized: string = TextNormalization.format(source, FileText.policy(relativePath))
    this.materialized.push({ relativePath, revision })
    this.declarations.push(
      /**
       * @anchor workspace-source-maintenance
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 规范化正文写入失败。
       */
      (change: EntityChange): void => {
        change.write(relativePath, normalized)
      },
    )
    return normalized
  }

  /**
   * @anchor workspace-source-maintenance
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 自愈提交或回填扫描失败。
   */
  private async commit(disk: ProjectFiles): Promise<FileCapture> {
    const change: EntityChange = EntityChange.open(
      this.tree,
      '.',
      this.baseline,
      this.directories,
      [],
      this.materialized,
    )
    for (const declare of this.declarations) declare(change)
    const repaired: ReadonlySet<string> = new Set(await change.commit(disk))
    // 只回填本次自愈的路径。同时发生的外部保存归下一批监听事件。
    return disk.capture(
      Option.some(change.affectedDirectories()),
      Option.some(change),
      (relativePath: string): boolean => repaired.has(relativePath),
    )
  }

  /**
   * @anchor workspace-source-maintenance
   * @fallback Registry 无有效内嵌身份时分配新 GUID。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 内嵌 GUID 读取失败。
   */
  private guid(relativePath: string, source: Option.Option<string>): string {
    const extension: string = LogicalEntityPaths.assetExtension(relativePath)
    let embedded: Option.Option<string> = Option.none()
    if (extension === '.code') {
      const text: string = Option.getOrElse(
        source,
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} 工程相对路径或快照正文无效。
         */
        (): string => this.tree.text(relativePath),
      )
      const parsed: Result.Result<Option.Option<string>, unknown> = Result.try(
        /**
         * @anchor workspace-source-maintenance
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 代码文件 GUID 解析失败。
         */
        (): Option.Option<string> => CodeFileReader.readGuid(text),
      )
      if (Result.isSuccess(parsed)) embedded = parsed.success
    } else if (['.map', '.mech', '.canvas'].includes(extension)) {
      const bytes: Uint8Array = this.tree.content(relativePath).copyBytes()
      if (bytes[0] === 32) {
        const guid: string = Buffer.from(bytes.subarray(1, 33)).toString('latin1')
        if (GuidFormat.validate(guid)) embedded = Option.some(guid)
      }
    }
    return Option.getOrElse(
      Option.filter(embedded, (value: string): boolean => value !== '0'.repeat(32)),
      AssetGuid.allocate,
    )
  }
}
