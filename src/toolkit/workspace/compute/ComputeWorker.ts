import { Buffer } from 'node:buffer'
import { performance } from 'node:perf_hooks'
import { isMainThread, parentPort } from 'node:worker_threads'
import { LRUCache } from 'lru-cache'
import type { ConversionBasisData } from '../../script/language/format/ts_conversion/ConversionBasis.ts'
import { Option, Result } from 'effect'
import { CanvasConverter } from '../../canvas/CanvasConverter.ts'
import { ImageSlice, type ImageSliceReference } from '../../canvas/ImageSlice.ts'
import type { CanvasDocument } from '../../canvas/CanvasValues.ts'
import { CanvasInlineFormat } from '../../canvas/CanvasText.ts'
import { Failure, QuillKitException } from '../../foundation/failures/Failure.ts'
import type { TsTextEdit, TsViewOutput } from '../../script/language/format/ts_text/TsViewText.ts'
import { TsViewDiff } from '../../script/language/format/ts_text/TsViewDiff.ts'
import { CanvasPreviewBackend } from './CanvasPreviewBackend.ts'
import type { ScriptGroup } from '../../script/language/format/device_context/ScriptList.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
  PrintLocalAst,
} from '../../script/language/format/device_context/DeviceContext.ts'
import type { PrintBinding } from '../../script/language/format/ts_conversion/DeviceTsConverter.ts'
import { z } from 'zod'
import type { CanvasKit } from 'canvaskit-wasm'
import type { CanvasRasterResult, CanvasResource } from '../../canvas/render/RenderContracts.ts'
import {
  CanvasDirection,
  ComputePayload,
  TsPrintWire,
  type CanvasComputeInput,
  type CanvasComputeResult,
  type CanvasFirstFrameInput,
  type CanvasFirstFrameResult,
  type CanvasFirstFrameResource,
  type ComputeFailure,
  type ComputeReply,
  type ComputeRequest,
  type TsDiffInput,
  type TsPrintInput,
  type TsPrintResult,
  type TsRevisionInput,
  type TsRevisionMessage,
  type TsRevisionResult,
} from './ComputeContracts.ts'

class ComputeWorker {
  private constructor() {}

  private static readonly backend: () => Promise<CanvasKit> = CanvasPreviewBackend.onDemand(
    Option.none(),
  )

  /**
   * @anchor workspace-compute
   * @throws {Failure<"workspace-compute-thread", {}>} CPU 任务必须在工作线程执行。
   */
  // jscpd:ignore-start — 各 CPU 任务入口共用 run 的工作线程校验与 Result 边界，计算体不同。
  public static canvasFirstFrame(
    this: void,
    request: ComputeRequest<CanvasFirstFrameInput>,
  ): Promise<ComputeReply<CanvasFirstFrameResult>> {
    return ComputeWorker.run(request, ComputeWorker.renderFirstFrame)
  }
  // jscpd:ignore-end

  /**
   * @throws {QuillKitException} Canvas 首帧渲染失败。
   */
  private static async renderFirstFrame(
    this: void,
    input: CanvasFirstFrameInput,
  ): Promise<CanvasFirstFrameResult> {
    const { documentBytes, resources, ...rest }: CanvasFirstFrameInput = input
    const { CanvasRenderer }: typeof import('../../canvas/render/CanvasRenderer.ts') =
      await import('../../canvas/render/CanvasRenderer.ts')
    const backend: CanvasKit = await ComputeWorker.backend()
    const output: CanvasRasterResult = CanvasRenderer.firstFrame(
      {
        ...rest,
        document: CanvasConverter.fromBinary(documentBytes),
        resources: resources.map((resource: CanvasFirstFrameResource): CanvasResource => ({
          ...resource,
          textureMaxSize: Option.fromIterable(resource.textureMaxSize),
          imageSlices: ImageSlice.decode(resource.imageSlices),
        })),
      },
      backend,
    )
    return {
      png: output.png,
      warnings: [...CanvasRenderer.previewWarnings(output.diagnostics)],
    }
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<"workspace-compute-thread", {}>} CPU 任务必须在工作线程执行。
   */
  // jscpd:ignore-start — 各 CPU 任务入口共用 run 的工作线程校验与 Result 边界，计算体不同。
  public static canvasConversion(
    this: void,
    request: ComputeRequest<CanvasComputeInput>,
  ): Promise<ComputeReply<CanvasComputeResult>> {
    return ComputeWorker.run(request, ComputeWorker.convertCanvas)
  }
  // jscpd:ignore-end

