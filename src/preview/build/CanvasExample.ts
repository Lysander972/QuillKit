import type {} from '@quillkit/host/failures'
import { readFile } from 'node:fs/promises'
import type { CanvasKit } from 'canvaskit-wasm'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { CanvasRenderer } from '@quillkit/host/canvas/render'
import { FileText } from '@quillkit/host/text'
import { CanvasPreviewBackend } from '@quillkit/host/preview-backend'
import { CanvasPreviewFont } from '@quillkit/host/preview-inputs'

/** @anchor preview-assets */
export class CanvasExample {
  private constructor() {}

  /**
   * @anchor preview-assets
   * @throws {import('@quillkit/host/failures').Failure<string, object>} Canvas 示例数据无效。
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
