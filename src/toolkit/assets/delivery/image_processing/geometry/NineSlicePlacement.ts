import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  type NineSliceExtent,
  NineSliceGeometry,
  type NineSlicePixelRect,
  NineSliceResult,
  NineSliceStatus,
} from './NineSliceGeometry.ts'

export interface PlacedNineSlice extends NineSlicePixelRect {
  readonly extent: NineSliceExtent
}

/** @anchor nine-slice-placement */
export class NineSlicePlacement {
  private constructor() {}

  /**
   * @anchor nine-slice-placement
   * @throws {Failure<"nine-slice-placement", {}>} 九宫格源矩形、主体、边距或目标无效。
   */
  public static place(
    texture: NineSliceExtent,
    source: NineSlicePixelRect,
    sourceBody: NineSlicePixelRect,
    borders: NineSlicePixelRect,
    target: NineSliceExtent,
  ): PlacedNineSlice {
    const result: NineSliceResult = NineSliceGeometry.place(
      texture.width,
      texture.height,
      source,
      sourceBody,
      borders,
      { left: 0, bottom: 0, right: target.width, top: target.height },
      1,
    )
    switch (result.status) {
      case NineSliceStatus.Placed:
        return {
          left: result.left,
          bottom: result.bottom,
          right: result.right,
          top: result.top,
          extent: { width: result.right - result.left, height: result.top - result.bottom },
        }
      case NineSliceStatus.InvalidSource:
        throw new Failure('nine-slice-placement', '九宫格源矩形、主体或切片边距无效', {})
      case NineSliceStatus.InvalidOutsets:
        throw new Failure('nine-slice-placement', '九宫格主体外扩必须位于固定切片区', {})
      case NineSliceStatus.InvalidTarget:
        throw new Failure('nine-slice-placement', '九宫格目标主体或像素比例无效', {})
      case NineSliceStatus.TargetTooSmall:
        throw new Failure('nine-slice-placement', '九宫格目标主体太小，底图中心没有可拉伸面积', {})
    }
  }
}
