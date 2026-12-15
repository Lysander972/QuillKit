import { Failure, ToolkitException } from '../../../foundation/failures/Failure.ts'
import type { INestApplicationContext } from '@nestjs/common'
import { Option } from 'effect'
import type { Observable } from 'rxjs'
import type { Logger } from 'pino'
import { performance } from 'node:perf_hooks'
import {
  RuntimeObservation,
  RuntimePerformance,
  RuntimeStage,
} from '../../compute/performance/RuntimePerformance.ts'
import {
  AssetTaskRuntime,
  type AssetTasks,
  type ConfirmedAssetImport,
} from '../../../assets/delivery/candidate_lifecycle/tasks/AssetTasks.ts'
import type {
  AssetCandidate,
  AssetResource,
  AssetTaskStatus,
  ConfirmAssetTask,
} from '../../../assets/delivery/candidate_lifecycle/tasks/AssetTaskContracts.ts'
import type { EntityMatch, ProjectEntities } from '../../state/entities/ProjectEntities.ts'
import { WorkspaceModule, WorkspaceService, type WorkspaceOptions } from './WorkspaceServices.ts'
import { GameScriptTests, type GameScriptTestResult } from './GameScriptTests.ts'
import { WorkspaceCompute } from '../../compute/WorkspaceCompute.ts'
import type { WorkspaceStatus } from './WorkspaceStatus.ts'
import type {
  CanvasPreviewDisplay,
  CanvasPreviewSnapshot,
  OpenCanvasPreviewRequest,
} from '../../delivery/inspection/preview/WorkspaceDisplays.ts'
import type { CanvasPreviewResources } from '../../delivery/inspection/preview/CanvasPreview.ts'
import type { WorkspaceEditResult } from './WorkspaceUpdates.ts'
import { ViewMode } from '../../delivery/presentation/views/ProjectViews.ts'
import type {
  ProjectViewsPort,
  ViewRefreshObserver,
} from '../../delivery/presentation/views/ProjectViews.ts'
import { StartupPhase, type StartupReport } from './StartupPhase.ts'
import type { LanguageQueriesPort } from '../../delivery/presentation/language/LanguageQueries.ts'
import type {
  GraphCall,
  GraphMethod,
  GraphResult,
} from '../../delivery/presentation/language/LanguageCallGraph.ts'
import type {
  DiagnosticRequest,
  DiagnosticsPort,
  WorkspaceLintDiagnostic,
  WorkspaceLintResult,
} from '../../delivery/inspection/diagnostics/Diagnostics.ts'
import type { TsCompilerDiagnostic } from '../../delivery/inspection/diagnostics/TsCompilerDiagnostics.ts'
import {
  type EditingRequest,
  type EditingPort,
  type EditingCandidate,
  type ViewTextEdit,
} from '../../delivery/authoring/editing/Editing.ts'
import {
  RedactedInvocationProjection,
  type InvocationDetails,
  type InvocationProjection,
  type InvocationRecord,
  type InvocationStatistics,
  type InvocationPatch,
  AssetInvocationSummary,
  EditInvocationSummary,
  QueryInvocationSummary,
  type InvocationSummary,
} from './invocations/InvocationRecords.ts'

/** @anchor host-lifecycle */
export class Host {
  public static readonly gameTestFileAssertionSchema: typeof GameScriptTests.fileAssertionSchema =
    GameScriptTests.fileAssertionSchema
  public static readonly gameTestFileWriteSchema: typeof GameScriptTests.fileWriteSchema =
    GameScriptTests.fileWriteSchema
  private closed: boolean = false
  private readonly requests: Set<Promise<unknown>> = new Set()
  private assets: Option.Option<AssetTasks> = Option.none()

  private constructor(
    private readonly application: INestApplicationContext,
    private readonly workspace: WorkspaceModule,
    private readonly lifetime: AbortController,
    private readonly logger: Logger,
  ) {}

  public logMcpError(error: Error): void {
    this.logger.error({ err: error }, 'MCP 协议错误')
  }

