import { ReferenceViewEntity } from '../formats/ToolkitEntity.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { RuntimeObservation } from '../../../compute/performance/RuntimePerformance.ts'
import { FileText, BomPolicy } from '../../../../foundation/text/FileText.ts'
import { DerivedViewPaths } from '../../../../project/DerivedViewPaths.ts'
import type {
  EntityReadBaseline,
  LogicalEntity,
  LogicalEntitySnapshot,
} from '../../../../project/LogicalEntities.ts'
import { EntityBaseline } from '../../../../project/LogicalEntities.ts'
import { posix } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { Graph } from '@dagrejs/graphlib'
import { WorkspaceTasks } from '../../../compute/WorkspaceTasks.ts'
import { normalize, virtualFs } from '@angular-devkit/core'
import { HostTree, MergeStrategy } from '@angular-devkit/schematics'
import type { Tree, Action } from '@angular-devkit/schematics'
import { Option } from 'effect'
import { CanvasConverter } from '../../../../canvas/CanvasConverter.ts'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'
import type { FileEntity } from '../../../../project/FileEntities.ts'
import type {
  EntityFileDeclaration,
  EntityDirectoryDeclaration,
} from '../../../../project/LogicalEntities.ts'
import type { DeliveredFiles, FileMetadata } from '../../files/FileContracts.ts'
import { EntityFileKind } from '../../../../project/FileEntities.ts'
import { ProjectFiles } from '../../files/ProjectFiles.ts'
import type { ProjectFileTree } from '../../files/ProjectFileTree.ts'
import type { EncodedEntityFile, FormatEntity } from '../formats/FormatEntity.ts'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import type { SemanticReadInput } from '../sources/LogicalEntitySources.ts'
import type { EntitySourceFiles } from '../sources/EntitySources.ts'
import { CandidateSourceFiles } from './CandidateSourceFiles.ts'

/** @anchor derived-view-entity-reconciliation */
export class DerivedEntityChange {
  private readonly plan: Graph<string, () => Promise<void>, string> = new Graph({ directed: true })
  private readonly affected: Set<string> = new Set()

  public constructor(private readonly files: ProjectFiles) {}

  /**
   * @anchor derived-view-entity-reconciliation
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 产物超出派生目录、编码失败或写入失败。
   */
  public async commit(products: ReadonlyMap<string, Promise<FormatEntity>>): Promise<void> {
    const delivered: Map<string, EncodedEntityFile> = new Map()
    const root: string = DerivedViewPaths.rootRelativePath
    const parent: string = posix.dirname(root)
    const tree: ProjectFileTree = this.files.current
    const wanted: Set<string> = new Set([
      '.',
      parent,
      root,
      DerivedViewPaths.viewsRelativePath,
      ReferenceViewEntity.directoryRelativePath,
    ])
    for (const [relativePath, product] of products) {
      WorkspacePaths.require(relativePath)
      if (!DerivedViewPaths.contains(relativePath) || relativePath === root)
        throw new Failure('derived-view', '产物超出派生目录', { relativePath })
      for (
        let directory: string = posix.dirname(relativePath);
        !wanted.has(directory);
        directory = posix.dirname(directory)
      )
        wanted.add(directory)
      this.plan.setNode(
        relativePath,
        /**
         * @anchor derived-view-entity-reconciliation
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 产物路径与声明不符或写入失败。
         */
        async (): Promise<void> => {
          const encoded: readonly EncodedEntityFile[] = (await product).encode()
          const file: EncodedEntityFile = Option.getOrThrow(Option.fromUndefinedOr(encoded[0]))
          if (encoded.length !== 1 || file.fileRelativePath !== relativePath)
            throw new Failure('derived-view', '产物路径与声明不符', { relativePath })
          const existing: Option.Option<FileMetadata> = tree.find(relativePath)
          if (Option.isSome(existing) && tree.content(relativePath).matches(file.bytes)) return
          this.affected.add(posix.dirname(relativePath))
          const revision: string = await this.files.write(
            relativePath,
            file.bytes,
            Option.map(existing, (entry: FileMetadata): string => entry.revision),
          )
          delivered.set(revision, file)
          RuntimeObservation.count('writtenBytes', file.bytes.byteLength)
        },
      )
    }
    for (const directory of wanted) {
      if (tree.hasDirectory(directory)) continue
      this.plan.setNode(
        directory,
        /**
         * @anchor derived-view-entity-reconciliation
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 派生目录创建失败。
         */
        (): Promise<void> => this.files.makeDirectory(directory),
      )
      this.affected.add(posix.dirname(directory))
    }
    for (const path of this.plan.nodes()) {
      const ancestor: string = posix.dirname(path)
      if (this.plan.hasNode(ancestor)) this.plan.setEdge(ancestor, path)
    }
    const pending: string[] = tree.hasDirectory(root) ? [root] : []
    for (const directory of pending) {
      for (const entry of tree.directory(directory)) {
        const path: string = entry.relativePath
        if (!DerivedViewPaths.contains(path)) continue
        if (entry.kind === EntityFileKind.Directory) pending.push(path)
        if (wanted.has(path) || products.has(path)) continue
        this.affected.add(directory)
        this.plan.setNode(
          path,
          /**
           * @anchor derived-view-entity-reconciliation
           * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 派生路径删除失败。
           */
          (): Promise<void> =>
            entry.kind === EntityFileKind.Directory
              ? this.files.removeDirectory(path)
              : this.files.remove(path, entry.revision),
        )
        if (!wanted.has(directory)) this.plan.setEdge(path, directory)
      }
    }
    try {
      await WorkspaceTasks.execute(this.plan)
    } finally {
      if (this.affected.size > 0)
        await this.files.capture(
          Option.some([...this.affected]),
          Option.some({
            deliveredBytes: (file: FileMetadata): Option.Option<Uint8Array> =>
              Option.map(
                Option.fromUndefinedOr(delivered.get(file.revision)),
                (output: EncodedEntityFile): Uint8Array => output.bytes,
              ),
          }),
          (relativePath: string): boolean =>
            relativePath === parent || DerivedViewPaths.contains(relativePath),
        )
    }
  }
}

