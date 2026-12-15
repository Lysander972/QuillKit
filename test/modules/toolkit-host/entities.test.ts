import type { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import { test, vi } from 'vitest'
import { LogicalDiagnosticKind } from '../../../src/toolkit/project/LogicalEntities.ts'
import type { MockInstance } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Option } from 'effect'
import type {
  EntityDiagnostic,
  EntitySnapshot,
  EntityDirectoryListing,
  FileEntity,
} from '../../../src/toolkit/project/FileEntities.ts'
import { EntityState } from '../../../src/toolkit/workspace/state/entities/EntityState.ts'
import {
  EntitySources,
  type EntitySourceFiles,
} from '../../../src/toolkit/workspace/state/entities/sources/EntitySources.ts'
import { EntityChange } from '../../../src/toolkit/workspace/state/entities/transactions/EntityChange.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'

/** @anchor entity-state */
export class EntityStateTests {
  private constructor() {}

  static {
    test('外部进程分步移动并与 Toolkit 交错保存时保留原 GUID 和元数据', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const state: EntityState = new EntityState()
      try {
        const guid: string = 'a'.repeat(32)
        const metadata: string = 'guid: ' + guid + '\nquality: 80'
        await workspace.write('before.canvas', 'original')
        await workspace.write('before.canvas.guid', metadata)
        const files: ProjectFiles = workspace.files
        state.replace(new EntitySources((await files.capture()).tree).load())
        const moves: readonly (readonly [string, string])[] = [
          ['before.canvas', 'after.canvas'],
          ['after.canvas', 'before.canvas'],
        ]
        for (const [from, to] of moves) {
          execFileSync(
            process.execPath,
            [
              '--input-type=module',
              '--eval',
              'import { rename, writeFile } from "node:fs/promises"; await rename(process.argv[1], process.argv[2]); await writeFile(process.argv[2], process.argv[2]);',
              from,
              to,
            ],
            { cwd: workspace.fullPath, windowsHide: true },
          )
          state.replace(
            new EntitySources((await files.capture()).tree).refreshMany(state.snapshot(), ['.']),
          )
          assert.equal(Option.isNone(state.resolve(guid)), true)
          assert.equal(await readFile(join(workspace.fullPath, to), 'utf8'), to)
          execFileSync(
            process.execPath,
            [
              '--input-type=module',
              '--eval',
              'import { rename } from "node:fs/promises"; await rename(process.argv[1], process.argv[2]);',
              from + '.guid',
              to + '.guid',
            ],
            { cwd: workspace.fullPath, windowsHide: true },
          )
          state.replace(
            new EntitySources((await files.capture()).tree).refreshMany(state.snapshot(), ['.']),
          )
          const current: FileEntity = Option.getOrThrow(state.resolve(guid))
          assert.equal(current.relativePath, to)
          const content: Uint8Array = new TextEncoder().encode('Toolkit ' + to)
          const candidate: EntityChange = EntityChange.prepare(
            workspace.files.current,
            current,
            content,
          )
          assert.deepEqual(await candidate.commit(workspace.files), [to])
          state.replace(
            new EntitySources((await files.capture()).tree).refreshMany(state.snapshot(), ['.']),
          )
          assert.equal(Option.getOrThrow(state.resolve(guid)).relativePath, to)
          assert.equal(await readFile(join(workspace.fullPath, to), 'utf8'), 'Toolkit ' + to)
          assert.equal(await readFile(join(workspace.fullPath, to + '.guid'), 'utf8'), metadata)
        }
      } finally {
        state.close()
        await workspace.close()
      }
    })

