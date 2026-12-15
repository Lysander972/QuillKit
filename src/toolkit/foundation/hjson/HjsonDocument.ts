import Hjson from 'hjson'
import { Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'

export class HjsonNumber {
  declare private readonly nominal: never
  public constructor(public readonly text: string) {}
}

/** @anchor logical-hjson-document */
interface HjsonComments {
  /** @anchor logical-hjson-document */
  extract(value: object): ReturnType<typeof Option.getOrUndefined<object>>
  /** @anchor logical-hjson-document */
  merge(comments: object, value: object): void
}

/** @anchor logical-hjson-document */
export class HjsonDocument {
  private static readonly record: z.ZodType<Record<string, z.output<z.ZodJSONSchema>>> = z.record(
    z.string(),
    z.json(),
  )

  /** @anchor logical-hjson-document */
  public static readonly object: z.ZodType<Map<string, z.output<z.ZodJSONSchema>>> =
    HjsonDocument.record.transform(
      (record: Record<string, z.output<z.ZodJSONSchema>>): Map<string, z.output<z.ZodJSONSchema>> =>
        new Map(EffectRecord.toEntries(record)),
    )

  private static readonly api: HjsonComments = z
    .object({
      comments: z.object({
        extract: z.custom<HjsonComments['extract']>(HjsonDocument.functionValue),
        merge: z.custom<HjsonComments['merge']>(HjsonDocument.functionValue),
      }),
    })
    .parse(Hjson).comments

  /** @external-input-exempt 官方 Hjson 注释模块的函数签名在 @types/hjson 中缺失。 */
  private static functionValue(this: void, value: unknown): boolean {
    return typeof value === 'function'
  }

  private constructor(
    public readonly fields: Map<string, z.output<z.ZodJSONSchema>>,
    private readonly comments: Option.Option<object>,
  ) {}

  public static parse(source: string): z.output<z.ZodJSONSchema> {
    return z.json().parse(Hjson.parse(source))
  }

  public static stringify(
    value: z.output<z.ZodUnion<[z.ZodJSONSchema, z.ZodCustom<object>]>>,
  ): string {
    return HjsonDocument.write(value, false)
  }

  private static write(
    value: z.output<z.ZodUnion<[z.ZodJSONSchema, z.ZodCustom<object>]>>,
    keepWsc: boolean,
  ): string {
    const options: Hjson.SerializeOptions & HjsonNumericWrite = {
      keepWsc,
      space: 1,
      emitRootBraces: false,
      multiline: 'off',
      eol: '\n',
      dsf: [
        {
          name: 'canvas-decimal',
          parse: (token: string): number => Number(token),
          stringify: (input: object): ReturnType<typeof Option.getOrUndefined<string>> =>
            Option.getOrUndefined(
              input instanceof HjsonNumber ? Option.some(input.text) : Option.none(),
            ),
        },
      ],
    }
    return Hjson.stringify(value, options)
  }

  /** @external-input-exempt 检查官方 Hjson 解析结果的对象形状并保留注释元数据。 */
  private static isObject(this: void, value: unknown): boolean {
    return HjsonDocument.record.safeParse(value).success
  }

  private static readonly objectSource: z.ZodType<object> = z.custom<object>(HjsonDocument.isObject)

  /** @anchor logical-hjson-document */
  public static read(source: string): HjsonDocument {
    const sourceObject: object = HjsonDocument.objectSource.parse(
      Hjson.parse(source, { keepWsc: true }),
    )
    return new HjsonDocument(
      HjsonDocument.object.parse(sourceObject),
      Option.fromUndefinedOr(HjsonDocument.api.extract(sourceObject)),
    )
  }

  /** @anchor logical-hjson-document @passthrough-exempt 对象与数组共用官方注释合并与序列化边界。 */
  public text(fields: ReadonlyMap<string, z.output<z.ZodJSONSchema>> = this.fields): string {
    const value: object = Object.fromEntries(fields)
    if (Option.isSome(this.comments)) HjsonDocument.api.merge(this.comments.value, value)
    return HjsonDocument.write(value, Option.isSome(this.comments))
  }

  private static readonly sequenceSource: z.ZodType<object> = z.custom<object>(Array.isArray)

  /** @anchor logical-hjson-document */
  public static sequence(source: string, entries: readonly z.output<z.ZodJSONSchema>[]): string {
    const values: object = HjsonDocument.sequenceSource.parse(
      Hjson.parse(source, { keepWsc: true }),
    )
    const comments: Option.Option<object> = Option.fromUndefinedOr(
      HjsonDocument.api.extract(values),
    )
    const value: z.output<z.ZodJSONSchema>[] = [...entries]
    if (Option.isSome(comments)) HjsonDocument.api.merge(comments.value, value)
    return HjsonDocument.write(value, Option.isSome(comments))
  }
}

interface HjsonNumericFormat {
  readonly name: string
  parse(token: string): number
  stringify(value: object): ReturnType<typeof Option.getOrUndefined<string>>
}

interface HjsonNumericWrite {
  readonly dsf: readonly HjsonNumericFormat[]
}
