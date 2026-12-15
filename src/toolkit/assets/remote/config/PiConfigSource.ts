import { Failure } from '../../../foundation/failures/Failure.ts'
import type { ToolkitConfig, ConfigSource } from './ConfigSource.ts'
import { Option } from 'effect'

/**
 * @anchor config-pi-source-placeholder
 * @anchor config-schema-convergence
 */
export class PiConfigSource implements ConfigSource {
  private readonly flag: Option.Option<string>

  /** @anchor config-pi-source-placeholder */
  public constructor(flag: Option.Option<string>) {
    this.flag = flag
  }

  /**
   * @anchor config-pi-source-placeholder
   * @anchor config-schema-convergence
   */
  public read(): Promise<ToolkitConfig> {
    const port: number = Number(Option.getOrUndefined(this.flag))
    if (
      Option.isNone(this.flag) ||
      this.flag.value !== String(port) ||
      !Number.isInteger(port) ||
      port < 0 ||
      port > 65535
    )
      return Promise.reject(
        new Failure('pi-config-source', 'toolkit-mcp-port 必须是 0..65535 的整数', {
          port: this.flag,
        }),
      )
    return Promise.resolve({ mcpPort: port })
  }
}
