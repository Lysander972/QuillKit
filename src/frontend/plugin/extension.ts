import { Failure } from '@quillkit/host/failures'
import * as vscode from 'vscode'
import type { LanguageClient } from '../language/LanguageClient.ts'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { Option } from 'effect'
import { AssetWorkflowSettings, type AssetGenerationConfig } from '@quillkit/host/config/assets'
import { ProjectRoot } from '@quillkit/host/project-root'
import type { AssetProvider } from '@quillkit/host/generation-contracts'
import type { Logger } from 'pino'
import { FrontendLog } from './FrontendLog.ts'
import type { VsCodeHost } from './VsCodeHost.ts'
import { VsCodeConfigSource } from './VsCodeConfigSource.ts'
import { SidebarProvider } from './SidebarProvider.ts'
import { CallLogPanel } from './CallLogPanel.ts'
import { CanvasPreviewProvider } from './CanvasPreview.ts'
import { OneClickSetup } from '../host/OneClickSetup.ts'
import type { QuillKitConfig } from '@quillkit/host/config'
import { WorkspacePathBoundary } from '../host/workspacePath.ts'
import { StartupPhase } from '@quillkit/host/startup'

/** @anchor vscode-host-bootstrap */
export class ExtensionLifecycle {
  private static active: Option.Option<ExtensionLifecycle> = Option.none()
  private session: Option.Option<VsCodeHost> = Option.none()
  private language: Option.Option<LanguageClient> = Option.none()
  private pending: Option.Option<Promise<void>> = Option.none()
  private readonly sidebar: SidebarProvider
  private readonly callLog: CallLogPanel
  private readonly logger: Logger

  private constructor(
    private readonly context: vscode.ExtensionContext,
    logger: Logger,
  ) {
    this.logger = logger
    this.sidebar = new SidebarProvider(context, this.logger)
    this.callLog = new CallLogPanel(context, this.logger)
  }

  /**
   * @anchor vscode-host-bootstrap
   * @anchor host-shell-logging
   */
  public static activate(context: vscode.ExtensionContext): void {
    const output: vscode.LogOutputChannel = vscode.window.createOutputChannel('QuillKit', {
      log: true,
    })
    const lifecycle: ExtensionLifecycle = new ExtensionLifecycle(
      context,
      new FrontendLog(output).logger,
    )
    context.subscriptions.push(
      output,
      lifecycle.sidebar,
      lifecycle.callLog,
      vscode.window.registerWebviewViewProvider('quillkit.mcpLog', lifecycle.sidebar, {
        webviewOptions: { retainContextWhenHidden: true },
      }),
      CanvasPreviewProvider.register(context, lifecycle.requireSession.bind(lifecycle)),
      vscode.commands.registerCommand('quillkit.showCallLog', (): void => {
        lifecycle.callLog.open()
      }),
      vscode.commands.registerCommand('quillkit.showLogs', (): void => {
        output.show(true)
      }),
      vscode.commands.registerCommand('quillkit.restartHost', (): void => {
        lifecycle.start()
      }),
      vscode.commands.registerCommand(
        'quillkit.openCodeRepository',
        /**
         * @anchor vscode-host-bootstrap
         * @throws {Failure<string, object>} 代码仓库视图无效或 Host 已关闭。
         */
        async (): Promise<void> => {
          const editor: Option.Option<vscode.TextEditor> = Option.fromUndefinedOr(
            vscode.window.activeTextEditor,
          )
          if (Option.isNone(editor)) return
          const source: vscode.Uri = editor.value.document.uri
          const workspace: Option.Option<vscode.WorkspaceFolder> = Option.fromUndefinedOr(
            vscode.workspace.getWorkspaceFolder(source),
          )
          if (Option.isNone(workspace)) return
          const paths: WorkspacePathBoundary = new WorkspacePathBoundary(workspace.value.uri.fsPath)
          const sourceRelativePath: string = paths.toRelative(source.fsPath)
          const session: VsCodeHost = await lifecycle.requireSession()
          const location: Awaited<ReturnType<VsCodeHost['host']['readRepositoryLocation']>> =
            await session.host.readRepositoryLocation(
              sourceRelativePath,
              new AbortController().signal,
            )
          const target: vscode.Uri = vscode.Uri.file(paths.resolveFull(location.relativePath))
          await vscode.window.showTextDocument(target, {
            selection: new vscode.Range(location.line, 0, location.line, 0),
          })
        },
      ),
      vscode.commands.registerCommand('quillkit.setComfyCloudKey', async (): Promise<void> => {
        const key: Option.Option<string> = Option.fromUndefinedOr(
          await vscode.window.showInputBox({
            prompt: 'Comfy Cloud API Key',
            password: true,
            ignoreFocusOut: true,
          }),
        )
        if (Option.isNone(key)) return
        if (key.value === '') await context.secrets.delete('quillkit.comfyCloud.apiKey')
        else await context.secrets.store('quillkit.comfyCloud.apiKey', key.value)
      }),
    )
    ExtensionLifecycle.active = Option.some(lifecycle)
    lifecycle.start()
  }

