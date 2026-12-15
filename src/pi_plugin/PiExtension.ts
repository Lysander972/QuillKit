import { Option } from 'effect'
import pino, { type Logger } from 'pino'
import type {
  ExtensionAPI,
  ExtensionContext,
  ExtensionFactory,
  SessionStartEvent,
} from '@earendil-works/pi-coding-agent'
import { PiConfigSource } from '@quillkit/host/config/pi'
import { ProjectRoot } from '@quillkit/host/project-root'
import type { QuillKitConfig } from '@quillkit/host/config'
import { PiWorkspaceStartup, PiWorkspace } from './PiWorkspace.ts'
import { PiContext } from './PiContext.ts'
import { PiViewTools } from './PiViewTools.ts'
import { QuillKitException } from '@quillkit/host/failures'

/**
 * @anchor pi-host-bootstrap
 * @cache-lifecycle component
 */
export class PiExtension {
  private constructor() {}

  /**
   * @anchor pi-host-bootstrap
   * @fallback 未提供测试日志级别覆盖时，Pi 扩展使用 trace。
   */
  public static register(this: void, pi: ExtensionAPI): void {
    const portFlag: string = 'quillkit-mcp-port'
    pi.registerFlag(portFlag, {
      type: 'string',
      description: 'QuillKit 回环 MCP 端口。0 由系统为会话分配端口。',
      default: '0',
    })
    let session: Option.Option<PiWorkspace> = Option.none()
    PiContext.register(pi, (): Option.Option<PiWorkspace> => session)
    PiViewTools.register(pi, (): Option.Option<PiWorkspace> => session)
    const level: string = process.env.TOOLKIT_TEST_LOG_LEVEL ?? 'trace'
    pi.on(
      'session_start',
      /**
       * @anchor pi-host-bootstrap
       * @throws {QuillKitException} 打开 Pi 工程会话失败且无法就地消化。
       */
      async (_event: SessionStartEvent, context: ExtensionContext): Promise<void> => {
        const logger: Logger = pino(
          {
            timestamp: pino.stdTimeFunctions.isoTime,
            // Pi 集成测试在 Vitest worker 内载入扩展，Host 日志会绕过 Vitest 的 console 静默。
            level,
            serializers: { err: pino.stdSerializers.err },
          },
          process.stderr,
        )
        try {
          const initialTree: Awaited<ReturnType<typeof ProjectRoot.validate>> =
            await ProjectRoot.validate(context.cwd)
          if (Option.isNone(initialTree)) return
          const flag: ReturnType<ExtensionAPI['getFlag']> = pi.getFlag(portFlag)
          const config: QuillKitConfig = await new PiConfigSource(
            typeof flag === 'string' ? Option.some(flag) : Option.none(),
          ).read()
          const workspace: PiWorkspace = await PiWorkspaceStartup.open(
            context,
            config,
            logger,
            initialTree,
          )
          let registered: boolean = false
          try {
            workspace.register(pi)
            session = Option.some(workspace)
            registered = true
          } finally {
            if (!registered) await workspace.close()
          }
        } catch (cause: unknown) {
          if (cause instanceof QuillKitException) {
            logger.error({ component: 'pi-extension', err: cause }, 'Pi 工程会话打开失败')
            throw cause
          } else {
            throw cause
          }
        }
      },
    )
    pi.on('session_shutdown', async (): Promise<void> => {
      const workspace: Option.Option<PiWorkspace> = session
      session = Option.none()
      if (Option.isNone(workspace)) return
      try {
        pi.unregisterMcpServer(PiWorkspace.serverName)
      } finally {
        await workspace.value.close()
      }
    })
  }
}

const piExtension: ExtensionFactory = PiExtension.register
export default piExtension
