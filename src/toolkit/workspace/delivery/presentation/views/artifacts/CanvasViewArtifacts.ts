import { posix, type ParsedPath } from 'node:path'
import { Option, Result } from 'effect'
import { CanvasConverter } from '../../../../../canvas/CanvasConverter.ts'
import { ImageSlice } from '../../../../../canvas/ImageSlice.ts'
import { LocalAstCalls } from '../../../../../script/language/format/local_ast/LocalAst.ts'
import {
  LogicalGuidAsset,
  BaselineConflict,
  type LogicalDiagnostic,
  type EntityReadBaseline,
  type LogicalEntitySnapshot,
  LogicalEntityKind,
} from '../../../../../project/LogicalEntities.ts'
import { Failure, WorkspaceFailure } from '../../../../../foundation/failures/Failure.ts'
import type { CanvasEntity } from '../../../../state/entities/formats/CanvasEntity.ts'
import type { ScriptEntity } from '../../../../state/entities/formats/ScriptEntity.ts'
import {
  FormatEntity,
  type EncodedEntityFile,
} from '../../../../state/entities/formats/FormatEntity.ts'
import { DerivedViewPaths } from '../../../../../project/DerivedViewPaths.ts'
import {
  CanvasViewEntity,
  ReferenceViewEntity,
} from '../../../../state/entities/formats/ToolkitEntity.ts'
import { ProjectPaletteReference } from '../references/ToolkitSupportReferences.ts'
import type { ProjectEntities } from '../../../../state/entities/ProjectEntities.ts'
import type { CanvasViewConversionPort } from '../../conversion/tsx/CanvasViewConversion.ts'
import type {
  CanvasPreviewPort,
  CanvasPreviewRequest,
  CanvasPreviewResources,
} from '../../../inspection/preview/CanvasPreview.ts'
import { CanvasPreviewInputs } from '../../../inspection/preview/CanvasPreviewInputs.ts'
import type { ViewDeclaration, ViewDefinition } from './ViewDeclaration.ts'
import { ViewKind } from './ViewDeclaration.ts'
import {
  ComputePayload,
  type CanvasFirstFrameInput,
  type CanvasFirstFrameResource,
  type CanvasFirstFrameResult,
} from '../../../../compute/ComputeContracts.ts'
import type {
  CanvasRenderInput,
  CanvasResource,
} from '../../../../../canvas/render/RenderContracts.ts'
import type { Compute } from '../../../../compute/WorkspaceCompute.ts'
import { RuntimeObservation } from '../../../../compute/performance/RuntimePerformance.ts'

interface CanvasDeclarations {
  readonly definitions: Map<string, ViewDefinition>
  readonly failures: Error[]
  readonly frames: Map<string, Promise<CanvasFirstFrameResult>>
}

class CanvasPreviewArtifact extends FormatEntity {
  declare private readonly previewArtifactNominal: never

  public constructor(
    relativePath: string,
    baseline: EntityReadBaseline,
    private readonly png: Uint8Array,
  ) {
    super(relativePath, relativePath, baseline)
  }

  public override encode(): readonly EncodedEntityFile[] {
    return [{ fileRelativePath: this.sourceRelativePath, bytes: this.png }]
  }
}

export class CanvasViewArtifacts {
  declare private readonly nominal: never

  public constructor(
    private readonly entities: Pick<ProjectEntities, 'canvasSourceResult' | 'scripts'>,
    private readonly conversion: CanvasViewConversionPort,
    private readonly preview: CanvasPreviewPort,
    private readonly canvasRender: Option.Option<CanvasPreviewResources>,
    private readonly compute: Compute,
  ) {}