  /**
   * @throws {QuillKitException} Canvas 转换失败。
   */
  private static async convertCanvas(
    this: void,
    input: CanvasComputeInput,
  ): Promise<CanvasComputeResult> {
    const { CanvasTsx }: typeof import('../../canvas/CanvasTsx.ts') =
      await import('../../canvas/CanvasTsx.ts')
    const modulePath: Option.Option<string> = Option.fromIterable(input.module)
    const document: CanvasDocument = ComputeWorker.decodeCanvas(CanvasTsx, input, modulePath)
    document.setImageSliceNodes(input.imageSlices)
    const text: string = ComputeWorker.encodeCanvas(
      CanvasTsx,
      input.direction,
      document,
      modulePath,
    )
    return { text, imageSlices: document.imageSliceNodes() }
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<"workspace-compute-thread", {}>} CPU 任务必须在工作线程执行。
   */
  public static tsDiff(
    this: void,
    request: ComputeRequest<TsDiffInput>,
  ): Promise<ComputeReply<readonly TsTextEdit[]>> {
    return ComputeWorker.run(
      request,
      /**
       * @throws {QuillKitException} 文本差异计算失败。
       */
      ({ original, updated }: TsDiffInput): Promise<readonly TsTextEdit[]> =>
        Promise.resolve(TsViewDiff.replace(original, updated)),
    )
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<"workspace-compute-thread", {}>} CPU 任务必须在工作线程执行。
   */
  public static tsPrint(
    this: void,
    request: ComputeRequest<string>,
  ): Promise<ComputeReply<TsPrintResult>> {
    return ComputeWorker.run(request, ComputeWorker.print)
  }

  /** @external-input-exempt 转换上下文和依据来自同一工作区的内部线程消息。 */
  private static contextValue(this: void, value: unknown): boolean {
    return typeof value === 'object' && value !== null
  }

  /**
   * @external-input-exempt 跨线程打印消息进入 schema 前只有 wire 数据。
   * @throws {QuillKitException} 视图打印失败。
   */
  private static async print(this: void, payload: string): Promise<TsPrintResult> {
    const { TsViewPrinter }: typeof import('../../script/language/format/ts_text/TsViewText.ts') =
      await import('../../script/language/format/ts_text/TsViewText.ts')
    const {
      DeviceTsConverter,
    }: typeof import('../../script/language/format/ts_conversion/DeviceTsConverter.ts') =
      await import('../../script/language/format/ts_conversion/DeviceTsConverter.ts')
    const input: TsPrintInput = TsPrintWire.decode(
      payload,
      z.object({
        context: z.custom<TsPrintInput['context']>(ComputeWorker.contextValue),
        scripts: z.custom<TsPrintInput['scripts']>(Array.isArray),
        basis: z.custom<TsPrintInput['basis']>(ComputeWorker.contextValue),
        references: z.array(z.string()),
        executionTarget: z.custom<TsPrintInput['executionTarget']>(Option.isOption),
      }),
    )
    const methodIds: readonly string[] = input.context.scriptGroups.flatMap(
      (group: ScriptGroup<PrintBinding>): readonly string[] =>
        group.entries.map((item: PrintBinding): string =>
          JSON.stringify([group.kind, group.eventName, item.binding.name]),
        ),
    )
    const context: BescriptDeviceContext<PrintLocalAst> = {
      metadata: input.context.metadata,
      globalVariables: input.context.globalVariables,
      scriptGroups: input.context.scriptGroups.map(
        (group: ScriptGroup<PrintBinding>): ScriptGroup<DeviceFunction<PrintLocalAst>> => ({
          kind: group.kind,
          eventName: group.eventName,
          entries: group.entries.map(
            ({ binding, astIndex }: PrintBinding): DeviceFunction<PrintLocalAst> => ({
              binding,
              ast: Option.getOrThrow(Option.fromUndefinedOr(input.scripts.at(astIndex))),
            }),
          ),
        }),
      ),
    }
    const printed: TsViewOutput = TsViewPrinter.render(
      DeviceTsConverter.print(context, input.basis, input.executionTarget),
      input.references,
      methodIds,
    )
    return {
      text: printed.text,
      mappings: JSON.stringify({
        positions: printed.positions,
        lineMap: printed.lineMap,
        language: printed.language,
      }),
    }
  }

