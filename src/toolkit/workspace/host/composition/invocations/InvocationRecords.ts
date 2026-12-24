import { Failure } from '../../../../foundation/failures/Failure.ts'
import { randomUUID } from 'node:crypto'
import { Option } from 'effect'
import { BehaviorSubject, filter, map, type Observable } from 'rxjs'
import type { Logger } from 'pino'
import {
  RuntimePerformance,
  type RuntimePerformanceSnapshot,
} from '../../../compute/performance/RuntimePerformance.ts'

/** @anchor invocation-event-contract */
export enum InvocationOutcome {
  Failed = 'failed',
  Succeeded = 'succeeded',
  Canceled = 'canceled',
}

/** @anchor invocation-event-contract */
abstract class InvocationEvent {
  declare private readonly nominal: never

  /** @anchor invocation-event-contract */
  protected constructor(public readonly invocationId: string) {}
}

/** @anchor invocation-display-flow */
interface InvocationPatchEdit {
  readonly oldText: string
  readonly newText: string
  readonly replaceAll: boolean
}

/** @anchor invocation-display-flow */
export interface InvocationPatch {
  readonly viewRelativePath: string
  readonly edits: readonly InvocationPatchEdit[]
}

/** @anchor invocation-event-contract */
export class StartedInvocationEvent extends InvocationEvent {
  declare private readonly startedNominal: never

  /** @anchor invocation-event-contract */
  public constructor(
    invocationId: string,
    public readonly operation: string,
    public readonly startedAt: number,
    public readonly patch: Option.Option<InvocationPatch> = Option.none(),
  ) {
    super(invocationId)
  }
}

/** @anchor invocation-event-contract */
interface InvocationCompletion {
  readonly finishedAt: number
  readonly outcome: InvocationOutcome
  readonly diagnostics: readonly string[]
  readonly summary: Option.Option<InvocationSummary>
  readonly performance: Option.Option<RuntimePerformanceSnapshot>
}

export abstract class InvocationSummary {
  declare private readonly summaryNominal: never
}

abstract class EntityInvocationSummary extends InvocationSummary {
  declare private readonly entitySummaryNominal: never
  public readonly entityIds: readonly string[]
  public readonly relativePaths: readonly string[]

  protected constructor(entityIds: readonly string[], relativePaths: readonly string[]) {
    super()
    this.entityIds = Object.freeze([...entityIds])
    this.relativePaths = Object.freeze([...relativePaths])
  }
}

enum InvocationSummaryKind {
  Query = 'query',
  Edit = 'edit',
  Asset = 'asset',
}

export class QueryInvocationSummary extends EntityInvocationSummary {
  declare private readonly querySummaryNominal: never
  public readonly kind: InvocationSummaryKind.Query = InvocationSummaryKind.Query
  public constructor(
    entityIds: readonly string[],
    relativePaths: readonly string[],
    public readonly count: number,
  ) {
    super(entityIds, relativePaths)
    Object.freeze(this)
  }
}

export class EditInvocationSummary extends EntityInvocationSummary {
  declare private readonly editSummaryNominal: never
  public readonly kind: InvocationSummaryKind.Edit = InvocationSummaryKind.Edit

  public constructor(
    entityIds: readonly string[],
    relativePaths: readonly string[],
    public readonly written: boolean,
  ) {
    super(entityIds, relativePaths)
    Object.freeze(this)
  }
}

export class AssetInvocationSummary extends InvocationSummary {
  declare private readonly assetSummaryNominal: never
  public readonly kind: InvocationSummaryKind.Asset = InvocationSummaryKind.Asset
  public readonly resourceGuids: readonly string[]
  public readonly candidateId: ReturnType<typeof Option.getOrNull<string>>

  public constructor(
    public readonly taskId: string,
    candidateId: Option.Option<string>,
    public readonly status: string,
    resourceGuids: readonly string[] = [],
  ) {
    super()
    this.candidateId = Option.getOrNull(candidateId)
    this.resourceGuids = Object.freeze([...resourceGuids])
    Object.freeze(this)
  }
}

