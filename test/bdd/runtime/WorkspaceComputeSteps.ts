import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { WorkspaceTasks } from '../../../src/toolkit/workspace/compute/WorkspaceTasks.ts'
import { BroadcastChannel, threadId } from 'node:worker_threads'
import { Option, Result } from 'effect'
import pino from 'pino'
import { z } from 'zod'
import {
  ComputePayload,
  type ComputeTasks,
  type TsDiffInput,
} from '../../../src/toolkit/workspace/compute/ComputeContracts.ts'
import {
  WorkspaceCompute,
  type Compute,
  type WorkspaceComputeResources,
} from '../../../src/toolkit/workspace/compute/WorkspaceCompute.ts'
import type { supportCodeLibraryBuilder } from '@cucumber/cucumber'

export interface RuntimeStepRegistration {
  readonly When: typeof supportCodeLibraryBuilder.methods.When
  readonly Then: typeof supportCodeLibraryBuilder.methods.Then
}

interface WorkspaceComputeWorld {
  inFlight: Result.Result<ReturnType<ComputeTasks['tsDiff']>, unknown>
  afterClose: WorkspaceComputeWorld['inFlight']
  threads: readonly number[]
  completed: number
  tasks: readonly WorkspaceComputeWorld['inFlight'][]
}

interface WorkerStartedData {
  readonly threadId: number
}

interface WorkerStartedEvent {
  readonly data: WorkerStartedData
}

interface WorkerModuleError {
  readonly code: string
}

export class WorkspaceComputeSteps {
  private static readonly workerStarted: z.ZodType<WorkerStartedEvent> = z.object({
    data: z.object({ threadId: z.number() }),
  })

  private static readonly workerModuleError: z.ZodType<WorkerModuleError> = z.object({
    code: z.string(),
  })

  private constructor() {}

  public static register(steps: RuntimeStepRegistration): void {
    steps.When(
      '默认工作区线程执行真实文本差异',
      { timeout: 15_000 },
      async function (this: WorkspaceComputeWorld): Promise<void> {
        const compute: Compute = WorkspaceCompute.open()
        try {
          this.inFlight = await compute
            .run(
              ComputePayload.tsDiff,
              (): TsDiffInput => ({ original: '', updated: '真实差异' }),
              Option.some(AbortSignal.timeout(10_000)),
            )
            .then(Result.succeed, Result.fail)
        } finally {
          await compute[Symbol.asyncDispose]()
        }
      },
    )
    steps.Then('得到插入真实差异的文本编辑', function (this: WorkspaceComputeWorld): void {
      assert.ok(Result.isSuccess(this.inFlight))
      assert.deepEqual(this.inFlight.success, [{ start: 0, end: 0, text: '真实差异' }])
    })
    steps.When(
      '工作区线程入口缺失时并行提交两个文本差异任务，再提交第三个',
      { timeout: 15_000 },
      async function (this: WorkspaceComputeWorld): Promise<void> {
        const entry: URL = new URL(
          '../../../_build/tests/worker-startup-' + randomUUID() + '/missing-worker.mjs',
          import.meta.url,
        )
        await using compute = WorkspaceCompute.open(entry, pino({ enabled: false }), Option.some(1))
        const signal: AbortSignal = AbortSignal.timeout(10000)
        const execute = (updated: string): Promise<WorkspaceComputeWorld['inFlight']> =>
          compute
            .run(
              ComputePayload.tsDiff,
              (): TsDiffInput => ({ original: '', updated }),
              Option.some(signal),
            )
            .then(Result.succeed, Result.fail)
        this.tasks = [
          ...(await Promise.all(['first', 'second'].map(execute))),
          await execute('third'),
        ]
      },
    )
    steps.Then('三个任务都报告缺失的线程模块', function (this: WorkspaceComputeWorld): void {
      // @non-environment-variable Node ESM 模块加载失败的错误码。
      const missingWorkerCode: string = 'ERR_MODULE_NOT_FOUND'
      assert.equal(this.tasks.length, 3)
      for (const task of this.tasks) {
        assert.ok(Result.isFailure(task))
        assert.ok(task.failure instanceof Error)
        assert.equal(
          WorkspaceComputeSteps.workerModuleError.parse(task.failure).code,
          missingWorkerCode,
        )
        assert.ok(task.failure.message.includes('missing-worker.mjs'))
      }
    })
    steps.When(
      '工作区线程已启动文本差异任务时关闭计算池作用域',
      { timeout: 15_000 },
      async function (this: WorkspaceComputeWorld): Promise<void> {
        const entry: URL = new URL('../../data/toolkit-host/compute-worker.mjs', import.meta.url)
        const compute: Compute = WorkspaceCompute.open(entry, pino({ enabled: false }))
        const channel: BroadcastChannel = new BroadcastChannel(randomUUID())
        try {
          const started: Promise<unknown[]> = once(channel, 'message', {
            signal: AbortSignal.timeout(10_000),
          })
          const inFlight: Promise<WorkspaceComputeWorld['inFlight']> = compute
            .run(ComputePayload.tsDiff, (): TsDiffInput => ({
              original: channel.name,
              updated: 'in-flight',
            }))
            .then(Result.succeed, Result.fail)
          await started
          await compute[Symbol.asyncDispose]()
          this.inFlight = await inFlight
          this.afterClose = await compute
            .run(ComputePayload.tsDiff, (): TsDiffInput => ({ original: 'closed', updated: '' }))
            .then(Result.succeed, Result.fail)
        } finally {
          channel.close()
          await compute[Symbol.asyncDispose]()
        }
      },
    )
    steps.Then('在途任务失败且计算池报告已关闭', function (this: WorkspaceComputeWorld): void {
      assert.ok(Result.isFailure(this.inFlight))
      assert.ok(Result.isFailure(this.afterClose))
      assert.ok(this.afterClose.failure instanceof Error)
      assert.equal(this.afterClose.failure.message, '工作区计算池已关闭')
    })
    steps.When(
      '两个前驱只有一个就绪时取消后继差异任务',
      async function (this: WorkspaceComputeWorld): Promise<void> {
        await using compute: Compute = WorkspaceCompute.open()
        const pending: PromiseWithResolvers<void> = Promise.withResolvers<void>()
        const cancel: AbortController = new AbortController()
        const result: Promise<WorkspaceComputeWorld['inFlight']> = WorkspaceTasks.after(
          [Promise.resolve(), pending.promise],
          (): Promise<ReturnType<ComputeTasks['tsDiff']>> =>
            compute.run(ComputePayload.tsDiff, (): TsDiffInput => ({
              original: '',
              updated: '后继',
            })),
          Option.some(cancel.signal),
        ).then(Result.succeed, Result.fail)
        cancel.abort(new Error('取消后继'))
        this.inFlight = await result
        pending.resolve()
        this.completed = compute.completed
      },
    )
    steps.Then('任务立即报告取消且无线程完成计算', function (this: WorkspaceComputeWorld): void {
      assert.ok(Result.isFailure(this.inFlight))
      assert.ok(this.inFlight.failure instanceof Error)
      assert.equal(this.inFlight.failure.message, '取消后继')
      assert.equal(this.completed, 0)
    })
    steps.When(
      '可用 8 个 CPU 槽位和 6 GiB 内存的工作区提交 4 个独立任务',
      { timeout: 15_000 },
      async function (this: WorkspaceComputeWorld): Promise<void> {
        this.threads = await WorkspaceComputeSteps.overlappingThreads()
      },
    )
    steps.Then(
      '3 个线程同时运行且第 4 个任务复用释放的线程',
      function (this: WorkspaceComputeWorld): void {
        const [released, second, third, queued]: readonly number[] = this.threads
        assert.equal(new Set([released, second, third]).size, 3)
        assert.ok(!this.threads.includes(threadId))
        assert.equal(queued, released)
      },
    )
  }

