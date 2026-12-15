import { randomUUID } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'
import { Option } from 'effect'
import { z } from 'zod'
import {
  AssetWorkflowSettings,
  AssetCapability,
  type AssetGenerationConfig,
  type AssetWorkflowBinding,
  type AssetWorkflowNode,
} from '../config/AssetGenerationConfig.ts'
import type { AssetCredentials } from '../config/AssetCredentials.ts'
import { Failure } from '../../../foundation/failures/Failure.ts'
import type {
  AssetProvider,
  GenerationJob,
  GenerationOutput,
  GenerationRequest,
} from './GenerationContracts.ts'
import { WorkflowBindings } from './WorkflowBindings.ts'

interface ComfyOutput {
  readonly node_id: string
  readonly name: string
  readonly url: string
}

enum ComfyStatus {
  Failed = 'failed',
  Running = 'running',
  Succeeded = 'succeeded',
  Canceled = 'canceled',
  Queued = 'queued',
  Canceling = 'canceling',
  Expired = 'expired',
}
interface ComfyJobError {
  readonly code: string
  readonly message: string
}
interface ComfyJobLinks {
  readonly self: string
  readonly cancel: string
}
interface ComfyJob {
  readonly id: string
  readonly status: ComfyStatus
  readonly outputs: readonly ComfyOutput[]
  readonly error: Option.Option<ComfyJobError>
  readonly urls: ComfyJobLinks
}

/** @anchor asset-native-execution */
export class ComfyExecution implements AssetProvider {
  declare private readonly nominal: never
  private static readonly cloudOrigin: string = 'https://cloud.comfy.org'
  private static readonly jobSchema: z.ZodType<ComfyJob> = z.object({
    id: z.string().min(1),
    status: z.enum(ComfyStatus),
    outputs: z.array(
      z.object({
        node_id: z.string(),
        name: z.string().min(1),
        url: z.url().refine((value: string): boolean => new URL(value).protocol === 'https:'),
      }),
    ),
    error: z
      .object({ code: z.string(), message: z.string() })
      .nullable()
      .transform(Option.fromNullOr),
    urls: z.object({ self: z.string(), cancel: z.string() }),
  })
  public readonly capabilities: readonly AssetCapability[]

  public constructor(
    private readonly config: AssetGenerationConfig,
    private readonly credentials: AssetCredentials,
    private readonly fetch: typeof globalThis.fetch = globalThis.fetch,
  ) {
    this.capabilities = AssetWorkflowSettings.capabilities.filter(
      (capability: AssetCapability): boolean => config.workflows.has(capability),
    )
  }

