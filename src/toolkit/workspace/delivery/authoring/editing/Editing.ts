import { CanvasAssetRequestKind } from '../../../../assets/delivery/candidate_lifecycle/tasks/AssetTaskContracts.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  RuntimeObservation,
  RuntimeStage,
} from '../../../compute/performance/RuntimePerformance.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import type { EntityFileDeclaration } from '../../../../project/LogicalEntities.ts'
import { Option } from 'effect'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'
import { AssetGuid } from '../../../../project/GuidFormat.ts'
import {
  type DeviceEditSource,
  type ViewCreationTarget,
  type EntityCandidate,
  type ProjectEntities,
} from '../../../state/entities/ProjectEntities.ts'
import type { EntitySemanticSnapshot } from '../../../state/entities/sources/EntityReadBaseline.ts'
import type {
  EntityCommitResult,
  EntityRefreshResult,
} from '../../../state/entities/ProjectEntities.ts'
import {
  CanvasChangePlanRequest,
  ChangePlan,
  DeviceChangePlanRequest,
  OperationChangePlanRequest,
  RefactorChangePlanRequest,
  type ChangePlanInput,
  type ChangePlanResult,
} from '../change_plan/ChangePlan.ts'
import {
  CanvasViewEntity,
  CarrierViewEntity,
  TsViewEntity,
  type ToolkitEntity,
} from '../../../state/entities/formats/ToolkitEntity.ts'
import { CarrierTs } from '../../../../project/CarrierTs.ts'
import { type StructureView } from '../../../../project/CarrierStructure.ts'
import { CanvasEntity } from '../../../state/entities/formats/CanvasEntity.ts'
import type { FileEntity } from '../../../../project/FileEntities.ts'
import { posix } from 'node:path'
import {
  CanvasAssetDefinitionFile,
  CanvasAssetPlacement,
  type AssetImportRequest,
  type CanvasAssetSelection,
  type CanvasAssetPlacementResult,
  type ConfirmedCanvasAsset,
} from '../../../../assets/delivery/image_processing/processing/CanvasAssetPlacement.ts'
import {
  CreateFileEntity,
  CreateSpineGroup,
  CreateCarrier,
  DeleteEntity,
  UpdateCarrierStructure,
  UpdateScript,
  UpdateSourceText,
  LogicalCarrier,
  LogicalGuidAsset,
  LogicalEntity,
  type SpineGroupMember,
  type LogicalEntityOperation,
  type LogicalEntitySnapshot,
} from '../../../../project/LogicalEntities.ts'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import type { ScriptEntity } from '../../../state/entities/formats/ScriptEntity.ts'
import type { DeviceEntity } from '../../../state/entities/formats/DeviceEntity.ts'

import {
  EditingCandidateAnalysis,
  type DiagnosticInput,
  type CandidateAnalysis,
  type EditDiagnosticChanges,
} from './EditingCandidateAnalysis.ts'
import {
  RenameRefactorRequest,
  ReorderDeviceRequest,
  WorkspaceRefactorRequest,
  type CanvasReferenceUsage,
  type DeviceOrder,
} from '../change_plan/RefactorRequest.ts'
import { BescriptVocabulary } from '../../../../script/language/format/vocabulary/Vocabulary.ts'
import { CanvasRefactor } from '../change_plan/CanvasRefactor.ts'
import { LogicalEntityId, LogicalEntityKind } from '../../../../project/LogicalEntities.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'

/** @anchor editing-service-contract */
export interface ViewTextEdit {
  readonly start: number
  readonly end: number
  readonly text: string
}

interface ViewWriteback {
  fromTs(
    view: TsViewEntity,
    updatedText: string,
    source: DeviceEntity,
    edits: Option.Option<readonly ViewTextEdit[]>,
  ): Promise<DeviceEntity>
  fromTsx(view: CanvasViewEntity, source: CanvasEntity): Promise<CanvasEntity>
  createCanvas(canvasRelativePath: string, text: string): Promise<CanvasDocument>
}

/** @anchor editing-request-contract */
export abstract class EditingRequest {
  declare private readonly nominal: never

  /** @anchor editing-request-contract */
  protected constructor(public readonly updatedText: string) {}
}

/** @anchor editing-request-contract */
export class ReplaceTsViewRequest extends EditingRequest {
  declare private readonly tsNominal: never

  /** @anchor editing-request-contract */
  public constructor(
    public readonly view: TsViewEntity,
    updatedText: string,
    public readonly edits: Option.Option<readonly ViewTextEdit[]> = Option.none(),
  ) {
    super(updatedText)
  }
}

