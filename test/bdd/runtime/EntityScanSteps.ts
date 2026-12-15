import assert from 'node:assert/strict'
import { availableParallelism } from 'node:os'
import { Option } from 'effect'
import type { RequirementSteps } from '../../../tools/cli/requirements/RequirementSteps.ts'
import { EntityScanTrace, type EntityScanTraceResult } from './EntityScanTrace.ts'

interface EntityScanWorld {
  trace: EntityScanTraceResult
}

export class EntityScanSteps {
  private constructor() {}

  public static register(steps: RequirementSteps): void {
    steps.When(
      '冷扫描包含普通资产、两个独立载体索引和多个索引零件的工程',
      { timeout: 30_000 },
      async function (this: EntityScanWorld): Promise<void> {
        this.trace = await EntityScanTrace.run()
      },
    )
    steps.Then(
      '工程目录各枚举一次，载体索引和索引零件元数据读取发生重叠',
      function (this: EntityScanWorld): void {
        assert.deepEqual(this.trace.directoryPaths, [
          '.',
          'first.map_',
          'first.map_/123',
          'first.map_/456',
          'second.map_',
        ])
        assert.equal(this.trace.indexReads, 2)
        assert.equal(this.trace.peakIndexReads, Math.min(2, availableParallelism()))
        assert.equal(this.trace.deviceMetadataReads, 2)
        assert.equal(this.trace.peakDeviceMetadataReads, Math.min(2, availableParallelism()))
      },
    )
    steps.Then(
      '实体快照交付载体、普通资产和九宫格，伴生与索引文件各读一次',
      function (this: EntityScanWorld): void {
        assert.equal(this.trace.mapCount, 2)
        assert.deepEqual(this.trace.assetPaths, ['script.code', 'ui.canvas', 'image.png'])
        assert.deepEqual(this.trace.imageSlices, [
          {
            guid: 'e'.repeat(32),
            slice: Option.some([0.1, 0.2, 0.3, 0.4, 0, 0, 0, 0]),
            legacySlice: Option.none(),
          },
        ])
        assert.deepEqual(this.trace.readPaths, [
          'first.map',
          'first.map.guid',
          'first.map_/123/device.json',
          'first.map_/456/device.json',
          'first.map_/mech.json',
          'image.png',
          'image.png.guid',
          'script.code',
          'script.code.guid',
          'second.map',
          'second.map.guid',
          'second.map_/mech.json',
          'ui.canvas',
          'ui.canvas.guid',
        ])
      },
    )
  }
}
