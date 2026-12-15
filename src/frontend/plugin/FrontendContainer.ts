import { Failure } from '@quillkit/host/failures'
import type { Host } from '@quillkit/host'
import type { WorkspaceStatus } from '@quillkit/host/workspace'

/** @anchor frontend-component-layer */
export class FrontendComponent {
  private readonly controller: AbortController = new AbortController()
  private readonly lifetime: AbortSignal

  public constructor(
    private readonly workspace: Host,
    parent: AbortSignal,
  ) {
    this.lifetime = AbortSignal.any([parent, this.controller.signal])
  }

  /** @anchor frontend-component-layer */
  public host(): Host {
    this.lifetime.throwIfAborted()
    return this.workspace
  }

  /**
   * @anchor frontend-component-layer
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public async readWorkspaceStatus(signal: AbortSignal): Promise<WorkspaceStatus> {
    return this.host().readWorkspaceStatus(AbortSignal.any([this.lifetime, signal]))
  }

  /** @anchor frontend-component-layer */
  public close(): Promise<void> {
    this.controller.abort(new Failure('frontend-container', '前端组件已关闭', {}))
    return Promise.resolve()
  }
}

/** @anchor frontend-container-layer */
export class FrontendContainer {
  private readonly controller: AbortController = new AbortController()

  /** @anchor frontend-container-layer */
  public openComponent(host: Host): Promise<FrontendComponent> {
    if (this.controller.signal.aborted)
      return Promise.reject(new Failure('frontend-container', '前端容器已关闭', {}))
    return Promise.resolve(new FrontendComponent(host, this.controller.signal))
  }

  /** @anchor frontend-container-layer */
  public close(): Promise<void> {
    this.controller.abort(new Failure('frontend-container', '前端容器已关闭', {}))
    return Promise.resolve()
  }
}
