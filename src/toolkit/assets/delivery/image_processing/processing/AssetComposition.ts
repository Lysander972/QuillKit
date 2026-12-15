import { posix } from 'node:path'
import { Option } from 'effect'
import type { CanvasKit, Image, Paint, Shader, Surface } from 'canvaskit-wasm'
import {
  CanvasDocument,
  CanvasNode,
  ListVar,
  LongVar,
  StringVar,
  Vector3Var,
} from '../../../../canvas/CanvasValues.ts'
import { CanvasRenderer } from '../../../../canvas/render/CanvasRenderer.ts'
import { CpuSpine } from '../../../../canvas/render/CpuSpine.ts'
import type {
  CanvasRenderInput,
  CanvasResource,
} from '../../../../canvas/render/RenderContracts.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import type { AssetProcessing } from './AssetProcessing.ts'
import { CanvasResourceKind } from '../../../../canvas/render/RenderContracts.ts'

export interface AssetFile {
  readonly name: string
  readonly bytes: Uint8Array
}

interface NineSliceComposition {
  readonly file: AssetFile
  readonly slice: Parameters<AssetProcessing['renderSlice']>[0]['slice']
}

export class AssetComposition {
  public static readonly templateVersion: string = 'panel-v1'

  private constructor() {}

  public static nineSlice(file: AssetFile, backend: CanvasKit): NineSliceComposition {
    const texture: Image = Option.getOrThrowWith(
      Option.fromNullishOr(backend.MakeImageFromEncoded(file.bytes)),
      (): Error => new Failure('nine-slice', '无法解码中心纹理', { name: file.name }),
    )
    try {
      // panel-v1 的主体和原生切片坐标以固定 72×72 底图为基准，与生成分辨率无关。
      const width: number = 72
      const height: number = 72
      const surface: Surface = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeSurface(width, height)),
      )
      const paint: Paint = new backend.Paint()
      try {
        const canvas: ReturnType<Surface['getCanvas']> = surface.getCanvas()
        canvas.clear(backend.TRANSPARENT)
        paint.setAntiAlias(true)
        paint.setColor(backend.Color4f(0.13, 0.16, 0.21, 1))
        canvas.drawRRect(backend.RRectXY(backend.LTRBRect(3, 4, 65, 67), 8, 8), paint)
        paint.setColor(backend.Color4f(0.73, 0.52, 0.27, 1))
        canvas.drawCircle(5, 6, 4, paint)
        canvas.drawCircle(64, 64, 3, paint)

        // 中心遮罩从四边向内渐变，覆盖范围与四条切线分离。
        const horizontal: Shader = backend.Shader.MakeLinearGradient(
          [14, 0],
          [57, 0],
          [backend.TRANSPARENT, backend.WHITE, backend.WHITE, backend.TRANSPARENT],
          [0, 0.12, 0.88, 1],
          backend.TileMode.Decal,
        )
        const vertical: Shader = backend.Shader.MakeLinearGradient(
          [0, 16],
          [0, 58],
          [backend.TRANSPARENT, backend.WHITE, backend.WHITE, backend.TRANSPARENT],
          [0, 0.12, 0.88, 1],
          backend.TileMode.Decal,
        )
        const mask: Shader = backend.Shader.MakeBlend(backend.BlendMode.DstIn, horizontal, vertical)
        canvas.saveLayer()
        paint.setColor(backend.WHITE)
        canvas.drawImageRect(
          texture,
          backend.LTRBRect(0, 0, texture.width(), texture.height()),
          backend.LTRBRect(14, 16, 57, 58),
          paint,
        )
        paint.setShader(mask)
        paint.setBlendMode(backend.BlendMode.DstIn)
        canvas.drawPaint(paint)
        canvas.restore()
        mask.delete()
        vertical.delete()
        horizontal.delete()
        const image: Image = surface.makeImageSnapshot()
        try {
          const bytes: Uint8Array = Option.getOrThrow(
            Option.fromNullishOr(image.encodeToBytes(backend.ImageFormat.PNG)),
          )
          return {
            file: { name: posix.basename(file.name, posix.extname(file.name)) + '.png', bytes },
            slice: {
              sourceBody: { left: 3, bottom: 5, right: 65, top: 68 },
              slicedBorderLB: { x: 12, y: 11, z: 0 },
              slicedBorderRT: { x: 13, y: 14, z: 0 },
              slicedRectLB: { x: 0, y: 0, z: 0 },
              slicedRectRT: { x: width, y: height, z: 0 },
            },
          }
        } finally {
          image.delete()
        }
      } finally {
        paint.delete()
        surface.dispose()
      }
    } finally {
      texture.delete()
    }
  }
}

