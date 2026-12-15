import { createHash } from 'node:crypto'
import { RuntimeObservation } from '../../../compute/performance/RuntimePerformance.ts'
import { Failure, QuillKitException } from '../../../../foundation/failures/Failure.ts'
import {
  type EntityFileDeclaration,
  type EntityReadBaseline,
  type LogicalEntitySnapshot,
} from '../../../../project/LogicalEntities.ts'
import { Option } from 'effect'
import pLimit, { type LimitFunction } from 'p-limit'
import { LRUCache } from 'lru-cache'
import type { CanvasKit } from 'canvaskit-wasm'
import type { Logger } from 'pino'
import { posix } from 'node:path'
import { CanvasConverter } from '../../../../canvas/CanvasConverter.ts'
import type { ProjectEntities } from '../../../state/entities/ProjectEntities.ts'
import {
  CanvasResourceMissingFailure,
  type EntityCanvasResources,
} from '../../../state/entities/sources/EntityCanvasResources.ts'
import type { CanvasViewEntity } from '../../../state/entities/formats/ToolkitEntity.ts'
import { CanvasRenderer } from '../../../../canvas/render/CanvasRenderer.ts'
import {
  type CanvasViewport,
  type CanvasFont,
  type CanvasRenderInput,
  type CanvasRenderResult,
  type CanvasResource,
  CanvasResourceFormats,
  type CanvasResourceKind,
} from '../../../../canvas/render/RenderContracts.ts'
import type { CanvasColor } from '../../../../canvas/render/CanvasTypesBase.ts'
import { CanvasPaletteReader } from '../../../../canvas/render/CanvasPalette.ts'
import {
  CanvasPlayback,
  type CanvasPlaybackData,
} from '../../../../canvas/render/CanvasPlaybackData.ts'

/**
 * @anchor preview-service-contract
 * @anchor preview-cpu-render-boundary
 */
export interface CanvasPreviewRequest {
  readonly view: Pick<CanvasViewEntity, 'sourceEntityId' | 'baseline' | 'document'>
  readonly viewport: CanvasViewport
  readonly fonts: readonly CanvasFont[]
}

/** @anchor preview-service-contract */
export interface CanvasPreviewResources {
  readonly fonts: CanvasPreviewRequest['fonts']
  readonly backend: () => Promise<CanvasKit>
}

/**
 * @anchor preview-service-contract
 * @anchor preview-cpu-render-boundary
 */
interface PreviewImage extends RenderedPreview {
  readonly sourceEntityId: string
  readonly baseline: EntityReadBaseline
}

interface RenderedPreview {
  readonly image: CanvasRenderResult
  readonly playback: Option.Option<CanvasPlaybackData>
}

interface PreparedCanvasPreview {
  readonly input: () => CanvasRenderInput
  readonly baseline: EntityReadBaseline
  readonly fingerprint: string
  readonly documentBytes: Uint8Array
}

interface CanvasPalette {
  readonly colors: ReadonlyMap<string, CanvasColor>
  readonly files: readonly EntityFileDeclaration[]
}

interface ResourceFingerprint {
  readonly guid: string
  readonly kind: CanvasResourceKind
  readonly revision: string
  readonly sourceRelativePath: string
  readonly textureMaxSize: Option.Option<number>
  readonly imageSlices: CanvasResource['imageSlices']
}

/** @anchor preview-service-contract */
export interface PreviewFrame {
  readonly png: Uint8Array
  readonly warnings: readonly string[]
}

