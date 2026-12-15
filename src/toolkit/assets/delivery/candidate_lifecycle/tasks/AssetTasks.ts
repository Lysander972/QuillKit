import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { posix } from 'node:path'
import { Option } from 'effect'
import { availableParallelism } from 'node:os'
import { availableMemory } from 'node:process'
import pLimit, { type LimitFunction } from 'p-limit'
import type { CanvasKit } from 'canvaskit-wasm'
import type { Logger } from 'pino'
import { Failure, WorkspaceFailure } from '../../../../foundation/failures/Failure.ts'
import { AssetCandidateStorage, type AssetCandidates } from '../candidates/AssetCandidates.ts'
import type {
  AssetProvider,
  GenerationJob,
  GenerationOutput,
  GenerationRequest,
} from '../../../remote/generation/GenerationContracts.ts'
import {
  WorkspaceAssetProcessing,
  AssetSliceCoordinates,
  ImageRequirement,
  type AssetProcessing,
  type AssetSlicePreview,
} from '../../image_processing/processing/AssetProcessing.ts'
import type { EntitySnapshot, FileEntity } from '../../../../project/FileEntities.ts'
import type {
  AssetImportRequest,
  ConfirmedSlice,
} from '../../image_processing/processing/CanvasAssetPlacement.ts'
import {
  AssetComposition,
  SpineAssetValidation,
  type AssetFile,
} from '../../image_processing/processing/AssetComposition.ts'
import type {
  AssetCandidate,
  AssetCommitReceipt,
  ConfirmAssetTask,
  AssetResource,
  AssetTaskStatus,
} from './AssetTaskContracts.ts'
import { StagedAssetFiles } from './StagedAssetFiles.ts'
import { AssetTaskLifecycle } from './AssetTaskLifecycle.ts'
import { AssetTaskState } from './AssetTaskContracts.ts'
import { ImageFormat } from '../../image_processing/processing/AssetProcessing.ts'
import { AssetCapability } from '../../../remote/config/AssetGenerationConfig.ts'

interface RetainedCandidate {
  readonly summary: AssetCandidate
  readonly files: StagedAssetFiles
}

class AssetCandidateUnavailableFailure extends Failure<
  'asset-task',
  { readonly candidateId: string }
> {
  declare private readonly nominal: never

  public constructor(candidateId: string, message: string) {
    super('asset-task', message, { candidateId })
  }
}

interface AssetTaskUnavailableDetails {
  readonly taskId: string
}

class AssetTaskUnavailableFailure extends Failure<'asset-task', AssetTaskUnavailableDetails> {
  declare private readonly nominal: never

  public constructor(message: string, details: AssetTaskUnavailableDetails) {
    super('asset-task', message, details)
  }
}

class AssetTaskClosedFailure extends Failure<'asset-task', object> {
  declare private readonly nominal: never

  public constructor() {
    super('asset-task', '资产任务服务已关闭', {})
  }
}

class AssetCapabilityUnavailableFailure extends Failure<
  'asset-task',
  { readonly capability: AssetCapability }
> {
  declare private readonly nominal: never

  public constructor(capability: AssetCapability) {
    super('asset-task', '该生成能力没有配置工作流', { capability })
  }
}

class AssetOutputFailure extends Failure<'asset-output', object> {
  declare private readonly nominal: never

  public constructor(message: string, details: object) {
    super('asset-output', message, details)
  }
}

class Task {
  private readonly abort: AbortController = new AbortController()
  private readonly lifecycle: AssetTaskLifecycle = new AssetTaskLifecycle()
  private diagnostics: readonly string[] = []
  private candidate: Option.Option<RetainedCandidate> = Option.none()
  private confirmation: AssetTaskStatus['confirmation'] = Option.none()
  private job: Option.Option<GenerationJob> = Option.none()
  private running: Promise<void> = Promise.resolve()
  private readonly readers: Set<Promise<AssetSlicePreview>> = new Set()

  public constructor(public readonly request: GenerationRequest) {}

  public get signal(): AbortSignal {
    return this.abort.signal
  }

  private get status(): AssetTaskStatus['status'] {
    return this.lifecycle.status
  }

  public snapshot(taskId: string): AssetTaskStatus {
    return {
      taskId,
      capability: this.request.capability,
      status: this.status,
      candidate: Option.map(
        this.candidate,
        (record: RetainedCandidate): AssetCandidate => record.summary,
      ),
      confirmation: this.confirmation,
      diagnostics: this.diagnostics,
    }
  }

