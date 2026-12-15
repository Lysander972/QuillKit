import { availableParallelism } from 'node:os'
import { availableMemory } from 'node:process'
import { Option } from 'effect'
import { z } from 'zod'

/** @anchor test-concurrency */
export class TestConcurrency {
  private static readonly mib: number = 1024 * 1024
  private static readonly coordinatorMiB: number = 1024
  private static readonly testWorkerMiB: number = 1024
  private static readonly coverageWorkerMiB: number = 1536
  private static readonly limit: z.ZodType<number> = z.coerce.number().int().positive()

  private constructor() {}

  /** @anchor test-concurrency */
  public static forRun(coverage: boolean): number {
    // Stryker's Vitest runner fixes each test process at one worker; keep every project on that limit.
    return TestConcurrency.workers(
      availableParallelism(),
      Math.floor(availableMemory() / TestConcurrency.mib),
      coverage,
      Option.isSome(Option.fromUndefinedOr(process.env.STRYKER_MUTATOR_WORKER))
        ? Option.some('1')
        : Option.fromUndefinedOr(process.env.TOOLKIT_TEST_MAX_WORKERS),
    )
  }

  /**
   * @anchor test-concurrency
   * @fallback 内存不足以分配常规预算时保留一个 worker，使定向测试仍可运行。
   */
  public static workers(
    availableCpus: number,
    availableMiB: number,
    coverage: boolean,
    limit: Option.Option<string>,
  ): number {
    const workerMiB: number = coverage
      ? TestConcurrency.coverageWorkerMiB
      : TestConcurrency.testWorkerMiB
    const memorySlots: number = Math.floor(
      (availableMiB - TestConcurrency.coordinatorMiB) / workerMiB,
    )
    const explicitLimit: number = Option.match(limit, {
      onNone: (): number => availableCpus,
      onSome: (value: string): number => TestConcurrency.limit.parse(value),
    })
    return Math.max(1, Math.min(availableCpus, memorySlots, explicitLimit))
  }
}
