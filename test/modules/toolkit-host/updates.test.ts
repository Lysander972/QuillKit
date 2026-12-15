import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { mkdir, readFile, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'

import { test, vi } from 'vitest'
import { Option } from 'effect'
import type { CanvasKit } from 'canvaskit-wasm'
import pino from 'pino'
import { CanvasConverter } from '@quillkit/host/canvas'
import ts from 'typescript'

import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'

import type {
  CanvasPreviewDisplay,
  OpenCanvasPreviewRequest,
} from '../../../src/toolkit/workspace/delivery/inspection/preview/WorkspaceDisplays.ts'
import { DerivedViewPaths } from '../../../src/toolkit/project/DerivedViewPaths.ts'

import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'

/**
 * @anchor runtime-convergence-contract
 * @anchor workspace-view-mode-loop
 * @anchor derived-view-reconciliation
 * @anchor preview-resource-refresh
 * @anchor workspace-refresh-phases
 * @anchor workspace-entity-refresh-phases
 * @anchor host-preview-display
 * @anchor host-preview-display-dispatch
 */
export class WorkspaceUpdatesTest {
  private constructor() {}

  static {
    test('启动和监听修复编码与 GUID，格式修复遇到外部保存后保留批次重读', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const logs: string[] = []
      const guid: string = 'a123456789abcdef'.repeat(2)
      const mapGuid: string = 'b0123456789abcde'.repeat(2)
      const mapBytes: Buffer = Buffer.concat([
        Buffer.from([32]),
        Buffer.from(mapGuid),
        Buffer.from([2, 118, 49]),
      ])
      const repositoryRelativePath: string = 'temp/quillkit/bescript_reference/CodeRepo.ts'
      const testRelativePath: string = 'temp/quillkit/tests/smoke.test.ts'
      const code: string = 'begincodeV2\nname:Library\nguid:' + guid + '\nlines:\nendcode'
      const binary: Buffer = Buffer.from([0xff, 0, 13, 10])
      try {
        await mkdir(join(workspace.fullPath, 'Arena.map_/1'), { recursive: true })
        await mkdir(join(workspace.fullPath, 'temp/quillkit/tests'), { recursive: true })
        await workspace.write('setting.json', '\uFEFFguid: watch\r\nname: 监听\r\nmainMap: ""')
        await workspace.write('Library.code', '\uFEFF' + code.replaceAll('\n', '\r\n') + '\r\n')
        await workspace.write('Arena.map_/1/device.json', '\uFEFF{}\r')
        await workspace.write('Imported.map', mapBytes)
        await workspace.write('asset.bin', binary)
        await workspace.write('notes.txt', '\uFEFF章节\0内容\r\n')
        await workspace.write(testRelativePath, '\uFEFFexport const ready = false\r\n')
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino(
            { level: 'error' },
            {
              write(message: string): void {
                logs.push(message)
              },
            },
          ),
        )

        try {
          assert.equal(await readFile(join(workspace.fullPath, 'Library.code'), 'utf8'), code)
          assert.equal(await readFile(join(workspace.fullPath, 'Library.code.guid'), 'utf8'), guid)
          assert.equal(
            await readFile(join(workspace.fullPath, 'Imported.map.guid'), 'utf8'),
            mapGuid,
          )
          assert.deepEqual(await readFile(join(workspace.fullPath, 'Imported.map')), mapBytes)
          assert.equal(
            await readFile(join(workspace.fullPath, testRelativePath), 'utf8'),
            '\uFEFFexport const ready = false\r\n',
          )
          await assert.rejects(stat(join(workspace.fullPath, testRelativePath + '.guid')), {
            code: 'ENOENT',
          })
          assert.equal(
            await readFile(join(workspace.fullPath, 'setting.json'), 'utf8'),
            'guid: watch\nname: 监听\nmainMap: ""',
          )
          assert.equal(
            await readFile(join(workspace.fullPath, 'Arena.map_/1/device.json'), 'utf8'),
            '{}\n',
          )
          await assert.rejects(stat(join(workspace.fullPath, 'Arena.map_/1/device.json.guid')), {
            code: 'ENOENT',
          })
          assert.deepEqual(await readFile(join(workspace.fullPath, 'asset.bin')), binary)
          assert.deepEqual(
            await readFile(join(workspace.fullPath, 'notes.txt')),
            Buffer.from('章节\0内容\n', 'utf8'),
          )
          const generated: string = await readFile(
            join(workspace.fullPath, 'asset.bin.guid'),
            'utf8',
          )
          assert.equal(generated.length, 32)
          assert.equal(Buffer.from(generated, 'hex').toString('hex'), generated)
          assert.equal(generated[12], '4')
          assert.ok('89ab'.includes(generated.charAt(16)))
          const repositoryFullPath: string = join(workspace.fullPath, repositoryRelativePath)
          assert.deepEqual(await WorkspaceUpdatesTest.repositoryMethods(repositoryFullPath), [
            'Library',
          ])

          const updated: string = code.replace(
            'endcode',
            'fun debug.print(String Updated:Color 255,255,255,255:Bool 0)\nendcode',
          )

          await workspace.write('Library.code', '\uFEFF' + updated.replaceAll('\n', '\r\n'))
          await workspace.write(
            'Updated.code',
            '\uFEFFbegincodeV2\r\nname:Updated\r\nlines:\r\nendcode',
          )
          await workspace.write('notes.txt', '\uFEFF章节\r\n更新\0内容\r')
          await workspace.write(testRelativePath, '\uFEFFexport const ready = true\r\n')
          await vi.waitFor(async (): Promise<void> => {
            assert.deepEqual(logs, [])
            assert.equal(await readFile(join(workspace.fullPath, 'Library.code'), 'utf8'), updated)
            assert.equal(
              await readFile(join(workspace.fullPath, 'notes.txt'), 'utf8'),
              '章节\n更新\0内容\n',
            )
            assert.deepEqual(await WorkspaceUpdatesTest.repositoryMethods(repositoryFullPath), [
              'Library',
              'Updated',
            ])
            assert.equal(
              await readFile(join(workspace.fullPath, testRelativePath), 'utf8'),
              '\uFEFFexport const ready = true\r\n',
            )
          })

          assert.equal(await readFile(join(workspace.fullPath, 'Library.code.guid'), 'utf8'), guid)
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('memory 展示按登记交付，各自处理刷新、关闭和源删除', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const sourceEntityId: string = 'a'.repeat(32)
      const text: string = '<Canvas name="初始"></Canvas>'

      try {
        await workspace.write('setting.json', 'guid: watch\nname: 监听\nmainMap: ""')
        await workspace.write('ui.canvas', CanvasConverter.toBinary(CanvasTsx.read(text)))
        await workspace.write('ui.canvas.guid', sourceEntityId)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.none(),
          Option.some({
            backend: (): Promise<CanvasKit> => Promise.resolve(backend),
            fonts: [],
            player: Option.none(),
          }),
        )
        try {
          const request: OpenCanvasPreviewRequest = {
            sourceEntityId,
            viewport: { width: 2, height: 3 },
            previousFingerprint: Option.none(),
          }
          const signal: AbortSignal = AbortSignal.timeout(5000)
          const first: CanvasPreviewDisplay = await host.openPreview(request, signal)
          const second: CanvasPreviewDisplay = await host.openPreview(
            { ...request, viewport: { width: 3, height: 2 } },
            signal,
          )
          assert.notDeepEqual(
            Option.getOrThrow(Option.getOrThrow(await first.take(signal)).snapshot).firstFrame.png,
            Option.getOrThrow(Option.getOrThrow(await second.take(signal)).snapshot).firstFrame.png,
          )
          await first.close()
          await workspace.write(
            'ui.canvas',
            CanvasConverter.toBinary(CanvasTsx.read(text.replace('初始', '新版'))),
          )
          assert.equal(Option.getOrThrow(await second.take(signal)).view.document.name, '新版')
          assert.ok(Option.isNone(await first.take(signal)))
          await assert.rejects(
            readFile(join(workspace.fullPath, DerivedViewPaths.forCanvas('ui.canvas'))),
            { code: 'ENOENT' },
          )
          await unlink(join(workspace.fullPath, 'ui.canvas'))
          assert.ok(Option.isNone(await second.take(signal)))
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }

  private static async repositoryMethods(fullPath: string): Promise<readonly string[]> {
    const source: ts.SourceFile = ts.createSourceFile(
      'CodeRepo.ts',
      await readFile(fullPath, 'utf8'),
      ts.ScriptTarget.ES2022,
      true,
    )
    const namespace: ts.ModuleDeclaration = Option.getOrThrow(
      Option.fromUndefinedOr(source.statements.find(ts.isModuleDeclaration)),
    )
    assert.ok(namespace.body !== undefined && ts.isModuleBlock(namespace.body))
    return namespace.body.statements
      .filter(ts.isFunctionDeclaration)
      .map(
        (entry: ts.FunctionDeclaration): string =>
          Option.getOrThrow(Option.fromUndefinedOr(entry.name)).text,
      )
  }
}