interface ChangedCanvas {
  readonly relativePath: string
  readonly document: CanvasDocument
}

enum DirectoryAction {
  Create = 'create',
  Delete = 'delete',
}

/** @anchor entity-candidates */
export class EntityChange implements DeliveredFiles {
  private readonly deliveredRevisions: Map<string, string> = new Map()

  /**
   * @anchor entity-candidates
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 候选文件正文读取失败。
   */
  public deliveredBytes(file: FileMetadata): Option.Option<Uint8Array> {
    if (this.deliveredRevisions.get(file.relativePath) !== file.revision) return Option.none()
    return Option.some(Uint8Array.from(this.readBytes(file.relativePath)))
  }

  private validated: Option.Option<EntityReadBaseline> = Option.none()
  private analysis: Option.Option<SemanticReadInput> = Option.none()

  private constructor(
    public readonly relativePath: string,
    private readonly source: EntitySourceFiles,
    private readonly baseline: readonly EntityFileDeclaration[],
    private readonly materializedFiles: ReadonlySet<string>,
    private readonly backend: virtualFs.SimpleMemoryHost,
    private readonly tree: Tree,
    private readonly directories: readonly EntityDirectoryDeclaration[],
    private readonly createdDirectories: Set<string>,
    private readonly deletedDirectories: Set<string>,
    public readonly fixedInputs: EntityReadBaseline['fixedInputs'],
  ) {}

  private declaresDirectory(relativePath: string): boolean {
    return this.directories.some(
      (directory: EntityDirectoryDeclaration): boolean => directory.relativePath === relativePath,
    )
  }

  /** @anchor entity-candidates */
  public get readBaseline(): EntityReadBaseline {
    return Option.getOrElse(this.validated, (): EntityReadBaseline => ({
      files: this.baseline,
      directories: this.directories,
      fixedInputs: this.fixedInputs,
    }))
  }

  /**
   * @anchor entity-candidates
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 候选已冻结、脚本解析失败或语义读取失败。
   */
  public analyze(
    analyze: (sources: EntitySourceFiles) => SemanticReadInput,
  ): SemanticReadInput['assembly'] {
    this.assertMutable()
    const entries: ReadonlyMap<string, Option.Option<FileMetadata>> = this.candidateEntries()
    const sources: CandidateSourceFiles = new CandidateSourceFiles(
      this.source,
      this.tree,
      this.readBaseline,
      this.materializedFiles,
      entries,
      this.createdDirectories,
    )
    const result: SemanticReadInput = analyze(sources)
    for (const failure of result.scriptFailures)
      if (entries.has(failure.sourceRelativePath)) throw failure.cause
    sources.includeBaseline(result.baseline)
    this.validated = Option.some(sources.readBaseline(result.baseline.fixedInputs))
    this.analysis = Option.some(result)
    return result.assembly
  }

