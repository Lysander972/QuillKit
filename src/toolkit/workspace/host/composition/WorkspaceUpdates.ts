import { FailureGroup } from '../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import type { Logger } from 'pino'
import pLimit, { type LimitFunction } from 'p-limit'
import { RuntimeObservation, RuntimeStage } from '../../compute/performance/RuntimePerformance.ts'
import type { ProjectFileChanges, ProjectWatcher } from '../../state/files/ProjectWatcher.ts'
import type { ProjectEntities } from '../../state/entities/ProjectEntities.ts'
import type { LanguageQueriesPort } from '../../delivery/presentation/language/LanguageQueries.ts'
import type { DiagnosticsPort } from '../../delivery/inspection/diagnostics/Diagnostics.ts'
import { GameScriptTests, type GameScriptTestResult } from './GameScriptTests.ts'
import type {
  EditingPort,
  EditingCandidate,
  EditingCommitResult,
  EditCanvasPreview,
} from '../../delivery/authoring/editing/Editing.ts'
import type {
  EntityCommitResult,
  EntityRefreshResult,
} from '../../state/entities/ProjectEntities.ts'
import type {
  ProjectViewsPort,
  ViewRefreshObserver,
} from '../../delivery/presentation/views/ProjectViews.ts'
import {
  type WorkspaceDisplays,
  type CanvasPreviewDisplay,
  type CanvasPreviewSnapshot,
  type OpenCanvasPreviewRequest,
} from '../../delivery/inspection/preview/WorkspaceDisplays.ts'

interface DiagnosticBatch {
  readonly result: ReturnType<DiagnosticsPort['read']>
}

/** @anchor host-editing-dispatch */
export interface WorkspaceEditResult extends EntityCommitResult {
  readonly diagnostics: EditingCandidate['diagnostics']
  readonly diagnosticChanges: EditingCandidate['diagnosticChanges']
  readonly target: EditingCandidate['target']
  readonly previews: readonly EditCanvasPreview[]
}

/**
 * @anchor runtime-convergence-contract
 * @anchor host-preview-display
 */
export class WorkspaceUpdates {
  declare private readonly nominal: never

  /** @anchor workspace-refresh-phases */
  private readonly refreshSerial: LimitFunction = pLimit(1)
  /** @anchor host-preview-display */
  private readonly displaySerial: LimitFunction = pLimit(1)
  private readonly controller: AbortController = new AbortController()
  private listening: Option.Option<Promise<void>> = Option.none()

  public constructor(
    private readonly entities: Pick<ProjectEntities, 'initialViewChanges' | 'refresh' | 'fail'> &
      Pick<ProjectEntities, 'readGameTestSource'>,
    private readonly views: ProjectViewsPort,
    private readonly watcher: Pick<ProjectWatcher, 'take' | 'drain'>,
    private readonly editing: Pick<EditingPort, 'commit'>,
    private readonly displays: WorkspaceDisplays,
    private readonly language: Pick<LanguageQueriesPort, 'publish'>,
    private readonly diagnostics: DiagnosticsPort,
    private readonly logger: Logger,
  ) {}

