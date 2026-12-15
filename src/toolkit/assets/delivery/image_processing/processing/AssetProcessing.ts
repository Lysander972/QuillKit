import { Failure, WorkspaceFailure } from '../../../../foundation/failures/Failure.ts'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import {
  CanvasDocument,
  CanvasNode,
  ColorVar,
  LongVar,
  StringVar,
  Vector3Var,
} from '../../../../canvas/CanvasValues.ts'
import { Option } from 'effect'
import type { CanvasKit, Image } from 'canvaskit-wasm'
import { CanvasRenderer } from '../../../../canvas/render/CanvasRenderer.ts'
import type { Vector3 } from '../../../../canvas/render/CanvasTypesBase.ts'
import type {
  CanvasRenderInput,
  CanvasRenderResult,
} from '../../../../canvas/render/RenderContracts.ts'
import type { NineSlicePixelRect } from '../geometry/NineSliceGeometry.ts'
import { NineSlicePlacement, type PlacedNineSlice } from '../geometry/NineSlicePlacement.ts'
import { CanvasResourceKind } from '../../../../canvas/render/RenderContracts.ts'

/** @anchor asset-inspection-requirements */
export enum ImageFormat {
  Png = 'png',
  Jpeg = 'jpeg',
}

/** @anchor asset-inspection-requirements */
export class ImageRequirement {
  declare private readonly imageNominal: never

  /** @anchor asset-inspection-requirements */
  public constructor(
    public readonly format: ImageFormat,
    public readonly width: number,
    public readonly height: number,
    public readonly requireTransparency: boolean,
  ) {}
}

/** @anchor asset-processing-contract */
interface AssetInspection {
  readonly memberNames: readonly string[]
  readonly requirement: ImageRequirement
  readonly diagnostics: readonly string[]
  readonly image: Option.Option<ImageMeasurement>
}

/** @anchor asset-processing-contract */
interface ImageMeasurement {
  readonly width: number
  readonly height: number
  readonly transparentPixels: number
  readonly translucentPixels: number
}

/** @anchor asset-processing-contract */
interface CandidateFile {
  readonly name: string
  readonly content: AsyncIterable<Uint8Array>
}

/** @anchor asset-processing-contract */
interface AssetSlice {
  readonly slicedBorderLB: Vector3
  readonly slicedBorderRT: Vector3
  readonly slicedRectLB: Vector3
  readonly slicedRectRT: Vector3
  readonly sourceBody: NineSlicePixelRect
}

export class AssetSliceCoordinates {
  private constructor() {}

  public static toPixelRect(lower: Vector3, upper: Vector3): NineSlicePixelRect {
    return { left: lower.x, bottom: lower.y, right: upper.x, top: upper.y }
  }
}

/** @anchor asset-processing-contract */
interface AssetSliceSize {
  readonly width: number
  readonly height: number
}

/** @anchor asset-processing-contract */
interface AssetSliceRequest {
  readonly file: CandidateFile
  readonly slice: AssetSlice
  readonly sizes: readonly AssetSliceSize[]
}

/** @anchor asset-processing-contract */
export interface AssetSlicePreview {
  readonly images: readonly Awaited<ReturnType<typeof CanvasRenderer.render>>[]
}

/** @anchor asset-processing-contract */
export interface AssetProcessing {
  /**
   * @anchor asset-processing-contract
   * @throws {Failure<string, object>} 图片候选无效。
   */
  inspect(
    files: readonly CandidateFile[],
    requirement: ImageRequirement,
    backend: CanvasKit,
    signal: AbortSignal,
  ): Promise<AssetInspection>
  /** @anchor asset-processing-contract */
  renderSlice(
    request: AssetSliceRequest,
    backend: CanvasKit,
    signal: AbortSignal,
  ): Promise<AssetSlicePreview>
}

/** @anchor asset-processing-contract */
export class WorkspaceAssetProcessing {
  private constructor() {}

