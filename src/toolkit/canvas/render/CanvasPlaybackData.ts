import type { CanvasRenderInput } from './RenderContracts.ts'
import type { CanvasColor } from './CanvasTypesBase.ts'
import { CanvasBinary } from '../CanvasBinary.ts'
import { Option } from 'effect'
import { ImageSlice, type ImageSliceWire } from '../ImageSlice.ts'

export interface CanvasPlaybackData {
  readonly document: ArrayBuffer
  readonly viewport: CanvasRenderInput['viewport']
  readonly resources: readonly (Omit<
    Omit<Omit<CanvasRenderInput['resources'][number], 'bytes'>, 'textureMaxSize'>,
    'imageSlices'
  > & {
    readonly bytes: ArrayBuffer
    readonly textureMaxSize: readonly number[]
    readonly imageSlices: ImageSliceWire
  })[]
  readonly fonts: readonly (Omit<CanvasRenderInput['fonts'][number], 'bytes'> & {
    readonly bytes: ArrayBuffer
  })[]
  readonly palette: readonly (readonly [string, Pick<CanvasColor, 'r' | 'g' | 'b' | 'a'>])[]
}

export class CanvasPlayback {
  private constructor() {}

  public static data(document: Uint8Array, input: CanvasRenderInput): CanvasPlaybackData {
    return {
      document: Uint8Array.from(document).buffer,
      viewport: input.viewport,
      // jscpd:ignore-start — 播放传输编码与解码结构对称，分别承担 ArrayBuffer 与领域 Option 的边界。
      resources: input.resources.map(
        (
          resource: CanvasRenderInput['resources'][number],
        ): CanvasPlaybackData['resources'][number] => ({
          ...resource,
          bytes: Uint8Array.from(resource.bytes).buffer,
          textureMaxSize: Option.toArray(resource.textureMaxSize),
          imageSlices: ImageSlice.encode(resource.imageSlices),
        }),
      ),
      // jscpd:ignore-end
      fonts: input.fonts.map(
        (font: CanvasRenderInput['fonts'][number]): CanvasPlaybackData['fonts'][number] => ({
          ...font,
          bytes: Uint8Array.from(font.bytes).buffer,
        }),
      ),
      palette: [...input.palette].map(
        ([name, { r, g, b, a }]: [string, CanvasColor]): CanvasPlaybackData['palette'][number] => [
          name,
          { r, g, b, a },
        ],
      ),
    }
  }

  public static input(this: void, data: CanvasPlaybackData): CanvasRenderInput {
    return {
      document: CanvasBinary.fromFileBytes(new Uint8Array(data.document)),
      viewport: data.viewport,
      resources: data.resources.map(
        (
          resource: CanvasPlaybackData['resources'][number],
        ): CanvasRenderInput['resources'][number] => ({
          ...resource,
          bytes: new Uint8Array(resource.bytes),
          textureMaxSize: Option.fromUndefinedOr(resource.textureMaxSize[0]),
          imageSlices: ImageSlice.decode(resource.imageSlices),
        }),
      ),
      fonts: data.fonts.map(
        (font: CanvasPlaybackData['fonts'][number]): CanvasRenderInput['fonts'][number] => ({
          ...font,
          bytes: new Uint8Array(font.bytes),
        }),
      ),
      palette: new Map(
        data.palette.map(
          ([name, color]: CanvasPlaybackData['palette'][number]): readonly [
            string,
            CanvasColor,
          ] => [name, { ...color, palette: Option.none() }],
        ),
      ),
      timeSeconds: 0,
    }
  }
}
