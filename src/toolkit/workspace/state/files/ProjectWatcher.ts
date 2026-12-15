import { sep } from 'node:path'
import { watch, type FSWatcher, type WatchListener } from 'node:fs'
import { Option } from 'effect'
import { EventEmitter, once } from 'node:events'
import { Failure } from '../../../foundation/failures/Failure.ts'

import { WorkspacePaths } from '../../../project/WorkspacePaths.ts'

/** @anchor entity-watch */
export interface ProjectFileChanges {
  readonly changedRelativePaths: readonly string[]
  readonly reconcile: boolean
}

/** @anchor entity-watch */
/** @ioc-factory ProjectWatcher.make */
export class ProjectWatcher {
  private watcher: Option.Option<FSWatcher>
  private readonly interval: NodeJS.Timeout
  private reconcile: boolean = false
  private readonly pending: Set<string> = new Set<string>()

  private readonly wake: EventEmitter = new EventEmitter()
  private failure: Option.Option<Error> = Option.none()

  private constructor(private readonly rootFullPath: string) {
    this.watcher = Option.some(this.subscribe())
    this.interval = setInterval((): void => {
      this.reconcile = true
      this.wake.emit('change')
    }, 10_000)
  }

  private subscribe(): FSWatcher {
    // 原生目录通知保留同路径连续保存，按待处理批次集合去重。
    const watcher: FSWatcher = watch(
      this.rootFullPath,
      { recursive: true },
      (_event: string, fileName: Parameters<WatchListener<string>>[1]): void => {
        const relativePath: string = fileName === null ? '.' : fileName.split(sep).join('/')
        if (WorkspacePaths.isIgnored(relativePath)) return
        this.pending.add(relativePath)
        this.wake.emit('change')
      },
    )
    watcher.on('error', (error: Error): void => {
      watcher.close()
      this.watcher = Option.none()
      this.reconcile = true
      this.failure = Option.some(error)
      this.wake.emit('change')
    })
    return watcher
  }
  /** @anchor entity-watch */
  public static make(rootFullPath: string): Promise<ProjectWatcher> {
    return Promise.resolve(new ProjectWatcher(rootFullPath))
  }

  /** @anchor entity-watch */
  public async take(signal: AbortSignal): Promise<ProjectFileChanges> {
    signal.throwIfAborted()
    if (!this.reconcile && this.pending.size === 0 && Option.isNone(this.failure))
      await once(this.wake, 'change', { signal })
    return this.drain()
  }

  /** @anchor entity-watch */
  public drain(): ProjectFileChanges {
    if (Option.isSome(this.failure)) {
      const failure: Error = this.failure.value
      if (this.reconcile) this.failure = Option.none()
      throw failure
    }
    const reconcile: boolean = this.reconcile
    this.reconcile = false
    if (reconcile && Option.isNone(this.watcher)) this.watcher = Option.some(this.subscribe())
    const changedRelativePaths: readonly string[] = [...this.pending]
    this.pending.clear()
    return { changedRelativePaths, reconcile }
  }

  /** @anchor entity-watch */
  public [Symbol.asyncDispose](): Promise<void> {
    clearInterval(this.interval)
    this.reconcile = false
    if (Option.isSome(this.watcher)) this.watcher.value.close()
    this.pending.clear()
    this.failure = Option.some(new Failure('project-watcher-closed', '工作区监听已关闭', {}))
    this.wake.emit('change')
    return Promise.resolve()
  }
}
