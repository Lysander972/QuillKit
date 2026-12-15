import type {
  Blender,
  Canvas,
  CanvasKit,
  ColorFilter,
  Image,
  ImageFilter,
  ImageInfo,
  MallocObj,
  Paint,
  Shader,
  Surface,
  Vertices,
} from 'canvaskit-wasm'
import { Array as EffectArray, Option } from 'effect'
import type { BoxFields, CanvasColor, Vector3 } from './CanvasTypesBase.ts'
import type { CanvasLayoutNode } from './CpuCanvasLayout.ts'
import type { CanvasDrawContext, CanvasViewport } from './RenderContracts.ts'
import { CanvasStencil } from './CanvasStencil.ts'
import { CanvasPixelGrid } from './CanvasPixelGrid.ts'
import { CanvasFill } from './CanvasFill.ts'
import { ImageSlice, type ImageSliceValues } from '../ImageSlice.ts'

interface Slices extends ReadonlyArray<number> {
  readonly 0: number
  readonly 1: number
  readonly 2: number
  readonly 3: number
  readonly length: 4
}

interface SliceSpan {
  readonly start: number
  readonly end: number
  readonly sampleStart: number
  readonly sampleEnd: number
}

export enum CompositeContent {
  Graphic = 'graphic',
  Effects = 'effects',
}

/** @anchor canvas-render-image-composition */
export class CanvasImageComposition {
  private constructor() {}

  public static multiplyColor(backend: CanvasKit, { r, g, b, a }: CanvasColor): ColorFilter {
    return backend.ColorFilter.MakeMatrix(backend.ColorMatrix.scaled(r, g, b, a))
  }

  /** @anchor canvas-render-image-composition */
  public static draw(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    masksChildren: boolean,
  ): Option.Option<CanvasStencil> {
    const effective: CanvasLayoutNode['effective'] = node.effective
    const { width, height }: CanvasViewport = node.layout
    const raw: boolean = 'fileGuid' in effective
    const imageGuid: Option.Option<string> =
      'fileGuid' in effective
        ? Option.filter(effective.fileGuid, (guid: string): boolean => guid.length > 0)
        : 'slicedPicGuid' in effective
          ? effective.slicedPicGuid
          : Option.none()
    if (!raw && Option.isNone(imageGuid)) return Option.none()
    if (width <= 0 || height <= 0) return Option.none()
    const softMaskGuid: Option.Option<string> =
      'softMaskGuid' in effective && Option.isSome(imageGuid)
        ? effective.softMaskGuid
        : Option.none()
    const backend: CanvasKit = session.backend
    const raster: CanvasViewport = {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
    }
    const f32Surface: boolean = masksChildren || Option.isSome(softMaskGuid)
    const rowBytes: number = raster.width * (f32Surface ? 16 : 4)
    const storage: MallocObj = f32Surface
      ? backend.Malloc(Float32Array, raster.width * raster.height * 4)
      : backend.Malloc(Uint8Array, rowBytes * raster.height)
    try {
      const layer: Surface = Option.getOrThrow(
        Option.fromNullishOr(
          backend.MakeRasterDirectSurface(
            {
              ...raster,
              alphaType: backend.AlphaType.Premul,
              colorType: f32Surface ? backend.ColorType.RGBA_F32 : backend.ColorType.RGBA_8888,
              colorSpace: backend.ColorSpace.SRGB,
            },
            storage,
            rowBytes,
          ),
        ),
      )
      try {
        return CanvasImageComposition.drawLayer(
          node,
          session,
          layer,
          raster,
          imageGuid,
          softMaskGuid,
          masksChildren,
        )
      } finally {
        layer.delete()
      }
    } finally {
      backend.Free(storage)
    }
  }

