import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestVector3, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestCreatVariableCalls {
  private constructor() {}

  public static run(
    this: void,
    name: string,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (name !== 'Vector3') return Option.none()
    return Option.some(new GameTestVector3(GameTestCall.floatArguments(call)))
  }
}
