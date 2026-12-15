import { Failure } from '@quillkit/host/failures'
import { once } from 'node:events'
import { promisify } from 'node:util'
import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { Option } from 'effect'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import {
  CancelledNotificationSchema,
  isJSONRPCRequest,
  isJSONRPCResultResponse,
  isJSONRPCErrorResponse,
} from '@modelcontextprotocol/sdk/types.js'
import type {
  JSONRPCMessage,
  MessageExtraInfo,
  RequestId,
} from '@modelcontextprotocol/sdk/types.js'
import { getRequestListener } from '@hono/node-server'
import { ToolkitMcp } from './ToolkitMcp.ts'
import { McpToolProtocol } from './McpToolProtocol.ts'
import { ToolAudience } from './ToolAudience.ts'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Host } from '@quillkit/host'

/** @anchor mcp-http-lifecycle */
export interface HttpMcpSessionSummary {
  readonly id: string
  readonly name: string
  readonly version: string
  readonly activeAt: number
}

/** @anchor mcp-http-lifecycle */
export class HttpMcp {
  private readonly sessions: Map<string, HttpMcpSession> = new Map()
  private readonly starting: Set<Promise<Response>> = new Set()
  private readonly observers: Set<(sessions: readonly HttpMcpSessionSummary[]) => void> = new Set()
  private closing: Option.Option<Promise<void>> = Option.none()

  private constructor(private readonly server: Server) {}

  /** @anchor mcp-http-lifecycle */
  public static async listen(
    host: Host,
    port: number,
    audience: ToolAudience = ToolAudience.Mcp,
  ): Promise<HttpMcp> {
    const listener: ReturnType<typeof getRequestListener> = getRequestListener(
      /**
       * @anchor mcp-http-lifecycle
       * @throws {Failure<"host", {}>} Host 已关闭。
       */
      (request: Request): Promise<Response> => binding.handle(host, request, audience),
    )
    const server: Server = createServer(
      (request: IncomingMessage, response: ServerResponse): void => {
        void listener(request, response)
      },
    )
    const binding: HttpMcp = new HttpMcp(server)
    server.on('request', (_request: IncomingMessage, response: ServerResponse): void => {
      response.once('finish', (): void => {
        if (Option.isSome(binding.closing)) server.closeIdleConnections()
      })
    })
    server.listen(port, '127.0.0.1')
    await once(server, 'listening')
    return binding
  }

  /** @anchor mcp-http-lifecycle */
  public endpoint(): URL {
    const address: Option.Option<NonNullable<ReturnType<Server['address']>>> = Option.fromNullishOr(
      this.server.address(),
    )
    return Option.match(address, {
      /**
       * @anchor mcp-http-lifecycle
       * @throws {Failure<"http-mcp", {}>} MCP HTTP 服务未监听 TCP 端口。
       */
      onNone: (): URL => {
        throw new Failure('http-mcp', 'MCP HTTP 服务未监听 TCP 端口', {})
      },
      /**
       * @anchor mcp-http-lifecycle
       * @throws {Failure<"http-mcp", {}>} MCP HTTP 服务未监听 TCP 端口。
       */
      onSome: (value: NonNullable<ReturnType<Server['address']>>): URL => {
        if (typeof value === 'string') {
          throw new Failure('http-mcp', 'MCP HTTP 服务未监听 TCP 端口', {})
        }
        return new URL(`http://127.0.0.1:${String(value.port)}/mcp`)
      },
    })
  }

  /** @anchor mcp-http-lifecycle */
  public observeSessions(
    callback: (sessions: readonly HttpMcpSessionSummary[]) => void,
  ): () => void {
    this.observers.add(callback)
    callback(this.sessionSummaries())
    return (): void => {
      this.observers.delete(callback)
    }
  }

  private sessionSummaries(): readonly HttpMcpSessionSummary[] {
    return Array.from(
      this.sessions,
      ([id, session]: [string, HttpMcpSession]): Option.Option<HttpMcpSessionSummary> =>
        session.summary(id),
    )
      .flatMap(Option.toArray)
      .filter((session: HttpMcpSessionSummary): boolean => session.activeAt >= Date.now() - 600_000)
      .sort(
        (left: HttpMcpSessionSummary, right: HttpMcpSessionSummary): number =>
          right.activeAt - left.activeAt,
      )
  }

  private sessionsChanged(): void {
    if (this.observers.size === 0) return
    const sessions: readonly HttpMcpSessionSummary[] = this.sessionSummaries()
    for (const observer of this.observers) observer(sessions)
  }

  /** @anchor mcp-http-lifecycle */
  public async close(): Promise<void> {
    if (Option.isNone(this.closing)) {
      const stopped: Promise<void> = promisify(this.server.close.bind(this.server))()
      this.closing = Option.some(
        Promise.all([
          stopped,
          Promise.allSettled(this.starting).then(async (): Promise<void> => {
            await Promise.all(
              [...this.sessions.values()].map((session: HttpMcpSession): Promise<void> =>
                session.close(),
              ),
            )
            this.sessions.clear()
          }),
        ]).then((): void => {}),
      )
    }
    await Option.getOrThrow(this.closing)
  }

