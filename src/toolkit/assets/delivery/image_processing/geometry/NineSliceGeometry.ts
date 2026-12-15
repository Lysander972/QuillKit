export interface NineSlicePixelRect {
  readonly left: number
  readonly bottom: number
  readonly right: number
  readonly top: number
}

export interface NineSliceExtent {
  readonly width: number
  readonly height: number
}

export enum NineSliceStatus {
  Placed,
  InvalidSource,
  InvalidOutsets,
  InvalidTarget,
  TargetTooSmall,
}

export class NineSliceResult {
  private readonly outcome: NineSliceStatus
  public readonly left: number
  public readonly bottom: number
  public readonly right: number
  public readonly top: number

  public constructor(
    status: NineSliceStatus,
    left: number = 0,
    bottom: number = 0,
    right: number = 0,
    top: number = 0,
  ) {
    this.outcome = status
    this.left = left
    this.bottom = bottom
    this.right = right
    this.top = top
  }

  public get status(): NineSliceStatus {
    return this.outcome
  }
}

export class NineSliceGeometry {
  private constructor() {}

  public static place(
    textureWidth: number,
    textureHeight: number,
    source: NineSlicePixelRect,
    sourceBody: NineSlicePixelRect,
    borders: NineSlicePixelRect,
    targetBody: NineSlicePixelRect,
    unitsPerPixel: number,
  ): NineSliceResult {
    if (
      !NineSliceGeometry.isPixelRect(source) ||
      !NineSliceGeometry.isPixelRect(sourceBody) ||
      !NineSliceGeometry.isPixelRect(borders) ||
      source.right > textureWidth ||
      source.top > textureHeight ||
      sourceBody.left < source.left ||
      sourceBody.bottom < source.bottom ||
      sourceBody.right > source.right ||
      sourceBody.top > source.top ||
      sourceBody.left >= sourceBody.right ||
      sourceBody.bottom >= sourceBody.top ||
      source.right - source.left <= borders.left + borders.right ||
      source.top - source.bottom <= borders.bottom + borders.top
    ) {
      return new NineSliceResult(NineSliceStatus.InvalidSource)
    }

    const left: number = sourceBody.left - source.left
    const bottom: number = sourceBody.bottom - source.bottom
    const right: number = source.right - sourceBody.right
    const top: number = source.top - sourceBody.top
    if (
      left > borders.left ||
      bottom > borders.bottom ||
      right > borders.right ||
      top > borders.top
    ) {
      return new NineSliceResult(NineSliceStatus.InvalidOutsets)
    }

    if (
      !Number.isFinite(unitsPerPixel) ||
      unitsPerPixel <= 0 ||
      !Number.isFinite(targetBody.left) ||
      !Number.isFinite(targetBody.bottom) ||
      !Number.isFinite(targetBody.right) ||
      !Number.isFinite(targetBody.top) ||
      targetBody.right <= targetBody.left ||
      targetBody.top <= targetBody.bottom
    ) {
      return new NineSliceResult(NineSliceStatus.InvalidTarget)
    }

    const backdropLeft: number = targetBody.left - left * unitsPerPixel
    const backdropBottom: number = targetBody.bottom - bottom * unitsPerPixel
    const backdropRight: number = targetBody.right + right * unitsPerPixel
    const backdropTop: number = targetBody.top + top * unitsPerPixel
    const status: NineSliceStatus =
      backdropRight - backdropLeft <= (borders.left + borders.right) * unitsPerPixel ||
      backdropTop - backdropBottom <= (borders.bottom + borders.top) * unitsPerPixel
        ? NineSliceStatus.TargetTooSmall
        : NineSliceStatus.Placed
    return new NineSliceResult(status, backdropLeft, backdropBottom, backdropRight, backdropTop)
  }

  private static isPixelRect(rect: NineSlicePixelRect): boolean {
    return (
      Number.isSafeInteger(rect.left) &&
      rect.left >= 0 &&
      Number.isSafeInteger(rect.bottom) &&
      rect.bottom >= 0 &&
      Number.isSafeInteger(rect.right) &&
      rect.right >= 0 &&
      Number.isSafeInteger(rect.top) &&
      rect.top >= 0
    )
  }
}
