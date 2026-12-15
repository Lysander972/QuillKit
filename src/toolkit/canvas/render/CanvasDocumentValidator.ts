import { Failure } from '../../foundation/failures/Failure.ts'
import {
  BoolVar,
  ColorVar,
  FloatVar,
  ListVar,
  LongVar,
  StringVar,
  Vector3Var,
  type CanvasDocument,
  type CanvasNode,
  type Var,
} from '../CanvasValues.ts'
import { CanvasTags } from '../CanvasTags.ts'
import { CanvasSchema } from '../CanvasSchema.ts'
import { ExtentType, FillMethodType, TextAnchor, UIInputContentType } from '../CanvasEnums.ts'
import { Option } from 'effect'
import { z } from 'zod'
import type { CanvasColor } from './CanvasTypesBase.ts'
import { CanvasNames, FieldKind } from '../CanvasNames.ts'
import { CanvasComponentType } from '../CanvasTags.ts'
import type { CanvasUISchema } from './CanvasViewSchema.ts'

export interface ValidatedCanvasNode {
  readonly source: CanvasNode
  readonly type: CanvasComponentType
  readonly fields: CanvasUISchema[CanvasComponentType]
  readonly children: readonly ValidatedCanvasNode[]
}

/** @anchor canvas-render-dom-schema */
export class CanvasDocumentValidator {
  private static readonly schemas: ReadonlyMap<CanvasComponentType, z.ZodType> =
    CanvasDocumentValidator.nodeSchemas()

  private constructor() {}

  /**
   * @anchor canvas-render-dom-schema
   * @anchor canvas-render-binary-dependencies
   */
  public static validate(document: CanvasDocument): readonly ValidatedCanvasNode[] {
    if (document.root.typeName !== 'Canvas')
      throw new Failure('canvas-document-validator', 'Canvas 根节点类型必须是 Canvas', {})
    for (const [name, field] of document.root.fields.entries()) {
      if (name === 'type' && field instanceof StringVar && field.value === 'Canvas') continue
      if (!CanvasSchema.accepts(document.root.typeName, name, field.typeCode()))
        throw new Failure('canvas-document-validator', 'Canvas 根节点不允许字段: ' + name, { name })
    }
    return document.root
      .children()
      .map((node: CanvasNode): ValidatedCanvasNode => CanvasDocumentValidator.node(node))
  }

  private static node(source: CanvasNode): ValidatedCanvasNode {
    const type: CanvasComponentType = CanvasTags.component.parse(source.typeName)
    const values: Map<string, Var> = new Map(source.fields.entries())
    const binaryType: Option.Option<Var> = Option.fromUndefinedOr(values.get('type'))
    if (
      Option.isSome(binaryType) &&
      CanvasTags.component.parse(
        z
          .custom<StringVar>((value: unknown): boolean => value instanceof StringVar)
          .parse(binaryType.value).value,
      ) !== type
    )
      throw new Failure('canvas-document-validator', 'Canvas 节点类型与二进制字段不一致：' + type, {
        type,
      })
    values.delete('type')
    const sons: Option.Option<Var> = Option.fromUndefinedOr(values.get('sons'))
    if (Option.isSome(sons) && !(sons.value instanceof ListVar))
      throw new Failure('canvas-document-validator', 'Canvas sons 必须是列表', {})
    values.delete('sons')
    const fields: CanvasUISchema[CanvasComponentType] = CanvasDocumentValidator.parseFields(
      type,
      values,
    )
    const groups: readonly (readonly string[])[] = [
      ['shadowColor', 'shadewDistance'],
      ['outlineColor', 'outlineDistance'],
      ['fillMethod', 'fillAmount'],
      ['cellSize', 'spacing'],
    ]
    for (const group of groups) {
      const present: number = group.filter((name: string): boolean => values.has(name)).length
      if (present !== 0 && present !== group.length)
        throw new Failure(
          'canvas-document-validator',
          `Canvas 节点 ${fields.name} 缺少配套字段：${group.join(', ')}`,
          { name: fields.name, group },
        )
    }
    const modes: number = ['cellSize', 'verticle_spacing', 'horizontal_spacing'].filter(
      (name: string): boolean => values.has(name),
    ).length
    if (
      modes > 1 ||
      values.has('padding') !== (modes === 1) ||
      (values.has('childAlignment') && modes === 0) ||
      ((values.has('childExpendWidth') || values.has('childExpendHeight')) &&
        !(values.has('verticle_spacing') || values.has('horizontal_spacing')))
    )
      throw new Failure(
        'canvas-document-validator',
        `Canvas 节点 ${fields.name} 的子排版字段组合无效`,
        { name: fields.name },
      )
    return {
      source,
      type,
      fields,
      children: source
        .children()
        .map((node: CanvasNode): ValidatedCanvasNode => CanvasDocumentValidator.node(node)),
    }
  }
  private static optional<Value>(schema: z.ZodType<Value>): z.ZodType<Option.Option<Value>> {
    return schema
      .optional()
      .transform((value: z.output<z.ZodOptional<z.ZodType<Value>>>): Option.Option<Value> =>
        Option.fromUndefinedOr(value),
      )
  }

