import { Buffer } from 'node:buffer'
import { Option } from 'effect'
import { Failure } from '../foundation/failures/Failure.ts'

export enum CarrierValue {
  Empty = 0,
  Bool = 3,
  Int32 = 9,
  Float32 = 13,
  String = 18,
  Vector3 = 22,
  Vector4 = 26,
  Guid = 27,
}

export interface CarrierBinaryNode {
  readonly name: string
  readonly type: CarrierValue
  readonly payload: Uint8Array
  readonly children: readonly CarrierBinaryNode[]
}

interface DecodedNode {
  readonly node: CarrierBinaryNode
  readonly end: number
}

export class CarrierBinaryFailure extends Failure<'carrier-binary', object> {
  declare private readonly nominal: never

  public constructor(message: string, details: object) {
    super('carrier-binary', message, details)
  }
}

export class CarrierBinary {
  private static readonly header: Buffer = Buffer.from([2, 0x76, 0x31, 0xff, 2])
  private static readonly widths: readonly number[] = [
    0, 0, 0, 1, 2, 1, 1, 2, 2, 4, 4, 8, 8, 4, 8, 16, 8, -1, -1, -1, -1, 8, 12, 8, 12, 4, 16, 16,
  ]

  private constructor() {}

  /**
   * @anchor carrier-binary
   * @throws {CarrierBinaryFailure} 载体二进制结构无效。
   */
  public static read(bytes: Uint8Array): CarrierBinaryNode {
    const source: Buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const header: Buffer = CarrierBinary.header
    if (!source.subarray(0, header.length).equals(header))
      throw new CarrierBinaryFailure('载体二进制头不是 V1 树', {})
    const data: Buffer = source.subarray(header.length)
    const { node, end }: DecodedNode = CarrierBinary.readNode(data, 0, -2)
    if (end !== data.length) throw new CarrierBinaryFailure('载体二进制树末尾有未读取数据', { end })
    return node
  }

  /** @throws {CarrierBinaryFailure} 节点偏移或值类型无效。 */
  private static readNode(data: Buffer, offset: number, parent: number): DecodedNode {
    const nameBytes: number = data.readUInt8(offset)
    const typeOffset: number = offset + 1 + nameBytes
    const type: CarrierValue = data.readUInt8(typeOffset)
    const payloadOffset: number = typeOffset + 1
    const payloadEnd: number = payloadOffset + CarrierBinary.payloadWidth(data, payloadOffset, type)
    if (data.readInt32LE(payloadEnd) !== parent)
      throw new CarrierBinaryFailure('载体二进制节点的父偏移错误', { offset })
    const count: number = data.readUInt16LE(payloadEnd + 4)
    const offsets: number = payloadEnd + 6
    let end: number = offsets + count * 4
    const children: CarrierBinaryNode[] = []
    for (let index: number = 0; index < count; index += 1) {
      if (data.readUInt32LE(offsets + index * 4) !== end)
        throw new CarrierBinaryFailure('载体二进制子节点顺序与偏移不一致', { offset })
      const child: ReturnType<typeof CarrierBinary.readNode> = CarrierBinary.readNode(
        data,
        end,
        offset,
      )
      children.push(child.node)
      end = child.end
    }
    return {
      node: {
        name: data.toString('utf16le', offset + 1, typeOffset),
        type,
        payload: data.subarray(payloadOffset, payloadEnd),
        children,
      },
      end,
    }
  }

  /** @throws {CarrierBinaryFailure} 节点值类型未知。 */
  private static payloadWidth(data: Buffer, offset: number, type: number): number {
    if (type >= 18 && type <= 20) return 4 + data.readUInt32LE(offset)
    const width: Option.Option<number> = Option.fromUndefinedOr(CarrierBinary.widths[type])
    if (Option.isNone(width) || width.value < 0)
      throw new CarrierBinaryFailure('载体二进制值类型未知', { offset, type })
    return width.value
  }

  /** @anchor carrier-binary */
  public static write(node: CarrierBinaryNode): Uint8Array {
    return new CarrierBinaryWriter().write(node, CarrierBinary.header)
  }
}

class CarrierBinaryWriter {
  private readonly chunks: Buffer[] = []

  public write(node: CarrierBinaryNode, header: Buffer): Buffer {
    this.chunks.push(header)
    this.writeNode(node, 0, -2)
    return Buffer.concat(this.chunks)
  }

  private writeNode(node: CarrierBinaryNode, offset: number, parent: number): number {
    const name: Buffer = Buffer.from(node.name, 'utf16le')
    const payload: Buffer = Buffer.from(
      node.payload.buffer,
      node.payload.byteOffset,
      node.payload.byteLength,
    )
    const head: Buffer = Buffer.alloc(
      2 + name.length + payload.length + 6 + node.children.length * 4,
    )
    head.writeUInt8(name.length, 0)
    name.copy(head, 1)
    head.writeUInt8(node.type, 1 + name.length)
    payload.copy(head, 2 + name.length)
    const links: number = 2 + name.length + payload.length
    head.writeInt32LE(parent, links)
    head.writeUInt16LE(node.children.length, links + 4)
    this.chunks.push(head)
    let end: number = offset + head.length
    for (const [index, child] of node.children.entries()) {
      head.writeUInt32LE(end, links + 6 + index * 4)
      end = this.writeNode(child, end, offset)
    }
    return end
  }
}
