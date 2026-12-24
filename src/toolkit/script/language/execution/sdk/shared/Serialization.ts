import { Option } from 'effect'
import { GameTestObject } from '../../GameTestObjects.ts'
import {
  GameTestBytes,
  GameTestCurve,
  GameTestScalar,
  type CurvePoint,
  type GameTestValue,
} from '../../GameTestValue.ts'
import type { GameTestMemberCall } from './Call.ts'
import { GameTestBytesCalls } from '../VarFunc/Bytes.ts'

/** SDK 容器与 Bytes 共用标量编码，容器额外保存成员类型与数量。 */
export class GameTestSerialization {
  private constructor() {}

  // jscpd:ignore-start — 每一行独立定义一个 SDK 持久化类型编号。
  private static readonly codes: ReadonlyMap<string, number> = new Map([
    ['BeFloat', 1],
    ['BeDatetime', 2],
    ['BeVector3', 4],
    ['BeBool', 5],
    ['BeString', 6],
    ['BeColor', 12],
    ['BeList', 16],
    ['BeDict', 17],
    ['BeLong', 24],
    ['BeStruct', 26],
    ['BeBytes', 28],
    ['BeCurve', 30],
  ])

  // jscpd:ignore-end

  public static encode(value: GameTestValue, call: GameTestMemberCall): GameTestBytes {
    const bytes: GameTestBytes = new GameTestBytes([])
    GameTestSerialization.write(bytes, value, call, 0)
    return bytes
  }

  public static decode(bytes: GameTestBytes, call: GameTestMemberCall): GameTestValue {
    return GameTestSerialization.read(bytes, call, 0)
  }

  private static write(
    bytes: GameTestBytes,
    value: GameTestValue,
    call: GameTestMemberCall,
    depth: number,
  ): void {
    if (depth > 40) return call.fail('序列化嵌套超过 40 层')
    const code: number = Option.getOrElse(
      Option.fromUndefinedOr(GameTestSerialization.codes.get(value.type)),
      (): never => call.fail('无法序列化类型: ' + value.type),
    )
    bytes.appendBytes([code])
    if (value instanceof GameTestObject) {
      if (value.fields.size > 65535) return call.fail('容器成员数量超过 65535')
      GameTestSerialization.writeCount(bytes, value.fields.size)
      for (const [name, field] of value.fields) {
        if (value.type !== 'BeList')
          GameTestBytesCalls.writeBytesValue(bytes, {
            ...call,
            arguments: [new GameTestScalar('BeString', name)],
          })
        GameTestSerialization.write(bytes, field, call, depth + 1)
      }
      return
    }
    if (value instanceof GameTestCurve) {
      GameTestSerialization.writeCurve(bytes, value, call)
      return
    }
    GameTestBytesCalls.writeBytesValue(bytes, { ...call, arguments: [value] })
  }

  private static writeCurve(
    bytes: GameTestBytes,
    curve: GameTestCurve,
    call: GameTestMemberCall,
  ): void {
    if (curve.points.length > 65535) return call.fail('曲线控制点数量超过 65535')
    GameTestSerialization.writeCount(bytes, curve.points.length)
    for (const point of curve.points)
      for (const component of [point.time, point.value, point.inTangent, point.outTangent])
        GameTestBytesCalls.writeBytesValue(bytes, {
          ...call,
          arguments: [new GameTestScalar('BeFloat', String(component))],
        })
  }

  private static read(
    bytes: GameTestBytes,
    call: GameTestMemberCall,
    depth: number,
  ): GameTestValue {
    if (depth > 40) return call.fail('序列化嵌套超过 40 层')
    const code: number = GameTestSerialization.take(bytes, 1, call).getUint8(0)
    const type: string = Option.getOrElse(
      Option.fromUndefinedOr(
        [...GameTestSerialization.codes].find(
          (entry: [string, number]): boolean => entry[1] === code,
        ),
      ),
      (): never => call.fail('未知序列化类型: ' + String(code)),
    )[0]
    if (['BeList', 'BeDict', 'BeStruct'].includes(type)) {
      const object: GameTestObject = new GameTestObject(type)
      const count: number = GameTestSerialization.take(bytes, 2, call).getUint16(0, true)
      for (let index: number = 0; index < count; index += 1) {
        const name: string =
          type === 'BeList'
            ? String(index)
            : Option.getOrThrow(
                GameTestBytesCalls.readBytesValue(bytes, {
                  ...call,
                  returnType: Option.some('BeString'),
                }).payload,
              )
        object.fields.set(name, GameTestSerialization.read(bytes, call, depth + 1))
      }
      return object
    }
    if (type === 'BeCurve') {
      const count: number = GameTestSerialization.take(bytes, 2, call).getUint16(0, true)
      const points: CurvePoint[] = []
      for (let index: number = 0; index < count; index += 1) {
        const point: DataView = GameTestSerialization.take(bytes, 16, call)
        points.push({
          time: point.getFloat32(0, true),
          value: point.getFloat32(4, true),
          inTangent: point.getFloat32(8, true),
          outTangent: point.getFloat32(12, true),
        })
      }
      return new GameTestCurve(points)
    }
    return GameTestBytesCalls.readBytesValue(bytes, { ...call, returnType: Option.some(type) })
  }

  private static writeCount(bytes: GameTestBytes, count: number): void {
    const payload: Uint8Array = new Uint8Array(2)
    new DataView(payload.buffer).setUint16(0, count, true)
    bytes.appendBytes(payload)
  }

  private static take(bytes: GameTestBytes, size: number, call: GameTestMemberCall): DataView {
    const end: number = bytes.offset + size
    if (end > bytes.bytes.length) return call.fail('序列化数据被截断')
    const payload: Uint8Array = Uint8Array.from(bytes.bytes.slice(bytes.offset, end))
    bytes.setReadPosition(end)
    return new DataView(payload.buffer, payload.byteOffset, payload.byteLength)
  }
}
