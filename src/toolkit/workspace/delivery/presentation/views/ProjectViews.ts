import { Failure, WorkspaceFailure } from '../../../../foundation/failures/Failure.ts'
import { Option, Result } from 'effect'
import { posix } from 'node:path'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import {
  LogicalCarrier,
  LogicalEntity,
  type LogicalEntitySnapshot,
} from '../../../../project/LogicalEntities.ts'
import type { ProjectEntities } from '../../../state/entities/ProjectEntities.ts'
import { DerivedViewPaths } from '../../../../project/DerivedViewPaths.ts'
import {
  RuntimeObservation,
  RuntimeStage,
} from '../../../compute/performance/RuntimePerformance.ts'
import type { EntitySemanticSnapshot } from '../../../state/entities/sources/EntityReadBaseline.ts'
import type { EntityRefreshResult } from '../../../state/entities/ProjectEntities.ts'
import type { FormatEntity } from '../../../state/entities/formats/FormatEntity.ts'
import type { CanvasPreviewPort } from '../../inspection/preview/CanvasPreview.ts'
import {
  CanvasViewEntity,
  ReferenceViewEntity,
  RepositoryViewEntity,
  TsViewEntity,
  ToolkitEntity,
} from '../../../state/entities/formats/ToolkitEntity.ts'
import type { TsViewConversionPort } from '../conversion/ts/TsViewConversion.ts'
import type { CanvasViewConversionPort } from '../conversion/tsx/CanvasViewConversion.ts'
import { ScriptReferences } from './references/ScriptReferences.ts'
import { CanvasRendererReference } from './references/CanvasRendererReference.ts'
import { CanvasTypesReference } from './references/ToolkitSupportReferences.ts'
import type { StaticWorkspaceResources } from '../../resources/StaticWorkspaceResources.ts'
import { CanvasViewArtifacts } from './artifacts/CanvasViewArtifacts.ts'
import type { ViewDeclaration, ViewDefinition } from './artifacts/ViewDeclaration.ts'
import { type Compute } from '../../../compute/WorkspaceCompute.ts'
import { LogicalEntityId, LogicalEntityKind } from '../../../../project/LogicalEntities.ts'
import { ViewKind } from './artifacts/ViewDeclaration.ts'

interface RepositoryLocation {
  readonly relativePath: string
  readonly line: number
}

/** @anchor view-service-contract */
export enum ViewMode {
  Files = 'files',
  Memory = 'memory',
}

interface PublishedDeclaration extends ViewDeclaration {
  readonly semantics: Option.Option<EntitySemanticSnapshot>
}

export interface ViewGeneration {
  readonly failures: ReadonlyMap<string, Error>
  readonly semantics: Option.Option<EntitySemanticSnapshot>
  readonly products: ReadonlyMap<string, FormatEntity>
  readonly canvases: ReadonlyMap<string, string>
}

export interface ViewProgress {
  readonly completed: number
  readonly total: number
}

export interface ViewRefreshObserver {
  progress(progress: ViewProgress): void
  delivering(): void
}

export class ViewNotFound extends Failure<'view-not-found', { readonly viewRelativePath: string }> {
  declare private readonly nominal: never

  public constructor(viewRelativePath: string) {
    super('view-not-found', '找不到视图：' + viewRelativePath, { viewRelativePath })
  }
}

