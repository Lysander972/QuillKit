import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { unlink, lstat, mkdir, readFile, stat, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { Option, Result } from 'effect'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import {
  CanvasViewEntity,
  ReferenceViewEntity,
  RepositoryViewEntity,
  type ToolkitEntity,
} from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import type { EntityRefreshResult } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import {
  ViewMode,
  ProjectViewsService,
  type ProjectViewsPort,
} from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { CanvasTestWorkspace } from '../toolkit-file-support/CanvasTestWorkspace.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'

/**
 * @anchor view-service-contract
 * @anchor view-refresh-data-contract
 * @anchor derived-view-delivery
 */
export class ProjectViewsTests {
  private constructor() {}

  static {
    test('挂起慢项时就绪产物先落盘，同内容保留原文件', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const fastRelativePath: string = 'temp/quillkit/fast.ts'
        const slowRelativePath: string = 'temp/quillkit/slow.ts'
        const sameRelativePath: string = 'temp/quillkit/same.ts'
        const obsoleteDirectoryRelativePath: string = 'temp/quillkit/stale'
        const staleRelativePath: string = obsoleteDirectoryRelativePath + '/old.ts'
        const sourceFullPath: string = join(fixture.workspace.fullPath, 'source')
        const aliasFullPath: string = join(fixture.workspace.fullPath, 'temp/quillkit/alias')
        const hiddenRelativePath: string = 'temp/quillkit/.toolkit-write-noise/content'
        const original: bigint = await (async (): Promise<bigint> => {
          await mkdir(join(fixture.workspace.fullPath, 'temp/quillkit/stale'), {
            recursive: true,
          })
          await fixture.workspace.write(staleRelativePath, 'old\n')
          await fixture.workspace.write(sameRelativePath, 'same')
          await mkdir(sourceFullPath)
          await fixture.workspace.write('source/keep.txt', 'source')
          await symlink(sourceFullPath, aliasFullPath, 'junction')
          await mkdir(join(fixture.workspace.fullPath, 'temp/quillkit/.toolkit-write-noise'))
          await fixture.workspace.write(hiddenRelativePath, 'writing')
          return (await stat(join(fixture.workspace.fullPath, sameRelativePath), { bigint: true }))
            .ino
        })()
        const { baseline }: EntityRefreshResult = await fixture.entities.refresh(['temp'])
        const slow: PromiseWithResolvers<ReferenceViewEntity> =
          Promise.withResolvers<ReferenceViewEntity>()
        const publish: Promise<void> = fixture.entities.commitDerived(
          new Map<string, Promise<ReferenceViewEntity>>([
            [
              fastRelativePath,
              Promise.resolve(new ReferenceViewEntity(fastRelativePath, baseline, 'fast')),
            ],
            [slowRelativePath, slow.promise],
            [
              sameRelativePath,
              Promise.resolve(new ReferenceViewEntity(sameRelativePath, baseline, 'same')),
            ],
          ]),
        )
        try {
          await vi.waitFor(async (): Promise<void> => {
            assert.equal(
              await readFile(join(fixture.workspace.fullPath, fastRelativePath), 'utf8'),
              'fast',
            )
          })
          await assert.rejects(stat(join(fixture.workspace.fullPath, slowRelativePath)), {
            code: 'ENOENT',
          })
        } finally {
          slow.resolve(new ReferenceViewEntity(slowRelativePath, baseline, 'slow'))
          await publish
        }
        await (async (): Promise<void> => {
          assert.equal(
            await readFile(join(fixture.workspace.fullPath, slowRelativePath), 'utf8'),
            'slow',
          )
          assert.equal(
            (await stat(join(fixture.workspace.fullPath, sameRelativePath), { bigint: true })).ino,
            original,
          )
          await assert.rejects(stat(join(fixture.workspace.fullPath, 'temp/quillkit/stale')), {
            code: 'ENOENT',
          })
          assert.ok((await lstat(aliasFullPath)).isSymbolicLink())
          assert.equal(await readFile(join(sourceFullPath, 'keep.txt'), 'utf8'), 'source')
          assert.equal(
            await readFile(join(fixture.workspace.fullPath, hiddenRelativePath), 'utf8'),
            'writing',
          )
        })()
      })()
    })
    test('派生发布不能通过目录链接改写其他工程位置', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const sourceFullPath: string = join(fixture.workspace.fullPath, 'source')
        await (async (): Promise<void> => {
          await mkdir(join(fixture.workspace.fullPath, 'temp'))
          await mkdir(sourceFullPath)
          await fixture.workspace.write('source/keep.txt', 'source\n')
          await symlink(
            sourceFullPath,
            join(fixture.workspace.fullPath, 'temp/quillkit'),
            'junction',
          )
        })()
        const { baseline }: EntityRefreshResult = await fixture.entities.refresh(['source', 'temp'])
        const result: Result.Result<unknown, Error> = await Promise.resolve()
          .then((): ReturnType<typeof fixture.entities.commitDerived> =>
            fixture.entities.commitDerived(
              new Map([
                [
                  'temp/quillkit/next.ts',
                  Promise.resolve(
                    new ReferenceViewEntity('temp/quillkit/next.ts', baseline, 'next'),
                  ),
                ],
              ]),
            ),
          )
          .then(Result.succeed, Result.fail)
        await (async (): Promise<void> => {
          assert.equal(await readFile(join(sourceFullPath, 'keep.txt'), 'utf8'), 'source\n')
          await assert.rejects(stat(join(sourceFullPath, 'next.ts')), { code: 'ENOENT' })
        })()
        assert.ok(Result.isFailure(result))
        expect(result.failure.message).toContain('EEXIST')
      })()
    })

    const invalidTargets: readonly ('directory' | 'output')[] = ['directory', 'output']
    test.each(invalidTargets)(
      '派生发布拒绝越界 %s，保留源文件和原有派生批次',
      async (target: (typeof invalidTargets)[number]): Promise<void> => {
        await (async (): Promise<void> => {
          await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
          const sourceRelativePath: string = 'temp/quillkit-source.txt'
          const staleRelativePath: string = 'temp/quillkit/stale.ts'
          const outputRelativePath: string = 'temp/quillkit/next.ts'
          const outsideDirectoryRelativePath: string = 'temp/quillkit-source'
          await (async (): Promise<void> => {
            await mkdir(join(fixture.workspace.fullPath, 'temp/quillkit'), { recursive: true })
            await fixture.workspace.write(sourceRelativePath, 'source\n')
            await fixture.workspace.write(staleRelativePath, 'published\n')
          })()
          const { baseline }: EntityRefreshResult = await fixture.entities.refresh(['temp'])
          const invalid: string =
            target === 'directory'
              ? outsideDirectoryRelativePath + '/invalid.ts'
              : sourceRelativePath
          const outputs: Map<string, Promise<ReferenceViewEntity>> = new Map([
            [
              outputRelativePath,
              Promise.resolve(new ReferenceViewEntity(outputRelativePath, baseline, 'next')),
            ],
            [invalid, Promise.resolve(new ReferenceViewEntity(invalid, baseline, 'changed'))],
          ])
          const result: Result.Result<unknown, Error> = await Promise.resolve()
            .then((): ReturnType<typeof fixture.entities.commitDerived> =>
              fixture.entities.commitDerived(outputs),
            )
            .then(Result.succeed, Result.fail)
          await (async (): Promise<void> => {
            assert.equal(
              await readFile(join(fixture.workspace.fullPath, sourceRelativePath), 'utf8'),
              'source\n',
            )
            assert.equal(
              await readFile(join(fixture.workspace.fullPath, staleRelativePath), 'utf8'),
              'published\n',
            )
            await assert.rejects(stat(join(fixture.workspace.fullPath, outputRelativePath)), {
              code: 'ENOENT',
            })
            await assert.rejects(
              stat(join(fixture.workspace.fullPath, outsideDirectoryRelativePath)),
              { code: 'ENOENT' },
            )
          })()
          assert.ok(Result.isFailure(result))
          expect(result.failure.message).toContain('产物超出派生目录')
        })()
      },
    )

    test('memory 的首次按需读取使用已交付声明的来源', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const app: Awaited<ReturnType<typeof fixture.workspace.open>> = fixture.application
        const entities: ProjectEntities = app.get(ProjectEntities)
        const views: ProjectViewsPort = app.get(ProjectViewsService)
        const guid: string = 'a'.repeat(32)
        const nextGuid: string = 'b'.repeat(32)
        const scriptGuid: string = 'c'.repeat(32)
        const html: string = '<Canvas name="画面"></Canvas>'
        await (async (): Promise<void> => {
          await fixture.workspace.write('ui.canvas', CanvasConverter.toBinary(CanvasTsx.read(html)))
          await fixture.workspace.write('ui.canvas.guid', guid)
        })()
        await views.refresh(await entities.refresh(['ui.canvas', 'ui.canvas.guid']), Option.none())
        await (async (): Promise<void> => {
          await fixture.workspace.write('ui.canvas.guid', nextGuid)
          await fixture.workspace.write(
            'sample.code',
            'begincodeV2\nname:Sample\nlines:\nendcode\n',
          )
          await fixture.workspace.write('sample.code.guid', scriptGuid)
        })()
        const next: EntityRefreshResult = await entities.refresh([
          'ui.canvas.guid',
          'sample.code',
          'sample.code.guid',
        ])
        assert.equal(views.readCanvas(guid).sourceEntityId, guid)
        const repository: ToolkitEntity = views.read(ReferenceViewEntity.repositoryRelativePath)
        assert.ok(repository instanceof RepositoryViewEntity)
        assert.deepEqual([...repository.sourceLines.keys()], [])

        await views.refresh(next, Option.none())
        assert.equal(views.readCanvas(nextGuid).sourceEntityId, nextGuid)
        const refreshedRepository: ToolkitEntity = views.read(
          ReferenceViewEntity.repositoryRelativePath,
        )
        assert.ok(refreshedRepository instanceof RepositoryViewEntity)
        assert.deepEqual([...refreshedRepository.sourceLines.keys()], ['sample.code'])
      })()
    })

    const modes: readonly ViewMode[] = [ViewMode.Files, ViewMode.Memory]
    test.each(modes)(
      '%s 按实体重读更新视图并清除已删除源的产物',
      async (mode: ViewMode): Promise<void> => {
        await (async (): Promise<void> => {
          await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make(mode)
          const app: Awaited<ReturnType<typeof fixture.workspace.open>> = fixture.application
          const entities: ProjectEntities = app.get(ProjectEntities)
          const views: ProjectViewsPort = app.get(ProjectViewsService)
          const files: ProjectFiles = app.get(ProjectFiles)
          const guid: string = 'a'.repeat(32)
          const removedGuid: string = 'b'.repeat(32)
          const text: string = '<Canvas name="画面"></Canvas>'
          await (async (): Promise<void> => {
            await fixture.workspace.write(
              'ui.canvas',
              CanvasConverter.toBinary(CanvasTsx.read(text)),
            )
            await fixture.workspace.write('ui.canvas.guid', guid)
            await fixture.workspace.write(
              'removed.canvas',
              CanvasConverter.toBinary(CanvasTsx.read(text)),
            )
            await fixture.workspace.write('removed.canvas.guid', removedGuid)
          })()
          await entities.refresh(['ui.canvas', 'ui.canvas.guid'])
          const before: EntityRefreshResult = entities.initialViewChanges()
          assert.equal(
            before.baseline.directories.some(
              (directory: EntityRefreshResult['baseline']['directories'][number]): boolean =>
                directory.relativePath === '.' && directory.entries.includes('temp'),
            ),
            mode === ViewMode.Files,
          )
          assert.deepEqual(await views.refresh(before, Option.none()), [])
          const after: EntityRefreshResult = entities.initialViewChanges()
          const root: EntityRefreshResult['baseline']['directories'][number] = Option.getOrThrow(
            Option.fromUndefinedOr(
              after.baseline.directories.find(
                (directory: EntityRefreshResult['baseline']['directories'][number]): boolean =>
                  directory.relativePath === '.',
              ),
            ),
          )
          assert.deepEqual(
            root.entries,
            files.current
              .directory('.')
              .map(
                (entry: ReturnType<typeof files.current.directory>[number]): string =>
                  entry.relativePath,
              ),
          )
          assert.equal(root.entries.includes('temp'), mode === ViewMode.Files)
          const source: CanvasViewEntity = views.readCanvas(guid)
          const removedSource: CanvasViewEntity = views.readCanvas(removedGuid)
          await fixture.workspace.write(
            'ui.canvas',
            CanvasConverter.toBinary(CanvasTsx.read(text.replace('画面', '改动'))),
          )
          await unlink(join(fixture.workspace.fullPath, 'removed.canvas'))
          await unlink(join(fixture.workspace.fullPath, 'removed.canvas.guid'))
          const written: number = fixture.workspace.writtenBytes()
          assert.deepEqual(
            await views.refresh(
              await entities.refresh(['ui.canvas', 'removed.canvas']),
              Option.none(),
            ),
            [],
          )
          const current: CanvasViewEntity = views.readCanvas(guid)
          assert.equal(CanvasTsx.read(current.text).name, '改动')
          assert.notDeepEqual(current.baseline.files, source.baseline.files)
          assert.throws((): ReturnType<typeof views.readCanvas> => views.readCanvas(removedGuid), {
            code: 'canvas-guid-unresolved',
          })
          if (mode === ViewMode.Files) {
            const bytes: Uint8Array = files.current.read(current.viewRelativePath)
            assert.equal(new TextDecoder().decode(bytes), current.text)
            assert.ok(Option.isNone(files.current.find(removedSource.viewRelativePath)))
          } else {
            assert.equal(fixture.workspace.writtenBytes(), written)
          }
        })()
      },
    )
  }
}