  private static drawLayer(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    layer: Surface,
    raster: CanvasViewport,
    imageGuid: Option.Option<string>,
    softMaskGuid: Option.Option<string>,
    masksChildren: boolean,
  ): Option.Option<CanvasStencil> {
    const {
      effective,
      layout: { width, height },
    }: CanvasLayoutNode = node
    const bounds: ReturnType<typeof CanvasPixelGrid.paintBounds> = CanvasPixelGrid.paintBounds(
      session.canvas,
      node.layout,
    )
    if (bounds.width === 0 || bounds.height === 0) return Option.none()
    const { backend }: CanvasDrawContext = session
    const paint: Paint = new backend.Paint()
    const local: Canvas = layer.getCanvas()
    local.clear(backend.TRANSPARENT)
    let tint: Option.Option<Blender> = Option.none()
    let linearTint: Option.Option<ColorFilter> = Option.none()
    try {
      const color: CanvasColor = Option.match(effective.color, {
        onSome: (value: CanvasColor): CanvasColor => session.color(value, node.nodeIndices),
        onNone: (): CanvasColor => ({ r: 1, g: 1, b: 1, a: 1, palette: Option.none() }),
      })
      if ('fileGuid' in effective && Option.isNone(softMaskGuid)) {
        const gamma: Blender = session.rawImageTint(color)
        tint = Option.some(gamma)
        paint.setBlender(gamma)
      }
      if (Option.isSome(imageGuid)) {
        const slice: Option.Option<BoxFields> =
          'slicedPicGuid' in effective ? Option.some(effective) : Option.none()
        const texture: Image = session.image(imageGuid.value, node.nodeIndices)
        if (
          Option.isNone(tint) &&
          (color.r !== 1 || color.g !== 1 || color.b !== 1 || color.a !== 1)
        ) {
          const filter: ColorFilter = CanvasImageComposition.multiplyColor(backend, color)
          linearTint = Option.some(filter)
          paint.setColorFilter(filter)
        }
        local.save()
        try {
          local.scale(raster.width / width, raster.height / height)
          CanvasFill.clip(node, backend, local)
          CanvasImageComposition.drawTexture(
            session,
            local,
            paint,
            texture,
            { width, height },
            slice,
            CanvasFill.isFilled(node),
          )
        } finally {
          local.restore()
          if (Option.isSome(linearTint)) paint.setColorFilter(null)
        }
      } else {
        paint.setColor(
          Option.isSome(tint) ? backend.WHITE : backend.Color4f(color.r, color.g, color.b, color.a),
        )
        local.drawRect(backend.XYWHRect(0, 0, raster.width, raster.height), paint)
      }
      if (Option.isSome(softMaskGuid)) {
        const mask: Image = session.image(softMaskGuid.value, node.nodeIndices)
        paint.setColor(backend.WHITE)
        paint.setBlendMode(backend.BlendMode.DstIn)
        CanvasImageComposition.drawTexture(
          session,
          local,
          paint,
          mask,
          raster,
          Option.none(),
          false,
        )
      }
      const graphic: Image = layer.makeImageSnapshot()
      try {
        CanvasImageComposition.composite(session, graphic, node, [
          bounds.left,
          bounds.top,
          bounds.width,
          bounds.height,
        ])
        return masksChildren
          ? Option.some(CanvasStencil.fromGraphic(node, session, graphic, 1, bounds))
          : Option.none()
      } finally {
        graphic.delete()
      }
    } finally {
      paint.delete()
      if (Option.isSome(tint)) tint.value.delete()
      if (Option.isSome(linearTint)) linearTint.value.delete()
    }
  }

  private static drawTexture(
    session: CanvasDrawContext,
    canvas: Canvas,
    paint: Paint,
    image: Image,
    layout: CanvasViewport,
    slice: Option.Option<BoxFields>,
    filled: boolean,
  ): void {
    if (Option.isSome(slice)) {
      CanvasImageComposition.drawSlices(session, canvas, paint, image, layout, slice.value, filled)
      return
    }
    const { backend }: CanvasDrawContext = session
    canvas.drawImageRectOptions(
      image,
      backend.XYWHRect(0, 0, image.width(), image.height()),
      backend.XYWHRect(0, 0, layout.width, layout.height),
      backend.FilterMode.Linear,
      backend.MipmapMode.None,
      paint,
    )
  }

