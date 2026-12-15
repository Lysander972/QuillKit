import { Component } from 'react'
import type { ReactNode } from 'react'
import { Option } from 'effect'
import type {
  SidebarRequest,
  SidebarSession,
  SidebarStartupStage,
  SidebarState,
  SidebarTool,
  ToolGroup,
  ToolStatistics,
} from '../host_client/SidebarMessages.ts'
import { SetupTargets } from '../host_client/SetupTargets.ts'
import { type SetupCard, SetupCardId, SetupStatus } from '../host_client/SetupTargets.ts'
import type { SidebarConnection } from '../host_client/BrowserHostBridge.ts'
import { VersionStatus, SidebarAction } from '../host_client/SidebarMessages.ts'
import workspaceIcon from '../../../res/frontend/icons/workspace-folder.svg'
import piIcon from '../../../res/frontend/icons/pi.svg'
import claudeIcon from '../../../res/frontend/icons/claude.svg'
import codexIcon from '../../../res/frontend/icons/codex.png'
import cursorIcon from '../../../res/frontend/icons/cursor.svg'

/** @anchor frontend-readonly-surface */
export interface SidebarProps {
  readonly bridge: SidebarConnection
}

/** @anchor frontend-readonly-surface */
export interface SidebarViewState {
  readonly status: SidebarState
}

/** @anchor frontend-readonly-surface */
export class Sidebar extends Component<SidebarProps, SidebarViewState> {
  private static readonly icons: ReadonlyMap<SetupCardId, string> = new Map([
    [SetupCardId.WorkspaceFiles, workspaceIcon],
    [SetupCardId.Pi, piIcon],
    [SetupCardId.ClaudeCode, claudeIcon],
    [SetupCardId.Codex, codexIcon],
    [SetupCardId.Cursor, cursorIcon],
  ])
  private static readonly labels: ReadonlyMap<SetupStatus, string> = new Map([
    // jscpd:ignore-start — 配置状态标签是前端展示数据。
    [SetupStatus.Checking, '等待检测'],
    [SetupStatus.Pending, '需要写入'],
    [SetupStatus.Ready, '已就绪'],
    [SetupStatus.Blocked, '当前不可用'],
    [SetupStatus.Applying, '配置中…'],
    // jscpd:ignore-end
  ])
  private static readonly percentage: Intl.NumberFormat = new Intl.NumberFormat('zh-CN', {
    style: 'percent',
    maximumFractionDigits: 1,
  })
  public override readonly state: SidebarViewState = {
    status: {
      starting: true,
      status: '正在连接插件…',
      startupStages: [],
      endpoint: '',
      version: '',
      error: '',
      tools: [],
      toolStatistics: [],
      targets: SetupTargets.cards,
      sessions: [],
      update: { status: VersionStatus.Idle, label: '' },
    },
  }
  private unsubscribe: Option.Option<() => void> = Option.none()

  /** @anchor frontend-readonly-surface */
  public override componentDidMount(): void {
    this.unsubscribe = Option.some(
      this.props.bridge.subscribe((status: SidebarState): void => {
        this.setState({ status })
      }),
    )
    this.send(SidebarAction.Ready)
  }

  /** @anchor frontend-readonly-surface */
  public override componentWillUnmount(): void {
    Option.getOrThrow(this.unsubscribe)()
  }

  private send(action: SidebarRequest['action']): void {
    this.props.bridge.send({ action, target: Option.none() })
  }

