import { Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import { Failure } from '../../../../../foundation/failures/Failure.ts'
import { HjsonDocument, HjsonNumber } from '../../../../../foundation/hjson/HjsonDocument.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import {
  GameTestCurve,
  GameTestScalar,
  GameTestValues,
  GameTestVector3,
  type GameTestValue,
  type CurvePoint,
} from '../../GameTestValue.ts'
import { FloatText } from '../../../../../canvas/FloatText.ts'
import { GameTestColorCalls } from '../VarFunc/Color.ts'
import type { GameTestMemberCall } from './Call.ts'

/** SDK 文本边界的数字类型与容器转换。 */
interface JsonReviverContext {
  readonly source: string
}

export class GameTestTextInput {
  private constructor() {}
  /** @external-input-exempt JSON reviver 接收原生解析值，在返回给父节点前转为脚本测试值。 */
  public static parse(text: string, hjson: boolean, call: GameTestMemberCall): GameTestValue {
    if (hjson) return GameTestTextInput.fromHjson(HjsonDocument.parse(text), call)
    const result: GameTestValue = GameTestTextInput.parsedValue.parse(
      JSON.parse(
        text,
        (_key: string, value: unknown, ...contexts: JsonReviverContext[]): GameTestValue => {
          if (typeof value === 'number')
            return GameTestTextInput.jsonNumber(
              value,
              Option.getOrThrow(Option.fromUndefinedOr(contexts.at(0))).source,
              call,
            )
          if (typeof value === 'string') return new GameTestScalar('BeString', value)
          if (typeof value === 'boolean') return new GameTestScalar('BeBool', String(value))
          if (value === null) return new GameTestObject('BeDict')
          const object: GameTestObject = new GameTestObject(
            Array.isArray(value) ? 'BeList' : 'BeDict',
          )
          if (typeof value !== 'object') return call.fail('JSON 内容类型无效')
          if (Array.isArray(value)) {
            const items: GameTestValue[] = z.array(GameTestTextInput.parsedValue).parse(value)
            for (const [index, field] of items.entries()) object.fields.set(String(index), field)
          } else {
            const fields: Record<string, GameTestValue> = GameTestTextInput.jsonFields.parse(value)
            for (const [name, field] of EffectRecord.toEntries(fields))
              object.fields.set(name, field)
          }
          return object
        },
      ),
    )
    return result
  }

  private static jsonNumber(
    value: number,
    source: string,
    call: GameTestMemberCall,
  ): GameTestValue {
    if (source.includes('.') || source.includes('e') || source.includes('E'))
      return new GameTestScalar('BeFloat', String(Math.fround(value)))
    const integer: bigint = BigInt(source)
    if (BigInt.asIntN(64, integer) !== integer) return call.fail('JSON 整数超出 Long 范围')
    return new GameTestScalar('BeLong', String(integer))
  }

  private static readonly parsedValue: z.ZodType<GameTestValue> = z.union([
    z.instanceof(GameTestScalar),
    z.instanceof(GameTestObject),
  ])

  private static readonly jsonFields: z.ZodType<Record<string, GameTestValue>> = z.record(
    z.string(),
    GameTestTextInput.parsedValue,
  )

  private static fromHjson(
    value: z.output<z.ZodJSONSchema>,
    call: GameTestMemberCall,
  ): GameTestValue {
    if (typeof value === 'string') return new GameTestScalar('BeString', value)
    if (typeof value === 'boolean') return new GameTestScalar('BeBool', String(value))
    if (typeof value === 'number') return new GameTestScalar('BeFloat', String(Math.fround(value)))
    if (value === null) return call.fail('HJson 不支持空值')
    const object: GameTestObject = new GameTestObject(Array.isArray(value) ? 'BeList' : 'BeDict')
    if (Array.isArray(value)) {
      for (const [index, field] of value.entries())
        object.fields.set(String(index), GameTestTextInput.fromHjson(field, call))
    } else {
      for (const [name, field] of HjsonDocument.object.parse(value))
        object.fields.set(name, GameTestTextInput.fromHjson(field, call))
    }
    return object
  }
}

export class GameTestText {
  private constructor() {}

