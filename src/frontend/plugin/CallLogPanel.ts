import type {} from '@quillkit/host/failures'
import * as vscode from 'vscode'
import { Option } from 'effect'
import type { Logger } from 'pino'
import type { Host } from '@quillkit/host'
import type { InvocationRecord } from '@quillkit/host/invocations'
import { SidebarMessages, CallLogAction } from '../host_client/SidebarMessages.ts'
import type { CallDisplayRecord } from '../host_client/SidebarMessages.ts'
import { FrontendWebview } from './FrontendWebview.ts'
import { FrontendPage } from './FrontendWebview.ts'
import { CallDisplayStatus } from '../host_client/SidebarMessages.ts'
import { InvocationOutcome } from '@quillkit/host/invocations'
import { InvocationSubscription } from './InvocationSubscription.ts'

/** @anchor frontend-logging */
export class CallLogPanel {
  private static readonly displayStatuses: ReadonlyMap<InvocationOutcome, CallDisplayStatus> =
    new Map([
      [InvocationOutcome.Failed, CallDisplayStatus.Failed],
      [InvocationOutcome.Succeeded, CallDisplayStatus.Succeeded],
      [InvocationOutcome.Canceled, CallDisplayStatus.Canceled],
    ])
  private panel: Option.Option<vscode.WebviewPanel> = Option.none()
  private host: Option.Option<Host> = Option.none()
  private readonly subscription: InvocationSubscription
  private clearedAt: number = 0
  private ready: boolean = false

  public constructor(
    private readonly context: vscode.ExtensionContext,
    logger: Logger,
  ) {
    this.subscription = new InvocationSubscription(logger, '读取调用记录失败')
  }

  /**
   * @anchor frontend-logging
   * @external-input-exempt 调用记录面板在消息入口用请求 schema 校验 Webview 数据。
   */
  public open(): void {
    if (Option.isSome(this.panel)) {
      this.panel.value.reveal()
      return
    }
    const panel: vscode.WebviewPanel = vscode.window.createWebviewPanel(
      'quillkit.callLog',
      'QuillKit 调用记录',
      vscode.ViewColumn.Active,
    )
    this.panel = Option.some(panel)
    const messages: vscode.Disposable = panel.webview.onDidReceiveMessage(
      (message: unknown): void => {
        const request: ReturnType<typeof SidebarMessages.callLogRequestSchema.safeParse> =
          SidebarMessages.callLogRequestSchema.safeParse(message)
        if (!request.success) return
        if (request.data.action === CallLogAction.Ready) {
          this.ready = true
          this.subscription.stop()
          this.startCalls()
        } else {
          this.clearedAt = Date.now()
          void this.publishCalls([])
        }
      },
    )
    const disposal: vscode.Disposable = panel.onDidDispose((): void => {
      this.ready = false
      this.subscription.stop()
      this.panel = Option.none()
      messages.dispose()
      disposal.dispose()
    })
    FrontendWebview.mount(this.context, panel.webview, FrontendPage.Calls)
  }

  /** @anchor frontend-logging */
  public setHost(host: Option.Option<Host>): void {
    this.subscription.stop()
    this.host = host
    this.clearedAt = 0
    if (Option.isNone(host)) void this.publishCalls([])
    else this.startCalls()
  }

  public dispose(): void {
    Option.getOrUndefined(this.panel)?.dispose()
  }

  /** @anchor frontend-logging */
  private startCalls(): void {
    if (!this.ready || Option.isNone(this.host)) return
    const host: Host = this.host.value
    this.subscription.start(
      /**
       * @anchor frontend-logging
       * @throws {import('@quillkit/host/failures').Failure<"host", {}>} Host 已关闭。
       */
      (): ReturnType<Host['invocationChanges']> => host.invocationChanges(),
      (records: readonly InvocationRecord[]): Promise<void> =>
        this.publishCalls(
          records
            .filter(
              (record: (typeof records)[number]): boolean => record.startedAt > this.clearedAt,
            )
            .reverse()
            .map((record: (typeof records)[number]): CallDisplayRecord => {
              const completion: typeof record.completion = record.completion
              const performance: CallDisplayRecord['performance'] =
                SidebarMessages.performanceSchema.parse(
                  Option.isSome(completion) ? Option.getOrNull(completion.value.performance) : null,
                )
              return {
                id: record.invocationId,
                startedAt: record.startedAt,
                tool: record.operation,
                durationMs: performance === null ? null : performance.durationMs,
                performance,
                status: Option.isSome(completion)
                  ? Option.getOrThrow(
                      Option.fromUndefinedOr(
                        CallLogPanel.displayStatuses.get(completion.value.outcome),
                      ),
                    )
                  : CallDisplayStatus.Running,
                patch: Option.getOrNull(record.patch),
                diagnostics: Option.isSome(completion) ? completion.value.diagnostics : [],
                summary: SidebarMessages.summarySchema.parse(
                  Option.getOrNull(
                    Option.flatMap(
                      completion,
                      (value: Option.Option.Value<typeof completion>): typeof value.summary =>
                        value.summary,
                    ),
                  ),
                ),
              }
            }),
        ),
    )
  }

  private async publishCalls(records: readonly CallDisplayRecord[]): Promise<void> {
    if (Option.isSome(this.panel))
      await this.panel.value.webview.postMessage({ kind: 'calls', payload: records })
  }
}
