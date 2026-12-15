import { z } from 'zod'
import { Option } from 'effect'
import { SetupTargets } from './SetupTargets.ts'
import { type SetupCard, SetupCardId, SetupStatus } from './SetupTargets.ts'

export enum SidebarAction {
  Ready = 'ready',
  Configure = 'configure',
  Version = 'version',
  VersionOpen = 'version-open',
}

/** @anchor frontend-readonly-surface */
export interface SidebarRequest {
  readonly action: SidebarAction
  readonly target: Option.Option<SetupCardId>
}

/** @anchor frontend-readonly-surface */
export interface SidebarState {
  readonly starting: boolean
  readonly status: string
  readonly startupStages: readonly SidebarStartupStage[]
  readonly endpoint: string
  readonly version: string
  readonly error: string
  readonly tools: readonly ToolGroup[]
  readonly toolStatistics: readonly ToolStatistics[]
  readonly targets: readonly SetupCard[]
  readonly sessions: readonly SidebarSession[]
  readonly update: VersionCheck
}

export interface SidebarStartupStage {
  readonly label: string
  readonly elapsedMs: number
  readonly progress: z.output<z.ZodNullable<z.ZodType<SidebarStartupProgress>>>
}

interface SidebarStartupProgress {
  readonly completed: number
  readonly total: number
}

export interface ToolGroup {
  readonly title: string
  readonly tools: readonly SidebarTool[]
}

export interface SidebarTool {
  readonly name: string
  readonly title: string
  readonly description: string
  readonly inputSchema: string
  readonly outputSchema: string
}

export interface ToolStatistics {
  readonly name: string
  readonly calls: number
  readonly successRate: z.output<z.ZodNullable<z.ZodNumber>>
  readonly latency: z.output<typeof SidebarMessages.latencySchema>
}

export interface SidebarSession {
  readonly id: string
  readonly name: string
  readonly version: string
  readonly activeAt: number
}

export enum VersionStatus {
  Checking = 'checking',
  Idle = 'idle',
  Current = 'current',
  Available = 'available',
  Failed = 'failed',
}

interface VersionCheck {
  readonly status: VersionStatus
  readonly label: string
}

/** @anchor frontend-readonly-surface */
export interface SidebarEnvelope {
  readonly kind: SidebarEnvelopeKind
  readonly payload: z.output<z.ZodJSONSchema>
}

export enum SidebarEnvelopeKind {
  State = 'state',
  Calls = 'calls',
}
export enum CallLogAction {
  Ready = 'ready',
  Clear = 'clear',
}

interface CallLogRequest {
  readonly action: CallLogAction
}
export enum CallDisplayStatus {
  Failed = 'failed',
  Running = 'running',
  Succeeded = 'succeeded',
  Canceled = 'canceled',
}

interface QueryCallSummary {
  readonly kind: 'query'
  readonly entityIds: readonly string[]
  readonly relativePaths: readonly string[]
  readonly count: number
}

interface EditCallSummary {
  readonly kind: 'edit'
  readonly entityIds: readonly string[]
  readonly relativePaths: readonly string[]
  readonly written: boolean
}

interface AssetCallSummary {
  readonly kind: 'asset'
  readonly taskId: string
  readonly candidateId: z.output<z.ZodNullable<z.ZodString>>
  readonly status: string
  readonly resourceGuids: readonly string[]
}

interface CallPatchEdit {
  readonly oldText: string
  readonly newText: string
  readonly replaceAll: boolean
}

interface CallPatch {
  readonly viewRelativePath: string
  readonly edits: readonly CallPatchEdit[]
}

interface CallStageTiming {
  readonly stage: string
  readonly count: number
  readonly durationMs: number
  readonly maxMs: number
}

interface CallPerformance {
  readonly durationMs: number
  readonly stages: readonly CallStageTiming[]
  readonly work: Readonly<Record<string, number>>
}

interface ToolLatency {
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

/** @anchor frontend-logging */
export interface CallDisplayRecord {
  readonly id: string
  readonly startedAt: number
  readonly durationMs: z.output<z.ZodNullable<z.ZodNumber>>
  readonly performance: z.output<typeof SidebarMessages.performanceSchema>
  readonly tool: string
  readonly diagnostics: readonly string[]
  readonly summary: z.output<typeof SidebarMessages.summarySchema>
  readonly status: CallDisplayStatus
  readonly patch: z.output<z.ZodNullable<z.ZodType<CallPatch>>>
}

/** @anchor frontend-readonly-surface */
export class SidebarMessages {
  public static readonly summarySchema: z.ZodNullable<
    z.ZodDiscriminatedUnion<
      [z.ZodType<QueryCallSummary>, z.ZodType<EditCallSummary>, z.ZodType<AssetCallSummary>],
      'kind'
    >
  > = z
    .discriminatedUnion('kind', [
      z.strictObject({
        kind: z.literal('query'),
        entityIds: z.array(z.string()).readonly(),
        relativePaths: z.array(z.string()).readonly(),
        count: z.number(),
      }),
      z.strictObject({
        kind: z.literal('edit'),
        entityIds: z.array(z.string()).readonly(),
        relativePaths: z.array(z.string()).readonly(),
        written: z.boolean(),
      }),
      z.strictObject({
        kind: z.literal('asset'),
        taskId: z.string(),
        candidateId: z.string().nullable(),
        status: z.string(),
        resourceGuids: z.array(z.string()).readonly(),
      }),
    ])
    .nullable()