  private static drawSlices(
    session: CanvasDrawContext,
    canvas: Canvas,
    paint: Paint,
    texture: Image,
    layout: CanvasViewport,
    fields: BoxFields,
    filled: boolean,
  ): void {
    const textureWidth: number = texture.width()
    const textureHeight: number = texture.height()
    const [
      borderLeft,
      borderRight,
      borderBottom,
      borderTop,
      cropLeft,
      cropRight,
      cropBottom,
      cropTop,
    ]: ImageSliceValues = ImageSlice.pixels(
      session.imageSlices(Option.getOrThrow(fields.slicedPicGuid)),
      textureWidth,
      textureHeight,
    )
    const left: number = cropLeft
    const right: number = textureWidth - cropRight
    const sourceBottom: number = textureHeight - cropBottom
    const top: number = cropTop
    const sourceX: Slices = filled
      ? [left, left, right, right]
      : [left, left + borderLeft, right - borderRight, right]
    const sourceY: Slices = filled
      ? [top, top, sourceBottom, sourceBottom]
      : [top, top + borderTop, sourceBottom - borderBottom, sourceBottom]
    const destX: Slices = filled
      ? [0, 0, layout.width, layout.width]
      : CanvasImageComposition.destinationCuts(layout.width, borderLeft, borderRight)
    const destY: Slices = filled
      ? [0, 0, layout.height, layout.height]
      : CanvasImageComposition.destinationCuts(layout.height, borderTop, borderBottom)
    const positions: number[] = []
    const coordinates: number[] = []
    const indices: number[] = []
    const columns: readonly SliceSpan[] = CanvasImageComposition.sliceSpans(sourceX, destX)
    for (const row of CanvasImageComposition.sliceSpans(sourceY, destY)) {
      for (const column of columns) {
        const first: number = positions.length / 2
        positions.push(
          column.start,
          row.start,
          column.end,
          row.start,
          column.end,
          row.end,
          column.start,
          row.end,
        )
        coordinates.push(
          column.sampleStart,
          row.sampleStart,
          column.sampleEnd,
          row.sampleStart,
          column.sampleEnd,
          row.sampleEnd,
          column.sampleStart,
          row.sampleEnd,
        )
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
      }
    }
    const { backend }: CanvasDrawContext = session
    const shader: Shader = texture.makeShaderOptions(
      backend.TileMode.Clamp,
      backend.TileMode.Clamp,
      backend.FilterMode.Linear,
      backend.MipmapMode.None,
    )
    try {
      const mesh: Vertices = backend.MakeVertices(
        backend.VertexMode.Triangles,
        positions,
        coordinates,
        null,
        indices,
      )
      try {
        paint.setShader(shader)
        canvas.drawVertices(mesh, backend.BlendMode.Src, paint)
      } finally {
        paint.setShader(null)
        mesh.delete()
      }
    } finally {
      shader.delete()
    }
  }

  private static sliceSpans(source: Slices, destination: Slices): readonly SliceSpan[] {
    const spans: SliceSpan[] = []
    for (let index: number = 0; index < 3; index += 1) {
      const start: number = EffectArray.getUnsafe(destination, index)
      const end: number = EffectArray.getUnsafe(destination, index + 1)
      if (end > start)
        spans.push({
          start,
          end,
          sampleStart: EffectArray.getUnsafe(source, index),
          sampleEnd: EffectArray.getUnsafe(source, index + 1),
        })
    }
    return spans
  }

