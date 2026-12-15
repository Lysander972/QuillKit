import { Option } from 'effect'
import uppercase from '@unicode/unicode-17.0.0/Simple_Case_Mapping/Uppercase/code-points.mjs'
import lowercase from '@unicode/unicode-17.0.0/Simple_Case_Mapping/Lowercase/code-points.mjs'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestScalar, GameTestValues, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestStringCalls {
  private constructor() {}

  private static readonly invariant: Intl.Collator = new Intl.Collator('und', {
    usage: 'search',
    sensitivity: 'variant',
  })
  private static readonly invariantIgnoreCase: Intl.Collator = new Intl.Collator('und', {
    usage: 'search',
    sensitivity: 'accent',
  })

  public static run(
    this: void,
    value: GameTestScalar,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const text: string = value.data
    switch (call.name) {
      case 'set': {
        value.update(GameTestCall.scalarArgument(call, 0, 'BeString'))
        return Option.some(GameTestValues.voidValue)
      }
      case 'length': {
        return Option.some(new GameTestScalar('BeFloat', String(text.length)))
      }
      case 'toFloat': {
        return Option.some(
          new GameTestScalar(
            'BeFloat',
            String(Option.getOrElse(GameTestStringCalls.parseFloat(text), (): number => 0)),
          ),
        )
      }
      case 'toLong': {
        return Option.some(
          new GameTestScalar('BeLong', String(GameTestStringCalls.parseLong(text))),
        )
      }
      case 'split':
        return GameTestStringCalls.split(text, call)
      case 'getChar': {
        const index: number = Math.trunc(Number(GameTestCall.scalarArgument(call, 0, 'BeFloat')))
        if (!Number.isInteger(index) || index < 0 || index >= text.length)
          return call.fail('String 字符序号超出范围')
        return Option.some(new GameTestScalar('BeString', text.charAt(index)))
      }
      case 'substring':
        return GameTestStringCalls.substring(text, call)
      case 'find': {
        const needle: string = GameTestCall.scalarArgument(call, 0, 'BeString')
        const reverse: boolean = GameTestCall.scalarArgument(call, 1, 'BeBool') === 'true'
        return Option.some(
          new GameTestScalar(
            'BeFloat',
            String(reverse ? text.lastIndexOf(needle) : text.indexOf(needle)),
          ),
        )
      }
      case 'contain':
        return GameTestStringCalls.contains(text, call)
      case 'replace': {
        const from: string = GameTestCall.scalarArgument(call, 0, 'BeString')
        const to: string = GameTestCall.scalarArgument(call, 1, 'BeString')
        if (from.length === 0) return call.fail('String 被替换文本为空')
        return Option.some(
          new GameTestScalar(
            'BeString',
            text.replaceAll(from, (): string => to),
          ),
        )
      }
      case 'ToUpper':
      case 'ToLower': {
        return Option.some(
          new GameTestScalar('BeString', GameTestStringCalls.changeCase(text, call.name)),
        )
      }
      case 'toAsc': {
        const code: number = text.length === 0 ? 0 : Number(text.slice(0, 1).codePointAt(0))
        return Option.some(new GameTestScalar('BeLong', String(code)))
      }
      case 'equal': {
        return Option.some(
          new GameTestScalar(
            'BeBool',
            String(text === GameTestCall.scalarArgument(call, 0, 'BeString')),
          ),
        )
      }
      default:
        return Option.none()
    }
  }

  /** @format-exempt sdk-scalar-number */
  public static parseFloat(text: string): Option.Option<number> {
    // eslint-disable-next-line no-restricted-properties -- 数字文本允许首尾空白。
    const normalized: string = text.trim().replaceAll(',', '')
    if (normalized === 'NaN') return Option.some(Number.NaN)
    if (normalized === 'Infinity' || normalized === '+Infinity') return Option.some(Infinity)
    if (normalized === '-Infinity') return Option.some(-Infinity)
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u.test(normalized)
      ? Option.some(Math.fround(Number(normalized)))
      : Option.none()
  }

  /** @format-exempt sdk-scalar-number */
  public static parseLong(text: string): bigint {
    // eslint-disable-next-line no-restricted-properties -- 数字文本允许首尾空白。
    const normalized: string = text.trim()
    if (!/^[+-]?\d+$/u.test(normalized)) return 0n
    const value: bigint = BigInt(normalized)
    return BigInt.asIntN(64, value) === value ? value : 0n
  }

  /**
   * @fallback Unicode 简单大小写表未列出的码点按原字符保留。
   * @not-escape Unicode 简单大小写映射产生输出码点。
   */
  private static changeCase(text: string, name: string): string {
    const mapping: ReadonlyMap<number, number> = name === 'ToUpper' ? uppercase : lowercase
    return Array.from(text, (character: string): string => {
      const point: number = Option.getOrThrow(Option.fromUndefinedOr(character.codePointAt(0)))
      return String.fromCodePoint(
        Option.getOrElse(Option.fromUndefinedOr(mapping.get(point)), (): number => point),
      )
    }).join('')
  }
  private static split(text: string, call: GameTestMemberCall): Option.Option<GameTestValue> {
    const input: string = GameTestCall.scalarArgument(call, 0, 'BeString')
    const separator: string = input === '\\n' ? '\n' : input
    if (separator.length !== 1) return call.fail('String 分隔符必须是单个字符')
    if (text.length === 0) return call.fail('String 文字为空')
    const list: GameTestObject = new GameTestObject('BeList')
    for (const [index, part] of text.split(separator).entries())
      list.fields.set(String(index), new GameTestScalar('BeString', part))
    return Option.some(list)
  }
  private static substring(text: string, call: GameTestMemberCall): Option.Option<GameTestValue> {
    const start: number = Math.trunc(Number(GameTestCall.scalarArgument(call, 0, 'BeFloat')))
    const count: number = Math.trunc(Number(GameTestCall.scalarArgument(call, 1, 'BeFloat')))
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(count) ||
      start < 0 ||
      count < 1 ||
      start + count > text.length
    )
      return call.fail('String 子串范围无效')
    return Option.some(new GameTestScalar('BeString', text.slice(start, start + count)))
  }
  private static contains(text: string, call: GameTestMemberCall): Option.Option<GameTestValue> {
    const needle: string = GameTestCall.scalarArgument(call, 0, 'BeString')
    const insensitive: boolean = GameTestCall.scalarArgument(call, 1, 'BeBool') === 'true'
    const collator: Intl.Collator = insensitive
      ? GameTestStringCalls.invariantIgnoreCase
      : GameTestStringCalls.invariant
    for (let start: number = 0; start <= text.length; start += 1)
      for (let end: number = start; end <= text.length; end += 1)
        if (collator.compare(text.slice(start, end), needle) === 0)
          return Option.some(new GameTestScalar('BeBool', 'true'))
    return Option.some(new GameTestScalar('BeBool', 'false'))
  }
}
