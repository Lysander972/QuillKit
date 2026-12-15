import { Option } from 'effect'
import { WorkbookReader, type WorkbookRows } from '../../../../canvas/render/WorkbookReader.ts'
import { CanvasPaletteReader } from '../../../../canvas/render/CanvasPalette.ts'
import type { CanvasColor } from '../../../../canvas/render/CanvasTypesBase.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  GuidMetadataParser,
  type FileEntity,
  type FileReference,
} from '../../../../project/FileEntities.ts'
import { ProjectSettingsParser } from '../../../../project/ProjectSettings.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import {
  LogicalGuidAsset,
  LogicalEntityKind,
  type EntityFileDeclaration,
  type LogicalEntitySnapshot,
} from '../../../../project/LogicalEntities.ts'
import type { ProjectFileTree } from '../../files/ProjectFileTree.ts'

/** @anchor entity-runtime */
interface PreviewResourceSource {
  readonly entity: FileEntity
  readonly content: FileReference
  readonly textureMaxSize: Option.Option<number>
  readonly imageSlices: import('../../../../canvas/ImageSlice.ts').ImageSlices
}

/** @anchor entity-runtime */
interface PreviewPaletteSource {
  readonly file: EntityFileDeclaration
  readonly guid: Option.Option<string>
}

export class CanvasResourceMissingFailure extends Failure<
  'canvas-resource-missing',
  { readonly guid: string }
> {
  declare private readonly canvasResourceMissingBrand: never

  public constructor(guid: string) {
    super('canvas-resource-missing', 'Canvas 工程资源未命中：' + guid, { guid })
  }
}

export class EntityCanvasResources {
  declare private readonly nominal: never

  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner EntityCanvasResources.resource
   * @cache-eviction 同代实体、文件引用和索引随文件代整体释放。
   */
  private readonly resources: WeakMap<LogicalGuidAsset, PreviewResourceSource> = new WeakMap()

  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner EntityCanvasResources.workbook
   * @cache-eviction 索引只以同代文件引用为键，换代释放行数据和解析任务。
   */
  private readonly rows: WeakMap<FileReference, Promise<WorkbookRows>> = new WeakMap()
  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner EntityCanvasResources.palette
   * @cache-eviction 颜色表的完整分析结果和来源依赖由本文件代持有，换代释放。
   */
  private readonly colors: WeakMap<FileReference, Promise<ReadonlyMap<string, CanvasColor>>> =
    new WeakMap()
  private paletteDeclaration: Option.Option<PreviewPaletteSource> = Option.none()

  public constructor(private readonly files: ProjectFileTree) {}

  /** @throws {import('../../../../foundation/failures/Failure.ts').Failure<"workbook-format", {}>} 工作簿无法读取。 */
  public workbook(content: FileReference): Promise<WorkbookRows> {
    const existing: Option.Option<Promise<WorkbookRows>> = Option.fromUndefinedOr(
      this.rows.get(content),
    )
    if (Option.isSome(existing)) return existing.value
    const rows: Promise<WorkbookRows> = WorkbookReader.read(content.copyBytes())
    this.rows.set(content, rows)
    return rows
  }

  /** @throws {import('../../../../foundation/failures/Failure.ts').Failure<"workbook-format", {}>} 工作簿无法读取。 */
  public palette(content: FileReference): Promise<ReadonlyMap<string, CanvasColor>> {
    const existing: Option.Option<Promise<ReadonlyMap<string, CanvasColor>>> =
      Option.fromUndefinedOr(this.colors.get(content))
    if (Option.isSome(existing)) return existing.value
    const colors: Promise<ReadonlyMap<string, CanvasColor>> = this.workbook(content).then(
      (rows: WorkbookRows): ReadonlyMap<string, CanvasColor> =>
        CanvasPaletteReader.fromRows(rows, Option.none()),
    )
    this.colors.set(content, colors)
    return colors
  }

  /**
   * @anchor entity-runtime
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 指定 GUID 没有对应资源或存在多个实体。
   */
  public read(snapshot: LogicalEntitySnapshot, guid: string): PreviewResourceSource {
    const entity: ReturnType<LogicalEntitySnapshot['guidIndex']['find']> =
      snapshot.guidIndex.find(guid)
    if (
      Option.isSome(entity) &&
      entity.value instanceof LogicalGuidAsset &&
      entity.value.kind === LogicalEntityKind.Resource
    )
      return this.resource(entity.value)
    throw new CanvasResourceMissingFailure(guid)
  }

  /**
   * @anchor entity-runtime
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 资源正文、GUID 伴生文件或切片解析失败。
   */
  public resource(asset: LogicalGuidAsset): PreviewResourceSource {
    const existing: Option.Option<PreviewResourceSource> = Option.fromUndefinedOr(
      this.resources.get(asset),
    )
    if (Option.isSome(existing)) return existing.value
    const body: EntityFileDeclaration = Option.getOrThrow(
      Option.fromUndefinedOr(
        asset.files.find(
          (file: EntityFileDeclaration): boolean => file.relativePath === asset.primaryRelativePath,
        ),
      ),
    )
    const metadata: EntityFileDeclaration = Option.getOrThrow(
      Option.fromUndefinedOr(
        asset.files.find(
          (file: EntityFileDeclaration): boolean => file.relativePath === asset.guidRelativePath,
        ),
      ),
    )
    const source: PreviewResourceSource = Object.freeze({
      entity: Object.freeze({
        ...body,
        guid: asset.guid,
        guidRelativePath: metadata.relativePath,
        guidRevision: metadata.revision,
      }),
      content: this.files.content(body.relativePath),
      textureMaxSize: GuidMetadataParser.textureMaxSize(this.files.text(metadata.relativePath)),
      imageSlices: asset.imageSlices,
    })
    this.resources.set(asset, source)
    return source
  }

  /**
   * @anchor entity-runtime
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工程设置声明缺失或调色板 GUID 解析失败。
   */
  public paletteSource(snapshot: LogicalEntitySnapshot): PreviewPaletteSource {
    if (Option.isSome(this.paletteDeclaration)) return this.paletteDeclaration.value
    const file: EntityFileDeclaration = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        snapshot
          .entity('root')
          .files.find(
            (item: EntityFileDeclaration): boolean =>
              item.relativePath === LogicalEntityPaths.settingsRelativePath,
          ),
      ),
      (): Error => new Failure('project-entities', 'Canvas 缺少工程设置声明', {}),
    )
    const guid: Option.Option<string> = ProjectSettingsParser.paletteGuid(
      this.files.text(file.relativePath),
    )
    const declaration: PreviewPaletteSource = Object.freeze({ file, guid })
    this.paletteDeclaration = Option.some(declaration)
    return declaration
  }
}
