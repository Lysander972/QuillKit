import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestScalar, GameTestValues, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestFloatCalls {
  private constructor() {}

  private static readonly unary: ReadonlyMap<string, (value: number) => number> = new Map([
    ['abs', Math.abs],
    ['floor', Math.floor],
    ['ceiling', Math.ceil],
  ])

  public static run(
    this: void,
    value: GameTestScalar,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const current: number = Number(value.data)
    switch (call.name) {
      case 'set': {
        value.update(String(Math.fround(Number(GameTestCall.scalarArgument(call, 0, 'BeFloat')))))
        return Option.some(GameTestValues.voidValue)
      }
      case 'addEqual':
      case 'minusEqual': {
        const operand: number = Number(GameTestCall.scalarArgument(call, 0, 'BeFloat'))
        value.update(
          String(Math.fround(call.name === 'addEqual' ? current + operand : current - operand)),
        )
        return Option.some(GameTestValues.voidValue)
      }
      case 'round': {
        let rounded: number = Math.round(current)
        if (Math.abs(current % 1) === 0.5 && Math.abs(rounded % 2) === 1) rounded -= 1
        return Option.some(new GameTestScalar('BeFloat', String(Math.fround(rounded))))
      }
      case 'toLong': {
        const converted: bigint =
          Number.isFinite(current) && current >= -(2 ** 63) && current < 2 ** 63
            ? BigInt(Math.trunc(current))
            : -9223372036854775808n
        return Option.some(new GameTestScalar('BeLong', String(converted)))
      }
      case 'inside': {
        const left: number = Number(GameTestCall.scalarArgument(call, 0, 'BeFloat'))
        const right: number = Number(GameTestCall.scalarArgument(call, 1, 'BeFloat'))
        return Option.some(
          new GameTestScalar('BeBool', String(current >= left && current <= right)),
        )
      }
      default:
        return Option.map(
          Option.fromUndefinedOr(GameTestFloatCalls.unary.get(call.name)),
          (apply: (value: number) => number): GameTestValue =>
            new GameTestScalar('BeFloat', String(Math.fround(apply(current)))),
        )
    }
  }
}
