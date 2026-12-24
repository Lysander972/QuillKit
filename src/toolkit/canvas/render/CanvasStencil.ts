import type {
  Canvas,
  CanvasKit,
  ColorType,
  Image,
  MallocObj,
  Path,
  PathBuilder,
  Surface,
} from 'canvaskit-wasm'
import { Option } from 'effect'
import { Failure } from '../../foundation/failures/Failure.ts'
import { CanvasPixelGrid, type PaintBounds } from './CanvasPixelGrid.ts'
import type { CanvasLayoutNode } from './CpuCanvasLayout.ts'
import type { CanvasDrawContext } from './RenderContracts.ts'
import type { Vector3 } from './CanvasTypesBase.ts'

interface StencilFragment {
  readonly x: number
  readonly y: number
  readonly opacity: number
}

export class CanvasStencil {
  private constructor(private readonly path: Path) {}

  public static box(
    session: CanvasDrawContext,
    bounds: ReturnType<typeof CanvasPixelGrid.paintBounds>,
    drawCoverage: (canvas: Canvas) => void,
  ): CanvasStencil {
    const { backend }: CanvasDrawContext = session
    return CanvasPixelGrid.withDeviceLayer(
      session.canvas,
      backend,
      bounds,
      (
        layer: Surface,
        { left, top, width, height }: PaintBounds,
        matrix: readonly number[],
      ): CanvasStencil => {
        const canvas: Canvas = layer.getCanvas()
        drawCoverage(canvas)
        const pixels: DataView = CanvasStencil.alpha(
          canvas,
          backend,
          width,
          height,
          backend.ColorType.RGBA_8888,
        )
        return CanvasStencil.coverage(
          backend,
          width,
          height,
          left,
          top,
          1,
          1,
          (index: number): boolean => pixels.getUint8(index * 4 + 3) > 0,
          Option.some(Option.getOrThrow(Option.fromNullOr(backend.Matrix.invert([...matrix])))),
        )
      },
    )
  }