    test('MST 隔离历史快照，物理路径标识允许报告重复逻辑 GUID', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const guid: string = 'a'.repeat(32)
        await workspace.write('first.bin', Uint8Array.of(255, 0, 1))
        await workspace.write('first.bin.guid', guid)

        const state: EntityState = new EntityState()
        try {
          const original: EntitySnapshot = state.replace(
            new EntitySources((await files.capture()).tree).load(),
          )
          const entity: FileEntity = Option.getOrThrow(state.resolve(guid))
          assert.equal(entity.relativePath, 'first.bin')
          await workspace.write('first.bin', Uint8Array.of(254, 0, 2))
          const updated: EntitySnapshot = state.replace(
            new EntitySources((await files.capture()).tree).refreshMany(original, ['.']),
          )
          assert.notEqual(
            Option.getOrThrow(Option.fromNullishOr(updated.entities[0])).revision,
            entity.revision,
          )
          assert.equal(
            Option.getOrThrow(Option.fromNullishOr(original.entities[0])).revision,
            entity.revision,
          )
          assert.equal(state.replace(updated), updated)
          await workspace.write('second.bin', 'second')
          await workspace.write('second.bin.guid', guid)
          const duplicate: EntitySnapshot = state.replace(
            new EntitySources((await files.capture()).tree).refreshMany(updated, ['.']),
          )
          assert.equal(
            duplicate.diagnostics.filter(
              (diagnostic: EntityDiagnostic): boolean =>
                diagnostic.kind === LogicalDiagnosticKind.DuplicateGuid,
            ).length,
            2,
          )
          assert.throws((): Option.Option<FileEntity> => state.resolve(guid))
          assert.equal(Option.isNone(state.resolve('b'.repeat(32))), true)
          await files.remove('second.bin.guid', files.current.metadata('second.bin.guid').revision)
          state.replace(
            new EntitySources((await files.capture()).tree).refreshMany(duplicate, ['.']),
          )
          assert.equal(Option.getOrThrow(state.resolve(guid)).relativePath, 'first.bin')
        } finally {
          state.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}

/**
 * @anchor entity-sources
 * @anchor entity-file-identity
 */
export class EntitySourceTests {
  private constructor() {}

  static {
    test('伴生文件装配只读取 GUID，Spine 文件不依赖特定目录且只诊断 GUID 问题', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await files.makeDirectory('assets')
        await files.makeDirectory('scene.map_')
        await workspace.write('scene.map_/inline.code', 'inline')
        for (const [index, extension] of [
          'atlas',
          'skel',
          'json',
          'png',
          'canvas',
          'code',
        ].entries()) {
          await workspace.write(`assets/asset.${extension}`, Uint8Array.of(255, index, 0))
          await workspace.write(`assets/asset.${extension}.guid`, String(index + 1).repeat(32))
        }
        await workspace.write('missing.png', 'missing')
        await workspace.write('missing.WEBP', 'missing')
        await workspace.write('missing.xlsx', 'missing')
        await workspace.write('~$book.xlsx', 'ignored')
        await files.makeDirectory('temp')
        await workspace.write('temp/ignored.png', 'ignored')
        await workspace.write('orphan.bin.guid', 'a'.repeat(32))
        await workspace.write('invalid.bin', 'invalid')
        await workspace.write('invalid.bin.guid', 'guid: bad\nquality: 80')
        const { tree }: Awaited<ReturnType<ProjectFiles['capture']>> = await files.capture()
        const readRelativePaths: string[] = []
        const source: EntitySourceFiles = {
          metadata: tree.metadata.bind(tree),
          directory: tree.directory.bind(tree),
          read: tree.read.bind(tree),
          text: (relativePath: string): string => {
            readRelativePaths.push(relativePath)
            return tree.text(relativePath)
          },
        }
        const snapshot: EntitySnapshot = new EntitySources(source).load()
        assert.equal(snapshot.entities.length, 6)
        assert.deepEqual(
          snapshot.diagnostics
            .map((diagnostic: EntityDiagnostic): string => diagnostic.kind)
            .sort((left: string, right: string): number => left.localeCompare(right)),
          ['invalid-guid', 'missing-guid', 'missing-guid', 'missing-guid', 'orphan-guid'],
        )
        assert.equal(readRelativePaths.length, 7)
        assert.ok(
          readRelativePaths.every((relativePath: string): boolean =>
            relativePath.endsWith('.guid'),
          ),
        )
        assert.equal(
          snapshot.entities.some((entity: FileEntity): boolean =>
            entity.relativePath.endsWith('.json'),
          ),
          true,
        )
        assert.equal(
          snapshot.directories.some(
            (directory: EntityDirectoryListing): boolean => directory.relativePath === 'scene.map_',
          ),
          true,
        )
        assert.equal(
          snapshot.entities.some(
            (entity: FileEntity): boolean => entity.relativePath === 'scene.map_/inline.code',
          ),
          false,
        )
        const untouched: FileEntity = Option.getOrThrow(Option.fromNullishOr(snapshot.entities[0]))
        await workspace.write('other.code', 'other')
        const next: Awaited<ReturnType<ProjectFiles['capture']>> = await files.capture(
          Option.some(['.']),
        )
        const refreshed: EntitySnapshot = new EntitySources(next.tree).refreshMany(snapshot, ['.'])
        assert.equal(
          refreshed.entities.find(
            (entity: FileEntity): boolean => entity.relativePath === untouched.relativePath,
          ),
          untouched,
        )
        assert.equal(
          refreshed.diagnostics.some(
            (diagnostic: EntityDiagnostic): boolean => diagnostic.relativePath === 'other.code',
          ),
          true,
        )
      } finally {
        await workspace.close()
      }
    })

    test('GUID 装配使用同一目录的主体和伴生修订', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = 'a'.repeat(32)
        await workspace.write('asset.bin', 'body')
        await workspace.write('asset.bin.guid', guid)
        const tree: typeof workspace.files.current = (await workspace.files.capture()).tree
        const reads: MockInstance<typeof workspace.platform.read> = vi.spyOn(
          workspace.platform,
          'read',
        )
        const snapshot: EntitySnapshot = new EntitySources(tree).load()
        assert.equal(Option.getOrThrow(Option.fromUndefinedOr(snapshot.entities[0])).guid, guid)
        assert.deepEqual(reads.mock.calls, [])
      } finally {
        await workspace.close()
      }
    })

    test('同批父子目录只枚举共同祖先一次', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.files.makeDirectory('a')
        await workspace.files.makeDirectory('a/b')
        await workspace.write('a/file.code', 'a')
        await workspace.write('a/b/file.code', 'b')
        await (async (): Promise<void> => {
          await using entities: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          const directories: MockInstance<PlatformFiles['directory']> = vi.spyOn(
            workspace.platform,
            'directory',
          )
          await entities.refresh(['a/file.code', 'a/b/file.code'])
          assert.equal(
            directories.mock.calls.filter(
              ([relativePath]: readonly [string, ...unknown[]]): boolean => relativePath === '.',
            ).length,
            1,
          )
          assert.equal(
            directories.mock.calls.filter(
              ([relativePath]: readonly [string, ...unknown[]]): boolean => relativePath === 'a',
            ).length,
            1,
          )
        })()
      } finally {
        await workspace.close()
      }
    })

    test('目录创建和移除更新文件覆盖集合，删除目录中的文件通知归并到实际父目录', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const empty: EntitySnapshot = new EntitySources((await files.capture()).tree).load()
        await files.makeDirectory('new')
        await workspace.write('new/source.bin', 'value')
        await workspace.write('new/source.bin.guid', 'a'.repeat(32))
        const added: EntitySnapshot = new EntitySources((await files.capture()).tree).refreshMany(
          empty,
          ['.'],
        )
        assert.equal(added.entities.length, 1)
        await files.remove('new/source.bin', files.current.metadata('new/source.bin').revision)
        await files.remove(
          'new/source.bin.guid',
          files.current.metadata('new/source.bin.guid').revision,
        )
        await files.removeDirectory('new')
        const removed: EntitySnapshot = new EntitySources((await files.capture()).tree).refreshMany(
          added,
          ['.'],
        )
        assert.deepEqual(removed, empty)
      } finally {
        await workspace.close()
      }
    })
  }
}

