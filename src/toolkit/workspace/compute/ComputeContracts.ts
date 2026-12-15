import { Option, Result } from 'effect'
import { z } from 'zod'
import { Failure } from '../../foundation/failures/Failure.ts'
import type {
  TsTextEdit,
  TsViewRevisionSource,
} from '../../script/language/format/ts_text/TsViewText.ts'
import type { BescriptDeviceContext } from '../../script/language/format/device_context/DeviceContext.ts'
import type {
  ActTarget,
  ConversionBasisData,
} from '../../script/language/format/ts_conversion/ConversionBasis.ts'
import type { ImageSliceReference } from '../../canvas/ImageSlice.ts'
import type { DevicePrintData } from '../../script/language/format/ts_conversion/DeviceTsConverter.ts'
import type { CanvasRenderInput, CanvasResource } from '../../canvas/render/RenderContracts.ts'
import { ImageSlice, type ImageSliceNodeWire } from '../../canvas/ImageSlice.ts'

export enum CanvasDirection {
  EntityToTsx = 'entity-tsx',
  Base64ToTsx = 'base64-tsx',
  HjsonToTsx = 'hjson-tsx',
  TsxToEntity = 'tsx-entity',
  TsxToBase64 = 'tsx-base64',
  TsxToHjson = 'tsx-hjson',
}

export interface CanvasComputeInput {
  readonly direction: CanvasDirection
  readonly content: string
  readonly module: readonly string[]
  readonly imageSlices: readonly ImageSliceNodeWire[]
}

export interface CanvasComputeResult {
  readonly text: string
  readonly imageSlices: readonly ImageSliceNodeWire[]
}

export interface TsDiffInput {
  readonly original: string
  readonly updated: string
}

export interface TsPrintInput extends DevicePrintData {
  readonly references: readonly string[]
  readonly executionTarget: Option.Option<ActTarget>
}

export interface TsPrintResult {
  readonly text: string
  readonly mappings: string
}

export interface TsRevisionInput {
  readonly original: TsViewRevisionSource
  readonly updated: string
  readonly edits: Option.Option<readonly TsTextEdit[]>
  readonly context: BescriptDeviceContext
  readonly basis: Omit<ConversionBasisData, 'methods'>
}

export interface TsRevisionMessage {
  readonly revision: string
  readonly methods: string
}

export interface TsRevisionResult {
  readonly context: Omit<BescriptDeviceContext, 'metadata'>
  readonly imageSliceEdits: readonly ImageSliceReference[]
}

export interface CanvasFirstFrameResource extends Omit<
  Omit<CanvasResource, 'textureMaxSize'>,
  'imageSlices'
> {
  readonly textureMaxSize: readonly number[]
  readonly imageSlices: import('../../canvas/ImageSlice.ts').ImageSliceWire
}

export interface CanvasFirstFrameInput {
  readonly documentBytes: Uint8Array
  readonly resources: readonly CanvasFirstFrameResource[]
  readonly viewport: CanvasRenderInput['viewport']
  readonly palette: CanvasRenderInput['palette']
  readonly fonts: CanvasRenderInput['fonts']
  readonly timeSeconds: CanvasRenderInput['timeSeconds']
}

export interface CanvasFirstFrameResult {
  readonly png: Uint8Array
  readonly warnings: readonly string[]
}

export interface ComputeTasks {
  readonly canvasConversion: (input: CanvasComputeInput) => CanvasComputeResult
  readonly canvasFirstFrame: (input: CanvasFirstFrameInput) => CanvasFirstFrameResult
  readonly tsDiff: (input: TsDiffInput) => readonly TsTextEdit[]
  readonly tsPrint: (input: string) => TsPrintResult
  readonly tsRevise: (input: TsRevisionMessage) => string
}

export interface ComputeFailure {
  readonly code: string
  readonly message: string
  readonly details: object
}

export interface ComputeRequest<Input> {
  readonly input: Input
  readonly submittedAt: number
}

export interface ComputeReply<Output> {
  readonly result: Result.Result<Output, ComputeFailure>
  readonly queueMs: number
  readonly runMs: number
}

interface SuccessMessage<A> {
  readonly success: A
}

interface FailureMessage {
  readonly failure: ComputeFailure
}

export enum ComputeResource {
  General = 'general',
  Raster = 'raster',
}

