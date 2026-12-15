import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WorkspaceTasks } from '../../../src/toolkit/workspace/compute/WorkspaceTasks.ts'
import { randomUUID } from 'node:crypto'
import { BroadcastChannel, threadId } from 'node:worker_threads'
import { execFileSync } from 'node:child_process'
import { Option, Result } from 'effect'
import pino from 'pino'
import { expect, test } from 'vitest'
import { z } from 'zod'
import { CanvasConverter } from '@quillkit/host/canvas'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { ArchitectureProject } from '../../../tools/cli/architecture/ArchitectureProject.ts'
import * as productionTasks from '../../../src/toolkit/workspace/compute/ComputeWorker.ts'
import {
  WorkspaceCompute,
  type Compute,
  type WorkspaceComputeResources,
} from '../../../src/toolkit/workspace/compute/WorkspaceCompute.ts'
import {
  CanvasDirection,
  ComputePayload,
  type CanvasComputeResult,
  type CanvasFirstFrameResult,
  type ComputeFailure,
  type ComputeTasks,
  type CanvasFirstFrameInput,
  type CanvasComputeInput,
  type TsDiffInput,
} from '../../../src/toolkit/workspace/compute/ComputeContracts.ts'

export class WorkspaceComputeTest {
  private static readonly started: z.ZodType<{
    readonly data: { readonly task: string; readonly threadId: number }
  }> = z.object({
    data: z.object({ task: z.string(), threadId: z.number() }),
  })

