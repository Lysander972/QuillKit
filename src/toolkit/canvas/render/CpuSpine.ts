import { FileText } from '../../foundation/text/FileText.ts'
import { Failure } from '../../foundation/failures/Failure.ts'
import { BaseTexture, BLEND_MODES, TextureMatrix } from '@pixi/core'
import { TextureAtlas, TextureAtlasRegion, TextureFilter, Vector2 } from '@pixi-spine/base'
import {
  AnimationState,
  AnimationStateData,
  AtlasAttachmentLoader,
  ClippingAttachment,
  MeshAttachment,
  RegionAttachment,
  Skeleton,
  SkeletonBinary,
  SkeletonJson,
  type Animation,
  type SkeletonData,
  type Slot,
} from '@pixi-spine/runtime-3.8'
import type {
  Canvas,
  CanvasKit,
  ColorFilter,
  Image,
  Paint,
  Path,
  PathBuilder,
  Shader,
  Surface,
  Vertices,
} from 'canvaskit-wasm'
import { Array as EffectArray, Option } from 'effect'
import { CanvasImageComposition } from './CanvasImageComposition.ts'
import { CanvasPixelGrid, type PaintBounds } from './CanvasPixelGrid.ts'
import type { CanvasColor, SpineFields } from './CanvasTypesBase.ts'
import type { CanvasLayoutNode } from './CpuCanvasLayout.ts'
import type { CanvasDrawContext, CanvasRenderInput, SpineDrawing } from './RenderContracts.ts'
import { CanvasResourceKind } from './RenderContracts.ts'
import { CompositeContent } from './CanvasImageComposition.ts'

interface AtlasTextureReady {
  (texture: BaseTexture): void
}

interface SpineAtlasResources {
  readonly atlas: TextureAtlas
  readonly images: Map<string, Image>
}

interface SpineMesh {
  readonly image: Image
  readonly positions: Float32Array
  readonly coordinates: Float32Array
  readonly indices: number[]
  readonly filter: TextureFilter
}

/** @anchor canvas-render-spine */
export class CpuSpine implements SpineDrawing {
  private readonly meshes: WeakMap<RegionAttachment | MeshAttachment, SpineMesh> = new WeakMap()
  private constructor(
    private readonly node: CanvasLayoutNode,
    private readonly atlas: TextureAtlas,
    private readonly images: ReadonlyMap<string, Image>,
    private readonly skeleton: Skeleton,
    private readonly animation: Option.Option<AnimationState>,
    private readonly paint: Paint,
  ) {}

  public get animated(): boolean {
    return (
      Option.isSome(this.animation) && this.animation.value.getCurrent(0).animation.duration > 0
    )
  }

  public close(): void {
    this.atlas.dispose()
    this.paint.delete()
  }

  public static inspectAtlas(
    bytes: Uint8Array,
    textureSize: (name: string) => CanvasRenderInput['viewport'],
  ): void {
    const atlas: TextureAtlas = new TextureAtlas()
    try {
      atlas.addSpineAtlas(
        FileText.decode(bytes),
        (name: string, load: AtlasTextureReady): void => {
          load(new BaseTexture(null, textureSize(name)))
        },
        (): void => {},
      )
    } finally {
      atlas.dispose()
    }
  }

  public static draw(
    fields: SpineFields,
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
  ): void {
    if (Option.isSome(fields.nameInBundle)) return
    if (
      Option.isNone(fields.atlasGuid) &&
      Option.isNone(fields.skelGuid) &&
      Option.isNone(fields.jsonGuid) &&
      Option.isNone(fields.pngGuids)
    )
      return
    session
      .spine(node.nodeIndices, (): CpuSpine => CpuSpine.load(fields, node, session))
      .draw(session)
  }

  public draw(session: CanvasDrawContext): void {
    const { skeleton, animation }: CpuSpine = this
    if (Option.isSome(animation)) {
      skeleton.setToSetupPose()
      animation.value.getCurrent(0).trackTime = Math.max(0, session.timeSeconds)
      animation.value.apply(skeleton)
    }
    const { canvas }: CanvasDrawContext = session
    const { effective, layout }: CanvasLayoutNode = this.node
    const { width, height, transformOriginX, transformOriginY }: CanvasLayoutNode['layout'] = layout
    const scale: number = this.scale(height)
    skeleton.scaleX = scale
    skeleton.scaleY = scale
    skeleton.updateWorldTransform()
    const pivotX: number = (width * transformOriginX) / 100
    const pivotY: number = (height * transformOriginY) / 100
    if (Option.isSome(effective.shadowColor) || Option.isSome(effective.outlineColor))
      this.drawEffects(session, pivotX, pivotY)
    canvas.save()
    try {
      canvas.translate(pivotX, pivotY)
      this.drawSlots(session, canvas)
    } finally {
      canvas.restore()
    }
  }

