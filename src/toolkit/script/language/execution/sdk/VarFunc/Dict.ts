import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestContainers } from '../shared/Containers.ts'
import { GameTestContainerIO } from '../shared/ContainerIO.ts'
import { GameTestCompression } from '../shared/Compression.ts'
import { GameTestSerialization } from '../shared/Serialization.ts'
import { GameTestText } from '../shared/Text.ts'
import { GameTestObject, GameTestObjects } from '../../GameTestObjects.ts'
import {
  GameTestBytes,
  GameTestScalar,
  GameTestValues,
  type GameTestValue,
} from '../../GameTestValue.ts'

export class GameTestDictCalls {
  private constructor() {}

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 容器克隆、详情或序列化失败。
   */
  public static run(
    this: void,
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    switch (call.name) {
      case 'compressBytes': {
        return Option.some(
          new GameTestScalar(
            'BeFloat',
            String(
              GameTestCompression.compress(GameTestSerialization.encode(object, call)).bytes.length,
            ),
          ),
        )
      }
      case 'Fun_toJson':
      case 'toHJson': {
        return Option.some(
          new GameTestScalar(
            'BeString',
            call.name === 'Fun_toJson'
              ? GameTestText.json(object, call)
              : GameTestText.hjson(object, call),
          ),
        )
      }
      case 'detail': {
        return Option.some(new GameTestScalar('BeString', GameTestText.detail(object)))
      }
      case 'toFile': {
        const name: string = GameTestCall.scalarArgument(call, 0, 'BeString')
        call.files.write(
          name,
          GameTestCompression.compress(GameTestSerialization.encode(object, call)),
          true,
        )
        return Option.some(GameTestValues.voidValue)
      }
      case 'fromFile': {
        const name: string = GameTestCall.scalarArgument(call, 0, 'BeString')
        GameTestCall.scalarArgument(call, 1, 'BeBool')
        const bytes: GameTestBytes = call.readFile(name)
        const unpacked: GameTestBytes = GameTestCompression.decompress(bytes, call)
        GameTestContainerIO.replace(object, GameTestSerialization.decode(unpacked, call), call)
        return Option.some(GameTestValues.voidValue)
      }
      case 'contains': {
        return Option.some(
          new GameTestScalar('BeBool', String(object.fields.has(GameTestContainers.key(call)))),
        )
      }
      case 'insert': {
        return Option.some(GameTestContainers.put(object, call))
      }
      case 'ref': {
        return Option.some(object)
      }
      case 'clone': {
        return Option.some(GameTestObjects.clone(object))
      }
      case 'names': {
        const list: GameTestObject = new GameTestObject('BeList')
        for (const [index, name] of [...object.fields.keys()].entries())
          list.fields.set(String(index), new GameTestScalar('BeString', name))
        return Option.some(list)
      }
      case 'types': {
        const key: string = GameTestContainers.key(call)
        const value: Option.Option<GameTestValue> = Option.fromUndefinedOr(object.fields.get(key))
        return Option.some(
          new GameTestScalar(
            'BeString',
            Option.getOrElse(
              Option.map(value, (item: GameTestValue): string => item.type.slice(2)),
              (): string => '',
            ),
          ),
        )
      }
      case 'remove': {
        if (!object.fields.delete(GameTestContainers.key(call))) return call.fail('Dict 中没有该键')
        return Option.some(GameTestValues.voidValue)
      }
      case 'read': {
        return Option.some(GameTestContainers.readKey(object, call))
      }
      default:
        return GameTestContainerIO.run(object, call)
    }
  }
}
