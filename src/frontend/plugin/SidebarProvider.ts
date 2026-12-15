import { Failure } from '@quillkit/host/failures'
import * as vscode from 'vscode'
import { Option } from 'effect'
import { StartupPhase, type StartupReport } from '@quillkit/host/startup'
import type { ViewProgress } from '@quillkit/host/views'
import type { Host } from '@quillkit/host'
import type { InvocationStatistics } from '@quillkit/host/invocations'
import { z } from 'zod'
import { gt, valid } from 'semver'
import type { Logger } from 'pino'
import { SidebarMessages, SidebarAction } from '../host_client/SidebarMessages.ts'
import type {
  SidebarRequest,
  SidebarSession,
  SidebarStartupStage,
  SidebarState,
  ToolGroup,
  ToolStatistics,
} from '../host_client/SidebarMessages.ts'
import { type SetupCard, SetupCardId } from '../host_client/SetupTargets.ts'
import { SetupTargets } from '../host_client/SetupTargets.ts'
import type { OneClickSetup } from '../host/OneClickSetup.ts'
import type { VsCodeHost } from './VsCodeHost.ts'
import type { WorkspaceStatus } from '@quillkit/host/workspace'
import { FrontendWebview } from './FrontendWebview.ts'
import { VersionStatus } from '../host_client/SidebarMessages.ts'
import { FrontendPage } from './FrontendWebview.ts'
import { SetupStatus } from '../host_client/SetupTargets.ts'
import { InvocationSubscription } from './InvocationSubscription.ts'

/** @anchor frontend-sidebar-bridge */
interface ReleaseInfo {
  readonly tag_name: string
  readonly html_url: string
}

/** @anchor frontend-sidebar-bridge */
interface ManifestInfo {
  readonly version: string
}

/** @anchor frontend-sidebar-bridge */
export class SidebarProvider implements vscode.WebviewViewProvider, StartupReport {
  private static readonly phases: ReadonlyMap<StartupPhase, string> = new Map([
    // jscpd:ignore-start — 各启动阶段只有一条独立的进度文案。
    [StartupPhase.Checking, '正在检查工程设置…'],
    [StartupPhase.Configuration, '正在读取插件配置…'],
    [StartupPhase.Loading, '正在加载 Host 模块…'],
    [StartupPhase.Resources, '正在加载插件资源…'],
    [StartupPhase.Scan, '正在扫描工程…'],
    [StartupPhase.Assets, '正在启动资产服务…'],
    [StartupPhase.Views, '正在生成工程视图…'],
    [StartupPhase.ViewDelivery, '正在发布工程视图…'],
    [StartupPhase.Mcp, '正在启动 MCP…'],
    [StartupPhase.Language, '正在启动语言服务…'],
    [StartupPhase.Sidebar, '正在读取工程与工具信息…'],
    [StartupPhase.Setup, '正在检测一键配置…'],
    [StartupPhase.Stopping, '正在关闭 Host…'],
    // jscpd:ignore-end
  ])
  private startupTimer: Option.Option<ReturnType<typeof setInterval>> = Option.none()
  private stageStartedAt: number = 0
  private view: Option.Option<vscode.WebviewView> = Option.none()
  private sessionObserver: Option.Option<() => void> = Option.none()
  private readonly statisticsObserver: InvocationSubscription
  private session: Option.Option<VsCodeHost> = Option.none()
  private setup: Option.Option<OneClickSetup> = Option.none()
  private setupTimer: Option.Option<ReturnType<typeof setInterval>> = Option.none()
  private configuring: boolean = false
  private cardRefresh: number = 0
  private release: Option.Option<vscode.Uri> = Option.none()
  private state: SidebarState

