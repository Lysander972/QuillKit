import type {} from '../../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { randomInt } from 'node:crypto'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestContainers } from '../shared/Containers.ts'
import { GameTestContainerIO } from '../shared/ContainerIO.ts'
import { GameTestColorCalls } from './Color.ts'
import { GameTestStringCalls } from './String.ts'
import { GameTestText } from '../shared/Text.ts'
import { GameTestObject, GameTestObjects } from '../../GameTestObjects.ts'
import {
  GameTestScalar,
  GameTestValues,
  GameTestVector3,
  type GameTestValue,
} from '../../GameTestValue.ts'

export class GameTestListCalls {
  private constructor() {}

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 列表克隆、详情或浮点显示失败。
   */
  public static run(
    this: void,
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    switch (call.name) {
      case 'add': {
        for (const value of call.arguments)
          object.fields.set(String(object.fields.size), GameTestValues.copyValue(value))
        return Option.some(GameTestValues.voidValue)
      }
      case 'ref': {
        return Option.some(object)
      }
      case 'clone': {
        return Option.some(GameTestObjects.clone(object))
      }
      case 'detail': {
        return Option.some(new GameTestScalar('BeString', GameTestText.detail(object)))
      }
      case 'types': {
        const index: string = GameTestListCalls.index(object, call)
        return Option.some(
          new GameTestScalar(
            'BeString',
            GameTestListCalls.argumentAt(object, Number(index)).type.slice(2),
          ),
        )
      }
      case 'insert': {
        const index: number = GameTestListCalls.listIndex(call, 0, object.fields.size)
        const value: GameTestValue = GameTestCall.argument(call, 1)
        GameTestListCalls.splice(object, index, 0, [GameTestValues.copyValue(value)])
        return Option.some(GameTestValues.voidValue)
      }
      case 'insertList': {
        const index: number = GameTestListCalls.listIndex(call, 0, object.fields.size)
        const source: GameTestValue = GameTestCall.argument(call, 1)
        if (!(source instanceof GameTestObject) || source.type !== 'BeList')
          return call.fail('List.insertList 需要 List 参数')
        const values: GameTestValue[] = [...source.fields.values()]
        GameTestListCalls.splice(object, index, 0, values)
        return Option.some(GameTestValues.voidValue)
      }
      case 'insertMulti': {
        const count: number = Number(GameTestCall.scalarArgument(call, 1, 'BeFloat'))
        const value: GameTestValue = GameTestCall.argument(call, 0)
        for (let index: number = 0; index < count; index += 1)
          object.fields.set(String(object.fields.size), GameTestValues.copyValue(value))
        return Option.some(GameTestValues.voidValue)
      }
      case 'insertVecs':
      case 'inserFloats': {
        return GameTestListCalls.insertText(object, call)
      }
      case 'remove':
      case 'multipleRemove': {
        const index: number = GameTestListCalls.listIndex(call, 0, object.fields.size - 1)
        const count: number =
          call.name === 'remove'
            ? 1
            : Math.trunc(Number(GameTestCall.scalarArgument(call, 1, 'BeFloat')))
        if (count < 0 || index + count > object.fields.size)
          return call.fail('List.multipleRemove 范围无效')
        GameTestListCalls.splice(object, index, count, [])
        return Option.some(GameTestValues.voidValue)
      }
      case 'swap': {
        const left: number = GameTestListCalls.listIndex(call, 0, object.fields.size - 1)
        const right: number = GameTestListCalls.listIndex(call, 1, object.fields.size - 1)
        const leftValue: GameTestValue = GameTestListCalls.argumentAt(object, left)
        const rightValue: GameTestValue = GameTestListCalls.argumentAt(object, right)
        object.fields.set(String(left), rightValue)
        object.fields.set(String(right), leftValue)
        return Option.some(GameTestValues.voidValue)
      }
      case 'find': {
        const expected: GameTestValue = GameTestCall.argument(call, 0)
        const index: number = [...object.fields.values()].findIndex(
          (value: GameTestValue): boolean => GameTestListCalls.equal(value, expected, call),
        )
        return Option.some(new GameTestScalar('BeFloat', String(index)))
      }
      case 'find2': {
        return GameTestListCalls.findByMember(object, call)
      }
      case 'random': {
        return GameTestListCalls.shuffle(object)
      }
      case 'sortCustom': {
        return GameTestListCalls.sortCustom(object, call)
      }
      case 'reverse': {
        const values: GameTestValue[] = [...object.fields.values()].reverse()
        return GameTestListCalls.reindex(object, values)
      }
      case 'sort': {
        return GameTestListCalls.sort(object, call)
      }
      case 'sort2': {
        return GameTestListCalls.sortByMember(object, call)
      }
      case 'max':
      case 'min': {
        return GameTestListCalls.extreme(object, call)
      }
      case 'print': {
        return Option.some(
          new GameTestScalar(
            'BeString',
            [...object.fields.values()]
              .map(
                /**
                 * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 浮点无法按位往返。
                 */
                (value: GameTestValue): string => GameTestText.display(value) + ' ',
              )
              .join(''),
          ),
        )
      }
      case 'read': {
        return Option.some(
          GameTestContainers.read(object, GameTestListCalls.index(object, call), call),
        )
      }
      case 'replace': {
        const value: GameTestValue = GameTestCall.argument(call, 1)
        object.fields.set(GameTestListCalls.index(object, call), GameTestValues.copyValue(value))
        return Option.some(GameTestValues.voidValue)
      }
      default:
        return GameTestContainerIO.run(object, call)
    }
  }