  /**
   * @throws {FailureGroup<"view-refresh">} 派生视图刷新失败。
   */
  public start(observer: Option.Option<ViewRefreshObserver>): Promise<void> {
    return this.refreshSerial(
      /**
       * @throws {FailureGroup<"view-refresh">} 派生视图刷新失败。
       * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      async (): Promise<void> => {
        await this.refresh(this.entities.initialViewChanges(), observer)
        // 首次交付期间已到达的通知属于启动批次，后续通知由唯一监听循环接管。
        const changes: ProjectFileChanges = this.watcher.drain()
        if (changes.reconcile || changes.changedRelativePaths.length > 0)
          await this.refresh(
            await this.entities.refresh(changes.changedRelativePaths, changes.reconcile),
            Option.none(),
          )
      },
    )
  }

  /**
   * @throws {import('../../../foundation/failures/Failure.ts').Failure<string, object>} 视图路径无效、产物失败或不是可读视图。
   */
  public readView(viewRelativePath: string): Promise<ReturnType<ProjectViewsPort['read']>> {
    return this.refreshSerial(
      /**
       * @throws {import('../../../foundation/failures/Failure.ts').Failure<string, object>} 视图路径无效、产物失败或不是可读视图。
       */
      (): ReturnType<ProjectViewsPort['read']> => this.views.read(viewRelativePath),
    )
  }

  /**
   * @throws {import('../../../foundation/failures/Failure.ts').Failure<"game-test-declaration", { relativePath: string; line: number; }>} 用例声明无效。
   * @throws {import('../../../foundation/failures/Failure.ts').Failure<"game-test-view", { relativePath: string; }>} 测试目标必须为零件 TS 视图。
   */
  public runGameTest(relativePath: string, signal: AbortSignal): Promise<GameScriptTestResult> {
    return this.refreshSerial(
      /**
       * @throws {import('../../../foundation/failures/Failure.ts').Failure<"game-test-declaration", { relativePath: string; line: number; }>} 用例声明无效。
       * @throws {import('../../../foundation/failures/Failure.ts').Failure<"game-test-view", { relativePath: string; }>} 测试目标必须为零件 TS 视图。
       * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (): Promise<GameScriptTestResult> =>
        GameScriptTests.run(
          relativePath,
          this.entities.readGameTestSource(relativePath),
          this.views,
          this.diagnostics,
          signal,
        ),
    )
  }

  public async readDiagnostics(): ReturnType<DiagnosticsPort['read']> {
    const batch: DiagnosticBatch = await this.refreshSerial((): DiagnosticBatch => ({
      result: this.diagnostics.read(),
    }))
    return batch.result
  }
  /**
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public listen(): void {
    this.listening = Option.some(this.watch())
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.controller.abort()
    if (Option.isSome(this.listening)) await this.listening.value
  }

  /**
   * @anchor runtime-convergence-contract
   * @anchor workspace-view-mode-loop
   * @anchor workspace-refresh-phases
   * @throws {import('../../../foundation/failures/Failure.ts').Failure<string, object>} 刷新失败且无法归入工作区失败。
   */
  private async watch(): Promise<void> {
    const signal: AbortSignal = this.controller.signal
    while (!signal.aborted) {
      try {
        const changes: ProjectFileChanges = await this.watcher.take(signal)
        await this.refreshSerial(
          /**
           * @throws {FailureGroup<"view-refresh">} 派生视图刷新失败。
           * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
           */
          async (): Promise<void> =>
            this.refresh(
              await this.entities.refresh(changes.changedRelativePaths, changes.reconcile),
              Option.none(),
            ),
        )
      } catch (cause: unknown) {
        if (cause instanceof Error) {
          if (this.controller.signal.aborted) return
          this.logger.error({ err: cause }, '工作区刷新失败')
          await this.entities.fail(cause)
        } else {
          throw cause
        }
      }
    }
  }

  /**
   * @anchor runtime-convergence-contract
   * @anchor derived-view-reconciliation
   * @anchor preview-resource-refresh
   * @throws {FailureGroup<"view-refresh">} 派生视图刷新失败。
   */
  private async refresh(
    reread: EntityRefreshResult,
    observer: Option.Option<ViewRefreshObserver>,
  ): Promise<void> {
    if (!reread.sourceChanged && reread.derivedViewRelativePaths.length === 0) return
    const publication: readonly Error[] = await this.views.refresh(reread, observer)
    if (reread.sourceChanged) {
      this.language.publish()
      this.diagnostics.refresh(reread, this.views.generation.products)
    }
    const errors: readonly Error[] = await this.displaySerial(
      /**
       * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (): Promise<readonly Error[]> =>
        RuntimeObservation.measure(
          RuntimeStage.DisplayReconcile,
          /**
           * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
           */
          (): Promise<readonly Error[]> => this.displays.reconcile(reread),
        ),
    )
    const failures: readonly Error[] = [...publication, ...errors]
    if (failures.length === 1) throw Option.getOrThrow(Option.fromUndefinedOr(failures[0]))
    if (failures.length > 0) throw new FailureGroup('view-refresh', '派生视图刷新失败', failures)
  }

  /**
   * @anchor host-editing-dispatch
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public commitEdit(
    prepare: () => Promise<EditingCandidate>,
    signal: Option.Option<AbortSignal>,
  ): Promise<WorkspaceEditResult> {
    return RuntimeObservation.withPermit(
      RuntimeStage.EditQueue,
      this.refreshSerial,
      /**
       * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      async (): Promise<WorkspaceEditResult> => {
        if (Option.isSome(signal)) signal.value.throwIfAborted()
        const candidate: EditingCandidate = await RuntimeObservation.measure(
          RuntimeStage.EditPrepare,
          prepare,
        )
        return this.commitPrepared(candidate, signal)
      },
    )
  }

  /**
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private async commitPrepared(
    candidate: EditingCandidate,
    signal: Option.Option<AbortSignal>,
  ): Promise<WorkspaceEditResult> {
    const committed: EditingCommitResult = await this.editing.commit(
      candidate,
      Option.some(
        /**
         * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (reread: EntityRefreshResult): Promise<void> => this.refresh(reread, Option.none()),
      ),
      signal,
    )
    return {
      ...committed,
      diagnostics: candidate.diagnostics,
      diagnosticChanges: candidate.diagnosticChanges,
      target: candidate.target,
    }
  }

  /** @passthrough-exempt 测试源码写入与视图编辑共用工作区写入队列。 */
  public patchGameTestSource(operation: () => Promise<boolean>): Promise<boolean> {
    return this.refreshSerial(operation)
  }

  /**
   * @anchor host-preview-display
   * @throws {import('../../../foundation/failures/Failure.ts').Failure<string, object>} 预览缺少后端或 Canvas 无法渲染。
   */
  public openPreview(request: OpenCanvasPreviewRequest): Promise<CanvasPreviewDisplay> {
    return this.displaySerial(
      /**
       * @throws {import('../../../foundation/failures/Failure.ts').Failure<string, object>} 预览缺少后端或 Canvas 无法渲染。
       */
      (): Promise<CanvasPreviewDisplay> => this.displays.open(request),
    )
  }

  /**
   * @throws {import('../../../foundation/failures/Failure.ts').Failure<string, object>} 预览缺少后端或修订无法渲染。
   */
  public renderCanvasRevision(
    bytes: Uint8Array,
    viewport: OpenCanvasPreviewRequest['viewport'],
  ): Promise<CanvasPreviewSnapshot> {
    return this.displaySerial(
      /**
       * @throws {import('../../../foundation/failures/Failure.ts').Failure<string, object>} 预览缺少后端或修订无法渲染。
       */
      (): Promise<CanvasPreviewSnapshot> => this.displays.renderRevision(bytes, viewport),
    )
  }
}
