import { test } from 'vitest'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import { GuidFormat } from '../../../src/toolkit/project/GuidFormat.ts'
import { GuidMetadataParser } from '../../../src/toolkit/project/FileEntities.ts'

/** @anchor entity-guid-format */
export class GuidMetadataTests {
  private constructor() {}

  static {
    test('原始 GUID 标量与真实 Hjson 伴生元数据共享身份格式', (): void => {
      const guid: string = '12345678901234567890123456789012'
      assert.equal(GuidMetadataParser.stringify(guid), guid)
      assert.equal(GuidMetadataParser.parse(' \r\n' + GuidMetadataParser.stringify(guid)), guid)
      assert.equal(GuidMetadataParser.parse(`guid: "${guid}"\nquality: 80\nslice: thumbnail`), guid)
      assert.equal(GuidFormat.validate('a'.repeat(32)), true)
      assert.equal(GuidFormat.validate('A'.repeat(32)), false)
      assert.throws((): string => GuidMetadataParser.parse('0'.repeat(32)))
      assert.throws((): string => GuidMetadataParser.stringify('0'.repeat(32)))
      assert.throws((): string => GuidMetadataParser.parse('guid: "' + '0'.repeat(32) + '"'))
      assert.equal(GuidFormat.validate('a'.repeat(31)), false)
      assert.throws((): string => GuidMetadataParser.parse(`guid: ${guid}`))
      assert.throws((): string => GuidMetadataParser.parse(`guid: ${'z'.repeat(32)}`))
      assert.throws((): string => GuidMetadataParser.parse(`quality: 80`))
      assert.throws((): string => GuidMetadataParser.parse(`"${guid}"`))
    })

    test('缺省或禁用纹理尺寸时保留原图尺寸', (): void => {
      const guid: string = 'b'.repeat(32)
      const metadata: string = 'guid: ' + guid
      assert.equal(Option.isNone(GuidMetadataParser.textureMaxSize(metadata)), true)
      assert.equal(
        Option.isNone(GuidMetadataParser.textureMaxSize(metadata + '\nmaxSize: 0')),
        true,
      )
      assert.equal(
        Option.getOrThrow(GuidMetadataParser.textureMaxSize(metadata + '\nmaxSize: 24')),
        24,
      )
      assert.throws((): Option.Option<number> =>
        GuidMetadataParser.textureMaxSize(metadata + '\nmaxSize: 2.5'),
      )
    })
  }
}
