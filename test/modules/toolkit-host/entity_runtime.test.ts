import fsPromises from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { ReferenceViewEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import assert from 'node:assert/strict'
import {
  LogicalDiagnosticKind,
  LogicalEntityKind,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import { mkdir, readFile, stat, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { Option, Result } from 'effect'
import { expect, test, vi, type MockInstance } from 'vitest'
import type {
  EntityDiagnostic,
  EntitySnapshot,
  EntityDirectoryListing,
  FileEntity,
} from '../../../src/toolkit/project/FileEntities.ts'
import type {
  LogicalEntity,
  LogicalEntitySnapshot,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import { LogicalGuidAsset, UpdateBytes } from '../../../src/toolkit/project/LogicalEntities.ts'
import { FailureGroup } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import type { EntityCandidate } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import type { EntityRefreshResult } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { ProjectWatcher } from '../../../src/toolkit/workspace/state/files/ProjectWatcher.ts'
import type { ProjectFileChanges } from '../../../src/toolkit/workspace/state/files/ProjectWatcher.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'

import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'

interface CommitFailureCase {
  readonly name: string
  readonly writeFails: boolean
  readonly rereadFails: boolean
}

/**
 * @anchor entity-runtime
 * @anchor entity-watch
 * @anchor view-source-classification
 * @anchor derived-view-entity-reconciliation
 */
export class EntityRuntimeTests {
  private constructor() {}

  /** @anchor entity-runtime */
  private static observe(
    service: ProjectEntities,
    predicate: (snapshot: EntitySnapshot) => boolean,
    operation: () => Promise<void>,
  ): Promise<EntitySnapshot> {
    return (async (): Promise<EntitySnapshot> => {
      await operation()
      await service.refresh(['.'])
      const snapshot: EntitySnapshot = service.snapshot()
      assert.equal(predicate(snapshot), true)
      return snapshot
    })()
  }

  static {
    test('普通资产伴生每批只读一次，快照保留身份、九宫格和刷新版本', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const assets: readonly (readonly [string, string])[] = [
          ['script.code', 'c'.repeat(32)],
          ['ui.canvas', 'd'.repeat(32)],
          ['image.png', 'e'.repeat(32)],
        ]
        for (const [relativePath, guid] of assets) {
          await workspace.write(relativePath, 'asset')
          await workspace.write(
            relativePath + '.guid',
            relativePath === 'image.png'
              ? `guid: ${guid}\nslice2: "0.1,0.2,0.3,0.4,0,0,0,0"\n`
              : guid,
          )
        }
        const readPaths: string[] = []
        const read: PlatformFiles['read'] = workspace.platform.read.bind(workspace.platform)
        workspace.platform.read = (relativePath: string): ReturnType<PlatformFiles['read']> => {
          readPaths.push(relativePath)
          return read(relativePath)
        }
        await (async (): Promise<void> => {
          await using entities: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          const snapshot: LogicalEntitySnapshot = entities.logicalSnapshot()
          assert.deepEqual(
            snapshot.entities.map((entity: LogicalEntity): string => entity.primaryRelativePath),
            ['.', 'image.png', 'script.code', 'ui.canvas'],
          )
          const first: ReturnType<ProjectEntities['find']> = entities.find({
            kind: 'name',
            pattern: 'i',
            kinds: [],
            limit: 1,
          })
          assert.deepEqual(first, entities.find({ kind: 'guid', guids: ['e'.repeat(32)] }))
          const canvas: ReturnType<ProjectEntities['find']> = entities.find({
            kind: 'name',
            pattern: 'i',
            kinds: [LogicalEntityKind.Canvas],
            limit: 1,
          })
          assert.deepEqual(canvas, entities.find({ kind: 'guid', guids: ['d'.repeat(32)] }))
          assert.deepEqual(
            entities.find({
              kind: 'guid',
              guids: ['d'.repeat(32), 'e'.repeat(32), 'd'.repeat(32)],
            }),
            [...canvas, ...first, ...canvas],
          )
          for (const [relativePath, guid] of assets) {
            const asset: LogicalEntity = Option.getOrThrow(
              Option.fromUndefinedOr(
                snapshot.entities.find(
                  (entity: LogicalEntity): boolean => entity.primaryRelativePath === relativePath,
                ),
              ),
            )
            assert.ok(asset instanceof LogicalGuidAsset)
            assert.equal(asset.primaryRelativePath, relativePath)
            assert.equal(asset.guid, guid)
          }
          const slices: ReturnType<LogicalEntitySnapshot['imageSliceReferences']> =
            snapshot.imageSliceReferences()
          assert.equal(Reflect.deleteProperty(slices, '0'), false)
          assert.deepEqual(slices, [
            {
              guid: 'e'.repeat(32),
              slice: Option.some([0.1, 0.2, 0.3, 0.4, 0, 0, 0, 0]),
              legacySlice: Option.none(),
            },
          ])
          assert.deepEqual(readPaths.sort(), [
            'image.png',
            'image.png.guid',
            'script.code',
            'script.code.guid',
            'ui.canvas',
            'ui.canvas.guid',
          ])
          readPaths.length = 0
          await workspace.write(
            'image.png.guid',
            `guid: ${'f'.repeat(32)}\nslice: "1,2,3,4,0,0,0,0"\n`,
          )
          await entities.refresh(['.'])
          const refreshed: LogicalEntitySnapshot = entities.logicalSnapshot()
          assert.ok(Option.isNone(refreshed.guidIndex.find('e'.repeat(32))))
          assert.equal(snapshot.imageSliceReferences(), slices)
          assert.notEqual(refreshed.imageSliceReferences(), slices)
          assert.deepEqual(refreshed.imageSliceReferences(), [
            {
              guid: 'f'.repeat(32),
              slice: Option.none(),
              legacySlice: Option.some([1, 2, 3, 4, 0, 0, 0, 0]),
            },
          ])
          assert.deepEqual(readPaths, ['image.png.guid'])
        })()
      } finally {
        await workspace.close()
      }
    })

    test('自愈写入失败后，后续事件从已发布版本重新核对未交付的文本', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await mkdir(join(workspace.fullPath, 'chapter'))
        await workspace.write('chapter/notes.txt', '原文')
        await using entities: ProjectEntities = await ProjectEntities.make(
          workspace.files,
          Option.none(),
        )
        await workspace.write('chapter/notes.txt', '\uFEFF章节\r\n更新\0内容\r')
        const failure: Error = new Error('自愈写回中断')
        vi.spyOn(workspace.files, 'write').mockRejectedValueOnce(failure)
        await assert.rejects(entities.refresh(['chapter/notes.txt']), failure)
        await workspace.write('trigger.txt', '后续事件')
        const refresh: EntityRefreshResult = await entities.refresh(['trigger.txt'])
        assert.equal(
          await readFile(join(workspace.fullPath, 'chapter/notes.txt'), 'utf8'),
          '章节\n更新\0内容\n',
        )
        assert.ok(refresh.updatedEntityIds.includes('resource:chapter/notes.txt'))
      } finally {
        await workspace.close()
      }
    })

    test('冷扫描一次预读受管文件，未索引零件不进入装配', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const carriers: readonly (readonly [string, string, string])[] = [
          ['first.map', 'a'.repeat(32), 'list: ["123-1", "456-1"]'],
          ['second.map', 'b'.repeat(32), 'list: []'],
        ]
        for (const [carrier, guid, index] of carriers) {
          await mkdir(join(workspace.fullPath, carrier + '_'), { recursive: true })
          await workspace.write(carrier, 'map')
          await workspace.write(carrier + '.guid', guid)
          await workspace.write(carrier + '_/mech.json', index)
        }
        for (const deviceId of ['123', '456', '789']) {
          await mkdir(join(workspace.fullPath, 'first.map_', deviceId))
          await workspace.write('first.map_/' + deviceId + '/device.json', 'type:1')
        }
        const reads: MockInstance<PlatformFiles['read']> = vi.spyOn(workspace.platform, 'read')
        const directories: MockInstance<PlatformFiles['directory']> = vi.spyOn(
          workspace.platform,
          'directory',
        )
        await using service: ProjectEntities = await ProjectEntities.make(
          workspace.files,
          Option.none(),
        )
        const snapshot: LogicalEntitySnapshot = service.logicalSnapshot()
        assert.equal(
          snapshot.entities.filter((entity: LogicalEntity): boolean =>
            entity.primaryRelativePath.endsWith('.map'),
          ).length,
          2,
        )
        assert.deepEqual(
          snapshot.entities
            .filter((entity: LogicalEntity): boolean => entity.kind === LogicalEntityKind.Device)
            .map((entity: LogicalEntity): string => entity.primaryRelativePath),
          ['first.map_/123', 'first.map_/456'],
        )
        assert.deepEqual(
          directories.mock.calls
            .map(([path]: Parameters<PlatformFiles['directory']>): string => path)
            .sort(),
          ['.', 'first.map_', 'first.map_/123', 'first.map_/456', 'first.map_/789', 'second.map_'],
        )
        assert.deepEqual(
          reads.mock.calls.map(([path]: Parameters<PlatformFiles['read']>): string => path).sort(),
          [
            'first.map',
            'first.map.guid',
            'first.map_/123/device.json',
            'first.map_/456/device.json',
            'first.map_/789/device.json',
            'first.map_/mech.json',
            'second.map',
            'second.map.guid',
            'second.map_/mech.json',
          ],
        )
      } finally {
        await workspace.close()
      }
    })

    test('链接祖先下的工程只枚举、监听和装配维护范围内的内容', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const physicalRootFullPath: string = join(workspace.fullPath, 'physical')
        const linkedAncestorFullPath: string = join(workspace.fullPath, '.linked')
        const projectFullPath: string = join(linkedAncestorFullPath, 'project')
        await mkdir(join(physicalRootFullPath, 'project/visible/node_modules'), { recursive: true })
        await symlink(physicalRootFullPath, linkedAncestorFullPath, 'junction')
        await workspace.write('physical/project/visible/node_modules/initial.code', 'ignored')
        await workspace.write(
          'physical/project/visible/node_modules/initial.code.guid',
          'b'.repeat(32),
        )
        await mkdir(join(physicalRootFullPath, 'project/visible/.svn'))
        await workspace.write('physical/project/visible/.svn/initial.code', 'ignored')
        await workspace.write('physical/project/visible/.hidden.code', 'ignored')
        await symlink(
          join(projectFullPath, 'visible'),
          join(projectFullPath, 'startup-alias'),
          'junction',
        )
        await (async (): Promise<void> => {
          const platform: PlatformFiles = await PlatformFiles.open(
            projectFullPath,
            availableParallelism(),
          )
          const files: ProjectFiles = ProjectFiles.open(platform)
          await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const initial: EntitySnapshot = entities.snapshot()
          assert.deepEqual(initial.entities, [])
          assert.deepEqual(initial.diagnostics, [])
          assert.deepEqual(
            initial.directories
              .map((directory: EntityDirectoryListing): string => directory.relativePath)
              .sort(),
            ['.', 'visible'],
          )
          await using watcher: ProjectWatcher = await ProjectWatcher.make(projectFullPath)
          await (async (): Promise<void> => {
            await symlink(
              join(projectFullPath, 'visible'),
              join(projectFullPath, 'alias'),
              'junction',
            )
            await workspace.write('physical/project/visible/node_modules/changed.code', 'ignored')
            await workspace.write('physical/project/visible/.svn/changed.code', 'ignored')
            await workspace.write('physical/project/visible/.hidden.code', 'replaced')
            await workspace.write('physical/project/visible/source.code.guid', 'a'.repeat(32))
            await workspace.write('physical/project/visible/source.code', 'visible')
          })()
          const deadline: AbortSignal = AbortSignal.timeout(5000)
          while (entities.snapshot().entities.length === 0) {
            const { changedRelativePaths, reconcile }: ProjectFileChanges =
              await watcher.take(deadline)
            await entities.refresh(changedRelativePaths, reconcile)
          }
          const snapshot: EntitySnapshot = entities.snapshot()
          assert.deepEqual(snapshot.diagnostics, [])
          assert.deepEqual(
            snapshot.entities.map((entity: FileEntity): string => entity.relativePath),
            ['visible/source.code'],
          )
          assert.deepEqual(
            snapshot.directories
              .map((directory: EntityDirectoryListing): string => directory.relativePath)
              .sort(),
            ['.', 'visible'],
          )
        })()
      } finally {
        await workspace.close()
      }
    })

    test('并发实体读取共享已发布字节，不再访问文件系统', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('source.code', 'source')
        await workspace.write('source.code.guid', 'a'.repeat(32))
        await (async (): Promise<void> => {
          await using entities: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          const snapshot: EntitySnapshot = entities.snapshot()
          const entity: FileEntity = Option.getOrThrow(Option.fromUndefinedOr(snapshot.entities[0]))
          const reads: MockInstance<PlatformFiles['read']> = vi.spyOn(workspace.platform, 'read')
          const stats: MockInstance<typeof fsPromises.lstat> = vi.spyOn(fsPromises, 'lstat')
          const values: readonly Uint8Array[] = [entities.read(entity), entities.read(entity)]
          assert.deepEqual(values, [
            new TextEncoder().encode('source'),
            new TextEncoder().encode('source'),
          ])
          assert.equal(reads.mock.calls.length, 0)
          assert.equal(stats.mock.calls.length, 0)
        })()
      } finally {
        await workspace.close()
      }
    })

    test('派生产物不进入源快照，目录事件保留纠偏范围', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await mkdir(join(workspace.fullPath, 'temp/quillkit/views'), { recursive: true })
        await workspace.write('temp/quillkit/views/零件.ts', 'derived')
        await workspace.write('temp/source.txt', 'source')
        await (async (): Promise<void> => {
          await using entities: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          const snapshot: LogicalEntitySnapshot = entities.logicalSnapshot()
          assert.ok(
            snapshot.entities.some(
              (entity: LogicalEntity): boolean => entity.primaryRelativePath === 'temp/source.txt',
            ),
          )
          assert.ok(
            snapshot.entities.every(
              (entity: LogicalEntity): boolean =>
                !entity.primaryRelativePath.startsWith('temp/quillkit'),
            ),
          )
          assert.deepEqual(entities.classifyChanges(['temp', 'temp/quillkit']), {
            sourceDirectoryRelativePaths: ['.'],
            derivedViewRelativePaths: ['temp/quillkit'],
          })
          assert.ok(
            Result.isFailure(
              await Promise.resolve()
                .then((): ReturnType<typeof entities.classifyChanges> =>
                  entities.classifyChanges(['../outside']),
                )
                .then(Result.succeed, Result.fail),
            ),
          )
        })()
      } finally {
        await workspace.close()
      }
    })

    test.each<CommitFailureCase>([
      { name: '提交成功但重读失败', writeFails: false, rereadFails: true },
      { name: '部分写入后失败并成功重读', writeFails: true, rereadFails: false },
      { name: '提交和重读同时失败', writeFails: true, rereadFails: true },
    ])('$name 保留落盘结果与失败原因', async (scenario: CommitFailureCase): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const guid: string = 'a'.repeat(32)
        await workspace.write('resource.png', Uint8Array.of(1))
        await workspace.write('resource.png.guid', guid)
        await workspace.write('second.png', Uint8Array.of(3))
        await workspace.write('second.png.guid', 'b'.repeat(32))
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const candidate: EntityCandidate = service.prepareOperations(
            service.logicalSnapshot(),
            'resource.png',
            [
              new UpdateBytes('resource:resource.png', Uint8Array.of(2)),
              new UpdateBytes('resource:second.png', Uint8Array.of(4)),
            ],
            { files: [], directories: [], fixedInputs: [] },
          )
          const writeFailure: Error = new Error('候选第二项写入失败')
          const rereadFailure: Error = new Error('提交后目录重读失败')
          if (scenario.writeFails) {
            const write: ProjectFiles['write'] = files.write.bind(files)
            const firstWriteCompleted: PromiseWithResolvers<boolean> =
              Promise.withResolvers<boolean>()
            vi.spyOn(files, 'write').mockImplementation(
              async (...args: Parameters<ProjectFiles['write']>): Promise<string> => {
                if (args[0] === 'second.png') {
                  await firstWriteCompleted.promise
                  throw writeFailure
                }
                const revision: string = await write(...args)
                firstWriteCompleted.resolve(true)
                return revision
              },
            )
          }
          if (scenario.rereadFails)
            vi.spyOn(workspace.platform, 'directory').mockRejectedValueOnce(rereadFailure)
          const outcome: Result.Result<
            Awaited<ReturnType<ProjectEntities['commit']>>,
            unknown
          > = await Promise.resolve()
            .then((): ReturnType<typeof service.commit> => service.commit(candidate))
            .then(Result.succeed, Result.fail)
          assert.ok(Result.isFailure(outcome))
          const failures: readonly unknown[] =
            outcome.failure instanceof FailureGroup ? outcome.failure.errors : [outcome.failure]
          assert.deepEqual(failures, [
            ...(scenario.writeFails ? [writeFailure] : []),
            ...(scenario.rereadFails ? [rereadFailure] : []),
          ])
          assert.deepEqual(
            await readFile(join(workspace.fullPath, 'resource.png')),
            Buffer.from([2]),
          )
          assert.deepEqual(
            await readFile(join(workspace.fullPath, 'second.png')),
            Buffer.from([scenario.writeFails ? 3 : 4]),
          )

          if (scenario.rereadFails) {
            const snapshot: Result.Result<EntitySnapshot, unknown> = await Promise.resolve()
              .then((): ReturnType<typeof service.snapshot> => service.snapshot())
              .then(Result.succeed, Result.fail)
            const logical: Result.Result<LogicalEntitySnapshot, unknown> = await Promise.resolve()
              .then((): ReturnType<typeof service.logicalSnapshot> => service.logicalSnapshot())
              .then(Result.succeed, Result.fail)
            assert.ok(Result.isFailure(snapshot))
            assert.ok(Result.isFailure(logical))
            assert.equal(snapshot.failure, rereadFailure)
            assert.equal(logical.failure, rereadFailure)
            await using watcher: ProjectWatcher = await ProjectWatcher.make(workspace.fullPath)
            await workspace.write('trigger.code', '实际后续事件')
            const changes: ProjectFileChanges = await watcher.take(AbortSignal.timeout(5000))
            const recovery: EntityRefreshResult = await service.refresh(
              changes.changedRelativePaths,
            )
            assert.ok(recovery.updatedEntityIds.includes('resource:resource.png'))
          }
          const current: FileEntity = Option.getOrThrow(service.resolve(guid))
          assert.deepEqual(service.read(current), Uint8Array.of(2))
          assert.equal(current.relativePath, 'resource.png')
        })()
      } finally {
        await workspace.close()
      }
    })

    test('提交在落盘和重读完成前不交付，后续刷新读取提交结果', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = 'a'.repeat(32)
        await workspace.write('resource.png', Uint8Array.of(1))
        await workspace.write('resource.png.guid', guid)
        await using service: ProjectEntities = await ProjectEntities.make(
          workspace.files,
          Option.none(),
        )
        const original: FileEntity = Option.getOrThrow(service.resolve(guid))
        const entered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const resume: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const write: ProjectFiles['write'] = workspace.files.write.bind(workspace.files)
        vi.spyOn(workspace.files, 'write').mockImplementationOnce(
          async (...args: Parameters<ProjectFiles['write']>): Promise<string> => {
            const revision: string = await write(...args)
            entered.resolve(true)
            await resume.promise
            return revision
          },
        )
        const pending: ReturnType<ProjectEntities['commit']> = service.commit(
          service.prepare(original, Uint8Array.of(2)),
        )
        await entered.promise
        const refresh: ReturnType<ProjectEntities['refresh']> = service.refresh(['resource.png'])
        assert.deepEqual(service.read(original), Uint8Array.of(1))
        resume.resolve(true)
        assert.equal((await pending).written, true)
        await refresh
        assert.deepEqual(service.read(Option.getOrThrow(service.resolve(guid))), Uint8Array.of(2))
      } finally {
        await workspace.close()
      }
    })
    test('take 交付实际变化，实体只在主动刷新后更新', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await (async (): Promise<void> => {
          await using watcher: ProjectWatcher = await ProjectWatcher.make(workspace.fullPath)
          await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const baseline: EntitySnapshot = entities.snapshot()
          const taken: Promise<ProjectFileChanges> = watcher.take(AbortSignal.timeout(5000))
          await workspace.write('source.code', 'content')
          const changes: ProjectFileChanges = await taken
          assert.deepEqual(changes.changedRelativePaths, ['source.code'])

          assert.equal(entities.snapshot(), baseline)
          const refresh: Awaited<ReturnType<ProjectEntities['refresh']>> = await entities.refresh(
            changes.changedRelativePaths,
          )
          assert.equal(refresh.sourceChanged, true)
          assert.deepEqual(refresh.removedEntityIds, [])
          const current: EntitySnapshot = entities.snapshot()
          assert.deepEqual(
            current.directories.flatMap((directory: EntityDirectoryListing): readonly string[] =>
              directory.entries.map(
                (entry: EntityDirectoryListing['entries'][number]): string => entry.relativePath,
              ),
            ),
            ['source.code', 'source.code.guid'],
          )
        })()
      } finally {
        await workspace.close()
      }
    })

    test('捕获时 GUID 读取失败，下一次真实事件重新建立当前状态', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const beforeGuid: string = 'a'.repeat(32)
        const afterGuid: string = 'b'.repeat(32)
        await workspace.write('resource.png', Uint8Array.of(1))
        await workspace.write('resource.png.guid', beforeGuid)
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          await workspace.write('resource.png.guid', afterGuid)
          vi.spyOn(workspace.platform, 'read').mockRejectedValueOnce(new Error('伴生读取失败'))
          const failure: Result.Result<unknown, unknown> = await Promise.resolve()
            .then((): ReturnType<typeof service.refresh> => service.refresh(['.']))
            .then(Result.succeed, Result.fail)
          assert.equal(failure._tag, 'Failure')
          expect(String(Option.getOrThrow(Result.getFailure(failure)))).toContain('伴生读取失败')
          assert.equal(
            Result.isFailure(
              await Promise.resolve()
                .then((): ReturnType<typeof service.snapshot> => service.snapshot())
                .then(Result.succeed, Result.fail),
            ),
            true,
          )
          await EntityRuntimeTests.observe(
            service,
            (snapshot: EntitySnapshot): boolean =>
              snapshot.entities.some((entity: FileEntity): boolean => entity.guid === afterGuid),
            (): Promise<void> => workspace.write('trigger.png', Uint8Array.of(3)),
          )
          assert.equal(Option.isNone(service.resolve(beforeGuid)), true)
          assert.equal(Option.getOrThrow(service.resolve(afterGuid)).relativePath, 'resource.png')
        })()
      } finally {
        await workspace.close()
      }
    })

    test('主动刷新取得新实体与正文，历史快照与过期候选保持隔离', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const guid: string = 'a'.repeat(32)
        await workspace.write('resource.png', Uint8Array.of(1, 2, 3))
        await workspace.write('resource.png.guid', guid)
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const original: EntitySnapshot = service.snapshot()
          const entity: FileEntity = Option.getOrThrow(service.resolve(guid))
          await EntityRuntimeTests.observe(
            service,
            (snapshot: EntitySnapshot): boolean =>
              snapshot.entities.some(
                (current: FileEntity): boolean =>
                  current.guid === guid && current.revision !== entity.revision,
              ),
            (): Promise<void> => workspace.write('resource.png', Uint8Array.of(255, 0, 9)),
          )
          const current: FileEntity = Option.getOrThrow(service.resolve(guid))
          assert.deepEqual(service.read(current), Uint8Array.of(255, 0, 9))
          const written: number = workspace.writtenBytes()
          assert.deepEqual(service.read(entity), Uint8Array.of(1, 2, 3))
          await assert.rejects(service.commit(service.prepare(entity, Uint8Array.of(7))), {
            code: 'baseline-conflict',
          })
          assert.equal(workspace.writtenBytes(), written)
          assert.deepEqual(files.current.read('resource.png'), Uint8Array.of(255, 0, 9))
          await service.commit(service.prepare(current, Uint8Array.of(7)))
          assert.deepEqual(files.current.read('resource.png'), Uint8Array.of(7))
          assert.equal(
            Option.getOrThrow(Option.fromNullishOr(original.entities[0])).revision,
            entity.revision,
          )
        })()
      } finally {
        await workspace.close()
      }
    })

    test.each([
      { relativePath: 'resource.png', content: 'changed' },
      { relativePath: 'resource.png.guid', content: 'b'.repeat(32) },
    ])(
      '刷新前从稳定树读，提交时拒绝过期 $relativePath',
      async (scenario: {
        readonly relativePath: string
        readonly content: string
      }): Promise<void> => {
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        const files: ProjectFiles = workspace.files
        try {
          const guid: string = 'a'.repeat(32)
          await workspace.write('resource.png', Uint8Array.of(1))
          await workspace.write('resource.png.guid', guid)
          await (async (): Promise<void> => {
            await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
            const baseline: EntitySnapshot = service.snapshot()
            const entity: FileEntity = Option.getOrThrow(service.resolve(guid))
            assert.deepEqual(service.read(entity), Uint8Array.of(1))
            await workspace.write(scenario.relativePath, scenario.content)
            assert.equal(service.snapshot(), baseline)
            const written: number = workspace.writtenBytes()
            assert.deepEqual(service.read(entity), Uint8Array.of(1))
            const candidate: EntityCandidate = service.prepare(entity, Uint8Array.of(7))
            await service.refresh([scenario.relativePath])
            await assert.rejects(service.commit(candidate), { code: 'baseline-conflict' })
            assert.equal(workspace.writtenBytes(), written)
            assert.equal(
              new TextDecoder().decode(files.current.read(scenario.relativePath)),
              scenario.content,
            )
          })()
        } finally {
          await workspace.close()
        }
      },
    )
    test('主动刷新新目录、GUID 冲突与删除得到实际实体和诊断', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const guid: string = 'a'.repeat(32)
        await workspace.write('first.png', 'first')
        await workspace.write('first.png.guid', guid)
        await (async (): Promise<void> => {
          await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
          await EntityRuntimeTests.observe(
            service,
            (snapshot: EntitySnapshot): boolean =>
              snapshot.diagnostics.some(
                (diagnostic: EntityDiagnostic): boolean =>
                  diagnostic.kind === LogicalDiagnosticKind.DuplicateGuid,
              ),
            async (): Promise<void> => {
              await files.makeDirectory('new')
              await workspace.write('new/second.png', 'second')
              await workspace.write('new/second.png.guid', guid)
            },
          )
          const resolved: Result.Result<
            Option.Option<FileEntity>,
            unknown
          > = await Promise.resolve()
            .then((): ReturnType<typeof service.resolve> => service.resolve(guid))
            .then(Result.succeed, Result.fail)
          assert.equal(resolved._tag, 'Failure')
          await EntityRuntimeTests.observe(
            service,
            (snapshot: EntitySnapshot): boolean =>
              snapshot.entities.length === 1 &&
              snapshot.diagnostics.length === 0 &&
              !snapshot.directories.some(
                (directory: EntityDirectoryListing): boolean => directory.relativePath === 'new',
              ),
            async (): Promise<void> => {
              await files.remove(
                'new/second.png',
                files.current.metadata('new/second.png').revision,
              )
              await files.remove(
                'new/second.png.guid',
                files.current.metadata('new/second.png.guid').revision,
              )
              await files.removeDirectory('new')
            },
          )
          assert.equal(Option.getOrThrow(service.resolve(guid)).relativePath, 'first.png')
        })()
      } finally {
        await workspace.close()
      }
    })

    test('分步外部保存与 Toolkit 刷新交错后收敛到唯一 GUID，保留伴生原文', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const guid: string = 'a'.repeat(32)
        const original: string = 'guid: ' + guid + '\nlabel: 保留\n'
        await workspace.write('before.canvas', 'old')
        await workspace.write('before.canvas.guid', original)
        await (async (): Promise<void> => {
          await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
          assert.equal(Option.getOrThrow(entities.resolve(guid)).relativePath, 'before.canvas')
          for (const version of ['external 1', 'external 2']) {
            const nextRelativePath: string =
              version === 'external 1' ? 'after.canvas' : 'before.canvas'
            const oldRelativePath: string = Option.getOrThrow(entities.resolve(guid)).relativePath
            await workspace.write(nextRelativePath, version)
            await entities.refresh(['.'])
            assert.equal(Option.getOrThrow(entities.resolve(guid)).relativePath, oldRelativePath)
            await workspace.write(nextRelativePath + '.guid', '0'.repeat(32))
            await entities.refresh(['.'])
            assert.equal(Option.isNone(entities.resolve('0'.repeat(32))), true)
            assert.ok(
              entities
                .snapshot()
                .diagnostics.some(
                  (entry: EntityDiagnostic): boolean =>
                    entry.kind === LogicalDiagnosticKind.InvalidGuid,
                ),
            )
            await workspace.write(nextRelativePath + '.guid', original)
            await entities.refresh(['.'])
            assert.equal(
              (
                await Promise.resolve()
                  .then((): ReturnType<typeof entities.resolve> => entities.resolve(guid))
                  .then(Result.succeed, Result.fail)
              )._tag,
              'Failure',
            )
            await files.remove(oldRelativePath, files.current.metadata(oldRelativePath).revision)
            await files.remove(
              oldRelativePath + '.guid',
              files.current.metadata(oldRelativePath + '.guid').revision,
            )
            await entities.refresh(['.'])
            const resolved: FileEntity = Option.getOrThrow(entities.resolve(guid))
            assert.equal(resolved.relativePath, nextRelativePath)
            assert.equal(
              new TextDecoder().decode(files.current.read(resolved.relativePath)),
              version,
            )
            const companionFullPath: string = join(workspace.fullPath, resolved.guidRelativePath)
            const before: bigint = (await stat(companionFullPath, { bigint: true })).mtimeNs
            await entities.refresh(['.'])
            assert.deepEqual(Option.getOrThrow(entities.resolve(guid)), resolved)
            assert.equal(await readFile(companionFullPath, 'utf8'), original)
            assert.equal((await stat(companionFullPath, { bigint: true })).mtimeNs, before)
            assert.deepEqual(entities.snapshot().diagnostics, [])
          }
        })()
      } finally {
        await workspace.close()
      }
    })

    test('派生声明由实体提交，首次建树、同内容零写入、删除旧产物并保留用户测试区', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await using service: ProjectEntities = await ProjectEntities.make(
          workspace.files,
          Option.none(),
        )
        const relativePath: string = 'temp/quillkit/views/folder/first.ts'
        const product: ReferenceViewEntity = new ReferenceViewEntity(
          relativePath,
          { files: [], directories: [], fixedInputs: [] },
          'export {}',
        )
        const products: ReadonlyMap<string, Promise<ReferenceViewEntity>> = new Map([
          [relativePath, Promise.resolve(product)],
        ])
        await service.commitDerived(products)
        assert.equal(await readFile(join(workspace.fullPath, relativePath), 'utf8'), 'export {}')
        await mkdir(join(workspace.fullPath, 'temp/quillkit/tests'))
        await workspace.write('temp/quillkit/tests/user.ts', 'keep')
        const written: number = workspace.writtenBytes()
        await service.commitDerived(products)
        assert.equal(workspace.writtenBytes(), written)
        await service.commitDerived(new Map())
        await assert.rejects(stat(join(workspace.fullPath, relativePath)), {
          code: 'ENOENT',
        })
        assert.equal(
          await readFile(join(workspace.fullPath, 'temp/quillkit/tests/user.ts'), 'utf8'),
          'keep',
        )
        await assert.rejects(
          service.commitDerived(new Map([['setting.json', Promise.resolve(product)]])),
          { code: 'derived-view' },
        )
      } finally {
        await workspace.close()
      }
    })
    test('候选只在签发代提交，其他文件换代后即使目标未变也拒绝写入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = 'a'.repeat(32)
        await workspace.write('source.png', Uint8Array.of(1))
        await workspace.write('source.png.guid', guid)
        await using service: ProjectEntities = await ProjectEntities.make(
          workspace.files,
          Option.none(),
        )
        const source: FileEntity = Option.getOrThrow(service.resolve(guid))
        const draft: EntityCandidate = service.prepare(source, Uint8Array.of(2))
        await workspace.write('other.code', 'external')
        await service.refresh(['other.code'])
        await assert.rejects(service.commit(draft), {
          code: 'baseline-conflict',
          message: '候选所属文件代已结束',
        })
        assert.deepEqual(await readFile(join(workspace.fullPath, 'source.png')), Buffer.from([1]))
        const current: EntityCandidate = service.prepare(
          Option.getOrThrow(service.resolve(guid)),
          Uint8Array.of(3),
        )
        await service.refresh(['source.png'])
        await service.commit(current)
        assert.deepEqual(await readFile(join(workspace.fullPath, 'source.png')), Buffer.from([3]))
      } finally {
        await workspace.close()
      }
    })
    test('同基准的另一实体服务不能提交外部候选', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = 'a'.repeat(32)
        await workspace.write('resource.png', Uint8Array.of(1))
        await workspace.write('resource.png.guid', guid)
        await (async (): Promise<void> => {
          await using issuer: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          await using other: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          const candidate: EntityCandidate = issuer.prepare(
            Option.getOrThrow(issuer.resolve(guid)),
            Uint8Array.of(2),
          )
          const rejected: Result.Result<unknown, Error> = await Promise.resolve()
            .then((): ReturnType<typeof other.commit> => other.commit(candidate))
            .then(Result.succeed, Result.fail)
          assert.ok(Result.isFailure(rejected))
          expect(rejected.failure.message).toContain('候选所属文件代已结束')
          assert.deepEqual(workspace.files.current.read('resource.png'), Uint8Array.of(1))
          assert.equal((await issuer.commit(candidate)).written, true)
          assert.deepEqual(workspace.files.current.read('resource.png'), Uint8Array.of(2))
        })()
      } finally {
        await workspace.close()
      }
    })

    test('第二层候选提交主动刷新，关闭作用域终止监听和实体访问', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const guid: string = 'a'.repeat(32)
        const metadata: string = `guid: ${guid}\nquality: 80\n`
        await workspace.write('resource.png', Uint8Array.of(1, 2))
        await workspace.write('resource.png.guid', metadata)
        const [service, candidate, entity]: readonly [
          ProjectEntities,
          EntityCandidate,
          FileEntity,
          LogicalEntitySnapshot,
        ] = await (async (): Promise<
          readonly [ProjectEntities, EntityCandidate, FileEntity, LogicalEntitySnapshot]
        > => {
          await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
          const candidate: EntityCandidate = entities.prepare(
            Option.getOrThrow(entities.resolve(guid)),
            Uint8Array.of(255, 0),
          )
          const written: number = workspace.writtenBytes()
          assert.deepEqual(
            entities.classifyChanges([
              'resource.png',
              'views/零件.ts',
              'temp/quillkit/views/零件.ts',
              'temp/quillkit/views',
              'resource.png',
            ]),
            {
              sourceDirectoryRelativePaths: ['.', 'views'],
              derivedViewRelativePaths: ['temp/quillkit/views/零件.ts', 'temp/quillkit/views'],
            },
          )
          assert.equal(workspace.writtenBytes(), written)
          const committed: Awaited<ReturnType<ProjectEntities['commit']>> =
            await entities.commit(candidate)
          assert.equal(committed.written, true)
          assert.ok(committed.reread.updatedEntityIds.includes('resource:resource.png'))
          assert.deepEqual(committed.reread.removedEntityIds, [])
          const current: FileEntity = Option.getOrThrow(entities.resolve(guid))
          assert.deepEqual(entities.read(current), Uint8Array.of(255, 0))
          assert.equal(new TextDecoder().decode(files.current.read('resource.png.guid')), metadata)
          return [
            entities,
            entities.prepare(current, Uint8Array.of(7)),
            current,
            entities.logicalSnapshot(),
          ]
        })()

        const before: number = workspace.writtenBytes()
        assert.deepEqual(service.read(entity), Uint8Array.of(255, 0))
        await assert.rejects(service.commit(candidate), (cause: unknown): boolean =>
          String(cause).includes('已关闭'),
        )
        assert.equal(workspace.writtenBytes(), before)
        assert.deepEqual(files.current.read('resource.png'), Uint8Array.of(255, 0))
      } finally {
        await workspace.close()
      }
    })
  }
}