  /** @anchor vscode-host-bootstrap */
  private start(): void {
    if (Option.isSome(this.pending)) return
    void vscode.commands.executeCommand('setContext', 'quillkit.hostStarting', true)
    this.sidebar.beginStartup(
      Option.isSome(this.session) ? StartupPhase.Stopping : StartupPhase.Checking,
    )
    this.pending = Option.some(
      (async (): Promise<void> => {
        try {
          await this.open()
        } catch (cause: unknown) {
          if (cause instanceof Error) {
            this.logger.error({ err: cause }, 'Host 启动失败')
            try {
              await this.close()
            } catch (inner: unknown) {
              if (inner instanceof Error) {
                this.logger.error({ err: inner }, '释放 Host 失败')
              } else {
                throw inner
              }
            }
            this.sidebar.unavailable('Host 启动失败', cause.message)
          } else {
            throw cause
          }
        } finally {
          this.pending = Option.none()
          void vscode.commands.executeCommand('setContext', 'quillkit.hostStarting', false)
        }
      })(),
    )
  }

  /**
   * @anchor vscode-host-bootstrap
   * @throws {Failure<"extension", {}>} QuillKit 只接受单个 CreatAI 工程。
   * @throws {import('@quillkit/host/failures').QuillKitException} 工作区或 Host 打开失败。
   */
  private async open(): Promise<void> {
    await setImmediate()
    if (Option.isSome(this.session)) {
      await this.close()
      this.sidebar.phase(StartupPhase.Checking)
    }
    const folders: readonly vscode.WorkspaceFolder[] = Option.getOrElse(
      Option.fromNullishOr(vscode.workspace.workspaceFolders),
      (): readonly vscode.WorkspaceFolder[] => [],
    )
    if (folders.length > 1) throw new Failure('extension', 'QuillKit 只接受单个 CreatAI 工程', {})
    const workspace: Option.Option<vscode.WorkspaceFolder> = Option.fromNullishOr(folders[0])
    if (Option.isNone(workspace)) {
      this.sidebar.unavailable('请打开包含 setting.json 的 CreatAI 工程', '')
      return
    }
    const workspaceFullPath: string = workspace.value.uri.fsPath
    const initialTree: Awaited<ReturnType<typeof ProjectRoot.validate>> =
      await ProjectRoot.validate(workspaceFullPath)
    if (Option.isNone(initialTree)) {
      this.sidebar.unavailable('请打开包含 setting.json 的 CreatAI 工程', '')
      return
    }
    this.sidebar.phase(StartupPhase.Configuration)
    const workflows: Option.Option<AssetGenerationConfig['workflows']> =
      AssetWorkflowSettings.schema
        .optional()
        .transform(Option.fromUndefinedOr)
        .parse(vscode.workspace.getConfiguration().get('quillkit.assets.comfyCloud.workflows'))
    const config: QuillKitConfig = await new VsCodeConfigSource(
      vscode.workspace.getConfiguration(),
    ).read()
    this.sidebar.phase(StartupPhase.Loading)
    const [{ VsCodeHostStartup }, { ComfyExecution }]: [
      typeof import('./VsCodeHost.ts'),
      typeof import('@quillkit/host/comfy'),
    ] = await Promise.all([import('./VsCodeHost.ts'), import('@quillkit/host/comfy')])
    const assets: Option.Option<AssetProvider> = Option.filter(
      Option.map(
        workflows,
        (setting: AssetGenerationConfig['workflows']): AssetProvider =>
          new ComfyExecution(
            { provider: 'comfy-cloud', workflows: setting },
            {
              read: async (): Promise<Option.Option<string>> =>
                Option.fromUndefinedOr(
                  await this.context.secrets.get('quillkit.comfyCloud.apiKey'),
                ),
            },
          ),
      ),
      (provider: AssetProvider): boolean => provider.capabilities.length > 0,
    )
    const development: boolean = this.context.extensionMode === vscode.ExtensionMode.Development
    const resourceFullPath: string = join(
      this.context.extensionUri.fsPath,
      development ? '../../res' : 'res',
    )
    const session: VsCodeHost = await VsCodeHostStartup.open(
      workspaceFullPath,
      config.mcpPort,
      this.logger,
      join(resourceFullPath, 'fonts/Alibaba-Puhui_Medium.ttf'),
      assets,
      Option.some(this.sidebar),
      Option.some(new URL('./ComputeWorker.mjs', import.meta.url)),
      initialTree,
    )
    this.session = Option.some(session)
    this.callLog.setHost(Option.some(session.host))
    this.sidebar.mcpReady(session.endpoint)
    this.sidebar.phase(StartupPhase.Language)
    const { LanguageClient }: typeof import('../language/LanguageClient.ts') =
      await import('../language/LanguageClient.ts')
    const setup: OneClickSetup = new OneClickSetup({
      workspaceFullPath,
      homeFullPath: homedir(),
      skillSourceFullPath: join(
        this.context.extensionUri.fsPath,
        development ? '../../res/QuillKit' : 'skill/QuillKit',
      ),
      guideSourceFullPath: join(
        this.context.extensionUri.fsPath,
        development ? '../../res/QuillKit/workspace-guide.md' : 'skill/QuillKit/workspace-guide.md',
      ),
    })
    this.language = Option.some(
      await LanguageClient.connect(
        session.host,
        {
          documentSelector: [
            { scheme: 'file', language: 'bescript' },
            {
              scheme: 'file',
              language: 'typescript',
              pattern: '**/temp/quillkit/views/**/*.ts',
            },
          ],
        },
        workspaceFullPath,
      ),
    )
    await this.sidebar.connected(session, setup)
    this.logger.info('前端已激活')
  }

