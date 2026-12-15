import { Option } from 'effect'
import { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestValues, type GameTestValue } from '../../GameTestValue.ts'
import { GameTestCall, type GameTestMemberCall } from './Call.ts'

export class GameTestContainers {
  private constructor() {}

  public static put(object: GameTestObject, call: GameTestMemberCall): GameTestValue {
    const key: string = GameTestContainers.key(call)
    const value: GameTestValue = GameTestCall.argument(call, 1)
    const previous: Option.Option<GameTestValue> = Option.fromUndefinedOr(object.fields.get(key))
    if (Option.exists(previous, (entry: GameTestValue): boolean => entry.type !== value.type))
      return call.fail('容器成员的类型不能改变: ' + key)
    object.fields.set(key, GameTestValues.copyValue(value))
    return GameTestValues.voidValue
  }

  public static readKey(object: GameTestObject, call: GameTestMemberCall): GameTestValue {
    const key: string = GameTestContainers.key(call)
    const flag: string = GameTestCall.scalarArgument(call, 1, 'BeBool')
    if (object.type === 'BeStruct' && flag === 'false')
      return call.unsupported('Struct.get 仅支持复制成员，离线模拟不支持引用绑定')
    if (!object.fields.has(key) && object.type === 'BeDict' && flag === 'false')
      return GameTestContainers.defaultValue(GameTestContainers.resultType(call))
    return GameTestContainers.read(object, key, call)
  }

  public static read(object: GameTestObject, key: string, call: GameTestMemberCall): GameTestValue {
    const type: string = GameTestContainers.resultType(call)
    const value: Option.Option<GameTestValue> = Option.fromUndefinedOr(object.fields.get(key))
    if (Option.isNone(value)) return call.fail('容器中没有该成员: ' + key)
    if (!GameTestValues.compatibleType(type, value.value.type))
      return call.fail('容器成员类型与读取类型不匹配: ' + key)
    return GameTestValues.copyValue(value.value)
  }

  public static resultType(call: GameTestMemberCall): string {
    return Option.getOrElse(call.returnType, (): string => call.fail('容器读取需要指定结果类型'))
  }

  public static defaultValue(type: string): GameTestValue {
    if (type === 'BeList' || type === 'BeDict' || type === 'BeStruct')
      return new GameTestObject(type)
    return GameTestValues.defaultValue(type)
  }

  public static key(call: GameTestMemberCall): string {
    return GameTestCall.scalarArgument(call, 0, 'BeString')
  }
}
