import { Option } from 'effect'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { HjsonDocument } from '../../../../foundation/hjson/HjsonDocument.ts'
import { GuidFormat } from '../../../../project/GuidFormat.ts'
import { BescriptSchema } from '../vocabulary/Vocabulary.ts'

/** @anchor bescript-device-metadata */
export interface DeviceMetadata {
  readonly deviceType: number
  readonly logicName: Option.Option<string>
  readonly mechFileGuid: Option.Option<string>
  readonly stickToBone: Option.Option<string>
}

/** @anchor bescript-device-metadata */
export class DeviceMetadataSchema {
  public static readonly schema: z.ZodType<DeviceMetadata> = z.strictObject({
    deviceType: z.number().int().nonnegative(),
    logicName: BescriptSchema.option(z.string().min(1)),
    mechFileGuid: BescriptSchema.option(z.string().refine(GuidFormat.validate)),
    stickToBone: BescriptSchema.option(z.string().min(1)),
  })

  private constructor() {}

  /** @anchor bescript-device-metadata */
  public static read(deviceText: string): DeviceMetadata {
    const record: Map<string, z.output<z.ZodJSONSchema>> = HjsonDocument.object.parse(
      HjsonDocument.parse(deviceText),
    )
    const ext: Option.Option<Map<string, z.output<z.ZodJSONSchema>>> = Option.map(
      Option.fromUndefinedOr(record.get('ext')),
      HjsonDocument.object.parse.bind(HjsonDocument.object),
    )
    return DeviceMetadataSchema.schema.parse({
      deviceType: record.get('type'),
      logicName: Option.flatMap(
        ext,
        (
          fields: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
        ): Option.Option<z.output<z.ZodJSONSchema>> =>
          Option.map(
            DeviceMetadataSchema.field(fields, 'logicName'),
            (value: z.output<z.ZodJSONSchema>): z.output<z.ZodJSONSchema> =>
              typeof value === 'number' ? String(value) : value,
          ),
      ),
      mechFileGuid: Option.flatMap(
        ext,
        (
          fields: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
        ): Option.Option<z.output<z.ZodJSONSchema>> =>
          DeviceMetadataSchema.field(fields, 'mechFileGUID'),
      ),
      stickToBone: DeviceMetadataSchema.field(record, 'stickToBone'),
    })
  }

  /** @anchor logical-entity-formats */
  public static update(source: string, fields: Omit<DeviceMetadata, 'deviceType'>): string {
    const current: DeviceMetadata = DeviceMetadataSchema.read(source)
    const metadata: DeviceMetadata = DeviceMetadataSchema.schema.parse({ ...current, ...fields })
    if (isDeepStrictEqual(current, metadata)) return source
    const document: HjsonDocument = HjsonDocument.read(source)
    const record: Map<string, z.output<z.ZodJSONSchema>> = document.fields
    if (
      Option.isSome(metadata.logicName) ||
      Option.isSome(metadata.mechFileGuid) ||
      record.has('ext')
    ) {
      const ext: Map<string, z.output<z.ZodJSONSchema>> = record.has('ext')
        ? HjsonDocument.object.parse(record.get('ext'))
        : new Map<string, z.output<z.ZodJSONSchema>>()
      if (Option.isSome(metadata.logicName)) ext.set('logicName', metadata.logicName.value)
      else ext.delete('logicName')
      if (Option.isSome(metadata.mechFileGuid)) ext.set('mechFileGUID', metadata.mechFileGuid.value)
      else ext.delete('mechFileGUID')
      record.set('ext', Object.fromEntries(ext))
    }
    if (Option.isSome(metadata.stickToBone)) record.set('stickToBone', metadata.stickToBone.value)
    else record.delete('stickToBone')
    return document.text()
  }

  /** @anchor bescript-device-metadata */
  private static field(
    record: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
    key: string,
  ): Option.Option<z.output<z.ZodJSONSchema>> {
    return Option.fromUndefinedOr(record.get(key))
  }
}
