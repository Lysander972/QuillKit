import type { Option } from 'effect'
import type { EntityFileMetadata } from '../../../project/FileEntities.ts'

/** @anchor workspace-file-writes */
export interface DeliveredFiles {
  deliveredBytes(file: FileMetadata): Option.Option<Uint8Array>
}

/** @anchor workspace-file-paths */
export interface FileMetadata extends EntityFileMetadata {
  readonly size: bigint
  readonly mode: number
}
