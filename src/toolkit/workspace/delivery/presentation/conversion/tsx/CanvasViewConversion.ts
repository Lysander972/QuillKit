import type {} from '../../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { DerivedViewPaths } from '../../../../../project/DerivedViewPaths.ts'
import { WorkspacePaths } from '../../../../../project/WorkspacePaths.ts'
import type { CanvasEntity } from '../../../../state/entities/formats/CanvasEntity.ts'
import { CanvasViewEntity } from '../../../../state/entities/formats/ToolkitEntity.ts'
import type { CanvasConversionPort } from '../canvas/CanvasConversion.ts'

/** @anchor tsx-service-contract */
export interface CanvasViewConversionPort {
  /**
   * @anchor tsx-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 视图路径无效或 Canvas 无法转为 TSX。
   */
  toTsx(
    canvas: CanvasEntity,
    viewRelativePath: string,
    moduleRelativePath: string,
  ): Promise<CanvasViewEntity>
  /**
   * @anchor tsx-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} TSX 无法写回 Canvas。
   */
  fromTsx(view: CanvasViewEntity, baseline: CanvasEntity): Promise<CanvasEntity>
  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} TSX 无法解析为 Canvas 文档。
   */
  createCanvas(canvasRelativePath: string, text: string): Promise<CanvasEntity['document']>
}

/** @anchor tsx-service-contract */
/** @ioc-factory DeliveryProviders.register */
export class CanvasViewConversionAdapter implements CanvasViewConversionPort {
  declare private readonly nominal: never

  public constructor(private readonly canvasConversion: CanvasConversionPort) {}

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} TSX 无法解析为 Canvas 文档。
   */
  public createCanvas(canvasRelativePath: string, text: string): Promise<CanvasEntity['document']> {
    const viewRelativePath: string = DerivedViewPaths.forCanvas(canvasRelativePath)
    return this.canvasConversion.parseTsx(
      text,
      Option.some(DerivedViewPaths.canvasModule(viewRelativePath)),
    )
  }

  /**
   * @anchor tsx-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 视图路径无效或 Canvas 无法转为 TSX。
   */
  public async toTsx(
    canvas: CanvasEntity,
    viewRelativePath: string,
    moduleRelativePath: string,
  ): Promise<CanvasViewEntity> {
    WorkspacePaths.require(viewRelativePath)
    const text: string = await this.canvasConversion.toTsx(canvas, Option.some(moduleRelativePath))
    return new CanvasViewEntity(canvas.id, viewRelativePath, canvas.baseline, text, canvas.document)
  }

  /**
   * @anchor tsx-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} TSX 无法写回 Canvas。
   */
  public fromTsx(view: CanvasViewEntity, baseline: CanvasEntity): Promise<CanvasEntity> {
    return this.canvasConversion.fromTsx(
      view.text,
      baseline,
      Option.some(DerivedViewPaths.canvasModule(view.viewRelativePath)),
    )
  }
}
