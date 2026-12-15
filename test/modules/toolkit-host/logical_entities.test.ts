import type { MockInstance } from 'vitest'
import { expect, test, vi } from 'vitest'
import { LogicalDiagnosticKind } from '../../../src/toolkit/project/LogicalEntities.ts'

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { HjsonDocument as Hjson } from '../../../src/toolkit/foundation/hjson/HjsonDocument.ts'
import { Option, Result } from 'effect'
import {
  LogicalEntityKind,
  type LogicalDiagnostic,
  type LogicalEntity,
  type DeviceDeclaration,
  type GuidEntityDeclaration,
  type LogicalEntityQuery,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import type { EntitySnapshot } from '../../../src/toolkit/project/FileEntities.ts'
import { CarrierIndex } from '../../../src/toolkit/project/CarrierIndex.ts'
import {
  CarrierStructure,
  type StructureView,
} from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierTs } from '../../../src/toolkit/project/CarrierTs.ts'
import {
  LogicalDevice,
  LogicalCarrier,
  LogicalRoot,
  LogicalDirectory,
  LogicalRawFile,
  LogicalEntitySnapshot,
  LogicalScriptGroup,
  LogicalGuidAsset,
  CreateFileEntity,
  CreateContainer,
  MoveEntity,
  DeleteEntity,
  UpdateDeviceFields,
  UpdateCarrierStructure,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { LogicalEntitySources } from '../../../src/toolkit/workspace/state/entities/sources/LogicalEntitySources.ts'
import { EntitySources } from '../../../src/toolkit/workspace/state/entities/sources/EntitySources.ts'
import { DeviceMetadataSchema } from '../../../src/toolkit/script/language/format/device_context/DeviceMetadata.ts'
import type { EntityCandidate } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
/** @anchor logical-entity-model @anchor logical-entity-shape @anchor entity-sources @anchor entity-runtime @anchor logical-entity-operations @anchor entity-candidates */
export class LogicalEntityTests {
  private constructor() {}

  private static entity(
    snapshot: LogicalEntitySnapshot,
    kind: LogicalEntity['kind'],
    relativePath: string,
  ): LogicalEntity {
    return Option.getOrThrow(
      Option.fromNullishOr(
        snapshot.entities.find(
          (entity: LogicalEntity): boolean =>
            entity.kind === kind && entity.primaryRelativePath === relativePath,
        ),
      ),
    )
  }

  static {
    test('逻辑快照GUID查询保留筛选和冲突语义，全局检查包含未引用身份', (): void => {
      const root: LogicalRoot = new LogicalRoot(
        { primaryRelativePath: '.', files: [], directories: [{ relativePath: '.', entries: [] }] },
        Option.none(),
      )
      const assets: readonly LogicalGuidAsset[] = ['first.code', 'second.bin'].map(
        (relativePath: string): LogicalGuidAsset =>
          new LogicalGuidAsset({
            kind:
              relativePath === 'first.code'
                ? LogicalEntityKind.CodeRepositoryScript
                : LogicalEntityKind.Resource,
            primaryRelativePath: relativePath,
            parentId: root.id,
            guid: 'b'.repeat(32),
            files: [
              { relativePath, revision: '1' },
              { relativePath: relativePath + '.guid', revision: '1' },
            ],
            directories: [],
          }),
      )
      const first: LogicalGuidAsset = Option.getOrThrow(Option.fromNullishOr(assets[0]))
      const query: LogicalEntityQuery = {
        guid: Option.some(first.guid),
        kind: Option.some(LogicalEntityKind.CodeRepositoryScript),
        primaryRelativePath: Option.some(first.primaryRelativePath),
        parentId: Option.some(root.id),
      }
      const unique: LogicalEntitySnapshot = new LogicalEntitySnapshot([root, first], [])
      unique.guidIndex.requireUnique()
      assert.deepEqual(unique.query(query), [first])
      assert.deepEqual(unique.query({ ...query, guid: Option.some('c'.repeat(32)) }), [])
      assert.deepEqual(unique.query({ ...query, parentId: Option.some('missing') }), [])
      assert.deepEqual(
        unique.query({ ...query, primaryRelativePath: Option.some('missing.code') }),
        [],
      )
      assert.deepEqual(
        unique.query({ ...query, kind: Option.some(LogicalEntityKind.Resource) }),
        [],
      )
      const conflicting: LogicalEntitySnapshot = new LogicalEntitySnapshot([root, ...assets], [])
      assert.throws(
        (): void => {
          conflicting.guidIndex.requireUnique()
        },
        {
          message: 'GUID 重复: ' + first.guid,
        },
      )
      assert.throws((): readonly LogicalEntity[] => conflicting.query(query), {
        message: 'GUID 重复: ' + first.guid,
      })
      assert.deepEqual(
        conflicting.query({
          ...query,
          guid: Option.none(),
          kind: Option.none(),
          primaryRelativePath: Option.none(),
          parentId: Option.none(),
        }),
        [root, ...assets],
      )
    })

    test('实体声明限制文件覆盖与载体派生结构，零件目录对应索引 ID', (): void => {
      const asset: GuidEntityDeclaration = {
        primaryRelativePath: 'asset.png',
        parentId: 'root',
        guid: 'a'.repeat(32),
        files: [
          { relativePath: 'asset.png', revision: 'asset' },
          { relativePath: 'asset.png.guid', revision: 'guid' },
        ],
        directories: [],
      }
      assert.deepEqual(
        new LogicalGuidAsset({ ...asset, kind: LogicalEntityKind.Resource }).ownedRelativePaths,
        ['asset.png', 'asset.png.guid'],
      )
      for (const relativePath of ['asset.png.guid', 'asset.png/child', 'unrelated.bin'])
        expect(
          (): LogicalRawFile =>
            new LogicalRawFile({
              ...asset,
              files: [
                { relativePath: 'asset.png', revision: 'asset' },
                { relativePath, revision: 'invalid' },
              ],
            }),
        ).toThrow('主体范围')
      for (const relativePath of ['asset.png/child', 'unrelated.bin'])
        expect(
          (): LogicalGuidAsset =>
            new LogicalGuidAsset({
              ...asset,
              kind: LogicalEntityKind.Resource,
              files: [...asset.files, { relativePath, revision: 'invalid' }],
            }),
        ).toThrow('主体范围')
      const carrierKinds: readonly LogicalEntityKind[] = [
        LogicalEntityKind.Map,
        LogicalEntityKind.Mech,
      ]
      for (const kind of carrierKinds) {
        const primaryRelativePath: string = 'scene.' + kind
        const carrier: GuidEntityDeclaration = {
          ...asset,
          primaryRelativePath,
          files: [
            { relativePath: primaryRelativePath, revision: 'carrier' },
            { relativePath: primaryRelativePath + '.guid', revision: 'guid' },
            { relativePath: primaryRelativePath + '_/mech.json', revision: 'index' },
            { relativePath: primaryRelativePath + '_/map.json', revision: 'metadata' },
          ],
          directories: [{ relativePath: primaryRelativePath + '_', entries: [] }],
        }
        assert.equal(new LogicalCarrier({ ...carrier, kind }).ownedRelativePaths.length, 5)
        for (const relativePath of ['unrelated.bin', primaryRelativePath + '_/2/device.json'])
          expect(
            (): LogicalCarrier =>
              new LogicalCarrier({
                ...carrier,
                kind,
                files: [...carrier.files, { relativePath, revision: 'invalid' }],
              }),
          ).toThrow('主体范围')
      }
      const device: DeviceDeclaration = {
        primaryRelativePath: 'scene.map_/2',
        parentId: 'map:scene.map',
        files: [],
        directories: [{ relativePath: 'scene.map_/2', entries: [] }],
        deviceId: 2,
        deviceType: 1101,
        fields: {
          logicName: Option.none(),
          mechFileGuid: Option.none(),
          stickToBone: Option.none(),
        },
        variables: Option.none(),
      }
      assert.equal(new LogicalDevice(device).deviceId, 2)
      expect((): LogicalDevice => new LogicalDevice({ ...device, deviceId: 3 })).toThrow(
        '目录名称与索引',
      )
    })

    test('真实载体索引装配零件与有序脚本，全部文件只有一个归属', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        for (const relativePath of [
          'scene.map_',
          'scene.map_/2',
          'scene.map_/2/event_clientStart',
          'scene.map_/99',
        ])
          await files.makeDirectory(relativePath)
        await workspace.write('scene.map', Uint8Array.of(255, 0))
        await workspace.write('scene.map.guid', 'a'.repeat(32))
        await workspace.write(
          'scene.map_/mech.json',
          await readFile('test/data/projects/颜色对对碰/test.map_/mech.json', 'utf8'),
        )
        await workspace.write(
          'scene.map_/map.json',
          await readFile('test/data/projects/颜色对对碰/test.map_/map.json', 'utf8'),
        )
        await workspace.write(
          'scene.map_/2/device.json',
          await readFile('test/data/projects/颜色对对碰/test.map_/2/device.json', 'utf8'),
        )
        await workspace.write(
          'scene.map_/2/event_clientStart/list.json',
          await readFile(
            'test/data/projects/颜色对对碰/test.map_/2/event_clientStart/list.json',
            'utf8',
          ),
        )
        await workspace.write('scene.map_/2/event_clientStart/初始化基础设定.code', 'raw-source')
        await workspace.write('scene.map_/99/device.json', 'type:99')
        await workspace.write('unknown.dat', 'preserved')
        const enumerations: MockInstance<typeof workspace.platform.directory> = vi.spyOn(
          workspace.platform,
          'directory',
        )
        const { tree }: Awaited<ReturnType<ProjectFiles['capture']>> = await files.capture()
        const raw: EntitySnapshot = new EntitySources(tree).load()
        const enumerated: number = enumerations.mock.calls.length
        const snapshot: LogicalEntitySnapshot = new LogicalEntitySources(tree).load(raw)
        assert.equal(enumerated, raw.directories.length)
        assert.equal(enumerations.mock.calls.length, enumerated)
        const carrier: LogicalEntity = LogicalEntityTests.entity(
          snapshot,
          LogicalEntityKind.Map,
          'scene.map',
        )
        const device: LogicalEntity = LogicalEntityTests.entity(
          snapshot,
          LogicalEntityKind.Device,
          'scene.map_/2',
        )
        assert.equal(Option.getOrThrow(device.parentId), carrier.id)
        assert.equal(device instanceof LogicalDevice && device.deviceType === 1101, true)
        const group: LogicalEntity = LogicalEntityTests.entity(
          snapshot,
          LogicalEntityKind.ScriptGroup,
          'scene.map_/2/event_clientStart',
        )
        assert.equal(
          group instanceof LogicalScriptGroup &&
            Option.getOrThrow(Option.fromNullishOr(group.entries[0])).name,
          '初始化基础设定',
        )
        assert.equal(
          snapshot.diagnostics.some(
            (diagnostic: LogicalDiagnostic): boolean =>
              diagnostic.kind === LogicalDiagnosticKind.UnindexedDevice,
          ),
          true,
        )
        assert.equal(
          snapshot.diagnostics.filter(
            (diagnostic: LogicalDiagnostic): boolean =>
              diagnostic.kind === LogicalDiagnosticKind.MissingDevice,
          ).length,
          2,
        )
        const owned: readonly string[] = snapshot.entities.flatMap(
          (entity: LogicalEntity): readonly string[] => entity.ownedRelativePaths,
        )
        assert.equal(new Set(owned).size, owned.length)
        assert.equal(owned.includes('unknown.dat'), true)
        assert.equal(owned.includes('scene.map_/99/device.json'), true)
        expect(
          (): LogicalEntitySnapshot =>
            new LogicalEntitySnapshot([...snapshot.entities, snapshot.entity('root')], []),
        ).toThrow('重复实体身份')
        const conflicting: LogicalRawFile = new LogicalRawFile({
          primaryRelativePath: 'scene.map',
          parentId: 'root',
          files: [{ relativePath: 'scene.map', revision: 'conflict' }],
          directories: [],
        })
        expect(
          (): LogicalEntitySnapshot =>
            new LogicalEntitySnapshot([...snapshot.entities, conflicting], []),
        ).toThrow('重复文件归属')
        const invalidParent: LogicalRawFile = new LogicalRawFile({
          primaryRelativePath: 'extra.bin',
          parentId: 'missing',
          files: [{ relativePath: 'extra.bin', revision: 'missing' }],
          directories: [],
        })
        assert.throws(
          (): LogicalEntitySnapshot =>
            new LogicalEntitySnapshot([...snapshot.entities, invalidParent], []),
        )
        const actualDevice: LogicalDevice = device.require(LogicalDevice)
        const wrongParent: LogicalDevice = new LogicalDevice({
          primaryRelativePath: '2',
          files: [{ relativePath: '2/device.json', revision: 'invalid' }],
          directories: [{ relativePath: '2', entries: ['2/device.json'] }],
          deviceId: actualDevice.deviceId,
          deviceType: actualDevice.deviceType,
          fields: actualDevice.fields,
          variables: actualDevice.variables,
          parentId: 'root',
        })
        expect(
          (): LogicalEntitySnapshot =>
            new LogicalEntitySnapshot([snapshot.entity('root'), wrongParent], []),
        ).toThrow('实体类型不符')
        expect(
          (): LogicalDirectory =>
            new LogicalDirectory({
              primaryRelativePath: 'unknown.dat',
              parentId: 'root',
              files: [{ relativePath: 'unknown.dat', revision: 'invalid' }],
              directories: [],
            }),
        ).toThrow('主体形状')
        expect(
          (): LogicalRoot =>
            new LogicalRoot(
              {
                primaryRelativePath: 'other',
                files: [],
                directories: [{ relativePath: 'other', entries: [] }],
              },
              Option.none(),
            ),
        ).toThrow('工程根')
      } finally {
        await workspace.close()
      }
    })

    test('创建、移动、删除资源保留身份与伴生原文，候选准备零写入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const before: number = workspace.writtenBytes()
          const candidate: EntityCandidate = service.prepareOperation(
            service.logicalSnapshot(),
            new CreateFileEntity(
              'root',
              LogicalEntityKind.Resource,
              'asset.png',
              Uint8Array.of(255, 0),
            ),
          )
          assert.equal(workspace.writtenBytes(), before)
          await service.commit(candidate)
          const asset: LogicalEntity = LogicalEntityTests.entity(
            service.logicalSnapshot(),
            LogicalEntityKind.Resource,
            'asset.png',
          )
          assert.equal(asset instanceof LogicalGuidAsset && asset.guid.length, 32)
          const metadata: Uint8Array = files.current.read('asset.png.guid')
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new CreateContainer('root', LogicalEntityKind.Directory, 'assets'),
            ),
          )
          const directory: LogicalEntity = LogicalEntityTests.entity(
            service.logicalSnapshot(),
            LogicalEntityKind.Directory,
            'assets',
          )
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new MoveEntity(asset.id, directory.id, 'renamed.png'),
            ),
          )
          assert.deepEqual(files.current.read('assets/renamed.png.guid'), metadata)
          const moved: LogicalEntity = LogicalEntityTests.entity(
            service.logicalSnapshot(),
            LogicalEntityKind.Resource,
            'assets/renamed.png',
          )
          assert.equal(
            moved instanceof LogicalGuidAsset && moved.guid,
            asset instanceof LogicalGuidAsset && asset.guid,
          )
          await service.commit(
            service.prepareOperation(service.logicalSnapshot(), new DeleteEntity(directory.id)),
          )
          assert.equal(service.logicalSnapshot().entities.length, 1)
        })()
      } finally {
        await workspace.close()
      }
    })

    test('脚本实体拒绝 UTF-16 字节输入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const source: Buffer = Buffer.from(
          '\uFEFFbegincodeV2\nname:Target\nlines:\nendcode\n',
          'utf16le',
        )
        await workspace.write('target.code', source)
        await workspace.write('target.code.guid', 'a'.repeat(32))
        await assert.rejects(
          async (): Promise<void> => {
            await using service: ProjectEntities = await ProjectEntities.make(
              workspace.files,
              Option.none(),
            )
            service.scripts(service.logicalSnapshot(), ['code-repo-script:target.code'])
          },
          // eslint-disable-next-line toolkit-test-regex/usage -- Node 的 UTF-8 输入错误按大小写无关的外部诊断核对。
          /encoded data was not valid for encoding utf-8/iu,
        )
      } finally {
        await workspace.close()
      }
    })

    test('成员通过载体结构编辑，独立元数据写入保留未知字段', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await files.makeDirectory('scene.mech_')
        const empty: StructureView = CarrierTs.read(
          'export default {kind:"mech",name:"scene",children:[]}',
        )
        await workspace.write('scene.mech', CarrierStructure.create(empty).bytes)
        await workspace.write('scene.mech.guid', 'b'.repeat(32))
        await workspace.write('scene.mech_/mech.json', '# 索引\nlist: []\nunknown: retained\n')
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const carrier: LogicalCarrier = LogicalEntityTests.entity(
            service.logicalSnapshot(),
            LogicalEntityKind.Mech,
            'scene.mech',
          ).require(LogicalCarrier)
          const view: Awaited<Awaited<ReturnType<ProjectEntities['carrierView']>>> =
            service.carrierView(service.logicalSnapshot(), carrier)
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new UpdateCarrierStructure(
                carrier.id,
                view.structure.view,
                view.sources,
                CarrierTs.read(
                  'export default {kind:"mech",name:"scene",children:[{kind:"device",id:3,type:1101,fields:{}}]}',
                ),
              ),
            ),
          )
          const device: LogicalEntity = LogicalEntityTests.entity(
            service.logicalSnapshot(),
            LogicalEntityKind.Device,
            'scene.mech_/3',
          )
          await workspace.write(
            'scene.mech_/3/device.json',
            'type:1101\next:{ logicName:"original", unknown:"keep" }\ncustom:keep',
          )
          await service.refresh(['scene.mech_/3/device.json'])
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new UpdateDeviceFields(device.id, {
                logicName: Option.some('modified'),
                mechFileGuid: Option.none(),
                stickToBone: Option.none(),
              }),
            ),
          )
          const updated: string = new TextDecoder().decode(
            files.current.read('scene.mech_/3/device.json'),
          )
          assert.equal(updated.includes('custom: keep'), true)
          assert.equal(updated.includes('unknown: keep'), true)
          assert.deepEqual(
            CarrierIndex.read(new TextDecoder().decode(files.current.read('scene.mech_/mech.json')))
              .entries,
            [{ deviceId: 3, deviceType: 1101 }],
          )
          const forbidden: Result.Result<EntityCandidate, unknown> = await Promise.resolve()
            .then((): ReturnType<typeof service.prepareOperation> =>
              service.prepareOperation(
                service.logicalSnapshot(),
                new MoveEntity(carrier.id, 'root', 'other.mech'),
              ),
            )
            .then(Result.succeed, Result.fail)
          assert.equal(forbidden._tag, 'Failure')
          const independentDelete: Result.Result<EntityCandidate, unknown> = await Promise.resolve()
            .then((): ReturnType<typeof service.prepareOperation> =>
              service.prepareOperation(service.logicalSnapshot(), new DeleteEntity(device.id)),
            )
            .then(Result.succeed, Result.fail)
          assert.equal(independentDelete._tag, 'Failure')
          const snapshot: LogicalEntitySnapshot = service.logicalSnapshot()
          const current: Awaited<Awaited<ReturnType<ProjectEntities['carrierView']>>> =
            service.carrierView(snapshot, snapshot.entity(carrier.id).require(LogicalCarrier))
          await service.commit(
            service.prepareOperation(
              snapshot,
              new UpdateCarrierStructure(
                carrier.id,
                current.structure.view,
                current.sources,
                empty,
              ),
            ),
          )
          assert.deepEqual(
            CarrierIndex.read(new TextDecoder().decode(files.current.read('scene.mech_/mech.json')))
              .entries,
            [],
          )
        })()
      } finally {
        await workspace.close()
      }
    })
  }
}

