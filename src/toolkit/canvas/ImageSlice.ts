import { Option } from 'effect'
import { z } from 'zod'

export interface ImageSliceValues extends ReadonlyArray<number> {
  readonly 0: number
  readonly 1: number
  readonly 2: number
  readonly 3: number
  readonly 4: number
  readonly 5: number
  readonly 6: number
  readonly 7: number
  readonly length: 8
}

export interface ImageSlices {
  readonly slice: Option.Option<ImageSliceValues>
  readonly legacySlice: Option.Option<ImageSliceValues>
}

export interface ImageSliceReference extends ImageSlices {
  readonly guid: string
}

export interface ImageSliceWire {
  readonly slice: readonly ImageSliceValues[]
  readonly legacySlice: readonly ImageSliceValues[]
}

export interface ImageSliceNodeWire extends ImageSliceWire {
  readonly nodeIndex: number
}

/** @anchor image-slice-metadata */
export class ImageSlice {
  public static readonly values: z.ZodType<ImageSliceValues> = z.tuple([
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number(),
  ])

  public static readonly nodes: z.ZodType<readonly ImageSliceNodeWire[]> = z.array(
    z.object({
      nodeIndex: z.int().nonnegative(),
      slice: z.array(ImageSlice.values).max(1),
      legacySlice: z.array(ImageSlice.values).max(1),
    }),
  )

  private constructor() {}

  public static empty(this: void): ImageSlices {
    return { slice: Option.none(), legacySlice: Option.none() }
  }

  public static encode(slices: ImageSlices): ImageSliceWire {
    return { slice: Option.toArray(slices.slice), legacySlice: Option.toArray(slices.legacySlice) }
  }

  public static decode(slices: ImageSliceWire): ImageSlices {
    return {
      slice: Option.fromIterable(slices.slice),
      legacySlice: Option.fromIterable(slices.legacySlice),
    }
  }

  public static parse(this: void, source: string): ImageSliceValues {
    return ImageSlice.values.parse(
      source.split(',').map((value: string): number =>
        // eslint-disable-next-line no-restricted-properties -- GUID 逗号数值列表允许分隔符两侧的空白。
        z.string().trim().min(1).pipe(z.coerce.number()).parse(value),
      ),
    )
  }

  public static pixels(slices: ImageSlices, width: number, height: number): ImageSliceValues {
    // 图片元数据优先使用比例，历史像素参数仍按整数舍入读取。
    const values: ImageSliceValues = Option.getOrElse(slices.slice, (): ImageSliceValues =>
      Option.getOrElse(slices.legacySlice, (): ImageSliceValues => [0, 0, 0, 0, 0, 0, 0, 0]),
    )
    const scaleX: number = Option.isSome(slices.slice) ? width : 1
    const scaleY: number = Option.isSome(slices.slice) ? height : 1
    const scaled: ImageSliceValues = ImageSlice.values.parse(
      values.map((value: number, index: number): number =>
        Math.fround(Math.fround(value) * (index % 4 < 2 ? scaleX : scaleY)),
      ),
    )
    let [left, right, bottom, top, cropLeft, , cropBottom]: ImageSliceValues =
      ImageSlice.values.parse(scaled.map(ImageSlice.round))
    let cropRight: number = width - ImageSlice.round(Math.fround(width - scaled[5]))
    let cropTop: number = height - ImageSlice.round(Math.fround(height - scaled[7]))
    // 加载时先按轴修正裁切和起始边距，再校验整个矩形与四边。
    if (cropLeft < 0 || cropLeft > width || width - cropRight < cropLeft || cropRight < 0)
      cropLeft = cropRight = 0
    if (cropBottom < 0 || cropBottom > height || height - cropTop < cropBottom || cropTop < 0)
      cropBottom = cropTop = 0
    if (left < 0 || left > width) left = right = 0
    if (bottom < 0 || bottom > height) bottom = top = 0
    if (width - cropLeft - cropRight <= 0 || height - cropBottom - cropTop <= 0)
      return [0, 0, 0, 0, 0, 0, 0, 0]
    if (
      right < 0 ||
      top < 0 ||
      left + right > width - cropLeft - cropRight ||
      bottom + top > height - cropBottom - cropTop
    )
      left = right = bottom = top = 0
    return [left, right, bottom, top, cropLeft, cropRight, cropBottom, cropTop]
  }

  public static normalize(
    values: ImageSliceValues,
    width: number,
    height: number,
  ): ImageSliceValues {
    const [left, right, bottom, top, cropLeft, cropRight, cropBottom, cropTop]: ImageSliceValues =
      values
    return [
      left / width,
      right / width,
      bottom / height,
      top / height,
      cropLeft / width,
      cropRight / width,
      cropBottom / height,
      cropTop / height,
    ]
  }

  // 纹理比例转像素遵循中点取偶的整数舍入。
  private static round(this: void, value: number): number {
    const lower: number = Math.floor(value)
    return value - lower === 0.5 ? lower + Math.abs(lower % 2) : Math.round(value)
  }
}
