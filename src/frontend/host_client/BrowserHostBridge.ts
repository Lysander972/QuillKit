import { Option } from 'effect'
import type { z } from 'zod'
import { SidebarMessages } from './SidebarMessages.ts'
import {
  SidebarEnvelopeKind,
  type CallDisplayRecord,
  CallLogAction,
  type SidebarRequest,
  type SidebarState,
} from './SidebarMessages.ts'

/** @anchor frontend-sidebar-bridge */
interface WebviewApi {
  /** @anchor frontend-sidebar-bridge */
  postMessage(message: object): void
}

/** @anchor frontend-sidebar-bridge */
declare function acquireVsCodeApi(): WebviewApi

/** @anchor frontend-sidebar-bridge */
export interface SidebarConnection {
  readonly send: (request: SidebarRequest) => void
  readonly subscribe: (listener: (state: SidebarState) => void) => () => void
}

/** @anchor frontend-logging */
export interface CallLogConnection {
  readonly send: (action: CallLogAction) => void
  readonly subscribe: (listener: (records: readonly CallDisplayRecord[]) => void) => () => void
}

/** @anchor frontend-sidebar-bridge */
export class BrowserHostBridge {
  private constructor() {}

  /** @anchor frontend-sidebar-bridge */
  public static connect(this: void): SidebarConnection {
    const api: WebviewApi = acquireVsCodeApi()
    return {
      send: (request: SidebarRequest): void => {
        api.postMessage({ action: request.action, target: Option.getOrNull(request.target) })
      },
      subscribe: (listener: (state: SidebarState) => void): (() => void) =>
        BrowserHostBridge.subscribe(
          SidebarEnvelopeKind.State,
          SidebarMessages.stateSchema,
          listener,
        ),
    }
  }

  /** @anchor frontend-logging */
  public static connectCallLog(): CallLogConnection {
    const api: WebviewApi = acquireVsCodeApi()
    return {
      send: (action: CallLogAction): void => {
        api.postMessage({ action })
      },
      subscribe: (listener: (records: readonly CallDisplayRecord[]) => void): (() => void) =>
        BrowserHostBridge.subscribe(
          SidebarEnvelopeKind.Calls,
          SidebarMessages.callsSchema,
          listener,
        ),
    }
  }

  /** @external-input-exempt VS Code 通过浏览器消息事件交付数据，消息在订阅入口由 schema 校验。 */
  private static subscribe<T>(
    kind: SidebarEnvelopeKind,
    schema: z.ZodType<T>,
    listener: (value: T) => void,
  ): () => void {
    const receive: (event: MessageEvent<unknown>) => void = (
      event: MessageEvent<unknown>,
    ): void => {
      const envelope: ReturnType<typeof SidebarMessages.envelopeSchema.safeParse> =
        SidebarMessages.envelopeSchema.safeParse(event.data)
      if (!envelope.success || envelope.data.kind !== kind) return
      const value: ReturnType<typeof schema.safeParse> = schema.safeParse(envelope.data.payload)
      if (value.success) listener(value.data)
    }
    window.addEventListener('message', receive)
    return (): void => {
      window.removeEventListener('message', receive)
    }
  }
}
