import { Failure } from '../foundation/failures/Failure.ts'
import { CanvasInlineFormat, CanvasText } from './CanvasText.ts'
import { Option } from 'effect'
import { CanvasBinary } from './CanvasBinary.ts'
import { CanvasDocument, CanvasNode, StringVar, Var, Vector3Var } from './CanvasValues.ts'
import { CanvasHjson } from './CanvasHjson.ts'
import { CanvasInlineEnvelope } from './CanvasInlineEnvelope.ts'
import { FloatText } from './FloatText.ts'

interface CanvasCodec<Payload> {
  /** @throws {Failure<string, object>} Canvas 输入无效。 */
  read(this: void, payload: Payload): CanvasDocument
  /** @throws {Failure<string, object>} Canvas 节点无效。 */
  write(this: void, document: CanvasDocument): Payload
}

/** @anchor canvas-convert */
export class CanvasConverter {
  private static readonly binary: CanvasCodec<Uint8Array> = {
    read: CanvasBinary.fromFileBytes,
    write: CanvasBinary.toFileBytes,
  }
  private static readonly base64: CanvasCodec<string> = {
    /** @throws {Failure<string, object>} 内联 Canvas 数据无效。 */
    read(text: string): CanvasDocument {
      const { name, bytes }: ReturnType<typeof CanvasInlineEnvelope.base64> =
        CanvasInlineEnvelope.base64(text)
      return CanvasBinary.fromInlineBytes(bytes, name)
    },
    /** @throws {Failure<string, object>} Canvas 节点无效。 */
    write(document: CanvasDocument): string {
      return (
        CanvasText.base64Prefix +
        document.name +
        '=' +
        Buffer.from(CanvasBinary.toInlineBytes(document.root)).toString('base64')
      )
    },
  }
  private static readonly hjson: CanvasCodec<string> = {
    read: CanvasHjson.hjson,
    /** @throws {Failure<string, object>} Canvas 节点无效。 */
    write(document: CanvasDocument): string {
      return `${CanvasText.hjsonPrefix}${document.name}:\n${CanvasHjson.write(document.root)}${CanvasText.wrapper}`
    },
  }

  private constructor() {}

  public static isInline(text: string): boolean {
    return CanvasText.inlineFormat(text) !== CanvasInlineFormat.Other
  }

  /**
   * @anchor canvas-convert
   * @passthrough-exempt 四种 Canvas 格式统一暴露于此入口。
   * @throws {Failure<string, object>} Canvas 二进制数据无效。
   */
  public static fromBinary(bytes: Uint8Array): CanvasDocument {
    return CanvasConverter.binary.read(bytes)
  }

  /**
   * @anchor canvas-convert
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  public static toBinary(document: CanvasDocument): Uint8Array {
    return CanvasConverter.write(CanvasConverter.binary, document)
  }

  /**
   * @anchor canvas-convert
   * @throws {Failure<string, object>} 内联 Canvas 数据或格式无效。
   */
  public static fromInline(
    text: string,
    expected: Option.Option<CanvasInlineFormat> = Option.none(),
  ): CanvasDocument {
    const format: CanvasInlineFormat = CanvasText.inlineFormat(text)
    if (Option.isSome(expected) && expected.value !== format)
      throw new Failure(
        'canvas-conversion',
        expected.value === CanvasInlineFormat.Base64
          ? '需要原版 Base64 Canvas'
          : '需要原版 Hjson Canvas',
        {},
      )
    switch (format) {
      case CanvasInlineFormat.Base64:
        return CanvasConverter.base64.read(text)
      case CanvasInlineFormat.Hjson:
        return CanvasConverter.hjson.read(text)
      case CanvasInlineFormat.Other:
        throw new Failure('canvas-converter', '内联 Canvas 必须以 canvas: 或 ==hjson: 开始', {})
    }
  }

  /**
   * @anchor canvas-convert
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  public static toInlineBase64(document: CanvasDocument): string {
    return CanvasConverter.write(CanvasConverter.base64, document)
  }

  /**
   * @anchor canvas-convert
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  public static toInlineHjson(document: CanvasDocument): string {
    return CanvasConverter.write(CanvasConverter.hjson, document)
  }

  /** @throws {Failure<string, object>} Canvas 节点无效。 */
  private static write<Payload>(codec: CanvasCodec<Payload>, document: CanvasDocument): Payload {
    if (document.root.typeName !== 'Canvas')
      throw new Failure('canvas-converter', 'Canvas 根节点类型必须是 Canvas', {})
    return codec.write(document)
  }
}

/** @anchor canvas-convert */
export class CanvasLegacyPositions {
  private constructor() {}

  /**
   * @anchor canvas-convert
   * @throws {Failure<string, object>} Canvas 节点或旧位置无效。
   * @fallback 旧位置签名首次出现时，原始计数从零累加。
   */
  public static requireWritablePositions(
    document: CanvasDocument,
    original: Option.Option<CanvasDocument>,
  ): void {
    const available: Map<string, number> = new Map()
    if (Option.isSome(original))
      for (const key of CanvasLegacyPositions.collect(original.value.root, []))
        available.set(key, (available.get(key) ?? 0) + 1)
    for (const key of CanvasLegacyPositions.collect(document.root, [])) {
      const count: Option.Option<number> = Option.fromUndefinedOr(available.get(key))
      if (Option.isNone(count) || count.value === 0)
        throw new Failure('canvas-converter', 'Canvas 旧位置 legacyPos 只读，请使用 pos', {})
      available.set(key, count.value - 1)
    }
  }

  /** @throws {Failure<string, object>} Canvas 节点字段无效。 */
  private static collect(
    parent: CanvasNode,
    ancestry: readonly (readonly [string, string])[],
    positions: string[] = [],
  ): readonly string[] {
    for (const node of parent.children()) {
      const name: Var = Option.getOrThrow(node.fields.get('name'))
      if (!(name instanceof StringVar))
        throw new Failure('canvas-converter', 'Canvas 节点 name 必须是字符串', {})
      const path: readonly (readonly [string, string])[] = [
        ...ancestry,
        [node.typeName, name.value],
      ]
      const position: Option.Option<Var> = node.fields.get('pos')
      if (Option.isSome(position)) {
        const value: Var = position.value
        if (!(value instanceof Vector3Var))
          throw new Failure('canvas-converter', 'Canvas 旧位置 pos 必须是向量', {})
        positions.push(
          JSON.stringify([
            path,
            FloatText.bits(value.x),
            FloatText.bits(value.y),
            FloatText.bits(value.z),
          ]),
        )
      }
      CanvasLegacyPositions.collect(node, path, positions)
    }
    return positions
  }
}
