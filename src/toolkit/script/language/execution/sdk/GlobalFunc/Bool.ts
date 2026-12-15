import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestScalar, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestGlobalBoolCalls {
  private constructor() {}

  public static run(
    this: void,
    name: string,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const values: readonly boolean[] = call.arguments.map(
      (_value: GameTestValue, index: number): boolean =>
        GameTestCall.scalarArgument(call, index, 'BeBool') === 'true',
    )
    let result: boolean
    switch (name) {
      case 'not':
        result = GameTestCall.scalarArgument(call, 0, 'BeBool') !== 'true'
        break
      case 'equal':
        result = values[0] === values[1]
        break
      case 'xor':
        result = values[0] !== values[1]
        break
      case 'and':
        result = values.every(Boolean)
        break
      case 'or':
        result = values.some(Boolean)
        break
      default:
        return Option.none()
    }
    return Option.some(new GameTestScalar('BeBool', String(result)))
  }
}
