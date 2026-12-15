import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Option, Result } from 'effect'
import { expect, test } from 'vitest'
import { CanvasConverter } from '@quillkit/host/canvas'
import {
  ReplaceCanvasViewRequest,
  type EditingCandidate,
} from '../../../src/toolkit/workspace/delivery/authoring/editing/Editing.ts'

import type { CanvasViewEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'

import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { WorkspaceModule } from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'
import type { WorkspaceEditResult } from '../../../src/toolkit/workspace/host/composition/WorkspaceUpdates.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'

export class EditingBoundaryTest {
  private constructor() {}

  static {
    test('复制的候选和旧会话候选均不能提交，新候选正常写入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const canvasGuid: string = 'a'.repeat(32)
      const original: string = '<Canvas name="原始"></Canvas>'
      const updated: string = '<Canvas name="修改"></Canvas>'
      const originalBytes: Uint8Array = CanvasConverter.toBinary(CanvasTsx.read(original))
      const canvasFullPath: string = join(workspace.fullPath, 'menu.canvas')
      try {
        await workspace.write('setting.json', 'guid: editing\nname: 边界\nmainMap: ""')
        await workspace.write('menu.canvas', originalBytes)
        await workspace.write('menu.canvas.guid', canvasGuid)
        const canvas: NonNullable<Parameters<typeof Host.open>[4]> = Option.some({
          backend: (): ReturnType<typeof CpuTestBackend.initialize> => CpuTestBackend.initialize(),
          fonts: [],
        })
        const signal: AbortSignal = new AbortController().signal
        const before: Awaited<ReturnType<FileTestWorkspace['open']>> = await workspace.open(
          ViewMode.Memory,
          canvas,
        )
        const beforeService: WorkspaceModule = before.get(WorkspaceModule)
        let candidate: EditingCandidate
        try {
          const view: CanvasViewEntity = beforeService.views.readCanvas(canvasGuid)
          candidate = await beforeService.editing.replace(
            new ReplaceCanvasViewRequest(view, updated),
          )
          await expect(
            beforeService.updates.commitEdit(
              (): Promise<EditingCandidate> => Promise.resolve({ ...candidate }),
              Option.some(signal),
            ),
          ).rejects.toThrow('候选不属于当前工作区编辑服务')
          assert.deepEqual(await readFile(canvasFullPath), Buffer.from(originalBytes))
        } finally {
          await before.close()
        }
        const after: Awaited<ReturnType<FileTestWorkspace['open']>> = await workspace.open(
          ViewMode.Memory,
          canvas,
        )
        const afterService: WorkspaceModule = after.get(WorkspaceModule)
        try {
          await expect(
            afterService.updates.commitEdit(
              (): Promise<EditingCandidate> => Promise.resolve(candidate),
              Option.some(signal),
            ),
          ).rejects.toThrow('候选不属于当前工作区编辑服务')
          assert.deepEqual(await readFile(canvasFullPath), Buffer.from(originalBytes))
          const view: CanvasViewEntity = afterService.views.readCanvas(canvasGuid)
          const current: EditingCandidate = await afterService.editing.replace(
            new ReplaceCanvasViewRequest(view, updated),
          )
          assert.deepEqual(current.baseline, candidate.baseline)
          assert.equal(
            (
              await afterService.updates.commitEdit(
                (): Promise<EditingCandidate> => Promise.resolve(current),
                Option.some(signal),
              )
            ).written,
            true,
          )
          assert.deepEqual(
            await readFile(canvasFullPath),
            Buffer.from(CanvasConverter.toBinary(CanvasTsx.read(updated))),
          )
        } finally {
          await after.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test.each([
      { name: '有效界面经过正式链路写入', content: '', writable: true },
      {
        name: '通过统一提交入口拒绝损坏素材并保留工程字节',
        content: `<UIRawImage name="missing" size={[2,2,1]} fileGuid="${'b'.repeat(32)}"></UIRawImage>`,
        writable: false,
      },
    ])(
      '编辑边界：$name',
      async ({ content, writable }: { content: string; writable: boolean }): Promise<void> => {
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        const canvasGuid: string = 'a'.repeat(32)
        const canvasRelativePath: string = 'menu.canvas'
        const canvasFullPath: string = join(workspace.fullPath, canvasRelativePath)
        const original: string = '<Canvas name="原始"></Canvas>'
        const updated: string = `<Canvas name="修改">${content}</Canvas>`
        const originalBytes: Uint8Array = CanvasConverter.toBinary(CanvasTsx.read(original))
        try {
          await workspace.write('setting.json', 'guid: editing\nname: 边界\nmainMap: ""')
          await workspace.write(canvasRelativePath, originalBytes)
          await workspace.write(canvasRelativePath + '.guid', canvasGuid)
          await workspace.write('broken.png', Uint8Array.of(1))
          await workspace.write('broken.png.guid', 'b'.repeat(32))
          const backend: Awaited<ReturnType<typeof CpuTestBackend.initialize>> =
            await CpuTestBackend.initialize()
          const committed: boolean = await (async (): Promise<boolean> => {
            const service: WorkspaceModule = (
              await workspace.open(
                ViewMode.Memory,
                Option.some({
                  backend: (): Promise<typeof backend> => Promise.resolve(backend),
                  fonts: [],
                  player: Option.none(),
                }),
              )
            ).get(WorkspaceModule)
            const view: CanvasViewEntity = service.views.readCanvas(canvasGuid)
            const outcome: Result.Result<boolean, unknown> = await Promise.resolve()
              .then((): Promise<boolean> =>
                service.updates
                  .commitEdit(
                    (): ReturnType<typeof service.editing.replace> =>
                      service.editing.replace(new ReplaceCanvasViewRequest(view, updated)),
                    Option.none(),
                  )
                  .then((result: WorkspaceEditResult): boolean => result.written),
              )
              .then(Result.succeed, Result.fail)
            return Result.isSuccess(outcome) && outcome.success
          })()
          const expected: Uint8Array = writable
            ? CanvasConverter.toBinary(CanvasTsx.read(updated))
            : originalBytes
          assert.deepEqual(
            await readFile(canvasFullPath),
            Buffer.from(expected),
            '工程 Canvas 字节与提交合同不符',
          )
          assert.equal(committed, writable)
        } finally {
          await workspace.close()
        }
      },
    )
  }
}