  private static index(object: GameTestObject, call: GameTestMemberCall): string {
    return String(GameTestListCalls.listIndex(call, 0, object.fields.size - 1))
  }

  private static listIndex(call: GameTestMemberCall, argument: number, max: number): number {
    const index: number = Math.trunc(Number(GameTestCall.scalarArgument(call, argument, 'BeFloat')))
    if (!Number.isInteger(index) || index < 0 || index > max)
      return call.fail('List 下标超出范围: ' + String(index))
    return index
  }

  private static splice(
    object: GameTestObject,
    index: number,
    count: number,
    inserted: readonly GameTestValue[],
  ): void {
    const values: GameTestValue[] = [...object.fields.values()]
    values.splice(index, count, ...inserted)
    GameTestListCalls.reindex(object, values)
  }

  private static reindex(
    object: GameTestObject,
    values: readonly GameTestValue[],
  ): Option.Option<GameTestValue> {
    object.fields.clear()
    for (const [index, value] of values.entries()) object.fields.set(String(index), value)
    return Option.some(GameTestValues.voidValue)
  }

  private static argumentAt(object: GameTestObject, index: number): GameTestValue {
    return Option.getOrThrow(Option.fromUndefinedOr(object.fields.get(String(index))))
  }

  private static compare(
    left: GameTestValue,
    right: GameTestValue,
    call: GameTestMemberCall,
  ): number {
    if (left.type !== right.type) return call.fail('List 排序成员类型必须一致')
    if (!(left instanceof GameTestScalar) || !(right instanceof GameTestScalar))
      return call.fail('List 排序不支持类型: ' + left.type)
    switch (left.type) {
      case 'BeString':
        return Number(left.data > right.data) - Number(left.data < right.data)
      case 'BeLong': {
        const first: bigint = BigInt(left.data)
        const second: bigint = BigInt(right.data)
        return Number(first > second) - Number(first < second)
      }
      case 'BeFloat':
      case 'BeDatetime': {
        const leftNumber: number =
          left.type === 'BeDatetime' ? Date.parse(left.data) : Number(left.data)
        const rightNumber: number =
          right.type === 'BeDatetime' ? Date.parse(right.data) : Number(right.data)
        if (Number.isNaN(leftNumber)) return Number.isNaN(rightNumber) ? 0 : -1
        if (Number.isNaN(rightNumber)) return 1
        return Number(leftNumber > rightNumber) - Number(leftNumber < rightNumber)
      }
    }
    return call.fail('List 排序不支持类型: ' + left.type)
  }

