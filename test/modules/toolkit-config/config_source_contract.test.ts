import { test } from 'vitest'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import { VsCodeConfigSource } from '../../../src/frontend/plugin/VsCodeConfigSource.ts'
import { PiConfigSource } from '../../../src/toolkit/assets/remote/config/PiConfigSource.ts'
import type {
  ConfigSource,
  QuillKitConfig,
} from '../../../src/toolkit/assets/remote/config/ConfigSource.ts'

/**
 * @anchor config-source-readonly
 * @anchor config-schema-convergence
 */
export class ConfigSourceContractTest {
  private constructor() {}

  static {
    test('两种实现满足同一只读合同并可互换装配', async (): Promise<void> => {
      const values: Map<string, number> = new Map([['quillkit.mcp.port', 5050]])
      const configured: VsCodeConfigSource = new VsCodeConfigSource({
        get: (section: string): unknown => values.get(section),
      })
      const pi: PiConfigSource = new PiConfigSource(Option.some('5050'))
      const sources: readonly [ConfigSource, ConfigSource] = [configured, pi]
      const first: QuillKitConfig = await sources[0].read()
      assert.deepEqual(first, { mcpPort: 5050 })
      values.set('quillkit.mcp.port', 5060)
      assert.deepEqual(await sources[0].read(), { mcpPort: 5060 })
      assert.deepEqual(first, { mcpPort: 5050 })
      assert.deepEqual(await sources[1].read(), first)
    })
  }
}
