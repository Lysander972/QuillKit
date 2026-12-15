import type {} from '@toolkit/host/failures'
import { readFile } from 'node:fs/promises'
import type { CanvasKit } from 'canvaskit-wasm'
import { CanvasTsx } from '@toolkit/host/canvas/tsx'
import { CanvasRenderer } from '@toolkit/host/canvas/render'
import { FileText } from '@toolkit/host/text'
import { CanvasPreviewBackend } from '@toolkit/host/preview-backend'
import { CanvasPreviewFont } from '@toolkit/host/preview-inputs'

/** @anchor preview-assets */
export class CanvasExample {
  private constructor() {}

  /**
   * @anchor preview-assets
   * @throws {import('@toolkit/host/failures').Failure<string, object>} Canvas 示例数据无效。
   */
  public static async render(): Promise<Uint8Array> {
    const [source, font, backend]: [
      Buffer,
      Awaited<ReturnType<typeof CanvasPreviewFont.load>>,
      CanvasKit,
    ] = await Promise.all([
      readFile('res/preview/canvas-demo.tsx.txt'),
      CanvasPreviewFont.load('res/fonts/Alibaba-Puhui_Medium.ttf'),
      CanvasPreviewBackend.initialize(),
    ])
    const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> = await CanvasRenderer.render(
      {
        document: CanvasTsx.read(FileText.decode(source)),
        viewport: { width: 432, height: 640 },
        resources: [],
        palette: new Map(),
        fonts: [font],
        timeSeconds: 0,
      },
      backend,
    )
    return png
  }
}