  /** 候选文件尚无磁盘修订。只在实际文件和目录与该次分析完全一致时移交结果。 */
  public publishedInput(snapshot: LogicalEntitySnapshot): Option.Option<SemanticReadInput> {
    return Option.filter(this.analysis, (input: SemanticReadInput): boolean => {
      const expected: readonly LogicalEntity[] = input.assembly.entities.entities
      return (
        expected.length === snapshot.entities.length &&
        expected.every((entity: LogicalEntity, index: number): boolean => {
          const actual: LogicalEntity = Option.getOrThrow(
            Option.fromUndefinedOr(snapshot.entities[index]),
          )
          return (
            entity.id === actual.id &&
            isDeepStrictEqual(entity.directories, actual.directories) &&
            entity.files.length === actual.files.length &&
            entity.files.every(
              ({ relativePath, revision }: EntityFileDeclaration, position: number): boolean => {
                const file: EntityFileDeclaration = Option.getOrThrow(
                  Option.fromUndefinedOr(actual.files[position]),
                )
                return (
                  file.relativePath === relativePath &&
                  file.revision ===
                    (revision === '' ? this.deliveredRevisions.get(relativePath) : revision)
                )
              },
            )
          )
        })
      )
    })
  }

  private candidateEntries(): ReadonlyMap<string, Option.Option<FileMetadata>> {
    const entries: Map<string, Option.Option<FileMetadata>> = new Map()
    for (const action of this.tree.actions) {
      const relativePath: string = EntityChange.relativePath(action)
      if (action.kind === 'd' || action.kind === 'r') entries.set(relativePath, Option.none())
      if (action.kind === 'd') continue
      const targetRelativePath: string =
        action.kind === 'r' ? posix.relative('/', action.to) : relativePath
      const bytes: Buffer = Option.getOrThrow(
        Option.fromNullishOr(this.tree.read(targetRelativePath)),
      )
      entries.set(
        targetRelativePath,
        Option.some({
          relativePath: targetRelativePath,
          kind: EntityFileKind.File,
          revision: '',
          size: BigInt(bytes.length),
          mode: 0o666,
        }),
      )
    }
    for (const relativePath of this.deletedDirectories) entries.set(relativePath, Option.none())
    for (const relativePath of this.createdDirectories)
      entries.set(
        relativePath,
        Option.some({
          relativePath,
          kind: EntityFileKind.Directory,
          revision: '',
          size: 0n,
          mode: 0o777,
        }),
      )
    return entries
  }

  /**
   * @anchor entity-candidates
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 候选范围或写入路径无效。
   */
  public static prepare(
    files: EntitySourceFiles,
    entity: FileEntity,
    bytes: Uint8Array,
  ): EntityChange {
    const candidate: EntityChange = EntityChange.open(
      files,
      entity.relativePath,
      [
        { relativePath: entity.relativePath, revision: entity.revision },
        { relativePath: entity.guidRelativePath, revision: entity.guidRevision },
      ],
      [],
    )
    candidate.write(entity.relativePath, bytes)
    return candidate
  }

  /** @anchor entity-candidates */
  public branch(): EntityChange {
    const tree: Tree = new HostTree(this.backend)
    for (const action of this.tree.actions) tree.apply(action, MergeStrategy.Error)
    return new EntityChange(
      this.relativePath,
      this.source,
      this.baseline,
      this.materializedFiles,
      this.backend,
      tree,
      this.directories,
      new Set(this.createdDirectories),
      new Set(this.deletedDirectories),
      this.fixedInputs,
    )
  }

