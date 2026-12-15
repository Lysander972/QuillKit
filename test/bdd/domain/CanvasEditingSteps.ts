import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Option } from 'effect'
import pino from 'pino'
import { z } from 'zod'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { CanvasTsx } from '../../../src/toolkit/canvas/CanvasTsx.ts'
import type { CanvasNode } from '../../../src/toolkit/canvas/CanvasValues.ts'
import type { ImageSlices } from '../../../src/toolkit/canvas/ImageSlice.ts'
import { GuidMetadataParser } from '../../../src/toolkit/project/FileEntities.ts'
import { DerivedViewPaths } from '../../../src/toolkit/project/DerivedViewPaths.ts'
import {
  BescriptConverter,
  BescriptWriter,
} from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import {
  LocalAstCallRewriter,
  type CallArgument,
  type CallSignature,
  type LocalAst,
} from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { SdkDocument } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import {
  CanvasViewEntity,
  type ToolkitEntity,
} from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import { CanvasPreviewBackend } from '../../../src/toolkit/workspace/compute/CanvasPreviewBackend.ts'
import { CanvasPreviewFont } from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreviewInputs.ts'
import type { CanvasFont } from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import type { StartupReport } from '../../../src/toolkit/workspace/host/composition/StartupPhase.ts'
import type { ViewProgress } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import type { RequirementSteps } from '../../../tools/cli/requirements/RequirementSteps.ts'
import { RuntimeWorkspace } from '../runtime/RuntimeWorkspace.ts'

interface CanvasEditingWorld {
  metadata: ImageSlices
  projections: readonly ImageSlices[]
  errors: readonly string[]
}

interface CanvasRefreshWorld {
  name: string
  slice: ImageSlices
  errors: readonly string[]
}

enum CanvasEditingMode {
  Standalone = '独立 Canvas',
  Base64 = 'Base64 内联',
  Hjson = 'Hjson 内联',
  Create = '新建 Canvas',
}

/** @anchor canvas-image-slice-editing */
export class CanvasEditingSteps {
  private constructor() {}