/** @anchor logical-entity-model @anchor logical-entity-formats */
export class EntityFormatTests {
  private constructor() {}
  static {
    test('嵌套索引按声明顺序展开并拒绝重复 ID 和非法值', (): void => {
      const index: CarrierIndex = CarrierIndex.read(
        '# 说明\nlist:[{n:"group", list:["2-1101", {n:"nested", list:["3-1110"]}]}, "4-1100"]\nunknown:retained\n',
      )
      assert.deepEqual(index.entries, [
        { deviceId: 2, deviceType: 1101 },
        { deviceId: 3, deviceType: 1110 },
        { deviceId: 4, deviceType: 1100 },
      ])
      assert.throws((): CarrierIndex => CarrierIndex.read('list:["0--1"]'))
      assert.throws((): CarrierIndex => CarrierIndex.read('list:["0-1", "0-2"]'))
      assert.throws((): CarrierIndex => CarrierIndex.read('missing:[]'))
    })

    test('Hjson 可选字段删除与注释往返，不变内容逐字保持', (): void => {
      const source: string =
        '# 零件\ntype:1101\next:\n{\n # 名称\n logicName:before\n unknown:keep\n}\nstickToBone:bone\ncustom:[1,2,3]\n'
      const same: string = DeviceMetadataSchema.update(source, {
        logicName: Option.some('before'),
        mechFileGuid: Option.none(),
        stickToBone: Option.some('bone'),
      })
      assert.equal(same, source)
      const edited: string = DeviceMetadataSchema.update(source, {
        logicName: Option.none(),
        mechFileGuid: Option.none(),
        stickToBone: Option.none(),
      })
      const parsed: unknown = Hjson.parse(edited)
      assert.deepEqual(parsed, { type: 1101, ext: { unknown: 'keep' }, custom: [1, 2, 3] })
      assert.equal(edited.includes('# 零件'), true)
    })
  }
}
