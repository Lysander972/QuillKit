import type {} from '../../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { GameTestContainers } from '../shared/Containers.ts'
import { GameTestText } from '../shared/Text.ts'
import type { GameTestMemberCall } from '../shared/Call.ts'
import type { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestScalar, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestStructCalls {
  private constructor() {}

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 结构详情或浮点显示失败。
   */
  public static run(
    this: void,
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    switch (call.name) {
      case 'get':
        return Option.some(GameTestContainers.readKey(object, call))
      case 'set':
        return Option.some(GameTestContainers.put(object, call))
      case 'contains':
        return Option.some(
          new GameTestScalar('BeBool', String(object.fields.has(GameTestContainers.key(call)))),
        )
      case 'count':
        return Option.some(new GameTestScalar('BeFloat', String(object.fields.size)))
      case 'exist':
        return Option.some(new GameTestScalar('BeBool', String(object.fields.size > 0)))
      case 'ref':
        return Option.some(object)
      case 'members':
        return Option.some(
          new GameTestScalar(
            'BeString',
            '{\n' +
              [...object.fields]
                .map(
                  /**
                   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 浮点无法按位往返。
                   */
                  ([name, value]: [string, GameTestValue]): string =>
                    GameTestText.typeName(value.type) +
                    ' ' +
                    name +
                    '=' +
                    GameTestText.display(value) +
                    '\n',
                )
                .join('') +
              '}',
          ),
        )
      case 'detail':
        return Option.some(new GameTestScalar('BeString', GameTestText.detail(object)))
      default:
        return Option.none()
    }
  }
}
