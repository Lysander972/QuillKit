import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestScalar, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestGlobalFloatCalls {
  private constructor() {}

  private static readonly unary: ReadonlyMap<string, (value: number) => number> = new Map([
    ['abs', Math.abs],
    ['triangle.acos', (value: number): number => (Math.acos(value) * 180) / Math.PI],
    ['triangle.asin', (value: number): number => (Math.asin(value) * 180) / Math.PI],
    ['triangle.atan', (value: number): number => (Math.atan(value) * 180) / Math.PI],
    ['triangle.cos', (value: number): number => Math.cos((value * Math.PI) / 180)],
    ['triangle.sin', (value: number): number => Math.sin((value * Math.PI) / 180)],
    ['triangle.tan', (value: number): number => Math.tan((value * Math.PI) / 180)],
    ['triangle.tanh', Math.tanh],
  ])

  public static run(
    this: void,
    name: string,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const values: readonly number[] = GameTestCall.floatArguments(call)
    if (name === 'e') return Option.some(GameTestGlobalFloatCalls.value(Math.E))
    if (name === 'pi') return Option.some(GameTestGlobalFloatCalls.value(Math.PI))
    const unary: Option.Option<(value: number) => number> = Option.fromUndefinedOr(
      GameTestGlobalFloatCalls.unary.get(name),
    )
    if (Option.isSome(unary) && values.length === 1)
      return Option.some(GameTestGlobalFloatCalls.value(unary.value(Number(values[0]))))
    const compared: Option.Option<boolean> = GameTestGlobalFloatCalls.compare(
      name,
      Number(values[0]),
      Number(values[1]),
      Number(values[2]),
    )
    if (Option.isSome(compared))
      return Option.some(new GameTestScalar('BeBool', String(compared.value)))
    const calculated: Option.Option<number> = Option.orElse(
      GameTestGlobalFloatCalls.arithmetic(name, values, call),
      (): Option.Option<number> =>
        GameTestGlobalFloatCalls.roundInterpolateOrFactorial(name, values, call),
    )
    return Option.map(calculated, (value: number): GameTestValue =>
      GameTestGlobalFloatCalls.value(value),
    )
  }

  private static compare(name: string, a: number, b: number, c: number): Option.Option<boolean> {
    switch (name) {
      case 'gt':
        return Option.some(a > b)
      case 'gte':
        return Option.some(a >= b)
      case 'lt':
        return Option.some(a < b)
      case 'lte':
        return Option.some(a <= b)
      case 'inRange':
        return Option.some(a >= b && a <= c)
      case 'Approximately':
        return Option.some(GameTestGlobalFloatCalls.approximately(a, b))
      case 'notEqual':
        return Option.some(!GameTestGlobalFloatCalls.approximately(a, b))
      default:
        return Option.none()
    }
  }

  private static arithmetic(
    name: string,
    values: readonly number[],
    call: GameTestMemberCall,
  ): Option.Option<number> {
    const [a, b, c]: readonly number[] = values
    let result: number
    switch (name) {
      case 'add':
      case 'add1':
      case 'add2':
      case 'add3':
        result = values.reduce(
          (total: number, value: number): number => Math.fround(total + value),
          0,
        )
        break
      case 'minus':
      case 'minus1':
      case 'minus2':
        result = values
          .slice(1)
          .reduce((total: number, value: number): number => Math.fround(total - value), Number(a))
        break
      case 'multiply':
      case 'multiply1':
      case 'multiply2':
        result = values.reduce(
          (total: number, value: number): number => Math.fround(total * value),
          1,
        )
        break
      case 'max':
      case 'max1':
      case 'max2':
        result = Math.max(...values)
        break
      case 'min':
      case 'min1':
      case 'min2':
        result = Math.min(...values)
        break
      case 'division':
        if (GameTestGlobalFloatCalls.approximately(Number(b), 0))
          return call.fail('Float 除数不能为零')
        result = Number(a) / Number(b)
        break
      case 'mod':
        if (GameTestGlobalFloatCalls.approximately(Number(b), 0))
          return call.fail('Float 除数不能为零')
        result = Number(a) % Number(b)
        break
      case 'pow':
        result = Number(a) ** Number(b)
        break
      case 'root':
        if (GameTestGlobalFloatCalls.approximately(Number(b), 0))
          return call.fail('Float 次方不能为零')
        result = Number(a) ** Math.fround(1 / Number(b))
        break
      case 'log':
        result = Math.log(Number(a)) / Math.log(Number(b))
        break
      case 'clamp':
        result = Number(a) < Number(b) ? Number(b) : Number(a) > Number(c) ? Number(c) : Number(a)
        break
      case 'lerp':
        result = Number(a) + Math.fround(Math.fround(Number(b) - Number(a)) * Number(c))
        break
      default:
        return Option.none()
    }
    return Option.some(result)
  }

  private static roundInterpolateOrFactorial(
    name: string,
    values: readonly number[],
    call: GameTestMemberCall,
  ): Option.Option<number> {
    switch (name) {
      case 'SmoothStep': {
        const rate: number = Math.min(1, Math.max(0, Number(values[2])))
        const eased: number = Math.fround(
          Math.fround(-2 * rate * rate * rate) + Math.fround(3 * rate * rate),
        )
        return Option.some(
          Math.fround(Number(values[1]) * eased) +
            Math.fround(Number(values[0]) * Math.fround(1 - eased)),
        )
      }
      case 'round': {
        return Option.some(
          GameTestGlobalFloatCalls.round(Number(values[0]), Math.trunc(Number(values[1])), call),
        )
      }
      case 'factorial': {
        const integer: number = Math.trunc(Number(values[0]))
        let result: number = 1
        for (let index: number = 2; index <= integer && result !== 0; index += 1)
          result = Math.imul(result, index)
        return Option.some(result)
      }
      default:
        return Option.none()
    }
  }

  private static round(value: number, digits: number, call: GameTestMemberCall): number {
    if (!(digits >= 0 && digits <= 15)) return call.fail('Float 舍入位数必须在 0 到 15 之间')
    const scale: number = 10 ** digits
    const scaled: number = value * scale
    const lower: number = Math.floor(scaled)
    const fraction: number = scaled - lower
    return (fraction > 0.5 || (fraction === 0.5 && lower % 2 !== 0) ? lower + 1 : lower) / scale
  }

  private static approximately(left: number, right: number): boolean {
    return Math.abs(Math.fround(left - right)) <= 1.401298464324817e-45
  }

  private static value(value: number): GameTestScalar {
    return new GameTestScalar('BeFloat', String(Math.fround(value)))
  }
}
