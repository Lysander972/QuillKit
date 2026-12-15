import { addAbortListener } from 'node:events'
import { alg, type Graph } from '@dagrejs/graphlib'
import { Option } from 'effect'

/** 依赖只持有完成信号，执行叶任务时才占用相应资源。 */
export class WorkspaceTasks {
  private constructor() {}

  public static async after<Dependency, Output>(
    dependencies: readonly Promise<Dependency>[],
    execute: () => Promise<Output>,
    signal: Option.Option<AbortSignal> = Option.none(),
  ): Promise<Output> {
    const ready: Promise<Awaited<Dependency>[]> = Promise.all(dependencies)
    if (Option.isSome(signal)) {
      const cancellation: AbortSignal = signal.value
      const stopped: PromiseWithResolvers<never> = Promise.withResolvers<never>()
      const listener: Disposable = addAbortListener(cancellation, (): void => {
        stopped.reject(cancellation.reason)
      })
      try {
        await Promise.race([ready, stopped.promise])
      } finally {
        listener[Symbol.dispose]()
      }
      cancellation.throwIfAborted()
    } else await ready
    return execute()
  }

  public static async execute(
    plan: Graph<string, () => Promise<void>, string>,
    signal: Option.Option<AbortSignal> = Option.none(),
  ): Promise<readonly string[]> {
    const paths: readonly string[] = alg.topsort(plan)
    const tasks: Map<string, Promise<void>> = new Map()
    for (const path of paths) {
      const predecessors: readonly string[] = Option.getOrThrow(
        Option.fromUndefinedOr(plan.predecessors(path)),
      )
      const dependencies: Promise<void>[] = predecessors.map((dependency: string): Promise<void> =>
        Option.getOrThrow(Option.fromUndefinedOr(tasks.get(dependency))),
      )
      tasks.set(path, WorkspaceTasks.after(dependencies, plan.node(path), signal))
    }
    // 已经开始的落盘必须结清，才能重读提交后的文件树。
    const settled: readonly PromiseSettledResult<void>[] = await Promise.allSettled(tasks.values())
    for (const result of settled) if (result.status === 'rejected') throw result.reason
    return paths
  }
}
