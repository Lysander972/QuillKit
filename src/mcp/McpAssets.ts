import type {} from '@quillkit/host/failures'
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js'
import type { ServerRequest, ServerNotification } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { Option } from 'effect'
import type { Host } from '@quillkit/host'
import { AssetTaskState, CanvasAssetRequestKind } from '@quillkit/host/asset-contracts'
import { McpToolProtocol } from './McpToolProtocol.ts'
import { ToolName } from './ToolAudience.ts'

interface SliceImage {
  readonly width: number
  readonly height: number
  readonly pngBase64: string
}
interface SlicePreview {
  readonly images: SliceImage[]
}
interface TaskRequest {
  readonly taskId: string
}
interface DiscardResponse {
  readonly discarded: true
}
interface SliceRequest {
  readonly taskId: string
  readonly candidateId: string
  readonly sizes: Parameters<Host['previewAsset']>[2]
}
interface ConfirmIdentityShape {
  styleVersion: z.ZodString
  role: z.ZodString
}
interface ConfirmShape {
  taskId: z.ZodUUID
  candidateId: z.ZodUUID
  targetRelativePath: z.ZodString
  identity: z.ZodOptional<z.ZodObject<Readonly<ConfirmIdentityShape>>>
}
interface AssetEditShape {
  written: z.ZodBoolean
}

export class McpAssets {
  private constructor() {}

  private static readonly editOutput: z.ZodObject<Readonly<AssetEditShape>> = z.strictObject({
    written: z.boolean(),
  })