/** @anchor entity-candidates */
export class EntityCandidateTests {
  private constructor() {}

  static {
    test('候选分支隔离与文件冲突使用 Schematics，落盘保持伴生元数据且相同内容零写入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        const original: Uint8Array = Uint8Array.of(255, 0, 1)
        const replacement: Uint8Array = Uint8Array.of(254, 0, 2)
        const metadata: string = `guid: ${'a'.repeat(32)}\nquality: 80\nslice2: "0.1,0.2,0.3,0.4,0,0,0,0"\n`
        await workspace.write('resource.png', original)
        await workspace.write('resource.png.guid', metadata)

        const entity: FileEntity = Option.getOrThrow(
          Option.fromNullishOr(new EntitySources((await files.capture()).tree).load().entities[0]),
        )
        const base: EntityChange = EntityChange.prepare(files.current, entity, original)
        const first: EntityChange = base.branch()
        const second: EntityChange = base.branch()
        first.write('resource.png', replacement)
        second.write('resource.png', Uint8Array.of(253, 0, 3))
        assert.deepEqual((await files.capture()).tree.read('resource.png'), original)
        base.merge(first)
        assert.throws((): void => {
          base.merge(second)
        })
        const before: number = workspace.writtenBytes()
        assert.deepEqual(await base.commit(files), ['resource.png'])
        assert.equal(workspace.writtenBytes() - before, replacement.byteLength)
        assert.deepEqual((await files.capture()).tree.read('resource.png'), replacement)
        assert.equal(
          new TextDecoder().decode((await files.capture()).tree.read('resource.png.guid')),
          metadata,
        )
        const current: FileEntity = Option.getOrThrow(
          Option.fromNullishOr(new EntitySources((await files.capture()).tree).load().entities[0]),
        )
        const same: EntityChange = EntityChange.prepare(files.current, current, replacement)
        const unchanged: number = workspace.writtenBytes()
        assert.deepEqual(await same.commit(files), [])
        assert.equal(workspace.writtenBytes(), unchanged)
        const rename: EntityChange = EntityChange.open(
          files.current,
          'renamed.png',
          [{ relativePath: 'resource.png', revision: current.revision }],
          [{ relativePath: '.', entries: ['resource.png', 'resource.png.guid'] }],
        )
        rename.write('resource.png', Uint8Array.of(1, 2, 3, 4))
        rename.rename('resource.png', 'renamed.png')
        assert.deepEqual(
          new Set(await rename.commit(files)),
          new Set(['resource.png', 'renamed.png']),
        )
        assert.deepEqual(
          (await files.capture()).tree.read('renamed.png'),
          Uint8Array.of(1, 2, 3, 4),
        )
      } finally {
        await workspace.close()
      }
    })

    test('主体或伴生文件外部变化使候选失效，输入副本隔离且不会覆盖外部结果', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await workspace.write('resource.png', 'original')
        await workspace.write('resource.png.guid', 'a'.repeat(32))
        await using service: ProjectEntities = await ProjectEntities.make(files, Option.none())
        const entity: FileEntity = Option.getOrThrow(service.resolve('a'.repeat(32)))
        const candidate: ReturnType<ProjectEntities['prepare']> = service.prepare(
          entity,
          Uint8Array.of(255),
        )
        await workspace.write('resource.png.guid', 'guid: ' + entity.guid + '\nquality: 80')
        await service.refresh(['resource.png.guid'])
        const before: number = workspace.writtenBytes()
        await assert.rejects(service.commit(candidate), { code: 'baseline-conflict' })
        assert.equal(workspace.writtenBytes(), before)
        assert.equal(
          new TextDecoder().decode((await files.capture()).tree.read('resource.png')),
          'original',
        )
        const updated: FileEntity = Option.getOrThrow(
          Option.fromNullishOr(new EntitySources((await files.capture()).tree).load().entities[0]),
        )
        const bytes: Uint8Array = Uint8Array.of(9, 8, 7)
        const isolated: EntityChange = EntityChange.prepare(files.current, updated, bytes)
        bytes.fill(0)
        await isolated.commit(files)
        assert.deepEqual((await files.capture()).tree.read('resource.png'), Uint8Array.of(9, 8, 7))
        await assert.rejects(isolated.commit(files), (cause: unknown): boolean =>
          String(cause).includes('候选文件基准已变化'),
        )
        const latest: FileEntity = Option.getOrThrow(
          Option.fromNullishOr(new EntitySources((await files.capture()).tree).load().entities[0]),
        )
        const external: EntityChange = EntityChange.prepare(files.current, latest, Uint8Array.of(6))
        await workspace.write('resource.png', Uint8Array.of(5))
        const externalBytes: number = workspace.writtenBytes()
        await assert.rejects(external.commit(files), (cause: unknown): boolean =>
          String(cause).includes('候选文件基准已变化'),
        )
        assert.equal(workspace.writtenBytes() - externalBytes, 1)
        assert.deepEqual((await files.capture()).tree.read('resource.png'), Uint8Array.of(5))
      } finally {
        await workspace.close()
      }
    })
  }
}