  /** @cache-lifecycle workspace */
  private static methods: Option.Option<LRUCache<string, ConversionBasisData['methods']>> =
    Option.none()

  private static methodTable(wire: string): ConversionBasisData['methods'] {
    const methods: LRUCache<string, ConversionBasisData['methods']> = Option.getOrElse(
      ComputeWorker.methods,
      (): LRUCache<string, ConversionBasisData['methods']> => {
        /**
         * @cache-lifecycle workspace
         * @cache-owner ComputeWorker.methodTable
         * @cache-eviction 每线程只持有最近一张表，输入变化替换，线程关闭释放。
         */
        const cache: LRUCache<string, ConversionBasisData['methods']> = new LRUCache({
          max: 1,
          memoMethod: (source: string): ConversionBasisData['methods'] =>
            TsPrintWire.decode(source, z.custom<ConversionBasisData['methods']>(Array.isArray)),
        })
        ComputeWorker.methods = Option.some(cache)
        Option.getOrThrow(Option.fromNullishOr(parentPort)).once('close', (): void => {
          void ComputeWorker[Symbol.asyncDispose]()
        })
        return cache
      },
    )
    return Option.getOrThrow(Option.fromUndefinedOr(methods.memo(wire)))
  }

  private static [Symbol.asyncDispose](this: void): Promise<void> {
    ComputeWorker.methods = Option.none()
    return Promise.resolve()
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<"workspace-compute-thread", {}>} CPU 任务必须在工作线程执行。
   */
  public static tsRevise(
    this: void,
    request: ComputeRequest<TsRevisionMessage>,
  ): Promise<ComputeReply<string>> {
    return ComputeWorker.run(request, ComputeWorker.revise)
  }

  /**
   * @external-input-exempt 工作区发送的视图与转换依据经统一 Option wire 解码。
   * @throws {QuillKitException} 视图修订失败。
   */
  private static async revise(this: void, payload: TsRevisionMessage): Promise<string> {
    const { TsViewText }: typeof import('../../script/language/format/ts_text/TsViewText.ts') =
      await import('../../script/language/format/ts_text/TsViewText.ts')
    const input: TsRevisionInput = TsPrintWire.decode(
      payload.revision,
      z.object({
        original: z.object({
          text: z.string(),
          lineMap: z.custom<TsRevisionInput['original']['lineMap']>(Array.isArray),
        }),
        updated: z.string(),
        edits: z.custom<TsRevisionInput['edits']>(Option.isOption),
        context: z.custom<TsRevisionInput['context']>(ComputeWorker.contextValue),
        basis: z.custom<TsRevisionInput['basis']>(ComputeWorker.contextValue),
      }),
    )
    const changes: readonly TsTextEdit[] = Option.isSome(input.edits)
      ? input.edits.value
      : TsViewDiff.replace(input.original.text, input.updated)
    const syntax: ReturnType<typeof TsViewText.revise> = TsViewText.revise(
      input.original,
      input.updated,
      changes,
    )
    const imageSliceEdits: ImageSliceReference[] = []
    const {
      DeviceTsConverter,
    }: typeof import('../../script/language/format/ts_conversion/DeviceTsConverter.ts') =
      await import('../../script/language/format/ts_conversion/DeviceTsConverter.ts')
    const context: TsRevisionResult['context'] = DeviceTsConverter.fromTs(
      syntax,
      {
        ...input.basis,
        methods: ComputeWorker.methodTable(payload.methods),
      },
      input.context,
      (references: TsRevisionResult['imageSliceEdits']): void => {
        imageSliceEdits.push(...references)
      },
    )
    return JSON.stringify({ context, imageSliceEdits })
  }

