import { readFile } from 'node:fs/promises'
import type { CanvasPreviewRequest } from './CanvasPreview.ts'
import type { CanvasFont } from '../../../../canvas/render/RenderContracts.ts'
import { CanvasRenderer } from '../../../../canvas/render/CanvasRenderer.ts'

/** @anchor preview-cpu-render-boundary */
export class CanvasPreviewInputs {
  public static readonly viewport: typeof CanvasRenderer.textInspectionViewport =
    CanvasRenderer.textInspectionViewport

  private constructor() {}

  public static firstFrame(
    view: CanvasPreviewRequest['view'],
    fonts: CanvasPreviewRequest['fonts'],
  ): CanvasPreviewRequest {
    return { view, viewport: CanvasPreviewInputs.viewport, fonts }
  }
}

/** @anchor preview-cpu-render-boundary */
export class CanvasPreviewFont {
  private constructor() {}

  public static async load(fontFullPath: string): Promise<CanvasFont> {
    const bytes: Buffer = await readFile(fontFullPath)
    const shared: Uint8Array = new Uint8Array(new SharedArrayBuffer(bytes.byteLength))
    shared.set(bytes)
    return {
      name: 'ToolkitAlibabaPuHuiTiMedium',
      revision: 'bundled',
      bytes: shared,
    }
  }
}