  /**
   * @anchor mcp-http-lifecycle
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  private async handle(host: Host, request: Request, audience: ToolAudience): Promise<Response> {
    if (Option.isSome(this.closing)) return new Response(null, { status: 503 })
    const endpoint: URL = this.endpoint()
    if (new URL(request.url).pathname !== endpoint.pathname) {
      return new Response(null, { status: 404 })
    }
    // Toolkit delivers server messages on the originating POST stream.
    if (request.method === 'GET')
      return new Response(null, { status: 405, headers: { Allow: 'POST, DELETE' } })
    const id: Option.Option<string> = Option.fromNullishOr(request.headers.get('mcp-session-id'))
    if (Option.isSome(id)) {
      const session: Option.Option<HttpMcpSession> = Option.fromUndefinedOr(
        this.sessions.get(id.value),
      )
      if (Option.isSome(session)) {
        const response: Promise<Response> = session.value.handle(request)
        this.sessionsChanged()
        return response
      }
      return Response.json(
        { jsonrpc: '2.0', error: { code: -32001, message: 'Session not found' }, id: null },
        { status: 404 },
      )
    }
    const session: HttpMcpSession = new HttpMcpSession(
      ToolkitMcp.create(host, audience),
      endpoint.host,
      (sessionId: string): void => {
        this.sessions.set(sessionId, session)
      },
      (sessionId: string): void => {
        this.sessions.delete(sessionId)
        this.sessionsChanged()
      },
    )
    const started: Promise<Response> = session.start(request)
    this.starting.add(started)
    try {
      const response: Response = await started
      this.sessionsChanged()
      return response
    } finally {
      this.starting.delete(started)
    }
  }
}

interface HttpMcpCall {
  readonly abort: AbortController
  readonly finished: PromiseWithResolvers<boolean>
}

class HttpMcpSession {
  private readonly transport: WebStandardStreamableHTTPServerTransport
  private readonly requests: AsyncLocalStorage<AbortSignal> = new AsyncLocalStorage()
  private readonly active: Map<RequestId, HttpMcpCall> = new Map()
  private readonly dispatching: Set<Promise<Response>> = new Set()
  private readonly stopping: AbortController = new AbortController()
  private activeAt: number = Date.now()

  public constructor(
    private readonly server: McpServer,
    allowedHost: string,
    register: (id: string) => void,
    remove: (id: string) => void,
  ) {
    this.transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: randomUUID,
      onsessioninitialized: register,
      onsessionclosed: async (id: string): Promise<void> => {
        remove(id)
        await this.finishRequests()
      },
      allowedHosts: [allowedHost],
      enableDnsRebindingProtection: true,
    })
  }

  public summary(id: string): Option.Option<HttpMcpSessionSummary> {
    return Option.map(
      Option.fromUndefinedOr(this.server.server.getClientVersion()),
      (
        client: NonNullable<ReturnType<McpServer['server']['getClientVersion']>>,
      ): HttpMcpSessionSummary => ({
        id,
        name: client.name,
        version: client.version,
        activeAt: this.activeAt,
      }),
    )
  }

  public async start(request: Request): Promise<Response> {
    await this.server.connect(this.transport)
    const send: WebStandardStreamableHTTPServerTransport['send'] = this.transport.send.bind(
      this.transport,
    )
    this.transport.send = async (...args: Parameters<typeof send>): Promise<void> => {
      const [message]: Parameters<typeof send> = args
      const id: Option.Option<RequestId> =
        isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)
          ? Option.fromNullishOr(message.id)
          : Option.none()
      try {
        await send(...args)
      } finally {
        if (Option.isSome(id)) {
          const call: Option.Option<HttpMcpCall> = Option.fromUndefinedOr(this.active.get(id.value))
          this.active.delete(id.value)
          if (Option.isSome(call)) call.value.finished.resolve(true)
        }
      }
    }
    const dispatch: NonNullable<WebStandardStreamableHTTPServerTransport['onmessage']> =
      Option.getOrThrow(Option.fromUndefinedOr(this.transport.onmessage))
    this.transport.onmessage = (message: JSONRPCMessage, extra: MessageExtraInfo = {}): void => {
      const cancellation: ReturnType<typeof CancelledNotificationSchema.safeParse> =
        CancelledNotificationSchema.safeParse(message)
      if (cancellation.success) {
        const operation: Option.Option<HttpMcpCall> = Option.flatMap(
          Option.fromUndefinedOr(cancellation.data.params.requestId),
          (id: RequestId): Option.Option<HttpMcpCall> =>
            Option.fromUndefinedOr(this.active.get(id)),
        )
        if (Option.isSome(operation)) operation.value.abort.abort()
        return
      }
      if (!isJSONRPCRequest(message)) {
        dispatch(message, extra)
        return
      }
      const signal: AbortSignal = Option.getOrThrow(
        Option.fromUndefinedOr(this.requests.getStore()),
      )
      const operation: HttpMcpCall = {
        abort: new AbortController(),
        finished: Promise.withResolvers<boolean>(),
      }
      this.active.set(message.id, operation)
      // The SDK sends the terminal response and closes the request stream.
      McpToolProtocol.requestSignal.run(
        AbortSignal.any([signal, operation.abort.signal, this.stopping.signal]),
        (): void => {
          dispatch(message, extra)
        },
      )
    }
    try {
      return await this.handle(request)
    } finally {
      if (Option.isNone(Option.fromUndefinedOr(this.transport.sessionId))) await this.close()
    }
  }

  public async handle(request: Request): Promise<Response> {
    if (this.stopping.signal.aborted) return new Response(null, { status: 503 })
    this.activeAt = Date.now()
    if (request.method !== 'POST') return this.transport.handleRequest(request)
    const response: Promise<Response> = this.requests.run(request.signal, (): Promise<Response> =>
      this.transport.handleRequest(request),
    )
    this.dispatching.add(response)
    try {
      return await response
    } finally {
      this.dispatching.delete(response)
    }
  }

  public async close(): Promise<void> {
    await this.finishRequests()
    await this.server.close()
  }

  private async finishRequests(): Promise<void> {
    this.stopping.abort()
    await Promise.allSettled(this.dispatching)
    await Promise.all(
      [...this.active.values()].map((call: HttpMcpCall): Promise<boolean> => call.finished.promise),
    )
  }
}
