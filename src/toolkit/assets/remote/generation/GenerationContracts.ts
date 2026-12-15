import { AssetCapability } from '../config/AssetGenerationConfig.ts'
import type { Option } from 'effect'

/** @anchor asset-generation-input-output */
interface GenerationArtifact {
  readonly name: string
  readonly content: AsyncIterable<Uint8Array>
}

/**
 * @anchor asset-generation-input-output
 * @anchor asset-task-lifecycle-input
 */
export interface GenerationRequest {
  readonly capability: AssetCapability
  readonly prompt: string
  readonly seed: number
  readonly width: number
  readonly height: number
  readonly transparent: boolean
}

/** @anchor asset-generation-input-output */
export interface GenerationOutput {
  readonly artifacts: readonly GenerationArtifact[]
}

/** @anchor asset-generation-input-output */
export interface GenerationJob {
  wait(signal: AbortSignal): Promise<GenerationOutput>
  cancel(signal: AbortSignal): Promise<Option.Option<boolean>>
}

/** @anchor asset-generation-input-output */
export interface AssetProvider {
  readonly capabilities: readonly AssetCapability[]
  submit(request: GenerationRequest, signal: AbortSignal): Promise<GenerationJob>
}
