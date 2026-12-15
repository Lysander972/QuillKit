import { Option } from 'effect'
import ts from 'typescript'
import { Failure } from '../../../foundation/failures/Failure.ts'
import { BescriptTypes } from '../format/vocabulary/Vocabulary.ts'
import {
  GameTestCurve,
  GameTestBytes,
  GameTestValues,
  type GameTestValue,
} from './GameTestValue.ts'

export class GameTestObject implements GameTestValue {
  private readonly members: Map<string, GameTestValue> = new Map()

  public constructor(
    public readonly type: string,
    public readonly payload: Option.Option<string> = Option.none(),
  ) {}

  public get fields(): Map<string, GameTestValue> {
    return this.members
  }

  public static format(value: GameTestValue, parents: readonly GameTestObject[] = []): string {
    return value instanceof GameTestObject ? value.render(parents) : GameTestValues.format(value)
  }

  private render(parents: readonly GameTestObject[]): string {
    if (parents.includes(this)) return '{"cycle":true}'
    const children: readonly GameTestObject[] = [...parents, this]
    if (this.type === 'BeList')
      return (
        '[' +
        Array.from(this.fields.values(), (value: GameTestValue): string =>
          GameTestObject.format(value, children),
        ).join(',') +
        ']'
      )
    const entries: string[] = []
    if (Option.isSome(this.payload)) entries.push('"ref":' + JSON.stringify(this.payload.value))
    for (const name of [...this.fields.keys()].sort()) {
      const value: GameTestValue = Option.getOrThrow(Option.fromUndefinedOr(this.fields.get(name)))
      entries.push(JSON.stringify(name) + ':' + GameTestObject.format(value, children))
    }
    return '{' + entries.join(',') + '}'
  }
}

/** @anchor game-test-objects */
export class GameTestObjects {
  public static readonly containers: ReadonlySet<string> = new Set(['BeList', 'BeDict', 'BeStruct'])
  public static readonly uiTypes: ReadonlySet<string> = new Set([
    'BeUI',
    'BeUIRect',
    'BeUIButton',
    'BeUILabel',
    'BeUIInput',
    'BeUIAvatar',
    'BeUILine',
    'BeUIRawImage',
    'BeUISpine',
  ])
  private static readonly uiFields: ReadonlyMap<string, string> = new Map([
    ['active', 'BeBool'],
    ['text', 'BeString'],
    ['color', 'BeColor'],
    ['enabled', 'BeBool'],
  ])

  private readonly uiByIdentity: Map<string, GameTestObject> = new Map()

  public literal(type: string, expression: ts.Expression): Option.Option<GameTestValue> {
    if (GameTestObjects.containers.has(type)) return this.container(type, expression)
    if (GameTestObjects.uiTypes.has(type)) return this.ui(type, expression)
    if (type === 'BeCurve') return GameTestValues.curveValue(expression)
    if (type === 'BeAny' && ts.isObjectLiteralExpression(expression)) return this.entry(expression)
    return GameTestValues.literal(type, expression)
  }

  /**
   * @anchor game-test-objects
   * @throws {Failure<"game-test-clone-depth", { level: number; }>} 克隆层级过多。
   */
  public static clone(value: GameTestValue, level: number = 0): GameTestValue {
    if (level > 100)
      throw new Failure('game-test-clone-depth', '克隆层级过多，可能有循环引用', { level })
    if (value instanceof GameTestBytes) return value.copy()
    if (!(value instanceof GameTestObject)) return GameTestValues.copyValue(value)
    if (!GameTestObjects.containers.has(value.type)) return value
    const clone: GameTestObject = new GameTestObject(value.type, value.payload)
    for (const [name, field] of value.fields)
      clone.fields.set(name, GameTestObjects.clone(field, level + 1))
    return clone
  }

  public static matches(actual: GameTestValue, expected: GameTestValue): boolean {
    if (actual.type !== expected.type) return false
    if (!(expected instanceof GameTestObject)) {
      if (expected instanceof GameTestCurve)
        return (
          actual instanceof GameTestCurve &&
          JSON.stringify(actual.points) === JSON.stringify(expected.points)
        )
      if (expected.type === 'BeBytes' || expected.type === 'BeVector3')
        return GameTestObject.format(actual) === GameTestObject.format(expected)
      return Option.makeEquivalence<string>(
        (left: string, right: string): boolean => left === right,
      )(actual.payload, expected.payload)
    }
    if (!(actual instanceof GameTestObject)) return false
    if (GameTestObjects.uiTypes.has(expected.type)) {
      if (!Option.contains(actual.payload, Option.getOrThrow(expected.payload))) return false
    } else if (actual.fields.size !== expected.fields.size) return false
    for (const [name, value] of expected.fields) {
      const actualField: Option.Option<GameTestValue> = Option.fromUndefinedOr(
        actual.fields.get(name),
      )
      if (
        !Option.exists(actualField, (field: GameTestValue): boolean =>
          GameTestObjects.matches(field, value),
        )
      )
        return false
    }
    return true
  }

