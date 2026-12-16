import { performance } from 'node:perf_hooks'
import { AsyncLocalStorage } from 'node:async_hooks'
import { Option } from 'effect'
import type { LimitFunction } from 'p-limit'

export enum RuntimeStage {
  Scan = 'scan',
  WatchReady = 'watch-ready',
  EntityInitialScan = 'entity-initial-scan',
  ViewStartup = 'view-startup',
  ViewRead = 'view-read',
  EditPrepare = 'edit-prepare',
  EditEntityRead = 'edit-entity-read',
  EditTsWriteback = 'edit-ts-writeback',
  EditTsxWriteback = 'edit-tsx-writeback',
  EditChangePlan = 'edit-change-plan',
  EditCandidateAnalysis = 'edit-candidate-analysis',
  EditQueue = 'edit-queue',
  EditCanvasValidation = 'edit-canvas-validation',
  SourceWrite = 'source-write',
  EntityRefresh = 'entity-refresh',
  ViewDeclaration = 'view-declaration',
  ViewCompute = 'view-compute',
  ViewDelivery = 'view-delivery',
  DisplayReconcile = 'display-reconcile',
  ComputeQueue = 'compute-queue',
  ComputeRun = 'compute-run',
}

interface RuntimeWork {
  canvasCacheHit: number
  canvasCacheMiss: number
  canvasFirstFrameCount: number
  writtenBytes: number
  entityCount: number
  scriptCount: number
  canvasCount: number
  viewCount: number
  computedViewCount: number
  scriptParseCount: number
  symbolTableCount: number
  callGraphCount: number
}

export interface RuntimeStageTiming {
  readonly stage: RuntimeStage
  readonly count: number
  readonly durationMs: number
  readonly maxMs: number
}

export interface RuntimePerformanceSnapshot {
  readonly durationMs: number
  readonly stages: readonly RuntimeStageTiming[]
  readonly work: Readonly<RuntimeWork>
}

/** @anchor runtime-performance */
export class RuntimePerformance {
  private readonly started: number = performance.now()
  private readonly stages: Map<RuntimeStage, RuntimeStageTiming> = new Map()
  private readonly work: Map<keyof RuntimeWork, number> = new Map()

  /** @fallback 尚未发生的工作计数为零，快照也必须报告这些字段。 */
  private count(key: keyof RuntimeWork): number {
    return Option.getOrElse(Option.fromUndefinedOr(this.work.get(key)), (): number => 0)
  }

  public add(key: keyof RuntimeWork, value: number): void {
    this.work.set(key, this.count(key) + value)
  }

  public record(stage: RuntimeStage, durationMs: number): void {
    const previous: Option.Option<RuntimeStageTiming> = Option.fromUndefinedOr(
      this.stages.get(stage),
    )
    this.stages.set(stage, {
      stage,
      count: Option.isSome(previous) ? previous.value.count + 1 : 1,
      durationMs: Option.isSome(previous) ? previous.value.durationMs + durationMs : durationMs,
      maxMs: Option.isSome(previous) ? Math.max(previous.value.maxMs, durationMs) : durationMs,
    })
  }

  public snapshot(): RuntimePerformanceSnapshot {
    return Object.freeze({
      durationMs: performance.now() - this.started,
      stages: Object.freeze(
        [...this.stages.values()].map((stage: RuntimeStageTiming): RuntimeStageTiming =>
          Object.freeze(stage),
        ),
      ),
      // jscpd:ignore-start — 各计数器分别映射到公开快照的具名字段。
      work: Object.freeze({
        canvasCacheHit: this.count('canvasCacheHit'),
        canvasCacheMiss: this.count('canvasCacheMiss'),
        canvasFirstFrameCount: this.count('canvasFirstFrameCount'),
        writtenBytes: this.count('writtenBytes'),
        entityCount: this.count('entityCount'),
        scriptCount: this.count('scriptCount'),
        canvasCount: this.count('canvasCount'),
        viewCount: this.count('viewCount'),
        computedViewCount: this.count('computedViewCount'),
        scriptParseCount: this.count('scriptParseCount'),
        symbolTableCount: this.count('symbolTableCount'),
        callGraphCount: this.count('callGraphCount'),
      }),
      // jscpd:ignore-end
    })
  }
}

/** @anchor runtime-performance */
export class RuntimeObservation {
  private constructor() {}

  private static readonly observations: AsyncLocalStorage<RuntimePerformance> =
    new AsyncLocalStorage<RuntimePerformance>()

  public static get current(): Option.Option<RuntimePerformance> {
    return Option.fromUndefinedOr(RuntimeObservation.observations.getStore())
  }

  /** @passthrough-exempt 在请求的异步调用链内绑定计时上下文，禁止调用方直接持有全局存储。 */
  public static capture<Value>(
    timing: RuntimePerformance,
    operation: () => Promise<Value>,
  ): Promise<Value> {
    return RuntimeObservation.observations.run(timing, operation)
  }

  public static async measure<Value>(
    stage: RuntimeStage,
    operation: () => Promise<Value>,
  ): Promise<Value> {
    const current: Option.Option<RuntimePerformance> = RuntimeObservation.current
    const started: number = performance.now()
    try {
      return await operation()
    } finally {
      if (Option.isSome(current)) current.value.record(stage, performance.now() - started)
    }
  }

  public static count(key: keyof RuntimeWork, value: number): void {
    const current: Option.Option<RuntimePerformance> = RuntimeObservation.current
    if (Option.isSome(current)) current.value.add(key, value)
  }

  public static withPermit<Value>(
    stage: RuntimeStage,
    slots: LimitFunction,
    operation: () => Promise<Value>,
  ): Promise<Value> {
    const current: Option.Option<RuntimePerformance> = RuntimeObservation.current
    const started: number = performance.now()
    return slots((): Promise<Value> => {
      if (Option.isSome(current)) current.value.record(stage, performance.now() - started)
      return operation()
    })
  }
}
