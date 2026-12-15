import { Option } from 'effect'
import { Failure } from '../foundation/failures/Failure.ts'
import { CanvasText } from './CanvasText.ts'

export interface Base64CanvasEnvelope {
  readonly name: string
  readonly bytes: Uint8Array
}

export interface HjsonCanvasEnvelope {
  readonly name: string
  readonly payload: string
}

/** @anchor canvas-hjson */
export class CanvasInlineEnvelope {
  private constructor() {}

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} Base64 内联 Canvas 格式无效。
   */
  public static base64(text: string): Base64CanvasEnvelope {
    const marker: string = CanvasText.base64Prefix
    if (!text.startsWith(marker))
      throw new Failure('canvas-hjson', 'Base64 内联 Canvas 前缀错误', {})
    const envelope: Option.Option<Base64CanvasEnvelope> = CanvasInlineEnvelope.base64Envelope(
      text,
      marker.length,
    )
    if (Option.isNone(envelope)) throw new Failure('canvas-hjson', 'Base64 不是标准编码', {})
    return envelope.value
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} Hjson 内联 Canvas 格式无效。
   */
  public static hjson(text: string): HjsonCanvasEnvelope {
    const marker: string = CanvasText.hjsonPrefix
    const suffix: string = CanvasText.wrapper
    if (!text.startsWith(marker))
      throw new Failure('canvas-hjson', 'Hjson 内联 Canvas 前缀错误', {})
    if (!text.endsWith(suffix))
      throw new Failure('canvas-hjson', 'Hjson 内联 Canvas 缺少结束标记', {})
    const suffixStart: number = text.length - suffix.length
    let nameEnd: number = -1
    for (let index: number = marker.length + 1; index < suffixStart; index++) {
      if (text.charAt(index) === '\n' && text.charAt(index - 1) === ':') {
        nameEnd = index - 1
        break
      }
    }
    if (nameEnd < 0) throw new Failure('canvas-hjson', 'Hjson 内联 Canvas 缺少名称或正文', {})
    const name: string = CanvasInlineEnvelope.collect(text, marker.length, nameEnd)
    const payload: string = CanvasInlineEnvelope.collect(text, nameEnd + 2, suffixStart)
    return { name, payload }
  }

  private static base64Envelope(text: string, start: number): Option.Option<Base64CanvasEnvelope> {
    for (let separator: number = start; separator < text.length; separator++) {
      if (text.charAt(separator) !== '=') continue
      const name: string = CanvasInlineEnvelope.collect(text, start, separator)
      const payload: string = CanvasInlineEnvelope.collect(text, separator + 1, text.length)
      if (payload.length === 0) continue
      const bytes: Buffer = Buffer.from(payload, 'base64')
      if (bytes.toString('base64') !== payload) continue
      return Option.some({ name, bytes })
    }
    return Option.none()
  }

  private static collect(text: string, start: number, end: number): string {
    const characters: string[] = []
    for (let index: number = start; index < end; index++) {
      characters.push(text.charAt(index))
    }
    return characters.join('')
  }
}
