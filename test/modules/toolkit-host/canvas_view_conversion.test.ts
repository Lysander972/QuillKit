import { WorkspaceModule } from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'
import type { CanvasFrameDefinition } from '../../../src/toolkit/assets/delivery/image_processing/processing/CanvasAssetPlacement.ts'
import { CanvasAssetRequestKind } from '../../../src/toolkit/assets/delivery/candidate_lifecycle/tasks/AssetTaskContracts.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { GuidMetadataParser } from '../../../src/toolkit/project/FileEntities.ts'
import { HjsonDocument } from '../../../src/toolkit/foundation/hjson/HjsonDocument.ts'
import { ImageSlice } from '../../../src/toolkit/canvas/ImageSlice.ts'
import { BaselineConflict } from '../../../src/toolkit/project/LogicalEntities.ts'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import pino from 'pino'
import { expect, test } from 'vitest'

import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { type CanvasViewConversionPort } from '../../../src/toolkit/workspace/delivery/presentation/conversion/tsx/CanvasViewConversion.ts'
import { CanvasViewEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import {
  ReplaceCanvasViewRequest,
  type EditingCandidate,
} from '../../../src/toolkit/workspace/delivery/authoring/editing/Editing.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import type { CanvasEntity } from '../../../src/toolkit/workspace/state/entities/formats/CanvasEntity.ts'
import { StringVar, Vector3Var, type CanvasNode } from '@quillkit/host/canvas/model'
import {
  CanvasEntityFixture,
  CanvasTestWorkspace,
} from '../toolkit-file-support/CanvasTestWorkspace.ts'
import { CanvasPreviewFont } from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreviewInputs.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'

/** @anchor tsx-service-contract */
export class CanvasViewConversionTests {
  private constructor() {}

  static {
    test('Canvas patch 穿透图片 GUID，比例与历史像素字段分开，旧候选按图片基准拒绝', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const guid: string = 'a'.repeat(32)
      const imageGuid: string = 'b'.repeat(32)
      const bytes: Uint8Array = CanvasConverter.toBinary(
        CanvasTsx.read(
          `<Canvas name="切片"><UIRect name="窗框" slicedPicGuid="${imageGuid}" /></Canvas>`,
        ),
      )
      try {
        await workspace.write('setting.json', 'guid: slices\nname: 切片\nmainMap: ""')
        await workspace.write('ui.canvas', bytes)
        await workspace.write('ui.canvas.guid', guid)
        await workspace.write('frame.png', await readFile('test/data/canvas-render/typescript.png'))
        await workspace.write(
          'frame.png.guid',
          `guid: ${imageGuid}\nquality: 82\nmaxSize: 64\nslice: "1,2,3,4,0,0,0,0"\nslice2: "0.1,0.2,0.3,0.4,0,0,0,0"`,
        )
        const application: Awaited<ReturnType<FileTestWorkspace['open']>> = await workspace.open()
        const service: WorkspaceModule = application.get(WorkspaceModule)
        try {
          const signal: AbortSignal = new AbortController().signal
          const original: CanvasViewEntity = service.views.readCanvas(guid)
          assert.deepEqual(
            original.document.root
              .children()
              .map((node: CanvasNode): CanvasNode['imageSlices'] => node.imageSlices),
            [
              {
                slice: Option.some([0.1, 0.2, 0.3, 0.4, 0, 0, 0, 0]),
                legacySlice: Option.some([1, 2, 3, 4, 0, 0, 0, 0]),
              },
            ],
          )
          await assert.rejects(
            service.editing.replace(
              new ReplaceCanvasViewRequest(
                original,
                original.text.replace('legacySlice={[1, 2, 3, 4', 'legacySlice={[2, 2, 3, 4'),
              ),
            ),
            { message: 'legacySlice 只允许原样保留或移除' },
          )
          const edited: string = original.text.replace(
            'slice={[0.1, 0.2, 0.3, 0.4',
            'slice={[0.2, 0.2, 0.3, 0.4',
          )
          const candidate: EditingCandidate = await service.editing.replace(
            new ReplaceCanvasViewRequest(original, edited),
          )
          const stale: EditingCandidate = await service.editing.replace(
            new ReplaceCanvasViewRequest(original, edited),
          )
          await service.updates.commitEdit(
            (): Promise<EditingCandidate> => Promise.resolve(candidate),
            Option.some(signal),
          )
          assert.deepEqual(
            new Uint8Array(await readFile(join(workspace.fullPath, 'ui.canvas'))),
            bytes,
          )
          const metadata: string = await readFile(
            join(workspace.fullPath, 'frame.png.guid'),
            'utf8',
          )
          assert.deepEqual(GuidMetadataParser.imageSlices(metadata), {
            slice: Option.some([0.2, 0.2, 0.3, 0.4, 0, 0, 0, 0]),
            legacySlice: Option.some([1, 2, 3, 4, 0, 0, 0, 0]),
          })
          assert.equal(Option.getOrThrow(GuidMetadataParser.textureMaxSize(metadata)), 64)
          assert.equal(HjsonDocument.read(metadata).fields.get('quality'), 82)
          assert.deepEqual(
            service.views
              .readCanvas(guid)
              .document.root.children()
              .map(
                (node: CanvasNode): CanvasNode['imageSlices']['slice'] => node.imageSlices.slice,
              ),
            [Option.some([0.2, 0.2, 0.3, 0.4, 0, 0, 0, 0])],
          )
          await assert.rejects(
            service.updates.commitEdit(
              (): Promise<EditingCandidate> => Promise.resolve(stale),
              Option.some(signal),
            ),
            BaselineConflict,
          )
        } finally {
          await application.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('图片比例在导入尺寸上按单精度和中点取偶计算，非法几何按游戏重置', (): void => {
      assert.deepEqual(
        ImageSlice.pixels(
          {
            slice: Option.some([0.125, 0.375, 0.125, 0.375, 0, 0, 0, 0]),
            legacySlice: Option.some([99, 99, 99, 99, 0, 0, 0, 0]),
          },
          20,
          20,
        ),
        [2, 8, 2, 8, 0, 0, 0, 0],
      )
      assert.deepEqual(
        ImageSlice.pixels(
          { slice: Option.none(), legacySlice: Option.some([1.5, 2.5, 0, 0, 0, 0, 0, 0]) },
          10,
          10,
        ),
        [2, 2, 0, 0, 0, 0, 0, 0],
      )
      assert.deepEqual(
        ImageSlice.pixels(
          { slice: Option.some([0.8, 0.8, 0, 0, 0, 0, 0, 0]), legacySlice: Option.none() },
          10,
          10,
        ),
        [0, 0, 0, 0, 0, 0, 0, 0],
      )
      assert.deepEqual(
        ImageSlice.pixels(
          { slice: Option.some([0.1, 0.1, 0, 0, 0.5, 0.5, 0, 0]), legacySlice: Option.none() },
          10,
          10,
        ),
        [0, 0, 0, 0, 0, 0, 0, 0],
      )
      assert.throws((): void => {
        GuidMetadataParser.imageSlices(`guid: ${'b'.repeat(32)}\nslice2: "0,,0,0,0,0,0,0"`)
      })
    })

    test('Host 在同一 Canvas 应用一张共享窗框和一个静态图标并保留主体几何', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const canvasGuid: string = 'a'.repeat(32)
      const frameGuid: string = 'b'.repeat(32)
      const iconGuid: string = 'c'.repeat(32)
      const png: Uint8Array = await readFile('test/data/canvas-render/typescript.png')
      const canvasRelativePath: string = 'ui/layout.canvas'
      const originalBytes: Uint8Array = CanvasConverter.toBinary(
        CanvasTsx.read(
          '<Canvas name="菜单"><UIRect name="小窗口" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" pos={[20,-30,0]} size={[40,30,0]}><UILabel name="标题" text="装备"></UILabel></UIRect><UIRect name="大窗口" anchor="MIDDLE_CENTER" parentAnchor="MIDDLE_CENTER" pos={[90,-70,0]} size={[90,60,0]}></UIRect><UIRawImage name="装备图标" pos={[8,-9,0]} size={[12,12,0]}></UIRawImage></Canvas>',
        ),
      )
      try {
        await workspace.write('setting.json', 'guid: canvas\nname: Canvas 读写\nmainMap: ""')
        await mkdir(join(workspace.fullPath, 'ui'))
        await workspace.write(canvasRelativePath, originalBytes)
        await workspace.write(canvasRelativePath + '.guid', 'guid: ' + canvasGuid)
        await workspace.write('ui/frame.png', png)
        await workspace.write('ui/frame.png.guid', 'guid: ' + frameGuid)
        await workspace.write('ui/icon.png', png)
        await workspace.write('ui/icon.png.guid', 'guid: ' + iconGuid)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.none(),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [await CanvasPreviewFont.load(resolve('res/fonts/Alibaba-Puhui_Medium.ttf'))],
          }),
        )
        try {
          const original: CanvasViewEntity = await host.readCanvas(canvasGuid)
          const signal: AbortSignal = new AbortController().signal
          const frame: CanvasFrameDefinition = {
            role: 'window-frame',
            styleVersion: 'workshop-v1',
            guid: frameGuid,
            texture: { width: 12, height: 10 },
            source: { left: 0, bottom: 0, right: 12, top: 10 },
            sourceBody: { left: 2, bottom: 1, right: 9, top: 8 },
            borders: { left: 3, bottom: 2, right: 4, top: 3 },
          }
          const request: Parameters<Host['applyCanvasSelection']>[0] = {
            kind: CanvasAssetRequestKind.Selection,
            canvasGuid,
            baseline: original.baseline,
            styleVersion: 'workshop-v1',
            frameTargets: [
              { nodeIndex: 0, role: 'window-frame' },
              { nodeIndex: 1, role: 'window-frame' },
            ],
            iconTargets: [{ nodeIndex: 2, role: 'equipment' }],
            frames: [{ ...frame, styleVersion: 'ornate-v1', guid: 'e'.repeat(32) }, frame],
            icons: [{ role: 'equipment', styleVersion: 'workshop-v1', guid: iconGuid }],
          }
          const filesBefore: readonly string[] = await readdir(join(workspace.fullPath, 'ui'))
          await expect(
            host.applyCanvasSelection(
              {
                ...request,
                icons: [{ role: 'equipment', styleVersion: 'workshop-v1', guid: 'd'.repeat(32) }],
              },
              signal,
            ),
          ).rejects.toThrow('GUID 未指向工程 PNG')
          await expect(
            host.applyCanvasSelection({ ...request, styleVersion: 'missing-style' }, signal),
          ).rejects.toThrow('该风格缺少已确认资产')
          assert.deepEqual(
            new Uint8Array(await readFile(join(workspace.fullPath, canvasRelativePath))),
            originalBytes,
          )
          const committed: Awaited<ReturnType<Host['applyCanvasSelection']>> =
            await host.applyCanvasSelection(request, signal)
          assert.equal(committed.written, true)
          assert.ok(committed.reread.updatedEntityIds.includes('canvas:' + canvasRelativePath))
          const reread: CanvasViewEntity = await host.readCanvas(canvasGuid)
          const nodes: ReturnType<typeof reread.document.root.children> =
            reread.document.root.children()
          const originalNodes: ReturnType<typeof original.document.root.children> =
            original.document.root.children()
          assert.deepEqual(
            nodes.map((node: CanvasNode): unknown => Option.getOrThrow(node.fields.get('name'))),
            [
              StringVar.of('小窗口底图'),
              StringVar.of('小窗口'),
              StringVar.of('大窗口底图'),
              StringVar.of('大窗口'),
              StringVar.of('装备图标'),
            ],
          )
          const subjectPairs: readonly (readonly [number, number])[] = [
            [0, 1],
            [1, 3],
            [2, 4],
          ]
          for (const [index, subjectIndex] of subjectPairs) {
            for (const field of ['Pos', 'size', 'anchor', 'parentAnchor'])
              assert.deepEqual(
                nodes[subjectIndex]?.fields.get(field),
                originalNodes[index]?.fields.get(field),
              )
          }
          assert.deepEqual(nodes[1]?.children(), originalNodes[0]?.children())
          for (const index of [0, 2])
            assert.deepEqual(
              nodes[index]?.fields.get('slicedPicGuid'),
              Option.some(StringVar.of(frameGuid)),
            )
          assert.deepEqual(nodes[0]?.fields.get('size'), Option.some(Vector3Var.of(45, 33, 0)))
          assert.deepEqual(nodes[0].fields.get('Pos'), Option.some(Vector3Var.of(18, -28, 0)))
          assert.deepEqual(nodes[2]?.fields.get('size'), Option.some(Vector3Var.of(95, 63, 0)))
          assert.deepEqual(nodes[2].fields.get('Pos'), Option.some(Vector3Var.of(90.5, -69.5, 0)))
          assert.deepEqual(nodes[4]?.fields.get('fileGuid'), Option.some(StringVar.of(iconGuid)))
          assert.deepEqual(await readdir(join(workspace.fullPath, 'ui')), filesBefore)
          await expect(host.applyCanvasSelection(request, signal)).rejects.toThrow(
            '九宫格应用目标须为无预有底图和效果的固定尺寸方框',
          )
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('独立 TSX 生成完整文档，按当前文本反转并保留 Canvas 来源', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: CanvasViewConversionPort = fixture.tsx
        const canvas: CanvasEntity = CanvasEntityFixture.fromDocument(
          CanvasTsx.read(
            '<Canvas name="原布局"><UILabel name="文本" text="旧值"></UILabel></Canvas>',
          ),
        )
        const view: CanvasViewEntity = new CanvasViewEntity(
          canvas.id,
          'views/界面.tsx',
          canvas.baseline,
          '<Canvas name="新布局"><UILabel name="文本" text="新值" /></Canvas>',
          canvas.document,
        )
        const before: string = JSON.stringify([canvas, view])
        const bytes: Uint8Array = CanvasConverter.toBinary(canvas.document)
        const written: number = fixture.workspace.writtenBytes()
        const moduleRelativePath: string = '../bescript_reference/canvas.ts'
        const result: CanvasViewEntity = await service.toTsx(
          canvas,
          view.viewRelativePath,
          moduleRelativePath,
        )
        expect(result.text).toContain('from "../bescript_reference/canvas.ts"')
        expect(result.text).toContain('export default <Canvas')
        assert.deepEqual(CanvasConverter.toBinary(CanvasTsx.read(result.text)), bytes)
        expect((): ReturnType<CanvasViewEntity['encode']> =>
          new CanvasViewEntity(
            canvas.id,
            result.viewRelativePath,
            canvas.baseline,
            result.text + '\n',
            canvas.document,
          ).encode(),
        ).toThrow('文件输出不得以换行结束')
        assert.deepEqual(result.baseline, canvas.baseline)
        assert.equal(result.sourceEntityId, canvas.id)
        const reversed: CanvasEntity = await service.fromTsx(view, canvas)
        assert.equal(reversed.document.name, '新布局')
        assert.deepEqual(reversed.originals, canvas.originals)
        assert.equal(reversed.declaration, canvas.declaration)
        assert.deepEqual(
          CanvasConverter.toBinary(reversed.document),
          CanvasConverter.toBinary(CanvasTsx.read(view.text)),
        )
        assert.equal(reversed.id, canvas.id)
        assert.equal(JSON.stringify([canvas, view]), before)
        assert.deepEqual(CanvasConverter.toBinary(canvas.document), bytes)
        assert.equal(fixture.workspace.writtenBytes(), written)
      })()
    })

    test('Host TSX 编辑零写入准备，实际提交只改 Canvas 二进制，重读得到更新视图', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = 'a'.repeat(32)
        const metadata: string = `// 保留注释\r\nguid: ${guid}\r\nquality: 80\r\n`
        const canvasRelativePath: string = 'ui/界面.canvas'
        const canvasFullPath: string = join(workspace.fullPath, canvasRelativePath)
        const originalHtml: string =
          '<Canvas name="原布局"><UILabel name="文本" text="旧值" legacyPos={[10, 20, 0]}></UILabel></Canvas>'
        const originalBytes: Uint8Array = CanvasConverter.toBinary(CanvasTsx.read(originalHtml))
        await workspace.write('setting.json', 'guid: canvas\nname: Canvas 读写\nmainMap: ""')
        await mkdir(join(workspace.fullPath, 'ui'))
        await workspace.write(canvasRelativePath, originalBytes)
        await workspace.write(canvasRelativePath + '.guid', metadata)
        const application: Awaited<ReturnType<FileTestWorkspace['open']>> = await workspace.open(
          ViewMode.Memory,
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [await CanvasPreviewFont.load('res/fonts/Alibaba-Puhui_Medium.ttf')],
          }),
        )
        const service: WorkspaceModule = application.get(WorkspaceModule)
        try {
          const normalizedMetadata: string = `// 保留注释\nguid: ${guid}\nquality: 80\n`
          assert.equal(await readFile(canvasFullPath + '.guid', 'utf8'), normalizedMetadata)
          const metadataBeforeEdit: Buffer = await readFile(canvasFullPath + '.guid')
          const original: CanvasViewEntity = service.views.readCanvas(guid)
          assert.equal(original.viewRelativePath, 'temp/quillkit/views/ui/界面.tsx')
          assert.deepEqual(CanvasConverter.toBinary(CanvasTsx.read(original.text)), originalBytes)
          const signal: AbortSignal = new AbortController().signal
          const unchanged: EditingCandidate = await service.editing.replace(
            new ReplaceCanvasViewRequest(original, original.text),
          )
          assert.equal(
            (
              await service.updates.commitEdit(
                (): Promise<EditingCandidate> => Promise.resolve(unchanged),
                Option.some(signal),
              )
            ).written,
            false,
          )
          await expect(
            service.editing.replace(new ReplaceCanvasViewRequest(original, '<html/>')),
          ).rejects.toThrow('当前位置不支持节点 html')
          await assert.rejects(
            service.editing.replace(
              new ReplaceCanvasViewRequest(
                original,
                original.text.replace('legacyPos={[10, 20, 0]}', 'legacyPos={[11, 20, 0]}'),
              ),
            ),
            // eslint-disable-next-line toolkit-test-regex/usage -- 核对旧位置只读诊断，字段名与说明间含实际位置。
            /旧位置.*只读/u,
          )
          for (const malformed of [
            original.text.replace('../../bescript_reference/canvas.ts', '../../wrong/canvas.ts'),
            original.text.replace('legacyPos={[10, 20, 0]}', 'pos={position}'),
            original.text.replace('legacyPos={[10, 20, 0]}', 'anchor={ExtentType.PERCENT}'),
            original.text.replace('legacyPos={[10, 20, 0]}', 'anchor={29}'),
          ]) {
            await assert.rejects(
              service.editing.replace(new ReplaceCanvasViewRequest(original, malformed)),
            )
            assert.deepEqual(new Uint8Array(await readFile(canvasFullPath)), originalBytes)
          }
          const updatedText: string = original.text
            .replace('旧值', '新值 & 中文')
            .replace('legacyPos={[10, 20, 0]}', 'pos={[11, 20, 0]} anchor={4}')
          const candidate: EditingCandidate = await service.editing.replace(
            new ReplaceCanvasViewRequest(original, updatedText),
          )
          assert.deepEqual(new Uint8Array(await readFile(canvasFullPath)), originalBytes)
          const committed: Awaited<ReturnType<typeof service.updates.commitEdit>> =
            await service.updates.commitEdit(
              (): Promise<EditingCandidate> => Promise.resolve(candidate),
              Option.some(signal),
            )
          assert.equal(committed.written, true)
          assert.ok(committed.reread.updatedEntityIds.includes('canvas:' + canvasRelativePath))
          const actual: Uint8Array = new Uint8Array(await readFile(canvasFullPath))
          assert.deepEqual(
            actual,
            CanvasConverter.toBinary(
              CanvasTsx.read(
                originalHtml
                  .replace('旧值', '新值 & 中文')
                  .replace(
                    'legacyPos={[10, 20, 0]}',
                    'pos={[11, 20, 0]} anchor={TextAnchor.MIDDLE_CENTER}',
                  ),
              ),
            ),
          )
          assert.deepEqual(await readFile(canvasFullPath + '.guid'), metadataBeforeEdit)
          const reread: CanvasViewEntity = service.views.readCanvas(guid)
          assert.deepEqual(CanvasConverter.toBinary(CanvasTsx.read(reread.text)), actual)
          assert.equal(CanvasTsx.read(reread.text).name, original.document.name)
          assert.notDeepEqual(reread.baseline, original.baseline)
          await expect(
            service.updates.commitEdit(
              (): Promise<EditingCandidate> => Promise.resolve(candidate),
              Option.some(signal),
            ),
          ).rejects.toMatchObject({
            code: 'baseline-conflict',
          })
          const preparedAgain: EditingCandidate = await service.editing.replace(
            new ReplaceCanvasViewRequest(reread, updatedText),
          )
          assert.deepEqual(preparedAgain.baseline, reread.baseline)
        } finally {
          await application.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}
