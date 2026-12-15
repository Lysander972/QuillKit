import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestScalar, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestGlobalMathCalls {
  private constructor() {}

  public static run(
    this: void,
    name: string,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (name !== 'rand') return Option.none()
    const left: number = GameTestCall.floatArgument(call, 0)
    const right: number = GameTestCall.floatArgument(call, 1)
    const minimum: number = Math.min(left, right)
    const maximum: number = Math.max(left, right)
    const result: number = Math.fround(minimum + Math.random() * (maximum - minimum))
    return Option.some(new GameTestScalar('BeFloat', String(result)))
  }
}
