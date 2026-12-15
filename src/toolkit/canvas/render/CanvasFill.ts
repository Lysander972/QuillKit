import type { Canvas, CanvasKit, Path, PathBuilder } from 'canvaskit-wasm'
import { FillMethodType } from '../CanvasEnums.ts'
import { Array as EffectArray, Option } from 'effect'
import type { CanvasLayoutNode } from './CpuCanvasLayout.ts'

export class CanvasFill {
  private constructor() {}

  public static isFilled({ effective }: CanvasLayoutNode): boolean {
    return (
      'fillMethod' in effective &&
      Option.exists(
        effective.fillMethod,
        (method: FillMethodType): boolean => method !== FillMethodType.NONE,
      )
    )
  }

  public static clip(node: CanvasLayoutNode, backend: CanvasKit, canvas: Canvas): void {
    const {
      effective,
      layout: { width, height },
    }: CanvasLayoutNode = node
    if (!('fillMethod' in effective) || Option.isNone(effective.fillMethod)) return
    const method: FillMethodType = effective.fillMethod.value
    const amount: number = Option.getOrThrow(effective.fillAmount)
    if (method === FillMethodType.NONE || amount >= 1) return
    if (
      amount < 0.001 ||
      method === FillMethodType.HORIZONTAL ||
      method === FillMethodType.VERTICAL
    ) {
      const widthFilled: number =
        amount < 0.001 ? 0 : method === FillMethodType.HORIZONTAL ? width * amount : width
      const heightFilled: number =
        amount < 0.001 ? 0 : method === FillMethodType.VERTICAL ? height * amount : height
      canvas.clipRect(
        backend.XYWHRect(0, height - heightFilled, widthFilled, heightFilled),
        backend.ClipOp.Intersect,
        true,
      )
      return
    }
    const boundary: readonly (readonly [number, number])[] =
      method === FillMethodType.RADIAL_90
        ? [
            [0, 0],
            [1, 0],
            [1, 1],
          ]
        : method === FillMethodType.RADIAL_180
          ? [
              [0, 1],
              [0, 0],
              [0.5, 0],
              [1, 0],
              [1, 1],
            ]
          : [
              [0.5, 1],
              [0, 1],
              [0, 0.5],
              [0, 0],
              [0.5, 0],
              [1, 0],
              [1, 0.5],
              [1, 1],
              [0.5, 1],
            ]
    const scaled: number = amount * (boundary.length - 1)
    const segment: number = Math.floor(scaled)
    const progress: number = scaled - segment
    const interpolation: number =
      segment % 2 === 0
        ? Math.tan((progress * Math.PI) / 4)
        : 1 - Math.tan(((1 - progress) * Math.PI) / 4)
    const [startX, startY]: readonly [number, number] = EffectArray.getUnsafe(boundary, segment)
    const [endX, endY]: readonly [number, number] = EffectArray.getUnsafe(boundary, segment + 1)
    const builder: PathBuilder = new backend.PathBuilder()
    try {
      builder.moveTo(
        method === FillMethodType.RADIAL_90 ? 0 : width / 2,
        method === FillMethodType.RADIAL_360 ? height / 2 : height,
      )
      for (const [x, y] of boundary.slice(0, segment + 1)) builder.lineTo(x * width, y * height)
      builder.lineTo(
        (startX + (endX - startX) * interpolation) * width,
        (startY + (endY - startY) * interpolation) * height,
      )
      builder.close()
      const path: Path = builder.detach()
      try {
        canvas.clipPath(path, backend.ClipOp.Intersect, true)
      } finally {
        path.delete()
      }
    } finally {
      builder.delete()
    }
  }
}
