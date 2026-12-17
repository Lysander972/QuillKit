import { WorkerPool, workerScheduling } from '@stryker-mutator/core'
import assert from 'node:assert/strict'
import { lastValueFrom, of, toArray } from 'rxjs'
import { test } from 'vitest'
import { MutationWorkers } from '../../../tools/cli/runtime/MutationWorkers.ts'

/** @anchor mutation-workers */
class CountedWorker {
  public constructor(private readonly live: Set<CountedWorker>) {
    live.add(this)
  }

  public dispose(): void {
    assert.ok(this.live.delete(this))
  }
}

/** @anchor mutation-workers */
export class MutationWorkersTest {
  private constructor() {}

  static {
    test('检查器和运行器共同串行起步，恢复并发后降速不丢任务', async (): Promise<void> => {
      const workers: MutationWorkers = new MutationWorkers(2, 4096)
      const live: Set<CountedWorker> = new Set()
      const create: () => CountedWorker = (): CountedWorker => new CountedWorker(live)
      const pool: () => WorkerPool<CountedWorker> = (): WorkerPool<CountedWorker> =>
        workerScheduling.run(
          workers,
          (): WorkerPool<CountedWorker> => new WorkerPool(create, of(0, 1)),
        )
      const checks: WorkerPool<CountedWorker> = pool()
      const runs: WorkerPool<CountedWorker> = pool()
      const first: PromiseWithResolvers<void> = Promise.withResolvers()
      const second: PromiseWithResolvers<void> = Promise.withResolvers()
      const finishFirst: PromiseWithResolvers<void> = Promise.withResolvers()
      const finishSecond: PromiseWithResolvers<void> = Promise.withResolvers()
      const started: number[] = []
      try {
        await Promise.all([checks.init(), runs.init()])
        assert.equal(live.size, 0)
        assert.equal(await workers.sample(0), 1)
        const check: Promise<number> = lastValueFrom(
          checks.schedule(of(1), async (worker: CountedWorker, id: number): Promise<number> => {
            started.push(id)
            first.resolve()
            await finishFirst.promise
            assert.ok(live.has(worker))
            return id
          }),
        )
        const run: Promise<number[]> = lastValueFrom(
          runs
            .schedule(of(2, 3, 4), async (worker: CountedWorker, id: number): Promise<number> => {
              started.push(id)
              second.resolve()
              await finishSecond.promise
              assert.ok(live.has(worker))
              return id
            })
            .pipe(toArray()),
        )
        await first.promise
        assert.equal(await workers.sample(4096), 1)
        assert.deepEqual(started, [1])
        assert.equal(await workers.sample(16384), 2)
        await second.promise
        assert.equal(await workers.sample(16384), 2)
        assert.equal(live.size, 2)
        assert.equal(await workers.sample(0), 1)
        finishFirst.resolve()
        assert.equal(await check, 1)
        await checks.dispose()
        assert.deepEqual(started, [1, 2])
        finishSecond.resolve()
        assert.deepEqual(await run, [2, 3, 4])
      } finally {
        finishFirst.resolve()
        finishSecond.resolve()
        await Promise.all([checks.dispose(), runs.dispose()])
      }
      assert.equal(live.size, 0)
    })

    test('实际系统余量可读且不足一个槽位时仍执行任务', async (): Promise<void> => {
      const read: () => number = await MutationWorkers.memoryProbe()
      assert.ok(read() > 0)
      const workers: MutationWorkers = MutationWorkers.forHost()
      assert.equal(await workers.sample(0), 1)
      const live: Set<CountedWorker> = new Set()
      const pool: WorkerPool<CountedWorker> = workerScheduling.run(
        workers,
        (): WorkerPool<CountedWorker> =>
          new WorkerPool((): CountedWorker => new CountedWorker(live), of(0)),
      )
      try {
        assert.equal(
          await lastValueFrom(
            pool.schedule(of(7), (worker: CountedWorker, id: number): number => {
              assert.ok(live.has(worker))
              return id * 3
            }),
          ),
          21,
        )
      } finally {
        await pool.dispose()
      }
      assert.equal(live.size, 0)
    })
  }
}