  /**
   * @anchor entity-candidates
   * @throws {Failure<"entity-change", {}>} 候选不属于同一实体文件基准或已分析不可修改。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 目录动作冲突。
   */
  public merge(candidate: EntityChange): void {
    this.assertMutable()
    if (this.relativePath !== candidate.relativePath || this.baseline !== candidate.baseline)
      throw new Failure('entity-change', '候选不属于同一实体文件基准', {})
    for (const relativePath of candidate.createdDirectories)
      if (this.deletedDirectories.has(relativePath))
        throw new Failure('entity-change', `目录动作冲突: ${relativePath}`, { relativePath })
    for (const relativePath of candidate.deletedDirectories)
      if (this.createdDirectories.has(relativePath))
        throw new Failure('entity-change', `目录动作冲突: ${relativePath}`, { relativePath })
    this.tree.merge(candidate.tree, MergeStrategy.Error)
    for (const relativePath of candidate.createdDirectories)
      this.createdDirectories.add(relativePath)
    for (const relativePath of candidate.deletedDirectories)
      this.deletedDirectories.add(relativePath)
  }

  /** @anchor entity-candidates */
  public static open(
    files: EntitySourceFiles,
    relativePath: string,
    baseline: readonly EntityFileDeclaration[],
    directories: readonly EntityDirectoryDeclaration[],
    fixedInputs: EntityReadBaseline['fixedInputs'] = [],
    materialized: readonly EntityFileDeclaration[] = baseline,
  ): EntityChange {
    const backend: virtualFs.SimpleMemoryHost = new virtualFs.SimpleMemoryHost()
    const host: virtualFs.SyncDelegateHost = new virtualFs.SyncDelegateHost(backend)
    for (const file of materialized)
      host.write(normalize('/' + file.relativePath), files.read(file.relativePath).buffer)
    return new EntityChange(
      relativePath,
      files,
      baseline,
      new Set(materialized.map((file: EntityFileDeclaration): string => file.relativePath)),
      backend,
      new HostTree(backend),
      directories,
      new Set(),
      new Set(),
      fixedInputs,
    )
  }

  /**
   * @anchor entity-candidates
   * @passthrough-exempt 候选操作必须通过 Schematics Tree 读取内存内容，不能绕过候选访问 ProjectFiles。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  public readText(relativePath: string): string {
    return FileText.decode(this.readBytes(relativePath))
  }

  /**
   * @anchor entity-candidates
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  public readBytes(relativePath: string): Uint8Array {
    this.requireScope(relativePath)
    return Option.getOrThrow(Option.fromNullishOr(this.tree.read(relativePath)))
  }

  /**
   * @anchor entity-candidates
   * @passthrough-exempt 写操作统一进入候选 Tree，由 Tree 负责同路径 create/overwrite action。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围或缺少文件。
   */
  public write(relativePath: string, content: Uint8Array | string): void {
    this.assertMutable()
    this.requireScope(relativePath)
    const bytes: Buffer = EntityChange.encode(relativePath, content)
    if (
      !bytes.equals(
        Option.getOrThrowWith(
          Option.fromNullishOr(this.tree.read(relativePath)),
          (): Error =>
            new Failure('entity-change', '候选树缺少文件: ' + relativePath, { relativePath }),
        ),
      )
    )
      this.tree.overwrite(relativePath, bytes)
  }

  /**
   * @anchor entity-candidates
   * @passthrough-exempt 创建操作统一进入候选 Tree，提交阶段才连接 ProjectFiles。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  public create(relativePath: string, content: Uint8Array | string): void {
    this.assertMutable()
    this.requireScope(relativePath)
    this.tree.create(relativePath, EntityChange.encode(relativePath, content))
  }

  /**
   * @anchor entity-candidates
   * @throws {Failure<string, object>} 文本或文件格式不符合对应策略。
   */
  private static encode(relativePath: string, content: Uint8Array | string): Buffer {
    if (typeof content === 'string') {
      FileText.require(content, relativePath)
      return Buffer.from(FileText.encode(content))
    }
    // 测试区保存用户原始 TS 文本格式，普通工程文本执行格式合同。
    if (DerivedViewPaths.isTestSource(relativePath)) FileText.decode(content, BomPolicy.Preserve)
    else FileText.requireFile(content, relativePath)
    return Buffer.from(content)
  }