  private static nodeSchemas(): ReadonlyMap<CanvasComponentType, z.ZodType> {
    const string: z.ZodType<string> = z
      .custom<StringVar>((value: unknown): boolean => value instanceof StringVar)
      .transform((field: StringVar): string => field.value)
    const float: z.ZodType<number> = z
      .custom<FloatVar>((value: unknown): boolean => value instanceof FloatVar)
      .transform((field: FloatVar): number => field.value)
    const bool: z.ZodType<boolean> = z
      .custom<BoolVar>((value: unknown): boolean => value instanceof BoolVar)
      .transform((field: BoolVar): boolean => field.value)
    const long: z.ZodType<bigint> = z
      .custom<LongVar>((value: unknown): boolean => value instanceof LongVar)
      .transform((field: LongVar): bigint => field.value)
    const integer: z.ZodType<number> = long
      .transform((value: bigint): number => Number(value))
      .pipe(z.int())
    const anchor: z.ZodType<TextAnchor> = integer.pipe(z.enum(TextAnchor))
    const extent: z.ZodType<ExtentType> = integer.pipe(z.enum(ExtentType))
    const fillMethod: z.ZodType<FillMethodType> = integer.pipe(z.enum(FillMethodType))
    const content: z.ZodType<UIInputContentType> = integer.pipe(z.enum(UIInputContentType))
    const vector: z.ZodType<Vector3Var> = z.custom<Vector3Var>(
      (value: unknown): boolean => value instanceof Vector3Var,
    )
    const color: z.ZodType<CanvasColor> = z
      .custom<ColorVar>((value: unknown): boolean => value instanceof ColorVar)
      .transform((value: ColorVar): CanvasColor => ({
        r: value.red,
        g: value.green,
        b: value.blue,
        a: value.alpha,
        palette: value.palette,
      }))
    const textures: z.ZodType<readonly string[]> = z
      .custom<ListVar>((value: unknown): boolean => value instanceof ListVar)
      .transform((field: ListVar): readonly string[] => z.array(string).parse(field.items))
    const defaults: Readonly<Record<FieldKind, z.ZodType>> = {
      [FieldKind.String]: string,
      [FieldKind.Bool]: bool,
      [FieldKind.Float]: float,
      [FieldKind.Vector]: vector,
      [FieldKind.Long]: integer,
      [FieldKind.Color]: color,
      [FieldKind.List]: textures,
    }
    // 滚动字段在原生文件中以出现表达禁用，布尔载荷本身不决定滚动方向。
    const disabled: z.ZodType<boolean> = bool.transform((): boolean => true)
    const constraints: ReadonlyMap<string, z.ZodType> = new Map<string, z.ZodType>([
      ['guid', long],
      ['anchor', anchor],
      ['parentAnchor', anchor],
      ['childAlignment', anchor],
      ['Alignment', anchor],
      ['widthExtend', extent],
      ['heightExtend', extent],
      ['fillMethod', fillMethod],
      ['contentType', content],
      ['scrollHorizontal', disabled],
      ['scrollVertical', disabled],
    ])
    const schemas: Map<CanvasComponentType, z.ZodType> = new Map()
    for (const type of CanvasTags.component.options) {
      const shape: Record<string, z.ZodType> = {}
      for (const name of CanvasTags.fields(type)) {
        const { kind, renderName }: ReturnType<typeof CanvasNames.require> =
          CanvasNames.require(name)
        const schema: z.ZodType = Option.getOrElse(
          Option.fromUndefinedOr(constraints.get(name)),
          (): z.ZodType => defaults[kind],
        )
        shape[renderName] = name === 'name' ? schema : CanvasDocumentValidator.optional(schema)
      }
      schemas.set(type, z.strictObject(shape))
    }
    return schemas
  }

  private static parseFields(
    type: CanvasComponentType,
    values: ReadonlyMap<string, Var>,
  ): ValidatedCanvasNode['fields']
  private static parseFields(type: CanvasComponentType, values: ReadonlyMap<string, Var>): unknown {
    const fields: Record<string, Var> = {}
    for (const [name, value] of values) {
      CanvasSchema.requireFieldType(type, name, value.typeCode(), 'canvas-document-validator')
      fields[CanvasNames.require(name).renderName] = value
    }
    return Option.getOrThrow(
      Option.fromUndefinedOr(CanvasDocumentValidator.schemas.get(type)),
    ).parse(fields)
  }
}
