import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { Buffer } from 'node:buffer'
import { z } from 'zod'
import {
  GameTestBytes,
  GameTestScalar,
  GameTestVector3,
  GameTestValues,
  type GameTestValue,
} from '../../GameTestValue.ts'

export class GameTestBytesCalls {
  private constructor() {}

  public static run(
    this: void,
    value: GameTestBytes,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (call.name === 'fromFile' && call.arguments.length === 1)
      return Option.some(GameTestBytesCalls.fromFile(value, call))
    if (call.name === 'toFile' && call.arguments.length === 2)
      return GameTestBytesCalls.toFile(value, call)
    if (['len', 'readOffset', 'setReadOffset', 'skipRead'].includes(call.name))
      return GameTestBytesCalls.bytesPosition(value, call)
    if (call.name === 'readByte' || call.name === 'writeByte')
      return GameTestBytesCalls.bytesByte(value, call)
    if (call.name === 'read' && call.arguments.length === 0)
      return Option.some(GameTestBytesCalls.readBytesValue(value, call))
    if (call.name === 'write' && call.arguments.length === 1)
      return Option.some(GameTestBytesCalls.writeBytesValue(value, call))
    return Option.none()
  }

  private static fromFile(value: GameTestBytes, call: GameTestMemberCall): GameTestValue {
    const name: string = GameTestCall.scalarArgument(call, 0, 'BeString')
    const loaded: GameTestBytes = call.readFile(name)
    value.replaceBytes(loaded.bytes)
    return GameTestValues.voidValue
  }

  private static toFile(
    value: GameTestBytes,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const name: string = GameTestCall.scalarArgument(call, 0, 'BeString')
    const compressed: boolean = GameTestCall.scalarArgument(call, 1, 'BeBool') === 'true'
    call.files.write(name, value, compressed)
    return Option.some(GameTestValues.voidValue)
  }

  private static bytesPosition(
    value: GameTestBytes,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (call.name === 'len' && call.arguments.length === 0)
      return Option.some(new GameTestScalar('BeLong', String(value.bytes.length)))
    if (call.name === 'readOffset' && call.arguments.length === 0)
      return Option.some(new GameTestScalar('BeLong', String(value.offset)))
    if (call.name === 'setReadOffset' && call.arguments.length === 1) {
      const offset: bigint = BigInt(GameTestCall.scalarArgument(call, 0, 'BeLong'))
      if (offset < 0n || offset >= BigInt(value.bytes.length))
        return call.fail('Bytes 读指针超出范围')
      value.setReadPosition(Number(offset))
      return Option.some(GameTestValues.voidValue)
    }
    if (call.name === 'skipRead' && call.arguments.length === 1) {
      const amount: bigint = BigInt(GameTestCall.scalarArgument(call, 0, 'BeLong'))
      if (
        amount <= 0n ||
        BigInt(value.offset) + amount > BigInt(value.bytes.length) ||
        value.offset + 4 > value.bytes.length
      )
        return call.fail('Bytes 跳过位置超出范围')
      value.advanceReadPosition(4)
      return Option.some(GameTestValues.voidValue)
    }
    return Option.none()
  }

  private static bytesByte(
    value: GameTestBytes,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (call.name === 'readByte' && call.arguments.length === 0) {
      if (value.offset >= value.bytes.length) return call.fail('Bytes 读取位置超出范围')
      const byte: number = Number(value.bytes.at(value.offset))
      value.advanceReadPosition(1)
      return Option.some(new GameTestScalar('BeLong', String(byte)))
    }
    if (call.name === 'writeByte' && call.arguments.length === 1) {
      const byte: bigint = BigInt(GameTestCall.scalarArgument(call, 0, 'BeLong'))
      if (byte < 0n || byte > 255n) return call.fail('Bytes 单字节必须在 0 到 255 之间')
      value.appendBytes([Number(byte)])
      return Option.some(GameTestValues.voidValue)
    }
    return Option.none()
  }

  public static readBytesValue(value: GameTestBytes, call: GameTestMemberCall): GameTestValue {
    const type: string = Option.getOrElse(call.returnType, (): string =>
      call.fail('Bytes.read 需要指定结果类型'),
    )
    const bytes: readonly number[] = value.bytes
    if (type === 'BeString') return GameTestBytesCalls.readStringBytes(value, call)
    if (type === 'BeBytes') {
      const length: number = GameTestBytesCalls.readNumberBytes(value, 4, call).getUint32(0, true)
      const end: number = value.offset + length
      if (end > bytes.length) return call.fail('Bytes 读取长度超出范围')
      const result: GameTestBytes = new GameTestBytes(bytes.slice(value.offset, end))
      value.setReadPosition(end)
      return result
    }
    const width: number = Option.getOrThrowWith(
      Option.fromUndefinedOr(GameTestBytesCalls.bytesWidths.get(type)),
      (): never => call.fail('Bytes.read 不支持类型: ' + type),
    )
    const view: DataView = GameTestBytesCalls.readNumberBytes(value, width, call)
    switch (type) {
      case 'BeBool':
        return new GameTestScalar(type, String(view.getUint8(0) !== 0))
      case 'BeFloat':
        return new GameTestScalar(type, String(view.getFloat32(0, true)))
      case 'BeLong':
        return new GameTestScalar(type, String(view.getBigInt64(0, true)))
      case 'BeDatetime': {
        const ticks: bigint = view.getBigInt64(0, true) & 0x3fffffffffffffffn
        const milliseconds: bigint = (ticks - 621355968000000000n) / 10000n
        return new GameTestScalar(type, new Date(Number(milliseconds)).toISOString())
      }
      default: {
        const channels: number[] = Array.from<number, number>(
          new Uint8Array(width / 4),
          (_item: number, index: number): number => view.getFloat32(index * 4, true),
        )
        return type === 'BeVector3'
          ? new GameTestVector3(channels)
          : new GameTestScalar(type, JSON.stringify(channels))
      }
    }
  }