  /**
   * @anchor host-lifecycle
   * @anchor workspace-view-mode-startup
   * @anchor workspace-cold-start
   * @fallback 启动可不携带 SDK，依赖零件语义的请求由实体服务报告缺失输入。
   * @throws {Failure<string, object>} 打开工作区、启动资产或交付视图失败。
   * @throws {ToolkitException} 工作区失败。
   */
  public static async open(
    workspaceFullPath: string,
    viewMode: ViewMode,
    logger: Logger,
    sdk: WorkspaceOptions['sdk'] = Option.none(),
    canvasPublish: Option.Option<CanvasPreviewResources> = Option.none(),
    assetProvider: Option.Option<Parameters<typeof AssetTaskRuntime.open>[0]> = Option.none(),
    startup: Option.Option<StartupReport> = Option.none(),
    computeWorker: URL = WorkspaceCompute.entry,
    initialTree: WorkspaceOptions['initialTree'] = Option.none(),
  ): Promise<Host> {
    if (Option.isSome(startup)) startup.value.phase(StartupPhase.Scan)
    const hostLogger: Logger = logger.child({ component: 'host' })
    const timing: RuntimePerformance = new RuntimePerformance()
    const scanStarted: number = performance.now()
    const options: WorkspaceOptions = Object.freeze({
      initialTree,
      workspaceFullPath,
      mode: viewMode,
      logger: hostLogger,
      sdk,
      canvasPublish,
      computeWorker,
      timing,
    })
    const application: INestApplicationContext = await WorkspaceService.open(options)
    const lifetime: AbortController = new AbortController()
    const host: Host = new Host(application, application.get(WorkspaceModule), lifetime, hostLogger)
    try {
      await host.readWorkspaceStatus()
      timing.record(RuntimeStage.Scan, performance.now() - scanStarted)
      if (Option.isSome(assetProvider) && Option.isSome(canvasPublish)) {
        if (Option.isSome(startup)) startup.value.phase(StartupPhase.Assets)
        host.assets = Option.some(
          await AssetTaskRuntime.open(
            assetProvider.value,
            await canvasPublish.value.backend(),
            hostLogger.child({ component: 'assets' }),
          ),
        )
      }
      if (Option.isSome(startup)) startup.value.phase(StartupPhase.Views)
      await RuntimeObservation.capture(
        timing,
        /**
         * @throws {import('../../../foundation/failures/Failure.ts').FailureGroup<"view-refresh">} 派生视图刷新失败。
         * @throws {ToolkitException} 工作区失败。
         */
        (): Promise<void> =>
          RuntimeObservation.measure(
            RuntimeStage.ViewStartup,
            /**
             * @throws {import('../../../foundation/failures/Failure.ts').FailureGroup<"view-refresh">} 派生视图刷新失败。
             * @throws {ToolkitException} 工作区失败。
             */
            (): Promise<void> =>
              host.workspace.updates.start(
                Option.map(startup, (report: StartupReport): ViewRefreshObserver => ({
                  progress: report.viewProgress.bind(report),
                  delivering(): void {
                    report.phase(StartupPhase.ViewDelivery)
                  },
                })),
              ),
          ),
      )
      host.workspace.updates.listen()
      hostLogger.info(
        { event: 'host-startup', viewMode, performance: timing.snapshot() },
        'Host 已打开',
      )
      return host
    } catch (cause: unknown) {
      if (cause instanceof ToolkitException) {
        hostLogger.error(
          { event: 'host-startup', viewMode, performance: timing.snapshot(), err: cause },
          'Host 打开失败',
        )
        await host.close()
        throw cause
      } else {
        throw cause
      }
    }
  }

  /**
   * @anchor host-view-access
   * @throws {Failure<string, object>} Host 已关闭、零件身份无效或视图不是零件 TS。
   */
  // jscpd:ignore-start — TS 和 Canvas 是独立公开方法；工作区调度统一由 execute 提供。
  public readTs(deviceId: string): Promise<ReturnType<ProjectViewsPort['readTs']>> {
    return this.execute(
      /**
       * @throws {Failure<string, object>} 零件身份无效或视图不是零件 TS。
       */
      (workspace: WorkspaceModule): ReturnType<ProjectViewsPort['readTs']> =>
        workspace.views.readTs(deviceId),
    )
  }
  // jscpd:ignore-end