  /** @anchor frontend-sidebar-bridge */
  public constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly logger: Logger,
  ) {
    this.statisticsObserver = new InvocationSubscription(logger, '读取工具统计失败')
    const manifestSchema: z.ZodType<ManifestInfo> = z.object({ version: z.string() })
    this.state = {
      starting: false,
      status: '',
      startupStages: [],
      endpoint: '',
      version: manifestSchema.parse(context.extension.packageJSON).version,
      error: '',
      tools: [],
      toolStatistics: [],
      targets: SetupTargets.cards,
      sessions: [],
      update: { status: VersionStatus.Idle, label: '' },
    }
  }

  /**
   * @anchor frontend-sidebar-bridge
   * @external-input-exempt VS Code Webview 消息转给请求 schema 校验。
   */
  public resolveWebviewView(view: vscode.WebviewView): void {
    const webview: vscode.Webview = view.webview
    this.view = Option.some(view)
    const listener: vscode.Disposable = webview.onDidReceiveMessage((message: unknown): void => {
      void (async (): Promise<void> => {
        try {
          await this.receive(message)
        } catch (cause: unknown) {
          if (cause instanceof Error) {
            this.logger.error({ err: cause }, '前端交互失败')
            this.state = {
              ...this.state,
              error: cause.message,
            }
            void this.publish()
          } else {
            throw cause
          }
        }
      })()
    })
    const visibility: vscode.Disposable = view.onDidChangeVisibility((): void => {
      if (view.visible) void this.publish()
    })
    const lifecycle: vscode.Disposable = view.onDidDispose((): void => {
      listener.dispose()
      visibility.dispose()
      lifecycle.dispose()
      this.view = Option.none()
    })
    FrontendWebview.mount(this.context, webview, FrontendPage.Sidebar)
  }

  /** @anchor frontend-sidebar-bridge */
  public dispose(): void {
    this.stopSessions()
    this.statisticsObserver.stop()
    this.stopStartupTimer()
    if (Option.isSome(this.setupTimer)) clearInterval(this.setupTimer.value)
    this.setupTimer = Option.none()
    this.view = Option.none()
  }

  /** @anchor frontend-sidebar-bridge */
  public beginStartup(phase: StartupPhase): void {
    this.stopSessions()
    this.statisticsObserver.stop()
    this.session = Option.none()
    this.setup = Option.none()
    this.state = {
      ...this.state,
      starting: true,
      startupStages: [],
      targets: SetupTargets.cards,
      endpoint: '',
      tools: [],
      toolStatistics: [],
      sessions: [],
      error: '',
    }
    this.phase(phase)
    this.startupTimer = Option.some(
      setInterval((): void => {
        if (Option.exists(this.view, (view: vscode.WebviewView): boolean => view.visible))
          void this.publish()
      }, 250),
    )
  }

  /** @anchor frontend-sidebar-bridge */
  public phase(phase: StartupPhase): void {
    const now: number = performance.now()
    const label: string = Option.getOrThrow(
      Option.fromUndefinedOr(SidebarProvider.phases.get(phase)),
    )
    this.state = {
      ...this.state,
      startupStages: [...this.timedStages(now), { label, elapsedMs: 0, progress: null }],
      status: label,
    }
    this.stageStartedAt = now
    this.logger.info({ phase }, label)
    void this.publish()
  }

  public viewProgress(progress: ViewProgress): void {
    const stages: readonly SidebarStartupStage[] = this.state.startupStages
    const active: SidebarStartupStage = Option.getOrThrow(Option.fromUndefinedOr(stages.at(-1)))
    this.state = {
      ...this.state,
      startupStages: [...stages.slice(0, -1), { ...active, progress }],
    }
    void this.publish()
  }

  public unavailable(status: string, error: string): void {
    this.stopSessions()
    this.statisticsObserver.stop()
    this.session = Option.none()
    this.setup = Option.none()
    this.state = {
      ...this.state,
      endpoint: '',
      error,
      targets: SetupTargets.cards.map((card: SetupCard): SetupCard => ({
        ...card,
        status: SetupStatus.Blocked,
        detail: status,
      })),
      tools: [],
      toolStatistics: [],
      sessions: [],
    }
    this.finishStartup(status)
  }

  public mcpReady(endpoint: URL): void {
    this.state = { ...this.state, endpoint: endpoint.toString() }
    void this.publish()
  }

  private finishStartup(status: string): void {
    this.stopStartupTimer()
    this.state = {
      ...this.state,
      startupStages: this.timedStages(performance.now()),
      starting: false,
      status,
    }
    void this.publish()
  }

  private timedStages(now: number): readonly SidebarStartupStage[] {
    const stages: readonly SidebarStartupStage[] = this.state.startupStages
    const active: Option.Option<SidebarStartupStage> = Option.fromUndefinedOr(stages.at(-1))
    return this.state.starting && Option.isSome(active)
      ? [...stages.slice(0, -1), { ...active.value, elapsedMs: now - this.stageStartedAt }]
      : stages
  }

  private stopStartupTimer(): void {
    if (Option.isSome(this.startupTimer)) clearInterval(this.startupTimer.value)
    this.startupTimer = Option.none()
  }

  /**
   * @anchor frontend-sidebar-bridge
   * @throws {Failure<string, object>} Host 已关闭。
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  public async connected(session: VsCodeHost, setup: OneClickSetup): Promise<void> {
    this.phase(StartupPhase.Sidebar)
    const { McpToolCatalog }: typeof import('../host/mcpToolCatalog.ts') =
      await import('../host/mcpToolCatalog.ts')
    const [workspace, tools]: [WorkspaceStatus, readonly ToolGroup[]] = await Promise.all([
      session.component.readWorkspaceStatus(new AbortController().signal),
      McpToolCatalog.groups(session.host),
    ])
    this.session = Option.some(session)
    this.state = {
      ...this.state,
      tools,
    }
    this.startSessions()
    this.startStatistics()
    this.phase(StartupPhase.Setup)
    this.setup = Option.some(setup)
    await this.refreshCards()
    this.finishStartup('MCP 已就绪 · ' + workspace.settings.name)
  }

  /**
   * @anchor frontend-sidebar-bridge
   * @external-input-exempt Webview 消息在此处用 SidebarRequest schema 校验。
   * @throws {Failure<string, object>} 配置规划或写入失败。
   */
  private async receive(message: unknown): Promise<void> {
    const request: SidebarRequest = SidebarMessages.requestSchema.parse(message)
    switch (request.action) {
      case SidebarAction.Ready:
        this.startSessions()
        this.startStatistics()
        if (Option.isNone(this.setupTimer)) {
          this.setupTimer = Option.some(
            setInterval((): void => {
              if (
                Option.isSome(this.view) &&
                this.view.value.visible &&
                !this.state.starting &&
                !this.configuring
              )
                void this.refreshCards()
                  .then((changed: boolean): Promise<void> | void => {
                    if (changed) return this.publish()
                  })
                  .catch((error: unknown): void => {
                    this.logger.error({ err: error }, '刷新配置状态失败')
                  })
            }, 2000),
          )
        }
        await this.publish()
        if (this.state.update.status === VersionStatus.Idle) await this.versionCheck()
        break
      case SidebarAction.Configure:
        await this.configure(Option.getOrThrow(request.target))
        break
      case SidebarAction.Version:
        await this.versionCheck()
        break
      case SidebarAction.VersionOpen:
        await vscode.env.openExternal(Option.getOrThrow(this.release))
        break
    }
  }

  private startSessions(): void {
    if (
      Option.isNone(this.view) ||
      Option.isNone(this.session) ||
      Option.isSome(this.sessionObserver)
    )
      return
    this.sessionObserver = Option.some(
      this.session.value.mcp.observeSessions((sessions: readonly SidebarSession[]): void => {
        this.state = { ...this.state, sessions }
        void this.publish()
      }),
    )
  }

  private stopSessions(): void {
    if (Option.isSome(this.sessionObserver)) this.sessionObserver.value()
    this.sessionObserver = Option.none()
  }

  private startStatistics(): void {
    if (Option.isNone(this.view) || Option.isNone(this.session)) return
    const host: Host = this.session.value.host
    this.statisticsObserver.start(
      /**
       * @anchor frontend-sidebar-bridge
       * @throws {Failure<"host", {}>} Host 已关闭。
       */
      (): ReturnType<Host['invocationStatisticsChanges']> => host.invocationStatisticsChanges(),
      (statistics: readonly InvocationStatistics[]): Promise<void> => {
        this.state = {
          ...this.state,
          toolStatistics: statistics.map((entry: (typeof statistics)[number]): ToolStatistics => ({
            name: entry.operation,
            calls: entry.started,
            successRate: Option.getOrNull(entry.successRate),
            latency: Option.getOrNull(entry.latency),
          })),
        }
        return this.publish()
      },
    )
  }

  /** @anchor frontend-sidebar-bridge */
  private async publish(): Promise<void> {
    if (Option.isSome(this.view)) {
      const state: SidebarState = {
        ...this.state,
        startupStages: this.timedStages(performance.now()),
      }
      await this.view.value.webview.postMessage({ kind: 'state', payload: state })
    }
  }

  /**
   * @anchor frontend-sidebar-bridge
   * @throws {Failure<string, object>} 配置规划或写入失败。
   */
  private async configure(id: SetupCardId): Promise<void> {
    const setup: Option.Option<OneClickSetup> = this.setup
    if (Option.isNone(setup) || this.configuring) return
    if (!this.state.targets.some((card: SetupCard): boolean => card.id === id && card.canApply))
      return
    this.configuring = true
    const endpoint: string = this.state.endpoint
    this.state = {
      ...this.state,
      targets: this.state.targets.map((card: SetupCard): SetupCard =>
        card.id === id
          ? { ...card, status: SetupStatus.Applying, canApply: false }
          : { ...card, canApply: false },
      ),
    }
    try {
      await this.publish()
      await setup.value.applyCard(id, endpoint)
      this.state = { ...this.state, error: '' }
    } finally {
      this.configuring = false
      await this.refreshCards()
      await this.publish()
    }
  }

  private async refreshCards(): Promise<boolean> {
    const setup: Option.Option<OneClickSetup> = this.setup
    if (Option.isNone(setup)) return false
    const refresh: number = ++this.cardRefresh
    const targets: readonly SetupCard[] = await setup.value.inspect(this.state.endpoint)
    if (setup !== this.setup || this.configuring || refresh !== this.cardRefresh) return false
    if (JSON.stringify(targets) === JSON.stringify(this.state.targets)) return false
    this.state = { ...this.state, targets }
    return true
  }

  /** @anchor frontend-sidebar-bridge */
  private async versionCheck(): Promise<void> {
    if (this.state.update.status === VersionStatus.Checking) return
    this.state = { ...this.state, update: { status: VersionStatus.Checking, label: '检查中…' } }
    await this.publish()
    try {
      const schema: z.ZodType<ReleaseInfo> = z.object({ tag_name: z.string(), html_url: z.url() })
      const response: Response = await fetch(
        'https://api.github.com/repos/Lysander972/QuillKit/releases/latest',
        { signal: AbortSignal.timeout(5000) },
      )
      if (!response.ok)
        throw new Failure('sidebar-provider', '版本查询 HTTP ' + String(response.status), {
          status: response.status,
        })
      const release: ReleaseInfo = schema.parse(await response.json())
      const version: string = Option.getOrThrow(Option.fromNullishOr(valid(release.tag_name)))
      const available: boolean = gt(version, this.state.version)
      this.release = available ? Option.some(vscode.Uri.parse(release.html_url)) : Option.none()
      this.state = {
        ...this.state,
        update: available
          ? { status: VersionStatus.Available, label: '新版 ' + version }
          : { status: VersionStatus.Current, label: '已是最新' },
      }
    } catch (error: unknown) {
      if (error instanceof Error) {
        this.logger.warn({ err: error }, '版本检查失败')
        this.state = { ...this.state, update: { status: VersionStatus.Failed, label: '检查失败' } }
      } else {
        throw error
      }
    }
    await this.publish()
  }
}
