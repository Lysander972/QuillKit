import { createRequire } from 'node:module'
import CanvasKitInit from 'canvaskit-wasm'
import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm'
import { Option } from 'effect'
import { CanvasKitInitialization } from '../../canvas/render/RenderContracts.ts'

/** @anchor preview-cpu-render-boundary */
export class CanvasPreviewBackend {
  private constructor() {}

  public static onDemand(wasmFullPath: Option.Option<string>): () => Promise<CanvasKit> {
    let pending: Option.Option<Promise<CanvasKit>> = Option.none()
    return (): Promise<CanvasKit> => {
      if (Option.isNone(pending))
        pending = Option.some(CanvasPreviewBackend.initialize(wasmFullPath))
      return Option.getOrThrow(pending)
    }
  }

  public static initialize(
    wasmFullPath: Option.Option<string> = Option.none(),
  ): Promise<CanvasKit> {
    const initialize: (options: CanvasKitInitOptions) => Promise<CanvasKit> =
      CanvasKitInitialization.parse(CanvasKitInit)
    return initialize({
      locateFile: (): string =>
        Option.getOrElse(wasmFullPath, (): string =>
          createRequire(import.meta.url).resolve('canvaskit-wasm/bin/canvaskit.wasm'),
        ),
    })
  }
}