  /**
   * @anchor host-preview-display
   * @throws {Failure<string, object>} Host 已关闭或 Canvas 身份无效。
   */
  public canvasId(canvasRelativePath: string): Promise<string> {
    return this.execute(
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): string => workspace.entities.canvasId(canvasRelativePath),
    )
  }

  /**
   * @anchor host-view-access
   * @throws {Failure<string, object>} Host 已关闭或视图不是 Canvas TSX。
   */
  public readCanvas(canvasId: string): Promise<ReturnType<ProjectViewsPort['readCanvas']>> {
    return this.execute(
      /**
       * @throws {Failure<string, object>} 视图不是 Canvas TSX。
       */
      (workspace: WorkspaceModule): ReturnType<ProjectViewsPort['readCanvas']> =>
        workspace.views.readCanvas(canvasId),
    )
  }

  /**
   * @anchor backend-container-stack
   * @throws {Failure<string, object>} Host 已关闭或视图不可读。
   */
  public readView(
    viewRelativePath: string,
    signal: AbortSignal,
    operation: Option.Option<string>,
  ): Promise<ReturnType<ProjectViewsPort['read']>> {
    return this.execute(
      /**
       * @throws {Failure<string, object>} 视图路径无效、产物失败或不是可读视图。
       */
      (workspace: WorkspaceModule): Promise<ReturnType<ProjectViewsPort['read']>> =>
        RuntimeObservation.measure(
          RuntimeStage.ViewRead,
          /**
           * @throws {ToolkitException} 工作区失败。
           */
          (): Promise<ReturnType<ProjectViewsPort['read']>> =>
            workspace.updates.readView(viewRelativePath),
        ),
      Option.some(signal),
      operation,
      Option.some({
        success: (view: ReturnType<ProjectViewsPort['read']>): InvocationDetails =>
          Host.querySummary([view.sourceEntityId], [view.viewRelativePath], 1),
      }),
    )
  }

  /**
   * @anchor game-test-mcp
   * @throws {Failure<string, object>} Host 已关闭或游戏测试声明无效。
   */
  public runGameTest(
    testRelativePath: string,
    signal: AbortSignal,
    operation: string,
  ): Promise<GameScriptTestResult> {
    return this.executeQuery(
      signal,
      operation,
      /**
       * @throws {Failure<"game-test-declaration", { relativePath: string; line: number; }>} 用例声明无效。
       * @throws {Failure<"game-test-view", { relativePath: string; }>} 测试目标必须为零件 TS 视图。
       */
      (workspace: WorkspaceModule, current: AbortSignal): Promise<GameScriptTestResult> =>
        workspace.updates.runGameTest(testRelativePath, current),
      (result: GameScriptTestResult): InvocationDetails =>
        Host.querySummary([], [result.test_path, result.view_path], 1),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public gameTestSources(signal: AbortSignal, operation: string): Promise<readonly string[]> {
    return this.executeQuery(
      signal,
      operation,
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): readonly string[] => workspace.entities.gameTestSources(),
      (paths: readonly string[]): InvocationDetails => Host.querySummary([], paths, paths.length),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public managesSource(relativePath: string): Promise<boolean> {
    return this.execute(
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): boolean => workspace.entities.managedSource(relativePath),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或来源变更无效。
   */
  public patchSource(
    relativePath: string,
    transform: (text: string) => Promise<string>,
    signal: AbortSignal,
    operation: string,
  ): Promise<WorkspaceEditResult> {
    return this.applyEdit(
      signal,
      Option.some(operation),
      /**
       * @throws {Failure<string, object>} 来源路径或变更计划无效。
       */
      (editing: WorkspaceModule['editing']): Promise<EditingCandidate> =>
        editing.changeSource(relativePath, transform),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或测试源码写入失败。
   */
  public patchGameTestSource(
    relativePath: string,
    transform: (text: string) => Promise<string>,
    creation: Option.Option<string>,
    signal: AbortSignal,
    operation: string,
    patch: Option.Option<InvocationPatch>,
  ): Promise<boolean> {
    return this.execute(
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule, current: AbortSignal): Promise<boolean> =>
        workspace.updates.patchGameTestSource(
          /**
           * @throws {ToolkitException} 工作区失败。
           */
          (): Promise<boolean> => {
            current.throwIfAborted()
            return workspace.entities.patchGameTestSource(relativePath, transform, creation)
          },
        ),
      Option.some(signal),
      Option.some(operation),
      Option.none(),
      patch,
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或代码仓库视图无效。
   */
  // jscpd:ignore-start — 视图位置与诊断是不同端口的只读请求，共用 execute 的取消与生命周期。
  public readRepositoryLocation(
    sourceRelativePath: string,
    signal: AbortSignal,
  ): Promise<ReturnType<ProjectViewsPort['readRepositoryLocation']>> {
    return this.execute(
      /**
       * @throws {Failure<string, object>} 代码仓库视图交付类型不正确。
       */
      (workspace: WorkspaceModule): ReturnType<ProjectViewsPort['readRepositoryLocation']> =>
        workspace.views.readRepositoryLocation(sourceRelativePath),
      Option.some(signal),
    )
  }

  // jscpd:ignore-end

  /**
   * @anchor host-editing-dispatch
   * @throws {Failure<string, object>} Host 已关闭或视图编辑无效。
   */
  // jscpd:ignore-start — 三个具名写入口共享同一 Host 候选提交闭包。
  public patchView(
    viewRelativePath: string,
    transform: (
      view: ReturnType<ProjectViewsPort['read']>,
      record: (edit: ViewTextEdit) => void,
    ) => Promise<string>,
    signal: AbortSignal,
    operation: string,
    patch: Option.Option<InvocationPatch> = Option.none(),
    creation: Option.Option<string> = Option.none(),
  ): Promise<WorkspaceEditResult> {
    return this.applyEdit(
      signal,
      Option.some(operation),
      /**
       * @throws {Failure<string, object>} 视图路径、只读视图或载体创建无效。
       */
      (editing: WorkspaceModule['editing']): Promise<EditingCandidate> =>
        editing.changeView(viewRelativePath, transform, creation),
      patch,
    )
  }

  /**
   * @anchor host-editing-dispatch
   * @throws {Failure<string, object>} Host 已关闭或视图写入无效。
   */
  public writeView(
    viewRelativePath: string,
    text: string,
    signal: AbortSignal,
    operation: string,
    patch: Option.Option<InvocationPatch> = Option.none(),
  ): Promise<WorkspaceEditResult> {
    return this.patchView(
      viewRelativePath,
      (): Promise<string> => Promise.resolve(text),
      signal,
      operation,
      patch,
      Option.some(text),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或零件大纲无效。
   */
  public reorderDevice(
    deviceRelativePath: string,
    order: Parameters<EditingPort['reorderDevice']>[1],
    signal: AbortSignal,
    operation: string,
  ): Promise<WorkspaceEditResult> {
    return this.applyEdit(
      signal,
      Option.some(operation),
      /**
       * @throws {Failure<string, object>} 零件路径或变更计划无效。
       */
      (editing: WorkspaceModule['editing']): Promise<EditingCandidate> =>
        editing.reorderDevice(deviceRelativePath, order),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或重构目标无效。
   */
  public applyRefactor(
    action: Parameters<EditingPort['refactor']>[0],
    signal: AbortSignal,
    operation: string,
    patch: Option.Option<InvocationPatch> = Option.none(),
  ): Promise<WorkspaceEditResult> {
    return this.applyEdit(
      signal,
      Option.some(operation),
      /**
       * @throws {Failure<string, object>} 重构目标或变更计划无效。
       */
      (editing: WorkspaceModule['editing']): Promise<EditingCandidate> => editing.refactor(action),
      patch,
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或编辑提交失败。
   */
  private applyEdit(
    signal: AbortSignal,
    operation: Option.Option<string>,
    prepare: (editing: WorkspaceModule['editing']) => Promise<EditingCandidate>,
    patch: Option.Option<InvocationPatch> = Option.none(),
  ): Promise<WorkspaceEditResult> {
    return this.execute(
      /**
       * @throws {Failure<string, object>} 编辑提交失败。
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule, current: AbortSignal): Promise<WorkspaceEditResult> =>
        workspace.updates.commitEdit(
          /**
           * @throws {ToolkitException} 工作区失败。
           */
          (): Promise<EditingCandidate> => prepare(workspace.editing),
          Option.some(current),
        ),
      Option.some(signal),
      operation,
      Option.some({ success: Host.editSummary }),
      patch,
    )
  }
  // jscpd:ignore-end

  /**
   * @anchor backend-container-stack
   * @throws {Failure<string, object>} Host 已关闭。
   */
  // jscpd:ignore-start — 状态查询保留 Host 的统一可取消执行入口。
  public readWorkspaceStatus(signal: AbortSignal = this.lifetime.signal): Promise<WorkspaceStatus> {
    return this.execute(
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): WorkspaceStatus => workspace.status(),
      Option.some(signal),
    )
  }
  // jscpd:ignore-end

  /**
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  // jscpd:ignore-start — 记录与统计分别提供各自具名订阅。
  public invocationChanges(): Observable<readonly InvocationRecord[]> {
    this.assertOpen()
    return this.workspace.invocations.changes()
  }

  /**
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  public invocationStatisticsChanges(): Observable<readonly InvocationStatistics[]> {
    this.assertOpen()
    return this.workspace.invocations.statisticsChanges()
  }
  // jscpd:ignore-end

  /**
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  public readInvocation(invocationId: string): Promise<Option.Option<InvocationRecord>> {
    this.assertOpen()
    return Promise.resolve(this.workspace.invocations.read(invocationId))
  }

  /**
   * @anchor host-language-dispatch
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public languageDocument(
    documentRelativePath: string,
    text: string,
    textVersion: number,
    signal: AbortSignal,
  ): Promise<ReturnType<LanguageQueriesPort['document']>> {
    return this.execute(
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): ReturnType<LanguageQueriesPort['document']> =>
        workspace.language.document(documentRelativePath, text, textVersion),
      Option.some(signal),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public readCallGraph(
    request: Parameters<LanguageQueriesPort['graph']>[0],
    signal: AbortSignal,
    operation: string,
  ): Promise<GraphResult> {
    return this.executeQuery(
      signal,
      operation,
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): ReturnType<LanguageQueriesPort['graph']> =>
        workspace.language.graph(request),
      (result: GraphResult): InvocationDetails =>
        Host.querySummary(
          [...new Set(result.methods.map((method: GraphMethod): string => method.deviceId))],
          [...new Set(result.calls.map((call: GraphCall): string => call.relativePath))],
          result.stats.methods,
        ),
    )
  }

  /**
   * @anchor host-language-dispatch
   * @throws {Failure<string, object>} Host 已关闭或语言查询请求未知。
   */
  public query(
    request: Parameters<LanguageQueriesPort['query']>[0],
  ): Promise<ReturnType<LanguageQueriesPort['query']>> {
    return this.execute(
      /**
       * @throws {Failure<"language-query", {}>} 未知语言查询请求。
       */
      (workspace: WorkspaceModule): ReturnType<LanguageQueriesPort['query']> =>
        workspace.language.query(request),
      Option.some(request.signal),
    )
  }

  /**
   * @anchor host-diagnostics-dispatch
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public readDiagnostics(signal: AbortSignal, operation: string): Promise<WorkspaceLintResult> {
    return this.executeQuery(
      signal,
      operation,
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule, request: AbortSignal): Promise<WorkspaceLintResult> =>
        Host.waitFor(workspace.updates.readDiagnostics(), request),
      (result: WorkspaceLintResult): InvocationDetails => ({
        summary: Host.querySummary(
          [
            ...new Set(
              result.diagnostics.flatMap((item: WorkspaceLintDiagnostic): readonly string[] =>
                Option.toArray(item.methodKey),
              ),
            ),
          ],
          [
            ...new Set([
              ...result.diagnostics.map(
                (item: WorkspaceLintDiagnostic): string => item.location.sourceRelativePath,
              ),
              ...result.tsc.diagnostics.flatMap((item: TsCompilerDiagnostic): readonly string[] =>
                Option.toArray(item.sourceRelativePath),
              ),
            ]),
          ],
          result.diagnostics.length + result.tsc.diagnostics.length,
        ).summary,
        diagnostics: [
          ...result.diagnostics.map((item: WorkspaceLintDiagnostic): string => item.ruleId),
          ...result.tsc.diagnostics.map((item: TsCompilerDiagnostic): string => item.code),
        ],
      }),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public findEntities(
    request: Parameters<ProjectEntities['find']>[0],
    signal: AbortSignal,
    operation: string,
  ): Promise<readonly EntityMatch[]> {
    return this.executeQuery(
      signal,
      operation,
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): ReturnType<ProjectEntities['find']> =>
        workspace.entities.find(request),
      (matches: readonly EntityMatch[]): InvocationDetails =>
        Host.querySummary(
          matches.map((match: EntityMatch): string => match.id),
          matches.map((match: EntityMatch): string => match.relativePath),
          matches.length,
        ),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public readOutline(
    deviceRelativePath: string,
    signal: AbortSignal,
    operation: string,
  ): Promise<ReturnType<ProjectEntities['outline']>> {
    return this.executeQuery(
      signal,
      operation,
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): ReturnType<ProjectEntities['outline']> =>
        workspace.entities.outline(deviceRelativePath),
      (outline: ReturnType<ProjectEntities['outline']>): InvocationDetails =>
        Host.querySummary([outline.deviceId], [outline.deviceRelativePath], outline.groups.length),
    )
  }

  /**
   * @anchor host-diagnostics-dispatch
   * @throws {Failure<string, object>} Host 已关闭。
   */
  public inspect(
    request: DiagnosticRequest,
    signal: AbortSignal,
  ): Promise<ReturnType<DiagnosticsPort['inspect']>> {
    return this.execute(
      /**
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): ReturnType<DiagnosticsPort['inspect']> =>
        workspace.diagnostics.inspect(request),
      Option.some(signal),
    )
  }

  /**
   * @anchor host-editing-dispatch
   * @throws {Failure<string, object>} Host 已关闭或视图编辑请求未知。
   */
  public replace(request: EditingRequest, signal: AbortSignal): Promise<EditingCandidate> {
    return this.execute(
      /**
       * @throws {Failure<"editing", {}>} 未知视图编辑请求。
       * @throws {ToolkitException} 工作区失败。
       */
      (workspace: WorkspaceModule): Promise<EditingCandidate> => workspace.editing.replace(request),
      Option.some(signal),
    )
  }

  /**
   * @anchor host-editing-dispatch
   * @throws {Failure<string, object>} Host 已关闭或已确认素材无效。
   */
  public applyCanvasAssets(
    request: Parameters<EditingPort['applyCanvasAssets']>[0],
    signal: AbortSignal,
  ): Promise<WorkspaceEditResult> {
    return this.commitCanvasAssets(
      signal,
      /**
       * @throws {Failure<string, object>} 已确认素材或 Canvas 资产无效。
       */
      (editing: WorkspaceModule['editing']): Promise<EditingCandidate> =>
        editing.applyCanvasAssets(request),
    )
  }

  // jscpd:ignore-start — 直接选材带读取基准，已确认素材带 GUID，两个具名入口共用一次提交和调用记录。
  /**
   * @throws {Failure<string, object>} Host 已关闭或 Canvas 选材无效。
   */
  public applyCanvasSelection(
    request: Parameters<EditingPort['applySelection']>[0],
    signal: AbortSignal,
  ): Promise<WorkspaceEditResult> {
    return this.commitCanvasAssets(
      signal,
      /**
       * @throws {Failure<string, object>} Canvas 资产 GUID 或放置无效。
       */
      (editing: WorkspaceModule['editing']): Promise<EditingCandidate> =>
        editing.applySelection(request),
    )
  }

  // jscpd:ignore-end

  /**
   * @throws {Failure<string, object>} Host 已关闭或 Canvas 资产提交失败。
   */
  private commitCanvasAssets(
    signal: AbortSignal,
    prepare: (editing: WorkspaceModule['editing']) => Promise<EditingCandidate>,
  ): Promise<WorkspaceEditResult> {
    return this.applyEdit(signal, Option.some('apply_canvas_assets'), prepare)
  }

  /**
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  public assetCapabilities(): Option.Option<ReturnType<AssetTasks['capabilities']>> {
    this.assertOpen()
    return Option.map(this.assets, (assets: AssetTasks): ReturnType<AssetTasks['capabilities']> =>
      assets.capabilities(),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或生成能力未配置。
   */
  public submitAsset(
    request: Parameters<AssetTasks['submit']>[0],
    signal: AbortSignal,
  ): Promise<AssetTaskStatus> {
    return this.assetStatus(
      'submit_asset_task',
      signal,
      /**
       * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或生成能力未配置。
       */
      (assets: AssetTasks): AssetTaskStatus => assets.submit(request),
      Option.none(),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或任务不存在。
   */
  public readAsset(taskId: string, signal: AbortSignal): Promise<AssetTaskStatus> {
    return this.assetStatus(
      'read_asset_task',
      signal,
      /**
       * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或任务不存在。
       */
      (assets: AssetTasks): AssetTaskStatus => assets.status(taskId),
      Option.some(new AssetInvocationSummary(taskId, Option.none(), 'read')),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或资产任务失败。
   */
  private assetStatus(
    operation: string,
    signal: AbortSignal,
    status: (assets: AssetTasks) => AssetTaskStatus,
    failure: Option.Option<AssetInvocationSummary>,
  ): Promise<AssetTaskStatus> {
    return this.execute(
      /**
       * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或任务不可用。
       */
      (): AssetTaskStatus => status(this.requireAssets()),
      Option.some(signal),
      Option.some(operation),
      Host.assetProjection(Host.assetStatusSummary, failure),
    )
  }

  // jscpd:ignore-start — 取消与丢弃走同一 Host.execute 合同，资产操作本身不同。
  /**
   * @throws {Failure<string, object>} Host 已关闭。
   * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或任务不可取消。
   * @throws {import('../../../assets/delivery/candidate_lifecycle/tasks/AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
   */
  public cancelAsset(taskId: string, signal: AbortSignal): Promise<Option.Option<boolean>> {
    return this.execute(
      /**
       * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或任务不可取消。
       * @throws {import('../../../assets/delivery/candidate_lifecycle/tasks/AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
       */
      (_workspace: WorkspaceModule, current: AbortSignal): Promise<Option.Option<boolean>> =>
        this.requireAssets().cancel(taskId, current),
      Option.some(signal),
      Option.some('cancel_asset_task'),
      Host.assetProjection(
        (): InvocationDetails => ({
          summary: new AssetInvocationSummary(taskId, Option.none(), 'canceled'),
          diagnostics: [],
        }),
        Option.some(new AssetInvocationSummary(taskId, Option.none(), 'cancel')),
      ),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或任务不可丢弃。
   */
  public discardAsset(taskId: string, signal: AbortSignal): Promise<void> {
    return this.execute(
      /**
       * @throws {Failure<"asset-task", object>} 资产任务服务已关闭或任务不可丢弃。
       */
      (): Promise<void> => this.requireAssets().discard(taskId),
      Option.some(signal),
      Option.some('discard_asset_task'),
      Host.assetProjection(
        (): InvocationDetails => ({
          summary: new AssetInvocationSummary(taskId, Option.none(), 'discarded'),
          diagnostics: [],
        }),
        Option.some(new AssetInvocationSummary(taskId, Option.none(), 'discard')),
      ),
    )
  }
  // jscpd:ignore-end

  /**
   * @throws {Failure<string, object>} Host 已关闭。
   * @throws {Failure<"asset-task", object>} 资产任务、候选不可用或不是九宫格。
   */
  public previewAsset(
    taskId: string,
    candidateId: string,
    sizes: Parameters<AssetTasks['renderSlice']>[2],
    signal: AbortSignal,
  ): Promise<Awaited<ReturnType<AssetTasks['renderSlice']>>> {
    return this.execute(
      /**
       * @throws {Failure<"asset-task", object>} 资产任务、候选不可用或不是九宫格。
       */
      (_workspace: WorkspaceModule, current: AbortSignal): ReturnType<AssetTasks['renderSlice']> =>
        this.requireAssets().renderSlice(taskId, candidateId, sizes, current),
      Option.some(signal),
      Option.some('preview_asset_slice'),
      Host.assetProjection(
        (): InvocationDetails => ({
          summary: new AssetInvocationSummary(taskId, Option.some(candidateId), 'previewed'),
          diagnostics: [],
        }),
        Option.some(new AssetInvocationSummary(taskId, Option.some(candidateId), 'preview')),
      ),
    )
  }

  private requireAssets(): AssetTasks {
    return Option.getOrThrowWith(
      this.assets,
      (): Error => new Failure('asset-task', '资产生成未启用', {}),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或导入提交失败。
   * @throws {Failure<"asset-task", object>} 资产任务或候选不可用。
   * @throws {import('../../../assets/delivery/candidate_lifecycle/tasks/AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
   */
  public async confirmAsset(
    request: ConfirmAssetTask,
    signal: AbortSignal,
  ): Promise<ConfirmedAssetImport<WorkspaceEditResult>> {
    signal.throwIfAborted()
    const accepted: Promise<ConfirmedAssetImport<WorkspaceEditResult>> = this.execute(
      /**
       * @throws {Failure<"asset-task", object>} 资产任务或候选不可用。
       * @throws {import('../../../assets/delivery/candidate_lifecycle/tasks/AssetTaskLifecycle.ts').AssetTaskTransitionFailure} 状态转换不合法。
       */
      (workspace: WorkspaceModule): Promise<ConfirmedAssetImport<WorkspaceEditResult>> =>
        this.requireAssets().confirmImport(
          request,
          /**
           * @throws {Failure<string, object>} 导入目标路径或素材无效。
           * @throws {ToolkitException} 工作区失败。
           */
          (input: Parameters<EditingPort['importAsset']>[0]): Promise<WorkspaceEditResult> =>
            workspace.updates.commitEdit(
              /**
               * @throws {ToolkitException} 工作区失败。
               */
              (): Promise<EditingCandidate> => workspace.editing.importAsset(input),
              Option.none(),
            ),
        ),
      Option.none(),
      Option.some('confirm_asset_task'),
      Host.assetProjection(
        (result: ConfirmedAssetImport<WorkspaceEditResult>): InvocationDetails => ({
          summary: new AssetInvocationSummary(
            request.taskId,
            Option.some(request.candidateId),
            'confirmed',
            result.resources.map((resource: AssetResource): string => resource.guid),
          ),
          diagnostics: Host.editSummary(result.edit).diagnostics,
        }),
        Option.some(
          new AssetInvocationSummary(request.taskId, Option.some(request.candidateId), 'confirm'),
        ),
      ),
    )
    // 确认已经受理，调用方取消只结束等待，提交和实际终态仍归工作区。
    return Host.waitFor(accepted, signal)
  }

  private static async waitFor<T>(accepted: Promise<T>, signal: AbortSignal): Promise<T> {
    const canceled: PromiseWithResolvers<never> = Promise.withResolvers<never>()
    const abort: () => void = (): void => {
      canceled.reject(signal.reason)
    }
    signal.addEventListener('abort', abort, { once: true })
    try {
      return await Promise.race([accepted, canceled.promise])
    } finally {
      signal.removeEventListener('abort', abort)
    }
  }

  /**
   * @anchor host-editing-dispatch
   * @throws {Failure<string, object>} Host 已关闭或改名目标无效。
   */
  // jscpd:ignore-start — 重命名返回待提交候选，预览打开返回展示订阅，生命周期统一由 execute 管理。
  public prepareRefactor(
    request: Parameters<EditingPort['rename']>[0],
    signal: AbortSignal,
  ): Promise<EditingCandidate> {
    return this.execute(
      /**
       * @throws {Failure<string, object>} 改名目标或变更计划无效。
       */
      (workspace: WorkspaceModule): Promise<EditingCandidate> => workspace.editing.rename(request),
      Option.some(signal),
    )
  }

  // jscpd:ignore-end

  /**
   * @anchor host-editing-dispatch
   * @throws {Failure<string, object>} Host 已关闭或提交失败。
   */
  public commit(candidate: EditingCandidate, signal: AbortSignal): Promise<WorkspaceEditResult> {
    return this.applyEdit(
      signal,
      Option.none(),
      (_editing: WorkspaceModule['editing']): Promise<EditingCandidate> =>
        Promise.resolve(candidate),
    )
  }

  /** @anchor host-lifecycle */
  public async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    this.lifetime.abort()
    try {
      await Promise.allSettled(this.requests)
      if (Option.isSome(this.assets)) await this.assets.value.close()
    } finally {
      await this.application.close()
    }
    this.logger.info('Host 已关闭')
  }

  /**
   * @anchor host-preview-display-dispatch
   * @throws {Failure<string, object>} Host 已关闭或预览无法打开。
   */
  public openPreview(
    request: OpenCanvasPreviewRequest,
    signal: AbortSignal,
  ): Promise<CanvasPreviewDisplay> {
    return this.execute(
      /**
       * @throws {Failure<string, object>} 预览缺少后端或 Canvas 无法渲染。
       */
      (workspace: WorkspaceModule): Promise<CanvasPreviewDisplay> =>
        workspace.updates.openPreview(request),
      Option.some(signal),
    )
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或修订无法渲染。
   */
  public renderCanvasRevision(
    bytes: Uint8Array,
    viewport: OpenCanvasPreviewRequest['viewport'],
    signal: AbortSignal,
  ): Promise<CanvasPreviewSnapshot> {
    return this.execute(
      /**
       * @throws {Failure<string, object>} 预览缺少后端或修订无法渲染。
       */
      (workspace: WorkspaceModule): Promise<CanvasPreviewSnapshot> =>
        workspace.updates.renderCanvasRevision(bytes, viewport),
      Option.some(signal),
    )
  }

  /**
   * @anchor host-lifecycle
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  private assertOpen(): void {
    if (this.closed) throw new Failure('host', 'Host 已关闭', {})
  }

  /**
   * @anchor host-lifecycle
   * @anchor workspace-computation-concurrency
   * @throws {Failure<string, object>} Host 已关闭或调用记录无效。
   */
  private async execute<T>(
    operation: (workspace: WorkspaceModule, signal: AbortSignal) => T,
    signal: Option.Option<AbortSignal> = Option.none(),
    operationName: Option.Option<string> = Option.none(),
    projection: Option.Option<InvocationProjection<Awaited<T>>> = Option.none(),
    patch: Option.Option<InvocationPatch> = Option.none(),
  ): Promise<Awaited<T>> {
    this.assertOpen()
    const requestSignal: AbortSignal = Option.isSome(signal)
      ? AbortSignal.any([this.lifetime.signal, signal.value])
      : this.lifetime.signal
    const request: () => Promise<Awaited<T>> = async (): Promise<Awaited<T>> => {
      requestSignal.throwIfAborted()
      return await operation(this.workspace, requestSignal)
    }
    const timing: RuntimePerformance = new RuntimePerformance()
    const task: Promise<Awaited<T>> = Option.isSome(operationName)
      ? RuntimeObservation.capture(timing, (): Promise<Awaited<T>> =>
          this.workspace.invocations.track(operationName.value, patch, request, projection, timing),
        )
      : request()
    this.requests.add(task)
    try {
      return await task
    } finally {
      this.requests.delete(task)
    }
  }

  /**
   * @throws {Failure<string, object>} Host 已关闭或查询失败。
   */
  private executeQuery<T>(
    signal: AbortSignal,
    operation: string,
    query: (workspace: WorkspaceModule, signal: AbortSignal) => T,
    success: (result: Awaited<T>) => InvocationDetails,
  ): Promise<Awaited<T>> {
    return this.execute(
      query,
      Option.some(signal),
      Option.some(operation),
      Option.some({ success }),
    )
  }

  private static querySummary(
    entityIds: readonly string[],
    relativePaths: readonly string[],
    count: number,
  ): InvocationDetails {
    return { summary: new QueryInvocationSummary(entityIds, relativePaths, count), diagnostics: [] }
  }

  private static editSummary(this: void, result: WorkspaceEditResult): InvocationDetails {
    return {
      summary: new EditInvocationSummary(
        [...result.reread.updatedEntityIds, ...result.reread.removedEntityIds],
        result.changedRelativePaths,
        result.written,
      ),
      diagnostics: result.diagnosticChanges.added.map(
        (entry: (typeof result.diagnosticChanges.added)[number]): string =>
          entry.relativePath + ': ' + entry.message,
      ),
    }
  }

  private static assetProjection<T>(
    success: (result: T) => InvocationDetails,
    failure: Option.Option<InvocationSummary>,
  ): Option.Option<InvocationProjection<T>> {
    return Option.some(new RedactedInvocationProjection(success, failure))
  }

  private static assetStatusSummary(this: void, result: AssetTaskStatus): InvocationDetails {
    return {
      summary: new AssetInvocationSummary(
        result.taskId,
        Option.map(result.candidate, (candidate: AssetCandidate): string => candidate.candidateId),
        result.status,
        Option.toArray(result.confirmation).flatMap(
          (confirmation: Option.Option.Value<AssetTaskStatus['confirmation']>): readonly string[] =>
            confirmation.resources.map((resource: AssetResource): string => resource.guid),
        ),
      ),
      diagnostics: result.diagnostics.length === 0 ? [] : ['asset-task:' + result.status],
    }
  }
}
