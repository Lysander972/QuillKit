import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import {
  GameTestScalar,
  GameTestValues,
  GameTestVector3,
  type GameTestValue,
} from '../../GameTestValue.ts'

export interface VectorComponents extends ReadonlyArray<number> {
  readonly 0: number
  readonly 1: number
  readonly 2: number
  readonly length: 3
}

export class GameTestVector3Calls {
  private constructor() {}

  public static run(
    this: void,
    value: GameTestVector3,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const [x, y, z]: VectorComponents = GameTestVector3Calls.components(value)
    switch (call.name) {
      case 'copy':
        return Option.some(new GameTestVector3(value.values))
      case 'equal': {
        const other: VectorComponents = GameTestVector3Calls.argument(call, 0)
        return Option.some(
          new GameTestScalar('BeBool', String(GameTestVector3Calls.equal(value.values, other))),
        )
      }
      case 'length':
        return Option.some(new GameTestScalar('BeFloat', String(Math.fround(Math.hypot(x, y, z)))))
      case 'limitLength': {
        const maximum: number = Number(GameTestCall.scalarArgument(call, 0, 'BeFloat'))
        const length: number = Math.hypot(x, y, z)
        const scale: number = length > Math.abs(maximum) ? maximum / length : 1
        return Option.some(
          GameTestVector3Calls.vector(value.values.map((part: number): number => part * scale)),
        )
      }
      case 'rotAxis':
        return Option.some(
          GameTestVector3Calls.rotate(
            [x, y, z],
            GameTestVector3Calls.argument(call, 0),
            Number(GameTestCall.scalarArgument(call, 1, 'BeFloat')),
          ),
        )
      case 'rotPos': {
        const point: VectorComponents = GameTestVector3Calls.argument(call, 0)
        const axis: VectorComponents = GameTestVector3Calls.argument(call, 1)
        const relative: VectorComponents = [x - point[0], y - point[1], z - point[2]]
        return Option.some(
          GameTestVector3Calls.vector(
            GameTestVector3Calls.rotate(
              relative,
              axis,
              Number(GameTestCall.scalarArgument(call, 2, 'BeFloat')),
            ).values.map((part: number, index: number): number => part + Number(point[index])),
          ),
        )
      }
      case 'set':
        value.update(GameTestVector3Calls.argument(call, 0))
        return Option.some(GameTestValues.voidValue)
      case 'setLength': {
        const length: number = Math.hypot(x, y, z)
        const scale: number =
          length > 1e-5 ? Number(GameTestCall.scalarArgument(call, 0, 'BeFloat')) / length : 0
        return Option.some(
          GameTestVector3Calls.vector(value.values.map((part: number): number => part * scale)),
        )
      }
      case 'setX':
      case 'setY':
      case 'setZ': {
        const index: number = ['setX', 'setY', 'setZ'].indexOf(call.name)
        const values: number[] = [...value.values]
        values[index] = Number(GameTestCall.scalarArgument(call, 0, 'BeFloat'))
        value.update(values)
        return Option.some(GameTestValues.voidValue)
      }
      case 'toColor': {
        if (value.values.some((part: number): boolean => part < 0))
          return call.fail('Vector3 转 Color 时分量不能小于 0')
        return Option.some(new GameTestScalar('BeColor', JSON.stringify([x, y, z, 1])))
      }
      case 'x':
      case 'y':
      case 'z': {
        const index: number = ['x', 'y', 'z'].indexOf(call.name)
        return Option.some(new GameTestScalar('BeFloat', String(Number(value.values[index]))))
      }
      default:
        return Option.none()
    }
  }

  public static argument(call: GameTestMemberCall, index: number): VectorComponents {
    const value: GameTestValue = GameTestCall.argument(call, index)
    if (!(value instanceof GameTestVector3)) return call.fail('参数需要 Vector3')
    return GameTestVector3Calls.components(value)
  }

  public static components(value: GameTestVector3): VectorComponents {
    return [
      Option.getOrThrow(Option.fromUndefinedOr(value.values[0])),
      Option.getOrThrow(Option.fromUndefinedOr(value.values[1])),
      Option.getOrThrow(Option.fromUndefinedOr(value.values[2])),
    ]
  }

  public static vector(this: void, values: readonly number[]): GameTestVector3 {
    return new GameTestVector3(values.map((value: number): number => Math.fround(value)))
  }

  public static equal(left: readonly number[], right: readonly number[]): boolean {
    return (
      Math.hypot(
        ...left.map((part: number, index: number): number => part - Number(right[index])),
      ) < 1e-5
    )
  }

  public static rotate(
    vector: VectorComponents,
    axis: VectorComponents,
    degrees: number,
  ): GameTestVector3 {
    const length: number = Math.hypot(...axis)
    if (length === 0) return GameTestVector3Calls.vector(vector)
    const [x, y, z]: VectorComponents = vector
    const [rawX, rawY, rawZ]: VectorComponents = axis
    const axisX: number = rawX / length
    const axisY: number = rawY / length
    const axisZ: number = rawZ / length
    const radians: number = (degrees * Math.PI) / 180
    const cosine: number = Math.cos(radians)
    const sine: number = Math.sin(radians)
    const dot: number = axisX * x + axisY * y + axisZ * z
    const cross: VectorComponents = [
      axisY * z - axisZ * y,
      axisZ * x - axisX * z,
      axisX * y - axisY * x,
    ]
    return GameTestVector3Calls.vector([
      x * cosine + cross[0] * sine + axisX * dot * (1 - cosine),
      y * cosine + cross[1] * sine + axisY * dot * (1 - cosine),
      z * cosine + cross[2] * sine + axisZ * dot * (1 - cosine),
    ])
  }
}
