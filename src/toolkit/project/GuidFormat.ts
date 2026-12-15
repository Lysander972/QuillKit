import { z } from 'zod'
import { Option } from 'effect'
import { Failure } from '../foundation/failures/Failure.ts'

interface GuidIdentity {
  readonly guid: string
}

export class GuidConflictFailure extends Failure<'logical-entities', { readonly guid: string }> {
  declare private readonly guidConflictBrand: never

  public constructor(guid: string) {
    super('logical-entities', 'GUID 重复: ' + guid, { guid })
  }
}

export class GuidIndex<Entry extends GuidIdentity> {
  private readonly groups: ReadonlyMap<string, readonly Entry[]>
  public readonly conflicts: ReadonlyMap<string, readonly Entry[]>

  public constructor(entries: readonly Entry[]) {
    const groups: Map<string, Entry[]> = Map.groupBy(entries, (entry: Entry): string => entry.guid)
    const conflicts: Map<string, readonly Entry[]> = new Map()
    for (const [guid, group] of groups) {
      Object.freeze(group)
      if (group.length > 1) conflicts.set(guid, group)
    }
    this.groups = groups
    this.conflicts = conflicts
  }

  public candidates(guid: string): readonly Entry[] {
    return Option.getOrElse(
      Option.fromUndefinedOr(this.groups.get(guid)),
      (): readonly Entry[] => [],
    )
  }

  /** @throws {GuidConflictFailure} GUID 对应多个实体。 */
  public find(guid: string): Option.Option<Entry> {
    if (this.conflicts.has(guid)) throw GuidIndex.duplicate(guid)
    return Option.fromUndefinedOr(this.candidates(guid)[0])
  }

  public unambiguous(guid: string): Option.Option<Entry> {
    return this.conflicts.has(guid)
      ? Option.none()
      : Option.fromUndefinedOr(this.candidates(guid)[0])
  }

  /** @throws {GuidConflictFailure} 索引中存在重复 GUID。 */
  public requireUnique(): void {
    const first: Option.Option<string> = Option.fromIterable(this.conflicts.keys())
    if (Option.isSome(first)) throw GuidIndex.duplicate(first.value)
  }

  private static duplicate(guid: string): GuidConflictFailure {
    return new GuidConflictFailure(guid)
  }
}

/**
 * @anchor entity-guid-format
 * @format-exempt guid-scalar-format GUID 是外部固定长度十六进制标量，使用 Zod 校验格式。
 */
export class GuidFormat {
  private static readonly schema: z.ZodType<string> = z.string().regex(/^[0-9a-f]{32}$/u)

  private constructor() {}

  /**
   * @anchor entity-guid-format
   */
  public static validate(this: void, value: string): boolean {
    return GuidFormat.schema.safeParse(value).success
  }
}

/** @anchor entity-guid-format */
export class AssetGuid {
  private constructor() {}

  public static allocate(this: void): string {
    return globalThis.crypto.randomUUID().replaceAll('-', '')
  }
}
