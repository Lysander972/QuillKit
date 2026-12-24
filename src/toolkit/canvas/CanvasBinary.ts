import { Failure } from '../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { CanvasSchema } from './CanvasSchema.ts'
import { CanvasTags } from './CanvasTags.ts'
import { CanvasBinaryInput, CanvasScanStatus, CanvasValueCode } from './CanvasBinaryInput.ts'
import { CanvasBinaryOutput, CanvasBinaryWord } from './CanvasBinaryOutput.ts'
import {
  BoolVar,
  CanvasDocument,
  CanvasNode,
  ColorVar,
  DictEntry,
  DictVar,
  FloatVar,
  ListVar,
  LongVar,
  StringVar,
  Var,
  Vector3Var,
} from './CanvasValues.ts'
import { FieldKind } from './CanvasNames.ts'

interface CanvasBinaryDepthFailureDetails {
  readonly maximumDepth: number
}

/** @anchor canvas-binary */
export class CanvasBinary {
  private constructor() {}

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} Canvas 数据无效。
   */
  public static fromFileBytes(this: void, bytes: Uint8Array): CanvasDocument {
    const reader: BinaryReader = new BinaryReader(bytes, true)
    return CanvasBinary.readDocument(reader, reader.readString())
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} Canvas 数据无效。
   */
  public static fromInlineBytes(bytes: Uint8Array, name: string): CanvasDocument {
    return CanvasBinary.readDocument(new BinaryReader(bytes, false), name)
  }

  /** @throws {Failure<string, object>} Canvas 数据无效。 */
  private static readDocument(reader: BinaryReader, name: string): CanvasDocument {
    const root: CanvasNode = CanvasBinary.readRoot(reader)
    reader.requireComplete()
    return new CanvasDocument(name, root)
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  public static toFileBytes(this: void, document: CanvasDocument): Uint8Array {
    const writer: BinaryWriter = new BinaryWriter()
    for (const byte of CanvasBinaryInput.fileMagic) writer.writeNumber(CanvasBinaryWord.Byte, byte)
    writer.writeString(document.name)
    CanvasBinary.writeChildren(writer, document.root)
    return writer.toBytes()
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  public static toInlineBytes(root: CanvasNode): Uint8Array {
    const writer: BinaryWriter = new BinaryWriter()
    CanvasBinary.writeChildren(writer, root)
    return writer.toBytes()
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} 节点字段、类型或子节点无效。
   */
  public static nodeFromDict(dict: DictVar): CanvasNode {
    const typeValue: Var = CanvasBinary.require(dict, 'type')
    if (!(typeValue instanceof StringVar))
      throw new Failure('canvas-binary', '节点 type 必须是字符串', {})
    const typeName: string = typeValue.value
    CanvasTags.requireNodeType(typeName, 'canvas-binary')
    const node: CanvasNode = new CanvasNode(typeName)
    const seen: Set<string> = new Set()
    for (const entry of dict.entries) {
      if (seen.has(entry.key))
        throw new Failure('canvas-binary', `Canvas 节点字段重复: ${entry.key}`, { key: entry.key })
      seen.add(entry.key)
      if (entry.key === 'type') {
        node.fields.set('type', typeValue)
        continue
      }
      if (entry.key === 'sons') {
        CanvasBinary.readSons(node, entry.value)
        continue
      }
      CanvasBinary.assignField(node, typeName, entry.key, entry.value)
    }
    if (Option.isNone(node.fields.get('name')))
      throw new Failure('canvas-binary', 'UI 节点缺少 name 字段', {})
    return node
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  private static dictFromNode(node: CanvasNode, depth: number): DictVar {
    CanvasBinary.requireDepth(depth)
    CanvasTags.requireNodeType(node.typeName, 'canvas-binary')
    const entries: DictEntry[] = [DictEntry.of('type', StringVar.of(node.typeName))]
    for (const [fieldName, value] of CanvasSchema.exportFields(node, 'canvas-binary')) {
      entries.push(DictEntry.of(fieldName, CanvasBinary.exportField(value)))
    }
    if (node.children().length > 0) {
      const sons: Var[] = []
      for (const child of node.children()) sons.push(CanvasBinary.dictFromNode(child, depth + 2))
      entries.push(DictEntry.of('sons', ListVar.of(sons)))
    }
    return new DictVar(entries)
  }

  /** @throws {Failure<string, object>} Canvas 数据无效。 */
  private static readRoot(reader: BinaryReader): CanvasNode {
    if (reader.word() === CanvasValueCode.Dict)
      return CanvasBinary.nodeFromDict(CanvasBinary.readDictPayload(reader))
    const count: number = reader.word()
    const root: CanvasNode = new CanvasNode('Canvas')
    for (let index: number = 0; index < count; index += 1)
      root.addChild(CanvasBinary.nodeFromDict(CanvasBinary.readDictPayload(reader)))
    return root
  }

  /** @throws {Failure<string, object>} Canvas 节点无效。 */
  private static writeChildren(writer: BinaryWriter, root: CanvasNode): void {
    writer.writeNumber(CanvasBinaryWord.Byte, CanvasValueCode.List)
    writer.writeNumber(CanvasBinaryWord.Uint16, root.children().length)
    for (const child of root.children())
      CanvasBinary.writeVar(writer, CanvasBinary.dictFromNode(child, 1), 1)
  }

  /** @throws {Failure<string, object>} 子节点集合或其成员无效。 */
  private static readSons(node: CanvasNode, value: Var): void {
    if (!(value instanceof ListVar)) throw new Failure('canvas-binary', 'sons 必须是列表', {})
    for (const child of value.items) {
      if (!(child instanceof DictVar))
        throw new Failure('canvas-binary-child-type', 'sons 包含非法子项类型', {
          typeCode: child.typeCode(),
        })
      node.addChild(CanvasBinary.nodeFromDict(child))
    }
  }

  /** @throws {Failure<string, object>} 字段类型或调色板名称无效。 */
  private static assignField(
    node: CanvasNode,
    typeName: string,
    fieldName: string,
    value: Var,
  ): void {
    CanvasSchema.requireFieldType(typeName, fieldName, value.typeCode(), 'canvas-binary')
    if (value instanceof StringVar && CanvasSchema.kind(fieldName) === FieldKind.Color) {
      if (value.value.length === 0)
        throw new Failure('canvas-binary', `字段 ${fieldName} 调色板名称不能为空`, { fieldName })
      node.fields.set(fieldName, ColorVar.named(value.value))
      return
    }
    node.fields.set(fieldName, value)
  }

  /** @throws {Failure<string, object>} 调色板名称为空。 */
  private static exportField(value: Var): Var {
    if (value instanceof ColorVar && Option.isSome(value.palette))
      return StringVar.of(CanvasBinary.requirePaletteName(value.palette.value))
    return value
  }

  /** @throws {Failure<string, object>} 调色板名称为空。 */
  private static requirePaletteName(name: string): string {
    if (name.length === 0) throw new Failure('canvas-binary', '调色板名称不能为空', {})
    return name
  }

  /** @throws {Failure<string, object>} 字典缺少必需字段。 */
  private static require(dict: DictVar, key: string): Var {
    const found: Option.Option<Var> = dict.find(key)
    if (Option.isNone(found)) throw new Failure('canvas-binary', `字典缺少字段 ${key}`, { key })
    return found.value
  }

  /** @throws {Failure<string, object>} 嵌套深度超过限制。 */
  private static requireDepth(depth: number): void {
    if (depth > CanvasBinaryInput.maximumDepth) throw BinaryReader.depthFailure()
  }

  /** @throws {Failure<string, object>} 变量类型不受支持或嵌套深度超过限制。 */
  private static writeVar(writer: BinaryWriter, value: Var, depth: number): void {
    CanvasBinary.requireDepth(depth)
    writer.writeNumber(CanvasBinaryWord.Byte, value.typeCode())
    if (value instanceof BoolVar) writer.writeNumber(CanvasBinaryWord.Byte, value.value ? 1 : 0)
    else if (value instanceof FloatVar) writer.writeNumber(CanvasBinaryWord.Float32, value.value)
    else if (value instanceof LongVar) writer.writeInt64(value.value)
    else if (value instanceof StringVar) writer.writeString(value.value)
    else if (value instanceof Vector3Var) {
      writer.writeNumber(CanvasBinaryWord.Float32, value.x)
      writer.writeNumber(CanvasBinaryWord.Float32, value.y)
      writer.writeNumber(CanvasBinaryWord.Float32, value.z)
    } else if (value instanceof ColorVar) CanvasBinary.writeColor(writer, value)
    else if (value instanceof ListVar) {
      writer.writeNumber(CanvasBinaryWord.Uint16, value.items.length)
      for (const item of value.items) CanvasBinary.writeVar(writer, item, depth + 1)
    } else if (value instanceof DictVar) {
      writer.writeNumber(CanvasBinaryWord.Uint16, value.entries.length)
      for (const entry of value.entries) {
        writer.writeString(entry.key)
        CanvasBinary.writeVar(writer, entry.value, depth + 1)
      }
    } else
      throw new Failure('canvas-binary-value-type', '不支持的变量类型', {
        typeCode: value.typeCode(),
      })
  }

  /** @throws {Failure<string, object>} 调色板名称为空。 */
  private static writeColor(writer: BinaryWriter, value: ColorVar): void {
    if (Option.isSome(value.palette)) {
      const name: string = CanvasBinary.requirePaletteName(value.palette.value)
      writer.writeNumber(CanvasBinaryWord.Float32, Math.fround(-1))
      writer.writeString(name)
      return
    }
    writer.writeNumber(CanvasBinaryWord.Float32, value.red)
    writer.writeNumber(CanvasBinaryWord.Float32, value.green)
    writer.writeNumber(CanvasBinaryWord.Float32, value.blue)
    writer.writeNumber(CanvasBinaryWord.Float32, value.alpha)
  }

  /** @throws {Failure<string, object>} Canvas 数据无效。 */
  private static readDictPayload(reader: BinaryReader): DictVar {
    const count: number = reader.word()
    const entries: DictEntry[] = []
    let index: number = 0
    while (index < count) {
      const key: string = reader.readString()
      entries.push(DictEntry.of(key, CanvasBinary.readVar(reader)))
      index += 1
    }
    return new DictVar(entries)
  }

  /** @throws {Failure<string, object>} Canvas 数据无效。 */
  private static readVar(reader: BinaryReader): Var {
    const code: number = reader.word()
    if (code === CanvasValueCode.Bool) return BoolVar.of(reader.word() !== 0)
    if (code === CanvasValueCode.Float) return FloatVar.of(reader.readFloat32())
    if (code === CanvasValueCode.Long) return LongVar.of(reader.readInt64())
    if (code === CanvasValueCode.String) return StringVar.of(reader.readString())
    if (code === CanvasValueCode.Vector3) return reader.readVector()
    if (code === CanvasValueCode.Color) {
      if (reader.word() !== 0) {
        return ColorVar.named(CanvasBinary.requirePaletteName(reader.readString()))
      }
      return reader.readColor()
    }
    if (code === CanvasValueCode.Dict) return CanvasBinary.readDictPayload(reader)
    return CanvasBinary.readList(reader, code === CanvasValueCode.Struct)
  }

  /** @throws {Failure<string, object>} Canvas 数据无效。 */
  private static readList(reader: BinaryReader, keyed: boolean): ListVar {
    const count: number = reader.word()
    const items: Var[] = []
    let index: number = 0
    while (index < count) {
      if (keyed) reader.readString()
      items.push(CanvasBinary.readVar(reader))
      index += 1
    }
    return ListVar.of(items)
  }
}

/** @anchor canvas-binary */
class BinaryReader {
  private static readonly scanMessages: ReadonlyMap<CanvasScanStatus, string> = new Map([
    // jscpd:ignore-start — 每条错误描述对应二进制扫描器的独立状态码。
    [CanvasScanStatus.Empty, '文件内容为空'],
    [CanvasScanStatus.Magic, 'Canvas 文件头无效'],
    [CanvasScanStatus.StringLength, 'Canvas 字符串长度超出 7-bit Int32 范围'],
    [CanvasScanStatus.MarkedDict, 'UI 类型标记后缺少 Dict payload'],
    [CanvasScanStatus.End, '二进制读取超出末尾'],
    // jscpd:ignore-end
  ])
  private static readonly decoder: TextDecoder = new TextDecoder('utf-8', {
    fatal: true,
    ignoreBOM: true,
  })
  private readonly view: DataView
  private readonly words: Int32Array
  private offset: number = 3

  /** @anchor canvas-binary */
  public constructor(
    private readonly bytes: Uint8Array,
    file: boolean,
  ) {
    this.words = CanvasBinaryInput.scan(bytes, file)
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} 二进制数据不完整。
   */
  public word(): number {
    if (this.offset >= this.words.length) this.fail()
    const word: Option.Option<number> = Option.fromUndefinedOr(this.words[this.offset])
    this.offset += 1
    if (Option.isNone(word)) this.fail()
    return word.value
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} 二进制数据不完整。
   */
  public readFloat32(): number {
    return this.view.getFloat32(this.word(), true)
  }

  /** @throws {Failure<string, object>} 二进制数据不完整。 */
  public readVector(): Vector3Var {
    const start: number = this.word()
    return Vector3Var.of(
      this.view.getFloat32(start, true),
      this.view.getFloat32(start + 4, true),
      this.view.getFloat32(start + 8, true),
    )
  }

  /** @throws {Failure<string, object>} 二进制数据不完整。 */
  public readColor(): ColorVar {
    const start: number = this.word()
    return ColorVar.rgba(
      this.view.getFloat32(start, true),
      this.view.getFloat32(start + 4, true),
      this.view.getFloat32(start + 8, true),
      this.view.getFloat32(start + 12, true),
    )
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} 二进制数据不完整。
   */
  public readInt64(): bigint {
    return this.view.getBigInt64(this.word(), true)
  }

  /**
   * @anchor canvas-binary
   * @throws {Failure<string, object>} Canvas 字符串编码或数据无效。
   */
  public readString(): string {
    const start: number = this.word()
    const length: number = this.word()
    const payload: Uint8Array = this.bytes.subarray(start, start + length)
    try {
      return BinaryReader.decoder.decode(payload)
    } catch (cause: unknown) {
      // @non-environment-variable 保留 Canvas 调用者使用的 UTF-8 诊断码。
      throw new Failure(
        'ERR_ENCODING_INVALID_ENCODED_DATA',
        'Canvas 字符串包含无效的 UTF-8',
        { offset: start, length },
        { cause },
      )
    }
  }

  /** @throws {Failure<string, object>} Canvas 数据不完整或包含多余字节。 */
  public requireComplete(): void {
    if (this.words[0] !== CanvasScanStatus.Complete) this.fail()
  }

  public static depthFailure(): Failure<'canvas-binary', CanvasBinaryDepthFailureDetails> {
    return new Failure(
      'canvas-binary',
      'Canvas 二进制嵌套超过 ' + String(CanvasBinaryInput.maximumDepth) + ' 层',
      { maximumDepth: CanvasBinaryInput.maximumDepth },
    )
  }

  /** @throws {Failure<string, object>} Canvas 数据无效。 */
  private fail(): never {
    const report: DataView = new DataView(this.words.buffer, this.words.byteOffset, 12)
    const status: number = report.getInt32(0, true)
    const first: number = report.getInt32(4, true)
    const second: number = report.getInt32(8, true)
    if (status === CanvasScanStatus.Trailing)
      throw new Failure('canvas-trailing-data', 'Canvas 解析后存在未消费字节', {
        remainingBytes: first,
      })
    if (status === CanvasScanStatus.RootCount)
      throw new Failure(
        'canvas-binary',
        `Canvas 根列表提前结束: 期望 ${String(first)} 项, 实际 ${String(second)} 项`,
        { count: first, index: second },
      )
    if (status === CanvasScanStatus.RootItem)
      throw new Failure(
        'canvas-binary',
        `Canvas 根列表第 ${String(first)} 项类型非法: ${String(second)}`,
        { index: first, code: second },
      )
    if (status === CanvasScanStatus.Root)
      throw new Failure('canvas-binary', `不支持的 Canvas 根类型: ${String(first)}`, {
        code: first,
      })
    if (status === CanvasScanStatus.Value)
      throw new Failure('canvas-binary', `不支持的变量类型 ${String(first)}`, { code: first })
    if (status === CanvasScanStatus.Depth) throw BinaryReader.depthFailure()
    const message: string = Option.getOrThrow(
      Option.fromUndefinedOr(BinaryReader.scanMessages.get(status)),
    )
    throw new Failure('canvas-binary', message, {})
  }
}

/** @anchor canvas-binary */
class BinaryWriter {
  private readonly words: number[] = []
  private readonly strings: Uint8Array[] = []
  private byteLength: number = 0
  private stringLength: number = 0

  /** @anchor canvas-binary */
  public writeNumber(word: CanvasBinaryWord, value: number): void {
    this.words.push(word, value)
    this.byteLength += word
  }

  /** @anchor canvas-binary */
  public writeInt64(value: bigint): void {
    this.words.push(
      CanvasBinaryWord.Int64,
      Number(BigInt.asIntN(32, value)),
      Number(BigInt.asIntN(32, value >> 32n)),
    )
    this.byteLength += CanvasBinaryWord.Int64
  }

  /** @anchor canvas-binary */
  public writeString(value: string): void {
    const encoded: Uint8Array = new TextEncoder().encode(value)
    this.strings.push(encoded)
    this.stringLength += encoded.length
    this.words.push(CanvasBinaryWord.String, encoded.length)
    this.byteLength += CanvasBinaryOutput.stringWidth(encoded.length)
  }

  /** @anchor canvas-binary */
  public toBytes(): Uint8Array {
    const strings: Uint8Array = new Uint8Array(this.stringLength)
    let offset: number = 0
    for (const bytes of this.strings) {
      strings.set(bytes, offset)
      offset += bytes.length
    }
    const words: Float64Array = Float64Array.from(this.words)
    return CanvasBinaryOutput.write(words, strings, this.byteLength)
  }
}
