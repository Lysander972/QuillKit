import { availableParallelism } from 'node:os'
import { performance } from 'node:perf_hooks'
import { availableMemory } from 'node:process'
import { fileURLToPath } from 'node:url'
import { Option, Result } from 'effect'
import PQueue from 'p-queue'
import { Piscina } from 'piscina'
import type { z } from 'zod'
import pino, { type Logger } from 'pino'
import { Failure, WorkspaceFailure } from '../../foundation/failures/Failure.ts'
import type {
  CanvasComputeInput,
  CanvasFirstFrameInput,
  ComputeFailure,
  ComputeReply,
  ComputeRequest,
  ComputeTask,
  ComputeTasks,
  TsRevisionMessage,
  TsDiffInput,
} from './ComputeContracts.ts'
import { ComputeResource } from './ComputeContracts.ts'
import {
  RuntimeObservation,
  RuntimePerformance,
  RuntimeStage,
} from './performance/RuntimePerformance.ts'

export interface WorkspaceComputeResources {
  readonly cpu: number
  readonly availableBytes: number
}

interface ComputePool {
  readonly pool: Piscina<
    ComputeRequest<
      z.output<
        z.ZodUnion<
          [
            z.ZodString,
            z.ZodCustom<CanvasComputeInput>,
            z.ZodCustom<CanvasFirstFrameInput>,
            z.ZodCustom<TsDiffInput>,
            z.ZodCustom<TsRevisionMessage>,
          ]
        >
      >
    >,
    object
  >
  readonly failure: AbortSignal
}

export class WorkspaceCompute {
  private constructor() {}

  public static readonly entry: URL = new URL('./ComputeWorker.ts', import.meta.url)

  private static readonly workerMemoryBytes: number = 256 * 1024 * 1024
  private static readonly rasterInitialBytes: number = 320 * 1024 * 1024
  private static readonly rasterAdditionalBytes: number = 224 * 1024 * 1024
  private static readonly memoryShare: number = 0.25

  private static capacity(budget: number, workerBytes: number, limit: number): number {
    return Math.max(1, Math.min(limit, Math.floor(budget / workerBytes)))
  }

  public static open(
    worker: URL = WorkspaceCompute.entry,
    logger: Pick<Logger, 'error'> = pino({ name: 'workspace-compute' }),
    maximumParallelism: Option.Option<number> = Option.none(),
    resources: () => WorkspaceComputeResources = (): WorkspaceComputeResources => ({
      cpu: availableParallelism(),
      availableBytes: availableMemory(),
    }),
  ): Compute {
    const available: WorkspaceComputeResources = resources()
    const budget: number = available.availableBytes * WorkspaceCompute.memoryShare
    const limit: number = Math.min(
      available.cpu,
      Option.getOrElse(maximumParallelism, (): number => available.cpu),
    )
    const generalParallelism: number = WorkspaceCompute.capacity(
      budget / 2,
      WorkspaceCompute.workerMemoryBytes,
      limit,
    )
    const rasterParallelism: number = WorkspaceCompute.capacity(
      budget / 2 - WorkspaceCompute.rasterInitialBytes + WorkspaceCompute.rasterAdditionalBytes,
      WorkspaceCompute.rasterAdditionalBytes,
      limit - 1,
    )
    const filename: string = fileURLToPath(worker)
    const execArgv: readonly string[] =
      worker === WorkspaceCompute.entry ? ['--experimental-transform-types'] : []
    const pool: ComputePool = WorkspaceCompute.pool(filename, execArgv, generalParallelism, logger)
    const raster: ComputePool = WorkspaceCompute.pool(filename, execArgv, rasterParallelism, logger)
    const parallelism: number = Math.min(limit, generalParallelism + rasterParallelism)
    return new Compute(pool, raster, parallelism, limit, {
      general: generalParallelism,
      raster: rasterParallelism,
    })
  }