/** @anchor view-service-contract */
export interface ProjectViewsPort {
  readonly mode: ViewMode
  readonly generation: ViewGeneration
  /**
   * @throws {Failure<string, object>} 视图路径无效、产物失败或不是可读视图。
   */
  read(viewRelativePath: string): ToolkitEntity
  /**
   * @throws {Failure<"game-test-view", { relativePath: string; }>} 测试目标必须为零件 TS 视图。
   */
  readScriptTestView(viewRelativePath: string): TsViewEntity
  /**
   * @throws {Failure<"project-views", {}>} 代码仓库视图交付类型不正确。
   */
  readRepositoryLocation(sourceRelativePath: string): RepositoryLocation
  /** @anchor view-service-contract */
  findTs(artifactRelativePath: string): Option.Option<TsViewEntity>
  /** @anchor view-service-contract */
  /**
   * @throws {Failure<string, object>} 零件身份无效或视图不是零件 TS。
   */
  readTs(deviceId: string): TsViewEntity
  /**
   * @anchor view-service-contract
   * @anchor canvas-render-view-isolation
   */
  /**
   * @throws {Failure<"project-views", { canvasId: string; }>} 视图不是 Canvas TSX。
   */
  readCanvas(canvasId: string): CanvasViewEntity
  /**
   * @anchor view-service-contract
   * @anchor view-refresh-data-contract
   */
  refresh(
    input: EntityRefreshResult,
    observer: Option.Option<ViewRefreshObserver>,
  ): Promise<readonly Error[]>
}

/** @anchor view-service-contract */
/** @ioc-factory ProjectViewsService.create */
export class ProjectViewsService implements ProjectViewsPort {
  declare private readonly nominal: never
  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner ProjectViewsService.refresh
   * @cache-eviction 新代完整发布时撤下旧视图、映射和产物。
   */
  private current: Option.Option<ViewGeneration> = Option.none()

  /**
   * @anchor view-service-contract
   * @anchor workspace-view-mode-binding
   */
  private constructor(
    public readonly mode: ViewMode,
    private readonly ts: Pick<TsViewConversionPort, 'toTs'>,
    private readonly entities: ProjectEntities,
    private readonly staticResources: StaticWorkspaceResources,
    private readonly canvasArtifacts: CanvasViewArtifacts,
    private readonly deliver: (
      products: ReadonlyMap<string, Promise<FormatEntity>>,
    ) => Promise<void>,
  ) {}

  /** @anchor view-service-contract */
  public get generation(): ViewGeneration {
    return Option.getOrThrow(this.current)
  }

  /**
   * @throws {Failure<string, object>} 视图路径无效、产物失败或不是可读视图。
   */
  public read(viewRelativePath: string): ToolkitEntity {
    const relativePath: string = WorkspacePaths.require(viewRelativePath)
    const issue: Option.Option<Error> = Option.fromUndefinedOr(
      this.generation.failures.get(relativePath),
    )
    if (Option.isSome(issue)) throw issue.value
    const product: FormatEntity = Option.getOrThrowWith(
      Option.fromUndefinedOr(this.generation.products.get(relativePath)),
      (): Error => new ViewNotFound(viewRelativePath),
    )
    if (!(product instanceof ToolkitEntity))
      throw new Failure('project-views', '产物不是可读视图: ' + relativePath, { relativePath })
    return product
  }

  /**
   * @throws {Failure<string, object>} 视图路径无效或产物失败。
   * @throws {Failure<"game-test-view", { relativePath: string; }>} 测试目标必须为零件 TS 视图。
   */
  public readScriptTestView(viewRelativePath: string): TsViewEntity {
    const targetRelativePath: string = DerivedViewPaths.fromView(viewRelativePath)
    if (!targetRelativePath.startsWith(DerivedViewPaths.viewsRelativePath + '/'))
      throw new Failure('game-test-view', '测试目标必须为零件 TS 视图', {
        relativePath: viewRelativePath,
      })
    return this.readTsArtifact(
      targetRelativePath,
      (view: ToolkitEntity): Error =>
        new Failure('game-test-view', '测试目标必须为零件 TS 视图', {
          relativePath: view.viewRelativePath,
        }),
    )
  }

  /**
   * @throws {Failure<string, object>} 视图路径无效或产物失败。
   * @throws {Failure<"project-views", {}>} 代码仓库视图交付类型不正确。
   */
  public readRepositoryLocation(sourceRelativePath: string): RepositoryLocation {
    const view: ToolkitEntity = this.read(ReferenceViewEntity.repositoryRelativePath)
    if (!(view instanceof RepositoryViewEntity))
      throw new Failure('project-views', '代码仓库视图交付类型不正确', {})
    const line: number = Option.getOrThrowWith(
      Option.fromUndefinedOr(view.sourceLines.get(sourceRelativePath)),
      (): Error =>
        new Failure('project-views', '代码仓库中没有该脚本: ' + sourceRelativePath, {
          sourceRelativePath,
        }),
    )
    return { relativePath: view.viewRelativePath, line }
  }