  private static load(
    fields: SpineFields,
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
  ): CpuSpine {
    const atlasGuid: string = Option.getOrThrowWith(
      fields.atlasGuid,
      (): Error => new Failure('cpu-spine', 'Canvas Spine 缺少图集', {}),
    )
    const textures: readonly string[] = Option.getOrThrowWith(
      fields.pngGuids,
      (): Error => new Failure('cpu-spine', 'Canvas Spine 缺少纹理列表', {}),
    )
    if (Option.isNone(fields.jsonGuid) && Option.isNone(fields.skelGuid))
      throw new Failure('cpu-spine', 'Canvas Spine 缺少骨架资源', {})

    const { backend }: CanvasDrawContext = session

    const images: Map<string, Image> = new Map()
    const atlas: TextureAtlas = new TextureAtlas()
    const paint: Paint = new backend.Paint()
    try {
      CpuSpine.loadAtlas(session, { atlas, images }, atlasGuid, textures)
      const { skeleton, animation }: ReturnType<typeof CpuSpine.pose> = CpuSpine.pose(
        fields,
        session,
        atlas,
      )
      return new CpuSpine(node, atlas, images, skeleton, animation, paint)
    } catch (error: unknown) {
      atlas.dispose()
      paint.delete()
      throw error
    }
  }

  private static loadAtlas(
    session: CanvasDrawContext,
    { atlas, images }: SpineAtlasResources,
    atlasGuid: string,
    textures: readonly string[],
  ): void {
    const atlasText: string = FileText.decode(
      session.resource(atlasGuid, CanvasResourceKind.SpineAtlas).bytes,
    )
    let index: number = 0
    atlas.addSpineAtlas(
      atlasText,
      (name: string, load: AtlasTextureReady): void => {
        const textureGuid: string = Option.getOrThrowWith(
          Option.fromUndefinedOr(textures[index++]),
          (): Error => new Failure('cpu-spine', 'Canvas Spine 图集页缺少纹理：' + name, { name }),
        )
        const image: Image = session.spineTexture(textureGuid)
        if (images.has(name))
          throw new Failure('cpu-spine', 'Canvas Spine 图集页重复：' + name, { name })
        images.set(name, image)
        const page: TextureAtlas['pages'][number] = EffectArray.getUnsafe(
          atlas.pages,
          atlas.pages.length - 1,
        )
        const declaredSize: boolean = page.width > 0 && page.height > 0
        load(
          new BaseTexture(null, {
            width: declaredSize ? page.width : image.width(),
            height: declaredSize ? page.height : image.height(),
          }),
        )
      },
      (): void => {},
    )
    if (index !== textures.length)
      throw new Failure('cpu-spine', 'Canvas Spine 纹理列表与图集页数不一致', {})
  }

  private static pose(
    fields: SpineFields,
    session: CanvasDrawContext,
    atlas: TextureAtlas,
  ): { readonly skeleton: Skeleton; readonly animation: Option.Option<AnimationState> } {
    const loader: AtlasAttachmentLoader = new AtlasAttachmentLoader(atlas)
    const data: SkeletonData = Option.isSome(fields.jsonGuid)
      ? new SkeletonJson(loader).readSkeletonData(
          FileText.decode(
            session.resource(fields.jsonGuid.value, CanvasResourceKind.SpineJson).bytes,
          ),
        )
      : new SkeletonBinary(loader).readSkeletonData(
          session.resource(Option.getOrThrow(fields.skelGuid), CanvasResourceKind.SpineBinary)
            .bytes,
        )
    for (const skin of data.skins)
      for (const { attachment } of skin.getAttachments())
        if (attachment instanceof RegionAttachment) attachment.updateOffset()
    const skeleton: Skeleton = new Skeleton(data)
    if (data.skins.length > 0) {
      skeleton.setSkin(
        EffectArray.getUnsafe(data.skins, CpuSpine.poseIndex(fields.skinIndex, data.skins.length)),
      )
      skeleton.setSlotsToSetupPose()
    }
    if (data.animations.length > 0) {
      const animation: Animation = EffectArray.getUnsafe(
        data.animations,
        CpuSpine.poseIndex(fields.animIndex, data.animations.length),
      )
      const state: AnimationState = new AnimationState(new AnimationStateData(data))
      state.setAnimationWith(0, animation, true)
      return { skeleton, animation: Option.some(state) }
    }
    return { skeleton, animation: Option.none() }
  }

