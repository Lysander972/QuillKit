import { Option } from 'effect'
import type { CanvasKit } from 'canvaskit-wasm'
import type { CanvasFont } from '../../../canvas/render/RenderContracts.ts'
import { CanvasRenderer } from '../../../canvas/render/CanvasRenderer.ts'
import type { ReferenceViewEntity } from '../../state/entities/formats/ToolkitEntity.ts'

export interface StaticCanvasResources {
  readonly fonts: readonly CanvasFont[]
  readonly backend: () => Promise<CanvasKit>
}

/** @anchor workspace-service-stack */
export class StaticWorkspaceResources {
  private constructor(
    public readonly references: readonly ReferenceViewEntity[],
    public readonly hasSdkDeclaration: boolean,
    public readonly canvas: Option.Option<StaticCanvasResources>,
    public readonly textInspection: Option.Option<
      ReturnType<typeof CanvasRenderer.openTextInspection>
    >,
  ) {}

  public static async open(
    references: readonly ReferenceViewEntity[],
    hasSdkDeclaration: boolean,
    canvas: Option.Option<StaticCanvasResources>,
  ): Promise<StaticWorkspaceResources> {
    const inspection: Option.Option<ReturnType<typeof CanvasRenderer.openTextInspection>> =
      Option.isSome(canvas)
        ? Option.some(
            CanvasRenderer.openTextInspection(
              { fonts: canvas.value.fonts, viewport: CanvasRenderer.textInspectionViewport },
              await canvas.value.backend(),
            ),
          )
        : Option.none()
    return new StaticWorkspaceResources(references, hasSdkDeclaration, canvas, inspection)
  }

  public [Symbol.asyncDispose](): Promise<void> {
    if (Option.isSome(this.textInspection)) this.textInspection.value.close()
    return Promise.resolve()
  }
}
