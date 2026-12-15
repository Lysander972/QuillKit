import { Failure } from '../foundation/failures/Failure.ts'
import { z } from 'zod'
import { HjsonDocument } from '../foundation/hjson/HjsonDocument.ts'

/** @anchor logical-carrier-index */
export interface CarrierDeviceEntry {
  readonly deviceId: number
  readonly deviceType: number
}

export abstract class CarrierIndexMember {
  declare private readonly memberNominal: never
}

export class CarrierIndexDevice extends CarrierIndexMember {
  declare private readonly deviceNominal: never
  public constructor(public readonly entry: CarrierDeviceEntry) {
    super()
  }
}

export class CarrierIndexGroup extends CarrierIndexMember {
  declare private readonly groupNominal: never
  public constructor(
    public readonly record: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
    public readonly children: readonly CarrierIndexMember[],
  ) {
    super()
  }
}

/** @anchor logical-carrier-index */
export class CarrierIndex {
  private constructor(
    public readonly members: readonly CarrierIndexMember[],
    public readonly entries: readonly CarrierDeviceEntry[],
  ) {}

  /**
   * @anchor logical-carrier-index
   * @throws {Failure<string, object>} 零件索引重复。
   */
  public static read(source: string): CarrierIndex {
    const devices: Map<number, CarrierDeviceEntry> = new Map()
    const members: readonly CarrierIndexMember[] = CarrierIndex.readMembers(
      HjsonDocument.read(source).fields,
      /**
       * @anchor logical-carrier-index
       * @throws {Failure<string, object>} 零件索引重复。
       */
      (entry: CarrierDeviceEntry): void => {
        if (devices.has(entry.deviceId))
          throw new Failure('carrier-index', `零件索引重复: ${String(entry.deviceId)}`, {
            deviceId: entry.deviceId,
          })
        devices.set(entry.deviceId, entry)
      },
    )
    return new CarrierIndex(members, [...devices.values()])
  }

  /**
   * @anchor logical-carrier-index
   * @throws {Failure<string, object>} 零件索引重复。
   */
  private static readMembers(
    record: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
    register: (entry: CarrierDeviceEntry) => void,
  ): CarrierIndexMember[] {
    return z
      .array(z.json())
      .parse(record.get('list'))
      .map(
        /**
         * @throws {Failure<string, object>} 零件索引重复。
         */
        (item: z.output<z.ZodJSONSchema>): CarrierIndexMember => {
          if (typeof item === 'string') {
            const entry: CarrierDeviceEntry = CarrierIndex.entry(item)
            register(entry)
            return new CarrierIndexDevice(entry)
          }
          const group: Map<string, z.output<z.ZodJSONSchema>> = HjsonDocument.object.parse(item)
          return new CarrierIndexGroup(group, CarrierIndex.readMembers(group, register))
        },
      )
  }

  /** @anchor logical-carrier-index @format-exempt carrier-index-scalar */
  private static entry(source: string): CarrierDeviceEntry {
    const parts: readonly [string, string] = z
      .tuple([z.string().regex(/^\d+$/u), z.string().regex(/^\d+$/u)])
      .parse(source.split('-'))
    return {
      deviceId: z.number().int().nonnegative().parse(Number(parts[0])),
      deviceType: z.number().int().nonnegative().parse(Number(parts[1])),
    }
  }
}