/** @anchor invocation-event-contract */
export class FinishedInvocationEvent extends InvocationEvent implements InvocationCompletion {
  declare private readonly finishedNominal: never

  /** @anchor invocation-event-contract */
  public constructor(
    invocationId: string,
    public readonly finishedAt: number,
    public readonly outcome: InvocationOutcome,
    public readonly diagnostics: readonly string[],
    public readonly summary: Option.Option<InvocationSummary> = Option.none(),
    public readonly performance: Option.Option<RuntimePerformanceSnapshot> = Option.none(),
  ) {
    super(invocationId)
  }
}

/** @anchor invocation-records-contract */
export interface InvocationRecord {
  readonly invocationId: string
  readonly operation: string
  readonly startedAt: number
  readonly completion: Option.Option<InvocationCompletion>
  readonly patch: Option.Option<InvocationPatch>
}

export interface InvocationStatistics {
  readonly operation: string
  readonly started: number
  readonly succeeded: number
  readonly failed: number
  readonly canceled: number
  readonly successRate: Option.Option<number>
  readonly from: number
  readonly until: number
  readonly diagnostics: readonly string[]
  readonly latency: Option.Option<InvocationLatency>
}

interface InvocationLatency {
  readonly count: number
  readonly p50Ms: number
  readonly p95Ms: number
  readonly maxMs: number
  readonly canvasCacheHit: number
  readonly canvasCacheMiss: number
  readonly writtenBytes: number
  readonly viewCount: number
  readonly computedViewCount: number
}

export interface InvocationDetails {
  readonly summary: InvocationSummary
  readonly diagnostics: readonly string[]
}

export interface InvocationProjection<T> {
  readonly success: (result: T) => InvocationDetails
}

export class RedactedInvocationProjection<T> implements InvocationProjection<T> {
  declare private readonly nominal: never

  public constructor(
    public readonly success: (result: T) => InvocationDetails,
    public readonly failure: Option.Option<InvocationSummary>,
  ) {}
}

/** @anchor invocation-records-contract */
export interface InvocationRecordsPort {
  track<T>(
    operation: string,
    patch: Option.Option<InvocationPatch>,
    request: () => Promise<T>,
    projection: Option.Option<InvocationProjection<T>>,
    performance: RuntimePerformance,
  ): Promise<T>
  /** @anchor invocation-records-contract */
  run(event: InvocationEvent): InvocationRecord
  /** @anchor invocation-records-contract */
  read(invocationId: string): Option.Option<InvocationRecord>
  /** @anchor invocation-display-flow */
  changes(): Observable<readonly InvocationRecord[]>
  statistics(): readonly InvocationStatistics[]
  statisticsChanges(): Observable<readonly InvocationStatistics[]>
}

/** @anchor invocation-records-contract */
/** @ioc-factory InvocationRecordsService.open */
export class InvocationRecordsService implements InvocationRecordsPort {
  private readonly snapshots: BehaviorSubject<Option.Option<InvocationState>> = new BehaviorSubject<
    Option.Option<InvocationState>
  >(Option.some(new InvocationState(new Map(), [], new Map())))

  public static open(logger: Logger): InvocationRecordsService {
    return new InvocationRecordsService(logger)
  }

  public [Symbol.asyncDispose](): Promise<void> {
    this.snapshots.next(Option.none())
    this.snapshots.complete()
    return Promise.resolve()
  }

  private constructor(private readonly logger: Logger) {}

  private get state(): InvocationState {
    return Option.getOrThrowWith(
      this.snapshots.value,
      (): Error => new Failure('invocation-records', '调用记录所属 Host 已关闭', {}),
    )
  }