  /** @anchor frontend-readonly-surface */
  public override render(): ReactNode {
    const { status }: SidebarViewState = this.state
    const statistics: ReadonlyMap<string, ToolStatistics> = new Map(
      status.toolStatistics.map((entry: ToolStatistics): readonly [string, ToolStatistics] => [
        entry.name,
        entry,
      ]),
    )
    return (
      <main className="tk-page tk-sidebar">
        <section className="tk-config">
          <h2>配置指引</h2>
          <div className="tk-config-top">
            <div className="tk-config-card">
              <strong>MCP HTTP 地址</strong>
              <code className="tk-endpoint">{status.endpoint === '' ? '—' : status.endpoint}</code>
            </div>
            <div className="tk-config-card tk-version">
              <div>
                <strong>插件版本</strong>
                <div className="tk-version-meta">
                  {status.version}{' '}
                  {status.update.label !== '' && <span role="status">{status.update.label}</span>}
                </div>
              </div>
              <button
                type="button"
                disabled={status.update.status === VersionStatus.Checking}
                onClick={(): void => {
                  this.send(
                    status.update.status === VersionStatus.Available
                      ? SidebarAction.VersionOpen
                      : SidebarAction.Version,
                  )
                }}
              >
                {status.update.status === VersionStatus.Available ? '查看新版' : '检查更新'}
              </button>
            </div>
          </div>
          <h3>一键配置</h3>
          <div className="tk-targets">
            {status.targets.map((target: SetupCard): ReactNode => (
              <button
                type="button"
                key={target.id}
                className="tk-setup-card"
                data-status={target.status}
                disabled={!target.canApply}
                title={target.detail}
                onClick={(): void => {
                  this.props.bridge.send({
                    action: SidebarAction.Configure,
                    target: Option.some(target.id),
                  })
                }}
              >
                <span className="tk-setup-icon">
                  <img
                    src={Option.getOrThrow(Option.fromUndefinedOr(Sidebar.icons.get(target.id)))}
                    alt=""
                  />
                </span>
                <span>{target.title}</span>
                <span className="tk-setup-status">
                  {Option.getOrThrow(Option.fromUndefinedOr(Sidebar.labels.get(target.status)))}
                </span>
              </button>
            ))}
          </div>
        </section>
        <div className="tk-status" role="status" data-starting={status.starting}>
          {status.status}
        </div>
        {status.startupStages.length > 0 && (
          <details className="tk-startup" open={status.starting}>
            <summary>启动阶段</summary>
            <ol>
              {status.startupStages.map((stage: SidebarStartupStage, index: number): ReactNode => (
                <li key={stage.label}>
                  <div>
                    <span>{stage.label}</span>
                    <time dateTime={'PT' + String(stage.elapsedMs / 1000) + 'S'}>
                      {stage.elapsedMs < 1000
                        ? String(Math.round(stage.elapsedMs)) + ' ms'
                        : (stage.elapsedMs / 1000).toFixed(1) + ' s'}
                    </time>
                  </div>
                  {stage.progress !== null && (
                    <div>
                      {status.starting && index === status.startupStages.length - 1 && (
                        <progress
                          aria-label={stage.label}
                          value={stage.progress.completed}
                          max={stage.progress.total}
                        />
                      )}
                      <span>
                        {stage.progress.completed} / {stage.progress.total}
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </details>
        )}
        {status.error !== '' && (
          <p className="tk-error" role="alert">
            {status.error}
          </p>
        )}
        <details className="tk-session">
          <summary>近期活跃会话 ({status.sessions.length})</summary>
          {status.sessions.length === 0 ? (
            <p className="tk-empty">暂无会话</p>
          ) : (
            <ul>
              {status.sessions.map((session: SidebarSession): ReactNode => (
                <li key={session.id}>
                  <strong>
                    {session.name} {session.version}
                  </strong>
                  <time dateTime={new Date(session.activeAt).toISOString()}>
                    {new Date(session.activeAt).toLocaleTimeString()}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </details>
        {status.tools.length > 0 && (
          <section className="tk-tools" aria-label="工具">
            <h2>工具</h2>
            {status.tools.map((group: ToolGroup): ReactNode => (
              <details key={group.title} className="tk-tool-group" open>
                <summary>
                  {group.title} <span>{group.tools.length}</span>
                </summary>
                <ul>
                  {group.tools.map((tool: SidebarTool): ReactNode => {
                    const stats: Option.Option<ToolStatistics> = Option.fromUndefinedOr(
                      statistics.get(tool.name),
                    )
                    const calls: number = Option.isSome(stats) ? stats.value.calls : 0
                    const latency: ToolStatistics['latency'] = Option.isSome(stats)
                      ? stats.value.latency
                      : null
                    const rate: string =
                      Option.isSome(stats) && stats.value.successRate !== null
                        ? Sidebar.percentage.format(stats.value.successRate)
                        : '—'
                    return (
                      <li key={tool.name}>
                        <details className="tk-tool">
                          <summary>
                            <code>{tool.name}</code>
                            <span>
                              调用 {calls} 次 · 成功率 {rate}
                              {latency !== null && ' · P95 ' + latency.p95Ms.toFixed(1) + ' ms'}
                            </span>
                          </summary>
                          <div className="tk-tool-body">
                            {tool.title !== tool.name && <strong>{tool.title}</strong>}
                            {tool.description !== '' && <p>{tool.description}</p>}
                            {latency !== null && (
                              <p>
                                近 500 次调用中的 {latency.count} 个样本 · P50{' '}
                                {latency.p50Ms.toFixed(1)} ms · 最大 {latency.maxMs.toFixed(1)} ms ·
                                Canvas 缓存命中 {latency.canvasCacheHit} 次 · 未命中{' '}
                                {latency.canvasCacheMiss} 次 · 写入 {latency.writtenBytes} 字节 ·
                                声明 {latency.viewCount} 个视图，计算 {latency.computedViewCount}{' '}
                                个产物
                              </p>
                            )}
                            <h3>输入 Schema</h3>
                            <pre>
                              <code>{tool.inputSchema}</code>
                            </pre>
                            {tool.outputSchema !== '' && (
                              <>
                                <h3>输出 Schema</h3>
                                <pre>
                                  <code>{tool.outputSchema}</code>
                                </pre>
                              </>
                            )}
                          </div>
                        </details>
                      </li>
                    )
                  })}
                </ul>
              </details>
            ))}
          </section>
        )}
      </main>
    )
  }
}