export interface CanvasPreviewPort {
  retainPaths(paths: ReadonlySet<string>): void
  firstFrame(
    relativePath: string,
    fingerprint: string,
    draw: () => Promise<PreviewFrame>,
  ): Promise<PreviewFrame>
  /**
   * @throws {CanvasResourceMissingFailure} 调色板资源缺失。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 资源 GUID 指向多个实体。
   */
  palette(
    snapshot: LogicalEntitySnapshot,
    requiredNames: Option.Option<ReadonlySet<string>>,
  ): Promise<CanvasPalette>
  /**
   * @throws {Failure<string, object>} 预览资源格式不受支持。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 资源 GUID 指向多个实体。
   */
  prepare(
    request: CanvasPreviewRequest,
    snapshot: LogicalEntitySnapshot,
  ): Promise<PreparedCanvasPreview>
  renderPrepared(
    request: CanvasPreviewRequest,
    prepared: PreparedCanvasPreview,
    backend: CanvasKit,
    viewRelativePath: Option.Option<string>,
  ): Promise<PreviewImage>
  /**
   * @anchor preview-service-contract
   * @anchor preview-render-dependencies
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 资源 GUID 指向多个实体。
   */
  render(
    request: CanvasPreviewRequest,
    backend: CanvasKit,
    snapshot: LogicalEntitySnapshot,
  ): Promise<PreviewImage>
}

interface BaselineFiles {
  set(path: string, file: EntityFileDeclaration): void
}

interface PreviewResult {
  readonly png: Uint8Array
  readonly warnings: readonly string[]
  readonly display: Option.Option<RenderedPreview>
}

interface PreviewEntry {
  readonly fingerprint: string
  readonly result: PreviewResult
}

class PreviewSlot {
  private readonly serial: LimitFunction = pLimit(1)
  private current: Option.Option<PreviewEntry> = Option.none()

  public render(
    fingerprint: string,
    draw: () => Promise<PreviewResult>,
    display: boolean,
  ): Promise<PreviewResult> {
    return this.serial(async (): Promise<PreviewResult> => {
      // PNG 交付和可视预览共用一个路径槽，可视预览需要节点几何与播放数据。
      if (
        Option.isSome(this.current) &&
        this.current.value.fingerprint === fingerprint &&
        (!display || Option.isSome(this.current.value.result.display))
      ) {
        RuntimeObservation.count('canvasCacheHit', 1)
        return this.current.value.result
      }
      RuntimeObservation.count('canvasCacheMiss', 1)
      this.current = Option.none()
      const result: PreviewResult = await draw()
      this.current = Option.some({ fingerprint, result })
      return result
    })
  }
}

/** @anchor preview-service-contract */
/** @ioc-factory CanvasPreviewService.open */
export class CanvasPreviewService implements CanvasPreviewPort {
  declare private readonly nominal: never

  public static open(
    entities: ProjectEntities,
    logger: Pick<Logger, 'warn'>,
  ): Promise<CanvasPreviewService> {
    /**
     * @cache-lifecycle workspace
     * @cache-owner CanvasPreviewService.open
     * @cache-eviction 同路径指纹变化替换，删除路径清退，超容量淘汰，工作区关闭清空。
     */
    const results: LRUCache<string, PreviewSlot> = new LRUCache({ max: 128 })
    return Promise.resolve(new CanvasPreviewService(entities, results, logger))
  }

  public [Symbol.asyncDispose](): Promise<void> {
    this.results.clear()
    return Promise.resolve()
  }

  private constructor(
    private readonly entities: Pick<ProjectEntities, 'canvasResourcesFor'>,
    /** @cache-lifecycle workspace */
    private readonly results: LRUCache<string, PreviewSlot>,
    private readonly logger: Pick<Logger, 'warn'>,
  ) {}

  public retainPaths(paths: ReadonlySet<string>): void {
    for (const path of this.results.keys()) if (!paths.has(path)) this.results.delete(path)
  }

  private slot(relativePath: string): PreviewSlot {
    const current: Option.Option<PreviewSlot> = Option.fromUndefinedOr(
      this.results.get(relativePath),
    )
    if (Option.isSome(current)) return current.value
    const slot: PreviewSlot = new PreviewSlot()
    this.results.set(relativePath, slot)
    return slot
  }

  public async firstFrame(
    relativePath: string,
    fingerprint: string,
    draw: () => Promise<PreviewFrame>,
  ): Promise<PreviewFrame> {
    const result: PreviewResult = await this.slot(relativePath).render(
      fingerprint,
      async (): Promise<PreviewResult> => ({
        ...(await draw()),
        display: Option.none(),
      }),
      false,
    )
    for (const warning of result.warnings)
      this.logger.warn({ sourceRelativePath: relativePath }, warning)
    return { png: Uint8Array.from(result.png), warnings: result.warnings }
  }

