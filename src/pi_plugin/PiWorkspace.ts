import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Option } from 'effect'
import { Host } from '@quillkit/host'
import { QuillKitException } from '@quillkit/host/failures'
import { HostResources } from '@quillkit/host/resources'
import { HttpMcp } from '@quillkit/mcp/http'
import { ToolAudience } from '@quillkit/mcp/tool-audience'
import type {
  ExtensionAPI,
  ExtensionContext,
  ExtensionToolContext,
} from '@earendil-works/pi-coding-agent'
import type { QuillKitConfig } from '@quillkit/host/config'
import type { Logger } from 'pino'
import { ViewMode } from '@quillkit/host/views'

/** @anchor pi-workspace-boundary */
export class PiWorkspace {
  public static readonly serverName: string = 'quillkit'
  // @non-manual-path 资源与 Pi 包入口使用相同的相对布局。
  public static readonly resourceFullPath: string = fileURLToPath(
    new URL('../../res/', import.meta.url),
  )
  private readonly lifetime: AbortController = new AbortController()

  public constructor(
    public readonly workspaceFullPath: string,
    public readonly host: Host,
    private readonly http: HttpMcp,
  ) {}

  /**
   * @anchor pi-workspace-boundary
   * @throws {QuillKitException} MCP HTTP 服务未监听 TCP 端口。
   */
  public register(pi: ExtensionAPI): void {
    pi.registerMcpServer(PiWorkspace.serverName, {
      url: this.http.endpoint().href,
      exposure: 'direct',
    })
  }

  public signal(signal: ExtensionToolContext['signal']): AbortSignal {
    return Option.match(Option.fromUndefinedOr(signal), {
      onNone: (): AbortSignal => this.lifetime.signal,
      onSome: (request: AbortSignal): AbortSignal =>
        AbortSignal.any([request, this.lifetime.signal]),
    })
  }

  /** @anchor pi-workspace-boundary */
  public async close(): Promise<void> {
    this.lifetime.abort()
    try {
      await this.http.close()
    } finally {
      await this.host.close()
    }
  }
}

/** @anchor pi-workspace-boundary */
export class PiWorkspaceStartup {
  private constructor() {}

  /**
   * @anchor pi-workspace-boundary
   * @throws {QuillKitException} 工作区或 MCP 服务打开失败。
   */
  public static async open(
    context: ExtensionContext,
    config: QuillKitConfig,
    logger: Logger,
    initialTree: NonNullable<Parameters<typeof Host.open>[8]>,
  ): Promise<PiWorkspace> {
    const { sdk, canvas }: HostResources = await HostResources.load({
      fontFullPath: join(PiWorkspace.resourceFullPath, 'fonts/Alibaba-Puhui_Medium.ttf'),
      wasmFullPath: Option.none(),
    })
    const host: Host = await Host.open(
      context.cwd,
      ViewMode.Memory,
      logger,
      sdk,
      Option.some(canvas),
      Option.none(),
      Option.none(),
      new URL('./ComputeWorker.mjs', import.meta.url),
      initialTree,
    )
    try {
      return new PiWorkspace(
        context.cwd,
        host,
        await HttpMcp.listen(host, config.mcpPort, ToolAudience.Pi),
      )
    } catch (cause: unknown) {
      if (cause instanceof QuillKitException) {
        await host.close()
        throw cause
      } else {
        throw cause
      }
    }
  }
}
