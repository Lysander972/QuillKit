import type { WorkerResource } from '@stryker-mutator/core'
import { availableParallelism, totalmem } from 'node:os'
import { availableMemory } from 'node:process'
import { Option } from 'effect'
import PQueue from 'p-queue'
import { z } from 'zod'

export interface WorkerGroup<T> {
  run(task: (worker: T) => Promise<void>): Promise<void>
  dispose(): Promise<void>
}

interface WindowsMemory {
  dwLength: number
  ullAvailPageFile: number
  ullAvailPhys: number
}

/** @anchor mutation-workers */
export class MutationWorkers {
  private static readonly mib: number = 1024 * 1024
  private static readonly workerMiB: number = 3072
  private readonly queue: PQueue = new PQueue({ concurrency: 1 })
  private readonly idle: Set<() => Promise<void>> = new Set()

  public constructor(
    private readonly maximum: number,
    private readonly reserveMiB: number,
  ) {}

  /** @anchor mutation-workers */
  public static forHost(): MutationWorkers {
    const cpus: number = availableParallelism()
    const maximum: number = Option.match(
      Option.fromUndefinedOr(process.env.TOOLKIT_TEST_MAX_WORKERS),
      {
        onNone: (): number => cpus,
        onSome: (limit: string): number =>
          Math.min(cpus, z.coerce.number().int().positive().parse(limit)),
      },
    )
    return new MutationWorkers(maximum, Math.ceil(totalmem() / MutationWorkers.mib / 4))
  }

  /** @anchor mutation-workers */
  public static async memoryProbe(): Promise<() => number> {
    if (process.platform !== 'win32')
      return (): number => Math.floor(availableMemory() / MutationWorkers.mib)
    const koffi: typeof import('koffi').default = (await import('koffi')).default
    const status: import('koffi').TypeObject = koffi.struct({
      dwLength: 'uint32',
      dwMemoryLoad: 'uint32',
      ullTotalPhys: 'uint64',
      ullAvailPhys: 'uint64',
      ullTotalPageFile: 'uint64',
      ullAvailPageFile: 'uint64',
      ullTotalVirtual: 'uint64',
      ullAvailVirtual: 'uint64',
      ullAvailExtendedVirtual: 'uint64',
    })
    const read: (memory: object) => number = koffi
      .load('kernel32.dll')
      .func('GlobalMemoryStatusEx', 'int', [koffi.inout(koffi.pointer(status))])
    const memory: WindowsMemory = {
      dwLength: koffi.sizeof(status),
      ullAvailPageFile: 0,
      ullAvailPhys: 0,
    }
    // 无有效读数时按零余量调度，保留串行进度。
    return (): number =>
      read(memory) === 0
        ? 0
        : Math.floor(
            Math.min(availableMemory(), memory.ullAvailPhys, memory.ullAvailPageFile) /
              MutationWorkers.mib,
          )
  }

  /** @anchor mutation-workers */
  public async sample(availableMiB: number): Promise<number> {
    const previous: number = this.queue.concurrency
    const spare: number = availableMiB - this.reserveMiB
    const slots: number = Math.floor(spare / MutationWorkers.workerMiB)
    const demand: number = this.queue.pending + this.queue.size
    const next: number = Math.max(
      1,
      Math.min(this.maximum, previous + 1, demand, Math.min(previous, this.queue.pending) + slots),
    )
    if (next !== previous) this.queue.concurrency = next
    if (next < previous) await this.releaseExcess()
    return this.queue.concurrency
  }

  /** @anchor mutation-workers */
  public pool<T extends WorkerResource>(factory: () => T): WorkerGroup<T> {
    const ready: Map<T, () => Promise<void>> = new Map()
    let closed: boolean = false
    const reuse: (worker: T) => Promise<void> = async (worker: T): Promise<void> => {
      const retire: () => Promise<void> = async (): Promise<void> => {
        ready.delete(worker)
        this.idle.delete(retire)
        await worker.dispose?.()
      }
      if (closed || this.queue.pending > this.queue.concurrency) await retire()
      else {
        ready.set(worker, retire)
        this.idle.add(retire)
      }
    }
    const acquire: () => Promise<T> = async (): Promise<T> => {
      const entry: Option.Option<[T, () => Promise<void>]> = Option.fromIterable(ready)
      if (Option.isSome(entry)) {
        const [worker, retire]: [T, () => Promise<void>] = entry.value
        ready.delete(worker)
        this.idle.delete(retire)
        return worker
      }
      await this.releaseExcess()
      const worker: T = factory()
      try {
        await worker.init?.()
        return worker
      } catch (error: unknown) {
        await worker.dispose?.()
        throw error
      }
    }
    return {
      run: (task: (worker: T) => Promise<void>): Promise<void> =>
        this.queue.add(async (): Promise<void> => {
          if (closed) return
          const worker: T = await acquire()
          try {
            await task(worker)
          } finally {
            await reuse(worker)
          }
        }),
      dispose: async (): Promise<void> => {
        closed = true
        await Promise.all(
          Array.from(ready.values(), (retire: () => Promise<void>): Promise<void> => retire()),
        )
      },
    }
  }

  private async releaseExcess(): Promise<void> {
    const excess: number = this.idle.size + this.queue.pending - this.queue.concurrency
    if (excess > 0)
      await Promise.all(
        [...this.idle]
          .slice(0, excess)
          .map((retire: () => Promise<void>): Promise<void> => retire()),
      )
  }

  public async drain(): Promise<void> {
    await this.queue.onIdle()
    await Promise.all(
      Array.from(this.idle, (retire: () => Promise<void>): Promise<void> => retire()),
    )
  }
}