  /**
   * @throws {Failure<"invocation-records", {}>} 调用生命周期事件无效。
   */
  public async track<T>(
    operation: string,
    patch: Option.Option<InvocationPatch>,
    request: () => Promise<T>,
    projection: Option.Option<InvocationProjection<T>>,
    performance: RuntimePerformance,
  ): Promise<T> {
    const invocationId: string = randomUUID()
    let value: T
    let details: Option.Option<InvocationDetails>
    try {
      this.run(new StartedInvocationEvent(invocationId, operation, Date.now(), patch))
      value = await request()
      details = Option.map(projection, (project: InvocationProjection<T>): InvocationDetails =>
        project.success(value),
      )
    } catch (cause: unknown) {
      if (cause instanceof Error) {
        const redacted: Option.Option<RedactedInvocationProjection<T>> = Option.flatMap(
          projection,
          (project: InvocationProjection<T>): Option.Option<RedactedInvocationProjection<T>> =>
            project instanceof RedactedInvocationProjection ? Option.some(project) : Option.none(),
        )
        this.run(
          new FinishedInvocationEvent(
            invocationId,
            Date.now(),
            cause.name === 'AbortError' ? InvocationOutcome.Canceled : InvocationOutcome.Failed,
            [
              Option.isNone(redacted)
                ? cause.message
                : cause instanceof Failure
                  ? String(cause.code)
                  : cause.name,
            ],
            Option.flatMap(
              redacted,
              (project: RedactedInvocationProjection<T>): Option.Option<InvocationSummary> =>
                project.failure,
            ),
            Option.some(performance.snapshot()),
          ),
        )
        throw cause
      } else {
        throw cause
      }
    }
    this.run(
      new FinishedInvocationEvent(
        invocationId,
        Date.now(),
        InvocationOutcome.Succeeded,
        Option.isSome(details) ? details.value.diagnostics : [],
        Option.map(details, (result: InvocationDetails): InvocationSummary => result.summary),
        Option.some(performance.snapshot()),
      ),
    )
    return value
  }

  /**
   * @anchor invocation-records-contract
   * @throws {Failure<"invocation-records", {}>} 调用生命周期事件无效。
   */
  public run(event: InvocationEvent): InvocationRecord {
    const next: InvocationState = InvocationState.apply(this.state, event)
    const record: InvocationRecord = Option.getOrThrow(
      Option.fromUndefinedOr(next.records.get(event.invocationId)),
    )
    this.snapshots.next(Option.some(next))
    this.log(event, record)
    return record
  }

  private log(event: InvocationEvent, record: InvocationRecord): void {
    this.logger.info(
      {
        event: event instanceof StartedInvocationEvent ? 'started' : 'finished',
        invocationId: record.invocationId,
        operation: record.operation,
        startedAt: record.startedAt,
        completion: Option.getOrNull(
          Option.map(record.completion, (completion: InvocationCompletion): object => ({
            ...completion,
            summary: Option.getOrNull(completion.summary),
            performance: Option.getOrNull(completion.performance),
          })),
        ),
      },
      'Host 调用',
    )
  }

  /** @anchor invocation-records-contract */
  public read(invocationId: string): Option.Option<InvocationRecord> {
    return Option.fromUndefinedOr(this.state.records.get(invocationId))
  }

  /** @anchor invocation-display-flow */
  public changes(): Observable<readonly InvocationRecord[]> {
    return this.snapshots.pipe(
      filter(Option.isSome),
      map((state: Option.Some<InvocationState>): readonly InvocationRecord[] =>
        Object.freeze([...state.value.records.values()].slice(-500)),
      ),
    )
  }

  public statistics(): readonly InvocationStatistics[] {
    return this.state.summarize()
  }

  public statisticsChanges(): Observable<readonly InvocationStatistics[]> {
    return this.snapshots.pipe(
      filter(Option.isSome),
      map((state: Option.Some<InvocationState>): readonly InvocationStatistics[] =>
        state.value.summarize(),
      ),
    )
  }
}

