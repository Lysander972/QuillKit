import { Failure } from '../../foundation/failures/Failure.ts'
import type { Canvas, CanvasKit, Image, ImageInfo, MallocObj, Surface } from 'canvaskit-wasm'
import { Option } from 'effect'
import type { CanvasViewport } from './RenderContracts.ts'

interface CanvasPresentation {
  readonly context: CanvasRenderingContext2D
  readonly info: ImageInfo
  readonly pixels: MallocObj
}

/** @anchor canvas-render-cpu-boundary */
export class CpuRasterSurface {
  public readonly canvas: Canvas
  private presentation: Option.Option<CanvasPresentation> = Option.none()

  private constructor(
    private readonly surface: Surface,
    private readonly backend: CanvasKit,
    private readonly storage: MallocObj,
  ) {
    this.canvas = surface.getCanvas()
    this.canvas.clear(backend.TRANSPARENT)
  }

  /** @anchor canvas-render-cpu-boundary */
  public static create(backend: CanvasKit, viewport: CanvasViewport): CpuRasterSurface {
    if (
      !Number.isSafeInteger(viewport.width) ||
      !Number.isSafeInteger(viewport.height) ||
      viewport.width <= 0 ||
      viewport.height <= 0
    )
      throw new Failure('cpu-raster-surface', 'Canvas viewport 必须是正整数', {})
    const imageInfo: ImageInfo = {
      ...viewport,
      colorType: backend.ColorType.RGBA_8888,
      alphaType: backend.AlphaType.Premul,
      colorSpace: backend.ColorSpace.SRGB,
    }
    const rowBytes: number = viewport.width * 4
    const storage: MallocObj = backend.Malloc(Uint8Array, rowBytes * viewport.height)
    const surface: Option.Option<Surface> = Option.fromNullishOr(
      backend.MakeRasterDirectSurface(imageInfo, storage, rowBytes),
    )
    if (Option.isNone(surface)) {
      backend.Free(storage)
      throw new Failure('cpu-raster-surface', 'Canvas CPU surface 创建失败', {})
    }
    return new CpuRasterSurface(surface.value, backend, storage)
  }

  public static presentOn(backend: CanvasKit, canvas: HTMLCanvasElement): CpuRasterSurface {
    const context: CanvasRenderingContext2D = Option.getOrThrowWith(
      Option.fromNullishOr(canvas.getContext('2d')),
      (): Error => new Failure('cpu-raster-surface', 'Canvas 播放需要 2D 上下文', {}),
    )
    const viewport: CanvasViewport = { width: canvas.width, height: canvas.height }
    const raster: CpuRasterSurface = CpuRasterSurface.create(backend, viewport)
    const info: ImageInfo = {
      ...viewport,
      colorType: backend.ColorType.RGBA_8888,
      alphaType: backend.AlphaType.Unpremul,
      colorSpace: backend.ColorSpace.SRGB,
    }
    raster.presentation = Option.some({
      context,
      info,
      pixels: backend.Malloc(Uint8Array, viewport.width * viewport.height * 4),
    })
    return raster
  }

  public present(): void {
    const { context, info, pixels }: CanvasPresentation = Option.getOrThrow(this.presentation)
    const rgba: Uint8Array | Float32Array = Option.getOrThrowWith(
      Option.fromNullishOr(this.canvas.readPixels(0, 0, info, pixels, info.width * 4)),
      (): Error => new Failure('cpu-raster-surface', 'Canvas 播放像素读取失败', {}),
    )
    const { buffer, byteOffset, byteLength }: typeof rgba = rgba
    if (!(buffer instanceof ArrayBuffer))
      throw new Failure('cpu-raster-surface', 'Canvas 播放需要独占像素缓冲', {})
    context.putImageData(
      new ImageData(new Uint8ClampedArray(buffer, byteOffset, byteLength), info.width, info.height),
      0,
      0,
    )
  }

  /** @anchor canvas-render-cpu-boundary */
  public encodePng(): Uint8Array {
    this.surface.flush()
    const snapshot: Image = this.surface.makeImageSnapshot()
    try {
      return Option.getOrThrowWith(
        Option.fromNullishOr(snapshot.encodeToBytes(this.backend.ImageFormat.PNG)),
        (): Error => new Failure('cpu-raster-surface', 'Canvas PNG 编码失败', {}),
      )
    } finally {
      snapshot.delete()
    }
  }

  /** @anchor canvas-render-resource-settlement */
  public close(): void {
    try {
      this.surface.delete()
    } finally {
      this.backend.Free(this.storage)
      if (Option.isSome(this.presentation)) this.backend.Free(this.presentation.value.pixels)
    }
  }
}
