import { randomInt } from 'node:crypto'
import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestScalar, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestGlobalLongCalls {
  private constructor() {}

  public static run(
    this: void,
    name: string,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (name === 'division') return Option.some(GameTestGlobalLongCalls.divide(call))
    const longAt: (index: number) => bigint = (index: number): bigint =>
      BigInt(GameTestCall.scalarArgument(call, index, 'BeLong'))
    const compared: Option.Option<boolean> = GameTestGlobalLongCalls.compare(name, longAt)
    if (Option.isSome(compared))
      return Option.some(new GameTestScalar('BeBool', String(compared.value)))
    const integer: Option.Option<bigint> = Option.orElse(
      GameTestGlobalLongCalls.arithmetic(name, call, longAt),
      (): Option.Option<bigint> =>
        Option.orElse(
          GameTestGlobalLongCalls.functions(name, call, longAt),
          (): Option.Option<bigint> => GameTestGlobalLongCalls.bits(name, longAt),
        ),
    )
    return Option.map(
      integer,
      (value: bigint): GameTestValue =>
        new GameTestScalar('BeLong', String(BigInt.asIntN(64, value))),
    )
  }

  private static compare(name: string, longAt: (index: number) => bigint): Option.Option<boolean> {
    switch (name) {
      case 'equal':
        return Option.some(longAt(0) === longAt(1))
      case 'notEqual':
        return Option.some(longAt(0) !== longAt(1))
      case 'gt':
        return Option.some(longAt(0) > longAt(1))
      case 'gte':
        return Option.some(longAt(0) >= longAt(1))
      case 'lt':
        return Option.some(longAt(0) < longAt(1))
      case 'lte':
        return Option.some(longAt(0) <= longAt(1))
      case 'inRange':
        return Option.some(longAt(0) >= longAt(1) && longAt(0) <= longAt(2))
      default:
        return Option.none()
    }
  }

  private static divide(call: GameTestMemberCall): GameTestValue {
    const first: bigint = BigInt(GameTestCall.scalarArgument(call, 0, 'BeLong'))
    const divisor: bigint = BigInt(GameTestCall.scalarArgument(call, 1, 'BeLong'))
    if (divisor === 0n) return call.fail('Long 除数不能为零')
    return new GameTestScalar('BeFloat', String(Math.fround(Number(first) / Number(divisor))))
  }

  private static arithmetic(
    name: string,
    call: GameTestMemberCall,
    longAt: (index: number) => bigint,
  ): Option.Option<bigint> {
    let result: bigint
    switch (name) {
      case 'add':
      case 'add1':
      case 'add2':
      case 'add3':
        result = call.arguments.reduce(
          (total: bigint, _value: GameTestValue, index: number): bigint => total + longAt(index),
          0n,
        )
        break
      case 'minus':
      case 'minus1':
      case 'minus2':
        result = call.arguments
          .slice(1)
          .reduce(
            (total: bigint, _value: GameTestValue, index: number): bigint =>
              total - longAt(index + 1),
            longAt(0),
          )
        break
      case 'multiply':
      case 'multiply1':
      case 'multiply2':
        result = call.arguments.reduce(
          (total: bigint, _value: GameTestValue, index: number): bigint => total * longAt(index),
          1n,
        )
        break
      case 'max':
        result = longAt(0) > longAt(1) ? longAt(0) : longAt(1)
        break
      case 'min':
        result = longAt(0) < longAt(1) ? longAt(0) : longAt(1)
        break
      case 'abs':
        if (longAt(0) === -9223372036854775808n) return call.fail('Long 绝对值溢出')
        result = longAt(0) < 0n ? -longAt(0) : longAt(0)
        break
      case 'clamp':
        result = longAt(0) < longAt(1) ? longAt(1) : longAt(0)
        result = result > longAt(2) ? longAt(2) : result
        break
      default:
        return Option.none()
    }
    return Option.some(result)
  }

  private static functions(
    name: string,
    call: GameTestMemberCall,
    longAt: (index: number) => bigint,
  ): Option.Option<bigint> {
    let result: bigint
    switch (name) {
      case 'mod':
        if (longAt(1) === 0n) return call.fail('Long 除数不能为零')
        result = longAt(0) % longAt(1)
        break
      case 'pow':
        result = GameTestGlobalLongCalls.truncate(Math.pow(Number(longAt(0)), Number(longAt(1))))
        break
      case 'factorial': {
        const count: bigint = longAt(0)
        let product: number = 1
        for (let index: bigint = 2n; index <= count && product !== 0; index += 1n)
          product = Math.imul(product, Number(index))
        result = BigInt(product)
        break
      }
      case 'lerp': {
        const rate: number = Number(GameTestCall.scalarArgument(call, 2, 'BeFloat'))
        const first: bigint = longAt(0)
        const difference: bigint = BigInt.asIntN(64, longAt(1) - first)
        result = GameTestGlobalLongCalls.truncate(
          Math.fround(
            Math.fround(Number(first)) + Math.fround(Math.fround(Number(difference)) * rate),
          ),
        )
        break
      }
      case 'rand': {
        const minimum: number = Number(BigInt.asIntN(32, longAt(0)))
        const maximum: number = Number(BigInt.asIntN(32, longAt(1)))
        if (minimum > maximum) return call.fail('Long.rand 最小值不能大于最大值')
        result = BigInt(randomInt(minimum, maximum + 1))
        break
      }
      default:
        return Option.none()
    }
    return Option.some(result)
  }

  private static bits(name: string, longAt: (index: number) => bigint): Option.Option<bigint> {
    let result: bigint
    switch (name) {
      case 'BitAnd':
        result = longAt(0) & longAt(1)
        break
      case 'BitOr':
        result = longAt(0) | longAt(1)
        break
      case 'BitXOr':
        result = longAt(0) ^ longAt(1)
        break
      case 'BitNot':
        result = ~longAt(0)
        break
      case 'LeftShift':
      case 'RightShift': {
        const shift: bigint = BigInt.asUintN(6, longAt(1))
        result = name === 'LeftShift' ? longAt(0) << shift : longAt(0) >> shift
        break
      }
      default:
        return Option.none()
    }
    return Option.some(result)
  }

  private static truncate(value: number): bigint {
    return Number.isFinite(value) && value >= -(2 ** 63) && value < 2 ** 63
      ? BigInt(Math.trunc(value))
      : -9223372036854775808n
  }
}
