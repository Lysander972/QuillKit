import type { Option } from 'effect'
import { AssetCapability } from '../../../remote/config/AssetGenerationConfig.ts'
import type { AssetIdentity } from '../../image_processing/processing/CanvasAssetPlacement.ts'
import type { AssetProcessing } from '../../image_processing/processing/AssetProcessing.ts'
export enum AssetTaskState {
  pending = 'pending',
  running = 'running',
  ready = 'ready',
  failed = 'failed',
  canceled = 'canceled',
  confirming = 'confirming',
  confirmed = 'confirmed',
}

export interface AssetResource {
  readonly relativePath: string
  readonly guid: string
}

export interface AssetCommitReceipt {
  readonly id: string
  readonly written: boolean
  readonly resources: readonly AssetResource[]
}

/** @anchor asset-task-output-contract */
export interface AssetTaskStatus {
  readonly taskId: string
  readonly capability: AssetCapability
  readonly status: AssetTaskState
  readonly diagnostics: readonly string[]
  readonly candidate: Option.Option<AssetCandidate>
  readonly confirmation: Option.Option<AssetCommitReceipt>
}

/** @anchor asset-task-output-contract */
export interface AssetCandidate {
  readonly candidateId: string
  readonly names: readonly string[]
  readonly slice: Option.Option<Parameters<AssetProcessing['renderSlice']>[0]['slice']>
  readonly templateVersion: Option.Option<string>
}

/** @anchor asset-task-artifact-input */
export interface ConfirmAssetTask {
  readonly taskId: string
  readonly candidateId: string
  readonly targetRelativePath: string
  readonly identity: Option.Option<AssetIdentity>
}

export enum CanvasAssetRequestKind {
  Selection = 'selection',
  Confirmed = 'confirmed',
}
