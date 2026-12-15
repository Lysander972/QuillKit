import { DeliveryProviders } from './delivery/DeliveryProviders.ts'
import { performance } from 'node:perf_hooks'

import type { DynamicModule, INestApplicationContext } from '@nestjs/common'
import { Option } from 'effect'
import type { Logger } from 'pino'
import {
  RuntimeObservation,
  RuntimePerformance,
  RuntimeStage,
} from '../../compute/performance/RuntimePerformance.ts'
import { WorkspaceUpdates } from './WorkspaceUpdates.ts'
import { WorkspaceDisplays } from '../../delivery/inspection/preview/WorkspaceDisplays.ts'
import { ProjectEntities } from '../../state/entities/ProjectEntities.ts'
import { PlatformFiles } from '../../state/files/PlatformFiles.ts'
import { ProjectFiles } from '../../state/files/ProjectFiles.ts'
import { ProjectWatcher } from '../../state/files/ProjectWatcher.ts'
import { Compute, WorkspaceCompute } from '../../compute/WorkspaceCompute.ts'

import {
  ProjectViewsService,
  type ProjectViewsPort,
  ViewMode,
} from '../../delivery/presentation/views/ProjectViews.ts'

import {
  DiagnosticsService,
  type DiagnosticsPort,
} from '../../delivery/inspection/diagnostics/Diagnostics.ts'
import {
  LanguageQueriesService,
  type LanguageQueriesPort,
} from '../../delivery/presentation/language/LanguageQueries.ts'
import { EditingService, type EditingPort } from '../../delivery/authoring/editing/Editing.ts'
import { type CanvasPreviewResources } from '../../delivery/inspection/preview/CanvasPreview.ts'

import {
  InvocationRecordsService,
  type InvocationRecordsPort,
} from './invocations/InvocationRecords.ts'
import type { WorkspaceStatus } from './WorkspaceStatus.ts'

/** @ioc-factory WorkspaceService.register */
class WorkspaceResources {
  declare private readonly nominal: never
  public constructor(private readonly resources: AsyncDisposableStack) {}

  /** @passthrough-exempt Nest 销毁钩子将工作区资源的释放交给创建时登记的异步释放栈。 */
  public onModuleDestroy(): Promise<void> {
    return this.resources.disposeAsync()
  }
}

interface WorkspaceInvocations {
  readonly changes: InvocationRecordsPort['changes']
  readonly read: InvocationRecordsPort['read']
  readonly statisticsChanges: InvocationRecordsPort['statisticsChanges']
  readonly track: InvocationRecordsPort['track']
}

/**
 * @anchor workspace-service-stack
 * @ioc-factory WorkspaceService.register
 */
export class WorkspaceModule {
  declare private readonly nominal: never

  public readonly entities: Pick<ProjectEntities, 'settings' | 'canvasId' | 'find' | 'outline'> &
    Pick<ProjectEntities, 'managedSource'> &
    Pick<ProjectEntities, 'gameTestSources'> &
    Pick<ProjectEntities, 'patchGameTestSource'>
  public readonly editing: Omit<EditingPort, 'commit'>
  public readonly views: Pick<
    ProjectViewsPort,
    'mode' | 'read' | 'readTs' | 'readCanvas' | 'readRepositoryLocation'
  >
  public readonly diagnostics: Pick<DiagnosticsPort, 'read' | 'inspect'>
  public readonly invocations: WorkspaceInvocations

  /** @anchor workspace-service-stack */
  public constructor(
    entities: ProjectEntities,
    views: ProjectViewsPort,
    diagnostics: DiagnosticsPort,
    editing: EditingPort,
    public readonly updates: WorkspaceUpdates,
    public readonly language: LanguageQueriesPort,
    invocations: InvocationRecordsPort,
  ) {
    this.entities = entities
    this.editing = editing
    this.views = views
    this.diagnostics = diagnostics
    this.invocations = invocations
  }

  /**
   * @anchor workspace-service-stack
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public status(): WorkspaceStatus {
    return { viewMode: this.views.mode, settings: this.entities.settings() }
  }
}

export interface WorkspaceOptions {
  readonly initialTree: NonNullable<Parameters<typeof ProjectFiles.open>[1]>
  readonly workspaceFullPath: string
  readonly mode: ViewMode
  readonly logger: Logger
  readonly sdk: NonNullable<Parameters<typeof ProjectEntities.make>[1]>
  readonly canvasPublish: Option.Option<CanvasPreviewResources>
  readonly computeWorker: URL
  readonly timing: RuntimePerformance
}

/** @anchor workspace-service-stack */
export class WorkspaceService {
  declare private readonly nominal: never

