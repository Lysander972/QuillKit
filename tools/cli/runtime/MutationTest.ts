import { Stryker, StrykerCli, workerScheduling } from '@stryker-mutator/core'
import { MutationWorkers } from './MutationWorkers.ts'

/** @anchor mutation-workers */
export class MutationTest {
  private constructor() {}

  /** @anchor mutation-workers */
  private static async run(
    this: void,
    options: ConstructorParameters<typeof Stryker>[0],
  ): ReturnType<Stryker['runMutationTest']> {
    const workers: MutationWorkers = MutationWorkers.forHost()
    if (process.platform === 'win32') {
      const { WindowsWorkerJob }: typeof import('./WindowsWorkerJob.ts') =
        await import('./WindowsWorkerJob.ts')
      Object.assign(workers, { bindWorker: WindowsWorkerJob.bindWorker })
    }
    const memory: () => number = await MutationWorkers.memoryProbe()
    // 扩容时队列会在采样回调内启动进程，因此计时器也必须继承本次运行的作业绑定。
    return workerScheduling.run(workers, async (): ReturnType<Stryker['runMutationTest']> => {
      const sample: () => Promise<void> = async (): Promise<void> => {
        await workers.sample(memory())
      }
      let sampling: Promise<void> = Promise.resolve()
      const monitor: NodeJS.Timeout = setInterval((): void => {
        sampling = sampling.then(sample).catch((error: unknown): void => {
          process.stderr.write(`Stryker 工作池采样或回收失败，下一轮继续调度。 ${String(error)}\n`)
        })
      }, 1000)
      try {
        return await new Stryker(options).runMutationTest()
      } finally {
        clearInterval(monitor)
        await sampling
        await workers.drain()
      }
    })
  }

  static {
    new StrykerCli(process.argv, undefined, MutationTest.run).run()
  }
}
