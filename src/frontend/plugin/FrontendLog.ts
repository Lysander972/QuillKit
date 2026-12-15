import pino from 'pino'
import type { Logger, DestinationStream } from 'pino'
import { z } from 'zod'
import { Option } from 'effect'
import { FailureGroup } from '@quillkit/host/failures'

/** @anchor frontend-log-destination */
export interface LogDestination {
  trace(message: string): void
  debug(message: string): void
  info(message: string): void
  warn(message: string): void
  error(message: string): void
}

interface LogStage {
  stage: string
  durationMs: number
}

interface LogPerformance {
  durationMs: number
  stages: LogStage[]
}

interface LogCompletion {
  outcome: string
  finishedAt: number
  diagnostics: Option.Option<readonly string[]>
  performance: Option.Option<LogPerformance>
}

interface LogRecord {
  level: string
  component: Option.Option<string>
  module: Option.Option<string>
  msg: Option.Option<string>
  err: Option.Option<string>
  event: Option.Option<string>
  operation: Option.Option<string>
  invocationId: Option.Option<string>
  startedAt: Option.Option<number>
  performance: Option.Option<LogPerformance>
  completion: Option.Option<LogCompletion>
}

interface LogLevelField {
  level: string
}

/** @anchor frontend-log-destination */
export class FrontendLog implements DestinationStream {
  private static readonly optionalText: z.ZodType<Option.Option<string>> = z
    .string()
    .optional()
    .transform(Option.fromUndefinedOr)
  private static readonly performance: z.ZodType<LogPerformance> = z.object({
    durationMs: z.number(),
    stages: z.array(z.object({ stage: z.string(), durationMs: z.number() })),
  })
  private static readonly record: z.ZodType<LogRecord> = z.object({
    level: z.string(),
    component: FrontendLog.optionalText,
    module: FrontendLog.optionalText,
    msg: FrontendLog.optionalText,
    err: FrontendLog.optionalText,
    event: FrontendLog.optionalText,
    operation: FrontendLog.optionalText,
    invocationId: FrontendLog.optionalText,
    startedAt: z.number().optional().transform(Option.fromUndefinedOr),
    performance: FrontendLog.performance.optional().transform(Option.fromUndefinedOr),
    completion: z
      .object({
        outcome: z.string(),
        finishedAt: z.number(),
        diagnostics: z.array(z.string()).optional().transform(Option.fromUndefinedOr),
        performance: FrontendLog.performance.nullish().transform(Option.fromNullishOr),
      })
      .nullish()
      .transform(Option.fromNullishOr),
  })
  public readonly logger: Logger
  private readonly levels: ReadonlyMap<string, (message: string) => void>

  /**
   * @anchor frontend-log-destination
   * @anchor host-shell-logging
   * @anchor logging-statistics-contract
   */
  public constructor(output: LogDestination) {
    this.levels = new Map([
      ['trace', output.trace.bind(output)],
      ['debug', output.debug.bind(output)],
      ['info', output.info.bind(output)],
      ['warn', output.warn.bind(output)],
      ['error', output.error.bind(output)],
      // VS Code 的 LogOutputChannel 以 error 作为最高级别。
      ['fatal', output.error.bind(output)],
    ])
    this.logger = pino(
      {
        base: null,
        level: 'trace',
        timestamp: false,
        formatters: { level: (label: string): LogLevelField => ({ level: label }) },
        serializers: { err: FrontendLog.errorText },
      },
      this,
    )
  }

  /**
   * @anchor frontend-log-destination
   * @anchor host-shell-logging
   * @anchor logging-statistics-contract
   * @passthrough-exempt 实现 pino DestinationStream.write，日志正文交给 LogDestination
   */
  public write(message: string): void {
    const entry: LogRecord = FrontendLog.record.parse(JSON.parse(message))
    // @fallback 非调用事件自身携带性能数据，完成事件优先使用终态性能数据。
    const performance: Option.Option<LogPerformance> = Option.orElse(
      Option.flatMap(
        entry.completion,
        (completion: LogCompletion): Option.Option<LogPerformance> => completion.performance,
      ),
      (): Option.Option<LogPerformance> => entry.performance,
    )
    const stages: readonly string[] = Option.match(performance, {
      onSome: ({ stages }: LogPerformance): string[] =>
        stages.map(
          ({ stage, durationMs }: LogStage): string => stage + '=' + durationMs.toFixed(1) + 'ms',
        ),
      onNone: (): string[] => [],
    })
    const duration: Option.Option<string> = Option.map(
      Option.orElse(
        Option.map(performance, ({ durationMs }: LogPerformance): number => durationMs),
        (): Option.Option<number> =>
          Option.flatMap(entry.completion, ({ finishedAt }: LogCompletion): Option.Option<number> =>
            Option.map(entry.startedAt, (startedAt: number): number => finishedAt - startedAt),
          ),
      ),
      (durationMs: number): string => durationMs.toFixed(1) + 'ms',
    )
    const diagnostics: readonly string[] = Option.match(
      Option.flatMap(
        entry.completion,
        (completion: LogCompletion): Option.Option<readonly string[]> => completion.diagnostics,
      ),
      {
        onSome: (values: readonly string[]): string[] => values.slice(0, 8),
        onNone: (): string[] => [],
      },
    )
    // @fallback 模块标识优先，组件子日志使用组件标识。
    const scope: Option.Option<string> = Option.orElse(
      entry.module,
      (): Option.Option<string> => entry.component,
    )
    const prefix: string = Option.match(scope, {
      onSome: (name: string): string => '[' + name + '] ',
      onNone: (): string => '',
    })
    const body: string = [
      entry.msg,
      entry.event,
      entry.operation,
      entry.invocationId,
      Option.map(entry.completion, ({ outcome }: LogCompletion): string => outcome),
      duration,
      ...stages.map(Option.some),
      entry.err,
      ...diagnostics.map(Option.some),
    ]
      .flatMap(Option.toArray)
      .filter(Boolean)
      .join(' | ')
    const text: string = (prefix + body)
      .replaceAll('\r\n', '\n')
      .replaceAll('\r', '\n')
      .replaceAll('\n', ' ⏎ ')
    const write: (message: string) => void = Option.getOrThrow(
      Option.fromUndefinedOr(this.levels.get(entry.level)),
    )
    write(text)
  }

  /** @external-input-exempt Pino err 序列化器接收应用写入的任意值。 */
  private static errorText(this: void, error: unknown): string {
    if (!(error instanceof Error)) return String(error)
    const messages: Set<string> = new Set()
    const pending: Error[] = [error]
    for (const current of pending) {
      if (messages.has(current.message)) continue
      messages.add(current.message)
      pending.push(...FrontendLog.causes(current))
      if (messages.size === 8) break
    }
    return [...messages].join('；')
  }

  /** @external-input-exempt JavaScript Error.cause 和 AggregateError.errors 接受任意外部值。 */
  private static causes(error: Error): readonly Error[] {
    const causes: Error[] = []
    if (error instanceof AggregateError || error instanceof FailureGroup) {
      const entries: readonly unknown[] = error.errors
      for (const entry of entries) {
        if (entry instanceof Error) causes.push(entry)
      }
    }
    if (error.cause instanceof Error) causes.push(error.cause)
    return causes
  }
}
