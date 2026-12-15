import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestScalar, GameTestValues, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestUICalls {
  private constructor() {}

  public static run(
    this: void,
    value: GameTestValue,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (call.name === 'exist' && call.arguments.length === 0)
      return Option.some(new GameTestScalar('BeBool', String(value instanceof GameTestObject)))
    if (!(value instanceof GameTestObject)) return Option.none()
    if (call.arguments.length === 0) return GameTestUICalls.uiRead(value, call.name)
    if (call.arguments.length !== 1) return Option.none()
    const field: Option.Option<string> = GameTestUICalls.uiField(value.type, call.name)
    if (Option.isNone(field)) return Option.none()
    const type: string =
      field.value === 'color' ? 'BeColor' : field.value === 'text' ? 'BeString' : 'BeBool'
    const payload: string = GameTestCall.scalarArgument(call, 0, type)
    value.fields.set(field.value, new GameTestScalar(type, payload))
    return Option.some(GameTestValues.voidValue)
  }

  private static uiRead(value: GameTestObject, name: string): Option.Option<GameTestValue> {
    if (name === 'isActive')
      return Option.some(
        Option.getOrElse(
          Option.fromUndefinedOr(value.fields.get('active')),
          (): GameTestValue => new GameTestScalar('BeBool', 'true'),
        ),
      )
    if (name === 'getText' && value.type === 'BeUIInput')
      return Option.some(
        Option.getOrElse(
          Option.fromUndefinedOr(value.fields.get('text')),
          (): GameTestValue => new GameTestScalar('BeString', ''),
        ),
      )
    return Option.none()
  }

  private static uiField(type: string, method: string): Option.Option<string> {
    if (method === 'active') return Option.some('active')
    if (method === 'setColor') return Option.some('color')
    if (method === 'enabelButton' && type === 'BeUIButton') return Option.some('enabled')
    if (method === 'text' && (type === 'BeUIButton' || type === 'BeUILabel'))
      return Option.some('text')
    if (method === 'setText' && type === 'BeUIInput') return Option.some('text')
    return Option.none()
  }
}
