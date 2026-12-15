import type { Canvas, CanvasKit, Surface } from 'canvaskit-wasm'
import { Array as EffectArray, Option } from 'effect'
import type { LayoutRect } from './CanvasTypesBase.ts'

export interface PaintBounds {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** @anchor canvas-render-feature-projection */
export class CanvasPixelGrid {
  private constructor() {}

  public static translation(canvas: Canvas): Option.Option<readonly [number, number]> {
    const matrix: number[] = canvas.getTotalMatrix()
    return matrix[0] === 1 &&
      matrix[1] === 0 &&
      matrix[3] === 0 &&
      matrix[4] === 1 &&
      matrix[6] === 0 &&
      matrix[7] === 0 &&
      matrix[8] === 1
      ? Option.some([EffectArray.getUnsafe(matrix, 2), EffectArray.getUnsafe(matrix, 5)])
      : Option.none()
  }

  public static paintBounds(canvas: Canvas, { width, height }: LayoutRect): PaintBounds {
    const translation: ReturnType<typeof CanvasPixelGrid.translation> =
      CanvasPixelGrid.translation(canvas)
    if (Option.isNone(translation)) return { left: 0, top: 0, width, height }
    const [x, y]: readonly [number, number] = translation.value
    const left: number = Math.round(x)
    const top: number = Math.round(y)
    return {
      left: left - x,
      top: top - y,
      width: Math.round(x + width) - left,
      height: Math.round(y + height) - top,
    }
  }

  public static withDeviceLayer<Result>(
    canvas: Canvas,
    backend: CanvasKit,
    { left, top, width, height }: PaintBounds,
    draw: (layer: Surface, bounds: PaintBounds, matrix: readonly number[]) => Result,
  ): Result {
    const matrix: number[] = canvas.getTotalMatrix()
    const right: number = left + width
    const bottom: number = top + height
    const corners: number[] = backend.Matrix.mapPoints(matrix, [
      left,
      top,
      right,
      top,
      right,
      bottom,
      left,
      bottom,
    ])
    const columns: number[] = corners.filter(
      (_value: number, index: number): boolean => index % 2 === 0,
    )
    const rows: number[] = corners.filter(
      (_value: number, index: number): boolean => index % 2 === 1,
    )
    const pixelLeft: number = Math.floor(Math.min(...columns))
    const pixelTop: number = Math.floor(Math.min(...rows))
    const bounds: PaintBounds = {
      left: pixelLeft,
      top: pixelTop,
      width: Math.ceil(Math.max(...columns)) - pixelLeft,
      height: Math.ceil(Math.max(...rows)) - pixelTop,
    }
    const layer: Surface = Option.getOrThrow(
      Option.fromNullishOr(backend.MakeSurface(bounds.width, bounds.height)),
    )
    try {
      const layerCanvas: Canvas = layer.getCanvas()
      layerCanvas.translate(-pixelLeft, -pixelTop)
      layerCanvas.concat(matrix)
      return draw(layer, bounds, matrix)
    } finally {
      layer.dispose()
    }
  }
}
