import assert from 'node:assert/strict'
import { Option } from 'effect'
import type { supportCodeLibraryBuilder } from '@cucumber/cucumber'
import { CarrierBinary } from '../../../src/toolkit/project/CarrierBinary.ts'
import { CarrierNodeRead } from '../../../src/toolkit/project/CarrierFields.ts'
import {
  CarrierKind,
  CarrierStructure,
  type CarrierStructureRead,
  StructureDevice,
  type StructureView,
  type CarrierStructureSources,
} from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierTs } from '../../../src/toolkit/project/CarrierTs.ts'

interface CarrierWorld {
  source: CarrierStructureSources
}

interface CarrierSteps {
  readonly When: typeof supportCodeLibraryBuilder.methods.When
  readonly Then: typeof supportCodeLibraryBuilder.methods.Then
}

export class CarrierStructureSteps {
  private constructor() {}
  public static register(steps: CarrierSteps): void {
    steps.When('从 TS 声明创建地图再修改地面类型和零件', function (this: CarrierWorld): void {
      const original: CarrierStructureSources = CarrierStructure.create(
        CarrierTs.read(
          'export default {kind:"map",name:"arena",settings:{groundType:4},children:[{kind:"device",id:0,type:0,fields:{pos:[0,0,0]}}]}',
        ),
      )
      this.source = CarrierStructure.encode(
        CarrierStructure.decode(CarrierKind.Map, 'arena', original).view,
        original,
        CarrierTs.read(
          'export default {kind:"map",name:"arena",settings:{groundType:2},children:[{kind:"device",id:1,type:0,fields:{pos:[0,2,0]}}]}',
        ),
      )
    })
    steps.Then('地图设置与零件声明在 Hjson 和二进制中一致', function (this: CarrierWorld): void {
      const root: ReturnType<typeof CarrierBinary.read> = CarrierBinary.read(this.source.bytes)
      assert.equal(CarrierNodeRead.int(CarrierNodeRead.child(root, 'setting'), 'groundType'), 2)
      const view: StructureView = CarrierStructure.decode(
        CarrierKind.Map,
        'arena',
        this.source,
      ).view
      assert.deepEqual(view.settings, Option.some(new Map([['groundType', 2]])))
      assert.deepEqual([...this.source.devices.keys()], [1])
      assert.deepEqual(CarrierStructureSteps.binaryDeviceIds(root), [1])
      assert.deepEqual(view.children, [new StructureDevice(1, 0, new Map([['pos', [0, 2, 0]]]))])
    })
    steps.When(
      '编辑索引已经去掉一个零件且地图设置已去掉重力覆盖时写回地图',
      function (this: CarrierWorld): void {
        const original: CarrierStructureSources = CarrierStructure.create(
          CarrierTs.read(`export default {
            kind: 'map', name: 'arena', settings: { groundType: 4, gravity: 0 },
            children: [
              { kind: 'device', id: 0, type: 0, fields: { pos: [0, 0, 0] } },
              { kind: 'device', id: 1, type: 1, fields: { pos: [0, 2, 0] } },
            ],
          }`),
        )
        const stale: CarrierStructureSources = {
          ...original,
          index: 'list:["0-0"]',
          map: Option.some('version:1\nsetting:{groundType:4}'),
        }
        const carrier: CarrierStructureRead = CarrierStructure.decode(
          CarrierKind.Map,
          'arena',
          stale,
        )
        this.source = CarrierStructure.encode(carrier.view, stale, carrier.view)
      },
    )
    steps.Then('二进制裁掉残留零件和重力覆盖', function (this: CarrierWorld): void {
      const root: ReturnType<typeof CarrierBinary.read> = CarrierBinary.read(this.source.bytes)
      const setting: ReturnType<typeof CarrierBinary.read> = CarrierNodeRead.child(root, 'setting')
      assert.equal(
        setting.children.some(
          (node: ReturnType<typeof CarrierBinary.read>): boolean => node.name === 'gravity',
        ),
        false,
      )
      assert.equal(CarrierNodeRead.int(setting, 'groundType'), 4)
      assert.deepEqual(CarrierStructureSteps.binaryDeviceIds(root), [0])
    })
  }

  private static binaryDeviceIds(root: ReturnType<typeof CarrierBinary.read>): readonly number[] {
    const members: ReturnType<typeof CarrierBinary.read> = Option.getOrThrow(
      Option.fromUndefinedOr(CarrierNodeRead.child(root, 'mech').children[0]),
    )
    return members.children.map((node: ReturnType<typeof CarrierBinary.read>): number =>
      CarrierNodeRead.int(node, 'index'),
    )
  }
}