class InvocationState {
  declare private readonly nominal: never

  public constructor(
    public readonly records: ReadonlyMap<string, InvocationRecord>,
    public readonly completed: readonly string[],
    public readonly statistics: ReadonlyMap<string, InvocationStatistics>,
  ) {}

  public summarize(): readonly InvocationStatistics[] {
    const byOperation: Map<string, RuntimePerformanceSnapshot[]> = new Map()
    for (const id of this.completed) {
      const record: InvocationRecord = Option.getOrThrow(
        Option.fromUndefinedOr(this.records.get(id)),
      )
      const completion: InvocationCompletion = Option.getOrThrow(record.completion)
      if (Option.isNone(completion.performance)) continue
      const samples: RuntimePerformanceSnapshot[] = Option.getOrElse(
        Option.fromUndefinedOr(byOperation.get(record.operation)),
        (): RuntimePerformanceSnapshot[] => [],
      )
      samples.push(completion.performance.value)
      byOperation.set(record.operation, samples)
    }
    return [...this.statistics.values()].map(
      (statistics: InvocationStatistics): InvocationStatistics => {
        const samples: Option.Option<RuntimePerformanceSnapshot[]> = Option.fromUndefinedOr(
          byOperation.get(statistics.operation),
        )
        if (Option.isNone(samples)) return statistics
        const durations: number[] = samples.value
          .map((sample: RuntimePerformanceSnapshot): number => sample.durationMs)
          .sort((left: number, right: number): number => left - right)
        const percentile: (rank: number) => number = (rank: number): number =>
          Option.getOrThrow(
            Option.fromUndefinedOr(durations[Math.ceil(rank * durations.length) - 1]),
          )
        let canvasCacheHit: number = 0
        let canvasCacheMiss: number = 0
        let writtenBytes: number = 0
        let viewCount: number = 0
        let computedViewCount: number = 0
        for (const sample of samples.value) {
          canvasCacheHit += sample.work.canvasCacheHit
          canvasCacheMiss += sample.work.canvasCacheMiss
          writtenBytes += sample.work.writtenBytes
          viewCount += sample.work.viewCount
          computedViewCount += sample.work.computedViewCount
        }
        return Object.freeze({
          ...statistics,
          latency: Option.some(
            Object.freeze({
              count: durations.length,
              p50Ms: percentile(0.5),
              p95Ms: percentile(0.95),
              maxMs: percentile(1),
              canvasCacheHit,
              canvasCacheMiss,
              writtenBytes,
              viewCount,
              computedViewCount,
            }),
          ),
        })
      },
    )
  }

