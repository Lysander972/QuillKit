import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestScalar, GameTestVector3, type GameTestValue } from '../../GameTestValue.ts'
import { GameTestVector3Calls, type VectorComponents } from '../VarFunc/Vector3.ts'

export class GameTestGlobalVector3Calls {
  private constructor() {}

  public static run(
    this: void,
    name: string,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const vectors: readonly VectorComponents[] = call.arguments.flatMap(
      (value: GameTestValue): readonly VectorComponents[] =>
        value instanceof GameTestVector3 ? [GameTestVector3Calls.components(value)] : [],
    )
    const vectorAt: (index: number) => VectorComponents = (index: number): VectorComponents =>
      Option.getOrThrow(Option.fromUndefinedOr(vectors[index]))
    return Option.orElse(
      GameTestGlobalVector3Calls.arithmetic(name, call, vectors),
      (): Option.Option<GameTestValue> =>
        Option.orElse(
          GameTestGlobalVector3Calls.geometry(name, vectorAt),
          (): Option.Option<GameTestValue> =>
            GameTestGlobalVector3Calls.transform(name, call, vectorAt),
        ),
    )
  }

  private static arithmetic(
    name: string,
    call: GameTestMemberCall,
    vectors: readonly VectorComponents[],
  ): Option.Option<GameTestValue> {
    const a: VectorComponents = Option.getOrThrow(Option.fromUndefinedOr(vectors[0]))
    const scalar: (index: number) => number = (index: number): number =>
      Number(GameTestCall.scalarArgument(call, index, 'BeFloat'))
    const make: (values: readonly number[]) => GameTestVector3 = GameTestVector3Calls.vector
    if (['add', 'add1', 'add2', 'add3'].includes(name))
      return Option.some(
        make(
          vectors.reduce<readonly number[]>(
            (sum: readonly number[], value: readonly number[]): readonly number[] =>
              sum.map((part: number, index: number): number =>
                Math.fround(part + Number(value[index])),
              ),
            [0, 0, 0],
          ),
        ),
      )
    if (name === 'minus' || name === 'minus1')
      return Option.some(
        make(
          vectors
            .slice(1)
            .reduce(
              (sum: VectorComponents, value: VectorComponents): VectorComponents =>
                GameTestGlobalVector3Calls.subtract(sum, value),
              [a[0], a[1], a[2]],
            ),
        ),
      )
    if (name.startsWith('multilply') || name.startsWith('division')) {
      const division: boolean = name.startsWith('division')
      return Option.some(
        make(
          call.arguments
            .slice(1)
            .reduce<readonly number[]>(
              (parts: readonly number[], _value: GameTestValue, index: number): readonly number[] =>
                parts.map((part: number): number =>
                  Math.fround(division ? part / scalar(index + 1) : part * scalar(index + 1)),
                ),
              a,
            ),
        ),
      )
    }
    if (name === 'dividVec') {
      const divisor: VectorComponents = Option.getOrThrow(Option.fromUndefinedOr(vectors[1]))
      // Registry 保留平面向量的零 Z 分量。
      return Option.some(
        make([a[0] / divisor[0], a[1] / divisor[1], a[2] === 0 ? 0 : a[2] / divisor[2]]),
      )
    }
    return Option.none()
  }

  private static geometry(
    name: string,
    vectorAt: (index: number) => VectorComponents,
  ): Option.Option<GameTestValue> {
    const a: VectorComponents = vectorAt(0)
    const make: (values: readonly number[]) => GameTestVector3 = GameTestVector3Calls.vector
    if (name === 'dot')
      return Option.some(
        new GameTestScalar(
          'BeFloat',
          String(Math.fround(GameTestGlobalVector3Calls.dot(a, vectorAt(1)))),
        ),
      )
    if (name === 'cross') return Option.some(make(GameTestGlobalVector3Calls.cross(a, vectorAt(1))))
    if (name === 'distance')
      return Option.some(
        new GameTestScalar(
          'BeFloat',
          String(Math.fround(Math.hypot(...GameTestGlobalVector3Calls.subtract(a, vectorAt(1))))),
        ),
      )
    if (name === 'angle' || name === 'signedAngle') {
      const other: VectorComponents = vectorAt(1)
      const degrees: number =
        (Math.atan2(
          Math.hypot(...GameTestGlobalVector3Calls.cross(a, other)),
          GameTestGlobalVector3Calls.dot(a, other),
        ) *
          180) /
        Math.PI
      const sign: number =
        name === 'signedAngle' &&
        GameTestGlobalVector3Calls.dot(GameTestGlobalVector3Calls.cross(a, other), vectorAt(2)) < 0
          ? -1
          : 1
      return Option.some(new GameTestScalar('BeFloat', String(Math.fround(degrees * sign))))
    }
    if (name === 'equal' || name === 'notEqual') {
      const equal: boolean = GameTestVector3Calls.equal(a, vectorAt(1))
      return Option.some(new GameTestScalar('BeBool', String(name === 'equal' ? equal : !equal)))
    }
    return Option.none()
  }