  public queueGeneration(run: Promise<void>, logger: Logger, taskId: string): void {
    this.running = run.catch(
      /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */ (
        cause: unknown,
      ): void => {
        const error: Error = WorkspaceFailure.from(cause)
        if (this.signal.aborted) return
        this.lifecycle.enter(AssetTaskState.failed)
        logger.error({ taskId, err: error }, '资产生成失败')
        this.diagnostics = [error.message]
      },
    )
  }

  /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
  public async generate(provider: AssetProvider): Promise<GenerationOutput> {
    const signal: AbortSignal = this.abort.signal
    signal.throwIfAborted()
    this.lifecycle.enter(AssetTaskState.running)
    const job: GenerationJob = await provider.submit(this.request, signal)
    this.job = Option.some(job)
    return job.wait(signal)
  }

  /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
  public publish(candidate: RetainedCandidate): void {
    this.candidate = Option.some(candidate)
    this.lifecycle.enter(AssetTaskState.ready)
  }

  /** @throws {AssetCandidateUnavailableFailure} 候选已不可用。 */
  public ready(candidateId: string): RetainedCandidate {
    if (
      this.status !== AssetTaskState.ready ||
      Option.isNone(this.candidate) ||
      this.candidate.value.summary.candidateId !== candidateId
    )
      throw new AssetCandidateUnavailableFailure(candidateId, '候选已不可用')
    return this.candidate.value
  }

  /**
   * @throws {AssetTaskUnavailableFailure} 任务不处于可取消状态。
   * @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
   */
  public async cancel(taskId: string, signal: AbortSignal): Promise<Option.Option<boolean>> {
    if (this.status !== AssetTaskState.pending && this.status !== AssetTaskState.running)
      throw new AssetTaskUnavailableFailure('只能取消等待中或运行中的生成', { taskId })
    const pending: boolean = this.status === AssetTaskState.pending
    this.stopGeneration()
    if (pending) return Option.none()
    await this.running
    if (Option.isSome(this.job)) return this.job.value.cancel(signal)
    return Option.none()
  }

  /** @throws {AssetTaskUnavailableFailure} 任务正在运行或提交。 */
  public assertDiscardable(taskId: string): void {
    if (
      this.status === AssetTaskState.pending ||
      this.status === AssetTaskState.running ||
      this.status === AssetTaskState.confirming ||
      this.readers.size > 0
    )
      throw new AssetTaskUnavailableFailure('该任务正在运行或提交', { taskId })
  }

  public async readPreview(rendered: Promise<AssetSlicePreview>): Promise<AssetSlicePreview> {
    this.readers.add(rendered)
    try {
      return await rendered
    } finally {
      this.readers.delete(rendered)
    }
  }

  /**
   * @throws {AssetCandidateUnavailableFailure} 候选不可用或正在预览。
   * @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
   */
  public confirm<Result>(
    candidateId: string,
    commit: (candidate: RetainedCandidate) => Promise<Result>,
  ): Promise<Result> {
    const candidate: RetainedCandidate = this.ready(candidateId)
    if (this.readers.size > 0)
      throw new AssetCandidateUnavailableFailure(candidateId, '候选正在预览')
    this.lifecycle.enter(AssetTaskState.confirming)
    this.confirmation = Option.none()
    const confirmation: Promise<Result> = commit(candidate)
    this.running = confirmation.then(
      (): void => {},
      /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
      (cause: unknown): void => {
        this.confirmationFailed(WorkspaceFailure.from(cause))
      },
    )
    return confirmation
  }

  /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
  public confirmed(receipt: AssetCommitReceipt): void {
    this.lifecycle.enter(AssetTaskState.confirmed)
    this.confirmation = Option.some(receipt)
  }

  /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
  public confirmationFailed(cause: Error): void {
    if (this.status === AssetTaskState.confirming) this.lifecycle.enter(AssetTaskState.failed)
    this.diagnostics = [cause.message]
  }

  /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
  public stopGeneration(): void {
    if (this.status !== AssetTaskState.pending && this.status !== AssetTaskState.running) return
    this.lifecycle.enter(AssetTaskState.canceled)
    this.abort.abort()
  }

  public async retire(): Promise<void> {
    await this.running
    await Promise.allSettled(this.readers)
    await this.release()
  }

  public async release(): Promise<void> {
    const candidate: Task['candidate'] = this.candidate
    this.candidate = Option.none()
    if (Option.isSome(candidate)) await candidate.value.files.release()
  }
}