  /** @fallback 游戏使用零基皮肤及动画索引，省略时选择首项，越界时取最近一端。 */
  private static poseIndex(index: Option.Option<number>, count: number): number {
    return Math.max(
      0,
      Math.min(
        count - 1,
        Option.getOrElse(index, (): number => 0),
      ),
    )
  }

  /**
   * @fallback 游戏以 200 解释非正骨架元数据高度，节点高度仍由布局计算。
   */
  private scale(height: number): number {
    const { height: skeletonHeight }: SkeletonData = this.skeleton.data
    return Math.fround(
      Math.fround(height) / (skeletonHeight > 0 ? Math.fround(skeletonHeight) : 200),
    )
  }

  private drawEffects(session: CanvasDrawContext, pivotX: number, pivotY: number): void {
    const { skeleton }: CpuSpine = this
    const { backend }: CanvasDrawContext = session
    const origin: Vector2 = new Vector2()
    const extent: Vector2 = new Vector2()
    skeleton.getBounds(origin, extent)
    if (extent.x <= 0 || extent.y <= 0) return
    CanvasPixelGrid.withDeviceLayer(
      session.canvas,
      backend,
      { left: pivotX + origin.x, top: pivotY + origin.y, width: extent.x, height: extent.y },
      (
        frame: Surface,
        { left, top, width, height }: PaintBounds,
        nodeToDevice: readonly number[],
      ): void => {
        const canvas: Canvas = frame.getCanvas()
        canvas.translate(pivotX, pivotY)
        this.drawSlots(session, canvas)
        const graphic: Image = frame.makeImageSnapshot()
        session.canvas.save()
        try {
          session.canvas.concat(
            Option.getOrThrow(Option.fromNullishOr(backend.Matrix.invert([...nodeToDevice]))),
          )
          CanvasImageComposition.composite(
            session,
            graphic,
            this.node,
            [left, top, width, height],
            Option.some([
              EffectArray.getUnsafe(nodeToDevice, 0),
              EffectArray.getUnsafe(nodeToDevice, 1),
              EffectArray.getUnsafe(nodeToDevice, 3),
              EffectArray.getUnsafe(nodeToDevice, 4),
            ]),
            CompositeContent.Effects,
          )
        } finally {
          session.canvas.restore()
          graphic.delete()
        }
      },
    )
  }

  private drawSlots(session: CanvasDrawContext, canvas: Canvas): void {
    const depth: number = canvas.getSaveCount()
    let clipping: Option.Option<ClippingAttachment> = Option.none()
    try {
      for (const slot of this.skeleton.drawOrder) {
        if (slot.bone.active) {
          const attachment: ReturnType<Slot['getAttachment']> = slot.getAttachment()
          if (attachment instanceof ClippingAttachment) {
            if (Option.isNone(clipping)) {
              canvas.save()
              CpuSpine.clip(session.backend, canvas, slot, attachment)
              clipping = Option.some(attachment)
            }
            continue
          }
          if (attachment instanceof RegionAttachment || attachment instanceof MeshAttachment)
            this.drawAttachment(session, canvas, slot, attachment)
        }
        if (Option.isSome(clipping) && clipping.value.endSlot === slot.data) {
          canvas.restore()
          clipping = Option.none()
        }
      }
    } finally {
      canvas.restoreToCount(depth)
    }
  }

  private static clip(
    backend: CanvasKit,
    canvas: Canvas,
    slot: Slot,
    attachment: ClippingAttachment,
  ): void {
    const points: Float32Array = new Float32Array(attachment.worldVerticesLength)
    attachment.computeWorldVertices(slot, 0, points.length, points, 0, 2)
    const builder: PathBuilder = new backend.PathBuilder()
    try {
      builder.addPolygon(points, true)
      const path: Path = builder.detach()
      try {
        canvas.clipPath(path, backend.ClipOp.Intersect, false)
      } finally {
        path.delete()
      }
    } finally {
      builder.delete()
    }
  }