  public static async open(options: WorkspaceOptions): Promise<INestApplicationContext> {
    // Nest 在模块初始化时执行装饰器，发行包必须先加载其元数据运行时。
    await import('reflect-metadata')
    const { NestFactory }: typeof import('@nestjs/core') = await import('@nestjs/core')
    const resources: AsyncDisposableStack = new AsyncDisposableStack()
    try {
      return await NestFactory.createApplicationContext(
        WorkspaceService.register(options, resources),
        {
          logger: false,
          abortOnError: false,
        },
      )
    } catch (error: unknown) {
      await resources.disposeAsync()
      throw error
    }
  }

  /**
   * @anchor workspace-service-stack
   * @anchor workspace-state-cache-inventory
   */
  private static register(options: WorkspaceOptions, startup: AsyncDisposableStack): DynamicModule {
    const {
      workspaceFullPath,
      mode,
      logger,
      sdk,
      canvasPublish,
      computeWorker,
      timing,
    }: WorkspaceOptions = options
    return {
      module: WorkspaceService,
      providers: [
        {
          provide: WorkspaceResources,
          useFactory: (): WorkspaceResources => new WorkspaceResources(startup),
        },
        {
          provide: Compute,
          useFactory: (): Compute => startup.use(WorkspaceCompute.open(computeWorker, logger)),
        },
        {
          provide: PlatformFiles,
          inject: [Compute],
          useFactory: (compute: Compute): Promise<PlatformFiles> =>
            PlatformFiles.open(workspaceFullPath, compute.ioParallelism),
        },
        {
          provide: ProjectFiles,
          inject: [PlatformFiles],
          useFactory: (platform: PlatformFiles): ProjectFiles =>
            ProjectFiles.open(platform, options.initialTree),
        },
        {
          provide: ProjectWatcher,
          inject: [PlatformFiles],
          useFactory: async (platform: PlatformFiles): Promise<ProjectWatcher> => {
            const started: number = performance.now()
            const watcher: ProjectWatcher = await ProjectWatcher.make(platform.rootFullPath)
            timing.record(RuntimeStage.WatchReady, performance.now() - started)
            return startup.use(watcher)
          },
        },
        {
          provide: ProjectEntities,
          // 监听就绪是首扫的前置条件，期间的事件由监听器合并。
          inject: [ProjectFiles, ProjectWatcher],
          useFactory: async (
            files: ProjectFiles,
            _watcher: ProjectWatcher,
          ): Promise<ProjectEntities> => {
            const started: number = performance.now()
            const entities: ProjectEntities = await RuntimeObservation.capture(
              timing,
              /**
               * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
               */
              (): Promise<ProjectEntities> => ProjectEntities.make(files, sdk),
            )
            timing.record(RuntimeStage.EntityInitialScan, performance.now() - started)
            return startup.use(entities)
          },
        },
        ...DeliveryProviders.register(mode, logger, canvasPublish, startup),
        {
          provide: WorkspaceUpdates,
          inject: [
            ProjectEntities,
            ProjectViewsService,
            ProjectWatcher,
            EditingService,
            WorkspaceDisplays,
            LanguageQueriesService,
            DiagnosticsService,
          ],
          useFactory: (
            entities: ProjectEntities,
            views: ProjectViewsPort,
            watcher: ProjectWatcher,
            editing: EditingPort,
            displays: WorkspaceDisplays,
            language: LanguageQueriesPort,
            diagnostics: DiagnosticsPort,
          ): WorkspaceUpdates =>
            startup.use(
              new WorkspaceUpdates(
                entities,
                views,
                watcher,
                editing,
                displays,
                language,
                diagnostics,
                logger,
              ),
            ),
        },
        {
          provide: InvocationRecordsService,
          useFactory: (): InvocationRecordsService =>
            startup.use(InvocationRecordsService.open(logger.child({ module: 'invocations' }))),
        },
        {
          provide: WorkspaceModule,
          inject: [
            ProjectEntities,
            ProjectViewsService,
            DiagnosticsService,
            EditingService,
            WorkspaceUpdates,
            LanguageQueriesService,
            InvocationRecordsService,
          ],
          useFactory: (
            entities: ProjectEntities,
            views: ProjectViewsPort,
            diagnostics: DiagnosticsPort,
            editing: EditingPort,
            updates: WorkspaceUpdates,
            language: LanguageQueriesPort,
            invocations: InvocationRecordsPort,
          ): WorkspaceModule =>
            new WorkspaceModule(
              entities,
              views,
              diagnostics,
              editing,
              updates,
              language,
              invocations,
            ),
        },
      ],
    }
  }
}
