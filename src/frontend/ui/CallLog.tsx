import { Component } from 'react'
import type { ReactNode } from 'react'
import { Option } from 'effect'
import { type CallDisplayRecord, CallDisplayStatus } from '../host_client/SidebarMessages.ts'
import type { CallLogConnection } from '../host_client/BrowserHostBridge.ts'
import { diffLines } from 'diff'
import type { Change } from 'diff'
import { CallLogAction } from '../host_client/SidebarMessages.ts'

interface CallLogProps {
  readonly connection: CallLogConnection
}

interface CallLogState {
  readonly calls: readonly CallDisplayRecord[]
}

/** @anchor frontend-logging */
export class CallLog extends Component<CallLogProps, CallLogState> {
  public override readonly state: CallLogState = { calls: [] }
  private unsubscribe: Option.Option<() => void> = Option.none()
  private readonly connection: CallLogConnection

  public constructor(props: CallLogProps) {
    super(props)
    this.connection = props.connection
  }

  public override componentDidMount(): void {
    this.unsubscribe = Option.some(
      this.connection.subscribe((calls: readonly CallDisplayRecord[]): void => {
        this.setState({ calls })
      }),
    )
    this.connection.send(CallLogAction.Ready)
  }

  public override componentWillUnmount(): void {
    Option.getOrThrow(this.unsubscribe)()
  }

  public override render(): ReactNode {
    const { calls }: CallLogState = this.state
    return (
      <main className="tk-page tk-call-log" aria-label="调用记录">
        <header className="tk-call-header">
          <h2>调用记录</h2>
          <button
            type="button"
            onClick={(): void => {
              this.connection.send(CallLogAction.Clear)
            }}
            disabled={calls.length === 0}
          >
            清空
          </button>
        </header>
        {calls.length === 0 ? (
          <p className="tk-empty">暂无调用记录</p>
        ) : (
          calls.map((record: CallDisplayRecord): ReactNode => (
            <CallDetails key={record.id} record={record} />
          ))
        )}
      </main>
    )
  }
}

/** @anchor frontend-logging */
interface CallDetailsProps {
  readonly record: CallDisplayRecord
}

/** @anchor frontend-logging */
interface CallDetailsState {
  readonly expanded: boolean
}

/** @anchor frontend-logging */
class CallDetails extends Component<CallDetailsProps, CallDetailsState> {
  declare private readonly nominal: never
  private static readonly labels: ReadonlyMap<CallDisplayStatus, string> = new Map([
    [CallDisplayStatus.Succeeded, '成功'],
    [CallDisplayStatus.Failed, '失败'],
    [CallDisplayStatus.Canceled, '已取消'],
    [CallDisplayStatus.Running, '进行中'],
  ])
  public override readonly state: CallDetailsState = { expanded: false }

  private static renderPatch(patch: NonNullable<CallDisplayRecord['patch']>): ReactNode {
    return (
      <section aria-label="差异" className="tk-call-patch">
        <div className="tk-call-patch-meta">
          <code>{patch.viewRelativePath}</code>
        </div>
        {patch.edits.map((edit: (typeof patch.edits)[number], index: number): ReactNode => (
          <div className="tk-call-diff" key={index}>
            <div className="tk-call-diff-title">
              Edit {index + 1} {edit.replaceAll && <span>replaceAll</span>}
            </div>
            {diffLines(edit.oldText, edit.newText).map(
              (change: Change, part: number): ReactNode => {
                const kind: string = change.added ? 'add' : change.removed ? 'remove' : 'context'
                const lines: string[] = change.value.split('\n')
                if (change.value.endsWith('\n')) lines.pop()
                return lines.map((line: string, offset: number): ReactNode => (
                  <div
                    className="tk-call-diff-line"
                    data-kind={kind}
                    key={String(part) + ':' + String(offset)}
                  >
                    <span>{change.added ? '+' : change.removed ? '-' : ' '}</span>
                    <code>{line}</code>
                  </div>
                ))
              },
            )}
          </div>
        ))}
      </section>
    )
  }

  /** @anchor frontend-logging */
  public override render(): ReactNode {
    const record: CallDisplayRecord = this.props.record
    const summary: CallDisplayRecord['summary'] = record.summary
    const result: string = JSON.stringify(
      {
        status: record.status,
        summary,
        diagnostics: record.diagnostics,
        performance: record.performance,
      },
      null,
      2,
    )
    const started: Date = new Date(record.startedAt)
    const headline: string =
      record.diagnostics.length > 0
        ? record.diagnostics.join(' · ')
        : summary === null
          ? ''
          : summary.kind === 'asset'
            ? summary.taskId + ' · ' + summary.status
            : summary.relativePaths.join('、')
    return (
      <details
        className="tk-call"
        data-component="call-details"
        data-status={record.status}
        onToggle={(event: React.ToggleEvent<HTMLDetailsElement>): void => {
          this.setState({ expanded: event.currentTarget.open })
        }}
      >
        <summary className="tk-call-heading">
          <time className="tk-call-time" dateTime={started.toISOString()}>
            {started.toLocaleTimeString()}
          </time>
          <code className="tk-call-tool">{record.tool}</code>
          <span className="tk-call-status">
            {Option.getOrThrow(Option.fromUndefinedOr(CallDetails.labels.get(record.status)))}
          </span>
          {record.durationMs !== null && (
            <span className="tk-call-duration">{record.durationMs.toFixed(1)} ms</span>
          )}
          {headline !== '' && <span className="tk-call-summary">{headline}</span>}
        </summary>
        <button
          className="tk-call-copy"
          type="button"
          title="复制调用记录"
          onClick={(): void => {
            void navigator.clipboard.writeText(result)
          }}
        >
          复制
        </button>
        {this.state.expanded && (
          <div className="tk-call-body">
            {record.patch !== null && CallDetails.renderPatch(record.patch)}
            <div className="tk-call-detail-title">
              {record.status === CallDisplayStatus.Failed ? '错误' : '结果'}
            </div>
            <pre>
              <code>{result}</code>
            </pre>
          </div>
        )}
      </details>
    )
  }
}