  public static register(steps: RequirementSteps): void {
    steps.When(
      '通过 Host 在{string}中将共享图片切片改为比例',
      { timeout: 30_000 },
      async function (this: CanvasEditingWorld, mode: string): Promise<void> {
        const kind: CanvasEditingMode = z.enum(CanvasEditingMode).parse(mode)
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeWorkspace.create('image-slice')
        const imageGuid: string = 'b'.repeat(32)
        const canvasGuid: string = 'c'.repeat(32)
        const layout: string = `<Canvas name="切片"><UIRect name="窗框一" slicedPicGuid="${imageGuid}" /><UIRect name="窗框二" slicedPicGuid="${imageGuid}" /></Canvas>`
        const canvasBytes: Uint8Array = CanvasConverter.toBinary(CanvasTsx.read(layout))
        const deviceRelativePath: string = 'arena.map_/1'
        const scriptRelativePath: string = deviceRelativePath + '/scripts/Layout.code'
        await mkdir(join(workspace.path, deviceRelativePath, 'scripts'), { recursive: true })
        const ast: LocalAst = BescriptConverter.parse(
          'begincodeV2\nname:Layout\nlines:\nCanvas screen=fun create.canvas(Canvas )\nendcode',
        )
        const inline: string =
          kind === CanvasEditingMode.Hjson
            ? CanvasConverter.toInlineHjson(CanvasTsx.read(layout))
            : CanvasConverter.toInlineBase64(CanvasTsx.read(layout))
        const script: string = BescriptWriter.serialize({
          ...ast,
          nodes: LocalAstCallRewriter.map(ast.nodes, (call: CallSignature): CallSignature => ({
            ...call,
            arguments: call.arguments.map((argument: CallArgument): CallArgument => ({
              ...argument,
              decodedText: inline,
            })),
          })),
        })
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: slices\nname: 切片\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          [deviceRelativePath + '/device.json', 'type:54'],
          [deviceRelativePath + '/scripts/list.json', '["Layout"]'],
          [scriptRelativePath, script],
          ['ui.canvas.guid', canvasGuid],
          ['frame.png.guid', `guid: ${imageGuid}\nquality:82\nslice:"1,2,3,4,0,0,0,0"`],
        ]
        for (const [relativePath, content] of files)
          await writeFile(join(workspace.path, relativePath), content)
        await writeFile(join(workspace.path, 'ui.canvas'), canvasBytes)
        await writeFile(
          join(workspace.path, 'frame.png'),
          await readFile('test/data/canvas-render/typescript.png'),
        )
        const errors: string[] = []
        const fonts: readonly CanvasFont[] = [
          await CanvasPreviewFont.load('res/fonts/Alibaba-Puhui_Medium.ttf'),
        ]
        const host: Host = await Host.open(
          workspace.path,
          ViewMode.Memory,
          pino(
            { level: 'error' },
            {
              write(message: string): void {
                errors.push(message)
              },
            },
          ),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
          Option.some({ backend: CanvasPreviewBackend.onDemand(Option.none()), fonts }),
        )
        try {
          const signal: AbortSignal = new AbortController().signal
          if (kind === CanvasEditingMode.Create) {
            await host.writeView(
              DerivedViewPaths.forCanvas('new.canvas'),
              layout.replaceAll(
                'slicedPicGuid=',
                'slice={[0.2,0.2,0.3,0.4,0,0,0,0]} slicedPicGuid=',
              ),
              signal,
              '创建切片 Canvas',
            )
          } else {
            const view: ToolkitEntity =
              kind === CanvasEditingMode.Standalone
                ? await host.readCanvas(canvasGuid)
                : await host.readView(
                    DerivedViewPaths.ts(deviceRelativePath),
                    new AbortController().signal,
                    Option.none(),
                  )
            const sourceBefore: Buffer = await readFile(
              join(
                workspace.path,
                kind === CanvasEditingMode.Standalone ? 'ui.canvas' : scriptRelativePath,
              ),
            )
            const conflicting: string = view.text
              .replaceAll('legacySlice={', 'slice={[0.3, 0.2, 0.3, 0.4, 0, 0, 0, 0]} legacySlice={')
              .replace('slice={[0.3,', 'slice={[0.2,')
            await assert.rejects(
              host.writeView(view.viewRelativePath, conflicting, signal, '检查共享图片冲突'),
              { message: '同一图片的九宫格修改互相冲突' },
            )
            const edited: string = view.text.replace(
              'legacySlice={',
              'slice={[0.2, 0.2, 0.3, 0.4, 0, 0, 0, 0]} legacySlice={',
            )
            await host.writeView(view.viewRelativePath, edited, signal, '修改共享图片切片')
            assert.deepEqual(
              await readFile(
                join(
                  workspace.path,
                  kind === CanvasEditingMode.Standalone ? 'ui.canvas' : scriptRelativePath,
                ),
              ),
              sourceBefore,
            )
          }
          this.metadata = GuidMetadataParser.imageSlices(
            await readFile(join(workspace.path, 'frame.png.guid'), 'utf8'),
          )
          this.projections = (await host.readCanvas(canvasGuid)).document.root
            .children()
            .map((node: CanvasNode): ImageSlices => node.imageSlices)
          this.errors = errors
        } finally {
          await host.close()
        }
      },
    )
    steps.Then(
      '图片 GUID 保存比例且所有共享节点显示同一切片',
      function (this: CanvasEditingWorld): void {
        const expected: ImageSlices = {
          slice: Option.some([0.2, 0.2, 0.3, 0.4, 0, 0, 0, 0]),
          legacySlice: Option.some([1, 2, 3, 4, 0, 0, 0, 0]),
        }
        assert.deepEqual(this.metadata, expected)
        assert.deepEqual(this.projections, [expected, expected])
        assert.deepEqual(this.errors, [])
      },
    )
    steps.When(
      'files Host 首次交付期间实际修改 Canvas 与图片 GUID',
      { timeout: 30_000 },
      async function (this: CanvasRefreshWorld): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeWorkspace.create('view-refresh')
        const guid: string = 'c'.repeat(32)
        const imageGuid: string = 'b'.repeat(32)
        const source: string = `<Canvas name="旧布局"><UIRect name="窗框" slicedPicGuid="${imageGuid}" /></Canvas>`
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: refresh\nname: 刷新\nmainMap: ""'],
          ['ui.canvas.guid', guid],
          ['frame.png.guid', `guid: ${imageGuid}\nslice2:"0.1,0.1,0.1,0.1,0,0,0,0"`],
        ]
        for (const [relativePath, content] of files)
          await writeFile(join(workspace.path, relativePath), content)
        await writeFile(
          join(workspace.path, 'ui.canvas'),
          CanvasConverter.toBinary(CanvasTsx.read(source)),
        )
        await writeFile(
          join(workspace.path, 'frame.png'),
          await readFile('test/data/canvas-render/typescript.png'),
        )
        const latest: Uint8Array = CanvasConverter.toBinary(
          CanvasTsx.read(source.replace('旧布局', '最新布局')),
        )
        const errors: string[] = []
        let changed: boolean = false
        const startup: StartupReport = {
          phase(): void {},
          viewProgress({ completed }: ViewProgress): void {
            if (changed || completed === 0) return
            // 同步写入把来源变化精确放在真实产物完成与其发布之间。
            writeFileSync(join(workspace.path, 'ui.canvas'), latest)
            writeFileSync(
              join(workspace.path, 'frame.png.guid'),
              `guid: ${imageGuid}\nslice2:"0.2,0.2,0.2,0.2,0,0,0,0"`,
            )
            changed = true
          },
        }
        const host: Host = await Host.open(
          workspace.path,
          ViewMode.Files,
          pino(
            { level: 'error' },
            {
              write(message: string): void {
                errors.push(message)
              },
            },
          ),
          Option.none(),
          Option.some({ backend: CanvasPreviewBackend.onDemand(Option.none()), fonts: [] }),
          Option.none(),
          Option.some(startup),
        )
        try {
          assert.equal(changed, true)
          const view: CanvasViewEntity = await host.readCanvas(guid)
          assert.equal(
            await readFile(join(workspace.path, view.viewRelativePath), 'utf8'),
            view.text,
          )
          this.name = view.document.name
          this.slice = Option.getOrThrow(
            Option.fromUndefinedOr(view.document.root.children()[0]),
          ).imageSlices
          this.errors = errors
        } finally {
          await host.close()
        }
      },
    )
    steps.Then(
      '落盘视图交付最新布局及比例且错误日志为空',
      function (this: CanvasRefreshWorld): void {
        assert.equal(this.name, '最新布局')
        assert.deepEqual(this.slice.slice, Option.some([0.2, 0.2, 0.2, 0.2, 0, 0, 0, 0]))
        assert.deepEqual(this.errors, [])
      },
    )
  }
}
