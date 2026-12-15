import {
  CanvasPreviewService,
  type PreviewFrame,
} from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreview.ts'
import { CompressionTable } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { expect, test } from 'vitest'

import { Option } from 'effect'
import pino from 'pino'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'

import { Compute } from '../../../src/toolkit/workspace/compute/WorkspaceCompute.ts'
import { CanvasConversionService } from '../../../src/toolkit/workspace/delivery/presentation/conversion/canvas/CanvasConversion.ts'

import { WorkspaceModule } from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'

import { TsViewEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'

/**
 * @anchor workspace-service-stack
 * @anchor workspace-state-cache-inventory
 */
export class WorkspaceServicesTest {
  private constructor() {}

  static {
    test('预览按文件路径定位，指纹替换、删除、失败后清退且不共享可变 PNG', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await using entities: ProjectEntities = await ProjectEntities.make(
          workspace.files,
          Option.none(),
        )
        await using service: CanvasPreviewService = await CanvasPreviewService.open(
          entities,
          pino({ enabled: false }),
        )
        const draw: (value: number) => () => Promise<PreviewFrame> =
          (value: number): (() => Promise<PreviewFrame>) =>
          (): Promise<PreviewFrame> =>
            Promise.resolve({ png: Uint8Array.of(value), warnings: [] })
        const read: (path: string, fingerprint: string, value: number) => Promise<PreviewFrame> = (
          path: string,
          fingerprint: string,
          value: number,
        ): Promise<PreviewFrame> => service.firstFrame(path, fingerprint, draw(value))
        const a: PreviewFrame = await read('a.png', 'first', 1)
        a.png.fill(0)
        assert.deepEqual((await read('a.png', 'first', 2)).png, Uint8Array.of(1))
        assert.deepEqual((await read('b.png', 'first', 3)).png, Uint8Array.of(3))
        assert.deepEqual((await read('a.png', 'next', 4)).png, Uint8Array.of(4))
        assert.deepEqual((await read('a.png', 'first', 5)).png, Uint8Array.of(5))
        service.retainPaths(new Set(['b.png']))
        assert.deepEqual((await read('a.png', 'first', 6)).png, Uint8Array.of(6))
        assert.deepEqual((await read('b.png', 'first', 7)).png, Uint8Array.of(3))
        await assert.rejects(
          service.firstFrame('a.png', 'bad', (): Promise<never> =>
            Promise.reject(new Error('draw failed')),
          ),
          { message: 'draw failed' },
        )
        assert.deepEqual((await read('a.png', 'bad', 8)).png, Uint8Array.of(8))
      } finally {
        await workspace.close()
      }
    })
    test('Nest 工作区共享唯一实体和计算池，应用关闭释放服务', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()

      try {
        await workspace.write('setting.json', 'guid: a\nname: 测试\nmainMap: ""')
        const app: Awaited<ReturnType<typeof workspace.open>> = await workspace.open()
        const service: WorkspaceModule = app.get(WorkspaceModule)
        const conversion: CanvasConversionService = app.get(CanvasConversionService)
        assert.equal(service.entities, app.get(ProjectEntities))
        assert.equal(app.get(CanvasConversionService), conversion)
        assert.equal(service.status().settings.name, '测试')
        const html: string = '<Canvas name="共享"></Canvas>'
        const expected: string = CanvasConverter.toInlineBase64(CanvasTsx.read(html))
        const compute: Compute = app.get(Compute)
        const before: number = compute.completed
        assert.equal(await conversion.tsxToBase64(html), expected)
        assert.equal(await conversion.tsxToBase64(html), expected)
        assert.equal(compute.completed - before, 2)
        const written: number = workspace.writtenBytes()
        assert.throws(
          (): ReturnType<typeof service.views.readTs> => service.views.readTs('device'),
          { code: 'project-views', details: { deviceId: 'device' } },
        )
        assert.throws(
          (): ReturnType<typeof service.views.readCanvas> => service.views.readCanvas('canvas'),
          { code: 'canvas-guid-unresolved', details: { guid: 'canvas' } },
        )
        assert.throws(
          (): ReturnType<typeof service.diagnostics.inspect> =>
            service.diagnostics.inspect({
              entityIds: ['device'],
              baseline: { files: [], directories: [], fixedInputs: [] },
            }),
          { code: 'workspace-sdk-missing' },
        )
        assert.equal(workspace.writtenBytes(), written)
        await workspace.close()
        await assert.rejects(conversion.tsxToBase64(html))
      } catch (error: unknown) {
        await workspace.close()
        throw error
      }
    })

    test('视图实体编码交付真实 UTF-8 内容', (): void => {
      const text: string = '// 中文\nnamespace 测试 {}'

      const view: TsViewEntity = new TsViewEntity(
        'device',
        'views/零件.ts',
        { files: [], directories: [], fixedInputs: [] },
        {
          text,
          lineMap: [],
          positions: [],
          language: { lines: [0], calls: [], scripts: [], globals: [], variables: [] },
        },
        new CompressionTable([]),
      )
      assert.equal(view.sourceEntityId, 'device')
      assert.deepEqual(view.encode(), [
        { fileRelativePath: 'views/零件.ts', bytes: new TextEncoder().encode(text) },
      ])
    })

    test('两种 Host 模式报告缺少 SDK 和未知 Canvas，关闭后拒绝查询', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: a\nname: 测试\nmainMap: ""')
        const modes: readonly ViewMode[] = [ViewMode.Files, ViewMode.Memory]
        for (const mode of modes) {
          const host: Host = await Host.open(workspace.fullPath, mode, pino({ enabled: false }))
          try {
            assert.equal((await host.readWorkspaceStatus()).viewMode, mode)
            await assert.rejects(
              host.readView(
                'temp/quillkit/views/device.ts',
                new AbortController().signal,
                Option.none(),
              ),
              { code: 'view-not-found' },
            )
            await expect(host.readCanvas('canvas')).rejects.toThrow(
              'GUID 未指向独立 Canvas: canvas',
            )
          } finally {
            await host.close()
          }
          await expect(host.readWorkspaceStatus()).rejects.toThrow('Host 已关闭')
        }
      } finally {
        await workspace.close()
      }
    })
  }
}