  // jscpd:ignore-start — 各 SDK 类型的详情显示名为独立数据。
  private static readonly typeNames: ReadonlyMap<string, string> = new Map([
    ['BeFloat', '小数'],
    ['BeLong', '整数'],
    ['BeString', '文字'],
    ['BeBool', '布尔值'],
    ['BeDatetime', '日期'],
    ['BeVector3', '向量'],
    ['BeColor', '颜色'],
    ['BeCurve', '曲线'],
  ])
  // jscpd:ignore-end

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  public static json(value: GameTestValue, call: GameTestMemberCall, depth: number = 0): string {
    if (depth > 40) return call.fail('JSON 嵌套超过 40 层')
    if (value instanceof GameTestObject) {
      const fields: string[] = [...value.fields].map(
        /**
         * @anchor game-test-float-execution
         * @throws {Failure<string, object>} 浮点无法按位往返。
         */
        ([name, field]: [string, GameTestValue]): string =>
          (value.type === 'BeList' ? '' : JSON.stringify(name) + ':') +
          GameTestText.json(field, call, depth + 1),
      )
      return value.type === 'BeList' ? '[' + fields.join(',') + ']' : '{' + fields.join(',') + '}'
    }
    if (value instanceof GameTestScalar) {
      if (value.type === 'BeLong') return value.data
      if (value.type === 'BeFloat') return GameTestText.jsonFloat(Number(value.data))
      if (value.type === 'BeBool') return value.data
      return JSON.stringify(GameTestText.display(value))
    }
    return JSON.stringify(GameTestText.display(value))
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  private static jsonFloat(value: number): string {
    if (!Number.isFinite(value)) return '0'
    const nearest: number = Math.round(value)
    if (
      Math.abs(value) < Math.fround(1e15) &&
      Math.abs(value - nearest) <
        Math.max(0.000001 * Math.max(Math.abs(value), Math.abs(nearest)), 8 * 1.401298464324817e-45)
    )
      return String(Math.trunc(value))
    return FloatText.format(value)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  public static hjson(value: GameTestValue, call: GameTestMemberCall): string {
    return HjsonDocument.stringify(GameTestText.hjsonValue(value, call, 0))
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  private static hjsonValue(
    value: GameTestValue,
    call: GameTestMemberCall,
    depth: number,
  ): Parameters<typeof HjsonDocument.stringify>[0] {
    if (depth > 40) return call.fail('HJson 嵌套超过 40 层')
    if (value instanceof GameTestObject) {
      const entries: [string, Parameters<typeof HjsonDocument.stringify>[0]][] = [
        ...value.fields,
      ].map(
        /**
         * @anchor game-test-float-execution
         * @throws {Failure<string, object>} 浮点无法按位往返。
         */
        ([name, field]: [string, GameTestValue]): [
          string,
          Parameters<typeof HjsonDocument.stringify>[0],
        ] => [name, GameTestText.hjsonValue(field, call, depth + 1)],
      )
      return value.type === 'BeList'
        ? entries.map(
            (
              entry: [string, Parameters<typeof HjsonDocument.stringify>[0]],
            ): Parameters<typeof HjsonDocument.stringify>[0] => entry[1],
          )
        : Object.fromEntries(entries)
    }
    if (value instanceof GameTestScalar && ['BeFloat', 'BeLong'].includes(value.type))
      return new HjsonNumber(value.data)
    if (value instanceof GameTestScalar && value.type === 'BeBool') return value.data === 'true'
    return GameTestText.display(value)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  public static display(this: void, value: GameTestValue): string {
    if (value instanceof GameTestObject) return GameTestText.containerDisplay(value)
    if (value instanceof GameTestScalar) return GameTestText.scalarDisplay(value)
    if (value instanceof GameTestCurve)
      return value.points
        .map(
          /**
           * @anchor game-test-float-execution
           * @throws {Failure<string, object>} 浮点无法按位往返。
           */
          (point: CurvePoint): string =>
            FloatText.format(point.time) + ',' + FloatText.format(point.value),
        )
        .join(';')
    if (value instanceof GameTestVector3)
      return (
        '(' + value.values.map((component: number): string => component.toFixed(1)).join(', ') + ')'
      )
    return GameTestValues.format(value)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  private static containerDisplay(value: GameTestObject): string {
    if (value.type === 'BeDict')
      return value.fields.size === 0 ? '空字典' : '字典元素数:' + String(value.fields.size)
    if (value.type === 'BeList') {
      if (value.fields.size === 0) return '空列表'
      if (value.fields.size > 5) return '列表元素数:' + String(value.fields.size)
      return '列表{' + [...value.fields.values()].map(GameTestText.display).join(',') + '}'
    }
    if (value.type === 'BeStruct') return '结构成员数:' + String(value.fields.size)
    return GameTestValues.format(value)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  private static scalarDisplay(value: GameTestScalar): string {
    switch (value.type) {
      case 'BeBool':
        return value.data === 'true' ? 'True' : 'False'
      case 'BeDatetime':
        return value.data.slice(0, 19).replaceAll('-', '/').replace('T', ' ')
      case 'BeFloat': {
        const number: number = Number(value.data)
        return Number.isFinite(number) ? FloatText.format(number) : value.data
      }
      case 'BeColor':
        return (
          'RGBA(' +
          GameTestColorCalls.parseColor(value.data)
            .map((channel: number): string => channel.toFixed(3))
            .join(', ') +
          ')'
        )
      default:
        return value.data
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-detail-depth", { depth: number; }>} 详情嵌套超过 100 层。
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  public static detail(value: GameTestValue, prefix: string = '', depth: number = 0): string {
    if (depth > 100) throw new Failure('game-test-detail-depth', '详情嵌套超过 100 层', { depth })
    if (value instanceof GameTestObject && value.type === 'BeStruct')
      return GameTestText.structDetail(value, prefix, depth)
    if (value instanceof GameTestObject && ['BeList', 'BeDict'].includes(value.type)) {
      const list: boolean = value.type === 'BeList'
      const name: string = list ? '列表' : '字典'
      if (value.fields.size === 0) return '空' + name + ' '
      const indent: string = prefix + '   '
      const fields: string = [...value.fields]
        .map(
          /**
           * @anchor game-test-float-execution
           * @throws {Failure<"game-test-detail-depth", { depth: number; }>} 详情嵌套超过 100 层。
           * @throws {Failure<string, object>} 浮点无法按位往返。
           */
          ([key, field]: [string, GameTestValue]): string =>
            indent +
            key +
            (list ? ' : ' : ' = ') +
            GameTestText.detail(field, indent, depth + 1) +
            '\n',
        )
        .join('')
      return (
        name +
        '  元素' +
        (list ? '' : ' ') +
        String(value.fields.size) +
        '\n' +
        prefix +
        (list ? '[\n' : '{\n') +
        fields +
        prefix +
        (list ? ']' : '}')
      )
    }
    return GameTestText.typeName(value.type) + ' ' + GameTestText.display(value)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-detail-depth", { depth: number; }>} 详情嵌套超过 100 层。
   * @throws {Failure<string, object>} 浮点无法按位往返。
   */
  private static structDetail(value: GameTestObject, prefix: string, depth: number): string {
    const heading: string = '结构  元素 ' + String(value.fields.size)
    if (value.fields.size === 0) return heading
    const indent: string = prefix + '___'
    const fields: string = [...value.fields]
      .map(
        /**
         * @anchor game-test-float-execution
         * @throws {Failure<"game-test-detail-depth", { depth: number; }>} 详情嵌套超过 100 层。
         * @throws {Failure<string, object>} 浮点无法按位往返。
         */
        ([name, field]: [string, GameTestValue]): string =>
          indent +
          GameTestText.typeName(field.type) +
          ' ' +
          name +
          ' = ' +
          GameTestText.detail(field, indent, depth + 1) +
          '\n',
      )
      .join('')
    return heading + '\n' + prefix + '{\n' + fields + prefix + '}'
  }

  public static typeName(type: string): string {
    return Option.getOrElse(Option.fromUndefinedOr(GameTestText.typeNames.get(type)), (): string =>
      type.slice(2),
    )
  }
}
