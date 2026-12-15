import type {} from '../../../../foundation/failures/Failure.ts'
import {
  RuntimeObservation,
  RuntimeStage,
} from '../../../compute/performance/RuntimePerformance.ts'
import type { Provider } from '@nestjs/common'

import type { FormatEntity } from '../../../state/entities/formats/FormatEntity.ts'

import { Option } from 'effect'
import type { Logger } from 'pino'

import { WorkspaceDisplays } from '../../../delivery/inspection/preview/WorkspaceDisplays.ts'
import { ProjectEntities } from '../../../state/entities/ProjectEntities.ts'

import { Compute } from '../../../compute/WorkspaceCompute.ts'
import { TsViewConversionAdapter } from '../../../delivery/presentation/conversion/ts/TsViewConversion.ts'
import { CanvasConversionService } from '../../../delivery/presentation/conversion/canvas/CanvasConversion.ts'
import { CanvasViewConversionAdapter } from '../../../delivery/presentation/conversion/tsx/CanvasViewConversion.ts'
import {
  ProjectViewsService,
  type ProjectViewsPort,
  ViewMode,
} from '../../../delivery/presentation/views/ProjectViews.ts'
import { StaticWorkspaceResources } from '../../../delivery/resources/StaticWorkspaceResources.ts'
import {
  DiagnosticsService,
  type DiagnosticsPort,
} from '../../../delivery/inspection/diagnostics/Diagnostics.ts'
import { LanguageQueriesService } from '../../../delivery/presentation/language/LanguageQueries.ts'
import {
  EditingService,
  type EditCanvasValidation,
  type EditCanvasInput,
  type ValidatedEditCanvas,
} from '../../../delivery/authoring/editing/Editing.ts'
import {
  CanvasPreviewService,
  type CanvasPreviewResources,
} from '../../../delivery/inspection/preview/CanvasPreview.ts'
import { CanvasPreviewInputs } from '../../../delivery/inspection/preview/CanvasPreviewInputs.ts'

/** @anchor workspace-service-stack */
export class DeliveryProviders {
  private constructor() {}
  public static register(
    mode: ViewMode,
    logger: Logger,
    canvasPublish: Option.Option<CanvasPreviewResources>,
    startup: AsyncDisposableStack,
  ): Provider[] {
    return [
      {
        provide: CanvasConversionService,
        inject: [Compute],
        useFactory: (compute: Compute): CanvasConversionService =>
          new CanvasConversionService(compute),
      },
      {
        provide: TsViewConversionAdapter,
        inject: [Compute],
        useFactory: (compute: Compute): TsViewConversionAdapter =>
          new TsViewConversionAdapter(compute),
      },
      {
        provide: CanvasViewConversionAdapter,
        inject: [CanvasConversionService],
        useFactory: (canvas: CanvasConversionService): CanvasViewConversionAdapter =>
          new CanvasViewConversionAdapter(canvas),
      },
      {
        provide: CanvasPreviewService,
        inject: [ProjectEntities],
        useFactory: async (entities: ProjectEntities): Promise<CanvasPreviewService> =>
          startup.use(await CanvasPreviewService.open(entities, logger)),
      },
      {
        provide: StaticWorkspaceResources,
        inject: [ProjectEntities],
        useFactory:
          /**
           * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
           */
          async (entities: ProjectEntities): Promise<StaticWorkspaceResources> =>
            startup.use(
              await StaticWorkspaceResources.open(
                await ProjectViewsService.createStaticReferences(entities),
                Option.isSome(entities.sdkDeclaration),
                canvasPublish,
              ),
            ),
      },
      {
        provide: ProjectViewsService,
        inject: [
          ProjectEntities,
          TsViewConversionAdapter,
          CanvasViewConversionAdapter,
          CanvasPreviewService,
          Compute,
          StaticWorkspaceResources,
        ],
        useFactory: (
          entities: ProjectEntities,
          ts: TsViewConversionAdapter,
          canvas: CanvasViewConversionAdapter,
          preview: CanvasPreviewService,
          compute: Compute,
          resources: StaticWorkspaceResources,
        ): ProjectViewsService =>
          ProjectViewsService.create(
            mode,
            entities,
            ts,
            canvas,
            preview,
            compute,
            resources,
            mode === ViewMode.Files
              ? (
                  /**
                   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
                   */
                  products: ReadonlyMap<string, Promise<FormatEntity>>,
                ): Promise<void> =>
                  RuntimeObservation.measure(
                    RuntimeStage.ViewDelivery,
                    /**
                     * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
                     */
                    (): Promise<void> => entities.commitDerived(products),
                  )
              : (_products: ReadonlyMap<string, Promise<FormatEntity>>): Promise<void> =>
                  Promise.resolve(),
          ),
      },
      {
        provide: DiagnosticsService,
        inject: [ProjectEntities, StaticWorkspaceResources],
        useFactory: (
          entities: ProjectEntities,
          resources: StaticWorkspaceResources,
        ): DiagnosticsService => startup.use(DiagnosticsService.open(entities, resources)),
      },
      {
        provide: LanguageQueriesService,
        inject: [DiagnosticsService, ProjectViewsService],
        useFactory: (
          diagnostics: DiagnosticsPort,
          views: ProjectViewsPort,
        ): LanguageQueriesService => new LanguageQueriesService(diagnostics, views),
      },
      {
        provide: EditingService,
        inject: [
          ProjectEntities,
          ProjectViewsService,
          TsViewConversionAdapter,
          CanvasViewConversionAdapter,
          CanvasPreviewService,
          Compute,
        ],
        useFactory: (
          entities: ProjectEntities,
          views: ProjectViewsPort,
          ts: TsViewConversionAdapter,
          canvas: CanvasViewConversionAdapter,
          preview: CanvasPreviewService,
          compute: Compute,
        ): EditingService =>
          new EditingService(
            entities,
            views.read.bind(views),
            {
              fromTs: ts.fromTs.bind(ts),
              fromTsx: canvas.fromTsx.bind(canvas),
              createCanvas: canvas.createCanvas.bind(canvas),
            },
            DeliveryProviders.canvasValidation(canvasPublish, preview, compute),
          ),
      },
      {
        provide: WorkspaceDisplays,
        inject: [ProjectEntities, ProjectViewsService, CanvasPreviewService],
        useFactory: (
          entities: ProjectEntities,
          views: ProjectViewsPort,
          preview: CanvasPreviewService,
        ): WorkspaceDisplays =>
          startup.use(
            new WorkspaceDisplays(entities, views.readCanvas.bind(views), preview, canvasPublish),
          ),
      },
    ]
  }
  private static canvasValidation(
    resources: Option.Option<CanvasPreviewResources>,
    preview: CanvasPreviewService,
    compute: Compute,
  ): Option.Option<EditCanvasValidation> {
    return Option.map(
      resources,
      /**
       * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} Canvas 预览渲染失败。
       */
      ({ backend, fonts }: CanvasPreviewResources): EditCanvasValidation =>
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (
          view: EditCanvasInput,
          snapshot: Parameters<EditCanvasValidation>[1],
          signal: Option.Option<AbortSignal>,
        ): Promise<ValidatedEditCanvas> =>
          compute.render(
            /**
             * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
             */
            async (): Promise<ValidatedEditCanvas> =>
              preview.render(
                CanvasPreviewInputs.firstFrame(view, fonts),
                await backend(),
                snapshot,
              ),
            signal,
          ),
    )
  }
}