  private static async draw(
    { input: materialize, documentBytes }: PreparedCanvasPreview,
    backend: CanvasKit,
  ): Promise<RenderedPreview> {
    const input: CanvasRenderInput = materialize()
    const image: CanvasRenderResult = await CanvasRenderer.render(input, backend)
    return {
      image,
      playback: image.animated
        ? Option.some(CanvasPlayback.data(documentBytes, input))
        : Option.none(),
    }
  }

  /**
   * @anchor preview-service-contract
   * @anchor preview-cpu-render-boundary
   * @anchor preview-render-dependencies
   * @throws {Failure<string, object>} 预览资源格式不受支持。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 资源 GUID 指向多个实体。
   * @throws {QuillKitException} 工作区失败。
   */
  public async prepare(
    request: CanvasPreviewRequest,
    snapshot: LogicalEntitySnapshot,
  ): Promise<PreparedCanvasPreview> {
    const sources: EntityCanvasResources = this.entities.canvasResourcesFor(snapshot)
    const files: Map<string, EntityFileDeclaration> = new Map(
      request.view.baseline.files.map(
        (file: EntityFileDeclaration): [string, EntityFileDeclaration] => [file.relativePath, file],
      ),
    )
    const resources: ResourceFingerprint[] = []
    const materialize: (() => CanvasResource)[] = []
    for (const guid of request.view.document.resourceGuids()) {
      const resourceInput: Option.Option<ReturnType<EntityCanvasResources['read']>> =
        CanvasPreviewService.layoutResource(sources, snapshot, guid)
      if (Option.isNone(resourceInput)) continue
      const read: ReturnType<EntityCanvasResources['read']> = resourceInput.value
      CanvasPreviewService.track(files, read)
      const kind: CanvasResourceKind = Option.getOrThrowWith(
        CanvasResourceFormats.kind(posix.extname(read.entity.relativePath)),
        (): Error =>
          new Failure('canvas-preview', 'Canvas 资源格式不受支持：' + read.entity.relativePath, {
            relativePath: read.entity.relativePath,
          }),
      )
      const resource: ResourceFingerprint = {
        guid,
        kind,
        revision: read.content.fingerprint,
        sourceRelativePath: read.entity.relativePath,
        textureMaxSize: read.textureMaxSize,
        imageSlices: read.imageSlices,
      }
      resources.push(resource)
      materialize.push((): CanvasResource => ({ ...resource, bytes: read.content.copyBytes() }))
    }
    const names: ReadonlySet<string> = CanvasPaletteReader.names([request.view.document])
    const declared: CanvasPalette =
      names.size === 0
        ? { colors: new Map(), files: [] }
        : await this.palette(snapshot, Option.some(names))
    for (const file of declared.files) files.set(file.relativePath, file)
    const palette: ReadonlyMap<string, CanvasColor> = declared.colors
    const baseline: EntityReadBaseline = { ...request.view.baseline, files: [...files.values()] }
    const input: () => CanvasRenderInput = (): CanvasRenderInput => ({
      document: request.view.document,
      viewport: request.viewport,
      resources: materialize.map((load: () => CanvasResource): CanvasResource => load()),
      palette,
      fonts: request.fonts,
      timeSeconds: 0,
    })
    const renderDependencies: string = JSON.stringify([
      0,
      request.viewport,
      [...palette],
      request.fonts.map((font: CanvasFont): readonly [string, string] => [
        font.name,
        font.revision,
      ]),
      resources,
    ])
    const documentBytes: Uint8Array = CanvasConverter.toBinary(request.view.document)
    const fingerprint: string = createHash('sha256')
      .update(String(documentBytes.byteLength) + ':')
      .update(documentBytes)
      .update(renderDependencies)
      .digest('hex')
    return { input, baseline, fingerprint, documentBytes }
  }

