import { WorkspaceModule } from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'
import type { FileReference } from '../../../src/toolkit/project/FileEntities.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test, vi } from 'vitest'

import { Option } from 'effect'
import type { FileEntity } from '../../../src/toolkit/project/FileEntities.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import type { CanvasEntity } from '../../../src/toolkit/workspace/state/entities/formats/CanvasEntity.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'

import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'

/** @anchor entity-watch */
export class CanvasSourceChangeTest {
  private constructor() {}

  static {
    test('外部 Canvas 二进制变化经唯一监听重读，memory 可读新内容且拒绝旧基准', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = 'a'.repeat(32)
        const metadata: string = `guid: ${guid}\nquality: 80\n`
        const before: Uint8Array = CanvasConverter.toBinary(
          CanvasTsx.read('<Canvas name="修改前"></Canvas>'),
        )
        const after: Uint8Array = CanvasConverter.toBinary(
          CanvasTsx.read('<Canvas name="修改后"></Canvas>'),
        )
        await workspace.write('setting.json', 'guid: canvas\nname: 外部修改\nmainMap: ""')
        await workspace.write('ui.canvas', before)
        await workspace.write('ui.canvas.guid', metadata)
        await (async (): Promise<void> => {
          const app: Awaited<ReturnType<typeof workspace.open>> = await workspace.open()
          const service: WorkspaceModule = app.get(WorkspaceModule)
          const entities: ProjectEntities = app.get(ProjectEntities)
          service.updates.listen()
          const original: FileEntity = Option.getOrThrow(entities.resolve(guid))
          const snapshot: Awaited<ReturnType<ProjectEntities['snapshot']>> = entities.snapshot()
          assert.deepEqual(entities.read(original), before)
          const first: CanvasEntity = entities.canvas(guid)
          assert.equal(first.document.name, '修改前')

          assert.equal(service.views.readCanvas(guid).document.name, '修改前')
          await workspace.write('ui.canvas', after)
          const written: number = workspace.writtenBytes()
          await vi.waitFor((): void => {
            assert.equal(entities.canvas(guid).document.name, '修改后')
            assert.equal(service.views.readCanvas(guid).document.name, '修改后')
          })
          const current: FileEntity = Option.getOrThrow(entities.resolve(guid))
          assert.equal(current.guid, original.guid)
          assert.equal(current.relativePath, 'ui.canvas')
          assert.notEqual(current.revision, original.revision)
          assert.equal(current.guidRevision, original.guidRevision)
          assert.deepEqual(entities.read(current), after)
          const canvas: CanvasEntity = entities.canvas(guid)
          assert.equal(canvas.document.name, '修改后')
          assert.deepEqual(canvas.baseline.files, [
            { relativePath: 'ui.canvas', revision: current.revision },
            { relativePath: 'ui.canvas.guid', revision: current.guidRevision },
          ])
          assert.deepEqual(
            canvas.originals.map(
              (file: FileReference): { fileRelativePath: string; bytes: Uint8Array } => ({
                fileRelativePath: file.fileRelativePath,
                bytes: file.copyBytes(),
              }),
            ),
            [
              { fileRelativePath: 'ui.canvas', bytes: after },
              { fileRelativePath: 'ui.canvas.guid', bytes: new TextEncoder().encode(metadata) },
            ],
          )
          assert.equal(first.document.name, '修改前')
          assert.equal(
            snapshot.entities.find((item: FileEntity): boolean => item.guid === guid),
            original,
          )
          await assert.rejects(entities.commit(entities.prepare(original, before)), {
            code: 'baseline-conflict',
          })
          assert.notEqual(entities.snapshot(), snapshot)
          assert.deepEqual(first.originals[0]?.copyBytes(), before)
          assert.throws((): ReturnType<typeof entities.canvas> => entities.canvas('b'.repeat(32)), {
            code: 'canvas-guid-unresolved',
          })
          assert.equal(workspace.writtenBytes(), written)
        })()
        assert.deepEqual(
          new Uint8Array(await readFile(join(workspace.fullPath, 'ui.canvas'))),
          after,
        )
        assert.equal(await readFile(join(workspace.fullPath, 'ui.canvas.guid'), 'utf8'), metadata)
        assert.deepEqual(await readdir(workspace.fullPath), [
          'setting.json',
          'setting.json.guid',
          'ui.canvas',
          'ui.canvas.guid',
        ])
      } finally {
        await workspace.close()
      }
    })
  }
}