  /**
   * @anchor asset-native-execution
   * @throws {import('./WorkflowBindings.ts').WorkflowBindingFailure} 工作流配置或参数绑定无效。
   * @throws {Failure<"comfy-credentials", {}>} 未配置 Comfy Cloud API Key。
   * @throws {Failure<string, object>} Comfy Cloud 请求失败。
   */
  public async submit(request: GenerationRequest, signal: AbortSignal): Promise<GenerationJob> {
    const binding: AssetWorkflowBinding = WorkflowBindings.select(this.config, request)
    const credential: Option.Option<string> = await this.credentials.read(signal)
    if (Option.isNone(credential))
      throw new Failure('comfy-credentials', '未配置 Comfy Cloud API Key', {})
    const headers: HeadersInit = { Authorization: 'Bearer ' + credential.value }
    // Cloud 的默认运行环境与自定义 Build 使用同一协议，由工作流配置指定执行位置。
    const origin: string = Option.getOrElse(
      binding.deploymentUrl,
      (): string => ComfyExecution.cloudOrigin,
    )
    const job: ComfyJob = await this.job(origin, '/api/v2/jobs', {
      method: 'POST',
      signal,
      headers: { ...headers, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        workflow: Object.fromEntries(
          [...binding.graph].map(([id, node]: [string, AssetWorkflowNode]): [string, object] => [
            id,
            { class_type: node.class_type, inputs: Object.fromEntries(node.inputs) },
          ]),
        ),
      }),
    })
    return {
      /**
       * @anchor asset-native-execution
       * @throws {Failure<string, object>} Comfy Cloud 作业、产物或请求失败。
       */
      wait: (waitSignal: AbortSignal): Promise<GenerationOutput> =>
        this.wait(origin, job, binding, headers, waitSignal),
      /**
       * @anchor asset-native-execution
       * @throws {Failure<string, object>} Comfy Cloud 请求失败。
       */
      cancel: async (cancelSignal: AbortSignal): Promise<Option.Option<boolean>> => {
        const canceled: ComfyJob = await this.job(origin, job.urls.cancel, {
          method: 'POST',
          headers,
          signal: cancelSignal,
        })
        if (canceled.status === ComfyStatus.Canceling) return Option.none()
        return Option.some(canceled.status === ComfyStatus.Canceled)
      },
    }
  }

  /**
   * @anchor asset-native-execution
   * @throws {Failure<string, object>} Comfy Cloud 作业链接或请求失败。
   */
  private async job(origin: string, endpoint: string, init: RequestInit): Promise<ComfyJob> {
    const url: URL = new URL(endpoint, origin)
    if (url.origin !== origin)
      throw new Failure('comfy-api', 'Comfy Cloud 作业链接指向其他来源', {})
    const response: Response = await this.fetch(url, { ...init, redirect: 'error' })
    const body: z.output<z.ZodJSONSchema> = z.json().parse(await response.json())
    if (!response.ok)
      throw new Failure(
        'comfy-api',
        'Comfy Cloud 请求失败（HTTP ' + String(response.status) + '）',
        { status: response.status, body },
      )
    return ComfyExecution.jobSchema.parse(body)
  }

  /**
   * @anchor asset-native-execution
   * @throws {Failure<string, object>} Comfy Cloud 作业、产物或请求失败。
   */
  private async wait(
    origin: string,
    job: ComfyJob,
    binding: AssetWorkflowBinding,
    headers: HeadersInit,
    signal: AbortSignal,
  ): Promise<GenerationOutput> {
    let current: ComfyJob = job
    while (
      current.status === ComfyStatus.Queued ||
      current.status === ComfyStatus.Running ||
      current.status === ComfyStatus.Canceling
    ) {
      await setTimeout(1000, undefined, { signal })
      current = await this.job(origin, job.urls.self, { headers, signal })
    }
    if (current.status !== ComfyStatus.Succeeded)
      throw new Failure(
        'comfy-job',
        Option.match(current.error, {
          onSome: (error: ComfyJobError): string => error.message,
          onNone: (): string => 'Comfy Cloud 作业结束：' + current.status,
        }),
        { id: current.id, status: current.status },
      )
    const outputs: readonly ComfyOutput[] = current.outputs.filter((output: ComfyOutput): boolean =>
      binding.outputNodes.includes(output.node_id),
    )
    if (outputs.length === 0)
      throw new Failure('comfy-output', '工作流未交付指定节点的文件', {
        workflowId: binding.workflowId,
      })
    return {
      artifacts: outputs.map(
        /**
         * @throws {Failure<string, object>} 无法下载工作流产物。
         */
        (output: ComfyOutput): GenerationOutput['artifacts'][number] => ({
          name: output.name,
          content: this.download(output, signal),
        }),
      ),
    }
  }

  /**
   * @anchor asset-native-execution
   * @throws {Failure<string, object>} 无法下载工作流产物。
   */
  private download(output: ComfyOutput, signal: AbortSignal): AsyncIterable<Uint8Array> {
    const fetchOutput: typeof this.fetch = this.fetch.bind(this)
    return {
      [Symbol.asyncIterator](): AsyncIterator<Uint8Array> {
        const stream: Promise<AsyncIterator<Uint8Array>> = fetchOutput(output.url, { signal }).then(
          /**
           * @anchor asset-native-execution
           * @throws {Failure<string, object>} 无法下载工作流产物。
           */
          (response: Response): AsyncIterator<Uint8Array> => {
            if (!response.ok || response.body === null)
              throw new Failure('comfy-output', '无法下载工作流产物', {
                name: output.name,
                status: response.status,
              })
            return response.body[Symbol.asyncIterator]()
          },
        )
        return {
          async next(): Promise<IteratorResult<Uint8Array>> {
            return (await stream).next()
          },
          async return(): Promise<IteratorResult<Uint8Array>> {
            const reader: AsyncIterator<Uint8Array> = await stream
            await reader.return?.()
            return { done: true, value: undefined }
          },
        }
      },
    }
  }
}