  private static async overlappingThreads(): Promise<readonly number[]> {
    const entry: URL = new URL('../../data/toolkit-host/compute-worker.mjs', import.meta.url)
    const compute: Compute = WorkspaceCompute.open(
      entry,
      pino({ enabled: false }),
      Option.none(),
      (): WorkspaceComputeResources => ({ cpu: 8, availableBytes: 6 * 1024 ** 3 }),
    )
    const channels: readonly BroadcastChannel[] = Array.from(
      { length: 4 },
      (): BroadcastChannel => new BroadcastChannel(randomUUID()),
    )
    const controller: AbortController = new AbortController()
    const signal: AbortSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)])
    try {
      const started: readonly Promise<number>[] = channels.map(
        async (channel: BroadcastChannel): Promise<number> => {
          const event: unknown[] = await once(channel, 'message', { signal })
          const [message]: unknown[] = event
          return WorkspaceComputeSteps.workerStarted.parse(message).data.threadId
        },
      )
      const allStarted: Promise<readonly number[]> = Promise.all(started)
      const results: Promise<readonly WorkspaceComputeWorld['inFlight'][]> = Promise.all(
        channels.map((channel: BroadcastChannel): Promise<WorkspaceComputeWorld['inFlight']> =>
          compute
            .run(ComputePayload.tsDiff, (): TsDiffInput => ({
              original: channel.name,
              updated: channel.name,
            }))
            .then(Result.succeed, Result.fail),
        ),
      )
      await Promise.all(started.slice(0, 3))
      Option.getOrThrow(Option.fromUndefinedOr(channels[0])).postMessage('complete')
      const identities: readonly number[] = await allStarted
      for (const channel of channels.slice(1)) channel.postMessage('complete')
      for (const [index, result] of (await results).entries()) {
        const channel: BroadcastChannel = Option.getOrThrow(Option.fromUndefinedOr(channels[index]))
        assert.ok(Result.isSuccess(result))
        assert.deepEqual(result.success, [{ start: 0, end: 0, text: channel.name }])
      }
      return identities
    } finally {
      controller.abort()
      for (const channel of channels) channel.close()
      await compute[Symbol.asyncDispose]()
    }
  }
}