  /**
   * @throws {Failure<"invocation-records", {}>} 调用生命周期事件无效。
   */
  public static apply(state: InvocationState, event: InvocationEvent): InvocationState {
    const records: Map<string, InvocationRecord> = new Map(state.records)
    const previous: Option.Option<InvocationRecord> = Option.fromNullishOr(
      records.get(event.invocationId),
    )
    if (event instanceof StartedInvocationEvent) return this.start(state, event, previous)
    if (!(event instanceof FinishedInvocationEvent))
      throw new Failure('invocation-records', '未知调用生命周期事件', {})
    if (Option.isNone(previous))
      throw new Failure('invocation-records', '调用未开始: ' + event.invocationId, {
        invocationId: event.invocationId,
      })
    if (Option.isSome(previous.value.completion)) {
      throw new Failure('invocation-records', '调用已结束: ' + event.invocationId, {
        invocationId: event.invocationId,
      })
    }
    if (!Number.isFinite(event.finishedAt)) {
      throw new Failure('invocation-records', '调用完成时间必须为有限数值', {})
    }
    records.delete(event.invocationId)
    records.set(
      event.invocationId,
      Object.freeze({
        invocationId: previous.value.invocationId,
        operation: previous.value.operation,
        startedAt: previous.value.startedAt,
        patch: previous.value.patch,
        completion: Object.freeze(
          Option.some(
            Object.freeze({
              finishedAt: event.finishedAt,
              outcome: event.outcome,
              diagnostics: Object.freeze([...event.diagnostics]),
              summary: event.summary,
              performance: event.performance,
            }),
          ),
        ),
      }),
    )
    const completed: readonly string[] = [...state.completed, event.invocationId]
    for (const invocationId of completed.slice(0, -500)) records.delete(invocationId)
    const operation: string = previous.value.operation
    const statistics: Map<string, InvocationStatistics> = new Map(state.statistics)
    const earlier: InvocationStatistics = Option.getOrThrow(
      Option.fromUndefinedOr(statistics.get(operation)),
    )
    const succeeded: number =
      earlier.succeeded + Number(event.outcome === InvocationOutcome.Succeeded)
    const failed: number = earlier.failed + Number(event.outcome === InvocationOutcome.Failed)
    const samples: number = succeeded + failed
    statistics.set(
      operation,
      Object.freeze({
        ...earlier,
        succeeded,
        failed,
        canceled: earlier.canceled + Number(event.outcome === InvocationOutcome.Canceled),
        successRate: Object.freeze(
          samples === 0 ? Option.none() : Option.some(succeeded / samples),
        ),
        from: Math.min(earlier.from, previous.value.startedAt),
        until: Math.max(earlier.until, event.finishedAt),
        diagnostics:
          event.diagnostics.length === 0
            ? earlier.diagnostics
            : Object.freeze([...event.diagnostics]),
      }),
    )
    return new InvocationState(records, completed.slice(-500), statistics)
  }

  /**
   * @throws {Failure<"invocation-records", {}>} 调用标识、operation 或开始时间无效。
   */
  private static start(
    state: InvocationState,
    event: StartedInvocationEvent,
    previous: Option.Option<InvocationRecord>,
  ): InvocationState {
    const records: Map<string, InvocationRecord> = new Map(state.records)
    if (event.invocationId.length === 0 || event.operation.length === 0) {
      throw new Failure('invocation-records', '调用标识和 operation 必须非空', {})
    }
    if (!Number.isFinite(event.startedAt))
      throw new Failure('invocation-records', '调用开始时间必须为有限数值', {})
    if (Option.isSome(previous))
      throw new Failure('invocation-records', '调用已开始: ' + event.invocationId, {
        invocationId: event.invocationId,
      })
    records.set(
      event.invocationId,
      Object.freeze({
        invocationId: event.invocationId,
        operation: event.operation,
        startedAt: event.startedAt,
        patch: Option.map(event.patch, (patch: InvocationPatch): InvocationPatch =>
          Object.freeze({
            viewRelativePath: patch.viewRelativePath,
            edits: Object.freeze(
              patch.edits.map((edit: InvocationPatchEdit): InvocationPatchEdit =>
                Object.freeze({
                  oldText: edit.oldText,
                  newText: edit.newText,
                  replaceAll: edit.replaceAll,
                }),
              ),
            ),
          }),
        ),
        completion: Object.freeze(Option.none<InvocationCompletion>()),
      }),
    )
    const statistics: Map<string, InvocationStatistics> = new Map(state.statistics)
    const earlier: Option.Option<InvocationStatistics> = Option.fromUndefinedOr(
      statistics.get(event.operation),
    )
    statistics.set(
      event.operation,
      Object.freeze(
        Option.isSome(earlier)
          ? { ...earlier.value, started: earlier.value.started + 1 }
          : {
              operation: event.operation,
              started: 1,
              succeeded: 0,
              failed: 0,
              canceled: 0,
              successRate: Option.none<number>(),
              from: event.startedAt,
              until: event.startedAt,
              diagnostics: [],
              latency: Option.none<InvocationLatency>(),
            },
      ),
    )
    return new InvocationState(records, state.completed, statistics)
  }
}
