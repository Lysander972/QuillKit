import { Option } from 'effect'
import { SdkMockRegistry } from '../../../script/language/execution/sdk/SdkMockRegistry.ts'
import type { CanvasFont } from '../../../canvas/render/RenderContracts.ts'
import { CanvasPreviewBackend } from '../../compute/CanvasPreviewBackend.ts'
import { CanvasPreviewFont } from '../../delivery/inspection/preview/CanvasPreviewInputs.ts'
import type { CanvasPreviewResources } from '../../delivery/inspection/preview/CanvasPreview.ts'
import { SdkDocument, type SemanticPlatformInput } from '../../../script/semantic/SdkDocument.ts'

export interface HostResourcePaths {
  readonly fontFullPath: string
  readonly wasmFullPath: Option.Option<string>
}

export class HostResources {
  private constructor(
    public readonly sdk: Option.Option<SemanticPlatformInput>,
    public readonly canvas: CanvasPreviewResources,
  ) {}

  /**
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static async load(paths: HostResourcePaths): Promise<HostResources> {
    const font: CanvasFont = await CanvasPreviewFont.load(paths.fontFullPath)
    const sdk: Option.Option<SemanticPlatformInput> = Option.some(
      SdkDocument.prepare(SdkMockRegistry.support),
    )
    const fonts: readonly CanvasFont[] = [font]
    return new HostResources(sdk, {
      backend: CanvasPreviewBackend.onDemand(paths.wasmFullPath),
      fonts,
    })
  }
}