interface AssetWriteResult {
  readonly written: boolean
}

interface AssetConfirmationResult {
  readonly resources: readonly AssetResource[]
  readonly edit: AssetWriteResult
}

export interface ConfirmedAssetImport<Edit> {
  readonly edit: Edit
  readonly resources: readonly AssetResource[]
}

interface AssetImportEdit extends AssetWriteResult {
  readonly snapshot: EntitySnapshot
}

/** @anchor asset-service-contract */
export class AssetTaskRuntime {
  private constructor() {}

  public static async open(
    provider: AssetProvider,
    backend: CanvasKit,
    logger: Logger,
  ): Promise<AssetTasks> {
    return new AssetTasks(
      provider,
      await AssetCandidateStorage.open(),
      WorkspaceAssetProcessing,
      backend,
      logger,
    )
  }
}

/** @anchor asset-service-contract */
export class AssetTasks {
  private readonly tasks: Map<string, Task> = new Map()
  private readonly retirements: Set<Promise<void>> = new Set()
  private readonly concurrency: LimitFunction = pLimit(
    Math.max(
      1,
      Math.min(availableParallelism(), Math.floor(availableMemory() / (512 * 1024 * 1024))),
    ),
  )
  private shutdown: Option.Option<Promise<void>> = Option.none()

  public constructor(
    private readonly provider: AssetProvider,
    private readonly store: AssetCandidates,
    private readonly processing: AssetProcessing,
    private readonly backend: CanvasKit,
    private readonly logger: Logger,
  ) {}

  public capabilities(): AssetProvider['capabilities'] {
    return this.provider.capabilities
  }

  /**
   * @anchor asset-task-lifecycle-ports
   * @throws {AssetTaskClosedFailure} 资产任务服务已关闭。
   * @throws {AssetCapabilityUnavailableFailure} 生成能力未配置。
   */
  public submit(request: GenerationRequest): AssetTaskStatus {
    this.assertOpen()
    if (!this.provider.capabilities.includes(request.capability))
      throw new AssetCapabilityUnavailableFailure(request.capability)
    const taskId: string = randomUUID()
    const task: Task = new Task(request)
    this.tasks.set(taskId, task)
    task.queueGeneration(
      this.concurrency(
        /**
         * @throws {AssetOutputFailure} 生成产物无效。
         * @throws {Failure<string, object>} 图片候选无效。
         * @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
         */
        (): Promise<void> => this.generate(task),
      ),
      this.logger,
      taskId,
    )
    return task.snapshot(taskId)
  }

  /**
   * @format-exempt asset-output-filename 外部工作流产物必须是无控制字符的单一文件名。
   * @not-escape 正则里的 Unicode 范围检查文件名中实际的控制字符。
   * @throws {AssetOutputFailure} 生成产物无效。
   * @throws {Failure<string, object>} 图片候选无效。
   * @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
   */
  private async generate(task: Task): Promise<void> {
    const signal: AbortSignal = task.signal
    const output: GenerationOutput = await task.generate(this.provider)
    const names: Set<string> = new Set()
    const files: AssetFile[] = []
    for (const artifact of output.artifacts) {
      const name: string = artifact.name
      if (
        name !== posix.basename(name) ||
        /[\\:\u0000-\u001F]/u.test(name) ||
        name === '.' ||
        name === '..' ||
        names.has(name)
      )
        throw new AssetOutputFailure('产物文件名无效或重复', { name })
      names.add(name)
      files.push({ name, bytes: await buffer(Readable.from(artifact.content, { signal })) })
    }
    const request: GenerationRequest = task.request
    let finalFiles: readonly AssetFile[] = files
    let slice: AssetCandidate['slice'] = Option.none()
    if (request.capability === AssetCapability.Spine) {
      await SpineAssetValidation.validate(files, this.backend)
    } else {
      if (files.length !== 1)
        throw new AssetOutputFailure('图片工作流必须交付一张图片', { count: files.length })
      const image: AssetFile = Option.getOrThrow(Option.fromUndefinedOr(files[0]))
      const extension: string = posix.extname(image.name)
      if (!['.png', '.jpg', '.jpeg'].includes(extension))
        throw new AssetOutputFailure('图片产物扩展名无效', { name: image.name })
      await this.processing.inspect(
        [{ name: image.name, content: Readable.from([image.bytes]) }],
        new ImageRequirement(
          extension === '.png' ? ImageFormat.Png : ImageFormat.Jpeg,
          request.width,
          request.height,
          request.capability === AssetCapability.ImageGeneration && request.transparent,
        ),
        this.backend,
        signal,
      )
      if (request.capability === AssetCapability.UiTexture) {
        const composition: ReturnType<typeof AssetComposition.nineSlice> =
          AssetComposition.nineSlice(image, this.backend)
        finalFiles = [composition.file]
        slice = Option.some(composition.slice)
      }
    }
    const staged: StagedAssetFiles = await StagedAssetFiles.stage(this.store, finalFiles, signal)
    if (signal.aborted) {
      await staged.release()
      signal.throwIfAborted()
    }
    task.publish({
      files: staged,
      summary: {
        candidateId: randomUUID(),
        names: staged.names(),
        slice,
        templateVersion: Option.map(slice, (): string => AssetComposition.templateVersion),
      },
    })
  }

