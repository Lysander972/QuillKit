import type {} from '../../../../../foundation/failures/Failure.ts'
import { Buffer } from 'node:buffer'
import { Option } from 'effect'
import { CanvasConverter } from '../../../../../canvas/CanvasConverter.ts'
import type { CanvasDocument } from '../../../../../canvas/CanvasValues.ts'
import type { Compute } from '../../../../compute/WorkspaceCompute.ts'
import {
  ComputePayload,
  type CanvasComputeResult,
  type CanvasComputeInput,
  CanvasDirection,
} from '../../../../compute/ComputeContracts.ts'
import { CanvasEntity } from '../../../../state/entities/formats/CanvasEntity.ts'

/** @anchor canvas-service-contract */
export interface CanvasConversionPort {
  /**
   * @anchor canvas-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} Canvas 节点无效。
   */
  toTsx(entity: CanvasEntity, module: Option.Option<string>): Promise<string>
  /** @anchor canvas-service-contract */
  base64ToTsx(source: string): Promise<string>
  /** @anchor canvas-service-contract */
  hjsonToTsx(source: string): Promise<string>
  /**
   * @anchor canvas-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 转换结果无效。
   */
  fromTsx(tsx: string, baseline: CanvasEntity, module: Option.Option<string>): Promise<CanvasEntity>
  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 转换结果无效。
   */
  parseTsx(tsx: string, module: Option.Option<string>): Promise<CanvasDocument>
  /** @anchor canvas-service-contract */
  tsxToBase64(tsx: string): Promise<string>
  /** @anchor canvas-service-contract */
  tsxToHjson(tsx: string): Promise<string>
}

/** @ioc-factory DeliveryProviders.register */
export class CanvasConversionService implements CanvasConversionPort {
  declare private readonly nominal: never
  public constructor(private readonly compute: Compute) {}

  /**
   * @anchor canvas-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} Canvas 节点无效。
   */
  public async toTsx(entity: CanvasEntity, module: Option.Option<string>): Promise<string> {
    const result: CanvasComputeResult = await this.compute.run(
      ComputePayload.canvasConversion,
      /**
       * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} Canvas 节点无效。
       */
      (): CanvasComputeInput => ({
        direction: CanvasDirection.EntityToTsx,
        content: Buffer.from(CanvasConverter.toBinary(entity.document)).toString('base64'),
        module: Option.toArray(module),
        imageSlices: entity.document.imageSliceNodes(),
      }),
    )
    return result.text
  }

  /**
   * @anchor canvas-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public base64ToTsx(source: string): Promise<string> {
    return this.convertText(CanvasDirection.Base64ToTsx, source)
  }

  /**
   * @anchor canvas-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public hjsonToTsx(source: string): Promise<string> {
    return this.convertText(CanvasDirection.HjsonToTsx, source)
  }

  /**
   * @anchor canvas-conversion-result
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 转换结果无效。
   */
  public async fromTsx(
    tsx: string,
    baseline: CanvasEntity,
    module: Option.Option<string>,
  ): Promise<CanvasEntity> {
    const document: CanvasDocument = await this.parseTsx(tsx, module)
    return new CanvasEntity(baseline.declaration, document, baseline.originals, baseline.baseline)
  }

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 转换结果无效。
   */
  public async parseTsx(tsx: string, module: Option.Option<string>): Promise<CanvasDocument> {
    const result: CanvasComputeResult = await this.compute.run(
      ComputePayload.canvasConversion,
      (): CanvasComputeInput => ({
        direction: CanvasDirection.TsxToEntity,
        content: tsx,
        module: Option.toArray(module),
        imageSlices: [],
      }),
    )
    const document: CanvasDocument = CanvasConverter.fromBinary(Buffer.from(result.text, 'base64'))
    document.setImageSliceNodes(result.imageSlices)
    return document
  }

  /**
   * @anchor canvas-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public tsxToBase64(tsx: string): Promise<string> {
    return this.convertText(CanvasDirection.TsxToBase64, tsx)
  }

  /**
   * @anchor canvas-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public tsxToHjson(tsx: string): Promise<string> {
    return this.convertText(CanvasDirection.TsxToHjson, tsx)
  }

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private async convertText(direction: CanvasDirection, content: string): Promise<string> {
    const result: CanvasComputeResult = await this.compute.run(
      ComputePayload.canvasConversion,
      /**
       * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (): CanvasComputeInput => ({
        direction,
        content,
        module: [],
        imageSlices: [],
      }),
    )
    return result.text
  }
}
