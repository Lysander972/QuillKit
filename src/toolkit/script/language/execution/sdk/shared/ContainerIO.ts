import { Option } from 'effect'
import { z } from 'zod'
import { GameTestObject } from '../../GameTestObjects.ts'
import {
  GameTestBytes,
  GameTestScalar,
  GameTestValues,
  type GameTestValue,
} from '../../GameTestValue.ts'
import { GameTestCall, type GameTestMemberCall } from './Call.ts'
import { GameTestSerialization } from './Serialization.ts'
import { GameTestCompression } from './Compression.ts'
import { GameTestTextInput } from './Text.ts'

export class GameTestContainerIO {
  private constructor() {}
  public static run(
    this: void,
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    switch (call.name) {
      case 'export': {
        const compressed: boolean = GameTestCall.scalarArgument(call, 0, 'BeBool') === 'true'
        const bytes: GameTestBytes = GameTestSerialization.encode(object, call)
        return Option.some(
          new GameTestScalar(
            'BeString',
            Buffer.from(
              compressed ? GameTestCompression.compress(bytes).bytes : bytes.bytes,
            ).toString('base64'),
          ),
        )
      }
      case 'import': {
        const text: string = GameTestCall.scalarArgument(call, 0, 'BeString')
        const compressed: boolean = GameTestCall.scalarArgument(call, 1, 'BeBool') === 'true'
        // Registry 的 Base64 解码允许空格、制表符和换行。
        const encoded: string = text
          .replaceAll(' ', '')
          .replaceAll('\t', '')
          .replaceAll('\r', '')
          .replaceAll('\n', '')
        if (!z.base64().safeParse(encoded).success) return call.fail('Base64 格式错误')
        const bytes: GameTestBytes = new GameTestBytes(Buffer.from(encoded, 'base64'))
        GameTestContainerIO.replace(
          object,
          GameTestSerialization.decode(
            compressed ? GameTestCompression.decompress(bytes, call) : bytes,
            call,
          ),
          call,
        )
        return Option.some(GameTestValues.voidValue)
      }
      case 'fromJson':
      case 'fromHJson': {
        const text: string = GameTestCall.scalarArgument(call, 0, 'BeString')
        const value: GameTestValue =
          text.length === 0
            ? new GameTestObject(object.type)
            : GameTestTextInput.parse(text, call.name === 'fromHJson', call)
        GameTestContainerIO.replace(object, value, call)
        return Option.some(GameTestValues.voidValue)
      }
      case 'count': {
        return Option.some(new GameTestScalar('BeFloat', String(object.fields.size)))
      }
      case 'clear': {
        if (object.type === 'BeStruct') return Option.none()
        object.fields.clear()
        return Option.some(GameTestValues.voidValue)
      }
      default:
        return Option.none()
    }
  }
  public static replace(
    target: GameTestObject,
    value: GameTestValue,
    call: GameTestMemberCall,
  ): void {
    if (!(value instanceof GameTestObject) || value.type !== target.type)
      return call.fail('导入内容需要 ' + target.type)
    target.fields.clear()
    for (const [name, field] of value.fields) target.fields.set(name, field)
  }
}