/** @anchor editing-request-contract */
export class ReplaceCanvasViewRequest extends EditingRequest {
  declare private readonly tsxNominal: never

  /** @anchor editing-request-contract */
  public constructor(
    public readonly view: CanvasViewEntity,
    updatedText: string,
  ) {
    super(updatedText)
  }
}

interface PreparedEdit {
  readonly change: EntityCandidate
  readonly inlineCanvases: ReadonlyMap<string, CanvasDocument>
}

/** @anchor editing-service-contract */
export interface EditingCandidate {
  readonly baseline: EntityReadBaseline
  readonly diagnostics: ReturnType<typeof ChangePlan.plan>['diagnostics']
  readonly diagnosticChanges: EditDiagnosticChanges
  readonly target: EditTarget
}

export interface EditTarget {
  readonly relativePath: string
  readonly directoryRelativePath: Option.Option<string>
}

export interface EditCanvasPreview {
  readonly source: string
  readonly png: Uint8Array
  readonly warnings: readonly string[]
}

export interface EditingCommitResult extends EntityCommitResult {
  readonly previews: readonly EditCanvasPreview[]
}

export interface EditCanvasInput {
  readonly sourceEntityId: string
  readonly baseline: EntityReadBaseline
  readonly document: CanvasDocument
}

export interface ValidatedEditCanvas {
  readonly baseline: EntityReadBaseline
  readonly image: EditCanvasImage
}

interface EditCanvasDocument {
  readonly relativePath: string
  readonly document: CanvasDocument
}

interface RenderedEditCanvas {
  readonly source: string
  readonly rendered: ValidatedEditCanvas
}

interface EditCanvasDiagnostic {
  readonly message: string
}

interface EditCanvasImage extends Pick<EditCanvasPreview, 'png'> {
  readonly diagnostics: readonly EditCanvasDiagnostic[]
}

export interface EditCanvasValidation {
  (
    view: EditCanvasInput,
    snapshot: LogicalEntitySnapshot,
    signal: Option.Option<AbortSignal>,
  ): Promise<ValidatedEditCanvas>
}

/** @anchor editing-service-contract */
export interface EditingPort {
  /**
   * @throws {Failure<string, object>} 来源路径或变更计划无效。
   */
  changeSource(
    relativePath: string,
    transform: (text: string) => Promise<string>,
  ): Promise<EditingCandidate>
  /**
   * @throws {Failure<string, object>} 视图路径、只读视图或载体创建无效。
   */
  changeView(
    viewRelativePath: string,
    transform: (view: ToolkitEntity, record: (edit: ViewTextEdit) => void) => Promise<string>,
    createCanvas: Option.Option<string>,
  ): Promise<EditingCandidate>
  /**
   * @anchor editing-service-contract
   * @throws {Failure<"editing", {}>} 未知视图编辑请求。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  replace(request: EditingRequest): Promise<EditingCandidate>
  /**
   * @anchor editing-service-contract
   * @throws {Failure<string, object>} 重构目标或变更计划无效。
   */
  refactor(action: WorkspaceRefactorRequest['action']): Promise<EditingCandidate>
  /**
   * @throws {Failure<string, object>} 改名目标或变更计划无效。
   */
  rename(request: RenameRefactorRequest): Promise<EditingCandidate>
  /**
   * @throws {Failure<string, object>} 零件路径或变更计划无效。
   */
  reorderDevice(
    deviceRelativePath: string,
    order: Option.Option<DeviceOrder>,
  ): Promise<EditingCandidate>
  /**
   * @anchor editing-service-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  commit(
    candidate: EditingCandidate,
    onReread: Option.Option<(result: EntityRefreshResult) => Promise<void>>,
    signal: Option.Option<AbortSignal>,
  ): Promise<EditingCommitResult>
  /**
   * @anchor asset-import-contract
   * @throws {Failure<string, object>} 导入目标路径或素材无效。
   */
  importAsset(request: AssetImportRequest): Promise<EditingCandidate>
  /**
   * @anchor asset-import-contract
   * @throws {Failure<string, object>} 已确认素材或 Canvas 资产无效。
   */
  applyCanvasAssets(request: ApplyConfirmedAssetsRequest): Promise<EditingCandidate>
  /**
   * @throws {Failure<string, object>} Canvas 资产 GUID 或放置无效。
   */
  applySelection(request: ApplyCanvasAssetsRequest): Promise<EditingCandidate>
}