  private container(type: string, expression: ts.Expression): Option.Option<GameTestValue> {
    const object: GameTestObject = new GameTestObject(type)
    if (type === 'BeList') {
      if (!ts.isArrayLiteralExpression(expression)) return Option.none()
      for (const [index, item] of expression.elements.entries()) {
        const value: Option.Option<GameTestValue> = this.entry(item)
        if (Option.isNone(value)) return Option.none()
        object.fields.set(String(index), value.value)
      }
      return Option.some(object)
    }
    if (!ts.isObjectLiteralExpression(expression)) return Option.none()
    for (const field of expression.properties) {
      if (
        !ts.isPropertyAssignment(field) ||
        (!ts.isIdentifier(field.name) && !ts.isStringLiteral(field.name))
      )
        return Option.none()
      const value: Option.Option<GameTestValue> = this.entry(field.initializer)
      if (Option.isNone(value) || object.fields.has(field.name.text)) return Option.none()
      object.fields.set(field.name.text, value.value)
    }
    return Option.some(object)
  }

  private entry(expression: ts.Expression): Option.Option<GameTestValue> {
    if (!ts.isObjectLiteralExpression(expression)) return GameTestValues.inferred(expression)
    if (expression.properties.length !== 2) return Option.none()
    const type: ts.ObjectLiteralElementLike = Option.getOrThrow(
      Option.fromUndefinedOr(expression.properties.at(0)),
    )
    const value: ts.ObjectLiteralElementLike = Option.getOrThrow(
      Option.fromUndefinedOr(expression.properties.at(1)),
    )
    if (
      !ts.isPropertyAssignment(type) ||
      !ts.isPropertyAssignment(value) ||
      !ts.isIdentifier(type.name) ||
      type.name.text !== 'type' ||
      !ts.isIdentifier(value.name) ||
      value.name.text !== 'value' ||
      !ts.isStringLiteral(type.initializer)
    )
      return Option.none()
    const declared: string = type.initializer.text
    if (
      !declared.startsWith('Be') ||
      !BescriptTypes.globalVarType.safeParse(declared.slice(2)).success
    )
      return Option.none()
    return this.literal(declared, value.initializer)
  }

  private ui(type: string, expression: ts.Expression): Option.Option<GameTestValue> {
    if (!ts.isObjectLiteralExpression(expression)) return GameTestValues.literal(type, expression)
    const fields: Map<string, GameTestValue> = new Map()
    for (const property of expression.properties) {
      if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name))
        return Option.none()
      const name: string = property.name.text
      const fieldType: Option.Option<string> =
        name === 'ref'
          ? Option.some('BeString')
          : Option.fromUndefinedOr(GameTestObjects.uiFields.get(name))
      if (Option.isNone(fieldType) || fields.has(name)) return Option.none()
      const value: Option.Option<GameTestValue> = GameTestValues.scalarValue(
        fieldType.value,
        property.initializer,
      )
      if (Option.isNone(value)) return Option.none()
      fields.set(name, value.value)
    }
    const id: Option.Option<string> = Option.flatMap(
      Option.fromUndefinedOr(fields.get('ref')),
      (ref: GameTestValue): Option.Option<string> => ref.payload,
    )
    if (Option.isNone(id) || id.value.length === 0) return Option.none()
    const identity: string = JSON.stringify([type, id.value])
    const object: GameTestObject = Option.getOrElse(
      Option.fromUndefinedOr(this.uiByIdentity.get(identity)),
      (): GameTestObject => new GameTestObject(type, id),
    )
    this.uiByIdentity.set(identity, object)
    fields.delete('ref')
    for (const [name, value] of fields) {
      const existing: Option.Option<GameTestValue> = Option.fromUndefinedOr(object.fields.get(name))
      if (
        Option.exists(
          existing,
          (field: GameTestValue): boolean =>
            GameTestValues.format(field) !== GameTestValues.format(value),
        )
      )
        return Option.none()
      object.fields.set(name, value)
    }
    return Option.some(object)
  }
}
