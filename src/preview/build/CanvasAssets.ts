import { FileText } from '@quillkit/host/text'
import { GuidMetadataParser } from '@quillkit/host/project-model/entities'
import { GuidIndex } from '@quillkit/host/project-model/guid'
import { Failure } from '@quillkit/host/failures'
import { readFile, readdir } from 'node:fs/promises'
import { join, extname } from 'node:path'
import type { CanvasKit } from 'canvaskit-wasm'
import { CanvasRenderer } from '@quillkit/host/canvas/render'
import type { SiteFiles } from './SiteFiles.ts'
import { Option } from 'effect'
import { ProjectSettingsParser } from '@quillkit/host/project-model'
import { LogicalEntityPaths } from '@quillkit/host/project-model/logical-entity-paths'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { CanvasConverter } from '@quillkit/host/canvas'
import type { CanvasDocument } from '@quillkit/host/canvas/model'
import {
  CanvasResourceFormats,
  type CanvasFont,
  type CanvasRenderInput,
  type CanvasResource,
  type CanvasResourceKind,
} from '@quillkit/host/canvas/render-contracts'
import type { CanvasColor } from '@quillkit/host/canvas/render/types'
import { CanvasPaletteReader } from '@quillkit/host/canvas/render/palette'
import { CanvasPreviewFont } from '@quillkit/host/preview-inputs'

interface PreviewResource {
  readonly guid: string
  readonly relativePath: string
  readonly textureMaxSize: Option.Option<number>
  readonly imageSlices: CanvasResource['imageSlices']
}
/** @anchor preview-assets */
interface CanvasSelection {
  readonly sourceRelativePath: string
  readonly outputRelativePath: string
}

class PreviewResourceMissingFailure extends Failure<'canvas-assets', { readonly guid: string }> {
  declare private readonly nominal: never

  public constructor(guid: string) {
    super('canvas-assets', `展示资源 GUID 未命中：${guid}`, { guid })
  }
}

class PreviewResourceFormatFailure extends Failure<
  'canvas-assets',
  { readonly sourceRelativePath: string }
> {
  declare private readonly nominal: never

  public constructor(sourceRelativePath: string) {
    super('canvas-assets', `展示资源格式不受支持：${sourceRelativePath}`, { sourceRelativePath })
  }
}

class PreviewPaletteMissingFailure extends Failure<'canvas-assets', object> {
  declare private readonly nominal: never

  public constructor() {
    super('canvas-assets', '工程未配置调色板文件', {})
  }
}

/** @anchor preview-assets */
export class CanvasAssets {
  declare private readonly nominal: never
  private static readonly selections: readonly CanvasSelection[] = [
    { sourceRelativePath: 'UI_Menu.canvas', outputRelativePath: 'menu' },
    { sourceRelativePath: 'UI_GameOver.canvas', outputRelativePath: 'game_over' },
  ]

  /** @anchor preview-assets */
  public constructor(private readonly projectFullPath: string) {}

  /**
   * @anchor preview-assets
   * @throws {import('@quillkit/host/project-model/guid').GuidConflictFailure} 工程中存在重复 GUID。
   * @throws {Failure<string, object>} Canvas 或其资源无效。
   */
  public async build(output: SiteFiles, backend: CanvasKit): Promise<void> {
    for (const { outputRelativePath, tsx, input } of await this.prepare()) {
      const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(input, backend)
      await output.bytes(`canvas/${outputRelativePath}.png`, png)
      await output.write(`canvas/${outputRelativePath}.tsx`, tsx)
    }
  }