  /** @anchor view-service-contract */
  public findTs(artifactRelativePath: string): Option.Option<TsViewEntity> {
    const product: ReturnType<typeof this.generation.products.get> =
      this.generation.products.get(artifactRelativePath)
    return product instanceof TsViewEntity ? Option.some(product) : Option.none()
  }

  /**
   * @anchor view-service-contract
   * @throws {Failure<string, object>} 零件身份无效或视图不是零件 TS。
   */
  public readTs(deviceId: string): TsViewEntity {
    const source: string = Option.getOrThrowWith(
      LogicalEntityId.relativePath(deviceId, LogicalEntityKind.Device),
      (): Error => new Failure('project-views', '无效的零件身份: ' + deviceId, { deviceId }),
    )
    const relativePath: string = DerivedViewPaths.ts(source)
    return this.readTsArtifact(
      relativePath,
      (): Error =>
        new Failure('project-views', '视图不是零件 TS: ' + relativePath, { relativePath }),
    )
  }

  /**
   * @throws {Failure<string, object>} 视图路径无效、产物失败或不是零件 TS。
   */
  private readTsArtifact(
    viewRelativePath: string,
    invalidView: (view: ToolkitEntity) => Error,
  ): TsViewEntity {
    const view: ToolkitEntity = this.read(viewRelativePath)
    if (!(view instanceof TsViewEntity)) throw invalidView(view)
    return view
  }

  /**
   * @anchor view-service-contract
   * @anchor canvas-render-view-isolation
   */
  /**
   * @throws {Failure<string, object>} 视图路径无效或产物失败。
   * @throws {Failure<"project-views", { canvasId: string; }>} 视图不是 Canvas TSX。
   */
  public readCanvas(canvasId: string): CanvasViewEntity {
    const path: string = Option.getOrThrowWith(
      Option.fromUndefinedOr(this.generation.canvases.get(canvasId)),
      (): Error =>
        new Failure('canvas-guid-unresolved', 'GUID 未指向独立 Canvas: ' + canvasId, {
          guid: canvasId,
        }),
    )
    const view: ToolkitEntity = this.read(path)
    if (!(view instanceof CanvasViewEntity))
      throw new Failure('project-views', '视图不是 Canvas TSX: ' + path, { canvasId })
    return view
  }