  private drawAttachment(
    session: CanvasDrawContext,
    canvas: Canvas,
    slot: Slot,
    attachment: RegionAttachment | MeshAttachment,
  ): void {
    const mesh: SpineMesh = this.attachmentMesh(attachment)
    if (attachment instanceof MeshAttachment)
      attachment.computeWorldVertices(slot, 0, mesh.positions.length, mesh.positions, 0, 2)
    else attachment.computeWorldVertices(slot, mesh.positions, 0, 2)
    const alpha: number = Math.trunc(
      Math.fround(Math.fround(Math.fround(slot.color.a) * Math.fround(attachment.color.a)) * 255),
    )
    const divisor: number = Math.max(1, alpha)
    const channel: (slotTint: number, attachmentTint: number) => number = (
      slotTint: number,
      attachmentTint: number,
    ): number =>
      Math.trunc(
        Math.fround(Math.fround(Math.fround(slotTint) * Math.fround(attachmentTint)) * alpha),
      ) / divisor
    const color: CanvasColor = {
      r: channel(slot.color.r, attachment.color.r),
      g: channel(slot.color.g, attachment.color.g),
      b: channel(slot.color.b, attachment.color.b),
      a: alpha / 255,
      palette: Option.none(),
    }
    CpuSpine.mesh(session, canvas, this.paint, mesh, color, slot.data.blendMode)
  }

  private attachmentMesh(attachment: RegionAttachment | MeshAttachment): SpineMesh {
    const cached: Option.Option<SpineMesh> = Option.fromUndefinedOr(this.meshes.get(attachment))
    if (Option.isSome(cached)) return cached.value
    const region: RegionAttachment['region'] = attachment.region
    if (!(region instanceof TextureAtlasRegion))
      throw new Failure('cpu-spine', 'Canvas Spine 附件缺少图集区域', {})
    const image: Image = Option.getOrThrow(
      Option.fromUndefinedOr(this.images.get(region.page.name)),
    )
    const positions: Float32Array = new Float32Array(
      attachment instanceof MeshAttachment ? attachment.worldVerticesLength : 8,
    )
    let normalizedUvs: ArrayLike<number>
    let triangles: number[]
    if (attachment instanceof MeshAttachment) {
      const matrix: TextureMatrix = new TextureMatrix(region.texture)
      matrix.update()
      normalizedUvs = matrix.multiplyUvs(attachment.regionUVs, new Float32Array(positions.length))
      triangles = attachment.triangles
    } else {
      const { x0, y0, x1, y1, x2, y2, x3, y3 }: typeof region.texture._uvs = region.texture._uvs
      normalizedUvs = [x3, y3, x0, y0, x1, y1, x2, y2]
      triangles = [0, 1, 2, 0, 2, 3]
    }
    const coordinates: Float32Array = Float32Array.from(
      normalizedUvs,
      (value: number, coordinate: number): number =>
        value * (coordinate % 2 === 0 ? image.width() : image.height()),
    )
    const mesh: SpineMesh = {
      image,
      positions,
      coordinates,
      indices: triangles,
      filter: region.page.minFilter,
    }
    this.meshes.set(attachment, mesh)
    return mesh
  }

  private static mesh(
    session: CanvasDrawContext,
    canvas: Canvas,
    paint: Paint,
    { image, positions, coordinates, indices, filter: sampling }: SpineMesh,
    color: CanvasColor,
    blend: BLEND_MODES,
  ): void {
    const { backend }: CanvasDrawContext = session
    const shader: Shader = image.makeShaderOptions(
      backend.TileMode.Clamp,
      backend.TileMode.Clamp,
      sampling === TextureFilter.Nearest || sampling === TextureFilter.MipMapNearestNearest
        ? backend.FilterMode.Nearest
        : backend.FilterMode.Linear,
      backend.MipmapMode.None,
    )
    const vertices: Vertices = backend.MakeVertices(
      backend.VertexMode.Triangles,
      positions,
      coordinates,
      null,
      indices,
    )
    const filter: ColorFilter = CanvasImageComposition.multiplyColor(backend, color)
    try {
      paint.setShader(shader)
      paint.setColorFilter(filter)
      if (blend === BLEND_MODES.ADD) paint.setBlender(session.spineAdditiveBlender())
      else paint.setBlendMode(backend.BlendMode.SrcOver)
      canvas.drawVertices(vertices, backend.BlendMode.Src, paint)
    } finally {
      paint.setShader(null)
      paint.setColorFilter(null)
      filter.delete()
      vertices.delete()
      shader.delete()
    }
  }
}
