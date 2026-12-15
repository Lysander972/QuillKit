import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import {
  GameTestCurve,
  GameTestScalar,
  GameTestValues,
  GameTestVector3,
  type GameTestValue,
} from '../../GameTestValue.ts'

export class GameTestCurveCalls {
  private constructor() {}

  public static run(
    this: void,
    value: GameTestCurve,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (call.name === 'evaluate')
      return Option.some(
        new GameTestScalar(
          'BeFloat',
          String(value.evaluate(Number(GameTestCall.scalarArgument(call, 0, 'BeFloat')))),
        ),
      )
    if (call.name === 'setValue') {
      const time: number = Number(GameTestCall.scalarArgument(call, 0, 'BeFloat'))
      const point: number = Number(GameTestCall.scalarArgument(call, 1, 'BeFloat'))
      value.setValue(time, point)
      return Option.some(GameTestValues.voidValue)
    }
    if (call.name === 'points') {
      const list: GameTestObject = new GameTestObject('BeList')
      for (const point of value.points) {
        list.fields.set(String(list.fields.size), new GameTestVector3([point.time, point.value, 0]))
      }
      return Option.some(list)
    }
    return Option.none()
  }
}