/** @anchor asset-import-contract */
interface ApplyCanvasAssetsRequest extends CanvasAssetSelection {
  readonly kind: CanvasAssetRequestKind.Selection
  readonly canvasGuid: string
  readonly baseline: EntityReadBaseline
}

interface ApplyConfirmedAssetsRequest extends Pick<
  ApplyCanvasAssetsRequest,
  'canvasGuid' | 'styleVersion' | 'frameTargets' | 'iconTargets'
> {
  readonly kind: CanvasAssetRequestKind.Confirmed
  readonly resourceGuids: readonly string[]
}

/** @anchor editing-service-contract */
/** @ioc-factory DeliveryProviders.register */
export class EditingService implements EditingPort {
  declare private readonly nominal: never
  /**
   * @cache-lifecycle workspace-file-generation
   * @cache-owner EditingService.prepareCandidate
   * @cache-eviction 实体换代撤销提交资格，候选无引用时释放写副本及内联布局。
   */
  private readonly prepared: WeakMap<EditingCandidate, PreparedEdit> = new WeakMap()

  /** @anchor editing-service-contract */
  public constructor(
    private readonly entities: ProjectEntities,
    private readonly viewReader: ViewReader,
    private readonly writeback: ViewWriteback,
    private readonly validateCanvas: Option.Option<EditCanvasValidation>,
  ) {}