  private static pool(
    filename: string,
    execArgv: readonly string[],
    maxThreads: number,
    logger: Pick<Logger, 'error'>,
  ): ComputePool {
    const failure: AbortController = new AbortController()
    const pool: ComputePool['pool'] = new Piscina({
      filename,
      minThreads: 0,
      maxThreads,
      maxQueue: 'auto',
      idleTimeout: 30_000,
      execArgv: [...execArgv],
    })
    pool.on('error', (err: Error): void => {
      failure.abort(err)
      logger.error({ err }, '工作区计算线程异常退出')
    })
    return { pool, failure: failure.signal }
  }
}

/** @ioc-factory WorkspaceCompute.open */
export class Compute {
  private readonly lifetime: AbortController = new AbortController()
  private readonly cpu: PQueue
  private readonly resources: Readonly<Record<ComputeResource, PQueue>>

  public constructor(
    private readonly general: ComputePool,
    private readonly raster: ComputePool,
    parallelism: number,
    public readonly ioParallelism: number,
    capacity: Readonly<Record<ComputeResource, number>>,
  ) {
    this.cpu = new PQueue({ concurrency: parallelism })
    this.resources = {
      general: new PQueue({ concurrency: capacity.general }),
      raster: new PQueue({ concurrency: capacity.raster }),
    }
  }

  public get completed(): number {
    return this.general.pool.completed + this.raster.pool.completed
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<string, object>} 计算线程返回失败。
   */
  public run<Name extends keyof ComputeTasks, Output>(
    task: ComputeTask<Name, Output>,
    input: () => Parameters<ComputeTasks[Name]>[0],
    signal: Option.Option<AbortSignal> = Option.none(),
  ): Promise<Output> {
    const { pool, failure }: ComputePool =
      task.resource === ComputeResource.Raster ? this.raster : this.general
    const timing: Option.Option<RuntimePerformance> = RuntimeObservation.current
    const submittedAt: number = performance.now()
    const request: AbortSignal = AbortSignal.any([
      this.lifetime.signal,
      failure,
      ...Option.toArray(signal),
    ])
    return this.schedule(
      task.resource,
      request,
      /**
       * @anchor workspace-compute
       * @throws {Failure<string, object>} 计算线程返回失败。
       */
      async (): Promise<Output> => {
        const reply: ComputeReply<Output> = task.decode.parse(
          await pool.run({ input: input(), submittedAt }, { name: task.name, signal: request }),
        )
        if (Option.isSome(timing)) {
          timing.value.record(RuntimeStage.ComputeQueue, reply.queueMs)
          timing.value.record(RuntimeStage.ComputeRun, reply.runMs)
        }
        if (Result.isFailure(reply.result)) {
          const { code, message, details }: ComputeFailure = reply.result.failure
          throw new Failure(code, message, details)
        }
        return reply.result.success
      },
    )
  }

  /**
   * @throws {Failure<string, object>} 计算任务失败。
   */
  public render<Output>(
    draw: () => Promise<Output>,
    signal: Option.Option<AbortSignal>,
  ): Promise<Output> {
    const request: AbortSignal = AbortSignal.any([this.lifetime.signal, ...Option.toArray(signal)])
    return this.schedule(ComputeResource.Raster, request, draw)
  }

  /**
   * @anchor workspace-compute
   * @throws {Failure<string, object>} 计算任务失败。
   */
  private schedule<Output>(
    resource: ComputeResource,
    signal: AbortSignal,
    execute: () => Promise<Output>,
  ): Promise<Output> {
    const queue: PQueue =
      resource === ComputeResource.Raster ? this.resources.raster : this.resources.general
    return queue
      .add((): Promise<Output> => this.cpu.add(execute, { signal }), { signal })
      .catch((error: unknown): never => {
        throw WorkspaceFailure.from(error)
      })
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.lifetime.abort(new Failure('workspace-compute', '工作区计算池已关闭', {}))
    await Promise.all([this.general.pool.destroy(), this.raster.pool.destroy()])
  }
}