  /**
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 资源 GUID 指向多个实体。
   * @throws {QuillKitException} 工作区失败。
   */
  public async render(
    request: CanvasPreviewRequest,
    backend: CanvasKit,
    snapshot: LogicalEntitySnapshot,
  ): Promise<PreviewImage> {
    return this.renderPrepared(
      request,
      await this.prepare(request, snapshot),
      backend,
      Option.none(),
    )
  }

  public async renderPrepared(
    request: CanvasPreviewRequest,
    prepared: PreparedCanvasPreview,
    backend: CanvasKit,
    viewRelativePath: Option.Option<string>,
  ): Promise<PreviewImage> {
    let rendered: RenderedPreview
    if (Option.isNone(viewRelativePath)) {
      rendered = await CanvasPreviewService.draw(prepared, backend)
    } else {
      const result: PreviewResult = await this.slot(viewRelativePath.value).render(
        prepared.fingerprint,
        async (): Promise<PreviewResult> => {
          const display: RenderedPreview = await CanvasPreviewService.draw(prepared, backend)
          return {
            png: display.image.png,
            warnings: [...CanvasRenderer.previewWarnings(display.image.diagnostics)],
            display: Option.some(display),
          }
        },
        true,
      )
      rendered = Option.getOrThrow(result.display)
    }
    for (const warning of CanvasRenderer.previewWarnings(rendered.image.diagnostics))
      this.logger.warn({ sourceEntityId: request.view.sourceEntityId }, warning)
    return {
      sourceEntityId: request.view.sourceEntityId,
      baseline: prepared.baseline,
      playback: rendered.playback,
      image: { ...rendered.image, png: Uint8Array.from(rendered.image.png) },
    }
  }

  /**
   * @anchor preview-render-dependencies
   * @throws {CanvasResourceMissingFailure} 调色板资源缺失。
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 资源 GUID 指向多个实体。
   * @throws {QuillKitException} 工作区失败。
   */
  public async palette(
    snapshot: LogicalEntitySnapshot,
    requiredNames: Option.Option<ReadonlySet<string>>,
  ): Promise<CanvasPalette> {
    const sources: EntityCanvasResources = this.entities.canvasResourcesFor(snapshot)
    const { file, guid }: ReturnType<EntityCanvasResources['paletteSource']> =
      sources.paletteSource(snapshot)
    if (Option.isNone(guid))
      return { colors: CanvasPaletteReader.require(new Map(), requiredNames), files: [file] }
    const files: Map<string, EntityFileDeclaration> = new Map([[file.relativePath, file]])
    const read: ReturnType<EntityCanvasResources['read']> = sources.read(snapshot, guid.value)
    CanvasPreviewService.track(files, read)
    return {
      colors: CanvasPaletteReader.require(await sources.palette(read.content), requiredNames),
      files: [...files.values()],
    }
  }

  /**
   * @throws {import('../../../../project/GuidFormat.ts').GuidConflictFailure} 资源 GUID 指向多个实体。
   * @throws {QuillKitException} 工作区失败。
   */
  private static layoutResource(
    sources: EntityCanvasResources,
    snapshot: LogicalEntitySnapshot,
    guid: string,
  ): Option.Option<ReturnType<EntityCanvasResources['read']>> {
    try {
      return Option.some(sources.read(snapshot, guid))
    } catch (error: unknown) {
      // 布局允许资源缺失，渲染器负责交付对应资源诊断。
      if (error instanceof CanvasResourceMissingFailure) {
        return Option.none()
      } else if (error instanceof QuillKitException) {
        throw error
      } else {
        throw error
      }
    }
  }

  private static track(
    files: BaselineFiles,
    { entity }: ReturnType<EntityCanvasResources['read']>,
  ): void {
    files.set(entity.relativePath, { relativePath: entity.relativePath, revision: entity.revision })
    files.set(entity.guidRelativePath, {
      relativePath: entity.guidRelativePath,
      revision: entity.guidRevision,
    })
  }
}
