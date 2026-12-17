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
    const memory: () => number = await MutationWorkers.memoryProbe()
    const sample: () => Promise<void> = async (): Promise<void> => {
      await workers.sample(memory())
    }
    let sampling: Promise<void> = Promise.resolve()
    const monitor: NodeJS.Timeout = setInterval((): void => {
      sampling = sampling.then(sample)
    }, 1000)
    try {
      return await workerScheduling.run(workers, (): ReturnType<Stryker['runMutationTest']> =>
        new Stryker(options).runMutationTest(),
      )
    } finally {
      clearInterval(monitor)
      await sampling
      await workers.drain()
    }
  }

  static {
    new StrykerCli(process.argv, undefined, MutationTest.run).run()
  }
}