  /**
   * @anchor asset-processing-contract
   * @throws {Failure<string, object>} 图片候选无效。
   */
  public static inspect(
    files: readonly CandidateFile[],
    requirement: ImageRequirement,
    backend: CanvasKit,
    signal: AbortSignal,
  ): Promise<AssetInspection> {
    return WorkspaceAssetProcessing.inspectImage(files, requirement, backend, signal).catch(
      (error: unknown): never => {
        throw WorkspaceFailure.from(error)
      },
    )
  }

  /**
   * @anchor asset-processing-contract
   * @throws {Failure<string, object>} 图片候选无效。
   */
  private static async inspectImage(
    files: readonly CandidateFile[],
    requirement: ImageRequirement,
    backend: CanvasKit,
    signal: AbortSignal,
  ): Promise<AssetInspection> {
    if (files.length !== 1) throw new Failure('asset-processing', '图片候选必须包含一张贴图', {})
    const file: CandidateFile = Option.getOrThrow(Option.fromUndefinedOr(files.at(0)))
    const bytes: Buffer = await buffer(Readable.from(file.content, { signal }))
    const signature: Buffer =
      requirement.format === ImageFormat.Png
        ? Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        : Buffer.from([0xff, 0xd8, 0xff])
    if (!bytes.subarray(0, signature.length).equals(signature))
      throw new Failure('asset-processing', '图片实际格式与要求不符：' + file.name, {
        name: file.name,
      })
    const image: Image = WorkspaceAssetProcessing.decode(backend, bytes, file.name)
    try {
      if (image.width() !== requirement.width || image.height() !== requirement.height)
        throw new Failure('asset-processing', '图片尺寸与要求不符：' + file.name, {
          name: file.name,
        })
      const pixels: ReturnType<Image['readPixels']> = image.readPixels(0, 0, {
        width: image.width(),
        height: image.height(),
        alphaType: backend.AlphaType.Unpremul,
        colorType: backend.ColorType.RGBA_8888,
        colorSpace: backend.ColorSpace.SRGB,
      })
      if (!(pixels instanceof Uint8Array))
        throw new Failure('asset-processing', '无法读取图片像素：' + file.name, {
          name: file.name,
        })
      let transparentPixels: number = 0
      let translucentPixels: number = 0
      for (const [index, alpha] of pixels.entries()) {
        if (index % 4 !== 3) continue
        if (alpha === 0) transparentPixels++
        else if (alpha < 255) translucentPixels++
      }
      if (transparentPixels === image.width() * image.height())
        throw new Failure('asset-processing', '图片没有可见像素：' + file.name, {
          name: file.name,
        })
      if (requirement.requireTransparency && transparentPixels + translucentPixels === 0)
        throw new Failure('asset-processing', '图片没有透明像素：' + file.name, {
          name: file.name,
        })
      return {
        memberNames: [file.name],
        requirement,
        diagnostics: [],
        image: Option.some({
          width: image.width(),
          height: image.height(),
          transparentPixels,
          translucentPixels,
        }),
      }
    } finally {
      image.delete()
    }
  }

  /**
   * @anchor asset-processing-contract
   * @throws {Failure<string, object>} 九宫格预览输入或解码失败。
   * @throws {Failure<"nine-slice-placement", {}>} 九宫格源矩形、主体、边距或目标无效。
   */
  public static async renderSlice(
    request: AssetSliceRequest,
    backend: CanvasKit,
    signal: AbortSignal,
  ): Promise<AssetSlicePreview> {
    const bytes: Uint8Array = await buffer(Readable.from(request.file.content, { signal }))
    const image: Image = WorkspaceAssetProcessing.decode(backend, bytes, request.file.name)
    try {
      const resource: CanvasRenderInput['resources'][number] = {
        guid: String(1).padStart(32, '0'),
        sourceRelativePath: request.file.name,
        revision: 'unsaved',
        kind: CanvasResourceKind.Image,
        bytes,
        textureMaxSize: Option.none(),
        imageSlices: { slice: Option.none(), legacySlice: Option.none() },
      }
      const images: CanvasRenderResult[] = []
      for (const size of request.sizes) {
        signal.throwIfAborted()
        images.push(
          await CanvasRenderer.render(
            WorkspaceAssetProcessing.sliceInput(request.slice, size, resource, image),
            backend,
          ),
        )
      }
      return { images }
    } finally {
      image.delete()
    }
  }