  static {
    test('LikeC4 声明覆盖全部正式线程函数，各入口拒绝在主线程执行', async (): Promise<void> => {
      const { model }: Awaited<ReturnType<typeof ArchitectureProject.load>> =
        await ArchitectureProject.load(process.cwd(), Option.none())
      const declared: string[] = []
      for (const element of model.elements) declared.push(...element.workerFunctions)
      assert.deepEqual(declared.toSorted(), Object.keys(productionTasks).sort())
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
        import assert from 'node:assert/strict'
        import { isMainThread } from 'node:worker_threads'
        const worker = await import(${JSON.stringify(new URL('../../../_build/frontend/development/ComputeWorker.mjs', import.meta.url).href)})
        assert.equal(isMainThread, true)
        assert.deepEqual(Object.keys(worker).sort(), ${JSON.stringify(declared.toSorted())})
        for (const execute of Object.values(worker)) {
          await assert.rejects(Promise.resolve().then(() => execute()), {message: 'CPU 任务必须在工作线程执行'})
        }
      `,
        ],
        { windowsHide: true },
      )
    })
    test('依赖任务完成前不会启动后继任务', WorkspaceComputeTest.dependencyOrder)
    test('排队取消立即结清，不等占用线程的任务完成', async (): Promise<void> => {
      const entry: URL = new URL('../../data/toolkit-host/compute-worker.mjs', import.meta.url)
      await using compute: Compute = WorkspaceCompute.open(
        entry,
        pino({ enabled: false }),
        Option.some(1),
      )
      const channel: BroadcastChannel = new BroadcastChannel(randomUUID())
      const timeout: AbortSignal = AbortSignal.timeout(4000)
      try {
        const started: Promise<unknown[]> = once(channel, 'message', { signal: timeout })
        const active: Promise<ReturnType<ComputeTasks['tsDiff']>> = compute.run(
          ComputePayload.tsDiff,
          (): TsDiffInput => ({ original: channel.name, updated: 'active' }),
          Option.some(timeout),
        )
        void Promise.allSettled([active])
        await started
        const cancel: AbortController = new AbortController()
        const queued: Promise<ReturnType<ComputeTasks['tsDiff']>> = compute.run(
          ComputePayload.tsDiff,
          (): TsDiffInput => assert.fail('取消的任务不应准备输入'),
          Option.some(cancel.signal),
        )
        cancel.abort(new Error('取消排队'))
        await assert.rejects(queued, { message: '取消排队' })
        assert.equal(compute.completed, 0)
        channel.postMessage('complete')
        assert.deepEqual(await active, [{ start: 0, end: 0, text: 'active' }])
        assert.equal(compute.completed, 1)
      } finally {
        channel.close()
      }
    })
    test(
      '取消任务释放 worker，后继任务在有限时间内完成',
      WorkspaceComputeTest.cancellationReleasesWorker,
    )
    test('同一池并行执行两种任务，取消一个运行任务不影响另一线程', WorkspaceComputeTest.lifecycle)
    test(
      '真实首帧复用绘制线程，绘制排队时通用任务并行',
      (): Promise<void> => WorkspaceComputeTest.rasterCapacity(4.125, 3, 1),
      20_000,
    )
    test(
      '预算充足时两个真实首帧和两个通用任务并行',
      (): Promise<void> => WorkspaceComputeTest.rasterCapacity(6, 4, 2),
      20_000,
    )
    test('Worker 回复只接受完整的结果或错误，保留错误详情', (): void => {
      const success: CanvasComputeResult = { text: '<Canvas name="验证" />', imageSlices: [] }
      const failure: ComputeFailure = {
        code: 'canvas-conversion',
        message: '需要原版 Base64 Canvas',
        details: { direction: 'base64-tsx' },
      }
      const decoded: Result.Result<CanvasComputeResult, ComputeFailure> =
        ComputePayload.canvasConversion.decode.parse({
          result: { success },
          queueMs: 1,
          runMs: 2,
        }).result
      assert.ok(Result.isSuccess(decoded))
      assert.deepEqual(decoded.success, success)
      const rejected: Result.Result<CanvasComputeResult, ComputeFailure> =
        ComputePayload.canvasConversion.decode.parse({
          result: { failure },
          queueMs: 1,
          runMs: 2,
        }).result
      assert.ok(Result.isFailure(rejected))
      assert.deepEqual(rejected.failure, failure)
      assert.equal(
        ComputePayload.canvasConversion.decode.safeParse({
          result: { success, failure },
          queueMs: 1,
          runMs: 2,
        }).success,
        false,
      )
      assert.equal(
        ComputePayload.canvasConversion.decode.safeParse({
          result: { success: { text: success.text } },
          queueMs: 1,
          runMs: 2,
        }).success,
        false,
      )
    })
  }

  private static async rasterCapacity(
    availableGiB: number,
    maximumParallelism: number,
    rasterParallelism: number,
  ): Promise<void> {
    const entry: URL = new URL('../../data/toolkit-host/compute-worker.mjs', import.meta.url)
    const compute: Compute = WorkspaceCompute.open(
      entry,
      pino({ enabled: false }),
      Option.some(maximumParallelism),
      (): WorkspaceComputeResources => ({ cpu: 8, availableBytes: availableGiB * 1024 ** 3 }),
    )
    const first: BroadcastChannel = new BroadcastChannel(randomUUID())
    const second: BroadcastChannel = new BroadcastChannel(randomUUID())
    const diff: BroadcastChannel = new BroadcastChannel(randomUUID())
    const convert: BroadcastChannel = new BroadcastChannel(randomUUID())
    const signal: AbortSignal = AbortSignal.timeout(15_000)
    try {
      const documentBytes: Uint8Array = CanvasConverter.toBinary(
        CanvasTsx.read('<Canvas name={"内存回归"} />'),
      )
      const render: (channel: BroadcastChannel) => Promise<CanvasFirstFrameResult> = (
        channel: BroadcastChannel,
      ): Promise<CanvasFirstFrameResult> =>
        compute.run(
          ComputePayload.canvasFirstFrame,
          (): CanvasFirstFrameInput => ({
            documentBytes,
            resources: [],
            viewport: { width: 32, height: 64 },
            palette: new Map(),
            fonts: [{ name: channel.name, revision: channel.name, bytes: new Uint8Array() }],
            timeSeconds: 0,
          }),
          Option.some(signal),
        )
      const measure: z.ZodType<{
        data: { threadId: number; external: number; wasmBytes: number; instances: number }
      }> = z.object({
        data: z.object({
          threadId: z.number(),
          external: z.number(),
          wasmBytes: z.number(),
          instances: z.number(),
        }),
      })
      const firstStarted: Promise<unknown[]> = once(first, 'message', { signal })
      const firstFrame: Promise<CanvasFirstFrameResult> = render(first)
      void Promise.allSettled([firstFrame])
      const [firstMessage]: unknown[] = await firstStarted
      const firstUsage: z.output<typeof measure>['data'] = measure.parse(firstMessage).data
      const secondStarted: Promise<unknown[]> = once(second, 'message', { signal })
      const diffStarted: Promise<unknown[]> = once(diff, 'message', { signal })
      const convertStarted: Promise<unknown[]> = once(convert, 'message', { signal })
      const results: Promise<
        readonly [CanvasFirstFrameResult, ReturnType<ComputeTasks['tsDiff']>, CanvasComputeResult]
      > = Promise.all([
        render(second),
        compute.run(
          ComputePayload.tsDiff,
          (): TsDiffInput => ({ original: diff.name, updated: '并行' }),
          Option.some(signal),
        ),
        compute.run(
          ComputePayload.canvasConversion,
          (): CanvasComputeInput => ({
            direction: CanvasDirection.EntityToTsx,
            content: convert.name,
            module: [],
            imageSlices: [],
          }),
          Option.some(signal),
        ),
      ])
      void Promise.allSettled([results, secondStarted, diffStarted, convertStarted])
      const started: readonly unknown[][] = await Promise.all([diffStarted, convertStarted])
      const identities: readonly number[] = started.map(
        ([message]: unknown[]): number => WorkspaceComputeTest.started.parse(message).data.threadId,
      )
      assert.equal(new Set([firstUsage.threadId, ...identities]).size, 3)
      assert.ok(![firstUsage.threadId, ...identities].includes(threadId))
      if (rasterParallelism === 1) first.postMessage('complete')
      const [secondMessage]: unknown[] = await secondStarted
      const secondUsage: z.output<typeof measure>['data'] = measure.parse(secondMessage).data
      assert.equal(
        new Set([firstUsage.threadId, secondUsage.threadId, ...identities]).size,
        maximumParallelism,
      )
      assert.equal(firstUsage.instances, 1)
      assert.equal(secondUsage.instances, 1)
      assert.ok(firstUsage.wasmBytes > 0)
      assert.equal(secondUsage.wasmBytes, firstUsage.wasmBytes)
      assert.ok(secondUsage.external - firstUsage.external < 4 * 1024 ** 2)
      if (rasterParallelism > 1) first.postMessage('complete')
      for (const channel of [second, diff, convert]) channel.postMessage('complete')
      const [secondFrame, edit, converted]: Awaited<typeof results> = await results
      assert.deepEqual(secondFrame.png, (await firstFrame).png)
      assert.deepEqual(
        secondFrame.png.subarray(0, 8),
        Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
      )
      assert.deepEqual(edit, [{ start: 0, end: 0, text: '并行' }])
      assert.deepEqual(converted, { text: convert.name, imageSlices: [] })
    } finally {
      for (const channel of [first, second, diff, convert]) channel.close()
      await compute[Symbol.asyncDispose]()
    }
  }

  private static async dependencyOrder(this: void): Promise<void> {
    const entry: URL = new URL('../../data/toolkit-host/compute-worker.mjs', import.meta.url)
    const compute: Compute = WorkspaceCompute.open(
      entry,
      pino({ enabled: false }),
      Option.some(2),
      (): WorkspaceComputeResources => ({ cpu: 8, availableBytes: 6 * 1024 ** 3 }),
    )
    const firstChannel: BroadcastChannel = new BroadcastChannel(randomUUID())
    const secondChannel: BroadcastChannel = new BroadcastChannel(randomUUID())
    const probeChannel: BroadcastChannel = new BroadcastChannel(randomUUID())
    const controller: AbortController = new AbortController()
    const signal: AbortSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])
    try {
      const probeStarted: Promise<string> = WorkspaceComputeTest.waitForStart(
        probeChannel,
        '独立任务',
        signal,
      )
      const firstStarted: Promise<string> = WorkspaceComputeTest.waitForStart(
        firstChannel,
        '依赖任务',
        signal,
      )
      const secondStarted: Promise<string> = WorkspaceComputeTest.waitForStart(
        secondChannel,
        '后继任务',
        signal,
      )
      const [, outcome]: readonly [unknown, ReturnType<ComputeTasks['tsDiff']>] = await Promise.all(
        [
          (async (): Promise<void> => {
            assert.equal(await Promise.race([firstStarted, secondStarted]), '依赖任务')
            assert.equal(
              await Promise.race([probeStarted, secondStarted]),
              '独立任务',
              '依赖任务占用第一个线程时，后继任务须等待，第二个线程应可运行独立任务',
            )
            probeChannel.postMessage('complete')
            firstChannel.postMessage('complete')
            await secondStarted
            secondChannel.postMessage('complete')
          })(),
          WorkspaceTasks.after(
            [
              compute.run(
                ComputePayload.tsDiff,
                (): TsDiffInput => ({ original: firstChannel.name, updated: 'first' }),
                Option.some(signal),
              ),
              firstStarted.then((): Promise<ReturnType<ComputeTasks['tsDiff']>> =>
                compute.run(
                  ComputePayload.tsDiff,
                  (): TsDiffInput => ({ original: probeChannel.name, updated: 'probe' }),
                  Option.some(signal),
                ),
              ),
            ],
            (): Promise<ReturnType<ComputeTasks['tsDiff']>> =>
              compute.run(
                ComputePayload.tsDiff,
                (): TsDiffInput => ({ original: secondChannel.name, updated: 'second' }),
                Option.some(signal),
              ),
          ),
        ],
      )
      assert.deepEqual(outcome, [{ start: 0, end: 0, text: 'second' }])
    } finally {
      controller.abort()
      firstChannel.close()
      secondChannel.close()
      probeChannel.close()
      await compute[Symbol.asyncDispose]()
    }
  }

  private static async waitForStart(
    channel: BroadcastChannel,
    task: string,
    signal: AbortSignal,
  ): Promise<string> {
    try {
      await once(channel, 'message', { signal })
      return task
    } catch (error: unknown) {
      throw new Error(task + '尚未报告启动', { cause: error })
    }
  }

  private static async cancellationReleasesWorker(this: void): Promise<void> {
    const entry: URL = new URL('../../data/toolkit-host/compute-worker.mjs', import.meta.url)
    const compute: Compute = WorkspaceCompute.open(entry, pino({ enabled: false }), Option.some(1))
    const canceledChannel: BroadcastChannel = new BroadcastChannel(randomUUID())
    const followUpChannel: BroadcastChannel = new BroadcastChannel(randomUUID())
    const cancel: AbortController = new AbortController()
    try {
      const canceledStarted: Promise<unknown[]> = once(canceledChannel, 'message', {
        signal: AbortSignal.timeout(4000),
      })
      const canceled: Promise<ReturnType<ComputeTasks['tsDiff']>> = compute.run(
        ComputePayload.tsDiff,
        (): TsDiffInput => ({ original: canceledChannel.name, updated: 'canceled' }),
        Option.some(cancel.signal),
      )
      await canceledStarted
      cancel.abort()
      await assert.rejects(canceled)

      const followUpStarted: Promise<unknown[]> = once(followUpChannel, 'message', {
        signal: AbortSignal.timeout(4000),
      })
      const followUp: Promise<ReturnType<ComputeTasks['tsDiff']>> = compute.run(
        ComputePayload.tsDiff,
        (): TsDiffInput => ({ original: followUpChannel.name, updated: 'follow-up' }),
      )
      await followUpStarted
      followUpChannel.postMessage('complete')
      assert.deepEqual(await followUp, [{ start: 0, end: 0, text: 'follow-up' }])
    } finally {
      canceledChannel.close()
      followUpChannel.close()
      await compute[Symbol.asyncDispose]()
    }
  }

  private static async lifecycle(this: void): Promise<void> {
    const entry: URL = new URL('../../data/toolkit-host/compute-worker.mjs', import.meta.url)
    const compute: Compute = WorkspaceCompute.open(
      entry,
      pino({ enabled: false }),
      Option.none(),
      (): WorkspaceComputeResources => ({ cpu: 8, availableBytes: 4 * 1024 ** 3 }),
    )
    const diffChannel: BroadcastChannel = new BroadcastChannel(randomUUID())
    const canvasChannel: BroadcastChannel = new BroadcastChannel(randomUUID())
    const cancel: AbortController = new AbortController()
    try {
      const signals: AbortSignal = AbortSignal.timeout(4000)
      const diffStarts: Promise<unknown[]> = once(diffChannel, 'message', { signal: signals })
      const canvasStarts: Promise<unknown[]> = once(canvasChannel, 'message', { signal: signals })
      const diff: Promise<ReturnType<ComputeTasks['tsDiff']>> = compute.run(
        ComputePayload.tsDiff,
        (): TsDiffInput => ({ original: diffChannel.name, updated: 'edited' }),
        Option.some(cancel.signal),
      )
      const diffExit: Promise<void> = assert.rejects(diff)
      const canvas: Promise<CanvasComputeResult> = compute.run(
        ComputePayload.canvasConversion,
        (): CanvasComputeInput => ({
          direction: CanvasDirection.EntityToTsx,
          content: canvasChannel.name,
          module: [],
          imageSlices: [],
        }),
      )
      const [diffMessage, canvasMessage]: readonly [
        z.output<typeof WorkspaceComputeTest.started>,
        z.output<typeof WorkspaceComputeTest.started>,
      ] = await Promise.all([
        diffStarts.then(([data]: unknown[]): z.output<typeof WorkspaceComputeTest.started> =>
          WorkspaceComputeTest.started.parse(data),
        ),
        canvasStarts.then(([data]: unknown[]): z.output<typeof WorkspaceComputeTest.started> =>
          WorkspaceComputeTest.started.parse(data),
        ),
      ])
      assert.equal(diffMessage.data.task, 'diff')
      assert.equal(canvasMessage.data.task, 'canvas')
      assert.notEqual(diffMessage.data.threadId, threadId)
      assert.notEqual(canvasMessage.data.threadId, threadId)
      assert.notEqual(diffMessage.data.threadId, canvasMessage.data.threadId)
      cancel.abort()
      await diffExit
      canvasChannel.postMessage('complete')
      assert.deepEqual(await canvas, { text: canvasChannel.name, imageSlices: [] })

      const pendingStart: Promise<unknown[]> = once(diffChannel, 'message', {
        signal: AbortSignal.timeout(4000),
      })
      const pending: Promise<ReturnType<ComputeTasks['tsDiff']>> = compute.run(
        ComputePayload.tsDiff,
        (): TsDiffInput => ({ original: diffChannel.name, updated: 'pending' }),
      )
      const pendingExit: Promise<void> = assert.rejects(pending)
      await pendingStart
      await compute[Symbol.asyncDispose]()
      await pendingExit
      await expect(
        compute.run(ComputePayload.tsDiff, (): TsDiffInput => ({
          original: 'closed',
          updated: 'ignored',
        })),
      ).rejects.toThrow('工作区计算池已关闭')
    } finally {
      diffChannel.close()
      canvasChannel.close()
      await compute[Symbol.asyncDispose]()
    }
  }
}
