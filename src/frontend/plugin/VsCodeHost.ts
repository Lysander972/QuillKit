import { Host } from '@toolkit/host'
import { StartupPhase, type StartupReport } from '@toolkit/host/startup'
import type { AssetProvider } from '@toolkit/host/generation-contracts'
import { HostResources } from '@toolkit/host/resources'
import { FrontendProcess, FrontendComponent } from './FrontendProcess.ts'
import { HttpMcp } from '@toolkit/mcp/http'
import { Option } from 'effect'
import type { Logger } from 'pino'
import { ViewMode } from '@toolkit/host/views'
import { WorkspacePathBoundary } from '../host/workspacePath.ts'

/** @anchor vscode-host-bootstrap */
export class VsCodeHost {
  declare private readonly nominal: never

  public constructor(
    public readonly paths: WorkspacePathBoundary,
    public readonly host: Host,
    private readonly frontend: FrontendProcess,
    public readonly component: FrontendComponent,
    public readonly mcp: HttpMcp,
    public readonly endpoint: URL,
    public readonly canvas: HostResources['canvas'],
  ) {}

  /**
   * @anchor vscode-host-bootstrap
   * @anchor host-shell-logging
   * @anchor deployment-lifecycle-contract
   */
  public async close(): Promise<void> {
    try {
      await this.mcp.close()
    } finally {
      try {
        try {
          await this.component.close()
        } finally {
          await this.host.close()
        }
      } finally {
        await this.frontend.close()
      }
    }
  }
}

/** @anchor vscode-host-bootstrap */
export class VsCodeHostStartup {
  private constructor() {}

  /**
   * @anchor vscode-host-bootstrap
   * @anchor backend-log-injection
   * @anchor deployment-lifecycle-contract
   * @throws {import('@toolkit/host/failures').ToolkitException} 工作区、资源或 MCP 服务打开失败。
   */
  public static async open(
    workspaceFullPath: string,
    port: number,
    logger: Logger,
    fontFullPath: string,
    assets: Option.Option<AssetProvider> = Option.none(),
    startup: Option.Option<StartupReport> = Option.none(),
    computeWorker: Option.Option<URL> = Option.none(),
    initialTree: NonNullable<Parameters<typeof Host.open>[8]> = Option.none(),
  ): Promise<VsCodeHost> {
    if (Option.isSome(startup)) startup.value.phase(StartupPhase.Resources)
    const { sdk, canvas }: HostResources = await HostResources.load({
      fontFullPath,
      wasmFullPath: Option.none(),
    })
    const frontend: FrontendProcess = new FrontendProcess()
    let opened: boolean = false
    try {
      const host: Host = await Host.open(
        workspaceFullPath,
        ViewMode.Files,
        logger,
        sdk,
        Option.some(canvas),
        assets,
        startup,
        Option.getOrUndefined(computeWorker),
        initialTree,
      )
      try {
        if (Option.isSome(startup)) startup.value.phase(StartupPhase.Mcp)
        const component: FrontendComponent = await frontend.openComponent(host)
        try {
          const mcp: HttpMcp = await HttpMcp.listen(component.host(), port)
          const result: VsCodeHost = new VsCodeHost(
            new WorkspacePathBoundary(workspaceFullPath),
            host,
            frontend,
            component,
            mcp,
            mcp.endpoint(),
            canvas,
          )
          opened = true
          return result
        } finally {
          if (!opened) await component.close()
        }
      } finally {
        if (!opened) await host.close()
      }
    } finally {
      if (!opened) await frontend.close()
    }
  }
}