  /**
   * @anchor entity-candidates
   * @passthrough-exempt 删除操作统一进入候选 Tree，提交阶段才连接 ProjectFiles。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  public delete(relativePath: string): void {
    this.assertMutable()
    this.requireScope(relativePath)
    this.tree.delete(relativePath)
  }

  /**
   * @anchor entity-candidates
   * @passthrough-exempt 重命名必须保留 Schematics 的原生 action 语义，提交阶段编译为文件原语。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径或目标文本格式无效。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  public rename(sourceRelativePath: string, targetRelativePath: string): void {
    this.assertMutable()
    this.requireScope(sourceRelativePath)
    this.requireScope(targetRelativePath)
    if (FileText.isTextFile(targetRelativePath)) {
      const bytes: Buffer = Option.getOrThrow(
        Option.fromNullishOr(this.tree.read(sourceRelativePath)),
      )
      FileText.requireFile(bytes, targetRelativePath)
    }
    this.tree.rename(sourceRelativePath, targetRelativePath)
  }

  /**
   * @anchor entity-candidates
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围或目录已存在。
   */
  public createDirectory(relativePath: string): void {
    this.changeDirectory(relativePath, DirectoryAction.Create)
  }

  /**
   * @anchor entity-candidates
   * @passthrough-exempt 目录动作集中记录候选范围，提交阶段按目录声明连接 ProjectFiles。
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围或目录不在基准中。
   */
  public deleteDirectory(relativePath: string): void {
    this.changeDirectory(relativePath, DirectoryAction.Delete)
  }

  /**
   * @anchor entity-candidates
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围或目录动作非法。
   */
  private changeDirectory(relativePath: string, action: DirectoryAction): void {
    this.assertMutable()
    this.requireScope(relativePath)
    if (action === DirectoryAction.Create) {
      if (this.declaresDirectory(relativePath))
        throw new Failure('entity-change', `目录已存在: ${relativePath}`, { relativePath })
      this.createdDirectories.add(relativePath)
      return
    }
    if (!this.declaresDirectory(relativePath))
      throw new Failure('entity-change', `目录不在基准声明中: ${relativePath}`, { relativePath })
    this.deletedDirectories.add(relativePath)
  }

  /** @anchor entity-candidates */
  public affectedDirectories(): readonly string[] {
    return [
      ...new Set([
        ...[...this.createdDirectories, ...this.deletedDirectories].map(
          (relativePath: string): string => posix.dirname(relativePath),
        ),
        ...this.tree.actions.flatMap((action: Action): string[] =>
          action.kind === 'r'
            ? [
                posix.dirname(EntityChange.relativePath(action)),
                posix.dirname(posix.relative('/', action.to)),
              ]
            : [posix.dirname(EntityChange.relativePath(action))],
        ),
      ]),
    ]
  }

  /**
   * @anchor entity-candidates
   * @throws {Failure<string, object>} Canvas 二进制数据无效。
   */
  public changedCanvases(): readonly ChangedCanvas[] {
    return this.tree.actions.flatMap(
      /**
       * @anchor entity-candidates
       * @throws {Failure<string, object>} Canvas 二进制数据无效。
       */
      (action: Action): readonly ChangedCanvas[] => {
        if (action.kind !== 'c' && action.kind !== 'o') return []
        const relativePath: string = EntityChange.relativePath(action)
        return posix.extname(relativePath) === '.canvas'
          ? [{ relativePath, document: CanvasConverter.fromBinary(action.content) }]
          : []
      },
    )
  }

  /**
   * @anchor entity-candidates
   * @throws {import('../../../../project/LogicalEntities.ts').BaselineConflict<{}>} 基线文件修订冲突。
   */
  public includeFiles(files: EntityReadBaseline['files']): void {
    const baseline: EntityReadBaseline = this.readBaseline
    this.validated = Option.some({
      ...baseline,
      files: EntityBaseline.merge(
        [...baseline.files, ...files],
        (file: EntityFileDeclaration): string => file.relativePath,
      ),
    })
  }