  /**
   * @throws {Failure<string, object>} Canvas 源诊断失败或派生声明冲突。
   * @throws {BaselineConflict<object>} 内联脚本基线冲突。
   */
  public declare(snapshot: LogicalEntitySnapshot): ViewDeclaration {
    const definitions: Map<string, ViewDefinition> = new Map()
    definitions.set(ReferenceViewEntity.paletteRelativePath, {
      kind: ViewKind.Reference,
      content:
        /**
         * @throws {import('../../../../state/entities/sources/EntityCanvasResources.ts').CanvasResourceMissingFailure} 调色板资源缺失。
         * @throws {import('../../../../../project/GuidFormat.ts').GuidConflictFailure} 资源 GUID 指向多个实体。
         * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        async (): Promise<ReferenceViewEntity> =>
          ProjectPaletteReference.declare(await this.preview.palette(snapshot, Option.none())),
    })
    const failures: Error[] = []
    const frames: Map<string, Promise<CanvasFirstFrameResult>> = new Map()
    const sourceDiagnostics: ReadonlyMap<string, LogicalDiagnostic> = new Map(
      snapshot.diagnostics.flatMap(
        (diagnostic: LogicalDiagnostic): (readonly [string, LogicalDiagnostic])[] =>
          [diagnostic.relativePath, ...diagnostic.relatedRelativePaths].map(
            (relativePath: string): readonly [string, LogicalDiagnostic] => [
              relativePath,
              diagnostic,
            ],
          ),
      ),
    )
    for (const source of snapshot.entities) {
      const sourceRelativePath: string = source.primaryRelativePath
      const diagnostic: Option.Option<LogicalDiagnostic> = Option.fromUndefinedOr(
        sourceDiagnostics.get(sourceRelativePath),
      )
      const canvas: boolean =
        source instanceof LogicalGuidAsset && source.kind === LogicalEntityKind.Canvas
      if (
        !canvas &&
        !(
          source.kind === LogicalEntityKind.RawFile &&
          Option.isSome(diagnostic) &&
          posix.extname(sourceRelativePath) === '.canvas'
        )
      )
        continue
      if (Option.isSome(diagnostic)) {
        const issue: LogicalDiagnostic = diagnostic.value
        throw new Failure(issue.kind, issue.detail + ': ' + issue.relativePath, issue)
      }
      const relativePath: string = DerivedViewPaths.forCanvas(sourceRelativePath)
      const outline: ParsedPath = posix.parse(relativePath)
      const parsed: Result.Result<CanvasEntity, Error> = this.entities.canvasSourceResult(
        snapshot,
        source.require(LogicalGuidAsset),
      )
      if (Result.isFailure(parsed)) {
        definitions.set(relativePath, {
          kind: ViewKind.Canvas,
          content: (): Promise<never> => Promise.reject(parsed.failure),
        })
        continue
      }
      const entity: CanvasEntity = parsed.success
      const view: CanvasPreviewRequest['view'] = {
        sourceEntityId: entity.id,
        baseline: entity.baseline,
        document: entity.document,
      }
      definitions.set(relativePath, {
        kind: ViewKind.Canvas,
        /**
         * @throws {Failure<string, object>} Canvas 无法转为 TSX。
         */
        content: (): Promise<CanvasViewEntity> =>
          this.conversion.toTsx(entity, relativePath, DerivedViewPaths.canvasModule(relativePath)),
      })
      if (Option.isSome(this.canvasRender)) {
        const render: CanvasPreviewResources = this.canvasRender.value
        const pngRelativePath: string = posix.join(outline.dir, outline.name + '.png')
        definitions.set(pngRelativePath, {
          kind: ViewKind.Artifact,
          content:
            /**
             * @throws {Failure<string, object>} Canvas 预览准备或首帧失败。
             */
            (): Promise<CanvasPreviewArtifact> =>
              this.previewArtifact(snapshot, pngRelativePath, view, render, frames),
        })
      }
    }
    if (Option.isSome(this.canvasRender))
      this.declareInline(snapshot, this.canvasRender.value, { definitions, failures, frames })
    this.preview.retainPaths(new Set(definitions.keys()))
    return { definitions, failures }
  }

  /**
   * @throws {Failure<string, object>} 派生声明路径重复。
   * @throws {BaselineConflict<object>} 内联脚本基线冲突。
   */
  private declareInline(
    snapshot: LogicalEntitySnapshot,
    render: CanvasPreviewResources,
    { definitions, failures, frames }: CanvasDeclarations,
  ): void {
    for (const source of snapshot.entities) {
      if (
        source.kind !== LogicalEntityKind.InlineScript &&
        source.kind !== LogicalEntityKind.CodeRepositoryScript
      )
        continue
      const result: Result.Result<readonly ScriptEntity[], Error> = Result.try({
        try:
          /**
           * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
           */
          (): readonly ScriptEntity[] => this.entities.scripts(snapshot, [source.id]),
        catch: WorkspaceFailure.from,
      })
      if (Result.isFailure(result)) {
        if (result.failure instanceof BaselineConflict) throw result.failure
        failures.push(result.failure)
        continue
      }
      const script: ScriptEntity = Option.getOrThrow(Option.fromUndefinedOr(result.success[0]))
      const collision: Option.Option<Error> = this.declareScriptPreviews(
        snapshot,
        script,
        render,
        definitions,
        frames,
      )
      if (Option.isSome(collision)) throw collision.value
    }
  }

  private declareScriptPreviews(
    snapshot: LogicalEntitySnapshot,
    script: ScriptEntity,
    render: CanvasPreviewResources,
    definitions: CanvasDeclarations['definitions'],
    frames: CanvasDeclarations['frames'],
  ): Option.Option<Error> {
    const path: ParsedPath = posix.parse(script.sourceRelativePath)
    let index: number = 0
    for (const { argument } of LocalAstCalls.canvasArguments(script.ast.nodes)) {
      if (argument.variable || !CanvasConverter.isInline(argument.decodedText)) continue
      const relativePath: string = posix.join(
        DerivedViewPaths.viewsRelativePath,
        path.dir,
        path.name + '_inline_' + String(index) + '.png',
      )
      index += 1
      if (definitions.has(relativePath))
        return Option.some(
          new Failure('project-views', '派生声明路径重复: ' + relativePath, {
            relativePath,
          }),
        )
      definitions.set(relativePath, {
        kind: ViewKind.Artifact,
        /**
         * @throws {Failure<string, object>} 内联 Canvas 无法解析或渲染。
         */
        content: (): Promise<CanvasPreviewArtifact> =>
          this.previewArtifact(
            snapshot,
            relativePath,
            {
              sourceEntityId: relativePath,
              baseline: script.baseline,
              document: CanvasConverter.fromInline(argument.decodedText),
            },
            render,
            frames,
          ),
      })
    }
    return Option.none()
  }

  /**
   * @throws {Failure<string, object>} Canvas 预览准备或首帧失败。
   */
  private async previewArtifact(
    snapshot: LogicalEntitySnapshot,
    relativePath: string,
    view: CanvasPreviewRequest['view'],
    render: CanvasPreviewResources,
    frames: CanvasDeclarations['frames'],
  ): Promise<CanvasPreviewArtifact> {
    const {
      input: materialize,
      baseline,
      fingerprint,
      documentBytes,
    }: Awaited<ReturnType<CanvasPreviewPort['prepare']>> = await this.preview.prepare(
      CanvasPreviewInputs.firstFrame(view, render.fonts),
      snapshot,
    )
    const output: CanvasFirstFrameResult = await this.preview.firstFrame(
      relativePath,
      fingerprint,
      /**
       * @throws {Failure<string, object>} Canvas 首帧渲染失败。
       */
      (): Promise<CanvasFirstFrameResult> => {
        const current: Option.Option<Promise<CanvasFirstFrameResult>> = Option.fromUndefinedOr(
          frames.get(fingerprint),
        )
        if (Option.isSome(current)) return current.value
        const frame: Promise<CanvasFirstFrameResult> = this.compute.run(
          ComputePayload.canvasFirstFrame,
          (): CanvasFirstFrameInput => {
            RuntimeObservation.count('canvasFirstFrameCount', 1)
            const input: CanvasRenderInput = materialize()
            return {
              documentBytes,
              viewport: input.viewport,
              palette: input.palette,
              fonts: input.fonts,
              timeSeconds: input.timeSeconds,
              resources: input.resources.map(
                (resource: CanvasResource): CanvasFirstFrameResource => ({
                  ...resource,
                  textureMaxSize: Option.toArray(resource.textureMaxSize),
                  imageSlices: ImageSlice.encode(resource.imageSlices),
                }),
              ),
            }
          },
        )
        frames.set(fingerprint, frame)
        return frame
      },
    )
    return new CanvasPreviewArtifact(relativePath, baseline, output.png)
  }
}
