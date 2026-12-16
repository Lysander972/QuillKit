import type {} from '@quillkit/host/failures'
import { resolve } from 'node:path'
import { Option } from 'effect'
import type { CanvasKit } from 'canvaskit-wasm'
import { CanvasRenderer } from '@quillkit/host/canvas/render'
import { CanvasPreviewBackend } from '@quillkit/host/preview-backend'
import { CanvasAssets, type PreparedCanvas } from './CanvasAssets.ts'

/** @anchor preview-assets */
export class CanvasExample {
  private constructor() {}

  /**
   * @anchor preview-assets
   * @throws {import('@quillkit/host/failures').Failure<string, object>} 游戏布局或引用资源无效。
   */
  public static async render(): Promise<Uint8Array> {
    // @non-manual-path 站点选关图固定取自《兔兔回家》工程，使用原布局及其引用的贴图。
    const project: CanvasAssets = new CanvasAssets(resolve('test/data/projects/兔兔回家_release'))
    const [canvases, backend]: [readonly PreparedCanvas[], CanvasKit] = await Promise.all([
      project.prepare([
        { sourceRelativePath: 'ui/LevelSelectCanvas.canvas', outputRelativePath: 'level-select' },
      ]),
      CanvasPreviewBackend.initialize(),
    ])
    const canvas: PreparedCanvas = Option.getOrThrow(Option.fromUndefinedOr(canvases[0]))
    const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> = await CanvasRenderer.render(
      { ...canvas.input, viewport: { width: 1080, height: 1920 } },
      backend,
    )
    return png
  }
}
