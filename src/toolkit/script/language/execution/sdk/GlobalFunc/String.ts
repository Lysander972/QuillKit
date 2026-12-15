import { Record as EffectRecord } from 'effect'
import { createHash } from 'node:crypto'
import { Option } from 'effect'
import { z } from 'zod'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestScalar, GameTestValues, type GameTestValue } from '../../GameTestValue.ts'
import { GameTestColorCalls } from '../VarFunc/Color.ts'
import { GameTestText } from '../shared/Text.ts'

export class GameTestGlobalStringCalls {
  private constructor() {}

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 参数类型、浮点显示或平台调用失败。
   */
  public static run(
    this: void,
    name: string,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (name === 'add' || name === 'add1' || name === 'add2' || name === 'add3')
      return Option.some(
        new GameTestScalar(
          'BeString',
          call.arguments
            .map(
              /**
               * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 浮点无法按位往返。
               */
              (value: GameTestValue): string => GameTestGlobalStringCalls.formatValue(value),
            )
            .join(''),
        ),
      )
    if (name === 'equal' || name === 'notEqual') {
      const left: string = GameTestCall.scalarArgument(call, 0, 'BeString')
      const equal: boolean = left === GameTestCall.scalarArgument(call, 1, 'BeString')
      return Option.some(new GameTestScalar('BeBool', String(name === 'equal' ? equal : !equal)))
    }
    if (name.startsWith('Format'))
      return Option.some(
        GameTestGlobalStringCalls.format(GameTestCall.scalarArgument(call, 0, 'BeString'), call),
      )
    if (name === 'AddColor') {
      const color: [number, number, number, number] = GameTestColorCalls.parseColor(
        GameTestCall.scalarArgument(call, 1, 'BeColor'),
      )
      const hex: string = color
        .slice(0, 3)
        .map((channel: number): string => {
          const digits: string = Math.trunc(Math.fround(channel * 255)).toString(16)
          // eslint-disable-next-line no-restricted-properties -- Registry 的 RGB 色码使用大写十六进制。
          return digits.toUpperCase().padStart(2, '0')
        })
        .join('')
      return Option.some(
        new GameTestScalar(
          'BeString',
          '<color=#' +
            hex +
            '>' +
            GameTestGlobalStringCalls.formatValue(GameTestCall.argument(call, 0)) +
            '</color>',
        ),
      )
    }
    if (name === 'join') {
      const list: GameTestValue = GameTestCall.argument(call, 0)
      if (!(list instanceof GameTestObject) || list.type !== 'BeList')
        return call.fail('string.join 需要 List')
      const separator: string = GameTestCall.scalarArgument(call, 1, 'BeString')
      return Option.some(
        new GameTestScalar(
          'BeString',
          [...list.fields.values()]
            .map(
              /**
               * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 浮点无法按位往返。
               */
              (value: GameTestValue): string => GameTestText.display(value),
            )
            .join(separator),
        ),
      )
    }
    if (name === 'md5') return Option.some(GameTestGlobalStringCalls.md5(call))
    return GameTestGlobalStringCalls.platform(name, call)
  }

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 参数类型或平台调用失败。
   */
  private static platform(name: string, call: GameTestMemberCall): Option.Option<GameTestValue> {
    if (name === 'popNotify') {
      call.platform.notify(
        GameTestGlobalStringCalls.formatValue(GameTestCall.argument(call, 0)),
        GameTestCall.floatArgument(call, 1),
      )
      return Option.some(GameTestValues.voidValue)
    }
    if (name === 'translate') {
      const key: string = GameTestCall.scalarArgument(call, 0, 'BeString')
      if (key.length === 0) return call.fail('翻译内容为空')
      if (key.length > 256) return call.fail('翻译长度超过限制256')
      return Option.some(
        new GameTestScalar(
          'BeString',
          Option.getOrElse(call.platform.translation(key), (): never =>
            call.fail('当前语言表没有该条目: ' + key),
          ),
        ),
      )
    }
    if (name === 'dirtyReplace') return Option.some(GameTestGlobalStringCalls.dirtyReplace(call))
    return Option.none()
  }

  private static dirtyReplace(call: GameTestMemberCall): GameTestScalar {
    const text: string = GameTestCall.scalarArgument(call, 0, 'BeString')
    if (text.length === 0) return new GameTestScalar('BeString', text)
    const response: string = Option.getOrElse(call.platform.dirtyWordResponse(text), (): never =>
      call.fail('dirtyWordResponses 缺少当前文本的平台过滤响应'),
    )
    if (response.length <= 2) return new GameTestScalar('BeString', text)
    const ranges: string[] = z
      .record(z.string(), z.json())
      .transform((response: Record<string, z.output<z.ZodJSONSchema>>): string[] =>
        EffectRecord.keys(response),
      )
      .parse(JSON.parse(response))
    const characters: string[] = text.split('')
    for (const range of ranges) {
      const bounds: number[] = range.split(':').map(Number)
      const parsed: z.ZodSafeParseResult<[number, number]> = z
        .tuple([
          z
            .number()
            .int()
            .min(0)
            .max(text.length - 1),
          z
            .number()
            .int()
            .min(0)
            .max(text.length - 1),
        ])
        .safeParse(bounds)
      if (!parsed.success || parsed.data[0] > parsed.data[1])
        return call.fail('脏词过滤响应区间无效')
      characters.fill('*', parsed.data[0], parsed.data[1] + 1)
    }
    return new GameTestScalar('BeString', characters.join(''))
  }

  private static format(template: string, call: GameTestMemberCall): GameTestScalar {
    let text: string = template
    for (const [index, value] of call.arguments.slice(1).entries()) {
      text = text.replaceAll(
        '%' + String(index + 1),
        /**
         * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 浮点无法按位往返。
         */
        (): string => GameTestGlobalStringCalls.formatValue(value),
      )
    }
    return new GameTestScalar('BeString', text)
  }

  private static md5(call: GameTestMemberCall): GameTestScalar {
    return new GameTestScalar(
      'BeString',
      createHash('md5')
        .update(GameTestCall.scalarArgument(call, 0, 'BeString'), 'utf8')
        .digest('hex'),
    )
  }

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 浮点无法按位往返。
   */
  private static formatValue(value: GameTestValue): string {
    return value instanceof GameTestScalar && value.type === 'BeString'
      ? value.data
      : GameTestText.display(value)
  }
}
