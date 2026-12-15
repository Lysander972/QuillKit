import { expect, test } from 'vitest'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import { PiConfigSource } from '../../../src/toolkit/assets/remote/config/PiConfigSource.ts'
import type { QuillKitConfig } from '../../../src/toolkit/assets/remote/config/ConfigSource.ts'

/** @anchor config-pi-source-placeholder */
export class PiConfigSourceTest {
  private constructor() {}

  static {
    test('Pi 端口明确区分自动分配、固定端口和非法参数', async (): Promise<void> => {
      assert.deepEqual(await new PiConfigSource(Option.some('0')).read(), { mcpPort: 0 })
      assert.deepEqual(await new PiConfigSource(Option.some('65535')).read(), { mcpPort: 65535 })
      for (const flag of [
        Option.none<string>(),
        Option.some(''),
        Option.some('-1'),
        Option.some('1.5'),
        Option.some('65536'),
      ]) {
        await expect((): Promise<QuillKitConfig> =>
          new PiConfigSource(flag).read(),
        ).rejects.toThrow('0..65535')
      }
    })
  }
}
