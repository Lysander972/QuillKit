import { ScriptOrigin } from '../../../src/toolkit/project/LogicalEntities.ts'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { expect, test, vi, type MockInstance } from 'vitest'
import assert from 'node:assert/strict'
import { HjsonDocument as Hjson } from '../../../src/toolkit/foundation/hjson/HjsonDocument.ts'
import { Option, Result } from 'effect'
import {
  CreateCarrier,
  CreateContainer,
  CreateFileEntity,
  DeleteEntity,
  LogicalDevice,
  LogicalRoot,
  LogicalScriptGroup,
  MoveEntity,
  UpdateBytes,
  UpdateCarrierStructure,
  UpdateDeviceFields,
  UpdateScript,
  UpdateScriptList,
  UpdateSettings,
  UpdateVariables,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import {
  CarrierStructure,
  type StructureView,
} from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierTs } from '../../../src/toolkit/project/CarrierTs.ts'
import type {
  EntityFileDeclaration,
  LogicalEntity,
  LogicalEntityOperation,
  LogicalEntitySnapshot,
  LogicalScriptEntry,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import { EntityChange } from '../../../src/toolkit/workspace/state/entities/transactions/EntityChange.ts'
import type { ScriptEntity } from '../../../src/toolkit/workspace/state/entities/formats/ScriptEntity.ts'
import {
  ProjectEntities,
  type EntityCandidate,
} from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import type { FileMetadata } from '../../../src/toolkit/workspace/state/files/FileContracts.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'

/** @anchor logical-entity-operations @anchor logical-update-operations @anchor logical-script-model */
export class LogicalOperationTests {
  private constructor() {}

  private static entity(snapshot: LogicalEntitySnapshot, relativePath: string): LogicalEntity {
    return Option.getOrThrow(
      Option.fromNullishOr(
        snapshot.entities.find(
          (entity: LogicalEntity): boolean => entity.primaryRelativePath === relativePath,
        ),
      ),
    )
  }

  static {
    test.each([false, true])(
      '并行写入独立正文，收尾反映真实磁盘（冲突=%s）',
      async (conflict: boolean): Promise<void> => {
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        const leftEntered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const rightEntered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const releaseRight: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const rightFinished: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const write: PlatformFiles['write'] = workspace.platform.write.bind(workspace.platform)
        const calls: string[] = []
        const gate: MockInstance<PlatformFiles['write']> = vi.spyOn(workspace.platform, 'write')
        gate.mockImplementation(
          async (...args: Parameters<PlatformFiles['write']>): Promise<string> => {
            const [relativePath]: typeof args = args
            calls.push(relativePath)
            // 强制右侧正文先进入。每个正文只依赖自身 GUID，两个写入分支应独立推进。
            if (relativePath === 'left.code.guid') await rightEntered.promise
            if (relativePath === 'left.code') {
              leftEntered.resolve(true)
              await release.promise
            }
            if (relativePath === 'right.code') {
              rightEntered.resolve(true)
              await releaseRight.promise
            }
            try {
              return await write(...args)
            } finally {
              if (relativePath === 'right.code') rightFinished.resolve(true)
            }
          },
        )
        try {
          await (async (): Promise<void> => {
            await using entities: ProjectEntities = await ProjectEntities.make(
              workspace.files,
              Option.none(),
            )
            const before: LogicalEntitySnapshot = entities.logicalSnapshot()
            const operations: readonly CreateFileEntity[] = ['left', 'right'].map(
              (name: string): CreateFileEntity =>
                new CreateFileEntity(
                  'root',
                  LogicalEntityKind.CodeRepositoryScript,
                  name + '.code',
                  Buffer.from('begincodeV2\nname:' + name + '\nlines:\nendcode'),
                  Option.none(),
                ),
            )
            const candidate: EntityCandidate = entities.prepareOperations(before, '.', operations, {
              files: [],
              directories: [],
              fixedInputs: [],
            })
            await (async (): Promise<void> => {
              const transaction: ReturnType<ProjectEntities['commit']> = entities.commit(candidate)
              const commit: Promise<Result.Result<Awaited<typeof transaction>, Error>> =
                Promise.resolve()
                  .then((): typeof transaction => transaction)
                  .then(Result.succeed, Result.fail)
              const timeout: AbortController = new AbortController()
              try {
                await Promise.race([
                  Promise.all([leftEntered.promise, rightEntered.promise]),
                  commit.then((): never => {
                    throw new Error('两侧正文进入写入前事务已结束')
                  }),
                  setTimeout(4000, undefined, { signal: timeout.signal }).then((): never => {
                    throw new Error('等待第二项正文写入超时')
                  }),
                ])
                await Promise.all(
                  ['left.code.guid', 'right.code.guid'].map(
                    (relativePath: string): Promise<Buffer> =>
                      readFile(join(workspace.fullPath, relativePath)),
                  ),
                )
                if (conflict)
                  await workspace.write('right.code', 'begincodeV2\nname:outside\nlines:\nendcode')
                releaseRight.resolve(true)
                await rightFinished.promise
                await assert.rejects(readFile(join(workspace.fullPath, 'left.code')), {
                  code: 'ENOENT',
                })
              } finally {
                timeout.abort()
                rightEntered.resolve(true)
                releaseRight.resolve(true)
                release.resolve(true)
                await commit
              }
              assert.equal(Result.isFailure(await commit), conflict)
            })()
            const after: LogicalEntitySnapshot = entities.logicalSnapshot()
            assert.equal(
              LogicalOperationTests.entity(after, 'left.code').kind,
              LogicalEntityKind.CodeRepositoryScript,
            )
            assert.equal(
              LogicalOperationTests.entity(after, 'right.code').kind,
              LogicalEntityKind.CodeRepositoryScript,
            )
          })()
          assert.deepEqual(calls.slice(0, 2).sort(), ['left.code.guid', 'right.code.guid'])
          assert.deepEqual(calls.slice(2), ['right.code', 'left.code'])
          assert.equal(
            await readFile(join(workspace.fullPath, 'left.code'), 'utf8'),
            'begincodeV2\nname:left\nlines:\nendcode',
          )
          assert.equal(
            await readFile(join(workspace.fullPath, 'right.code'), 'utf8'),
            'begincodeV2\nname:' + (conflict ? 'outside' : 'right') + '\nlines:\nendcode',
          )
        } finally {
          releaseRight.resolve(true)
          release.resolve(true)
          gate.mockRestore()
          await workspace.close()
        }
      },
    )

    test('地图配置按原生类型校验，提交写出有效地图设置', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          const snapshot: LogicalEntitySnapshot = service.logicalSnapshot()
          assert.throws(
            (): CreateCarrier =>
              new CreateCarrier(
                'root',
                CarrierTs.read(
                  'export default {kind:"map",name:"scene",settings:{groundType:"invalid"},children:[]}',
                ),
              ),
          )
          await service.commit(
            service.prepareOperation(
              snapshot,
              new CreateCarrier(
                'root',
                CarrierTs.read(
                  'export default {kind:"map",name:"scene",settings:{groundType:4},children:[]}',
                ),
              ),
            ),
          )
          assert.equal(
            LogicalOperationTests.entity(service.logicalSnapshot(), 'scene.map').kind,
            'map',
          )
        })()
        assert.deepEqual(
          Hjson.parse(await readFile(workspace.fullPath + '/scene.map_/map.json', 'utf8')),
          {
            version: 1,
            setting: { groundType: 4 },
          },
        )
      } finally {
        await workspace.close()
      }
    })

    test('候选创建、覆盖和移动拒绝绕过文件尾部合同', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const source: string = 'begincodeV2\nname:原名\nlines:\nendcode'
        await workspace.files.makeDirectory('staged')
        await workspace.write('existing.code', source)
        await workspace.write('staged/legacy.code', source + '\n')
        await workspace.files.capture()
        const existing: FileMetadata = Option.getOrThrow(
          workspace.files.current.find('existing.code'),
        )
        const legacy: FileMetadata = Option.getOrThrow(
          workspace.files.current.find('staged/legacy.code'),
        )
        const candidate: EntityChange = EntityChange.open(
          workspace.files.current,
          '.',
          [existing, legacy],
          [{ relativePath: 'staged', entries: ['staged/legacy.code'] }],
        )
        expect((): void => {
          candidate.write('existing.code', source + '\n')
        }).toThrow('文件输出不得以换行结束')
        expect((): void => {
          candidate.create('staged/draft.ts', new TextEncoder().encode('const value = 1;\n \t'))
        }).toThrow('文件输出不得以换行结束')
        expect((): void => {
          candidate.create('staged/draft.json', '{\r\n"name":"原名"}')
        }).toThrow('文件必须使用 LF 换行')
        assert.throws((): void => {
          candidate.create('staged/draft.json', Uint8Array.of(0xc3, 0x28))
        }, TypeError)
        expect((): void => {
          candidate.create('staged/draft.tsx', '<html></html>\n')
        }).toThrow('文件输出不得以换行结束')
        expect((): void => {
          candidate.rename('staged/legacy.code', 'staged/renamed.code')
        }).toThrow('文件输出不得以换行结束')
        assert.equal(candidate.readText('existing.code'), source)
        assert.deepEqual(await candidate.commit(workspace.files), [])
      } finally {
        await workspace.close()
      }
    })

    test('载体、脚本清单、仓库引用、变量和设置完成显式操作闭环', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await workspace.write(
          'setting.json',
          '# setting\nguid:project\nname:original\nmainMap:scene\nunknown:keep\n',
        )
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new CreateCarrier(
                'root',
                CarrierTs.read(
                  'export default {kind:"mech",name:"ship",children:[{kind:"device",id:2,type:1101,fields:{}}]}',
                ),
              ),
            ),
          )
          const device: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'ship.mech_/2',
          )
          assert.ok(device instanceof LogicalDevice)
          assert.equal(Option.isNone(device.variables), true)
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new UpdateVariables(
                device.id,
                Option.some([{ name: 'count', typeName: 'Long', comment: Option.some('counter') }]),
              ),
            ),
          )
          const before: number = workspace.writtenBytes()
          assert.equal(
            (
              await service.commit(
                service.prepareOperation(
                  service.logicalSnapshot(),
                  new UpdateVariables(
                    device.id,
                    Option.some([
                      { name: 'count', typeName: 'Long', comment: Option.some('counter') },
                    ]),
                  ),
                ),
              )
            ).written,
            false,
          )
          assert.equal(workspace.writtenBytes(), before)
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new CreateContainer(device.id, LogicalEntityKind.ScriptGroup, 'scripts'),
            ),
          )
          const group: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'ship.mech_/2/scripts',
          )
          const source: string = 'begincode\nname:method\nlines:\n\nendcode'
          const marked: Uint8Array = new TextEncoder().encode('\uFEFF' + source + '\n\n')
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new CreateFileEntity(group.id, LogicalEntityKind.InlineScript, 'first', marked),
            ),
          )
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new CreateFileEntity(
                group.id,
                LogicalEntityKind.InlineScript,
                'second',
                new TextEncoder().encode(source),
              ),
            ),
          )
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new CreateFileEntity(
                'root',
                LogicalEntityKind.CodeRepositoryScript,
                'shared.code',
                marked,
              ),
            ),
          )
          assert.deepEqual(
            files.current.read('ship.mech_/2/scripts/first.code'),
            new TextEncoder().encode(source),
          )
          assert.deepEqual(files.current.read('shared.code'), new TextEncoder().encode(source))
          const updatedSource: string = 'begincode\nname:更新\nlines:\nendcode'
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new UpdateScript(
                'inline-script:ship.mech_/2/scripts/first.code',
                '\uFEFF' + updatedSource + '\n',
              ),
            ),
          )
          assert.deepEqual(
            files.current.read('ship.mech_/2/scripts/first.code'),
            new TextEncoder().encode(updatedSource),
          )
          const second: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'ship.mech_/2/scripts/second.code',
          )
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new MoveEntity(second.id, group.id, 'renamed'),
            ),
          )
          assert.equal(
            new TextDecoder().decode(files.current.read('ship.mech_/2/scripts/renamed.code')),
            source,
          )
          const current: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'ship.mech_/2/scripts',
          )
          assert.ok(current instanceof LogicalScriptGroup)
          const currentSnapshot: LogicalEntitySnapshot = service.logicalSnapshot()
          const inlineId: string = LogicalOperationTests.entity(
            currentSnapshot,
            'ship.mech_/2/scripts/renamed.code',
          ).id
          const repositoryId: string = LogicalOperationTests.entity(
            currentSnapshot,
            'shared.code',
          ).id
          const scripts: readonly ScriptEntity[] = service.scripts(currentSnapshot, [
            inlineId,
            repositoryId,
            inlineId,
          ])
          assert.deepEqual(
            scripts.map((script: ScriptEntity): string => script.id),
            [inlineId, repositoryId],
          )
          const inline: ScriptEntity = Option.getOrThrow(Option.fromNullishOr(scripts[0]))
          const repositoryScript: ScriptEntity = Option.getOrThrow(Option.fromNullishOr(scripts[1]))
          assert.equal(inline.ast.header.name, 'method')
          assert.equal(repositoryScript.ast.header.name, 'method')
          assert.deepEqual(
            inline.baseline.files.map((file: EntityFileDeclaration): string => file.relativePath),
            ['ship.mech_/2/scripts/renamed.code', 'ship.mech_/2/scripts/list.json'],
          )
          assert.deepEqual(
            repositoryScript.baseline.files.map(
              (file: EntityFileDeclaration): string => file.relativePath,
            ),
            ['shared.code', 'shared.code.guid'],
          )
          assert.equal(repositoryScript.originals[0], files.current.content('shared.code'))
          assert.deepEqual(files.current.read('shared.code'), new TextEncoder().encode(source))
          const renamed: LogicalScriptEntry = Option.getOrThrow(
            Option.fromNullishOr(
              current.entries.find(
                (entry: LogicalScriptEntry): boolean => entry.name === 'renamed',
              ),
            ),
          )
          const repository: LogicalScriptEntry = {
            name: 'shared',
            origin: ScriptOrigin.Repository,
            guid: Option.some(new TextDecoder().decode(files.current.read('shared.code.guid'))),
            private: true,
            relativePath: Option.none(),
          }
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new UpdateScriptList(group.id, [repository, renamed]),
            ),
          )
          const reordered: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'ship.mech_/2/scripts',
          )
          assert.ok(reordered instanceof LogicalScriptGroup)
          assert.deepEqual(
            reordered.entries.map((entry: LogicalScriptEntry): string => entry.name),
            ['shared', 'renamed'],
          )
          assert.equal(
            service
              .logicalSnapshot()
              .entities.some((entity: LogicalEntity): boolean =>
                entity.primaryRelativePath.endsWith('/first.code'),
              ),
            false,
          )
          const shared: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'shared.code',
          )
          await service.commit(
            service.prepareOperation(service.logicalSnapshot(), new DeleteEntity(shared.id)),
          )
          assert.equal(
            new TextDecoder()
              .decode(files.current.read('ship.mech_/2/scripts/list.json'))
              .includes('shared'),
            true,
          )
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new UpdateVariables(device.id, Option.none()),
            ),
          )
          const withoutVariables: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'ship.mech_/2',
          )
          assert.ok(withoutVariables instanceof LogicalDevice)
          assert.equal(Option.isNone(withoutVariables.variables), true)
          await service.commit(
            service.prepareOperation(
              service.logicalSnapshot(),
              new UpdateSettings('root', 'renamed', 'newMap'),
            ),
          )
          const root: LogicalEntity = LogicalOperationTests.entity(service.logicalSnapshot(), '.')
          assert.ok(root instanceof LogicalRoot)
          assert.equal(Option.getOrThrow(root.settings).name, 'renamed')
          assert.equal(Option.getOrThrow(root.settings).guid, 'project')
          assert.equal(
            new TextDecoder().decode(files.current.read('setting.json')).includes('unknown: keep'),
            true,
          )
        })()
      } finally {
        await workspace.close()
      }
    })

    test('脚本批次使用同一代 GUID 和正文，刷新时统一更新身份', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await workspace.write('first.code', 'begincode\nname:first\nlines:\nendcode\n')
        await workspace.write('first.code.guid', 'a'.repeat(32))
        await workspace.write('second.code', 'begincode\nname:second\nlines:\nendcode\n')
        await workspace.write('second.code.guid', 'b'.repeat(32))
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const snapshot: LogicalEntitySnapshot = service.logicalSnapshot()
          const ids: readonly string[] = [
            LogicalOperationTests.entity(snapshot, 'first.code').id,
            LogicalOperationTests.entity(snapshot, 'second.code').id,
          ]
          await workspace.write('first.code.guid', 'c'.repeat(32))
          const before: readonly ScriptEntity[] = service.scripts(snapshot, ids)
          assert.deepEqual(
            before.map((script: ScriptEntity): string => script.ast.header.name),
            ['first', 'second'],
          )
          assert.ok(Option.isSome(snapshot.guidIndex.find('a'.repeat(32))))
          await service.refresh(['first.code.guid'])
          const scripts: readonly ScriptEntity[] = service.scripts(service.logicalSnapshot(), ids)
          const updated: LogicalEntitySnapshot = service.logicalSnapshot()
          assert.ok(Option.isSome(updated.guidIndex.find('c'.repeat(32))))
          assert.ok(Option.isNone(updated.guidIndex.find('a'.repeat(32))))
          assert.deepEqual(
            scripts.map((script: ScriptEntity): string => script.ast.header.name),
            ['first', 'second'],
          )
          const [latest]: readonly ScriptEntity[] = scripts
          const companion: NonNullable<typeof latest>['originals'][number] = Option.getOrThrow(
            Option.fromUndefinedOr(latest?.originals[1]),
          )
          assert.equal(companion.fileRelativePath, 'first.code.guid')
          assert.deepEqual(companion.copyBytes(), new TextEncoder().encode('c'.repeat(32)))
          const historical: readonly ScriptEntity[] = service.scripts(snapshot, ids)
          assert.deepEqual(
            Option.getOrThrow(Option.fromUndefinedOr(historical[0]?.originals[1])).copyBytes(),
            new TextEncoder().encode('a'.repeat(32)),
          )
        })()
      } finally {
        await workspace.close()
      }
    })

    test('目录移动保留空目录与受管文件，过期目录基准阻止任何写入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await files.makeDirectory('assets')
        await files.makeDirectory('assets/empty')
        await workspace.write('assets/nested.png', Uint8Array.of(9, 8))
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const directory: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'assets',
          )
          const candidate: EntityCandidate = service.prepareOperation(
            service.logicalSnapshot(),
            new MoveEntity(directory.id, 'root', 'renamed'),
          )
          await service.commit(candidate)
          assert.deepEqual(files.current.read('renamed/nested.png'), Uint8Array.of(9, 8))
          assert.deepEqual(files.current.directory('renamed/empty'), [])
          const current: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'renamed',
          )
          const stale: EntityCandidate = service.prepareOperation(
            service.logicalSnapshot(),
            new DeleteEntity(current.id),
          )
          await workspace.write('renamed/added.png', Uint8Array.of(7))
          await service.refresh(['renamed/added.png'])
          const before: number = workspace.writtenBytes()
          const rejected: Result.Result<
            Awaited<ReturnType<ProjectEntities['commit']>>,
            unknown
          > = await Promise.resolve()
            .then((): ReturnType<typeof service.commit> => service.commit(stale))
            .then(Result.succeed, Result.fail)
          assert.equal(rejected._tag, 'Failure')
          assert.equal(workspace.writtenBytes(), before)
          assert.deepEqual(files.current.read('renamed/added.png'), Uint8Array.of(7))
          const added: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'renamed/added.png',
          )
          assert.equal(added.primaryRelativePath, 'renamed/added.png')
        })()
      } finally {
        await workspace.close()
      }
    })

    const ship: StructureView = CarrierTs.read(
      'export default {kind:"mech",name:"ship",children:[{kind:"device",id:2,type:1101,fields:{}}]}',
    )
    test.each([
      {
        name: '创建的父目录成员',
        operation: new CreateContainer('directory:assets', LogicalEntityKind.Directory, 'created'),
        changedRelativePath: 'assets/added.png',
        content: 'external',
        conflict: '候选目录基准已变化: assets',
      },
      {
        name: '创建零件的载体索引',
        operation: new UpdateCarrierStructure(
          'mech:ship.mech',
          ship,
          CarrierStructure.create(ship),
          CarrierTs.read(
            'export default {kind:"mech",name:"ship",children:[{kind:"device",id:2,type:1101,fields:{}},{kind:"device",id:3,type:1101,fields:{}}]}',
          ),
        ),
        changedRelativePath: 'ship.mech_/mech.json',
        content: 'list:["2-1101"]\nunknown:changed',
        conflict: '候选文件基准已变化: ship.mech_/mech.json',
      },
      {
        name: '删除零件的父级索引',
        operation: new UpdateCarrierStructure(
          'mech:ship.mech',
          ship,
          CarrierStructure.create(ship),
          { ...ship, children: [] },
        ),
        changedRelativePath: 'ship.mech_/mech.json',
        content: 'list:["2-1101"]\nunknown:changed',
        conflict: '候选文件基准已变化: ship.mech_/mech.json',
      },
      {
        name: '删除目录的子树文件',
        operation: new DeleteEntity('directory:assets'),
        changedRelativePath: 'assets/image.png',
        content: 'changed',
        conflict: '候选文件基准已变化: assets/image.png',
      },
      {
        name: '移动的来源父目录',
        operation: new MoveEntity(
          'resource:assets/image.png',
          'directory:destination',
          'image.png',
        ),
        changedRelativePath: 'assets/added.png',
        content: 'external',
        conflict: '候选目录基准已变化: assets',
      },
      {
        name: '移动的目标父目录',
        operation: new MoveEntity(
          'resource:assets/image.png',
          'directory:destination',
          'image.png',
        ),
        changedRelativePath: 'destination/added.png',
        content: 'external',
        conflict: '候选目录基准已变化: destination',
      },
    ])(
      '文件代切换后拒绝过期的 $name',
      async (scenario: {
        readonly name: string
        readonly operation: LogicalEntityOperation
        readonly changedRelativePath: string
        readonly content: string
        readonly conflict: string
      }): Promise<void> => {
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        const files: ProjectFiles = workspace.files
        try {
          for (const relativePath of ['assets', 'destination', 'ship.mech_', 'ship.mech_/2'])
            await files.makeDirectory(relativePath)
          await workspace.write('assets/image.png', Uint8Array.of(1))
          await workspace.write('assets/image.png.guid', 'a'.repeat(32))
          await workspace.write('ship.mech', CarrierStructure.create(ship).bytes)
          await workspace.write('ship.mech.guid', 'b'.repeat(32))
          await workspace.write('ship.mech_/mech.json', 'list:["2-1101"]')
          await workspace.write('ship.mech_/2/device.json', 'type:1101')
          await (async (): Promise<void> => {
            await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
            const baseline: LogicalEntitySnapshot = service.logicalSnapshot()
            await workspace.write(scenario.changedRelativePath, scenario.content)
            assert.equal(service.logicalSnapshot(), baseline)
            const candidate: EntityCandidate = service.prepareOperation(
              baseline,
              scenario.operation,
            )
            await service.refresh([scenario.changedRelativePath])
            const written: number = workspace.writtenBytes()
            await assert.rejects(service.commit(candidate), { code: 'baseline-conflict' })
            assert.equal(workspace.writtenBytes(), written)
            assert.equal(
              await readFile(join(workspace.fullPath, scenario.changedRelativePath), 'utf8'),
              scenario.content,
            )
          })()
        } finally {
          await workspace.close()
        }
      },
    )

    test('目标 GUID 发布失败时保留来源，目标正文没有暴露给外部刷新', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await workspace.write('image.png', Uint8Array.of(1, 2))
        await workspace.write('image.png.guid', 'a'.repeat(32))
        await files.makeDirectory('assets')
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const asset: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'image.png',
          )
          const target: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'assets',
          )
          const candidate: EntityCandidate = service.prepareOperation(
            service.logicalSnapshot(),
            new MoveEntity(asset.id, target.id, 'image.png'),
          )
          const write: ProjectFiles['write'] = files.write.bind(files)
          vi.spyOn(files, 'write').mockImplementation(
            (...args: Parameters<ProjectFiles['write']>): Promise<string> =>
              args[0] === 'assets/image.png.guid'
                ? Promise.reject(new Error('injected target failure'))
                : write(...args),
          )
          const failed: Result.Result<
            Awaited<ReturnType<ProjectEntities['commit']>>,
            unknown
          > = await Promise.resolve()
            .then((): ReturnType<typeof service.commit> => service.commit(candidate))
            .then(Result.succeed, Result.fail)
          assert.equal(failed._tag, 'Failure')
          assert.deepEqual(files.current.read('image.png'), Uint8Array.of(1, 2))
          assert.deepEqual(files.current.directory('assets'), [])
          assert.equal(
            new TextDecoder().decode(files.current.read('image.png.guid')),
            'a'.repeat(32),
          )
          const after: LogicalEntitySnapshot = service.logicalSnapshot()
          assert.equal(LogicalOperationTests.entity(after, 'image.png').id, asset.id)
          assert.deepEqual(after.diagnostics, [])
        })()
      } finally {
        await workspace.close()
      }
    })

    test('主动刷新派生目录更新逻辑快照并保持历史隔离', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await files.makeDirectory('ship.mech_')
        await files.makeDirectory('ship.mech_/2')
        await workspace.write('ship.mech', Uint8Array.of(1))
        await workspace.write('ship.mech.guid', 'a'.repeat(32))
        await workspace.write('ship.mech_/mech.json', 'list:["2-1101"]')
        await workspace.write('image.png', Uint8Array.of(1))
        await workspace.write('image.png.guid', 'b'.repeat(32))
        await workspace.write(
          'ship.mech_/2/device.json',
          Hjson.stringify({ type: 1101, ext: { logicName: 'before' } }),
        )
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const original: LogicalEntitySnapshot = service.logicalSnapshot()
          const initial: LogicalEntity = LogicalOperationTests.entity(original, 'ship.mech_/2')
          assert.ok(initial instanceof LogicalDevice)
          assert.equal(Option.getOrThrow(initial.fields.logicName), 'before')
          await workspace.write(
            'ship.mech_/2/device.json',
            Hjson.stringify({ type: 1101, ext: { logicName: 'after' } }),
          )
          assert.equal(service.logicalSnapshot(), original)
          const refresh: Awaited<ReturnType<ProjectEntities['refresh']>> = await service.refresh([
            'ship.mech_/2/device.json',
          ])
          assert.ok(refresh.updatedEntityIds.includes('device:ship.mech_/2'))
          assert.deepEqual(refresh.removedEntityIds, [])
          const updated: LogicalEntitySnapshot = service.logicalSnapshot()
          const updatedDevice: LogicalEntity = LogicalOperationTests.entity(updated, 'ship.mech_/2')
          assert.ok(updatedDevice instanceof LogicalDevice)
          assert.equal(Option.getOrThrow(updatedDevice.fields.logicName), 'after')
          const before: LogicalEntity = LogicalOperationTests.entity(original, 'ship.mech_/2')
          assert.ok(before instanceof LogicalDevice)
          assert.equal(Option.getOrThrow(before.fields.logicName), 'before')
          const written: number = workspace.writtenBytes()
          await assert.rejects(
            service.commit(
              service.prepareOperation(original, new UpdateDeviceFields(before.id, before.fields)),
            ),
            { code: 'baseline-conflict' },
          )
          assert.equal(workspace.writtenBytes(), written)
          assert.deepEqual(
            Hjson.parse(new TextDecoder().decode(files.current.read('ship.mech_/2/device.json'))),
            { type: 1101, ext: { logicName: 'after' } },
          )
          await service.commit(
            service.prepareOperation(
              updated,
              new UpdateDeviceFields(before.id, {
                logicName: Option.some('edited'),
                mechFileGuid: Option.none(),
                stickToBone: Option.none(),
              }),
            ),
          )
          const edited: LogicalEntity = LogicalOperationTests.entity(
            service.logicalSnapshot(),
            'ship.mech_/2',
          )
          assert.ok(edited instanceof LogicalDevice)
          assert.equal(Option.getOrThrow(edited.fields.logicName), 'edited')
          const unrelated: LogicalEntity = LogicalOperationTests.entity(original, 'image.png')
          await assert.rejects(
            service.commit(
              service.prepareOperation(original, new UpdateBytes(unrelated.id, Uint8Array.of(3))),
            ),
            { code: 'baseline-conflict' },
          )
          assert.deepEqual(files.current.read('image.png'), Uint8Array.of(1))
          const forbidden: Result.Result<EntityCandidate, unknown> = await Promise.resolve()
            .then((): ReturnType<typeof service.prepareOperation> =>
              service.prepareOperation(
                service.logicalSnapshot(),
                new UpdateBytes('mech:ship.mech', Uint8Array.of(2)),
              ),
            )
            .then(Result.succeed, Result.fail)
          assert.equal(forbidden._tag, 'Failure')
        })()
      } finally {
        await workspace.close()
      }
    })
  }
}