export class SpineAssetValidation {
  private constructor() {}

  /**
   * @anchor asset-processing-contract
   * @throws {Failure<"spine-asset", {}>} Spine 候选文件无效。
   * @throws {Failure<string, object>} 图集纹理或候选文件无效。
   */
  public static async validate(files: readonly AssetFile[], backend: CanvasKit): Promise<void> {
    const atlases: readonly AssetFile[] = files.filter(
      (file: AssetFile): boolean => posix.extname(file.name) === '.atlas',
    )
    const skeletons: readonly AssetFile[] = files.filter((file: AssetFile): boolean =>
      ['.json', '.skel'].includes(posix.extname(file.name)),
    )
    if (atlases.length !== 1 || skeletons.length !== 1)
      throw new Failure('spine-asset', 'Spine 候选需要一个图集和一个骨架文件', {})
    const atlas: AssetFile = Option.getOrThrow(Option.fromUndefinedOr(atlases.at(0)))
    const skeleton: AssetFile = Option.getOrThrow(Option.fromUndefinedOr(skeletons.at(0)))
    const images: AssetFile[] = []
    CpuSpine.inspectAtlas(
      atlas.bytes,
      /**
       * @anchor asset-processing-contract
       * @throws {Failure<"spine-asset", {}>} 图集页缺少同名 PNG 或无法解码纹理。
       */
      (name: string): CanvasRenderInput['viewport'] => {
        const file: AssetFile = Option.getOrThrowWith(
          Option.fromUndefinedOr(
            files.find(
              (candidate: AssetFile): boolean =>
                candidate.name === name && posix.extname(name) === '.png',
            ),
          ),
          (): Error => new Failure('spine-asset', '图集页缺少同名 PNG', { name }),
        )
        const image: Image = Option.getOrThrowWith(
          Option.fromNullishOr(backend.MakeImageFromEncoded(file.bytes)),
          (): Error => new Failure('spine-asset', '无法解码图集纹理', { name }),
        )
        try {
          images.push(file)
          return { width: image.width(), height: image.height() }
        } finally {
          image.delete()
        }
      },
    )
    if (images.length === 0 || files.length !== images.length + 2)
      throw new Failure('spine-asset', '图集页与候选文件不一致', {})
    const json: boolean = posix.extname(skeleton.name) === '.json'
    const resources: readonly CanvasResource[] = [atlas, skeleton, ...images].map(
      (file: AssetFile, index: number): CanvasResource => ({
        guid: String(index + 1).padStart(32, '0'),
        kind:
          index === 0
            ? CanvasResourceKind.SpineAtlas
            : index === 1
              ? json
                ? CanvasResourceKind.SpineJson
                : CanvasResourceKind.SpineBinary
              : CanvasResourceKind.Image,
        sourceRelativePath: file.name,
        revision: 'unsaved',
        bytes: file.bytes,
        textureMaxSize: Option.none(),
        imageSlices: { slice: Option.none(), legacySlice: Option.none() },
      }),
    )
    const [atlasResource, skeletonResource, ...textureResources]: readonly CanvasResource[] =
      resources
    const atlasGuid: string = Option.getOrThrow(Option.fromUndefinedOr(atlasResource)).guid
    const skeletonGuid: string = Option.getOrThrow(Option.fromUndefinedOr(skeletonResource)).guid
    const textureGuids: readonly string[] = textureResources.map(
      (resource: CanvasResource): string => resource.guid,
    )
    // jscpd:ignore-start — Spine 探测节点的类型、名称和固定尺寸属于独立的渲染校验。
    const spine: CanvasNode = new CanvasNode('UISpine')
    spine.fields.set('name', StringVar.of('骨架'))
    spine.fields.set('size', Vector3Var.of(128, 128, 1))
    // jscpd:ignore-end
    spine.fields.set('animIndex', LongVar.of(0n))
    spine.fields.set('atlasGuid', StringVar.of(atlasGuid))
    spine.fields.set(json ? 'jsonGuid' : 'skelGuid', StringVar.of(skeletonGuid))
    spine.fields.set(
      'pngGuids',
      ListVar.of(textureGuids.map((guid: string): StringVar => StringVar.of(guid))),
    )
    const root: CanvasNode = new CanvasNode('Canvas')
    root.addChild(spine)
    const document: CanvasDocument = new CanvasDocument('Spine', root)
    await CanvasRenderer.render(
      {
        document,
        viewport: { width: 128, height: 128 },
        resources,
        palette: new Map(),
        fonts: [],
        timeSeconds: 0.25,
      },
      backend,
    )
  }
}