  /**
   * @anchor asset-task-lifecycle-ports
   * @throws {AssetTaskClosedFailure} 资产任务服务已关闭。
   * @throws {AssetTaskUnavailableFailure} 资产任务不存在。
   */
  public status(taskId: string): AssetTaskStatus {
    return this.require(taskId).snapshot(taskId)
  }

  /**
   * @anchor asset-task-lifecycle-ports
   * @throws {AssetTaskClosedFailure} 资产任务服务已关闭。
   * @throws {AssetTaskUnavailableFailure} 资产任务不存在或无法取消。
   * @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
   */
  public async cancel(taskId: string, signal: AbortSignal): Promise<Option.Option<boolean>> {
    return this.require(taskId).cancel(taskId, signal)
  }

  /**
   * @anchor asset-task-lifecycle-ports
   * @throws {AssetTaskClosedFailure} 资产任务服务已关闭。
   * @throws {AssetTaskUnavailableFailure} 资产任务不存在或无法丢弃。
   */
  public async discard(taskId: string): Promise<void> {
    const task: Task = this.require(taskId)
    task.assertDiscardable(taskId)
    this.tasks.delete(taskId)
    const retirement: Promise<void> = task.retire()
    this.retirements.add(retirement)
    try {
      await retirement
    } finally {
      this.retirements.delete(retirement)
    }
  }

  /**
   * @anchor asset-task-review-ports
   * @throws {AssetTaskClosedFailure} 资产任务服务已关闭。
   * @throws {AssetTaskUnavailableFailure} 资产任务不存在。
   * @throws {AssetCandidateUnavailableFailure} 候选不可用或不是九宫格。
   */
  public async renderSlice(
    taskId: string,
    candidateId: string,
    sizes: Parameters<AssetProcessing['renderSlice']>[0]['sizes'],
    signal: AbortSignal,
  ): Promise<AssetSlicePreview> {
    const task: Task = this.require(taskId)
    const candidate: RetainedCandidate = task.ready(candidateId)
    if (Option.isNone(candidate.summary.slice))
      throw new AssetCandidateUnavailableFailure(candidateId, '该候选不是九宫格')
    const slice: Parameters<AssetProcessing['renderSlice']>[0]['slice'] =
      candidate.summary.slice.value
    const [name, content]: readonly [string, AsyncIterable<Uint8Array>] =
      candidate.files.first(signal)
    const rendered: Promise<AssetSlicePreview> = this.processing.renderSlice(
      { file: { name, content }, slice, sizes },
      this.backend,
      signal,
    )
    return task.readPreview(rendered)
  }

