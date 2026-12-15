import { ScriptOrigin, type LogicalScriptEntry } from '../../../../project/LogicalEntities.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { posix } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { Option } from 'effect'
import { z } from 'zod'
import { HjsonDocument } from '../../../../foundation/hjson/HjsonDocument.ts'
import { GuidFormat } from '../../../../project/GuidFormat.ts'
import { BescriptNames, BescriptSchema } from '../vocabulary/Vocabulary.ts'

/** @anchor bescript-script-list */
export enum ScriptGroupKind {
  Custom = 'custom',
  Event = 'event',
}

/** @anchor bescript-script-list */
export interface ScriptEntry {
  readonly origin: ScriptOrigin
  readonly name: string
  readonly guid: Option.Option<string>
  readonly isPrivate: boolean
}

/** @anchor bescript-script-list */
export interface ScriptGroup<T> {
  readonly kind: ScriptGroupKind
  readonly eventName: Option.Option<string>
  readonly entries: readonly T[]
}

/** @anchor bescript-script-list */
export interface ScriptGroupSource {
  readonly directoryName: string
  readonly listText: string
}

/** @anchor bescript-script-list */
export class ScriptListSchema {
  private static readonly entry: z.ZodType<ScriptEntry> = z.strictObject({
    origin: z.enum(ScriptOrigin),
    name: z
      .string()
      .min(1)
      .refine((name: string): boolean => !BescriptNames.rejectsName(name)),
    guid: BescriptSchema.option(z.string().refine(GuidFormat.validate)),
    isPrivate: z.boolean(),
  })

  private static readonly keys: ReadonlySet<string> = new Set<string>(['name', 'guid', 'private'])

  private constructor() {}

  /**
   * @anchor bescript-script-list
   * @external-input-exempt 载体脚本清单条目在这里按 schema 校验。
   * @throws {Failure<"script-list", {}>} 代码仓库引用必须携带 GUID，内联脚本不能携带 GUID；内联清单条目不携带私有标记，私有标记属于脚本头。
   */
  public static parseEntry(input: unknown): ScriptEntry {
    const entry: ScriptEntry = ScriptListSchema.entry.parse(input)
    if ((entry.origin === ScriptOrigin.Repository) !== Option.isSome(entry.guid)) {
      throw new Failure('script-list', '代码仓库引用必须携带 GUID，内联脚本不能携带 GUID', {})
    }
    if (entry.origin === ScriptOrigin.Inline && entry.isPrivate) {
      throw new Failure('script-list', '内联清单条目不携带私有标记，私有标记属于脚本头', {})
    }
    return entry
  }

  /**
   * @anchor bescript-script-list
   * @throws {Failure<string, object>} 脚本组目录必须是 scripts 或 event_ 加事件名。
   */
  public static read(source: ScriptGroupSource): ScriptGroup<ScriptEntry> {
    const eventName: Option.Option<string> = LogicalEntityPaths.scriptEventName(
      source.directoryName,
    )
    const items: readonly z.output<z.ZodJSONSchema>[] = z
      .array(z.json())
      .parse(HjsonDocument.parse(source.listText))
    return {
      kind: Option.isNone(eventName) ? ScriptGroupKind.Custom : ScriptGroupKind.Event,
      eventName,
      entries: items.map(
        /**
         * @anchor bescript-script-list
         * @throws {Failure<"script-list", {}>} 脚本清单条目无效。
         */
        (item: z.output<z.ZodJSONSchema>): ScriptEntry => ScriptListSchema.readEntry(item),
      ),
    }
  }

  /**
   * @anchor logical-entity-formats
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static update(
    entries: readonly LogicalScriptEntry[],
    groupRelativePath: string,
    source: string,
  ): string {
    const names: Set<string> = new Set()
    const raw: z.output<z.ZodJSONSchema>[] = entries.map(
      /**
       * @anchor logical-entity-formats
       * @throws {Failure<"entity-formats", { name: string; }>} 脚本清单名称重复。
       * @throws {Failure<"script-list", {}>} 代码仓库引用必须携带 GUID，内联脚本不能携带 GUID。
       * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
       */
      (entry: LogicalScriptEntry): z.output<z.ZodJSONSchema> => {
        const parsed: ScriptEntry = ScriptListSchema.parseEntry({
          origin: entry.origin,
          name: entry.name,
          guid: entry.guid,
          isPrivate: entry.private,
        })
        if (names.has(parsed.name))
          throw new Failure('entity-formats', `脚本清单名称重复: ${parsed.name}`, {
            name: parsed.name,
          })
        names.add(parsed.name)
        if (parsed.origin === ScriptOrigin.Inline) {
          if (
            Option.isNone(entry.relativePath) ||
            entry.relativePath.value !==
              LogicalEntityPaths.inlineScript(groupRelativePath, entry.name)
          )
            throw new Failure('entity-formats', '内联脚本路径必须来自所属组和名称', {})
          return parsed.name
        }
        if (Option.isSome(entry.relativePath))
          throw new Failure('entity-formats', '仓库引用不拥有内联文件路径', {})
        return {
          name: parsed.name,
          guid: Option.getOrThrow(parsed.guid),
          private: parsed.isPrivate,
        }
      },
    )
    const directoryName: string = posix.basename(groupRelativePath)
    const previous: readonly ScriptEntry[] = ScriptListSchema.read({
      directoryName,
      listText: source,
    }).entries
    const current: readonly ScriptEntry[] = ScriptListSchema.read({
      directoryName,
      listText: HjsonDocument.stringify(raw),
    }).entries
    if (isDeepStrictEqual(previous, current)) return source
    return HjsonDocument.sequence(source, raw)
  }

  /**
   * @anchor bescript-script-list
   * @throws {Failure<"script-list", { key: string; }>} 脚本清单条目出现未定义字段。
   */
  private static readEntry(input: z.output<z.ZodJSONSchema>): ScriptEntry {
    if (typeof input === 'string') {
      return ScriptListSchema.parseEntry({
        origin: ScriptOrigin.Inline,
        name: input,
        guid: Option.none(),
        isPrivate: false,
      })
    }
    const record: Map<string, z.output<z.ZodJSONSchema>> = HjsonDocument.object.parse(input)
    for (const key of record.keys()) {
      if (!ScriptListSchema.keys.has(key)) {
        throw new Failure('script-list', '脚本清单条目出现未定义字段: ' + key, { key })
      }
    }
    return ScriptListSchema.parseEntry({
      origin: ScriptOrigin.Repository,
      name: record.get('name'),
      guid: Option.some(record.get('guid')),
      isPrivate: record.has('private') ? z.boolean().parse(record.get('private')) : false,
    })
  }
}