  private viewSemantics(
    snapshot: LogicalEntitySnapshot,
  ): Result.Result<Option.Option<EntitySemanticSnapshot>, Error> {
    return Result.try({
      try:
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (): Option.Option<EntitySemanticSnapshot> =>
          this.staticResources.hasSdkDeclaration ||
          snapshot.entities.some(
            (entity: LogicalEntity): boolean => entity.kind === LogicalEntityKind.Device,
          )
            ? Option.some(this.entities.readPublishedSemantics(snapshot))
            : Option.none(),
      catch: WorkspaceFailure.from,
    })
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private declareFailedDevices(
    snapshot: LogicalEntitySnapshot,
    failure: Error,
    definitions: Pick<Map<string, ViewDefinition>, 'set'>,
  ): void {
    for (const device of snapshot.entities) {
      if (device.kind === LogicalEntityKind.Device)
        definitions.set(DerivedViewPaths.ts(device.primaryRelativePath), {
          kind: ViewKind.Device,
          content: (): Promise<never> => Promise.reject(failure),
        })
    }
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private definitions(snapshot: LogicalEntitySnapshot): PublishedDeclaration {
    const semantic: Result.Result<
      Option.Option<EntitySemanticSnapshot>,
      Error
    > = this.viewSemantics(snapshot)
    const context: Option.Option<EntitySemanticSnapshot> = Result.isSuccess(semantic)
      ? semantic.success
      : Option.none()
    const canvas: ViewDeclaration = this.canvasArtifacts.declare(snapshot)
    const definitions: Map<string, ViewDefinition> = new Map(canvas.definitions)
    for (const view of this.staticResources.references)
      definitions.set(view.viewRelativePath, {
        kind: ViewKind.Reference,
        content: (): Promise<ReferenceViewEntity> => Promise.resolve(view),
      })
    const references: readonly string[] = this.staticResources.hasSdkDeclaration
      ? [
          ReferenceViewEntity.sdkTypesRelativePath,
          ReferenceViewEntity.logicRelativePath,
          ReferenceViewEntity.repositoryRelativePath,
        ]
      : []
    if (Result.isFailure(semantic))
      this.declareFailedDevices(snapshot, semantic.failure, definitions)
    for (const semantic of Option.toArray(context)) {
      for (const device of semantic.devices) {
        const relativePath: string = DerivedViewPaths.ts(device.declaration.primaryRelativePath)
        definitions.set(relativePath, {
          kind: ViewKind.Device,
          content:
            /**
             * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
             */
            (): Promise<TsViewEntity> =>
              this.ts.toTs(
                {
                  id: device.declaration.id,
                  baseline: semantic.baseline,
                  context: device.context,
                  conversionBasis: device.conversionBasis,
                },
                relativePath,
                references,
                Option.some(device.executionTarget),
              ),
        })
      }
      if (this.staticResources.hasSdkDeclaration)
        definitions.set(ReferenceViewEntity.logicRelativePath, {
          kind: ViewKind.Reference,
          content:
            /**
             * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
             */
            (): Promise<ReferenceViewEntity> =>
              Promise.resolve(
                ScriptReferences.logic(semantic, [
                  './' + posix.basename(ReferenceViewEntity.sdkTypesRelativePath),
                ]),
              ),
        })
    }
    for (const entity of snapshot.entities) {
      if (!(entity instanceof LogicalCarrier)) continue
      definitions.set(DerivedViewPaths.ts(entity.primaryRelativePath), {
        kind: ViewKind.Carrier,
        content:
          /**
           * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
           */
          (): Promise<FormatEntity> => Promise.resolve(this.entities.carrierView(snapshot, entity)),
      })
    }
    definitions.set(ReferenceViewEntity.repositoryRelativePath, {
      kind: ViewKind.Reference,
      content:
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (): Promise<RepositoryViewEntity> =>
          Promise.resolve(
            ScriptReferences.repository(
              this.entities.repositoryScripts(snapshot),
              this.staticResources.hasSdkDeclaration
                ? [
                    ReferenceViewEntity.sdkTypesRelativePath,
                    ReferenceViewEntity.logicRelativePath,
                  ].map((path: string): string => './' + posix.basename(path))
                : [],
            ),
          ),
    })
    return { semantics: context, definitions, failures: canvas.failures }
  }

  /**
   * @anchor view-service-contract
   * @anchor derived-view-delivery
   */
  public async refresh(
    input: EntityRefreshResult,
    observer: Option.Option<ViewRefreshObserver>,
  ): Promise<readonly Error[]> {
    if (!input.sourceChanged) {
      const retained: Map<string, Promise<FormatEntity>> = new Map()
      for (const [path, product] of this.generation.products)
        retained.set(path, Promise.resolve(product))
      await this.deliver(retained)
      return []
    }
    const declaration: PublishedDeclaration = await RuntimeObservation.measure(
      RuntimeStage.ViewDeclaration,
      /**
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (): Promise<PublishedDeclaration> => Promise.resolve(this.definitions(input.snapshot)),
    )
    const failures: Map<string, Error> = new Map()
    const products: Map<string, FormatEntity> = new Map()
    const canvases: Map<string, string> = new Map()
    const pending: Map<string, Promise<FormatEntity>> = new Map()
    if (Option.isSome(observer))
      observer.value.progress({ completed: 0, total: declaration.definitions.size })
    let completed: number = 0
    for (const [relativePath, definition] of declaration.definitions) {
      pending.set(
        relativePath,
        RuntimeObservation.measure(RuntimeStage.ViewCompute, definition.content)
          .then(
            (result: FormatEntity): FormatEntity => {
              RuntimeObservation.count('computedViewCount', 1)
              products.set(relativePath, result)
              if (result instanceof CanvasViewEntity)
                canvases.set(result.sourceEntityId, relativePath)

              return result
            },
            (reason: unknown): never => {
              const error: Error = WorkspaceFailure.from(reason)
              failures.set(relativePath, error)
              throw error
            },
          )
          .finally((): void => {
            completed += 1
            if (Option.isSome(observer))
              observer.value.progress({ completed, total: declaration.definitions.size })
          }),
      )
    }
    // 声明全部就绪后即可提交依赖图，各路径只等待自己的计算与父目录。
    const [delivery]: [PromiseSettledResult<void>, ...PromiseSettledResult<FormatEntity>[]] =
      await Promise.allSettled([this.deliver(pending), ...pending.values()])
    const publication: Error[] = [...declaration.failures]
    if (
      delivery.status === 'rejected' &&
      ![...failures.values()].some((issue: Error): boolean => issue === delivery.reason)
    )
      publication.push(WorkspaceFailure.from(delivery.reason))
    if (Option.isSome(observer)) observer.value.delivering()
    RuntimeObservation.count('viewCount', declaration.definitions.size)
    this.current = Option.some({ products, canvases, failures, semantics: declaration.semantics })
    return publication
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static async createStaticReferences(
    entities: ProjectEntities,
  ): Promise<readonly ReferenceViewEntity[]> {
    const canvasTypes: ReferenceViewEntity = CanvasTypesReference.declare()
    const fixed: ReferenceViewEntity[] = [
      canvasTypes,
      new ReferenceViewEntity(
        ReferenceViewEntity.rendererRelativePath,
        canvasTypes.baseline,
        await CanvasRendererReference.read(),
      ),
    ]
    for (const { text, revision } of Option.toArray(entities.sdkDeclaration))
      fixed.push(
        new ReferenceViewEntity(
          ReferenceViewEntity.sdkTypesRelativePath,
          { files: [], directories: [], fixedInputs: [{ name: 'sdk', revision }] },
          '/// <reference path="./' +
            posix.basename(ReferenceViewEntity.paletteRelativePath) +
            '" />\n' +
            text,
        ),
      )
    fixed.push(
      new ReferenceViewEntity(
        ReferenceViewEntity.configRelativePath,
        canvasTypes.baseline,
        JSON.stringify(
          {
            compilerOptions: {
              target: 'ES2022',
              jsx: 'preserve',
              allowImportingTsExtensions: true,
              module: 'ESNext',
              moduleResolution: 'Bundler',
              ignoreDeprecations: '6.0',
              noLib: Option.isSome(entities.sdkDeclaration),
              strict: true,
              noEmit: true,
              skipLibCheck: false,
              experimentalDecorators: true,
              noImplicitAny: true,
              strictNullChecks: true,
              noUnusedLocals: false,
              noUnusedParameters: false,
              allowUnreachableCode: true,
            },
            include: [
              'views/**/*.ts',
              'views/**/*.tsx',
              'bescript_reference/**/*.ts',
              'bescript_reference/**/*.d.ts',
            ],
          },
          null,
          2,
        ),
      ),
    )
    return fixed
  }

  /** @anchor workspace-view-mode-binding */
  public static create(
    mode: ViewMode,
    entities: ProjectEntities,
    ts: TsViewConversionPort,
    canvas: CanvasViewConversionPort,
    preview: CanvasPreviewPort,
    scheduler: Compute,
    resources: StaticWorkspaceResources,
    deliver: (products: ReadonlyMap<string, Promise<FormatEntity>>) => Promise<void>,
  ): ProjectViewsService {
    return new ProjectViewsService(
      mode,
      ts,
      entities,
      resources,
      new CanvasViewArtifacts(entities, canvas, preview, resources.canvas, scheduler),
      deliver,
    )
  }
}
