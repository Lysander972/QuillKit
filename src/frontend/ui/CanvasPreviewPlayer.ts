import CanvasKitInit, { type CanvasKit, type CanvasKitInitOptions } from 'canvaskit-wasm'
import { Option } from 'effect'
import { CanvasKitInitialization } from '@quillkit/host/canvas/render-contracts'
import { CpuRenderSession } from '@quillkit/host/canvas/render/session'
import { CpuRasterSurface } from '@quillkit/host/canvas/render/surface'
import { CanvasPlayback, type CanvasPlaybackData } from '@quillkit/host/canvas/render/playback'
import type { CanvasRenderInput } from '@quillkit/host/canvas/render-contracts'

enum PreviewMessageKind {
  Clear = 'clear',
  Error = 'error',
  Layout = 'layout',
}

interface PreviewMessage {
  readonly kind: PreviewMessageKind
  readonly playback: readonly CanvasPlaybackData[]
}

/** @anchor vscode-canvas-display-boundary */
export class CanvasPreviewPlayer {
  private static readonly initialize: (options: CanvasKitInitOptions) => Promise<CanvasKit> =
    CanvasKitInitialization.parse(CanvasKitInit)
  private backend: Option.Option<Promise<CanvasKit>> = Option.none()
  private session: Option.Option<CpuRenderSession> = Option.none()
  private scheduled: number = 0
  private playback: AbortController = new AbortController()

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly image: HTMLImageElement,
  ) {}

  static {
    const player: CanvasPreviewPlayer = new CanvasPreviewPlayer(
      Option.getOrThrow(Option.fromNullishOr(document.querySelector('canvas'))),
      Option.getOrThrow(Option.fromNullishOr(document.querySelector('img'))),
    )
    addEventListener('message', ({ data }: MessageEvent<PreviewMessage>): void => {
      if (data.kind === PreviewMessageKind.Layout) void player.play(data)
      else if (data.kind === PreviewMessageKind.Clear) player.clear()
    })
    addEventListener(
      'pagehide',
      (): void => {
        player.clear()
      },
      { once: true },
    )
    dispatchEvent(new Event('canvas-player-ready'))
  }

  private clear(): void {
    this.playback.abort()
    cancelAnimationFrame(this.scheduled)
    if (Option.isSome(this.session)) this.session.value.close()
    this.session = Option.none()
    this.canvas.hidden = true
    this.image.hidden = false
  }

  private async play(layout: PreviewMessage): Promise<void> {
    this.clear()
    const data: Option.Option<CanvasPlaybackData> = Option.fromUndefinedOr(layout.playback[0])
    if (Option.isNone(data)) return
    this.playback = new AbortController()
    const { signal }: AbortController = this.playback
    try {
      if (Option.isNone(this.backend))
        this.backend = Option.some(
          CanvasPreviewPlayer.initialize({
            locateFile: (): string =>
              Option.getOrThrow(Option.fromUndefinedOr(this.canvas.dataset.wasm)),
          }),
        )
      const backend: CanvasKit = await Option.getOrThrow(this.backend)
      if (signal.aborted) return
      const input: CanvasRenderInput = CanvasPlayback.input(data.value)
      const roots: ReturnType<typeof CpuRenderSession.layout> = CpuRenderSession.layout(input)
      this.canvas.width = input.viewport.width
      this.canvas.height = input.viewport.height
      const session: CpuRenderSession = CpuRenderSession.create(
        input,
        backend,
        (): CpuRasterSurface => CpuRasterSurface.presentOn(backend, this.canvas),
      )
      this.session = Option.some(session)
      const start: number = performance.now()
      const tick: FrameRequestCallback = (now: number): void => {
        try {
          if (!document.hidden) {
            session.drawFrame(roots, (now - start) / 1000, false)
            session.surface.present()
            if (this.canvas.hidden === true) {
              this.image.hidden = true
              this.canvas.hidden = false
            }
          }
          this.scheduled = requestAnimationFrame(tick)
        } catch (error: unknown) {
          this.fail(String(error))
        }
      }
      this.scheduled = requestAnimationFrame(tick)
    } catch (error: unknown) {
      if (!signal.aborted) this.fail(String(error))
    }
  }

  private fail(detail: string): void {
    this.clear()
    dispatchEvent(new CustomEvent('canvas-player-error', { detail }))
  }
}