  /**
   * @anchor mcp-workspace-query
   * @throws {import('@quillkit/host/failures').Failure<"host", {}>} Host 已关闭。
   */
  public static register(protocol: McpToolProtocol, host: Host): void {
    const configured: ReturnType<Host['assetCapabilities']> = host.assetCapabilities()
    if (Option.isNone(configured)) return
    if (configured.value.length === 0) return
    const taskId: z.ZodUUID = z.uuid()
    const candidateId: z.ZodUUID = z.uuid()
    const task: z.ZodType<TaskRequest> = z.strictObject({ taskId })
    const dimension: z.ZodNumber = z.int().min(1).max(4096)
    const cancel: z.ZodType<object> = z.strictObject({
      remoteStopped: z.boolean().optional(),
    })
    const discard: z.ZodType<DiscardResponse> = z.strictObject({ discarded: z.literal(true) })
    const resources: z.ZodType<Awaited<ReturnType<Host['confirmAsset']>>['resources']> = z
      .array(z.strictObject({ relativePath: z.string(), guid: z.string() }))
      .readonly()
    const status: z.ZodType<object> = z.strictObject({
      taskId,
      status: z.enum(AssetTaskState),
      candidate: z
        .strictObject({
          candidateId,
          names: z.array(z.string()).readonly(),
          slice: z.json().optional(),
          templateVersion: z.string().optional(),
        })
        .optional(),
      confirmation: z
        .strictObject({
          id: z.uuid(),
          written: z.boolean(),
          resources,
        })
        .optional(),
      advice: z.string().optional(),
    })
    const statusOutput: (value: Awaited<ReturnType<Host['readAsset']>>) => object = (
      value: Awaited<ReturnType<Host['readAsset']>>,
    ): object => {
      const candidate: Option.Option<object> = Option.map(
        value.candidate,
        (
          entry: Option.Option.Value<Awaited<ReturnType<Host['readAsset']>>['candidate']>,
        ): object => ({
          candidateId: entry.candidateId,
          names: entry.names,
          ...(Option.isSome(entry.slice) ? { slice: z.json().parse(entry.slice.value) } : {}),
          ...(Option.isSome(entry.templateVersion)
            ? { templateVersion: entry.templateVersion.value }
            : {}),
        }),
      )
      return {
        taskId: value.taskId,
        status: value.status,
        ...(Option.isSome(candidate) ? { candidate: candidate.value } : {}),
        ...(Option.isSome(value.confirmation) ? { confirmation: value.confirmation.value } : {}),
        ...(value.status === AssetTaskState.failed
          ? { advice: '请查看宿主日志中的任务记录，修正生成配置后重新提交。' }
          : {}),
      }
    }
    const submit: z.ZodType<Parameters<Host['submitAsset']>[0]> = z.strictObject({
      capability: z.enum(configured.value),
      prompt: z.string().min(1).describe('描述要生成的图像。'),
      seed: z.int().nonnegative(),
      width: dimension,
      height: dimension,
      transparent: z.boolean(),
    })
    // jscpd:ignore-start — 独立的提交工具契约共用 MCP 注册签名。
    protocol.register(
      ToolName.assetSubmit,
      '提交已配置的 2D 视觉资产工作流。九宫格尺寸指中心纹理，图片尺寸指单张成品。',
      submit,
      status,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 资产生成失败。
       */
      async (
        input: z.output<typeof submit>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<z.output<typeof status>> =>
        // jscpd:ignore-end
        statusOutput(await host.submitAsset(input, extra.signal)),
    )
    protocol.register(
      ToolName.assetRead,
      '读取资产生成状态和候选。',
      task,
      status,
      true,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 读取资产任务失败。
       */
      async (
        { taskId: id }: TaskRequest,
        { signal }: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<z.output<typeof status>> => statusOutput(await host.readAsset(id, signal)),
    )
    // jscpd:ignore-start — 取消工具有独立的名称、说明和响应结构。
    protocol.register(
      ToolName.assetCancel,
      '停止本地生成和查询实际远端取消结果。',
      task,
      cancel,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 取消资产任务失败。
       */
      async (
        input: z.output<typeof task>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<object> => {
        // jscpd:ignore-end
        const stopped: Option.Option<boolean> = await host.cancelAsset(input.taskId, extra.signal)
        return Option.isSome(stopped) ? { remoteStopped: stopped.value } : {}
      },
    )
    // jscpd:ignore-start — 丢弃工具有独立的名称、说明和响应结构。
    protocol.register(
      ToolName.assetDiscard,
      '移除任务记录并释放候选。',
      task,
      discard,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 丢弃资产任务失败。
       */
      async (
        input: z.output<typeof task>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<z.output<typeof discard>> => {
        // jscpd:ignore-end
        await host.discardAsset(input.taskId, extra.signal)
        return { discarded: true }
      },
    )
    const preview: z.ZodType<SliceRequest> = z.strictObject({
      taskId,
      candidateId,
      sizes: z
        .array(z.strictObject({ width: dimension, height: dimension }))
        .min(1)
        .max(8),
    })
    const previewOutput: z.ZodType<SlicePreview> = z.strictObject({
      images: z.array(
        z.strictObject({
          width: z.int().positive(),
          height: z.int().positive(),
          pngBase64: z.string(),
        }),
      ),
    })
    protocol.register(
      ToolName.assetPreview,
      '按指定主体尺寸渲染九宫格候选。',
      preview,
      previewOutput,
      true,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 预览资产候选失败。
       */
      async (
        input: z.output<typeof preview>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<z.output<typeof previewOutput>> => {
        const result: Awaited<ReturnType<Host['previewAsset']>> = await host.previewAsset(
          input.taskId,
          input.candidateId,
          input.sizes,
          extra.signal,
        )
        return {
          images: result.images.map(
            (image: (typeof result.images)[number]): SlicePreview['images'][number] => ({
              width: image.width,
              height: image.height,
              pngBase64: Buffer.from(image.png).toString('base64'),
            }),
          ),
        }
      },
    )
    const assetIdentity: ConfirmShape['identity'] = z
      .strictObject({ styleVersion: z.string().min(1), role: z.string().min(1) })
      .optional()
    const confirm: z.ZodObject<Readonly<ConfirmShape>> = z.strictObject({
      taskId,
      candidateId,
      targetRelativePath: McpToolProtocol.workspacePath,
      identity: assetIdentity,
    })
    const confirmOutput: z.ZodObject<z.ZodRawShape> = z.strictObject({
      ...McpAssets.editOutput.shape,
      resources,
    })
    // jscpd:ignore-start — 确认工具有独立的输入与响应契约，共用 MCP 注册签名。
    protocol.register(
      ToolName.assetConfirm,
      '确认候选并写入指定工程相对路径。Spine 目标是新的 .spine_ 目录。',
      confirm,
      confirmOutput,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 确认资产候选失败。
       */
      async (
        input: z.output<typeof confirm>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<object> => {
        // jscpd:ignore-end
        const { identity, ...request }: z.output<typeof confirm> = input
        const result: Awaited<ReturnType<Host['confirmAsset']>> = await host.confirmAsset(
          { ...request, identity: Option.fromUndefinedOr(identity) },
          extra.signal,
        )
        return {
          ...McpAssets.editResponse(result.edit),
          resources: result.resources,
        }
      },
    )
    const target: z.ZodType<Parameters<Host['applyCanvasAssets']>[0]['frameTargets'][number]> =
      z.strictObject({
        nodeIndex: z.int().nonnegative(),
        role: z.string().min(1),
      })
    const apply: z.ZodType<Omit<Parameters<Host['applyCanvasAssets']>[0], 'kind'>> = z.strictObject(
      {
        canvasGuid: z.string().length(32),
        styleVersion: z.string().min(1),
        resourceGuids: z.array(z.string().length(32)).min(1),
        frameTargets: z.array(target),
        iconTargets: z.array(target),
      },
    )
    protocol.register(
      ToolName.assetApply,
      '使用已确认的风格素材和切片定义更新 Canvas。',
      apply,
      McpAssets.editOutput,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 将资产应用到 Canvas 失败。
       */
      async (
        input: z.output<typeof apply>,
        { signal }: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<object> =>
        McpAssets.editResponse(
          await host.applyCanvasAssets(
            { ...input, kind: CanvasAssetRequestKind.Confirmed },
            signal,
          ),
        ),
    )
  }

  private static editResponse(
    result: Awaited<ReturnType<Host['applyCanvasAssets']>>,
  ): z.output<typeof McpAssets.editOutput> {
    return { written: result.written }
  }
}