  /**
   * @anchor editing-service-contract
   * @throws {Failure<string, object>} 视图路径、只读视图或载体创建无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public changeView(
    viewRelativePath: string,
    transform: Parameters<EditingPort['changeView']>[1],
    createCanvas: Option.Option<string>,
  ): Promise<EditingCandidate> {
    const path: string = WorkspacePaths.require(viewRelativePath)
    if (Option.isSome(createCanvas)) {
      const target: Option.Option<ViewCreationTarget> = this.entities.viewCreationTarget(path)
      if (Option.isSome(target)) {
        if (target.value.kind !== LogicalEntityKind.Canvas)
          return this.createCarrier(target.value.relativePath, createCanvas.value)
        return this.refactor({
          kind: 'create-canvas',
          canvasRelativePath: target.value.relativePath,
          tsx: createCanvas.value,
        })
      }
    }
    return this.transformView(path, transform)
  }

  /**
   * @throws {Failure<string, object>} 来源路径或变更计划无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public async changeSource(
    relativePath: string,
    transform: (text: string) => Promise<string>,
  ): Promise<EditingCandidate> {
    const source: ReturnType<ProjectEntities['lintSnapshot']> = this.entities.lintSnapshot()
    const { owner, text }: ReturnType<ProjectEntities['textSource']> = this.entities.textSource(
      source.entities,
      relativePath,
    )
    const updated: string = await transform(text)
    const operation: LogicalEntityOperation = LogicalEntityPaths.isCode(relativePath)
      ? new UpdateScript(owner.id, updated)
      : new UpdateSourceText(owner, relativePath, updated)
    return this.prepareSemantic(
      source,
      source.baseline,
      { relativePath, directoryRelativePath: Option.none() },
      new OperationChangePlanRequest(operation),
    )
  }

  /**
   * @throws {Failure<"editing", {}>} 该视图为只读资源。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private async transformView(
    viewRelativePath: string,
    transform: Parameters<EditingPort['changeView']>[1],
  ): Promise<EditingCandidate> {
    const view: ToolkitEntity = await RuntimeObservation.measure(
      RuntimeStage.ViewRead,
      (): Promise<ToolkitEntity> => Promise.resolve(this.viewReader(viewRelativePath)),
    )
    if (!(
      view instanceof TsViewEntity ||
      view instanceof CanvasViewEntity ||
      view instanceof CarrierViewEntity
    ))
      throw new Failure('editing', '该视图为只读资源', {})
    const edits: ViewTextEdit[] = []
    const text: string = await transform(view, (edit: ViewTextEdit): void => {
      edits.push(edit)
    })
    if (view instanceof CarrierViewEntity) return this.editCarrier(view, text)
    return this.replace(
      view instanceof TsViewEntity
        ? new ReplaceTsViewRequest(
            view,
            text,
            edits.length === 0 ? Option.none() : Option.some(edits),
          )
        : new ReplaceCanvasViewRequest(view, text),
    )
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private editCarrier(view: CarrierViewEntity, text: string): Promise<EditingCandidate> {
    const snapshot: LogicalEntitySnapshot = this.entities.logicalSnapshot()
    const carrier: LogicalCarrier = snapshot.entity(view.sourceEntityId).require(LogicalCarrier)
    const operation: LogicalEntityOperation =
      text === ''
        ? new DeleteEntity(carrier.id)
        : new UpdateCarrierStructure(
            carrier.id,
            view.structure.view,
            view.sources,
            CarrierTs.read(text),
          )
    return this.prepareCandidate(
      snapshot,
      {
        relativePath: carrier.primaryRelativePath,
        directoryRelativePath: Option.some(carrier.derivedDirectoryRelativePath),
      },
      { operations: [operation], baseline: view.baseline, diagnostics: [] },
      Option.none(),
    )
  }

  /**
   * @throws {Failure<"carrier-view", { relativePath: string; }>} 新建视图文件名与 name/kind 不一致。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private createCarrier(relativePath: string, text: string): Promise<EditingCandidate> {
    const snapshot: LogicalEntitySnapshot = this.entities.logicalSnapshot()
    snapshot.requireVacant(relativePath)
    const view: StructureView = CarrierTs.read(text)
    if (posix.basename(relativePath) !== view.name + '.' + view.kind)
      throw new Failure('carrier-view', '新建视图的 name 和 kind 必须与视图文件名一致', {
        relativePath,
      })
    const parentRelativePath: string = posix.dirname(relativePath)
    const parent: LogicalEntity = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        snapshot
          .query({
            kind: Option.none(),
            guid: Option.none(),
            primaryRelativePath: Option.some(parentRelativePath),
            parentId: Option.none(),
          })
          .at(0),
      ),
      (): Error => new Failure('carrier-view', '载体父目录不存在', { parentRelativePath }),
    )
    return this.prepareCandidate(
      snapshot,
      {
        relativePath,
        directoryRelativePath: Option.some(LogicalEntityPaths.carrierDirectory(relativePath)),
      },
      {
        operations: [new CreateCarrier(parent.id, view)],
        baseline: { files: [], directories: [], fixedInputs: [] },
        diagnostics: [],
      },
      Option.none(),
    )
  }

  /**
   * @anchor editing-service-contract
   * @throws {Failure<"editing", {}>} 未知视图编辑请求。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public async replace(request: EditingRequest): Promise<EditingCandidate> {
    if (request instanceof ReplaceCanvasViewRequest) return this.replaceCanvas(request)
    if (!(request instanceof ReplaceTsViewRequest))
      throw new Failure('editing', '未知视图编辑请求', {})
    const source: DeviceEditSource = await RuntimeObservation.measure(
      RuntimeStage.EditEntityRead,
      /**
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (): Promise<DeviceEditSource> =>
        Promise.resolve(this.entities.readDeviceEdit(request.view.sourceEntityId)),
    )
    const updated: DeviceEntity = await RuntimeObservation.measure(
      RuntimeStage.EditTsWriteback,
      (): Promise<DeviceEntity> =>
        this.writeback.fromTs(request.view, request.updatedText, source.device, request.edits),
    )
    return this.prepareSemantic(
      source.assembly,
      source.device.baseline,
      {
        relativePath: source.device.sourceRelativePath,
        directoryRelativePath: Option.some(source.device.sourceRelativePath),
      },
      new DeviceChangePlanRequest(source.device, updated),
    )
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private async replaceCanvas(request: ReplaceCanvasViewRequest): Promise<EditingCandidate> {
    const view: CanvasViewEntity = request.view
    const snapshot: LogicalEntitySnapshot = this.entities.logicalSnapshot()
    const original: CanvasEntity = this.entities.canvas(view.sourceEntityId)
    const modified: CanvasViewEntity = new CanvasViewEntity(
      view.sourceEntityId,
      view.viewRelativePath,
      view.baseline,
      request.updatedText,
      view.document,
    )
    const updated: CanvasEntity = await RuntimeObservation.measure(
      RuntimeStage.EditTsxWriteback,
      (): Promise<CanvasEntity> => this.writeback.fromTsx(modified, original),
    )
    return RuntimeObservation.measure(
      RuntimeStage.EditChangePlan,
      /**
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (): Promise<EditingCandidate> =>
        this.prepareCanvas(snapshot, original, updated, original.baseline),
    )
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private prepareCanvas(
    snapshot: LogicalEntitySnapshot,
    original: CanvasEntity,
    updated: CanvasEntity,
    baseline: EntityReadBaseline,
  ): Promise<EditingCandidate> {
    const plan: ChangePlanResult = ChangePlan.canvas(
      snapshot,
      original.baseline,
      new CanvasChangePlanRequest(original, updated),
    )
    return this.prepareCandidate(
      snapshot,
      { relativePath: original.sourceRelativePath, directoryRelativePath: Option.none() },
      { ...plan, baseline },
      Option.none(),
    )
  }

  /**
   * @anchor editing-service-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public async commit(
    candidate: EditingCandidate,
    onReread: Option.Option<(result: EntityRefreshResult) => Promise<void>>,
    signal: Option.Option<AbortSignal>,
  ): Promise<EditingCommitResult> {
    const { change, inlineCanvases }: PreparedEdit = Option.getOrThrowWith(
      Option.fromUndefinedOr(this.prepared.get(candidate)),
      (): Error => new Failure('editing-candidate', '候选不属于当前工作区编辑服务', {}),
    )
    const canvases: EditCanvasDocument[] = [...change.canvases]
    for (const [relativePath, document] of inlineCanvases) canvases.push({ relativePath, document })
    const snapshot: LogicalEntitySnapshot = this.entities.logicalSnapshot()
    const renderedCanvases: readonly RenderedEditCanvas[] = await Promise.all(
      canvases.map((canvas: EditCanvasDocument): Promise<RenderedEditCanvas> =>
        this.renderCandidate(canvas, snapshot, signal),
      ),
    )
    const dependencies: EntityReadBaseline['files'] = renderedCanvases.flatMap(
      ({ rendered }: RenderedEditCanvas): EntityReadBaseline['files'] => rendered.baseline.files,
    )
    if (dependencies.length > 0) change.includeFiles(dependencies)
    if (Option.isSome(signal)) signal.value.throwIfAborted()
    const result: EntityCommitResult = await this.entities.commit(change, onReread)
    const previews: readonly EditCanvasPreview[] = renderedCanvases.map(
      ({ source, rendered }: RenderedEditCanvas): EditCanvasPreview => ({
        source,
        png: rendered.image.png,
        warnings: rendered.image.diagnostics.map(
          ({ message }: EditCanvasDiagnostic): string => message,
        ),
      }),
    )
    return { ...result, previews: result.written ? previews : [] }
  }

  private async renderCandidate(
    canvas: EditCanvasDocument,
    snapshot: LogicalEntitySnapshot,
    signal: Option.Option<AbortSignal>,
  ): Promise<RenderedEditCanvas> {
    const validate: EditCanvasValidation = Option.getOrThrowWith(
      this.validateCanvas,
      (): Error =>
        new Failure('editing', 'Canvas 校验缺少宿主字体与 CPU 后端', {
          relativePath: canvas.relativePath,
        }),
    )
    const rendered: ValidatedEditCanvas = await RuntimeObservation.measure(
      RuntimeStage.EditCanvasValidation,
      (): Promise<ValidatedEditCanvas> =>
        validate(
          {
            sourceEntityId: canvas.relativePath,
            baseline: { files: [], directories: [], fixedInputs: [] },
            document: canvas.document,
          },
          snapshot,
          signal,
        ),
    )
    return { source: canvas.relativePath, rendered }
  }

  /**
   * @throws {Failure<string, object>} 改名目标或变更计划无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public rename(request: RenameRefactorRequest): Promise<EditingCandidate> {
    const source: EntitySemanticSnapshot = this.entities.publishedSemanticSnapshot()
    return this.prepareSemantic(
      source,
      source.baseline,
      { relativePath: '.', directoryRelativePath: Option.none() },
      new RefactorChangePlanRequest(request),
    )
  }

  /**
   * @throws {Failure<string, object>} 零件路径或变更计划无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public reorderDevice(
    deviceRelativePath: string,
    order: Option.Option<DeviceOrder>,
  ): Promise<EditingCandidate> {
    const deviceId: string = LogicalEntityId.fromPath(LogicalEntityKind.Device, deviceRelativePath)
    const source: DeviceEditSource = this.entities.readDeviceEdit(deviceId)
    return this.prepareSemantic(
      source.assembly,
      source.device.baseline,
      {
        relativePath: source.device.sourceRelativePath,
        directoryRelativePath: Option.some(source.device.sourceRelativePath),
      },
      new RefactorChangePlanRequest(
        new ReorderDeviceRequest(deviceId, source.device.baseline, order),
      ),
    )
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private async readWorkspaceRefactor(
    source: EntitySemanticSnapshot,
    action: WorkspaceRefactorRequest['action'],
  ): Promise<WorkspaceRefactorRequest> {
    const items: readonly ScriptEntity[] = this.refactorScripts(source, action)
    let script: Option.Option<ScriptEntity> = Option.none()
    if (
      action.kind === 'rename-script' ||
      action.kind === 'inline-canvas' ||
      action.kind === 'extract-canvas' ||
      action.kind === 'bind-canvas'
    ) {
      script = Option.fromUndefinedOr(
        items.find(
          (item: ScriptEntity): boolean => item.sourceRelativePath === action.scriptRelativePath,
        ),
      )
    }
    if (action.kind !== 'inline-canvas')
      return new WorkspaceRefactorRequest(
        source.baseline,
        action,
        action.kind === 'export-repository-script' || action.kind === 'extract-canvas'
          ? Option.some(AssetGuid.allocate())
          : Option.none(),
        script,
        Option.none(),
        [],
        [],
        action.kind === 'create-canvas'
          ? Option.some(await this.writeback.createCanvas(action.canvasRelativePath, action.tsx))
          : Option.none(),
      )
    const guid: string = Option.getOrThrowWith(
      BescriptVocabulary.canvasGuid(
        CanvasRefactor.site(Option.getOrThrow(script), action.line).argument.decodedText,
      ),
      (): Error => new Failure('editing', '该行未引用独立 Canvas', {}),
    )
    const canvas: CanvasEntity = this.entities.canvas(guid)
    return new WorkspaceRefactorRequest(
      source.baseline,
      action,
      Option.none(),
      script,
      Option.some(canvas),
      items,
      this.canvasReferences(source, canvas.id),
    )
  }

  /**
   * @throws {Failure<string, object>} 脚本来源路径无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private refactorScripts(
    source: EntitySemanticSnapshot,
    action: WorkspaceRefactorRequest['action'],
  ): readonly ScriptEntity[] {
    if (
      action.kind !== 'rename-script' &&
      action.kind !== 'inline-canvas' &&
      action.kind !== 'extract-canvas' &&
      action.kind !== 'bind-canvas'
    )
      return []
    const relativePath: string = WorkspacePaths.require(action.scriptRelativePath)
    const scripts: readonly LogicalEntity[] = source.entities.entities.filter(
      (entity: LogicalEntity): boolean =>
        entity.kind === LogicalEntityKind.InlineScript ||
        entity.kind === LogicalEntityKind.CodeRepositoryScript,
    )
    const target: LogicalEntity = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        scripts.find(
          (entity: LogicalEntity): boolean => entity.primaryRelativePath === relativePath,
        ),
      ),
      (): Error => new Failure('editing', '脚本来源不存在: ' + relativePath, { relativePath }),
    )
    return this.entities.scripts(
      source.entities,
      action.kind === 'inline-canvas'
        ? scripts.map((entity: LogicalEntity): string => entity.id)
        : [target.id],
    )
  }

  private canvasReferences(
    source: EntitySemanticSnapshot,
    canvasId: string,
  ): readonly CanvasReferenceUsage[] {
    return source.entities.entities.flatMap(
      /**
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (entity: LogicalEntity): readonly CanvasReferenceUsage[] => {
        if (
          !(entity instanceof LogicalGuidAsset) ||
          entity.kind !== LogicalEntityKind.Canvas ||
          entity.guid === canvasId
        )
          return []
        const other: CanvasEntity = this.entities.canvasSource(source.entities, entity)
        return [
          {
            baseline: other.baseline,
            referenced: other.document.resourceGuids().includes(canvasId),
          },
        ]
      },
    )
  }

  /**
   * @throws {Failure<string, object>} 重构目标或变更计划无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public async refactor(request: WorkspaceRefactorRequest['action']): Promise<EditingCandidate> {
    const source: EntitySemanticSnapshot = this.entities.publishedSemanticSnapshot()
    const intent: WorkspaceRefactorRequest = await this.readWorkspaceRefactor(source, request)
    const relativePath: string = request.kind === 'create-canvas' ? request.canvasRelativePath : '.'
    return this.prepareSemantic(
      source,
      source.baseline,
      { relativePath, directoryRelativePath: Option.none() },
      new RefactorChangePlanRequest(intent),
    )
  }

  /**
   * @throws {Failure<string, object>} 变更计划或候选分析无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private prepareSemantic(
    source: DiagnosticInput,
    baseline: EntityReadBaseline,
    target: EditTarget,
    request: ChangePlanInput['request'],
  ): Promise<EditingCandidate> {
    const plan: ChangePlanResult = ChangePlan.plan({
      snapshot: source.entities,
      analysis: source.analysis,
      baseline,
      request,
    })
    return this.prepareCandidate(
      source.entities,
      target,
      plan,
      Option.some(
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (change: EntityCandidate): CandidateAnalysis =>
          EditingCandidateAnalysis.compare(source, this.entities.analyzeCandidate(change), request),
      ),
    )
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private async prepareCandidate(
    snapshot: LogicalEntitySnapshot,
    target: EditTarget,
    plan: ChangePlanResult,
    validate: Option.Option<(change: EntityCandidate) => CandidateAnalysis>,
  ): Promise<EditingCandidate> {
    const change: EntityCandidate = this.entities.prepareOperations(
      snapshot,
      target.relativePath,
      plan.operations,
      plan.baseline,
    )
    const analysis: CandidateAnalysis = Option.isSome(validate)
      ? await RuntimeObservation.measure(
          RuntimeStage.EditCandidateAnalysis,
          (): Promise<CandidateAnalysis> => Promise.resolve(validate.value(change)),
        )
      : { inlineCanvases: new Map(), diagnosticChanges: { added: [], removed: [] } }
    const candidate: EditingCandidate = {
      baseline: change.readBaseline,
      diagnostics: plan.diagnostics,
      diagnosticChanges: analysis.diagnosticChanges,
      target,
    }
    this.prepared.set(candidate, { change, inlineCanvases: analysis.inlineCanvases })
    return candidate
  }

  /**
   * @anchor asset-import-contract
   * @throws {Failure<string, object>} 已确认素材或 Canvas 资产无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public applyCanvasAssets(request: ApplyConfirmedAssetsRequest): Promise<EditingCandidate> {
    const original: CanvasEntity = this.entities.canvas(request.canvasGuid)
    const files: EntityFileDeclaration[] = [...original.baseline.files]
    const selection: CanvasAssetSelection = this.confirmedSelection(request, files)
    return this.placeAssets(original, selection, original.baseline, files)
  }

  /**
   * @throws {Failure<string, object>} Canvas 资产 GUID 或放置无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public applySelection(request: ApplyCanvasAssetsRequest): Promise<EditingCandidate> {
    return this.placeAssets(this.entities.canvas(request.canvasGuid), request, request.baseline, [
      ...request.baseline.files,
    ])
  }

  /**
   * @throws {Failure<"asset-import", { relativePath: string; guid: string; }>} 已确认素材缺少定义或 GUID 不一致。
   */
  private confirmedSelection(
    request: ApplyConfirmedAssetsRequest,
    files: Pick<EntityFileDeclaration[], 'push'>,
  ): CanvasAssetSelection {
    const byPath: ReadonlyMap<string, FileEntity> = new Map(
      this.entities
        .snapshot()
        .entities.map((file: FileEntity): [string, FileEntity] => [file.relativePath, file]),
    )
    const definitions: readonly ConfirmedCanvasAsset[] = Array.from(
      new Set(request.resourceGuids),
      /**
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (guid: string): ConfirmedCanvasAsset => this.confirmedAsset(guid, byPath, files),
    )
    return {
      ...request,
      frames: definitions.flatMap(
        (definition: ConfirmedCanvasAsset): CanvasAssetSelection['frames'] =>
          definition.slice === null ? [] : [{ ...definition, ...definition.slice.geometry }],
      ),
      icons: definitions.filter(
        (definition: ConfirmedCanvasAsset): boolean => definition.slice === null,
      ),
    }
  }

  /**
   * @throws {Failure<"asset-import", { relativePath: string; guid: string; }>} 已确认素材缺少定义或 GUID 不一致。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private confirmedAsset(
    guid: string,
    byPath: ReadonlyMap<string, FileEntity>,
    files: Pick<EntityFileDeclaration[], 'push'>,
  ): ConfirmedCanvasAsset {
    const image: FileEntity = Option.getOrThrowWith(
      this.entities.resolve(guid),
      (): Error => new Failure('asset-import', '资产 GUID 未命中', { guid }),
    )
    const relativePath: string = image.relativePath + CanvasAssetDefinitionFile.definitionSuffix
    const definition: FileEntity = Option.getOrThrowWith(
      Option.fromUndefinedOr(byPath.get(relativePath)),
      (): Error => new Failure('asset-import', '素材缺少已确认定义', { relativePath }),
    )
    files.push(
      { relativePath, revision: definition.revision },
      { relativePath: definition.guidRelativePath, revision: definition.guidRevision },
    )
    const value: ConfirmedCanvasAsset = CanvasAssetDefinitionFile.read(
      this.entities.read(definition),
    )
    if (value.guid !== guid)
      throw new Failure('asset-import', '已确认素材的 GUID 与定义不一致', { relativePath, guid })
    return value
  }

  /**
   * @throws {Failure<"editing", { guid: string; }>} Canvas 资产 GUID 未指向工程 PNG。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private placeAssets(
    original: CanvasEntity,
    selection: CanvasAssetSelection,
    basis: EntityReadBaseline,
    initialFiles: readonly EntityFileDeclaration[],
  ): Promise<EditingCandidate> {
    const files: EntityFileDeclaration[] = [...initialFiles]
    const placement: CanvasAssetPlacementResult = CanvasAssetPlacement.apply(
      original.document,
      selection,
    )
    for (const guid of placement.guids) {
      const resource: FileEntity = Option.getOrThrowWith(
        this.entities.resolve(guid),
        (): Error => new Failure('editing', 'Canvas 资产 GUID 未指向工程 PNG：' + guid, { guid }),
      )
      if (posix.extname(resource.relativePath) !== '.png')
        throw new Failure('editing', 'Canvas 资产 GUID 未指向工程 PNG：' + guid, { guid })
      files.push(
        { relativePath: resource.relativePath, revision: resource.revision },
        { relativePath: resource.guidRelativePath, revision: resource.guidRevision },
      )
    }
    const updated: CanvasEntity = new CanvasEntity(
      original.declaration,
      placement.document,
      original.originals,
      original.baseline,
    )
    return this.prepareCanvas(this.entities.logicalSnapshot(), original, updated, {
      ...basis,
      files,
    })
  }

  /**
   * @anchor asset-import-contract
   * @throws {Failure<string, object>} 导入目标路径或素材无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public importAsset(request: AssetImportRequest): Promise<EditingCandidate> {
    return this.prepareCandidate(
      this.entities.logicalSnapshot(),
      { relativePath: request.targetRelativePath, directoryRelativePath: Option.none() },
      {
        operations: EditingService.assetOperations(request),
        diagnostics: [],
        baseline: { files: [], directories: [], fixedInputs: [] },
      },
      Option.none(),
    )
  }

  /**
   * @throws {Failure<string, object>} 导入目标路径或素材扩展名无效。
   */
  private static assetOperations(request: AssetImportRequest): readonly LogicalEntityOperation[] {
    const targetRelativePath: string = WorkspacePaths.require(request.targetRelativePath)
    const parentRelativePath: string = posix.dirname(targetRelativePath)
    const parentId: string =
      parentRelativePath === '.'
        ? 'root'
        : LogicalEntityId.fromPath(LogicalEntityKind.Directory, parentRelativePath)
    const name: string = posix.basename(targetRelativePath)
    if (request.spine) return [new CreateSpineGroup(parentId, name, request.files)]
    const file: Option.Option<SpineGroupMember> = Option.fromUndefinedOr(request.files.at(0))
    if (
      Option.isNone(file) ||
      request.files.length !== 1 ||
      posix.extname(name) !== posix.extname(file.value.name)
    )
      throw new Failure('asset-import', '目标扩展名必须与单张候选图片一致', { name })
    if (Option.isNone(request.definition))
      return [new CreateFileEntity(parentId, LogicalEntityKind.Resource, name, file.value.bytes)]
    if (posix.extname(name) !== '.png')
      throw new Failure('asset-import', 'Canvas 素材定义需要 PNG', { name })
    const guid: string = AssetGuid.allocate()
    return [
      new CreateFileEntity(
        parentId,
        LogicalEntityKind.Resource,
        name,
        file.value.bytes,
        Option.some(guid),
        Option.map(
          request.definition.value.slice,
          (
            slice: import('../../../../assets/delivery/image_processing/processing/CanvasAssetPlacement.ts').ConfirmedSlice,
          ): import('../../../../canvas/ImageSlice.ts').ImageSliceValues =>
            CanvasAssetDefinitionFile.sliceValues(slice.geometry),
        ),
      ),
      new CreateFileEntity(
        parentId,
        LogicalEntityKind.Resource,
        name + CanvasAssetDefinitionFile.definitionSuffix,
        CanvasAssetDefinitionFile.encode(guid, request.definition.value),
      ),
    ]
  }
}

interface ViewReader {
  (relativePath: string): ToolkitEntity
}