  private static readonly bytesWidths: ReadonlyMap<string, number> = new Map([
    ['BeBool', 1],
    ['BeFloat', 4],
    ['BeLong', 8],
    ['BeDatetime', 8],
    ['BeVector3', 12],
    ['BeColor', 16],
  ])

  private static readStringBytes(value: GameTestBytes, call: GameTestMemberCall): GameTestScalar {
    const bytes: readonly number[] = value.bytes
    let length: number = 0
    let shift: number = 0
    let prefixByte: number
    do {
      if (value.offset >= bytes.length) return call.fail('Bytes 读取位置超出范围')
      prefixByte = Number(bytes.at(value.offset))
      value.advanceReadPosition(1)
      length += (prefixByte & 0x7f) * 2 ** shift
      shift += 7
    } while ((prefixByte & 0x80) !== 0)
    const end: number = value.offset + length
    if (end > bytes.length) return call.fail('Bytes 读取长度超出范围')
    const text: string = Buffer.from(bytes.slice(value.offset, end)).toString('utf8')
    value.setReadPosition(end)
    return new GameTestScalar('BeString', text)
  }

  private static readNumberBytes(
    value: GameTestBytes,
    width: number,
    call: GameTestMemberCall,
  ): DataView {
    if (value.offset + width > value.bytes.length) return call.fail('Bytes 读取位置超出范围')
    const buffer: Uint8Array<ArrayBuffer> = Uint8Array.from(
      value.bytes.slice(value.offset, value.offset + width),
    )
    value.advanceReadPosition(width)
    return new DataView(buffer.buffer)
  }

  public static writeBytesValue(value: GameTestBytes, call: GameTestMemberCall): GameTestValue {
    const item: GameTestValue = GameTestCall.argument(call, 0)
    if (item instanceof GameTestBytes) {
      const length: number = item.bytes.length
      const prefix: readonly number[] = [
        length & 255,
        (length >>> 8) & 255,
        (length >>> 16) & 255,
        (length >>> 24) & 255,
      ]
      value.appendBytes(prefix)
      value.appendBytes(item.bytes)
      return GameTestValues.voidValue
    }
    if (item instanceof GameTestVector3) {
      GameTestBytesCalls.writeFloatChannels(value, item.values)
      return GameTestValues.voidValue
    }
    if (!(item instanceof GameTestScalar))
      return call.fail('Bytes.write 参数类型不受支持: ' + item.type)
    switch (item.type) {
      case 'BeBool':
        value.appendBytes([item.data === 'true' ? 1 : 0])
        break
      case 'BeFloat':
        GameTestBytesCalls.writeFloatChannels(value, [Number(item.data)])
        break
      case 'BeLong':
        GameTestBytesCalls.writeNumberBytes(value, 8, (view: DataView): void => {
          view.setBigInt64(0, BigInt(item.data), true)
        })
        break
      case 'BeString': {
        const text: Buffer = Buffer.from(item.data, 'utf8')
        let length: number = text.length
        do {
          const part: number = length & 0x7f
          length = Math.floor(length / 128)
          value.appendBytes([part | (length > 0 ? 0x80 : 0)])
        } while (length > 0)
        value.appendBytes(text)
        break
      }
      case 'BeDatetime': {
        const ticks: bigint = BigInt(Date.parse(item.data)) * 10000n + 621355968000000000n
        GameTestBytesCalls.writeNumberBytes(value, 8, (view: DataView): void => {
          view.setBigInt64(0, ticks | 0x4000000000000000n, true)
        })
        break
      }
      case 'BeColor':
        GameTestBytesCalls.writeFloatChannels(
          value,
          z.array(z.number()).length(4).parse(JSON.parse(item.data)),
        )
        break
      default:
        return call.fail('Bytes.write 参数类型不受支持: ' + item.type)
    }
    return GameTestValues.voidValue
  }

  private static writeFloatChannels(value: GameTestBytes, channels: readonly number[]): void {
    for (const channel of channels)
      GameTestBytesCalls.writeNumberBytes(value, 4, (view: DataView): void => {
        view.setFloat32(0, channel, true)
      })
  }

  private static writeNumberBytes(
    value: GameTestBytes,
    length: number,
    write: (view: DataView) => void,
  ): void {
    const bytes: Uint8Array = new Uint8Array(length)
    write(new DataView(bytes.buffer))
    value.appendBytes(bytes)
  }
}
