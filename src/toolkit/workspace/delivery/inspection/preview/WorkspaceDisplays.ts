import {
  type LogicalEntity,
  type EntityReadBaseline,
  type LogicalEntitySnapshot,
  LogicalEntityKind,
} from '../../../../project/LogicalEntities.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option, Result } from 'effect'
import { EventEmitter, once } from 'node:events'
import type { ProjectEntities } from '../../../state/entities/ProjectEntities.ts'
import type { EntityRefreshResult } from '../../../state/entities/ProjectEntities.ts'
import type { CanvasRenderResult } from '../../../../canvas/render/RenderContracts.ts'
import type { CanvasPlaybackData } from '../../../../canvas/render/CanvasPlaybackData.ts'
import { CanvasViewEntity } from '../../../state/entities/formats/ToolkitEntity.ts'
import { CanvasConverter } from '../../../../canvas/CanvasConverter.ts'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'
import type {
  CanvasPreviewPort,
  CanvasPreviewRequest,
  CanvasPreviewResources,
} from './CanvasPreview.ts'

/** @anchor host-preview-display */
export interface OpenCanvasPreviewRequest {
  readonly sourceEntityId: string
  readonly viewport: CanvasPreviewRequest['viewport']
  readonly previousFingerprint: Option.Option<string>
}

/** @anchor host-preview-display */
export interface CanvasPreviewContent {
  readonly view: CanvasViewEntity
  readonly baseline: EntityReadBaseline
  readonly fingerprint: string
  readonly snapshot: Option.Option<CanvasPreviewSnapshot>
}

export interface CanvasPreviewSnapshot {
  readonly firstFrame: CanvasRenderResult
  readonly playback: Option.Option<CanvasPlaybackData>
}

/** @anchor host-preview-display */
export class CanvasPreviewDisplay {
  declare private readonly nominal: never
  private readonly wake: EventEmitter = new EventEmitter()
  private pending: Option.Option<Result.Result<CanvasPreviewContent, Error>> = Option.none()
  private closed: boolean = false
  private currentFingerprint: string
  public get fingerprint(): string {
    return this.currentFingerprint
  }

  /** @anchor host-preview-display */
  public constructor(
    public readonly request: OpenCanvasPreviewRequest,
    rendered: CanvasPreviewContent,
    private readonly release: (display: CanvasPreviewDisplay) => void,
  ) {
    this.currentFingerprint = rendered.fingerprint
    this.offer(Result.succeed(rendered))
  }

  public offer(content: Result.Result<CanvasPreviewContent, Error>): void {
    if (Result.isSuccess(content)) this.currentFingerprint = content.success.fingerprint
    this.pending = Option.some(content)
    this.wake.emit('content')
  }

  /** @anchor host-preview-display */
  public async take(signal: AbortSignal): Promise<Option.Option<CanvasPreviewContent>> {
    signal.throwIfAborted()
    if (!this.closed && Option.isNone(this.pending)) await once(this.wake, 'content', { signal })
    if (this.closed) return Option.none()
    const result: Result.Result<CanvasPreviewContent, Error> = Option.getOrThrow(this.pending)
    this.pending = Option.none()
    if (Result.isFailure(result)) throw result.failure
    return Option.some(result.success)
  }

  /** @anchor host-preview-display */
  public close(): Promise<void> {
    this.closed = true
    this.pending = Option.none()
    this.release(this)
    this.wake.emit('content')
    return Promise.resolve()
  }
}

export class WorkspaceDisplays {
  private readonly displays: Set<CanvasPreviewDisplay> = new Set()

  public constructor(
    private readonly entities: Pick<ProjectEntities, 'logicalSnapshot'>,
    private readonly readCanvas: (sourceEntityId: string) => CanvasViewEntity,
    private readonly preview: CanvasPreviewPort,
    private readonly resources: Option.Option<CanvasPreviewResources>,
  ) {}

  public async [Symbol.asyncDispose](): Promise<void> {
    await Promise.all(
      [...this.displays].map((display: CanvasPreviewDisplay): Promise<void> => display.close()),
    )
  }