  private static equal(
    left: GameTestValue,
    right: GameTestValue,
    call: GameTestMemberCall,
  ): boolean {
    if (left.type !== right.type) return false
    if (left instanceof GameTestObject && ['BeList', 'BeDict', 'BeStruct'].includes(left.type))
      return false
    if (left instanceof GameTestVector3 && right instanceof GameTestVector3)
      return left.values.every(
        (component: number, index: number): boolean =>
          Math.abs(component - Number(right.values[index])) < Math.fround(0.00001),
      )
    if (left instanceof GameTestScalar && right instanceof GameTestScalar) {
      if (left.type === 'BeFloat')
        return Math.abs(Number(left.data) - Number(right.data)) < Math.fround(0.00001)
      if (left.type === 'BeColor') {
        const first: readonly number[] = GameTestColorCalls.parseColor(left.data)
        const second: readonly number[] = GameTestColorCalls.parseColor(right.data)
        return first.every(
          (component: number, index: number): boolean =>
            Math.abs(component - Number(second[index])) < Math.fround(0.00001),
        )
      }
      return left.data === right.data
    }
    if (['BeAny', 'BeNumber', 'void'].includes(left.type))
      return call.fail('无法比较类型: ' + left.type)
    if (['BeBytes', 'BeIcon', 'BeMesh'].includes(left.type)) return false
    return (
      left === right ||
      (Option.isSome(left.payload) &&
        Option.isSome(right.payload) &&
        left.payload.value === right.payload.value)
    )
  }
  private static insertText(
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const index: number = GameTestListCalls.listIndex(call, 0, object.fields.size)
    // eslint-disable-next-line no-restricted-properties -- 列表字面文本允许首尾空白。
    const text: string = GameTestCall.scalarArgument(call, 1, 'BeString').trim()
    const values: GameTestValue[] =
      call.name === 'inserFloats'
        ? text.split(' ').map((part: string): GameTestValue => {
            const value: number = Option.getOrElse(
              GameTestStringCalls.parseFloat(part),
              (): never => call.fail('List 浮点文本无效: ' + part),
            )
            return new GameTestScalar('BeFloat', String(value))
          })
        : text.split(' ').map((part: string): GameTestValue => {
            const fields: string[] = part.split(',')
            if (fields.length !== 3) return call.fail('List 向量文本无效: ' + part)
            const components: number[] = fields.map((field: string): number =>
              Option.getOrElse(GameTestStringCalls.parseFloat(field), (): never =>
                call.fail('List 向量文本无效: ' + part),
              ),
            )
            return new GameTestVector3(components)
          })
    GameTestListCalls.splice(object, index, 0, values)
    return Option.some(GameTestValues.voidValue)
  }
  private static findByMember(
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const key: string = GameTestCall.scalarArgument(call, 0, 'BeString')
    const expected: GameTestValue = GameTestCall.argument(call, 1)
    const index: number = [...object.fields.values()].findIndex((value: GameTestValue): boolean => {
      if (!(value instanceof GameTestObject) || !['BeDict', 'BeStruct'].includes(value.type))
        return call.fail('List.find2 的成员必须是 Dict 或 Struct')
      const field: Option.Option<GameTestValue> = Option.fromUndefinedOr(value.fields.get(key))
      if (Option.isNone(field)) return call.fail('Dict 中没有该键: ' + key)
      return GameTestListCalls.equal(field.value, expected, call)
    })
    return Option.some(new GameTestScalar('BeFloat', String(index)))
  }
  private static shuffle(object: GameTestObject): Option.Option<GameTestValue> {
    const values: GameTestValue[] = [...object.fields.values()]
    for (let index: number = values.length - 1; index > 0; index -= 1) {
      const selected: number = randomInt(index + 1)
      const left: GameTestValue = Option.getOrThrow(Option.fromUndefinedOr(values[index]))
      values[index] = Option.getOrThrow(Option.fromUndefinedOr(values[selected]))
      values[selected] = left
    }
    return GameTestListCalls.reindex(object, values)
  }
  private static sortCustom(
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const method: string = GameTestCall.scalarArgument(call, 0, 'BeString')
    const values: GameTestValue[] = [...object.fields.values()]
    if (
      !values.every(
        (value: GameTestValue): boolean =>
          value instanceof GameTestObject && value.type === 'BeDict',
      )
    )
      return call.fail('List.sortCustom 的成员必须是 Dict')
    values.sort((left: GameTestValue, right: GameTestValue): number => {
      const result: GameTestValue = call.invoke(method, [left, right])
      if (!(result instanceof GameTestScalar) || result.type !== 'BeLong')
        return call.fail('List.sortCustom 方法需要返回 Long')
      const comparison: bigint = BigInt(result.data)
      return comparison < 0n ? -1 : comparison > 0n ? 1 : 0
    })
    return GameTestListCalls.reindex(object, values)
  }
  private static sort(
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const ascending: boolean = GameTestCall.scalarArgument(call, 0, 'BeBool') === 'true'
    for (const value of object.fields.values())
      if (!['BeFloat', 'BeLong', 'BeString', 'BeDatetime'].includes(value.type))
        return call.fail('List 排序不支持类型: ' + value.type)
    const values: GameTestValue[] = [...object.fields.values()].sort(
      (left: GameTestValue, right: GameTestValue): number =>
        GameTestListCalls.compare(left, right, call) * (ascending ? 1 : -1),
    )
    return GameTestListCalls.reindex(object, values)
  }
  private static sortByMember(
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const ascending: boolean = GameTestCall.scalarArgument(call, 0, 'BeBool') === 'true'
    const key: string = GameTestCall.scalarArgument(call, 1, 'BeString')
    const values: GameTestValue[] = [...object.fields.values()].sort(
      (left: GameTestValue, right: GameTestValue): number => {
        if (!(left instanceof GameTestObject) || !['BeDict', 'BeStruct'].includes(left.type))
          return call.fail('List.sort2 的成员必须是 Dict 或 Struct')
        if (!(right instanceof GameTestObject) || right.type !== left.type)
          return call.fail('List.sort2 的成员类型必须一致')
        const leftValue: GameTestValue = Option.getOrElse(
          Option.fromUndefinedOr(left.fields.get(key)),
          (): GameTestValue => call.fail('Dict 中没有该键: ' + key),
        )
        const rightValue: GameTestValue = Option.getOrElse(
          Option.fromUndefinedOr(right.fields.get(key)),
          (): GameTestValue => call.fail('Dict 中没有该键: ' + key),
        )
        return GameTestListCalls.compare(leftValue, rightValue, call) * (ascending ? 1 : -1)
      },
    )
    return GameTestListCalls.reindex(object, values)
  }
  private static extreme(
    object: GameTestObject,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    if (object.fields.size === 0) return call.fail('List 没有元素')
    const values: GameTestValue[] = [...object.fields.values()]
    if (
      !values.every(
        (value: GameTestValue): boolean =>
          value instanceof GameTestScalar && ['BeFloat', 'BeLong'].includes(value.type),
      )
    )
      return call.fail('List.max/min 仅支持 Float 或 Long 成员')
    if (values.some((value: GameTestValue): boolean => value.type === 'BeLong'))
      return call.fail('List.max/min 的 SDK 返回类型为 Float，Long 成员导致返回类型错误')
    const ordered: GameTestValue[] = values.toSorted(
      (left: GameTestValue, right: GameTestValue): number =>
        GameTestListCalls.compare(left, right, call),
    )
    return Option.some(
      Option.getOrThrow(Option.fromUndefinedOr(call.name === 'max' ? ordered.at(-1) : ordered[0])),
    )
  }
}