  public static readonly requestSchema: z.ZodType<SidebarRequest> = z.object({
    action: z.enum([
      SidebarAction.Ready,
      SidebarAction.Configure,
      SidebarAction.Version,
      SidebarAction.VersionOpen,
    ]),
    target: SetupTargets.cardIdSchema.nullable().transform(Option.fromNullishOr),
  })
  public static readonly callLogRequestSchema: z.ZodType<CallLogRequest> = z.strictObject({
    action: z.enum(CallLogAction),
  })
  public static readonly envelopeSchema: z.ZodType<SidebarEnvelope> = z.object({
    kind: z.enum([SidebarEnvelopeKind.State, SidebarEnvelopeKind.Calls]),
    payload: z.json(),
  })
  private static readonly stageSchema: z.ZodType<CallStageTiming> = z.strictObject({
    stage: z.string(),
    count: z.number().int().positive(),
    durationMs: z.number().nonnegative(),
    maxMs: z.number().nonnegative(),
  })

  public static readonly performanceSchema: z.ZodNullable<z.ZodType<CallPerformance>> = z
    .strictObject({
      durationMs: z.number().nonnegative(),
      stages: z.array(SidebarMessages.stageSchema),
      work: z.record(z.string(), z.number().nonnegative()),
    })
    .nullable()

  public static readonly latencySchema: z.ZodNullable<z.ZodType<ToolLatency>> = z
    .strictObject({
      count: z.number().int().positive(),
      p50Ms: z.number().nonnegative(),
      p95Ms: z.number().nonnegative(),
      maxMs: z.number().nonnegative(),
      canvasCacheHit: z.number().int().nonnegative(),
      canvasCacheMiss: z.number().int().nonnegative(),
      writtenBytes: z.number().int().nonnegative(),
      viewCount: z.number().int().nonnegative(),
      computedViewCount: z.number().int().nonnegative(),
    })
    .nullable()

  public static readonly callsSchema: z.ZodType<readonly CallDisplayRecord[]> = z.array(
    z.strictObject({
      id: z.string(),
      startedAt: z.number(),
      durationMs: z.number().nullable(),
      performance: SidebarMessages.performanceSchema,
      tool: z.string(),
      diagnostics: z.array(z.string()),
      summary: SidebarMessages.summarySchema,
      status: z.enum(CallDisplayStatus),
      patch: z
        .strictObject({
          viewRelativePath: z.string(),
          edits: z.array(
            z.strictObject({
              oldText: z.string(),
              newText: z.string(),
              replaceAll: z.boolean(),
            }),
          ),
        })
        .nullable(),
    }),
  )
  public static readonly stateSchema: z.ZodType<SidebarState> = z.object({
    starting: z.boolean(),
    status: z.string(),
    startupStages: z.array(
      z.object({
        label: z.string(),
        elapsedMs: z.number().nonnegative(),
        progress: z
          .object({
            completed: z.number().int().nonnegative(),
            total: z.number().int().positive(),
          })
          .nullable(),
      }),
    ),
    endpoint: z.string(),
    version: z.string(),
    error: z.string(),
    tools: z.array(
      z.object({
        title: z.string(),
        tools: z.array(
          z.object({
            name: z.string(),
            title: z.string(),
            description: z.string(),
            inputSchema: z.string(),
            outputSchema: z.string(),
          }),
        ),
      }),
    ),
    toolStatistics: z.array(
      z.object({
        name: z.string(),
        calls: z.number().int().nonnegative(),
        successRate: z.number().min(0).max(1).nullable(),
        latency: SidebarMessages.latencySchema,
      }),
    ),
    sessions: z.array(
      z.object({ id: z.string(), name: z.string(), version: z.string(), activeAt: z.number() }),
    ),
    targets: z.array(
      z.object({
        id: SetupTargets.cardIdSchema,
        title: z.string(),
        status: z.enum(SetupStatus),
        detail: z.string(),
        canApply: z.boolean(),
      }),
    ),
    update: z.object({
      status: z.enum(VersionStatus),
      label: z.string(),
    }),
  })
  private constructor() {}
}
