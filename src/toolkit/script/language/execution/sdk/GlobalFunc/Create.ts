import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestValues, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestGlobalCreateCalls {
  private constructor() {}

  public static run(
    this: void,
    name: string,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (name === 'listN') {
      const list: GameTestObject = new GameTestObject('BeList')
      for (const [index, item] of call.arguments.entries())
        list.fields.set(String(index), GameTestValues.copyValue(item))
      return Option.some(list)
    }
    if (name === 'dict') return Option.some(new GameTestObject('BeDict'))
    if (name === 'struct') return Option.some(new GameTestObject('BeStruct'))
    const value: GameTestValue = GameTestCall.argument(call, 0)
    return Option.some(GameTestValues.copyValue(value))
  }
}