  private static computeFailure(this: void, cause: QuillKitException): ComputeFailure {
    return cause instanceof Failure
      ? ComputePayload.failure.parse(cause)
      : { code: cause.name, message: cause.message, details: {} }
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<"workspace-compute-thread", {}>} CPU 任务必须在工作线程执行。
   */
  private static async run<Input, Output>(
    request: ComputeRequest<Input>,
    compute: (input: Input) => Promise<Output>,
  ): Promise<ComputeReply<Output>> {
    ComputeWorker.requireWorker()
    const started: number = performance.now()
    try {
      const output: Output = await compute(request.input)
      return {
        result: Result.succeed(output),
        queueMs: started - request.submittedAt,
        runMs: performance.now() - started,
      }
    } catch (cause: unknown) {
      if (cause instanceof QuillKitException) {
        return {
          result: Result.fail(ComputeWorker.computeFailure(cause)),
          queueMs: started - request.submittedAt,
          runMs: performance.now() - started,
        }
      } else {
        throw cause
      }
    }
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<"workspace-compute-thread", {}>} CPU 任务必须在工作线程执行。
   */
  private static requireWorker(): void {
    if (isMainThread)
      throw new Failure('workspace-compute-thread', 'CPU 任务必须在工作线程执行', {})
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<string, object>} Canvas 输入或节点无效。
   */
  private static decodeCanvas(
    CanvasTsx: (typeof import('../../canvas/CanvasTsx.ts'))['CanvasTsx'],
    input: CanvasComputeInput,
    modulePath: Option.Option<string>,
  ): CanvasDocument {
    switch (input.direction) {
      case CanvasDirection.EntityToTsx:
        return CanvasConverter.fromBinary(Buffer.from(input.content, 'base64'))
      case CanvasDirection.Base64ToTsx:
        return CanvasConverter.fromInline(input.content, Option.some(CanvasInlineFormat.Base64))
      case CanvasDirection.HjsonToTsx:
        return CanvasConverter.fromInline(input.content, Option.some(CanvasInlineFormat.Hjson))
      case CanvasDirection.TsxToEntity:
      case CanvasDirection.TsxToBase64:
      case CanvasDirection.TsxToHjson:
        return CanvasTsx.read(input.content, modulePath)
    }
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  private static encodeCanvas(
    CanvasTsx: (typeof import('../../canvas/CanvasTsx.ts'))['CanvasTsx'],
    direction: CanvasComputeInput['direction'],
    document: CanvasDocument,
    modulePath: Option.Option<string>,
  ): string {
    switch (direction) {
      case CanvasDirection.EntityToTsx:
      case CanvasDirection.Base64ToTsx:
      case CanvasDirection.HjsonToTsx:
        return CanvasTsx.write(document, modulePath)
      case CanvasDirection.TsxToEntity:
        return Buffer.from(CanvasConverter.toBinary(document)).toString('base64')
      case CanvasDirection.TsxToBase64:
        return CanvasConverter.toInlineBase64(document)
      case CanvasDirection.TsxToHjson:
        return CanvasConverter.toInlineHjson(document)
    }
  }
}

export const {
  canvasConversion,
  canvasFirstFrame,
  tsDiff,
  tsPrint,
  tsRevise,
}: typeof ComputeWorker = ComputeWorker