  /**
   * @throws {AssetTaskClosedFailure} 资产任务服务已关闭。
   * @throws {AssetTaskUnavailableFailure} 资产任务不存在。
   * @throws {AssetCandidateUnavailableFailure} 候选不可用或正在预览。
   * @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
   */
  public confirmImport<Edit extends AssetImportEdit>(
    request: ConfirmAssetTask,
    submit: (request: AssetImportRequest) => Promise<Edit>,
  ): Promise<ConfirmedAssetImport<Edit>> {
    const spine: boolean = this.status(request.taskId).capability === AssetCapability.Spine
    return this.confirm(
      request.taskId,
      request.candidateId,
      async (
        files: AssetImportRequest['files'],
        candidate: AssetCandidate,
      ): Promise<ConfirmedAssetImport<Edit>> => {
        const paths: readonly string[] = spine
          ? candidate.names.map((name: string): string => request.targetRelativePath + '/' + name)
          : [request.targetRelativePath]
        const edit: Edit = await submit({
          files,
          targetRelativePath: request.targetRelativePath,
          spine,
          definition: Option.map(
            request.identity,
            (
              identity: Option.Option.Value<ConfirmAssetTask['identity']>,
            ): Option.Option.Value<AssetImportRequest['definition']> => ({
              ...identity,
              slice: Option.map(
                candidate.slice,
                (slice: Option.Option.Value<AssetCandidate['slice']>): ConfirmedSlice => ({
                  templateVersion: Option.getOrThrow(candidate.templateVersion),
                  geometry: {
                    texture: { width: slice.slicedRectRT.x, height: slice.slicedRectRT.y },
                    source: AssetSliceCoordinates.toPixelRect(
                      slice.slicedRectLB,
                      slice.slicedRectRT,
                    ),
                    sourceBody: slice.sourceBody,
                    borders: AssetSliceCoordinates.toPixelRect(
                      slice.slicedBorderLB,
                      slice.slicedBorderRT,
                    ),
                  },
                }),
              ),
            }),
          ),
        })
        return { edit, resources: AssetTasks.importedAssets(edit.snapshot, paths) }
      },
    )
  }

  private static importedAssets(
    snapshot: EntitySnapshot,
    relativePaths: readonly string[],
  ): readonly AssetResource[] {
    return relativePaths.map((relativePath: string): AssetResource => {
      const resource: FileEntity = Option.getOrThrowWith(
        Option.fromUndefinedOr(
          snapshot.entities.find((file: FileEntity): boolean => file.relativePath === relativePath),
        ),
        (): Error =>
          new Failure('asset-import', '入库资源重读未找到：' + relativePath, { relativePath }),
      )
      return { relativePath, guid: resource.guid }
    })
  }

  /**
   * @anchor asset-task-confirm-port
   * @throws {AssetTaskClosedFailure} 资产任务服务已关闭。
   * @throws {AssetTaskUnavailableFailure} 资产任务不存在。
   * @throws {AssetCandidateUnavailableFailure} 候选不可用或正在预览。
   * @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
   */
  private confirm<Result extends AssetConfirmationResult>(
    taskId: string,
    candidateId: string,
    commit: (files: readonly AssetFile[], candidate: AssetCandidate) => Promise<Result>,
  ): Promise<Result> {
    const task: Task = this.require(taskId)
    return task.confirm(
      candidateId,
      /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
      (candidate: RetainedCandidate): Promise<Result> => this.commit(task, candidate, commit),
    )
  }

  /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
  private async commit<Result extends AssetConfirmationResult>(
    task: Task,
    candidate: RetainedCandidate,
    commit: (files: readonly AssetFile[], candidate: AssetCandidate) => Promise<Result>,
  ): Promise<Result> {
    const id: string = randomUUID()
    const files: readonly AssetFile[] = await candidate.files.readAll(task.signal)
    const result: Result = await commit(files, candidate.summary)
    task.confirmed({
      id,
      written: result.edit.written,
      resources: result.resources,
    })
    await task.release()
    return result
  }

  public close(): Promise<void> {
    if (Option.isSome(this.shutdown)) return this.shutdown.value
    const shutdown: Promise<void> = Promise.resolve().then(
      /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
      (): Promise<void> => this.drain(),
    )
    this.shutdown = Option.some(shutdown)
    return shutdown
  }

  /** @throws {import('./AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。 */
  private async drain(): Promise<void> {
    const tasks: readonly Task[] = [...this.tasks.values()]
    this.tasks.clear()
    for (const task of tasks) task.stopGeneration()
    await Promise.all([
      ...this.retirements,
      ...tasks.map((task: Task): Promise<void> => task.retire()),
    ])
    await this.store.close()
  }

  /** @throws {AssetTaskClosedFailure} 资产任务服务已关闭。 */
  private assertOpen(): void {
    if (Option.isSome(this.shutdown)) throw new AssetTaskClosedFailure()
  }

  /**
   * @throws {AssetTaskClosedFailure} 资产任务服务已关闭。
   * @throws {AssetTaskUnavailableFailure} 资产任务不存在。
   */
  private require(taskId: string): Task {
    this.assertOpen()
    const task: Option.Option<Task> = Option.fromUndefinedOr(this.tasks.get(taskId))
    if (Option.isNone(task)) throw new AssetTaskUnavailableFailure('资产任务不存在', { taskId })
    return task.value
  }
}