  /**
   * @anchor entity-candidates
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 候选目录或文件落盘失败。
   */
  public async commit(files: ProjectFiles): Promise<readonly string[]> {
    const baseline: EntityReadBaseline = this.readBaseline
    const actions: readonly Action[] = this.tree.actions
    const plan: Graph<string, () => Promise<void>, string> = new Graph({ directed: true })
    const revisions: Map<string, string> = new Map(
      baseline.files.map((file: EntityFileDeclaration): [string, string] => [
        file.relativePath,
        file.revision,
      ]),
    )
    const moves: Map<string, string> = new Map()
    const writes: Set<string> = new Set()
    const removals: Set<string> = new Set()
    for (const action of actions)
      if (action.kind === 'r')
        moves.set(posix.relative('/', action.to), EntityChange.relativePath(action))
    for (const directory of this.createdDirectories)
      plan.setNode(
        directory,
        /**
         * @anchor entity-candidates
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 候选目录创建失败。
         */
        (): Promise<void> => files.makeDirectory(directory),
      )
    for (const directory of this.deletedDirectories)
      plan.setNode(
        directory,
        /**
         * @anchor entity-candidates
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 候选目录删除失败。
         */
        (): Promise<void> => files.removeDirectory(directory),
      )
    for (const action of actions) {
      const source: string = EntityChange.relativePath(action)
      if (action.kind === 'd' || action.kind === 'r') {
        removals.add(source)
        plan.setNode(
          source,
          /**
           * @anchor entity-candidates
           * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 候选文件删除失败。
           */
          (): Promise<void> =>
            files.remove(source, Option.getOrThrow(Option.fromUndefinedOr(revisions.get(source)))),
        )
      }
      if (action.kind === 'd' || (action.kind === 'o' && moves.has(source))) continue
      const target: string = action.kind === 'r' ? posix.relative('/', action.to) : source
      const content: Buffer =
        action.kind === 'r'
          ? Option.getOrThrow(Option.fromNullishOr(this.tree.read(target)))
          : action.content
      const revision: Option.Option<string> =
        action.kind === 'o'
          ? Option.some(Option.getOrThrow(Option.fromUndefinedOr(revisions.get(target))))
          : Option.none()
      writes.add(target)
      plan.setNode(
        target,
        /**
         * @anchor entity-candidates
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 候选文件写入失败。
         */
        async (): Promise<void> => {
          const actual: string = await files.write(target, content, revision)
          this.deliveredRevisions.set(target, actual)
          RuntimeObservation.count('writtenBytes', content.byteLength)
        },
      )
    }
    // 目录创建先于子项，删除顺序相反。移动目标交付后才能撤下来源。
    for (const path of plan.nodes()) {
      const parent: string = posix.dirname(path)
      if (this.createdDirectories.has(parent)) plan.setEdge(parent, path)
      if (this.deletedDirectories.has(parent)) plan.setEdge(path, parent)
    }
    for (const [target, source] of moves) plan.setEdge(target, source)
    // 新资产必须先交付伴生身份；清单只能引用已交付的脚本，删除时先解除引用。
    for (const path of writes) {
      const guid: string = LogicalEntityPaths.guid(path)
      if (writes.has(guid)) plan.setEdge(guid, path)
      if (LogicalEntityPaths.isCode(path)) {
        const list: string = LogicalEntityPaths.scriptList(posix.dirname(path))
        if (writes.has(list)) plan.setEdge(path, list)
      }
    }
    for (const path of removals) {
      const guid: string = LogicalEntityPaths.guid(path)
      if (removals.has(guid)) plan.setEdge(path, guid)
      if (LogicalEntityPaths.isCode(path)) {
        const list: string = LogicalEntityPaths.scriptList(posix.dirname(path))
        if (writes.has(list) || removals.has(list)) plan.setEdge(list, path)
      }
    }
    return WorkspaceTasks.execute(plan)
  }

  /**
   * @anchor entity-candidates
   * @throws {Failure<"entity-change", {}>} 已分析的候选不可修改。
   */
  private assertMutable(): void {
    if (Option.isSome(this.validated))
      throw new Failure('entity-change', '已分析的候选不可修改', {})
  }

  /**
   * @anchor entity-candidates
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   * @throws {Failure<"entity-change", { relativePath: string; }>} 候选路径超出实体范围。
   */
  private requireScope(relativePath: string): void {
    WorkspacePaths.require(relativePath)
    const parentRelativePath: string = posix.dirname(relativePath)
    if (
      !this.baseline.some(
        (file: EntityFileDeclaration): boolean => file.relativePath === relativePath,
      ) &&
      !this.declaresDirectory(relativePath) &&
      !this.declaresDirectory(parentRelativePath) &&
      !this.createdDirectories.has(parentRelativePath)
    )
      throw new Failure('entity-change', `候选路径超出实体范围: ${relativePath}`, { relativePath })
  }

  /** @anchor entity-candidates */
  private static relativePath(action: Action): string {
    return posix.relative('/', action.path)
  }
}
