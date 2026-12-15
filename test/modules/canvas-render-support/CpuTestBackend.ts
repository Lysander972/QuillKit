import { createRequire } from 'node:module'
import { z } from 'zod'
import { Option } from 'effect'
import CanvasKitInit from 'canvaskit-wasm'
import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm'

/**
 * @anchor canvas-render-test-baseline
 * @anchor canvas-render-stage-baseline
 */
interface CanvasKitInitializer {
  (options: CanvasKitInitOptions): Promise<CanvasKit>
}

/**
 * @anchor canvas-render-test-baseline
 * @anchor canvas-render-stage-baseline
 */
export class CpuTestBackend {
  private static backend: Option.Option<Promise<CanvasKit>> = Option.none()

  private constructor() {}

  /**
   * @anchor canvas-render-test-baseline
   * @anchor canvas-render-stage-baseline
   */
  public static initialize(): Promise<CanvasKit> {
    if (Option.isSome(CpuTestBackend.backend)) return CpuTestBackend.backend.value
    const require: NodeJS.Require = createRequire(import.meta.url)
    const initializerSchema: z.ZodType<CanvasKitInitializer> = z.custom<CanvasKitInitializer>(
      (value: Parameters<NonNullable<Parameters<typeof z.custom>[0]>>[0]): boolean =>
        typeof value === 'function',
    )
    const initialize: CanvasKitInitializer = initializerSchema.parse(CanvasKitInit)
    const backend: Promise<CanvasKit> = initialize({
      locateFile: (): string => require.resolve('canvaskit-wasm/bin/canvaskit.wasm'),
    })
    CpuTestBackend.backend = Option.some(backend)
    return backend
  }
}
