import type { Option } from 'effect'

/** @anchor asset-config-contract */
export interface AssetCredentials {
  /** @anchor asset-config-contract */
  read(signal: AbortSignal): Promise<Option.Option<string>>
}