export interface ComputeTask<Name extends keyof ComputeTasks, Output> {
  readonly name: Name
  readonly resource: ComputeResource
  readonly decode: z.ZodType<ComputeReply<Output>>
}

interface SomeFields extends z.ZodRawShape {
  readonly _id: z.ZodLiteral<'Option'>
  readonly _tag: z.ZodLiteral<'Some'>
  readonly value: z.ZodNonOptional<z.ZodUnknown>
}

export class TsPrintWire {
  private constructor() {}

  private static readonly some: z.ZodObject<SomeFields> = z.strictObject({
    _id: z.literal('Option'),
    _tag: z.literal('Some'),
    value: z.nonoptional(z.unknown()),
  })

  private static readonly optionWire: z.ZodType = z.discriminatedUnion('_tag', [
    z
      .strictObject({ _id: z.literal('Option'), _tag: z.literal('None') })
      .transform((): Option.Option<never> => Option.none()),
    TsPrintWire.some.transform(
      ({
        value,
      }: z.output<typeof TsPrintWire.some>): Option.Option<
        z.output<typeof TsPrintWire.some>['value']
      > => Option.some(value),
    ),
  ])

  public static decode<Value>(input: string, schema: z.ZodType<Value>): Value {
    return schema.parse(JSON.parse(input, TsPrintWire.revive))
  }

  /**
   * @anchor workspace-compute
   * @external-input-exempt JSON.parse 自内向外恢复跨线程的 Option，业务载荷由调用方的 schema 校验。
   * @throws {Failure<"ts-print-wire", {}>} 线程消息包含无效的 Option。
   */
  private static revive(this: void, _key: string, value: z.output<z.ZodJSONSchema>): unknown {
    if (
      typeof value !== 'object' ||
      value === null ||
      Array.isArray(value) ||
      value._id !== 'Option'
    )
      return value
    const result: z.ZodSafeParseResult<unknown> = TsPrintWire.optionWire.safeParse(value)
    if (!result.success) throw new Failure('ts-print-wire', '线程消息包含无效的 Option', {})
    return result.data
  }
}

export class ComputePayload {
  private constructor() {}

  public static readonly failure: z.ZodType<ComputeFailure> = z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.string(), z.unknown()),
  })

  public static readonly canvasConversion: ComputeTask<'canvasConversion', CanvasComputeResult> =
    ComputePayload.task(
      'canvasConversion',
      z.object({ text: z.string(), imageSlices: ImageSlice.nodes }),
    )

  public static readonly tsDiff: ComputeTask<'tsDiff', readonly TsTextEdit[]> = ComputePayload.task(
    'tsDiff',
    z.array(z.object({ start: z.number(), end: z.number(), text: z.string() })),
  )
  public static readonly tsPrint: ComputeTask<'tsPrint', TsPrintResult> = ComputePayload.task(
    'tsPrint',
    z.object({ text: z.string(), mappings: z.string() }),
  )
  public static readonly tsRevise: ComputeTask<'tsRevise', string> = ComputePayload.task(
    'tsRevise',
    z.string(),
  )
  public static readonly canvasFirstFrame: ComputeTask<'canvasFirstFrame', CanvasFirstFrameResult> =
    ComputePayload.task(
      'canvasFirstFrame',
      z.object({ png: z.instanceof(Uint8Array), warnings: z.array(z.string()) }),
      ComputeResource.Raster,
    )

  private static task<Name extends keyof ComputeTasks, Output>(
    name: Name,
    output: z.ZodType<Output>,
    resource: ComputeResource = ComputeResource.General,
  ): ComputeTask<Name, Output> {
    const success: z.ZodType<SuccessMessage<Output>> = z.strictObject({ success: output })
    const failure: z.ZodType<FailureMessage> = z.strictObject({ failure: ComputePayload.failure })
    const decode: z.ZodType<ComputeReply<Output>> = z.strictObject({
      queueMs: z.number().nonnegative(),
      runMs: z.number().nonnegative(),
      result: z.union([
        success.transform((reply: SuccessMessage<Output>): Result.Result<Output, ComputeFailure> =>
          Result.succeed(reply.success),
        ),
        failure.transform((reply: FailureMessage): Result.Result<Output, ComputeFailure> =>
          Result.fail(reply.failure),
        ),
      ]),
    })
    return { name, resource, decode }
  }
}