  private static transform(
    name: string,
    call: GameTestMemberCall,
    vectorAt: (index: number) => VectorComponents,
  ): Option.Option<GameTestValue> {
    const scalar: (index: number) => number = (index: number): number =>
      Number(GameTestCall.scalarArgument(call, index, 'BeFloat'))
    const a: VectorComponents = vectorAt(0)
    const make: (values: readonly number[]) => GameTestVector3 = GameTestVector3Calls.vector
    const component: (vector: VectorComponents, index: number) => number = (
      vector: VectorComponents,
      index: number,
    ): number => Option.getOrThrow(Option.fromUndefinedOr(vector[index]))
    if (name === 'lerp') {
      const rate: number = scalar(2)
      return Option.some(
        make(
          a.map(
            (part: number, index: number): number =>
              part + Math.fround(Math.fround(component(vectorAt(1), index) - part) * rate),
          ),
        ),
      )
    }
    if (name === 'bezier') {
      const rate: number = scalar(3)
      return Option.some(
        make(
          a.map(
            (part: number, index: number): number =>
              (1 - rate) ** 2 * part +
              2 * (1 - rate) * rate * component(vectorAt(1), index) +
              rate ** 2 * component(vectorAt(2), index),
          ),
        ),
      )
    }
    if (name === 'reflect') {
      const other: VectorComponents = vectorAt(1)
      const projection: number = 2 * GameTestGlobalVector3Calls.dot(a, other)
      return Option.some(
        make(
          a.map(
            (part: number, index: number): number => part - projection * component(other, index),
          ),
        ),
      )
    }
    if (name === 'rotateAround' || name === 'rotateAroundPos') {
      const point: VectorComponents = name === 'rotateAroundPos' ? vectorAt(1) : [0, 0, 0]
      const axisIndex: number = name === 'rotateAroundPos' ? 2 : 1
      const angleIndex: number = name === 'rotateAroundPos' ? 3 : 2
      const relative: VectorComponents = [a[0] - point[0], a[1] - point[1], a[2] - point[2]]
      const rotated: readonly number[] = GameTestVector3Calls.rotate(
        relative,
        vectorAt(axisIndex),
        scalar(angleIndex),
      ).values
      return Option.some(
        make(rotated.map((part: number, index: number): number => part + component(point, index))),
      )
    }
    if (name === 'rotateTo')
      return Option.some(GameTestGlobalVector3Calls.rotateTo(a, vectorAt(1), scalar(2)))
    if (name === 'slerp')
      return Option.some(GameTestGlobalVector3Calls.slerp(a, vectorAt(1), scalar(2)))
    return Option.none()
  }

  private static rotateTo(
    current: VectorComponents,
    target: VectorComponents,
    maximumDegrees: number,
  ): GameTestVector3 {
    const currentLength: number = Math.hypot(...current)
    const targetLength: number = Math.hypot(...target)
    if (currentLength === 0 || targetLength === 0) return GameTestVector3Calls.vector(target)
    const [axis, angle]: readonly [VectorComponents, number] = GameTestGlobalVector3Calls.rotation(
      current,
      target,
    )
    const degrees: number = Math.max(angle - 180, Math.min(angle, maximumDegrees))
    return GameTestVector3Calls.rotate(
      GameTestGlobalVector3Calls.scale(current, targetLength / currentLength),
      axis,
      degrees,
    )
  }

  private static slerp(
    left: VectorComponents,
    right: VectorComponents,
    inputRate: number,
  ): GameTestVector3 {
    const leftLength: number = Math.hypot(...left)
    const rightLength: number = Math.hypot(...right)
    const rate: number = Math.max(0, Math.min(1, inputRate))
    if (leftLength === 0 || rightLength === 0)
      return GameTestVector3Calls.vector(
        left.map(
          (value: number, index: number): number => value + (Number(right[index]) - value) * rate,
        ),
      )
    const [axis, angle]: readonly [VectorComponents, number] = GameTestGlobalVector3Calls.rotation(
      left,
      right,
    )
    const magnitude: number = leftLength + (rightLength - leftLength) * rate
    return GameTestVector3Calls.rotate(
      GameTestGlobalVector3Calls.scale(left, magnitude / leftLength),
      axis,
      angle * rate,
    )
  }

  private static rotation(
    left: VectorComponents,
    right: VectorComponents,
  ): readonly [VectorComponents, number] {
    const cross: VectorComponents = GameTestGlobalVector3Calls.cross(left, right)
    const sine: number = Math.hypot(...cross)
    const cosine: number = GameTestGlobalVector3Calls.dot(left, right)
    if (sine === 0) {
      const axis: VectorComponents =
        Math.abs(left[2]) > Math.abs(left[0]) ? [0, -left[2], left[1]] : [-left[1], left[0], 0]
      return [axis, cosine < 0 ? 180 : 0]
    }
    return [cross, (Math.atan2(sine, cosine) * 180) / Math.PI]
  }

  private static cross(left: VectorComponents, right: VectorComponents): VectorComponents {
    return [
      left[1] * right[2] - left[2] * right[1],
      left[2] * right[0] - left[0] * right[2],
      left[0] * right[1] - left[1] * right[0],
    ]
  }

  private static scale(value: VectorComponents, factor: number): VectorComponents {
    return [value[0] * factor, value[1] * factor, value[2] * factor]
  }

  private static dot(left: VectorComponents, right: VectorComponents): number {
    return Math.fround(
      Math.fround(Math.fround(left[0] * right[0]) + Math.fround(left[1] * right[1])) +
        Math.fround(left[2] * right[2]),
    )
  }

  private static subtract(left: VectorComponents, right: VectorComponents): VectorComponents {
    return [
      Math.fround(left[0] - right[0]),
      Math.fround(left[1] - right[1]),
      Math.fround(left[2] - right[2]),
    ]
  }
}