  /**
   * @anchor preview-assets
   * @throws {import('@quillkit/host/project-model/guid').GuidConflictFailure} 工程中存在重复 GUID。
   * @throws {PreviewResourceMissingFailure} 引用的资源不存在。
   * @throws {PreviewResourceFormatFailure} 资源格式不受支持。
   * @throws {PreviewPaletteMissingFailure} 工程未配置调色板。
   * @throws {Failure<string, object>} Canvas 或其资源无效。
   */
  public async prepare(
    selections: readonly CanvasSelection[] = CanvasAssets.selections,
  ): Promise<readonly PreparedCanvas[]> {
    const assets: PreviewResource[] = []
    const guids: Set<string> = new Set()
    const entries: readonly string[] = await readdir(this.projectFullPath, { recursive: true })
    for (const entry of entries) {
      const relativePath: string = entry.replaceAll('\\', '/')
      if (!LogicalEntityPaths.isGuid(relativePath)) continue
      const text: string = FileText.decode(await readFile(join(this.projectFullPath, entry)))
      const guid: string = GuidMetadataParser.parse(text)
      assets.push({
        guid,
        relativePath: LogicalEntityPaths.guidPrimary(relativePath),
        textureMaxSize: GuidMetadataParser.textureMaxSize(text),
        imageSlices: GuidMetadataParser.imageSlices(text),
      })
    }
    const resourceIndex: GuidIndex<PreviewResource> = new GuidIndex(assets)
    resourceIndex.requireUnique()
    const documents: CanvasDocument[] = []
    for (const selection of selections) {
      const bytes: Buffer = await readFile(join(this.projectFullPath, selection.sourceRelativePath))
      const document: CanvasDocument = CanvasConverter.fromBinary(bytes)
      for (const guid of document.resourceGuids()) guids.add(guid)
      documents.push(document)
    }
    const resources: CanvasResource[] = []
    for (const guid of guids) {
      const resource: Option.Option<PreviewResource> = resourceIndex.find(guid)
      if (Option.isNone(resource)) throw new PreviewResourceMissingFailure(guid)
      const {
        relativePath: sourceRelativePath,
        textureMaxSize,
        imageSlices,
      }: PreviewResource = resource.value
      const kind: Option.Option<CanvasResourceKind> = CanvasResourceFormats.kind(
        extname(sourceRelativePath),
      )
      if (Option.isNone(kind)) throw new PreviewResourceFormatFailure(sourceRelativePath)
      const bytes: Buffer = await readFile(join(this.projectFullPath, sourceRelativePath))
      resources.push({
        guid,
        sourceRelativePath,
        kind: kind.value,
        bytes,
        textureMaxSize,
        imageSlices,
        revision: 'build',
      })
    }
    const palette: ReadonlyMap<string, CanvasColor> = await this.palette(
      CanvasPaletteReader.names(documents),
      resourceIndex,
    )
    const font: CanvasFont = await CanvasPreviewFont.load('res/fonts/Alibaba-Puhui_Medium.ttf')
    return documents.map(
      /** @throws {Failure<string, object>} Canvas 节点无效。 */ (
        document: CanvasDocument,
        index: number,
      ): PreparedCanvas => ({
        outputRelativePath: Option.getOrThrow(Option.fromNullishOr(selections[index]))
          .outputRelativePath,
        tsx: CanvasTsx.write(document, Option.none()),
        input: {
          document,
          viewport: { width: 1080, height: 2160 },
          resources,
          palette,
          fonts: [font],
          timeSeconds: 0,
        },
      }),
    )
  }

  /**
   * @throws {import('@quillkit/host/project-model/guid').GuidConflictFailure} 调色板 GUID 指向多个实体。
   * @throws {PreviewPaletteMissingFailure} 工程未配置调色板。
   * @throws {Failure<string, object>} 调色板数据无效。
   */
  private async palette(
    names: ReadonlySet<string>,
    resourceIndex: GuidIndex<PreviewResource>,
  ): Promise<ReadonlyMap<string, CanvasColor>> {
    if (names.size === 0) return new Map()
    const paletteGuid: Option.Option<string> = ProjectSettingsParser.paletteGuid(
      FileText.decode(
        await readFile(join(this.projectFullPath, LogicalEntityPaths.settingsRelativePath)),
      ),
    )
    if (Option.isNone(paletteGuid)) throw new PreviewPaletteMissingFailure()
    const { relativePath: paletteRelativePath }: PreviewResource = Option.getOrThrow(
      resourceIndex.find(paletteGuid.value),
    )
    return CanvasPaletteReader.read(
      await readFile(join(this.projectFullPath, paletteRelativePath)),
      Option.some(names),
    )
  }
}

/** @anchor preview-assets */
export interface PreparedCanvas {
  readonly outputRelativePath: string
  readonly tsx: string
  readonly input: CanvasRenderInput
}