  /**
   * @anchor asset-processing-contract
   * @throws {Failure<string, object>} 无法解码图片。
   */
  private static decode(backend: CanvasKit, bytes: Uint8Array, name: string): Image {
    return Option.getOrThrowWith(
      Option.fromNullishOr(backend.MakeImageFromEncoded(bytes)),
      (): Error => new Failure('asset-processing', '无法解码图片：' + name, { name }),
    )
  }

  /**
   * @anchor asset-processing-contract
   * @throws {Failure<string, object>} 预览矩形字段无效。
   */
  private static previewRect(name: string, size: AssetSliceSize): CanvasNode {
    const node: CanvasNode = new CanvasNode('UIRect')
    node.fields.set('name', StringVar.of(name))
    node.fields.set('size', Vector3Var.of(size.width, size.height, 0))
    return node
  }

  /**
   * @anchor asset-processing-contract
   * @throws {Failure<string, object>} 预览节点字段无效。
   * @throws {Failure<"asset-processing", {}>} 九宫格预览主体尺寸必须为整数像素。
   * @throws {Failure<"nine-slice-placement", {}>} 九宫格源矩形、主体、边距或目标无效。
   */
  private static sliceInput(
    slice: AssetSlice,
    size: AssetSliceSize,
    resource: CanvasRenderInput['resources'][number],
    image: Image,
  ): CanvasRenderInput {
    if (![size.width, size.height].every(Number.isSafeInteger))
      throw new Failure('asset-processing', '九宫格预览主体尺寸必须为整数像素', {})
    const backdrop: PlacedNineSlice = NineSlicePlacement.place(
      { width: image.width(), height: image.height() },
      AssetSliceCoordinates.toPixelRect(slice.slicedRectLB, slice.slicedRectRT),
      slice.sourceBody,
      AssetSliceCoordinates.toPixelRect(slice.slicedBorderLB, slice.slicedBorderRT),
      size,
    )
    const skin: CanvasNode = WorkspaceAssetProcessing.previewRect('底图', backdrop.extent)
    skin.fields.setSlicedImage(
      resource.guid,
      slice.slicedRectLB,
      slice.slicedRectRT,
      slice.slicedBorderLB,
      slice.slicedBorderRT,
    )

    // jscpd:ignore-start — 素材预览用透明主体标记底图放置基准，工程写回创建有独立样式的可见底图。
    const subject: CanvasNode = WorkspaceAssetProcessing.previewRect('主体', size)
    subject.fields.set('anchor', LongVar.of(0n))
    subject.fields.set('parentAnchor', LongVar.of(0n))
    subject.fields.set('Pos', Vector3Var.of(-backdrop.left, size.height - backdrop.top, 0))
    subject.fields.set('color', ColorVar.rgba(0, 0, 0, 0))
    // jscpd:ignore-end
    const root: CanvasNode = new CanvasNode('Canvas')
    root.addChild(skin)
    root.addChild(subject)

    return {
      document: new CanvasDocument('九宫格预览', root),
      viewport: backdrop.extent,
      resources: [
        {
          ...resource,
          imageSlices: {
            slice: Option.none(),
            legacySlice: Option.some([
              slice.slicedBorderLB.x,
              slice.slicedBorderRT.x,
              slice.slicedBorderLB.y,
              slice.slicedBorderRT.y,
              slice.slicedRectLB.x,
              image.width() - slice.slicedRectRT.x,
              slice.slicedRectLB.y,
              image.height() - slice.slicedRectRT.y,
            ]),
          },
        },
      ],
      palette: new Map(),
      fonts: [],
      timeSeconds: 0,
    }
  }
}