  public static fromGraphic(
    { effective, nodeIndices }: CanvasLayoutNode,
    session: CanvasDrawContext,
    source: Image,
    opacity: number,
    bounds: ReturnType<typeof CanvasPixelGrid.paintBounds>,
  ): CanvasStencil {
    const { backend }: CanvasDrawContext = session
    const width: number = source.width()
    const height: number = source.height()
    const scaleX: number = width / bounds.width
    const scaleY: number = height / bounds.height
    const copies: StencilFragment[] = [{ x: 0, y: 0, opacity }]
    const distance: (value: number) => number = (value: number): number =>
      Math.max(-600, Math.min(600, value))
    if (Option.isSome(effective.shadowColor)) {
      const alpha: number = session.color(effective.shadowColor.value, nodeIndices).a
      const offset: Vector3 = Option.getOrThrow(effective.shadewDistance)
      if (alpha > 0 && (offset.x !== 0 || offset.y !== 0))
        copies.push({ x: distance(offset.x), y: -distance(offset.y), opacity: opacity * alpha })
    }
    if (Option.isSome(effective.outlineColor)) {
      const alpha: number = session.color(effective.outlineColor.value, nodeIndices).a
      const offset: number = distance(Option.getOrThrow(effective.outlineDistance).x)
      if (alpha > 0 && offset !== 0) {
        const snapshotLength: number = copies.length
        for (const x of [offset, -offset])
          for (const y of [offset, -offset])
            for (let index: number = 0; index < snapshotLength; index += 1) {
              const part: StencilFragment = Option.getOrThrow(Option.fromUndefinedOr(copies[index]))
              copies.push({
                x: part.x + x,
                y: part.y + y,
                opacity: part.opacity * alpha,
              })
            }
      }
    }
    const fragments: readonly StencilFragment[] = copies.map(
      (fragment: StencilFragment): StencilFragment => ({
        x: Math.round(fragment.x * scaleX),
        y: Math.round(fragment.y * scaleY),
        opacity: fragment.opacity,
      }),
    )
    const left: number = Math.min(...fragments.map((part: StencilFragment): number => part.x))
    const top: number = Math.min(...fragments.map((part: StencilFragment): number => part.y))
    const stride: number =
      width + Math.max(...fragments.map((part: StencilFragment): number => part.x)) - left
    const rows: number =
      height + Math.max(...fragments.map((part: StencilFragment): number => part.y)) - top
    const pixels: Uint8Array = new Uint8Array(stride * rows)
    const storage: MallocObj = backend.Malloc(Float32Array, width * height * 4)
    try {
      const coverage: ReturnType<Image['readPixels']> = source.readPixels(
        0,
        0,
        {
          width,
          height,
          colorType: backend.ColorType.RGBA_F32,
          alphaType: backend.AlphaType.Premul,
          colorSpace: backend.ColorSpace.SRGB,
        },
        storage,
        width * 4 * Float32Array.BYTES_PER_ELEMENT,
      )
      if (!(coverage instanceof Float32Array))
        throw new Failure('canvas-stencil', '模板覆盖率读取未返回浮点像素', { width, height })
      for (const fragment of fragments) {
        const threshold: number = 0.001 / fragment.opacity
        for (let row: number = 0; row < height; row += 1) {
          const target: number = (fragment.y - top + row) * stride + fragment.x - left
          for (let column: number = 0; column < width; column += 1)
            if (Number(coverage[(row * width + column) * 4 + 3]) >= threshold)
              pixels[target + column] = 255
        }
      }
    } finally {
      backend.Free(storage)
    }
    const visibility: DataView = new DataView(pixels.buffer)
    return CanvasStencil.coverage(
      backend,
      stride,
      rows,
      bounds.left + left / scaleX,
      bounds.top + top / scaleY,
      1 / scaleX,
      1 / scaleY,
      (index: number): boolean => visibility.getUint8(index) > 0,
      Option.none(),
    )
  }

  private static alpha(
    source: Pick<Canvas, 'readPixels'> | Pick<Image, 'readPixels'>,
    backend: CanvasKit,
    width: number,
    height: number,
    colorType: ColorType,
  ): DataView {
    const pixels: Uint8Array | Float32Array = Option.getOrThrow(
      Option.fromNullishOr(
        source.readPixels(0, 0, {
          width,
          height,
          colorType,
          alphaType: backend.AlphaType.Premul,
          colorSpace: backend.ColorSpace.SRGB,
        }),
      ),
    )
    return new DataView(pixels.buffer, pixels.byteOffset, pixels.byteLength)
  }

  private static coverage(
    backend: CanvasKit,
    width: number,
    height: number,
    left: number,
    top: number,
    pixelWidth: number,
    pixelHeight: number,
    covered: (index: number) => boolean,
    localTransform: Option.Option<number[]>,
  ): CanvasStencil {
    const builder: PathBuilder = new backend.PathBuilder()
    try {
      for (let row: number = 0; row < height; row += 1) {
        const offset: number = row * width
        let column: number = 0
        while (column < width) {
          if (!covered(offset + column)) {
            column += 1
            continue
          }
          const start: number = column
          do column += 1
          while (column < width && covered(offset + column))
          builder.addRect(
            backend.XYWHRect(
              left + start * pixelWidth,
              top + row * pixelHeight,
              (column - start) * pixelWidth,
              pixelHeight,
            ),
          )
        }
      }
      if (Option.isSome(localTransform)) builder.transform(localTransform.value)
      return new CanvasStencil(builder.detach())
    } finally {
      builder.delete()
    }
  }

  public clip({ backend, canvas }: CanvasDrawContext): void {
    canvas.clipPath(this.path, backend.ClipOp.Intersect, false)
  }

  public close(): void {
    this.path.delete()
  }
}
