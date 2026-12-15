import { Failure } from '../foundation/failures/Failure.ts'
import { HjsonDocument, HjsonNumber } from '../foundation/hjson/HjsonDocument.ts'
import { CanvasInlineEnvelope } from './CanvasInlineEnvelope.ts'
import { Array as EffectArray, Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import { CanvasSchema } from './CanvasSchema.ts'
import { CanvasTags } from './CanvasTags.ts'
import { FloatText } from './FloatText.ts'
import {
  BoolVar,
  CanvasDocument,
  CanvasNode,
  ColorVar,
  FloatVar,
  ListVar,
  LongVar,
  StringVar,
  Var,
  Vector3Var,
} from './CanvasValues.ts'
import { FieldKind } from './CanvasNames.ts'

/** @anchor canvas-hjson */
class JsonField {
  declare private readonly nominal: never

  public constructor(
    public readonly key: string,
    public readonly value: JsonValue,
  ) {}
}

/** @anchor canvas-hjson */
class JsonValue {
  private static readonly children: z.ZodType<readonly JsonValue[]> = z.array(
    z.instanceof(JsonValue),
  )

  private static readonly fields: z.ZodType<Readonly<Record<string, JsonValue>>> = z.record(
    z.string(),
    z.instanceof(JsonValue),
  )

  private readonly value: z.output<typeof CanvasHjson.input>

  public constructor(value: z.output<typeof CanvasHjson.input>) {
    this.value = value
  }

  /** @anchor canvas-hjson */
  public isText(): boolean {
    return typeof this.value === 'string'
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} 值不是字符串。
   */
  public text(): string {
    if (typeof this.value !== 'string') throw new Failure('canvas-hjson', 'Hjson 值不是字符串', {})
    return this.value
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} 值不是数值。
   */
  public number(): number {
    if (typeof this.value !== 'number') throw new Failure('canvas-hjson', 'Hjson 值不是数值', {})
    return this.value
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} 值不是布尔值。
   */
  public flag(): boolean {
    if (typeof this.value !== 'boolean') throw new Failure('canvas-hjson', 'Hjson 值不是布尔', {})
    return this.value
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} 值不是数组。
   */
  public list(): readonly JsonValue[] {
    const result: ReturnType<typeof JsonValue.children.safeParse> = JsonValue.children.safeParse(
      this.value,
    )
    if (!result.success) throw new Failure('canvas-hjson', 'Hjson 值不是数组', {})
    return result.data
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} 值不是对象。
   */
  public mapping(): readonly JsonField[] {
    const result: ReturnType<typeof JsonValue.fields.safeParse> = JsonValue.fields.safeParse(
      this.value,
    )
    if (!result.success) throw new Failure('canvas-hjson', 'Hjson 值不是对象', {})
    return EffectRecord.toEntries(result.data).map(
      ([key, value]: [string, JsonValue]): JsonField => new JsonField(key, value),
    )
  }
}

/** @anchor canvas-hjson */
export class CanvasHjson {
  private static readonly failureCode: string = 'canvas-hjson'

  private static readonly schema: z.ZodType<JsonValue> = z.lazy((): z.ZodType<JsonValue> =>
    CanvasHjson.input.transform(
      (value: z.output<typeof CanvasHjson.input>): JsonValue => new JsonValue(value),
    ),
  )

  public static readonly input: z.ZodUnion<
    [
      z.ZodString,
      z.ZodNumber,
      z.ZodBoolean,
      z.ZodArray<z.ZodType<JsonValue>>,
      z.ZodRecord<z.ZodString, z.ZodType<JsonValue>>,
    ]
  > = z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(CanvasHjson.schema),
    z.record(z.string(), CanvasHjson.schema),
  ])

  private constructor() {}

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} 内联 Canvas 数据无效。
   */
  public static hjson(this: void, text: string): CanvasDocument {
    const { name, payload }: ReturnType<typeof CanvasInlineEnvelope.hjson> =
      CanvasInlineEnvelope.hjson(text)
    return new CanvasDocument(name, CanvasHjson.root(CanvasHjson.parse(payload)))
  }

  /** @anchor canvas-hjson */
  private static parse(text: string): JsonValue {
    return CanvasHjson.schema.parse(HjsonDocument.parse(text))
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} Canvas 根节点无效。
   */
  private static root(value: JsonValue): CanvasNode {
    const node: CanvasNode = new CanvasNode('Canvas')
    for (const child of value.list()) node.addChild(CanvasHjson.node(child))
    return node
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  private static node(value: JsonValue): CanvasNode {
    const fields: readonly JsonField[] = value.mapping()
    const typeValue: JsonValue = CanvasHjson.required(fields, 'type')
    const typeName: string = typeValue.text()
    CanvasTags.requireNodeType(typeName, CanvasHjson.failureCode)
    const node: CanvasNode = new CanvasNode(typeName)
    for (const field of fields) {
      if (field.key === 'type') {
        node.fields.set('type', StringVar.of(typeName))
        continue
      }
      if (field.key === 'sons') {
        for (const child of field.value.list()) node.addChild(CanvasHjson.node(child))
        continue
      }
      node.fields.set(field.key, CanvasHjson.field(typeName, field.key, field.value))
    }
    if (Option.isNone(node.fields.get('name')))
      throw new Failure('canvas-hjson', 'UI 节点缺少 name 字段', {})
    return node
  }

  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} 字段类型或值无效。
   */
  private static field(typeName: string, fieldName: string, value: JsonValue): Var {
    const kind: FieldKind = CanvasSchema.kind(fieldName)
    const parsed: Var = CanvasHjson.typed(kind, fieldName, value)
    CanvasSchema.requireFieldType(typeName, fieldName, parsed.typeCode(), CanvasHjson.failureCode)
    return parsed
  }

  /** @throws {Failure<string, object>} 字段类型或值无效。 */
  private static typed(kind: FieldKind, fieldName: string, value: JsonValue): Var {
    switch (kind) {
      case FieldKind.String:
        return StringVar.of(value.text())
      case FieldKind.Bool:
        return BoolVar.of(value.flag())
      case FieldKind.Float:
        return FloatVar.of(value.number())
      case FieldKind.Long:
        return LongVar.of(CanvasHjson.long(fieldName, value.number()))
      case FieldKind.Vector:
        return CanvasHjson.vector(fieldName, value)
      case FieldKind.Color:
        return CanvasHjson.color(fieldName, value)
      case FieldKind.List:
        return CanvasHjson.strings(fieldName, value)
      default:
        return CanvasHjson.unknownKind(kind)
    }
  }

  /** @throws {Failure<string, object>} 向量字段无效。 */
  private static vector(fieldName: string, value: JsonValue): Vector3Var {
    const items: readonly JsonValue[] = value.list()
    if (items.length !== 3)
      throw new Failure('canvas-hjson', `字段 ${fieldName} 必须为 3 元数值数组`, { fieldName })
    const coordinates: number[] = []
    for (const item of items) coordinates.push(item.number())
    return Vector3Var.of(
      EffectArray.getUnsafe(coordinates, 0),
      EffectArray.getUnsafe(coordinates, 1),
      EffectArray.getUnsafe(coordinates, 2),
    )
  }

  /** @throws {Failure<string, object>} 颜色字段无效。 */
  private static color(fieldName: string, value: JsonValue): ColorVar {
    if (value.isText()) {
      if (value.text().length === 0)
        throw new Failure('canvas-hjson', `字段 ${fieldName} 调色板名称不能为空`, { fieldName })
      return ColorVar.named(value.text())
    }
    const items: readonly JsonValue[] = value.list()
    if (items.length !== 4)
      throw new Failure('canvas-hjson', `字段 ${fieldName} 必须为 4 元数值数组或调色板字符串`, {
        fieldName,
      })
    const channels: number[] = []
    for (const item of items) channels.push(item.number())
    return ColorVar.rgba(
      EffectArray.getUnsafe(channels, 0),
      EffectArray.getUnsafe(channels, 1),
      EffectArray.getUnsafe(channels, 2),
      EffectArray.getUnsafe(channels, 3),
    )
  }

  /** @throws {Failure<string, object>} 字符串列表字段无效。 */
  private static strings(fieldName: string, value: JsonValue): ListVar {
    const items: StringVar[] = []
    for (const item of value.list()) {
      if (!item.isText())
        throw new Failure('canvas-hjson', `字段 ${fieldName} 的列表项必须为字符串`, { fieldName })
      items.push(StringVar.of(item.text()))
    }
    return ListVar.of(items)
  }

  /** @throws {Failure<string, object>} 字段不是安全整数。 */
  private static long(fieldName: string, value: number): bigint {
    if (!Number.isSafeInteger(value))
      throw new Failure('canvas-hjson', `字段 ${fieldName} 必须为安全整数`, { fieldName })
    return BigInt(value)
  }

  /** @throws {Failure<string, object>} Canvas 节点缺少必需字段。 */
  private static required(fields: readonly JsonField[], key: string): JsonValue {
    const field: Option.Option<JsonField> = Option.fromUndefinedOr(
      fields.find((candidate: JsonField): boolean => candidate.key === key),
    )
    if (Option.isNone(field))
      throw new Failure('canvas-hjson', `新版内联 Canvas 节点缺少 ${key} 字段`, { key })
    return field.value.value
  }

  /** @throws {Failure<string, object>} 字段种类不受支持。 */
  private static unknownKind(kind: FieldKind): never {
    throw new Failure('canvas-hjson', `不支持的字段种类 ${kind}`, { kind })
  }
  /**
   * @anchor canvas-hjson
   * @throws {Failure<string, object>} Canvas 节点无效。
   */
  public static write(root: CanvasNode): string {
    const nodes: object[] = []
    for (const child of root.children()) nodes.push(CanvasHjson.nodeToHjson(child))
    return HjsonDocument.stringify(nodes)
  }

  /** @throws {Failure<string, object>} Canvas 节点无效。 */
  private static nodeToHjson(this: void, node: CanvasNode): object {
    CanvasTags.requireNodeType(node.typeName, CanvasHjson.failureCode)
    const fields: Map<string, ReturnType<typeof CanvasHjson.fieldToHjson>> = new Map([
      ['type', node.typeName],
    ])
    for (const [fieldName, value] of CanvasSchema.exportFields(node, CanvasHjson.failureCode)) {
      fields.set(fieldName, CanvasHjson.fieldToHjson(fieldName, value))
    }
    const children: readonly CanvasNode[] = node.children()
    const record: object = Object.fromEntries(fields)
    if (children.length === 0) return record
    const sons: object[] = []
    for (const child of children) sons.push(CanvasHjson.nodeToHjson(child))
    return { ...record, sons }
  }

  /** @throws {Failure<string, object>} Canvas 字段无效。 */
  private static fieldToHjson(
    fieldName: string,
    value: Var,
  ): Parameters<typeof HjsonDocument.stringify>[0] {
    if (value instanceof Vector3Var) return CanvasHjson.numbers([value.x, value.y, value.z])
    if (value instanceof ColorVar) {
      if (Option.isNone(value.palette))
        return CanvasHjson.numbers([value.red, value.green, value.blue, value.alpha])
      if (value.palette.value.length === 0)
        throw new Failure('canvas-hjson', '调色板名称不能为空', {})
      return value.palette.value
    }
    if (value instanceof ListVar) return CanvasHjson.listToHjson(fieldName, value)
    if (value instanceof StringVar || value instanceof BoolVar) return value.value
    if (value instanceof LongVar) {
      const integer: number = Number(value.value)
      if (!Number.isSafeInteger(integer))
        throw new Failure('canvas-hjson', `字段 ${fieldName} 必须为安全整数`, { fieldName })
      return integer
    }
    if (value instanceof FloatVar) return new HjsonNumber(FloatText.format(value.value))
    throw new Failure('canvas-hjson-value-type', '不支持的 Canvas 值类型', {
      typeCode: value.typeCode(),
    })
  }

  /** @throws {Failure<string, object>} 列表项必须为字符串。 */
  private static listToHjson(fieldName: string, value: ListVar): readonly string[] {
    const items: string[] = []
    for (const item of value.items) {
      if (!(item instanceof StringVar))
        throw new Failure('canvas-hjson', `字段 ${fieldName} 的列表项必须为字符串`, { fieldName })
      items.push(item.value)
    }
    return items
  }

  /** @throws {Failure<string, object>} 浮点值无效。 */
  private static numbers(values: readonly number[]): readonly HjsonNumber[] {
    const numbers: HjsonNumber[] = []
    for (const value of values) numbers.push(new HjsonNumber(FloatText.format(value)))
    return numbers
  }
}