  /**
   * @anchor preview-view-impact
   * @throws {Failure<string, object>} 预览渲染失败且无法归入展示错误。
   */
  public async reconcile(reread: EntityRefreshResult): Promise<readonly Error[]> {
    if (!reread.sourceChanged || this.displays.size === 0) return []
    const failures: Error[] = []
    await Promise.all(
      [...this.displays].map(async (display: CanvasPreviewDisplay): Promise<void> => {
        const id: string = display.request.sourceEntityId
        if (
          !reread.snapshot.guidIndex
            .candidates(id)
            .some((entity: LogicalEntity): boolean => entity.kind === LogicalEntityKind.Canvas)
        ) {
          await display.close()
          return
        }
        try {
          const rendered: CanvasPreviewContent = await this.renderPreview(
            { ...display.request, previousFingerprint: Option.some(display.fingerprint) },
            reread.snapshot,
          )
          if (Option.isNone(rendered.snapshot)) return

          display.offer(Result.succeed(rendered))
        } catch (cause: unknown) {
          if (cause instanceof Error) {
            failures.push(cause)
            display.offer(Result.fail(cause))
          } else {
            throw cause
          }
        }
      }),
    )
    return failures
  }

  /**
   * @anchor host-preview-display
   * @throws {Failure<string, object>} 预览缺少后端或 Canvas 无法渲染。
   */
  public async open(request: OpenCanvasPreviewRequest): Promise<CanvasPreviewDisplay> {
    const rendered: CanvasPreviewContent = await this.renderPreview(
      request,
      this.entities.logicalSnapshot(),
    )
    const display: CanvasPreviewDisplay = new CanvasPreviewDisplay(
      request,
      rendered,
      (closed: CanvasPreviewDisplay): void => {
        this.displays.delete(closed)
      },
    )
    this.displays.add(display)
    return display
  }

  /**
   * @throws {Failure<string, object>} 预览缺少后端或修订无法渲染。
   */
  public async renderRevision(
    bytes: Uint8Array,
    viewport: CanvasPreviewRequest['viewport'],
  ): Promise<CanvasPreviewSnapshot> {
    const resources: CanvasPreviewResources = Option.getOrThrowWith(
      this.resources,
      (): Error => new Failure('canvas-preview', '工作区预览缺少宿主字体与 CPU 后端', {}),
    )
    const snapshot: LogicalEntitySnapshot = this.entities.logicalSnapshot()
    const document: CanvasDocument = CanvasConverter.fromBinary(bytes)
    const { image, playback }: Awaited<ReturnType<CanvasPreviewPort['render']>> =
      await this.preview.render(
        {
          view: {
            sourceEntityId: document.name,
            baseline: { files: [], directories: [], fixedInputs: [] },
            document,
          },
          viewport,
          fonts: resources.fonts,
        },
        await resources.backend(),
        snapshot,
      )
    return { firstFrame: image, playback }
  }

  /**
   * @anchor host-preview-display
   * @throws {Failure<string, object>} 预览缺少后端或 Canvas 无法渲染。
   */
  private async renderPreview(
    request: OpenCanvasPreviewRequest,
    snapshot: LogicalEntitySnapshot,
  ): Promise<CanvasPreviewContent> {
    const resources: CanvasPreviewResources = Option.getOrThrowWith(
      this.resources,
      (): Error =>
        new Failure('canvas-preview', '工作区预览缺少宿主字体与 CPU 后端', {
          sourceEntityId: request.sourceEntityId,
        }),
    )
    const view: CanvasViewEntity = this.readCanvas(request.sourceEntityId)
    const input: CanvasPreviewRequest = { view, viewport: request.viewport, fonts: resources.fonts }
    const prepared: Awaited<ReturnType<CanvasPreviewPort['prepare']>> = await this.preview.prepare(
      input,
      snapshot,
    )
    const content: CanvasPreviewContent = {
      view,
      baseline: prepared.baseline,
      fingerprint: prepared.fingerprint,
      snapshot: Option.none(),
    }
    if (Option.contains(request.previousFingerprint, prepared.fingerprint)) return content
    const { image, playback }: Awaited<ReturnType<CanvasPreviewPort['renderPrepared']>> =
      await this.preview.renderPrepared(
        input,
        prepared,
        await resources.backend(),
        Option.some(view.viewRelativePath),
      )
    return { ...content, snapshot: Option.some({ firstFrame: image, playback }) }
  }
}
