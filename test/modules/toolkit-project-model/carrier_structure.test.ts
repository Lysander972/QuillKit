import { Option } from 'effect'
import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { CarrierBinary, CarrierValue } from '../../../src/toolkit/project/CarrierBinary.ts'
import type { CarrierBinaryNode } from '../../../src/toolkit/project/CarrierBinary.ts'
import { CarrierNodeRead } from '../../../src/toolkit/project/CarrierFields.ts'
import {
  CarrierKind,
  CarrierStructure,
  type CarrierStructureRead,
  type CarrierStructureSources,
} from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierTs, CarrierTsPrinter } from '../../../src/toolkit/project/CarrierTs.ts'
import { HjsonDocument } from '../../../src/toolkit/foundation/hjson/HjsonDocument.ts'

export class CarrierStructureTest {
  static {
    describe('载体结构 TS', (): void => {
      it('写回时用地图 Hjson 设置修正旧二进制值', (): void => {
        const declaration: string =
          'export default {kind:"map",name:"arena",settings:{groundType:4},children:[]}'
        const source: CarrierStructureSources = CarrierStructure.create(CarrierTs.read(declaration))
        const mismatched: CarrierStructureSources = {
          ...source,
          map: Option.some('version:1\nsetting:{groundType:2}'),
        }
        const carrier: CarrierStructureRead = CarrierStructure.decode(
          CarrierKind.Map,
          'arena',
          mismatched,
        )
        expect(carrier.differences).toEqual(['settings.groundType'])
        const printed: string = CarrierTsPrinter.print(carrier.view, carrier.differences)
        const repaired: CarrierStructureSources = CarrierStructure.encode(
          carrier.view,
          mismatched,
          CarrierTs.read(printed),
        )
        expect(
          CarrierNodeRead.int(
            CarrierNodeRead.child(CarrierBinary.read(repaired.bytes), 'setting'),
            'groundType',
          ),
        ).toBe(2)
        expect(CarrierStructure.decode(CarrierKind.Map, 'arena', repaired).differences).toEqual([])
      })

      it('按原生字段路径和零件类型写入同名但不同形状的属性', async (): Promise<void> => {
        const fixture: Buffer = await readFile(
          new URL('../../data/projects/方法汇总/map.map', import.meta.url),
        )
        const original: readonly CarrierBinaryNode[] = CarrierStructureTest.devices(
          CarrierBinary.read(fixture),
        )
        const source: CarrierStructureSources = CarrierStructure.create(
          CarrierTs.read(`export default {
            kind: "mech", name: "机械", children: [
              { kind: "device", id: 79, type: 12, fields: { quat: [0, 0, 0, 1], ext: { quat: [90, 0, 180] } } },
              { kind: "device", id: 4, type: 22, fields: { ext: { size: [1, 2, 3] } } },
              { kind: "device", id: 132, type: 242, fields: { ext: { size: 2.5 } } }
            ]
          }`),
        )
        const created: readonly CarrierBinaryNode[] = CarrierStructureTest.devices(
          CarrierBinary.read(source.bytes),
        )
        for (const id of [79, 4, 132]) {
          const sample: CarrierBinaryNode = CarrierStructureTest.withId(original, id)
          const newDevice: CarrierBinaryNode = CarrierStructureTest.withId(created, id)
          const field: string = id === 79 ? 'quat' : 'size'
          const native: CarrierBinaryNode = CarrierNodeRead.child(
            CarrierNodeRead.child(sample, 'ext'),
            field,
          )
          const written: CarrierBinaryNode = CarrierNodeRead.child(
            CarrierNodeRead.child(newDevice, 'ext'),
            field,
          )
          expect(written.type).toBe(native.type)
          expect(written.payload.byteLength).toBe(native.payload.byteLength)
        }
        const joint: CarrierBinaryNode = CarrierStructureTest.withId(created, 79)
        const rotation: CarrierBinaryNode = CarrierNodeRead.child(joint, 'quat')
        expect(rotation.type).toBe(CarrierValue.Vector4)
        expect(Buffer.from(rotation.payload).readFloatLE(12)).toBe(1)
        expect(
          Buffer.from(
            CarrierNodeRead.child(CarrierNodeRead.child(joint, 'ext'), 'quat').payload,
          ).readFloatLE(8),
        ).toBe(180)
        const scalar: CarrierBinaryNode = CarrierStructureTest.withId(created, 132)
        expect(
          Buffer.from(
            CarrierNodeRead.child(CarrierNodeRead.child(scalar, 'ext'), 'size').payload,
          ).readFloatLE(),
        ).toBe(2.5)
        expect(CarrierStructure.decode(CarrierKind.Mech, '机械', source).differences).toEqual([])
        expect((): CarrierStructureSources =>
          CarrierStructure.create(
            CarrierTs.read(
              'export default {kind:"mech",name:"机械",children:[{kind:"device",id:0,type:1,fields:{ext:{size:1}}}]}',
            ),
          ),
        ).toThrow('新增属性缺少已知原生类型 ext.size')
      })
      it('保留未编辑的原生文件并将零件修改传递到 Hjson 和二进制', async (): Promise<void> => {
        const base: URL = new URL('../../data/projects/方法汇总/', import.meta.url)
        const sources: CarrierStructureSources = {
          bytes: await readFile(new URL('mec.mech', base)),
          index: await readFile(new URL('mec.mech_/mech.json', base), 'utf8'),
          map: Option.none(),
          devices: new Map([[0, await readFile(new URL('mec.mech_/0/device.json', base), 'utf8')]]),
        }
        const carrier: CarrierStructureRead = CarrierStructure.decode(
          CarrierKind.Mech,
          'mec',
          sources,
        )
        expect(
          CarrierStructure.encode(
            carrier.view,
            sources,
            CarrierTs.read(CarrierTsPrinter.print(carrier.view)),
          ),
        ).toBe(sources)

        const edited: CarrierStructureSources = CarrierStructure.encode(
          carrier.view,
          sources,
          CarrierTs.read(`
      export default {
        kind: "mech",
        name: "mec",
        children: [
          { kind: "device", id: 0, type: 1, fields: { pos: [-1, 2, 3], ext: {} } },
          { kind: "group", name: "装饰 / A", children: [
            { kind: "device", id: 4, type: 1, fields: { pos: [0, 0, 0] } },
          ] },
        ],
      } as const
    `),
        )
        expect(
          HjsonDocument.parse(Option.getOrThrow(Option.fromUndefinedOr(edited.devices.get(0)))),
        ).toEqual({
          type: 1,
          pos: [-1, 2, 3],
          ext: {},
        })
        const tree: ReturnType<typeof CarrierBinary.read> = CarrierBinary.read(edited.bytes)
        const node: ReturnType<typeof CarrierNodeRead.child> = CarrierNodeRead.child(tree, 'd')
        expect(Buffer.from(CarrierNodeRead.child(node, 'pos').payload).readFloatLE(0)).toBe(-1)
        const original: ReturnType<typeof CarrierNodeRead.child> = CarrierNodeRead.child(
          CarrierBinary.read(sources.bytes),
          'd',
        )
        expect(CarrierNodeRead.child(node, 'ext')).toEqual(CarrierNodeRead.child(original, 'ext'))
        const withoutFields: CarrierStructureSources = CarrierStructure.encode(
          carrier.view,
          sources,
          CarrierTs.read(
            'export default {kind:"mech",name:"mec",children:[{kind:"device",id:0,type:1,fields:{pos:[0,0,0]}}]}',
          ),
        )
        expect(
          CarrierNodeRead.child(
            CarrierNodeRead.child(CarrierBinary.read(withoutFields.bytes), 'd'),
            'ext',
          ),
        ).toEqual(CarrierNodeRead.child(original, 'ext'))
        expect(
          HjsonDocument.parse(
            Option.getOrThrow(Option.fromUndefinedOr(withoutFields.devices.get(0))),
          ),
        ).toEqual({ type: 1, pos: [0, 0, 0] })
        const reopened: CarrierStructureRead = CarrierStructure.decode(
          CarrierKind.Mech,
          'mec',
          edited,
        )
        expect(reopened.view.children).toHaveLength(2)
        expect(reopened.view.children[1]).toMatchObject({ name: '装饰 / A', children: [{ id: 4 }] })

        const removed: CarrierStructureSources = CarrierStructure.encode(reopened.view, edited, {
          ...reopened.view,
          children: reopened.view.children.slice(1),
        })
        expect(removed.devices.has(0)).toBe(false)
        expect(
          CarrierBinary.read(removed.bytes).children.map(
            (child: ReturnType<typeof CarrierBinary.read>): string => child.name,
          ),
        ).toEqual(['装饰 / A'])
      })

      it('从编辑索引重建成员并裁掉二进制中残留的零件', (): void => {
        const source: CarrierStructureSources = CarrierStructure.create(
          CarrierTs.read(`export default { kind: 'mech', name: 'test', children: [
            { kind: 'device', id: 0, type: 1, fields: { pos: [0, 0, 0], scale: 2 } },
            { kind: 'device', id: 1, type: 2, fields: { pos: [1, 0, 0] } }
          ] }`),
        )
        const index: string = '{"list":[{"n":"新分组","list":["0-1"]}]}'
        const stale: CarrierStructureSources = {
          ...source,
          index,
          devices: new Map([[0, 'type:2\npos:[0,0,0]']]),
        }
        const carrier: CarrierStructureRead = CarrierStructure.decode(
          CarrierKind.Mech,
          'test',
          stale,
        )
        const output: CarrierStructureSources = CarrierStructure.encode(
          carrier.view,
          stale,
          carrier.view,
        )
        const root: ReturnType<typeof CarrierBinary.read> = CarrierBinary.read(output.bytes)
        expect(root.children.map((node: CarrierBinaryNode): string => node.name)).toEqual([
          '新分组',
        ])
        const group: ReturnType<typeof CarrierNodeRead.child> = CarrierNodeRead.child(
          root,
          '新分组',
        )
        expect(
          group.children.map((node: CarrierBinaryNode): number =>
            CarrierNodeRead.int(node, 'index'),
          ),
        ).toEqual([0])
        const device: ReturnType<typeof CarrierNodeRead.child> = CarrierNodeRead.child(group, 'd')
        expect(device.children.map((node: CarrierBinaryNode): string => node.name)).toEqual([
          'index',
          'pos',
        ])
        expect(
          HjsonDocument.parse(Option.getOrThrow(Option.fromUndefinedOr(output.devices.get(0)))),
        ).toEqual({ type: 1, pos: [0, 0, 0] })
        expect([...output.devices.keys()]).toEqual([0])
      })

      it('拒绝 TS 中的展开和重复键', (): void => {
        expect((): ReturnType<typeof CarrierTs.read> =>
          CarrierTs.read('export default { ...other }'),
        ).toThrow('显式属性')
        expect((): ReturnType<typeof CarrierTs.read> =>
          CarrierTs.read('export default { kind: "map", kind: "mech" }'),
        ).toThrow('属性名重复')
      })

      it('删除粘连目标需同时更新最终粘连列表', (): void => {
        const source: CarrierStructureSources = CarrierStructure.create(
          CarrierTs.read(`export default {
            kind: "mech", name: "机械", children: [
              { kind: "device", id: 1, type: 1, fields: { attach: [2] } },
              { kind: "device", id: 2, type: 1, fields: {} }
            ]
          }`),
        )
        const carrier: CarrierStructureRead = CarrierStructure.decode(
          CarrierKind.Mech,
          '机械',
          source,
        )
        expect((): CarrierStructureSources =>
          CarrierStructure.encode(
            carrier.view,
            source,
            CarrierTs.read(`export default {
              kind: "mech", name: "机械", children: [
                { kind: "device", id: 1, type: 1, fields: { attach: [2] } },
                { kind: "device", id: 3, type: 1, fields: {} }
              ]
            }`),
          ),
        ).toThrow('粘连目标应是载体中的其他零件')
        const edited: CarrierStructureSources = CarrierStructure.encode(
          carrier.view,
          source,
          CarrierTs.read(`export default {
            kind: "mech", name: "机械", children: [
              { kind: "device", id: 1, type: 1, fields: { attach: [3] } },
              { kind: "device", id: 3, type: 1, fields: {} }
            ]
          }`),
        )
        expect([...edited.devices.keys()]).toEqual([1, 3])
        expect(
          HjsonDocument.parse(Option.getOrThrow(Option.fromUndefinedOr(edited.devices.get(1)))),
        ).toEqual({ type: 1, attach: [3] })
        const binary: CarrierBinaryNode = CarrierStructureTest.withId(
          CarrierStructureTest.devices(CarrierBinary.read(edited.bytes)),
          1,
        )
        expect(CarrierNodeRead.int(CarrierNodeRead.child(binary, 'attach'), 'to')).toBe(3)
      })
    })
  }

  private static devices(this: void, node: CarrierBinaryNode): readonly CarrierBinaryNode[] {
    return node.name === 'd' && node.type === CarrierValue.Int32
      ? [node]
      : node.children.flatMap(CarrierStructureTest.devices)
  }

  private static withId(nodes: readonly CarrierBinaryNode[], id: number): CarrierBinaryNode {
    return Option.getOrThrow(
      Option.fromUndefinedOr(
        nodes.find((node: CarrierBinaryNode): boolean => CarrierNodeRead.int(node, 'index') === id),
      ),
    )
  }
}
