import { Failure } from '../../../../foundation/failures/Failure.ts'
import { isDeepStrictEqual } from 'node:util'
import type { LogicalVariable } from '../../../../project/LogicalEntities.ts'
import { Option } from 'effect'
import { z } from 'zod'
import { HjsonDocument } from '../../../../foundation/hjson/HjsonDocument.ts'
import {
  BescriptNames,
  BescriptTypes,
  BescriptSchema,
  VarTypeName,
} from '../vocabulary/Vocabulary.ts'

/** @anchor bescript-global-variable */
export interface GlobalVariable {
  readonly name: string
  readonly typeName: VarTypeName
  readonly comment: Option.Option<string>
}

/** @anchor bescript-global-variable */
export class GlobalVariableSchema {
  private static readonly schema: z.ZodType<GlobalVariable> = z.strictObject({
    name: z
      .string()
      .min(1)
      .refine((name: string): boolean => !BescriptNames.rejectsName(name)),
    typeName: BescriptTypes.globalVarType,
    comment: BescriptSchema.option(z.string()),
  })

  private static readonly keys: ReadonlySet<string> = new Set<string>(['name', 'type', 'comment'])

  private constructor() {}

  /**
   * @anchor bescript-global-variable
   * @throws {Failure<"global-variables", {}>} 全局变量出现未定义字段或名称重复。
   */
  public static read(source: string): readonly GlobalVariable[] {
    const items: readonly Map<string, z.output<z.ZodJSONSchema>>[] = z
      .array(HjsonDocument.object)
      .parse(HjsonDocument.parse(source))
    return GlobalVariableSchema.parse(
      items.map(
        /**
         * @anchor bescript-global-variable
         * @throws {Failure<"global-variables", { key: string; }>} 全局变量出现未定义字段。
         */
        (record: ReadonlyMap<string, z.output<z.ZodJSONSchema>>): object => {
          for (const key of record.keys()) {
            if (!GlobalVariableSchema.keys.has(key)) {
              throw new Failure('global-variables', '全局变量出现未定义字段: ' + key, { key })
            }
          }
          return {
            name: record.get('name'),
            typeName: record.get('type'),
            comment: record.has('comment') ? Option.some(record.get('comment')) : Option.none(),
          }
        },
      ),
    )
  }

  /**
   * @anchor bescript-global-variable
   * @external-input-exempt BeScript 全局变量文档在这里按 schema 校验。
   * @throws {Failure<"global-variables", { name: string; }>} 全局变量名重复。
   */
  public static parse(input: unknown): readonly GlobalVariable[] {
    const items: readonly GlobalVariable[] = z.array(GlobalVariableSchema.schema).parse(input)
    const names: Set<string> = new Set<string>()
    for (const variable of items) {
      if (names.has(variable.name)) {
        throw new Failure('global-variables', '全局变量名重复: ' + variable.name, {
          name: variable.name,
        })
      }
      names.add(variable.name)
    }
    return items
  }

  /**
   * @anchor logical-entity-formats
   * @fallback vars.json 缺失时创建官方 Hjson 数组文档，已有数组保留注释。
   * @throws {Failure<"global-variables", {}>} 全局变量出现未定义字段或名称重复。
   */
  public static write(
    variables: readonly LogicalVariable[],
    source: Option.Option<string>,
  ): string {
    const entries: readonly GlobalVariable[] = GlobalVariableSchema.parse(variables)
    if (
      Option.isSome(source) &&
      isDeepStrictEqual(GlobalVariableSchema.read(source.value), entries)
    )
      return source.value
    const raw: readonly z.output<z.ZodJSONSchema>[] = entries.map(
      (entry: GlobalVariable): z.output<z.ZodJSONSchema> =>
        Option.isSome(entry.comment)
          ? { name: entry.name, type: entry.typeName, comment: entry.comment.value }
          : { name: entry.name, type: entry.typeName },
    )
    return Option.isSome(source)
      ? HjsonDocument.sequence(source.value, raw)
      : HjsonDocument.stringify(raw)
  }
}
