import type {} from '../foundation/failures/Failure.ts'
import { HjsonDocument } from '../foundation/hjson/HjsonDocument.ts'
import type { BomPolicy } from '../foundation/text/FileText.ts'
import { LogicalDiagnosticKind } from './LogicalEntities.ts'
import { z } from 'zod'
import { Option } from 'effect'
import { Failure } from '../foundation/failures/Failure.ts'
import { GuidFormat } from './GuidFormat.ts'
import { ImageSlice, type ImageSlices, type ImageSliceValues } from '../canvas/ImageSlice.ts'
import { FloatText } from '../canvas/FloatText.ts'

/** @anchor entity-file-identity */
export interface FileEntity {
  readonly guid: string
  readonly relativePath: string
  readonly revision: string
  readonly guidRelativePath: string
  readonly guidRevision: string
}

/** @anchor entity-file-identity */
export interface ScannedFileEntity extends FileEntity {
  readonly imageSlices: ImageSlices
}

/** @anchor entity-file-identity */
export interface EntityDiagnostic {
  readonly kind: LogicalDiagnosticKind
  readonly relativePath: string
  readonly guid: Option.Option<string>
  readonly relatedRelativePaths: readonly string[]
  readonly detail: string
}

/** @anchor entity-file-identity */
export interface EntitySnapshot {
  readonly entities: readonly ScannedFileEntity[]
  readonly diagnostics: readonly EntityDiagnostic[]
  readonly directories: readonly EntityDirectoryListing[]
}

/** @anchor entity-file-identity */
export interface FileReference {
  readonly fileRelativePath: string
  readonly fingerprint: string
  text(bom: BomPolicy): string
  matches(bytes: Uint8Array): boolean
  copyBytes(): Uint8Array<ArrayBuffer>
}

/** @anchor entity-file-identity */
export interface EntityFileMetadata {
  readonly relativePath: string
  readonly kind: EntityFileKind
  readonly revision: string
}

/** @anchor entity-file-identity */
export enum EntityFileKind {
  File = 'file',
  Directory = 'directory',
}

/** @anchor entity-file-identity */
export interface EntityDirectoryListing {
  readonly relativePath: string
  readonly entries: readonly EntityFileMetadata[]
}

/** @anchor entity-guid-format */
interface GuidMetadata {
  readonly guid: string
}

interface TextureMetadata {
  readonly maxSize: Option.Option<number>
}

interface StoredImageSlices {
  readonly slice2: Option.Option<ImageSliceValues>
  readonly slice: Option.Option<ImageSliceValues>
}

interface AssetGuidSchemas {
  readonly stored: z.ZodType<string, string>
  readonly scalar: z.ZodType<string>
}

/** @anchor entity-guid-format */
export class GuidMetadataParser {
  private static readonly guid: z.ZodType<string, string> = z
    .string()
    .refine((value: string): boolean => GuidFormat.validate(value) && value !== '0'.repeat(32))
  private static readonly formats: AssetGuidSchemas = {
    stored: GuidMetadataParser.guid,
    // eslint-disable-next-line no-restricted-properties -- 旧版裸 GUID 文件允许边界空白，数字 GUID 必须保留为文本。
    scalar: z.string().trim().pipe(GuidMetadataParser.guid),
  }

  private static readonly schema: z.ZodType<GuidMetadata> = z.object({
    guid: GuidMetadataParser.guid,
  })

  private constructor() {}

  /**
   * @anchor entity-guid-format
   * @throws {Failure<"guid-metadata", {}>} GUID 伴生文件无效。
   */
  public static parse(source: string): string {
    const metadata: GuidMetadata = GuidMetadataParser.read(
      source,
      GuidMetadataParser.schema,
      (guid: string): GuidMetadata => ({ guid }),
    )
    return metadata.guid
  }

  /** @anchor entity-guid-format */
  public static stringify(guid: string): string {
    GuidMetadataParser.formats.stored.parse(guid)
    return guid
  }

  /** @throws {Failure<"guid-metadata", {}>} GUID 伴生文件无效。 */
  public static textureMaxSize(source: string): Option.Option<number> {
    const metadata: TextureMetadata = GuidMetadataParser.read(
      source,
      GuidMetadataParser.textureMetadata,
      (): TextureMetadata => ({ maxSize: Option.none() }),
    )
    return Option.filter(metadata.maxSize, (size: number): boolean => size > 0)
  }

  /** @throws {Failure<"guid-metadata", {}>} GUID 伴生文件无效。 */
  public static imageSlices(source: string): ImageSlices {
    return GuidMetadataParser.read(source, GuidMetadataParser.sliceMetadata, ImageSlice.empty)
  }

  /**
   * @anchor entity-guid-format
   * @throws {Failure<"guid-metadata", {}>} GUID 伴生文件无效。
   * @throws {import('../foundation/failures/Failure.ts').Failure<string, object>} 切片数值不是有限 float32 或无法往返。
   */
  public static updateSlice(source: string, slice: ImageSliceValues): string {
    const guid: string = GuidMetadataParser.parse(source)
    const scalar: boolean = GuidMetadataParser.formats.scalar.safeParse(source).success
    const document: HjsonDocument = HjsonDocument.read(
      scalar ? HjsonDocument.stringify({ guid }) : source,
    )
    document.fields.set(
      'slice2',
      ImageSlice.values
        .parse(slice)
        .map(
          /**
           * @anchor entity-guid-format
           * @throws {import('../foundation/failures/Failure.ts').Failure<string, object>} 切片数值不是有限 float32 或无法往返。
           */
          (value: number): string => FloatText.format(value),
        )
        .join(','),
    )
    return document.text()
  }

  /** @throws {Failure<"guid-metadata", {}>} GUID 伴生文件无效。 */
  private static read<T>(source: string, schema: z.ZodType<T>, onScalar: (guid: string) => T): T {
    const scalar: ReturnType<typeof GuidMetadataParser.formats.scalar.safeParse> =
      GuidMetadataParser.formats.scalar.safeParse(source)
    if (scalar.success) return onScalar(scalar.data)
    try {
      return schema.parse(HjsonDocument.parse(source))
    } catch (cause: unknown) {
      if (cause instanceof Error) {
        throw new Failure('guid-metadata', 'GUID 伴生文件无效：' + cause.message, {}, { cause })
      } else {
        throw cause
      }
    }
  }

  private static readonly textureMetadata: z.ZodType<TextureMetadata> = z.object({
    guid: GuidMetadataParser.guid,
    maxSize: z.int().optional().transform(Option.fromUndefinedOr),
  })

  private static readonly sliceValue: z.ZodType<Option.Option<ImageSliceValues>> = z
    .string()
    .optional()
    .transform(Option.fromUndefinedOr)
    .transform((value: Option.Option<string>): Option.Option<ImageSliceValues> =>
      Option.map(
        Option.filter(value, (text: string): boolean => text.length > 0),
        ImageSlice.parse,
      ),
    )

  private static readonly sliceMetadata: z.ZodType<ImageSlices> = z
    .object({
      guid: GuidMetadataParser.guid,
      slice2: GuidMetadataParser.sliceValue,
      slice: GuidMetadataParser.sliceValue,
    })
    .transform(({ slice2, slice }: StoredImageSlices): ImageSlices => ({
      slice: slice2,
      legacySlice: slice,
    }))
}