  /** @anchor vscode-host-bootstrap */
  private async requireSession(): Promise<VsCodeHost> {
    if (Option.isSome(this.pending)) await this.pending.value
    return Option.getOrThrowWith(
      this.session,
      (): Error => new Failure('extension', 'Host 未就绪，请查看运行日志', {}),
    )
  }

  /** @anchor vscode-host-bootstrap */
  private async close(): Promise<void> {
    const session: Option.Option<VsCodeHost> = this.session
    const language: Option.Option<LanguageClient> = this.language
    this.session = Option.none()
    this.language = Option.none()
    this.callLog.setHost(Option.none())
    try {
      if (Option.isSome(language)) await language.value.close()
    } finally {
      if (Option.isSome(session)) await session.value.close()
    }
  }

  /** @anchor vscode-host-bootstrap */
  public static async deactivate(): Promise<void> {
    const active: Option.Option<ExtensionLifecycle> = ExtensionLifecycle.active
    ExtensionLifecycle.active = Option.none()
    if (Option.isNone(active)) return
    const lifecycle: ExtensionLifecycle = active.value
    if (Option.isSome(lifecycle.pending)) await lifecycle.pending.value
    lifecycle.sidebar.dispose()
    lifecycle.callLog.dispose()
    await lifecycle.close()
  }
}

export const activate: (context: vscode.ExtensionContext) => void = (
  context: vscode.ExtensionContext,
): void => {
  ExtensionLifecycle.activate(context)
}

export const deactivate: () => Promise<void> = async (): Promise<void> =>
  ExtensionLifecycle.deactivate()