  private static destinationCuts(length: number, start: number, end: number): Slices {
    const extent: number = Math.fround(length)
    const combined: number = Math.fround(start + end)
    if (combined > extent) {
      const ratio: number = Math.fround(extent / combined)
      return [0, Math.fround(start * ratio), Math.fround(extent - Math.fround(end * ratio)), extent]
    }
    return [0, start, Math.fround(extent - end), extent]
  }

  private static sample(
    session: CanvasDrawContext,
    canvas: Canvas,
    paint: Paint,
    image: Image,
    source: Slices,
    dest: Slices,
  ): void {
    const { backend }: CanvasDrawContext = session
    const [, , width, height]: Slices = source
    const targetWidth: number = Math.max(1, Math.round(dest[2]))
    const targetHeight: number = Math.max(1, Math.round(dest[3]))
    let mipWidth: number = width
    let mipHeight: number = height
    if (source.every(Number.isInteger)) {
      while (mipWidth > 1 || mipHeight > 1) {
        const nextWidth: number = Math.ceil(mipWidth / 2)
        const nextHeight: number = Math.ceil(mipHeight / 2)
        if (nextWidth < targetWidth || nextHeight < targetHeight) break
        mipWidth = nextWidth
        mipHeight = nextHeight
      }
    }
    if (mipWidth === width && mipHeight === height) {
      CanvasImageComposition.drawSample(session, canvas, paint, image, source, dest)
      return
    }
    const info: ImageInfo = {
      width: mipWidth,
      height: mipHeight,
      alphaType: backend.AlphaType.Premul,
      colorType: backend.ColorType.RGBA_8888,
      colorSpace: backend.ColorSpace.SRGB,
    }
    const rowBytes: number = mipWidth * 4
    const pixels: MallocObj = backend.Malloc(Uint8Array, rowBytes * mipHeight)
    try {
      const surface: Surface = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeRasterDirectSurface(info, pixels, rowBytes)),
      )
      const resample: Paint = new backend.Paint()
      try {
        const mipRect: Slices = [0, 0, mipWidth, mipHeight]
        resample.setBlendMode(backend.BlendMode.Src)
        const exactDestination: boolean = mipWidth === dest[2] && mipHeight === dest[3]
        const integralReduction: boolean = width % mipWidth === 0 && height % mipHeight === 0
        if (!exactDestination && integralReduction) {
          CanvasImageComposition.drawSample(
            session,
            surface.getCanvas(),
            resample,
            image,
            source,
            mipRect,
          )
        } else {
          surface
            .getCanvas()
            .drawImageRectOptions(
              image,
              backend.XYWHRect(source[0], source[1], source[2], source[3]),
              backend.XYWHRect(mipRect[0], mipRect[1], mipRect[2], mipRect[3]),
              backend.FilterMode.Linear,
              backend.MipmapMode.None,
              resample,
            )
        }
        const mip: Image = surface.makeImageSnapshot()
        try {
          CanvasImageComposition.drawSample(session, canvas, paint, mip, mipRect, dest)
        } finally {
          mip.delete()
        }
      } finally {
        resample.delete()
        surface.delete()
      }
    } finally {
      backend.Free(pixels)
    }
  }

  private static drawSample(
    session: CanvasDrawContext,
    canvas: Canvas,
    paint: Paint,
    image: Image,
    [sourceLeft, sourceTop, sourceWidth, sourceHeight]: Slices,
    [left, top, width, height]: Slices,
  ): void {
    const { backend }: CanvasDrawContext = session
    const destRect: Float32Array = backend.XYWHRect(left, top, width, height)
    if (sourceWidth === width && sourceHeight === height) {
      canvas.drawImageRectOptions(
        image,
        backend.XYWHRect(sourceLeft, sourceTop, sourceWidth, sourceHeight),
        destRect,
        backend.FilterMode.Linear,
        backend.MipmapMode.None,
        paint,
      )
      return
    }
    const scaleX: number = width / sourceWidth
    const scaleY: number = height / sourceHeight
    const texture: Shader = image.makeShaderOptions(
      backend.TileMode.Clamp,
      backend.TileMode.Clamp,
      backend.FilterMode.Linear,
      backend.MipmapMode.None,
    )
    try {
      const shader: Shader = session
        .imageSampling()
        .makeShaderWithChildren(
          [],
          [texture],
          [scaleX, 0, left - sourceLeft * scaleX, 0, scaleY, top - sourceTop * scaleY, 0, 0, 1],
        )
      try {
        paint.setShader(shader)
        canvas.drawRect(destRect, paint)
      } finally {
        paint.setShader(null)
        shader.delete()
      }
    } finally {
      texture.delete()
    }
  }

  public static composite(
    session: CanvasDrawContext,
    graphic: Image,
    { effective: fields, nodeIndices }: CanvasLayoutNode,
    destination: Slices,
    axes: Option.Option<Slices> = Option.none(),
    content: CompositeContent = CompositeContent.Graphic,
  ): void {
    const { backend, canvas }: CanvasDrawContext = session
    const paint: Paint = new backend.Paint()
    const source: Slices = [0, 0, graphic.width(), graphic.height()]
    const draw: () => void = (): void => {
      CanvasImageComposition.sample(session, canvas, paint, graphic, source, destination)
    }
    const shadow: (offsetX: number, offsetY: number, color: CanvasColor) => void = (
      offsetX: number,
      offsetY: number,
      color: CanvasColor,
    ): void => {
      if (Option.isSome(axes)) {
        const [xx, xy, yx, yy]: Slices = axes.value
        CanvasImageComposition.drawShadow(
          backend,
          draw,
          paint,
          xx * offsetX + xy * offsetY,
          yx * offsetX + yy * offsetY,
          color,
        )
      } else CanvasImageComposition.drawShadow(backend, draw, paint, offsetX, offsetY, color)
    }
    try {
      if (Option.isSome(fields.outlineColor)) {
        const distance: number = Option.getOrThrow(fields.outlineDistance).x
        const color: CanvasColor = session.color(fields.outlineColor.value, nodeIndices)
        if (distance !== 0 && color.a > 0)
          for (const offsetX of [distance, -distance])
            for (const offsetY of [distance, -distance]) shadow(offsetX, offsetY, color)
      }
      if (Option.isSome(fields.shadowColor)) {
        const distance: Vector3 = Option.getOrThrow(fields.shadewDistance)
        const color: CanvasColor = session.color(fields.shadowColor.value, nodeIndices)
        if ((distance.x !== 0 || distance.y !== 0) && color.a > 0)
          shadow(distance.x, -distance.y, color)
      }
      if (content === CompositeContent.Effects) return
      const translation: ReturnType<typeof CanvasPixelGrid.translation> =
        CanvasPixelGrid.translation(canvas)
      if (
        Option.isSome(axes) ||
        (source[2] === destination[2] &&
          source[3] === destination[3] &&
          Option.isSome(translation) &&
          Number.isInteger(translation.value[0] + destination[0]) &&
          Number.isInteger(translation.value[1] + destination[1]))
      ) {
        paint.setBlender(session.imageBlender())
        canvas.drawImage(graphic, destination[0], destination[1], paint)
      } else draw()
    } finally {
      paint.delete()
    }
  }

  private static drawShadow(
    backend: CanvasKit,
    draw: () => void,
    paint: Paint,
    offsetX: number,
    offsetY: number,
    color: CanvasColor,
  ): void {
    const filter: ImageFilter = backend.ImageFilter.MakeDropShadowOnly(
      offsetX,
      offsetY,
      0,
      0,
      backend.Color4f(color.r, color.g, color.b, color.a),
      null,
    )
    try {
      paint.setImageFilter(filter)
      draw()
    } finally {
      paint.setImageFilter(null)
      filter.delete()
    }
  }
}
