import { TsCompilerDiagnostics } from '../../../src/toolkit/workspace/delivery/inspection/diagnostics/TsCompilerDiagnostics.ts'
import type { Subscription } from 'rxjs'
import { DiagnosticsService } from '../../../src/toolkit/workspace/delivery/inspection/diagnostics/Diagnostics.ts'
import { firstValueFrom } from 'rxjs'
import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import ts from 'typescript'
import { Option } from 'effect'
import pino from 'pino'
import { expect, test, vi, type MockInstance } from 'vitest'
import { z } from 'zod'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { CallToolResultSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { HttpMcp } from '../../../src/mcp/HttpMcp.ts'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ToolkitMcp } from '../../../src/mcp/ToolkitMcp.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { CanvasConverter } from '@quillkit/host/canvas'
import { CanvasRenderer } from '../../../src/toolkit/canvas/render/CanvasRenderer.ts'
import { CanvasRendererReference } from '../../../src/toolkit/workspace/delivery/presentation/views/references/CanvasRendererReference.ts'
import { CanvasTypesReference } from '../../../src/toolkit/workspace/delivery/presentation/views/references/ToolkitSupportReferences.ts'
import { BescriptVocabulary } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import type {
  InvocationRecord,
  InvocationStatistics,
} from '../../../src/toolkit/workspace/host/composition/invocations/InvocationRecords.ts'
import {
  RuntimeStage,
  type RuntimeStageTiming,
} from '../../../src/toolkit/workspace/compute/performance/RuntimePerformance.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { CanvasLint } from '../../../src/toolkit/script/lint/CanvasLint.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import {
  SdkDocument,
  type SemanticPlatformInput,
} from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'

interface InvocationLogEntry {
  readonly event: string
  readonly invocationId: string
  readonly operation: string
  readonly completion: { readonly outcome: string; readonly diagnostics: string[] } | null
}

export class HostInvocationTest {
  private constructor() {}

  static {
    test.each([
      { operation: 'patch_mech_view', sameSource: false, conflict: false },
      { operation: 'patch_mech_view_multiedit', sameSource: false, conflict: false },
      { operation: 'patch_mech_view', sameSource: true, conflict: false },
      { operation: 'patch_mech_view', sameSource: true, conflict: true },
    ])(
      '$operation 全局串行后按最新视图匹配，同源=$sameSource 冲突=$conflict',
      async ({
        operation,
        sameSource,
        conflict,
      }: {
        operation: string
        sameSource: boolean
        conflict: boolean
      }): Promise<void> => {
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        const entered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const render: typeof CanvasRenderer.render = CanvasRenderer.render.bind(CanvasRenderer)
        const gate: MockInstance<typeof CanvasRenderer.render> = vi
          .spyOn(CanvasRenderer, 'render')
          .mockImplementation(
            async (
              ...args: Parameters<typeof CanvasRenderer.render>
            ): ReturnType<typeof CanvasRenderer.render> => {
              if (args[0].document.name === '等待校验') {
                entered.resolve(true)
                await release.promise
              }
              return render(...args)
            },
          )
        try {
          await workspace.write('setting.json', 'guid: concurrent\nname: Canvas\nmainMap: ""')
          const canvases: readonly (readonly [string, string])[] = [
            ['first', 'a'],
            ['second', 'b'],
          ]
          for (const [name, guid] of canvases) {
            await workspace.write(
              name + '.canvas',
              CanvasConverter.toBinary(
                CanvasTsx.read('<Canvas name="原始"><UILabel name="保持"></UILabel></Canvas>'),
              ),
            )
            await workspace.write(name + '.canvas.guid', guid.repeat(32))
          }
          const host: Host = await Host.open(
            workspace.fullPath,
            ViewMode.Memory,
            pino({ enabled: false }),
            Option.none(),
            Option.some({
              backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
                CpuTestBackend.initialize(),
              fonts: [],
            }),
          )
          const client: Client = new Client({ name: 'concurrent-patch', version: '1.0.0' })
          const server: McpServer = ToolkitMcp.create(host)
          const [outgoing, incoming]: [InMemoryTransport, InMemoryTransport] =
            InMemoryTransport.createLinkedPair()
          const signal: AbortSignal = AbortSignal.timeout(8000)
          try {
            await server.connect(incoming)
            await client.connect(outgoing)
            const edit: Record<string, string> = { old_string: '原始', new_string: '等待校验' }
            const first: Promise<CallToolResult> = client
              .callTool(
                {
                  name: operation,
                  arguments:
                    operation === 'patch_mech_view'
                      ? { view_path: 'views/first.tsx', ...edit }
                      : { view_path: 'views/first.tsx', edits: [edit] },
                },
                CallToolResultSchema,
                { signal },
              )
              .then((result: unknown): CallToolResult => CallToolResultSchema.parse(result))
            await Promise.race([
              entered.promise,
              first.then((result: CallToolResult): never => {
                throw new Error('预期首个补丁进入 Canvas 校验：' + JSON.stringify(result.content))
              }),
            ])
            const target: string = sameSource ? 'first' : 'second'
            let secondSettled: boolean = false
            const second: Promise<CallToolResult> = client
              .callTool(
                {
                  name: 'patch_mech_view',
                  arguments: {
                    view_path: 'views/' + target + '.tsx',
                    old_string: sameSource && !conflict ? 'name={"保持"}' : '原始',
                    new_string: sameSource && !conflict ? 'name={"先提交"}' : '先提交',
                  },
                },
                CallToolResultSchema,
                { signal },
              )
              .then((result: unknown): CallToolResult => CallToolResultSchema.parse(result))
              .finally((): void => {
                secondSettled = true
              })
            await new Promise<void>((resolve: () => void): void => {
              setTimeout(resolve, 50)
            })
            assert.equal(secondSettled, false, '首个写操作持有全局队列时，第二个请求必须等待')
            release.resolve(true)
            const completedSecond: CallToolResult = await second
            const completed: CallToolResult = await first
            assert.equal(
              completedSecond.isError,
              sameSource && conflict ? true : undefined,
              JSON.stringify(completedSecond.content),
            )
            if (!conflict)
              assert.deepEqual(completedSecond.structuredContent?.changed_relative_paths, [
                target + '.canvas',
              ])
            assert.equal(completed.isError, undefined, JSON.stringify(completed.content))
            assert.equal(
              CanvasConverter.fromBinary(await readFile(join(workspace.fullPath, 'first.canvas')))
                .name,
              '等待校验',
            )
            assert.equal(
              CanvasConverter.fromBinary(await readFile(join(workspace.fullPath, 'second.canvas')))
                .name,
              sameSource ? '原始' : '先提交',
            )
            const firstCanvas: string = CanvasTsx.write(
              CanvasConverter.fromBinary(await readFile(join(workspace.fullPath, 'first.canvas'))),
              Option.none(),
            )
            assert.equal(firstCanvas.includes('先提交'), sameSource && !conflict, firstCanvas)
          } finally {
            release.resolve(true)
            await client.close()
            await server.close()
            await host.close()
          }
        } finally {
          gate.mockRestore()
          await workspace.close()
        }
      },
      15000,
    )

    test('MCP 单点与批量 replace_all 替换全部，批量后续失败不写入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: mcp\nname: Canvas\nmainMap: ""')
        const canvasFullPath: string = join(workspace.fullPath, 'board.canvas')
        const html: string =
          '<Canvas name="first-old"><UILabel name="second-old" text="label"></UILabel></Canvas>'
        await writeFile(canvasFullPath, CanvasConverter.toBinary(CanvasTsx.read(html)))
        await workspace.write('board.canvas.guid', 'a'.repeat(32))
        await workspace.write('broken.png', '不是图片')
        await workspace.write('broken.png.guid', 'b'.repeat(32))
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.none(),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [
              {
                name: 'ToolkitAlibabaPuHuiTiMedium',
                revision: 'test',
                bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
              },
            ],
          }),
        )
        const client: Client = new Client({ name: 'replace-all-test', version: '1.0.0' })
        const server: McpServer = ToolkitMcp.create(host)
        const [clientTransport, serverTransport]: [InMemoryTransport, InMemoryTransport] =
          InMemoryTransport.createLinkedPair()
        try {
          await server.connect(serverTransport)
          await client.connect(clientTransport)
          const view_path: string = 'views/board.tsx'
          await host.readView(
            'temp/quillkit/' + view_path,
            new AbortController().signal,
            Option.some('pi.read'),
          )
          const single: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'patch_mech_view',
            arguments: { view_path, old_string: '-old', new_string: '-middle', replace_all: true },
          })
          assert.equal(single.isError, undefined, JSON.stringify(single.content))
          const initial: Buffer = await readFile(canvasFullPath)
          const records: readonly InvocationRecord[] = await firstValueFrom(
            host.invocationChanges(),
          )
          const read: InvocationRecord = Option.getOrThrow(
            Option.fromUndefinedOr(
              records.find((entry: InvocationRecord): boolean => entry.operation === 'pi.read'),
            ),
          )
          const readTiming: Option.Option.Value<
            Option.Option.Value<InvocationRecord['completion']>['performance']
          > = Option.getOrThrow(Option.getOrThrow(read.completion).performance)
          assert.ok(
            readTiming.stages.some(
              (entry: RuntimeStageTiming): boolean => entry.stage === RuntimeStage.ViewRead,
            ),
          )
          const record: InvocationRecord = Option.getOrThrow(
            Option.fromUndefinedOr(
              records.find(
                (entry: InvocationRecord): boolean => entry.operation === 'patch_mech_view',
              ),
            ),
          )
          const timing: Option.Option.Value<
            Option.Option.Value<InvocationRecord['completion']>['performance']
          > = Option.getOrThrow(Option.getOrThrow(record.completion).performance)
          assert.ok(timing.durationMs > 0)
          assert.equal(timing.work.writtenBytes, initial.byteLength)
          assert.ok(timing.work.canvasCacheMiss > 0)
          for (const stage of [
            RuntimeStage.ViewRead,
            RuntimeStage.EditTsxWriteback,
            RuntimeStage.EditChangePlan,
            RuntimeStage.EditQueue,
            RuntimeStage.EditCanvasValidation,
            RuntimeStage.SourceWrite,
            RuntimeStage.EntityRefresh,
            RuntimeStage.ViewDeclaration,
            RuntimeStage.DisplayReconcile,
            RuntimeStage.ComputeQueue,
            RuntimeStage.ComputeRun,
          ]) {
            assert.ok(
              timing.stages.some((entry: RuntimeStageTiming): boolean => entry.stage === stage),
              stage,
            )
          }
          const stats: readonly InvocationStatistics[] = await firstValueFrom(
            host.invocationStatisticsChanges(),
          )
          assert.deepEqual(
            Option.getOrThrow(
              Option.getOrThrow(
                Option.fromUndefinedOr(
                  stats.find(
                    (entry: InvocationStatistics): boolean => entry.operation === record.operation,
                  ),
                ),
              ).latency,
            ),
            {
              count: 1,
              p50Ms: timing.durationMs,
              p95Ms: timing.durationMs,
              maxMs: timing.durationMs,
              canvasCacheHit: timing.work.canvasCacheHit,
              canvasCacheMiss: timing.work.canvasCacheMiss,
              writtenBytes: initial.byteLength,
              viewCount: timing.work.viewCount,
              computedViewCount: timing.work.computedViewCount,
            },
          )
          assert.deepEqual(
            Uint8Array.from(initial),
            CanvasConverter.toBinary(
              CanvasTsx.read(
                '<Canvas name="first-middle"><UILabel name="second-middle" text="label"></UILabel></Canvas>',
              ),
            ),
          )
          const edits: readonly {
            readonly old_string: string
            readonly new_string: string
            readonly replace_all: boolean
          }[] = [
            { old_string: '-middle', new_string: '-final', replace_all: true },
            { old_string: 'second-final', new_string: 'second-done', replace_all: false },
          ]
          const failure: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'patch_mech_view_multiedit',
            arguments: {
              view_path,
              edits: [edits[0], { ...edits[1], old_string: 'DOES-NOT-EXIST' }],
            },
          })
          assert.equal(failure.isError, true)
          assert.deepEqual(await readFile(canvasFullPath), initial)
          const invalidImage: string =
            '<UIRawImage name="broken texture" size={[2,2,1]} fileGuid="' +
            'b'.repeat(32) +
            '"></UIRawImage>'
          for (const tool of ['patch_mech_view', 'patch_mech_view_multiedit']) {
            const edit: Record<string, string> = {
              old_string: '</Canvas>',
              new_string: invalidImage + '</Canvas>',
            }
            const rejected: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
              name: tool,
              arguments:
                tool === 'patch_mech_view' ? { view_path, ...edit } : { view_path, edits: [edit] },
            })
            assert.equal(rejected.isError, true)
            expect(JSON.stringify(rejected.content)).toContain('Canvas 候选渲染失败')
            assert.deepEqual(await readFile(canvasFullPath), initial)
            assert.equal(await readFile(canvasFullPath + '.guid', 'utf8'), 'a'.repeat(32))
          }
          const success: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'patch_mech_view_multiedit',
            arguments: { view_path, edits },
          })
          assert.equal(success.isError, undefined)
          assert.deepEqual(
            Uint8Array.from(await readFile(canvasFullPath)),
            CanvasConverter.toBinary(
              CanvasTsx.read(
                '<Canvas name="first-final"><UILabel name="second-done" text="label"></UILabel></Canvas>',
              ),
            ),
          )
          const missingImage: string =
            '<UIRawImage name="missing texture" size={[2,2,1]} fileGuid="' +
            'c'.repeat(32) +
            '"></UIRawImage>'
          const saved: CallToolResult = CallToolResultSchema.parse(
            await client.callTool({
              name: 'patch_mech_view',
              arguments: {
                view_path,
                old_string: '</Canvas>',
                new_string: missingImage + '</Canvas>',
              },
            }),
          )
          assert.equal(saved.isError, undefined)
          expect(
            JSON.stringify(
              saved.content.filter(
                (entry: (typeof saved.content)[number]): boolean => entry.type === 'text',
              ),
            ),
          ).toContain('图片 GUID 未命中，使用白图')
          assert.ok(
            saved.content.some(
              (entry: (typeof saved.content)[number]): boolean => entry.type === 'image',
            ),
          )
          assert.deepEqual(
            CanvasConverter.fromBinary(await readFile(canvasFullPath)).resourceGuids(),
            ['c'.repeat(32)],
          )
        } finally {
          await client.close()
          await server.close()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('刷新白图预览保持日志干净，Lint 定位独立和内联 Canvas 缺失资源', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = 'c'.repeat(32)
        const image: string = '<UIRawImage name="缺图" fileGuid="' + guid + '"></UIRawImage>'
        const document: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(
          '<Canvas name="板">' + image + image + '</Canvas>',
        )
        const scriptRelativePath: string = 'arena.map_/1/scripts/Build.code'
        const sourceMapRelativePath: string = 'tools/deps/index.js.map'
        await mkdir(join(workspace.fullPath, 'arena.map_/1/scripts'), { recursive: true })
        await mkdir(join(workspace.fullPath, 'tools/deps'), { recursive: true })
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Canvas\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          ['arena.map_/1/device.json', 'type:54'],
          ['arena.map_/1/scripts/list.json', '["Build"]'],
          ['arena.map_/map.json', 'version:1\nsetting:{groundType:2}'],
          [
            scriptRelativePath,
            'begincodeV2\nname:Build\nlines:\nfun create.canvas(Canvas ' +
              BescriptVocabulary.encode(CanvasConverter.toInlineBase64(document)) +
              ')\nendcode',
          ],
          ['board.canvas.guid', 'b'.repeat(32)],
          [sourceMapRelativePath, '{"version":3,"sources":["index.ts"],"mappings":""}'],
          [sourceMapRelativePath + '.guid', 'd'.repeat(32)],
        ]
        await workspace.write('board.canvas', CanvasConverter.toBinary(document))
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        using parsed: MockInstance<typeof CanvasConverter.fromInline> = vi.spyOn(
          CanvasConverter,
          'fromInline',
        )
        using laidOut: MockInstance<typeof CanvasRenderer.layout> = vi.spyOn(
          CanvasRenderer,
          'layout',
        )
        using refresh: MockInstance<DiagnosticsService['refresh']> = vi.spyOn(
          DiagnosticsService.prototype,
          'refresh',
        )
        const logs: string[] = []
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino(
            { level: 'warn' },
            {
              write(message: string): void {
                logs.push(message)
              },
            },
          ),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [],
          }),
        )
        try {
          for (const relativePath of [
            'temp/quillkit/views/board.png',
            'temp/quillkit/views/arena.map_/1/scripts/Build_inline_0.png',
          ]) {
            const png: Buffer = await readFile(join(workspace.fullPath, relativePath))
            assert.equal(png.toString('ascii', 1, 4), 'PNG')
          }
          const lint: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const publication: number = Option.getOrThrow(
            Option.fromUndefinedOr(refresh.mock.invocationCallOrder[0]),
          )
          const inspected: readonly number[] = parsed.mock.invocationCallOrder.filter(
            (order: number): boolean => order > publication,
          )
          assert.equal(inspected.length, 1)
          assert.equal(
            laidOut.mock.invocationCallOrder.filter((order: number): boolean => order > publication)
              .length,
            2,
          )
          const missing: (readonly [string, number, string, boolean])[] = []
          for (const item of lint.diagnostics)
            if (item.ruleId === 'LINT-CANVAS-RESOURCE-GUID-MISSING')
              missing.push([
                item.location.sourceRelativePath,
                Option.getOrThrow(item.location.line),
                item.message,
                Option.isSome(item.methodKey),
              ])
          assert.deepEqual(missing, [
            [scriptRelativePath, 1, 'Canvas 资源 GUID 未命中: ' + guid, true],
            ['board.canvas', 1, 'Canvas 资源 GUID 未命中: ' + guid, false],
          ])
          assert.deepEqual(
            logs.filter(
              (entry: string): boolean =>
                entry.includes('图片 GUID 未命中') || entry.includes('index.js.map'),
            ),
            [],
          )
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('read_lint 按零件和 SDK 事件范围报告重名', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const varsRelativePath: string = 'arena.map_/1/vars.json'
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Lint\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-0","2-54"]'],
          ['arena.map_/1/device.json', 'type:0\next:{logicName:"重复"}'],
          ['arena.map_/2/device.json', 'type:54\next:{logicName:"重复"}'],
          [varsRelativePath, '[{name:"Build",type:"Long"},{name:"Other",type:"Long"}]'],
          ['arena.map_/2/vars.json', '[{name:"Build",type:"Long"},{name:"$player",type:"Player"}]'],
          ['arena.map_/1/scripts/list.json', '["Build","addForce","playerJoin","Probe"]'],
          ['arena.map_/1/scripts/Build.code', 'begincodeV2\nname:Build\nlines:\nendcode'],
          ['arena.map_/1/scripts/Extra.code', 'begincodeV2\nname:Extra\nlines:\nendcode'],
          ['arena.map_/1/scripts/readme.txt', 'notes'],
          ['arena.map_/1/scripts/addForce.code', 'begincodeV2\nname:addForce\nlines:\nendcode'],
          ['arena.map_/1/scripts/playerJoin.code', 'begincodeV2\nname:playerJoin\nlines:\nendcode'],
          [
            'arena.map_/1/scripts/Probe.code',
            'begincodeV2\nname:Probe\nlines:\nact 0.this.enableCollide(Bool 1)\n' +
              'act 54.2.enableCollide(Bool 1)\nfun create.long(var Other)\n' +
              '/*fun create.long(var Build)\nendcode',
          ],
          ['arena.map_/1/event_start/list.json', '["Build"]'],
          ['arena.map_/1/event_start/Build.code', 'begincodeV2\nname:Build\nlines:\nendcode'],
          ['arena.map_/2/scripts/list.json', '["playerJoin"]'],
          ['arena.map_/2/scripts/playerJoin.code', 'begincodeV2\nname:playerJoin\nlines:\nendcode'],
        ]
        await mkdir(join(workspace.fullPath, 'arena.map_/1/scripts'), { recursive: true })
        await mkdir(join(workspace.fullPath, 'arena.map_/1/event_start'), { recursive: true })
        await mkdir(join(workspace.fullPath, 'arena.map_/2/scripts'), { recursive: true })
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const result: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const diagnostics: (readonly unknown[])[] = []
          const capabilityDiagnostics: (readonly unknown[])[] = []
          for (const item of result.diagnostics) {
            if (item.ruleId === 'LINT-CALL-ACT-CAPABILITY-UNAVAILABLE') {
              capabilityDiagnostics.push([
                item.severity,
                item.location.sourceRelativePath,
                Option.getOrThrow(item.location.line),
              ])
              continue
            }
            diagnostics.push([
              item.ruleId,
              item.severity,
              item.location.sourceRelativePath,
              Option.isSome(item.methodKey),
              Option.isSome(item.location.line),
            ])
          }
          assert.deepEqual(capabilityDiagnostics, [['error', 'arena.map_/1/scripts/Probe.code', 1]])
          assert.deepEqual(diagnostics, [
            ['LINT-NAME-CLASH-BUILTIN', 'error', 'arena.map_/1/scripts/addForce.code', true, false],
            ['LINT-NAME-CLASH-EVENT', 'error', 'arena.map_/1/scripts/playerJoin.code', true, false],
            ['LINT-GLOBAL-CLASH-SCRIPT-NAME', 'warning', varsRelativePath, false, false],
            ['LINT-GLOBAL-CLASH-BUILTIN-PARAM', 'error', 'arena.map_/2/vars.json', false, false],
            ['LINT-VAR-UNUSED', 'warning', varsRelativePath, false, false],
            ['LINT-VAR-UNUSED', 'warning', 'arena.map_/2/vars.json', false, false],
            ['LINT-VAR-UNUSED', 'warning', 'arena.map_/2/vars.json', false, false],
            [
              'LINT-STRUCT-DEVICE-LOGICNAME-DUPLICATE',
              'warning',
              'arena.map_/1/device.json',
              false,
              false,
            ],
            [
              'LINT-STRUCT-DEVICE-LOGICNAME-DUPLICATE',
              'warning',
              'arena.map_/2/device.json',
              false,
              false,
            ],
            ['LINT-STRUCT-SCRIPT-ORPHAN', 'warning', 'arena.map_/1/scripts/list.json', false, true],
          ])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('read_lint 区分四种载体结构问题并忽略普通 source map', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        for (const directory of [
          'broken.mech_/8',
          'arena.map_/2',
          'arena.map_/3',
          'bundle.js.map_',
        ])
          await mkdir(join(workspace.fullPath, directory), { recursive: true })
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Lint\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54","2-54"]'],
          ['arena.map_/3/device.json', 'type:54'],
          ['broken.mech', 'carrier'],
          ['broken.mech.guid', 'b'.repeat(32)],
          ['broken.mech_/8/device.json', 'type:54'],
          ['bundle.js.map', '{"version":3,"sources":[],"mappings":""}'],
          ['bundle.js.map.guid', 'c'.repeat(32)],
          ['bundle.js.map_/readme.txt', 'source map notes'],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const lint: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const diagnostics: string[] = []
          for (const item of lint.diagnostics)
            diagnostics.push(
              [item.ruleId, item.severity, item.location.sourceRelativePath].join(' '),
            )
          assert.deepEqual(diagnostics.sort(), [
            'LINT-STRUCT-DEVICE-MISSING-JSON error arena.map_/2/device.json',
            'LINT-STRUCT-MECH-DEVICE-NOT-FOUND error arena.map_/1',
            'LINT-STRUCT-MECH-MISSING-JSON error broken.mech_/mech.json',
            'LINT-STRUCT-MECH-ORPHAN-DEVICE warning arena.map_/3',
          ])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('read_lint 校验事件类型及产生器注入核心的同组同名脚本', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const mechGuid: string = 'b'.repeat(32)
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Lint\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-1110","2-54"]'],
          ['arena.map_/1/device.json', 'type:1110\next:{mechFileGUID:"' + mechGuid + '"}'],
          ['arena.map_/2/device.json', 'type:54'],
          ['ship.mech', 'carrier'],
          ['ship.mech.guid', mechGuid],
          ['ship.mech_/mech.json', 'list:["0-1"]'],
          ['ship.mech_/0/device.json', 'type:1'],
        ]
        const groups: readonly (readonly [string, readonly string[]])[] = [
          ['arena.map_/1/event_mechUpdate', ['Shared', 'Other']],
          ['arena.map_/2/event_clientStart', ['Invalid']],
          ['arena.map_/2/event_unknown', ['Unknown']],
          ['ship.mech_/0/event_update', ['Shared']],
          ['ship.mech_/0/event_start', ['Other']],
        ]
        for (const [relativePath, names] of groups) {
          await mkdir(join(workspace.fullPath, relativePath), { recursive: true })
          await workspace.write(relativePath + '/list.json', JSON.stringify(names))
          for (const name of names)
            await workspace.write(
              relativePath + '/' + name + '.code',
              'begincodeV2\nname:' + name + '\nlines:\nendcode',
            )
        }
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const result: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const diagnostics: string[] = []
          for (const item of result.diagnostics)
            diagnostics.push(
              [
                item.ruleId,
                item.severity,
                item.location.sourceRelativePath,
                Option.getOrThrow(item.location.line),
                Option.isSome(item.methodKey),
              ].join(' '),
            )
          assert.deepEqual(diagnostics.sort(), [
            'LINT-BIRTH-BUILDING-EVENT-CLASH-CORE warning arena.map_/1/event_mechUpdate/list.json 1 true',
            'LINT-EVENT-DEVICE-MISMATCH error arena.map_/2/event_clientStart/list.json 1 false',
            'LINT-LINT-ERROR error arena.map_/2/event_unknown/list.json 1 false',
          ])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('read_lint 报告重复 GUID 并继续检查无冲突的脚本', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const scriptsRelativePath: string = 'arena.map_/1/scripts'
        await mkdir(join(workspace.fullPath, scriptsRelativePath), { recursive: true })
        const duplicateGuid: string = 'b'.repeat(32)
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Lint\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          ['arena.map_/1/device.json', 'type:54'],
          ['a.code', 'begincodeV2\nname:Repo\nlines:\nendcode'],
          ['b.code', 'begincodeV2\nname:Repo\nlines:\nendcode'],
          ['a.code.guid', duplicateGuid],
          ['b.code.guid', duplicateGuid],
          [
            scriptsRelativePath + '/list.json',
            JSON.stringify([{ name: 'Repo', guid: duplicateGuid }, 'Probe']),
          ],
          [
            scriptsRelativePath + '/Probe.code',
            'begincodeV2\nname:Probe\nlines:\nact 54./Missing.Method()\nendcode',
          ],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const result: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const diagnostics: string[] = []
          for (const item of result.diagnostics)
            diagnostics.push(
              [
                item.ruleId,
                item.severity,
                item.location.sourceRelativePath,
                Option.getOrThrow(item.location.line),
              ].join(' '),
            )
          assert.deepEqual(diagnostics.sort(), [
            'LINT-CALL-ACT-TARGET-ALIAS-NOT-FOUND error arena.map_/1/scripts/Probe.code 1',
            'LINT-STRUCT-GUID-DUPLICATE error b.code.guid 1',
          ])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('read_lint 按地图、接收者和按钮所属零件检查动态方法', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        for (const id of [1, 2, 3]) {
          await mkdir(join(workspace.fullPath, 'arena.map_', String(id), 'scripts'), {
            recursive: true,
          })
        }
        await mkdir(join(workspace.fullPath, 'ship.mech_/0/scripts'), { recursive: true })
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Lint\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54","2-1101","3-362"]'],
          ['arena.map_/1/device.json', 'type:54\next:{logicName:"caller"}'],
          ['arena.map_/2/device.json', 'type:1101\next:{logicName:"client"}'],
          ['arena.map_/3/device.json', 'type:362\next:{logicName:"unrelated"}'],
          ['ship.mech', 'carrier'],
          ['ship.mech.guid', 'f'.repeat(32)],
          ['ship.mech_/mech.json', 'list:["0-1"]'],
          ['ship.mech_/0/device.json', 'type:1'],
          ['ship.mech_/0/scripts/list.json', '["CoreMethod"]'],
          ['ship.mech_/0/scripts/CoreMethod.code', 'begincodeV2\nname:CoreMethod\nlines:\nendcode'],
          ['arena.map_/1/scripts/list.json', '["Probe"]'],
          ['arena.map_/2/scripts/list.json', '["Present","Hidden"]'],
          ['arena.map_/3/scripts/list.json', '["Present"]'],
          ['arena.map_/2/scripts/Present.code', 'begincodeV2\nname:Present\nlines:\nendcode'],
          [
            'arena.map_/2/scripts/Hidden.code',
            'begincodeV2\nname:Hidden\nprivate:1\nlines:\nendcode',
          ],
          ['arena.map_/3/scripts/Present.code', 'begincodeV2\nname:Present\nlines:\nendcode'],
          [
            'arena.map_/1/scripts/Probe.code',
            [
              'begincodeV2',
              'name:Probe',
              'params:String 目标,UIButton 按钮,Device 零件,Mech 机械',
              'lines:',
              'act 54.this.callMapFunc0(String Present)',
              'act 54.this.callMapFunc0(String client.Present)',
              'act 54.this.callMapFunc0(String client.Hidden)',
              'act 54.this.callMapFunc0(String unrelated.Present)',
              'act 54.this.callMapFunc0(String absent.Present)',
              'act 54.this.callMapFunc0(String client..Present)',
              'act 54.this.callMapFunc0(var 目标)',
              'act 1101.2.loopFun(String Hidden:Float 1)',
              'act 54.this.loopFun(String Present:Float 1)',
              'act 54.this.loopFun(var 目标:Float 1)',
              'varf UIButton.按钮.clickCB0(String client.Hidden)',
              'varf UIButton.按钮.clickCB0(String Probe)',
              'varf UIButton.按钮.clickCB0(String Present)',
              'varf Device.零件.callFun0(String Present)',
              'varf Device.零件.callFun0(String Hidden)',
              'varf Device.零件.callFun0(var 目标)',
              'act 362.3.setAnimEvent(String Walk:Float 1:String Present)',
              'act 362.3.setAnimEvent(String Walk:Float 1:String client.Hidden)',
              'act 362.3.setAnimEvent(String Present:Float 1:String Missing)',
              'varf Mech.机械.callFun0(String CoreMethod)',
              'varf Mech.机械.callFun0(String Present)',
              'varf Device.零件.netCallFun0(String Hidden)',
              'endcode',
            ].join('\n'),
          ],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const lint: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const diagnostics: (readonly unknown[])[] = []
          for (const item of lint.diagnostics)
            diagnostics.push([
              item.ruleId,
              item.severity,
              item.location.sourceRelativePath,
              Option.getOrThrow(item.location.line),
            ])
          const relativePath: string = 'arena.map_/1/scripts/Probe.code'
          assert.deepEqual(diagnostics, [
            ['LINT-CALL-DYNAMIC-MAP-METHOD-FORMAT', 'error', relativePath, 1],
            ['LINT-CALL-DYNAMIC-MAP-METHOD-NOT-FOUND', 'error', relativePath, 3],
            ['LINT-CALL-DYNAMIC-MAP-METHOD-NOT-FOUND', 'error', relativePath, 4],
            ['LINT-CALL-DYNAMIC-MAP-METHOD-NOT-FOUND', 'error', relativePath, 5],
            ['LINT-CALL-DYNAMIC-MAP-METHOD-FORMAT', 'error', relativePath, 6],
            ['LINT-CALL-DYNAMIC-METHOD-NOT-FOUND', 'error', relativePath, 9],
            ['LINT-CALL-DYNAMIC-METHOD-NOT-FOUND', 'error', relativePath, 13],
            ['LINT-CALL-DYNAMIC-METHOD-NOT-FOUND', 'error', relativePath, 15],
            ['LINT-CALL-DYNAMIC-METHOD-NOT-FOUND', 'error', relativePath, 19],
            ['LINT-CALL-DYNAMIC-METHOD-NOT-FOUND', 'error', relativePath, 21],
            ['LINT-CALL-DYNAMIC-METHOD-NOT-FOUND', 'error', relativePath, 22],
          ])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('read_lint 检查 Canvas 布局、UI 路径和非脚本文字', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const scriptsRelativePath: string = 'arena.map_/1/scripts'
        await mkdir(join(workspace.fullPath, scriptsRelativePath), { recursive: true })
        const board: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(
          '<Canvas name="Board"><UIRect name="Panel"><UIRawImage name="Icon"></UIRawImage><UILabel name="Label" text="😀"></UILabel></UIRect></Canvas>',
        )
        const invalid: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(
          '<Canvas name="Grid"><UIRect name="网格" layoutPadding={[0, 0, 0]} cellSize={[0, 0, 0]} layoutSpacing={[0, 0, 0]}><UIRect name="Child"></UIRect></UIRect></Canvas>',
        )
        await workspace.write('board.canvas', CanvasConverter.toBinary(board))
        await workspace.write('grid.canvas', CanvasConverter.toBinary(invalid))
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Lint\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          ['arena.map_/1/device.json', 'type:54\next:{logicName:"坏名😀"}'],
          ['arena.map_/1/vars.json', '[{name:"grp\'v",type:"Long",comment:"😀"}]'],
          ['board.canvas.guid', 'b'.repeat(32)],
          ['grid.canvas.guid', 'c'.repeat(32)],
          [scriptsRelativePath + '/list.json', '["Probe"]\n// 😀'],
          [
            scriptsRelativePath + '/Probe.code',
            [
              'begincodeV2',
              'name:Probe',
              'params:Canvas 界面,String 路径',
              'lines:',
              '=varf Canvas.界面.readUIRawImage(String Panel/Icon)',
              '=varf Canvas.界面.readUIButton(String Panel/Icon)',
              '=varf Canvas.界面.readUIRawImage(String Missing)',
              '=varf Canvas.界面.readUIRawImage(var 路径)',
              "fun create.long(var grp'v)",
              'endcode',
            ].join('\n'),
          ],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const result: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const diagnostics: string[] = []
          for (const item of result.diagnostics)
            diagnostics.push(
              [
                item.ruleId,
                item.severity,
                item.location.sourceRelativePath,
                Option.getOrThrow(item.location.line),
              ].join(' '),
            )
          assert.deepEqual(diagnostics.sort(), [
            'LINT-CALL-CANVAS-UI-PATH-NOT-FOUND error arena.map_/1/scripts/Probe.code 2',
            'LINT-CALL-CANVAS-UI-PATH-NOT-FOUND error arena.map_/1/scripts/Probe.code 3',
            'LINT-NAME-APOSTROPHE info arena.map_/1/vars.json 1',
            'LINT-STRUCT-CANVAS-MALFORMED error grid.canvas 1',
            'LINT-TEXT-UNSUPPORTED-CHARACTER error arena.map_/1/device.json 1',
            'LINT-TEXT-UNSUPPORTED-CHARACTER error arena.map_/1/scripts/list.json 2',
            'LINT-TEXT-UNSUPPORTED-CHARACTER error arena.map_/1/vars.json 1',
            'LINT-TEXT-UNSUPPORTED-CHARACTER error board.canvas 1',
          ])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('read_lint 区分工程文件、用户文件和工作簿格式', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const scriptsRelativePath: string = 'arena.map_/1/scripts'
        const paletteGuid: string = 'b'.repeat(32)
        await mkdir(join(workspace.fullPath, scriptsRelativePath), { recursive: true })
        await workspace.write(
          'palette.xlsx',
          await readFile('test/data/projects/水果切切切/表格/规则.xlsx'),
        )
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Lint\nmainMap: ""\npaletteExcel: ' + paletteGuid],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          ['arena.map_/1/device.json', 'type:54'],
          ['palette.xlsx.guid', paletteGuid],
          ['broken.xlsx', 'invalid workbook'],
          ['broken.xlsx.guid', 'c'.repeat(32)],
          ['logo.png', 'image'],
          ['logo.png.guid', 'd'.repeat(32)],
          [scriptsRelativePath + '/list.json', '["Probe"]'],
          [
            scriptsRelativePath + '/Probe.code',
            [
              'begincodeV2',
              'name:Probe',
              'params:UIRawImage 图片,String 文件',
              'lines:',
              'varf UIRawImage.图片.loadPic(String logo.png)',
              'varf UIRawImage.图片.loadPic(String absent.png)',
              'varf UIRawImage.图片.loadPic(var 文件)',
              'varf UIRawImage.图片.LoadUserPic(String local.png)',
              'endcode',
            ].join('\n'),
          ],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const result: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const diagnostics: string[] = []
          for (const item of result.diagnostics)
            diagnostics.push(
              [
                item.ruleId,
                item.severity,
                item.location.sourceRelativePath,
                Option.getOrThrow(item.location.line),
              ].join(' '),
            )
          assert.deepEqual(diagnostics.sort(), [
            'LINT-CALL-FILENAME-NOT-FOUND error arena.map_/1/scripts/Probe.code 2',
            'LINT-STRUCT-COLOR-PALETTE-FORMAT error palette.xlsx 1',
            'LINT-STRUCT-TABLE-FORMAT error broken.xlsx 1',
          ])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('read_lint 报告清单缺源及格式错误并继续检查可读脚本', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await mkdir(join(workspace.fullPath, 'arena.map_/1/scripts'), { recursive: true })
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Lint\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          ['arena.map_/1/device.json', 'type:54'],
          ['arena.map_/1/vars.json', '[{name:"PossiblyUsed",type:"Bool"}]'],
          [
            'arena.map_/1/scripts/list.json',
            '["Missing",{"name":"Repo","guid":"' + 'b'.repeat(32) + '"},"Probe","Broken"]',
          ],
          ['arena.map_/1/scripts/Broken.code', 'not a script'],
          ['broken.canvas.guid', 'c'.repeat(32)],
          [
            'arena.map_/1/scripts/Probe.code',
            'begincodeV2\nname:Probe\nlines:\nfun create.bool(Long 1)\nfun missingBuiltin()\nendcode',
          ],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        await workspace.write('broken.canvas', Uint8Array.of(1, 2, 3))
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const lint: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            new AbortController().signal,
            'read_lint',
          )
          const diagnostics: (readonly unknown[])[] = []
          for (const item of lint.diagnostics)
            diagnostics.push([
              item.ruleId,
              item.severity,
              item.location.sourceRelativePath,
              Option.getOrElse(item.location.line, (): number => 0),
            ])
          assert.deepEqual(diagnostics, [
            ['LINT-CALL-PARAM-SIGNATURE-MISMATCH', 'error', 'arena.map_/1/scripts/Probe.code', 1],
            ['LINT-LINT-ERROR', 'error', 'arena.map_/1/scripts/Probe.code', 2],
            ['LINT-STRUCT-SCRIPT-ORPHAN', 'warning', 'arena.map_/1/scripts/list.json', 1],
            ['LINT-STRUCT-SCRIPT-ORPHAN', 'warning', 'arena.map_/1/scripts/list.json', 1],
            ['LINT-AST-PARSE-ERROR', 'error', 'arena.map_/1/scripts/Broken.code', 0],
            ['LINT-STRUCT-CANVAS-MALFORMED', 'error', 'broken.canvas', 1],
          ])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('每代工程更新只计算一次，连续十次 read_lint 复用 Lint 与固定资源', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: lint\nname: TSC\nmainMap: ""')
        const canvasRelativePath: string = 'title.canvas'
        const bytes: Uint8Array = CanvasConverter.toBinary(
          CanvasTsx.read(
            '<Canvas name=""><UILabel name="标题" size={[120,8,0]} text="标题" fontSize={24} boolBestFit={false}></UILabel></Canvas>',
          ),
        )
        const canvasRelativePaths: readonly string[] = [
          canvasRelativePath,
          ...Array.from(
            { length: 15 },
            (_value: unknown, index: number): string =>
              `title-${String(index).padStart(2, '0')}.canvas`,
          ),
        ]
        for (const [index, relativePath] of canvasRelativePaths.entries()) {
          await workspace.write(relativePath, bytes)
          await workspace.write(relativePath + '.guid', index.toString(16).padStart(32, 'a'))
        }
        const backend: Awaited<ReturnType<typeof CpuTestBackend.initialize>> =
          await CpuTestBackend.initialize()
        const provider: MockInstance<typeof backend.TypefaceFontProvider.Make> = vi.spyOn(
          backend.TypefaceFontProvider,
          'Make',
        )
        const textInspection: MockInstance<typeof CanvasRenderer.inspectLayoutText> = vi.spyOn(
          CanvasRenderer,
          'inspectLayoutText',
        )
        const rendererReference: MockInstance<typeof CanvasRendererReference.read> = vi.spyOn(
          CanvasRendererReference,
          'read',
        )
        const canvasTypesReference: MockInstance<typeof CanvasTypesReference.declare> = vi.spyOn(
          CanvasTypesReference,
          'declare',
        )
        const directoryRelativePath: string = 'temp/quillkit'
        const configRelativePath: string = directoryRelativePath + '/tsconfig.json'
        const viewRelativePath: string = directoryRelativePath + '/view.ts'
        const typesRelativePath: string = directoryRelativePath + '/types.ts'
        await mkdir(join(workspace.fullPath, directoryRelativePath), { recursive: true })
        await Promise.all([
          workspace.write(
            configRelativePath,
            '{"compilerOptions":{"strict":true,"lib":["ES5"],"types":[],"incremental":true},"files":["view.ts","types.ts"]}',
          ),
          workspace.write(typesRelativePath, 'export type Score = number'),
          workspace.write(
            viewRelativePath,
            "import type { Score } from './types'\nconst score: Score = 'text'",
          ),
        ])
        const compile: MockInstance<TsCompilerDiagnostics['read']> = vi.spyOn(
          TsCompilerDiagnostics.prototype,
          'read',
        )
        const lintSnapshot: MockInstance<typeof ProjectEntities.prototype.lintSnapshot> = vi.spyOn(
          ProjectEntities.prototype,
          'lintSnapshot',
        )
        const canvasPaths: MockInstance<typeof CanvasLint.paths> = vi.spyOn(CanvasLint, 'paths')
        const unsupportedCanvasText: MockInstance<typeof CanvasLint.unsupportedText> = vi.spyOn(
          CanvasLint,
          'unsupportedText',
        )
        const sdk: SemanticPlatformInput = {
          revision: 'tsc-fixture:1',
          declaration: Option.some(
            'declare namespace FixtureStaticSdk { const revision: "fixture" }',
          ),
          platform: {
            types: [],
            methods: [],
            events: [],
            enums: [],
            collidable: new Map(),
          },
          coreDeviceTypes: new Map(),
          actionOwners: new Map(),
          callbackRules: [],
        }
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(sdk),
          Option.some({
            backend: (): Promise<typeof backend> => Promise.resolve(backend),
            fonts: [
              {
                name: 'ToolkitAlibabaPuHuiTiMedium',
                revision: 'font',
                bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
              },
            ],
          }),
        )
        const client: Client = new Client({ name: 'tsc-lint-test', version: '1.0.0' })
        const server: McpServer = ToolkitMcp.create(host)
        const [clientTransport, serverTransport]: [InMemoryTransport, InMemoryTransport] =
          InMemoryTransport.createLinkedPair()
        try {
          await server.connect(serverTransport)
          await client.connect(clientTransport)
          const sdkView: Awaited<ReturnType<Host['readView']>> = await host.readView(
            'temp/quillkit/bescript_reference/sdk.ts',
            new AbortController().signal,
            Option.none(),
          )
          const sdkText: string = sdkView.text
          const sdkSource: ts.SourceFile = ts.createSourceFile(
            'sdk.d.ts',
            sdkText,
            ts.ScriptTarget.Latest,
            true,
          )
          const sdkNamespaceName: Option.Option<string> = Option.map(
            Option.fromUndefinedOr(sdkSource.statements.find(ts.isModuleDeclaration)),
            (namespace: ts.ModuleDeclaration): string => namespace.name.getText(sdkSource),
          )
          assert.deepEqual(sdkNamespaceName, Option.some('FixtureStaticSdk'))
          const fixedPaths: readonly string[] = [
            'bescript_reference/sdk.ts',
            'bescript_reference/canvas.ts',
            'bescript_reference/CanvasRenderer.ts',
            'tsconfig.json',
          ]
          const readViewText: (viewPath: string) => Promise<string> = async (
            viewPath: string,
          ): Promise<string> =>
            (
              await host.readView(
                'temp/quillkit/' + viewPath,
                new AbortController().signal,
                Option.none(),
              )
            ).text
          const fixedResources: ReadonlyMap<string, string> = new Map(
            await Promise.all(
              fixedPaths.map(async (viewPath: string): Promise<readonly [string, string]> => [
                viewPath,
                await readViewText(viewPath),
              ]),
            ),
          )
          const generatedCanvas: string = await readViewText('views/title.tsx')
          await vi.waitFor((): void => {
            assert.equal(provider.mock.calls.length, 1, '首个请求前已经执行文字检查')
            assert.equal(compile.mock.calls.length, 1, '首个请求前已经运行编译诊断')
            assert.equal(lintSnapshot.mock.calls.length, 1, '首个请求前已完成唯一一次工程Lint')
            assert.equal(canvasPaths.mock.calls.length, canvasRelativePaths.length)
            assert.equal(unsupportedCanvasText.mock.calls.length, canvasRelativePaths.length)
            assert.equal(textInspection.mock.calls.length, canvasRelativePaths.length)
            assert.equal(rendererReference.mock.calls.length, 1, '固定渲染参考在资源装配时读取一次')
            assert.equal(
              canvasTypesReference.mock.calls.length,
              1,
              '固定 Canvas 声明在资源装配时生成一次',
            )
          })
          const read: (args: Record<string, unknown>) => Promise<unknown> = async (
            args: Record<string, unknown>,
          ): Promise<unknown> => {
            const call: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
              name: 'read_lint',
              arguments: args,
            })
            assert.equal(call.isError, undefined)
            return z.object({ tsc: z.unknown() }).parse(call.structuredContent).tsc
          }
          const read_lint: (args: Record<string, unknown>) => Promise<CallToolResult> = async (
            args: Record<string, unknown>,
          ): Promise<CallToolResult> => {
            const result: CallToolResult = CallToolResultSchema.parse(
              await client.callTool({ name: 'read_lint', arguments: args }),
            )
            assert.equal(result.isError, undefined)
            return result
          }
          const repeatTen: (
            expected: CallToolResult,
            args: Record<string, unknown>,
          ) => Promise<void> = async (
            expected: CallToolResult,
            args: Record<string, unknown>,
          ): Promise<void> => {
            for (let index: number = 0; index < 10; index += 1)
              assert.deepEqual(
                await read_lint(args),
                expected,
                '第 ' + String(index + 1) + ' 次重复读取',
              )
          }
          const started: number = performance.now()
          const lint: CallToolResult = await read_lint({ severity: 'warning' })
          process.stdout.write(
            JSON.stringify({
              canvasCount: canvasRelativePaths.length,
              readLintMs: performance.now() - started,
              fontProviders: provider.mock.calls.length,
            }) + '\n',
          )
          assert.equal(lint.isError, undefined, JSON.stringify(lint.content))
          const result: { readonly diagnostics: readonly unknown[] } = z
            .object({
              diagnostics: z.array(z.unknown()),
            })
            .parse(lint.structuredContent)
          assert.deepEqual(
            result.diagnostics,
            [...canvasRelativePaths].sort().map((sourceRelativePath: string): object => ({
              ruleId: 'LINT-CANVAS-TEXT-INVISIBLE',
              severity: 'warning',
              message: 'Canvas 节点「标题」的字号 24 使文本不可见。',
              sourceRelativePath,
              line: 1,
            })),
          )
          assert.equal(textInspection.mock.calls.length, canvasRelativePaths.length)
          assert.equal(provider.mock.calls.length, 1, '整次读取只注册一次固定字体')
          assert.equal(compile.mock.calls.length, 1, '首次读取只触发当前文件代的一次编译诊断')
          await repeatTen(lint, { severity: 'warning' })
          assert.equal(textInspection.mock.calls.length, canvasRelativePaths.length)
          assert.equal(lintSnapshot.mock.calls.length, 1)
          assert.equal(canvasPaths.mock.calls.length, canvasRelativePaths.length)
          assert.equal(unsupportedCanvasText.mock.calls.length, canvasRelativePaths.length)
          assert.equal(provider.mock.calls.length, 1, '十次重复读取不重新注册固定字体')
          assert.equal(compile.mock.calls.length, 1, '十次重复读取不触发新的编译诊断')
          const initialError: unknown = await read({ severity: 'error' })
          const compilerResult: { diagnostics: readonly { code: string }[] } = z
            .object({ diagnostics: z.array(z.object({ code: z.string() })) })
            .parse(initialError)
          assert.ok(
            compilerResult.diagnostics.some(
              (issue: { code: string }): boolean => issue.code === 'TS2318',
            ),
          )
          assert.equal(
            compilerResult.diagnostics.some(
              (issue: { code: string }): boolean => issue.code === 'TS2322',
            ),
            false,
          )
          const generationStarted: number = performance.now()
          const nextCanvas: Uint8Array = CanvasConverter.toBinary(
            CanvasTsx.read(
              '<Canvas name=""><UILabel name="标题" size={[120,8,0]} text="标题" fontSize={1} boolBestFit={false}></UILabel></Canvas>',
            ),
          )
          await workspace.write(canvasRelativePath, nextCanvas)
          await vi.waitFor(async (): Promise<void> => {
            const result: CallToolResult = await read_lint({ severity: 'warning' })
            const diagnostics: { readonly sourceRelativePath: string }[] = z
              .object({
                diagnostics: z.array(z.object({ sourceRelativePath: z.string() })),
              })
              .parse(result.structuredContent).diagnostics
            assert.equal(diagnostics.length, canvasRelativePaths.length - 1)
            assert.equal(
              diagnostics.some(
                (item: { readonly sourceRelativePath: string }): boolean =>
                  item.sourceRelativePath === canvasRelativePath,
              ),
              false,
            )
          })
          assert.equal(compile.mock.calls.length, 2, '文件代更新恰好触发一次新的编译诊断')
          assert.equal(lintSnapshot.mock.calls.length, 2, '文件代更新恰好触发一次新的工程Lint')
          assert.equal(textInspection.mock.calls.length, canvasRelativePaths.length * 2)
          assert.equal(canvasPaths.mock.calls.length, canvasRelativePaths.length * 2)
          assert.equal(unsupportedCanvasText.mock.calls.length, canvasRelativePaths.length * 2)
          assert.deepEqual(await read({ severity: 'error' }), initialError)
          assert.notEqual(await readViewText('views/title.tsx'), generatedCanvas)
          const updated: CallToolResult = await read_lint({ severity: 'warning' })
          process.stdout.write(
            JSON.stringify({
              canvasCount: canvasRelativePaths.length,
              initialReadLintMs: performance.now() - started,
              generationUpdateMs: performance.now() - generationStarted,
              fontProviders: provider.mock.calls.length,
              compilerGenerations: compile.mock.calls.length,
            }) + '\n',
          )
          await repeatTen(updated, { severity: 'warning' })
          assert.equal(compile.mock.calls.length, 2, '文件代更新后的十次读取也不触发诊断计算')
          assert.equal(lintSnapshot.mock.calls.length, 2)
          assert.equal(textInspection.mock.calls.length, canvasRelativePaths.length * 2)
          assert.equal(canvasPaths.mock.calls.length, canvasRelativePaths.length * 2)
          assert.equal(unsupportedCanvasText.mock.calls.length, canvasRelativePaths.length * 2)
          assert.equal(provider.mock.calls.length, 1, '工程刷新继续使用工作区固定字体')
          assert.equal(rendererReference.mock.calls.length, 1, '文件代更新复用固定渲染参考')
          assert.equal(canvasTypesReference.mock.calls.length, 1, '文件代更新复用固定 Canvas 声明')
          for (const [viewPath, text] of fixedResources)
            assert.equal(await readViewText(viewPath), text, viewPath)
          assert.equal(
            (
              await host.readView(
                'temp/quillkit/bescript_reference/sdk.ts',
                new AbortController().signal,
                Option.none(),
              )
            ).text,
            sdkText,
          )
          assert.deepEqual(
            (await readdir(join(workspace.fullPath, directoryRelativePath))).sort(),
            ['tsconfig.json', 'types.ts', 'view.ts'],
          )
        } finally {
          compile.mockRestore()
          unsupportedCanvasText.mockRestore()
          canvasPaths.mockRestore()
          lintSnapshot.mockRestore()
          textInspection.mockRestore()
          rendererReference.mockRestore()
          canvasTypesReference.mockRestore()
          provider.mockRestore()
          await client.close()
          await server.close()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('宿主视图读取等待发布中的新视图，并为不存在的路径返回明确错误', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const publishing: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      const deliver: ProjectEntities['commitDerived'] = Option.getOrThrow(
        Option.fromUndefinedOr(
          Object.getOwnPropertyDescriptors(ProjectEntities.prototype).commitDerived.value,
        ),
      )
      const publication: MockInstance<typeof ProjectEntities.prototype.commitDerived> = vi
        .spyOn(ProjectEntities.prototype, 'commitDerived')
        .mockImplementation(async function (
          this: ProjectEntities,
          products: Parameters<ProjectEntities['commitDerived']>[0],
        ): Promise<void> {
          if (products.has('temp/quillkit/views/board.tsx')) {
            publishing.resolve(true)
            await release.promise
          }
          await deliver.call(this, products)
        })
      try {
        await workspace.write('setting.json', 'guid: views\nname: Canvas\nmainMap: ""')
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino({ enabled: false }),
        )
        try {
          await workspace.write('board.canvas.guid', 'a'.repeat(32))
          await workspace.write(
            'board.canvas',
            CanvasConverter.toBinary(CanvasTsx.read('<Canvas name="新视图" />')),
          )
          await publishing.promise
          const request: ReturnType<Host['readView']> = host.readView(
            'temp/quillkit/views/board.tsx',
            new AbortController().signal,
            Option.none(),
          )
          const firstTurn: Promise<string> = new Promise(
            (resolve: (value: string) => void): void => {
              setImmediate((): void => {
                resolve('发布尚未放行')
              })
            },
          )
          assert.equal(
            await Promise.race([request.then((): string => '视图已交付'), firstTurn]),
            '发布尚未放行',
          )
          release.resolve(true)
          const result: Awaited<ReturnType<Host['readView']>> = await request
          assert.equal(CanvasTsx.read(result.text).name, '新视图')
          await assert.rejects(
            host.readView(
              'temp/quillkit/views/missing.tsx',
              new AbortController().signal,
              Option.none(),
            ),
            (error: unknown): boolean =>
              error instanceof Error &&
              error.message === '找不到视图：temp/quillkit/views/missing.tsx',
          )
        } finally {
          release.resolve(true)
          await host.close()
        }
      } finally {
        publication.mockRestore()
        await workspace.close()
      }
    })

    test('MCP 顺序编辑写回 Canvas 二进制，错误批次保持源文件且后续命中可写入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: mcp\nname: Canvas\nmainMap: ""')
        const html: string = '<Canvas name="原始"></Canvas>'
        await writeFile(
          join(workspace.fullPath, 'board.canvas'),
          CanvasConverter.toBinary(CanvasTsx.read(html)),
        )
        await workspace.write('board.canvas.guid', 'a'.repeat(32))
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ level: 'silent' }),
          Option.none(),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [],
          }),
        )
        const client: Client = new Client({ name: 'patch-test', version: '1.0.0' })
        const server: McpServer = ToolkitMcp.create(host)
        const [clientTransport, serverTransport]: [InMemoryTransport, InMemoryTransport] =
          InMemoryTransport.createLinkedPair()
        try {
          await server.connect(serverTransport)
          await client.connect(clientTransport)
          const view_path: string = 'views/board.tsx'
          const view: Awaited<ReturnType<Host['readView']>> = await host.readView(
            'temp/quillkit/' + view_path,
            new AbortController().signal,
            Option.none(),
          )
          assert.equal(CanvasTsx.read(view.text).name, '原始')
          const initial: Buffer = await readFile(join(workspace.fullPath, 'board.canvas'))
          const edits: readonly { readonly old_string: string; readonly new_string: string }[] = [
            { old_string: 'name={"原始"}', new_string: 'name={"过渡"}' },
            { old_string: 'name={"过渡"}', new_string: 'name={"完成"}' },
          ]
          const failed: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'patch_mech_view_multiedit',
            arguments: { view_path, edits: [edits[0], { old_string: '不存在', new_string: '' }] },
          })
          assert.equal(failed.isError, true)
          assert.deepEqual(failed.content, [
            {
              type: 'text',
              text: '整次编辑未写入。第 2 项未找到原文。请重新读取目标并复制待替换片段。',
            },
          ])
          assert.deepEqual(await readFile(join(workspace.fullPath, 'board.canvas')), initial)
          const success: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'patch_mech_view_multiedit',
            arguments: { view_path, edits },
          })
          assert.deepEqual(success.structuredContent, {
            changed_relative_paths: ['board.canvas'],
          })
          const content: CallToolResult['content'] = CallToolResultSchema.parse(success).content
          assert.equal(content.length, 1)
          const image: CallToolResult['content'][number] = Option.getOrThrow(
            Option.fromUndefinedOr(content[0]),
          )
          assert.equal(image.type, 'image')
          assert.equal(image.mimeType, 'image/png')
          const png: Buffer = Buffer.from(image.data, 'base64')
          assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          assert.equal(png.readUInt32BE(16), 1080)
          assert.equal(png.readUInt32BE(20), 2160)
          const current: Buffer = await readFile(join(workspace.fullPath, 'board.canvas'))
          assert.equal(CanvasConverter.fromBinary(current).name, '完成')
          const noop: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'patch_mech_view',
            arguments: { view_path, old_string: 'name={"完成"}', new_string: 'name={"完成"}' },
          })
          assert.deepEqual(noop, {
            structuredContent: {},
            content: [{ type: 'text', text: '没有变更。' }],
          })
          const stale: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'patch_mech_view',
            arguments: {
              view_path,
              old_string: 'name={"完成"}',
              new_string: 'name={"覆盖"}',
            },
          })
          assert.equal(stale.isError, undefined, JSON.stringify(stale))
          assert.deepEqual(
            CallToolResultSchema.parse(stale).structuredContent?.changed_relative_paths,
            ['board.canvas'],
          )
          assert.equal(
            CanvasConverter.fromBinary(await readFile(join(workspace.fullPath, 'board.canvas')))
              .name,
            '覆盖',
          )
          const snapshots: (readonly InvocationRecord[])[] = await Promise.all([
            firstValueFrom(host.invocationChanges()),
          ])
          const calls: readonly InvocationRecord[] = Option.getOrThrow(
            Option.fromUndefinedOr(snapshots[0]),
          ).filter(
            (record: InvocationRecord): boolean => record.operation === 'patch_mech_view_multiedit',
          )
          assert.deepEqual(
            calls.map(
              (record: InvocationRecord): string => Option.getOrThrow(record.completion).outcome,
            ),
            ['failed', 'succeeded'],
          )
          const rejectedPatch: InvocationRecord = Option.getOrThrow(
            Option.fromUndefinedOr(calls[0]),
          )
          const acceptedPatch: InvocationRecord = Option.getOrThrow(
            Option.fromUndefinedOr(calls[1]),
          )
          assert.deepEqual(Option.getOrThrow(rejectedPatch.patch).edits[1], {
            oldText: '不存在',
            newText: '',
            replaceAll: false,
          })
          assert.deepEqual(Option.getOrThrow(acceptedPatch.patch), {
            viewRelativePath: view_path,
            edits: edits.map(
              (
                edit: (typeof edits)[number],
              ): Option.Option.Value<InvocationRecord['patch']>['edits'][number] => ({
                oldText: edit.old_string,
                newText: edit.new_string,
                replaceAll: false,
              }),
            ),
          })
        } finally {
          await client.close()
          await server.close()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('MCP 的单补丁、批量补丁和新建在渲染失败时保留正文、伴生和派生视图', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const html: string = '<Canvas name="原始"></Canvas>'
        const brokenImageGuid: string = 'b'.repeat(32)
        const image: string = `<UIRawImage name="坏图" size={[2,2,1]} fileGuid="${brokenImageGuid}"></UIRawImage>`
        const invalid: string = html.replace('</Canvas>', image + '</Canvas>')
        assert.equal(CanvasTsx.read(invalid).resourceGuids()[0], brokenImageGuid)
        await workspace.write('setting.json', 'guid: mcp\nname: Canvas\nmainMap: ""')
        await workspace.write('board.canvas', CanvasConverter.toBinary(CanvasTsx.read(html)))
        await workspace.write('board.canvas.guid', `guid: ${'a'.repeat(32)}\nlabel: preserve\n`)
        await workspace.write('broken.png', Uint8Array.of(1, 2, 3))
        await workspace.write('broken.png.guid', brokenImageGuid)
        const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino({ level: 'silent' }),
          Option.some(sdk),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [],
          }),
        )
        const client: Client = new Client({ name: 'render-test', version: '1.0.0' })
        const server: McpServer = ToolkitMcp.create(host)
        const [clientTransport, serverTransport]: [InMemoryTransport, InMemoryTransport] =
          InMemoryTransport.createLinkedPair()
        try {
          await server.connect(serverTransport)
          await client.connect(clientTransport)
          const paths: string[] = [
            'board.canvas',
            'board.canvas.guid',
            'temp/quillkit/views/board.tsx',
          ]
          const before: Buffer[] = await Promise.all(
            paths.map((relativePath: string): Promise<Buffer> =>
              readFile(join(workspace.fullPath, relativePath)),
            ),
          )
          const patch: { old_string: string; new_string: string } = {
            old_string: '</Canvas>',
            new_string: image + '</Canvas>',
          }
          for (const call of [
            { name: 'patch_mech_view', arguments: { view_path: 'views/board.tsx', ...patch } },
            {
              name: 'patch_mech_view_multiedit',
              arguments: {
                view_path: 'views/board.tsx',
                edits: [{ old_string: 'name={"原始"}', new_string: 'name={"不应提交"}' }, patch],
              },
            },
            {
              name: 'patch_mech_view',
              arguments: { view_path: 'views/new.tsx', old_string: '', new_string: invalid },
            },
          ]) {
            const result: Awaited<ReturnType<Client['callTool']>> = await client.callTool(call)
            assert.equal(result.isError, true)
            assert.deepEqual(result.content, [
              {
                type: 'text',
                text: 'Canvas 候选渲染失败，本次未写入。请检查图片资源、字体和节点配置后重试。',
              },
            ])
            assert.equal(JSON.stringify(result).includes('canvas-draw-node'), false)
            assert.deepEqual(
              await Promise.all(
                paths.map((relativePath: string): Promise<Buffer> =>
                  readFile(join(workspace.fullPath, relativePath)),
                ),
              ),
              before,
            )
          }
          for (const relativePath of [
            'new.canvas',
            'new.canvas.guid',
            'temp/quillkit/views/new.tsx',
            'temp/quillkit/views/new.png',
          ])
            await assert.rejects(readFile(join(workspace.fullPath, relativePath)), {
              code: 'ENOENT',
            })
        } finally {
          await client.close()
          await server.close()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('官方 MCP 客户端调用同一 Host，协议错误不登记业务调用', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: mcp\nname: 真实工程\nmainMap: ""')
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ level: 'silent' }),
          Option.none(),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [],
          }),
        )
        const client: Client = new Client({ name: 'invocation-test', version: '1.0.0' })
        const server: McpServer = ToolkitMcp.create(host)
        const [clientTransport, serverTransport]: [InMemoryTransport, InMemoryTransport] =
          InMemoryTransport.createLinkedPair()
        try {
          await server.connect(serverTransport)
          await client.connect(clientTransport)
          const unknown: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'unknown',
            arguments: {},
          })
          assert.equal(unknown.isError, true)
          assert.equal(
            (
              await client.callTool({
                name: 'read_entities_by_name',
                arguments: { name_pattern: '*', kinds: ['invalid-kind'] },
              })
            ).isError,
            true,
          )
          assert.equal(
            (
              await client.callTool({
                name: 'read_entities_by_name',
                arguments: { name_pattern: '*', limit: 201 },
              })
            ).isError,
            true,
          )
          assert.deepEqual(await Promise.all([firstValueFrom(host.invocationChanges())]), [[]])
          const result: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: 'read_entities_by_name',
            arguments: { name_pattern: '缺失实体' },
          })
          assert.deepEqual(result.structuredContent, { entities: [] })
          const snapshots: (readonly InvocationRecord[])[] = await Promise.all([
            firstValueFrom(host.invocationChanges()),
          ])
          assert.equal(snapshots[0]?.length, 1)
          const record: InvocationRecord = Option.getOrThrow(Option.fromNullishOr(snapshots[0][0]))
          assert.equal(record.operation, 'read_entities_by_name')
          assert.equal(Option.getOrThrow(record.completion).outcome, 'succeeded')
          assert.deepEqual(
            Object.assign({}, Option.getOrThrow(Option.getOrThrow(record.completion).summary)),
            {
              kind: 'query',
              entityIds: [],
              relativePaths: [],
              count: 0,
            },
          )
          assert.ok(Option.isNone(record.patch))
        } finally {
          await client.close()
          await server.close()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('真实回环 HTTP 取消只产生一个终态、结束 POST 并可继续调用，关闭时取消在途请求', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const logs: string[] = []
      await workspace.write('setting.json', 'guid: http\nname: Loopback\nmainMap: ""')
      const host: Host = await Host.open(
        workspace.fullPath,
        ViewMode.Memory,
        pino(
          { base: null },
          {
            write: (line: string): void => {
              logs.push(line)
            },
          },
        ),
      )
      const http: HttpMcp = await HttpMcp.listen(host, 0)
      const endpoint: URL = http.endpoint()
      const replies: Promise<Response>[] = []
      const transport: StreamableHTTPClientTransport = new StreamableHTTPClientTransport(endpoint, {
        fetch: (
          ...args: Parameters<
            NonNullable<
              NonNullable<ConstructorParameters<typeof StreamableHTTPClientTransport>[1]>['fetch']
            >
          >
        ): Promise<Response> => {
          const [input, init]: typeof args = args
          const result: Promise<Response> = fetch(input, init)
          if (typeof init?.body === 'string' && init.body.includes('"tools/call"'))
            replies.push(result.then((response: Response): Response => response.clone()))
          return result
        },
      })
      const client: Client = new Client({ name: 'http-lifecycle', version: '1.0.0' })
      const call: Parameters<Client['callTool']>[0] = {
        name: 'read_lint',
        arguments: {},
      }
      const finishedSchema: z.ZodObject<{
        event: z.ZodLiteral<'finished'>
        invocationId: z.ZodString
        completion: z.ZodObject<{ outcome: z.ZodString }>
      }> = z.object({
        event: z.literal('finished'),
        invocationId: z.string(),
        completion: z.object({ outcome: z.string() }),
      })
      try {
        // SDK 1.31 uses a getter returning undefined for the optional Transport.sessionId.
        const connection: Omit<StreamableHTTPClientTransport, 'sessionId'> = transport
        await client.connect(connection)
        for (const mode of ['cancel', 'close']) {
          const entered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
          const released: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
          const spy: MockInstance<typeof DiagnosticsService.prototype.read> = vi
            .spyOn(DiagnosticsService.prototype, 'read')
            .mockImplementationOnce((): Promise<never> => {
              entered.resolve(true)
              return released.promise.then((): never => {
                throw new Error('诊断读取等待结束')
              })
            })
          const abort: AbortController = new AbortController()
          const request: ReturnType<Client['callTool']> = client.callTool(call, undefined, {
            signal: abort.signal,
          })
          const settled: Promise<PromiseSettledResult<Awaited<typeof request>>[]> =
            Promise.allSettled([request])
          await Promise.race([
            entered.promise,
            settled.then((): never => {
              throw new Error('HTTP 调用在进入 Host 前已结束')
            }),
          ])
          if (mode === 'cancel') {
            abort.abort('client canceled')
            assert.equal((await settled)[0]?.status, 'rejected')
          } else {
            await http.close()
            const result: PromiseSettledResult<Awaited<typeof request>> = Option.getOrThrow(
              Option.fromUndefinedOr((await settled)[0]),
            )
            assert.equal(result.status, 'fulfilled')
            assert.equal(CallToolResultSchema.parse(result.value).isError, true)
          }
          const response: Response = await Option.getOrThrow(Option.fromUndefinedOr(replies.at(-1)))
          assert.equal(response.status, 200)
          expect(await response.text()).toContain('event: message')
          released.resolve(true)
          spy.mockRestore()
          if (mode === 'cancel')
            assert.equal(
              (
                await client.callTool({
                  name: 'read_entities_by_name',
                  arguments: { name_pattern: 'missing' },
                })
              ).isError,
              undefined,
            )
        }
        const finished: z.output<typeof finishedSchema>[] = logs.flatMap(
          (line: string): z.output<typeof finishedSchema>[] => {
            const parsed: ReturnType<typeof finishedSchema.safeParse> = finishedSchema.safeParse(
              JSON.parse(line),
            )
            return parsed.success ? [parsed.data] : []
          },
        )
        assert.deepEqual(
          finished.map(
            (event: z.output<typeof finishedSchema>): string => event.completion.outcome,
          ),
          ['canceled', 'succeeded', 'canceled'],
        )
        assert.equal(
          new Set(
            finished.map((event: z.output<typeof finishedSchema>): string => event.invocationId),
          ).size,
          3,
        )
        await assert.rejects(fetch(endpoint))
      } finally {
        vi.restoreAllMocks()
        await client.close()
        await http.close()
        await host.close()
        await workspace.close()
      }
    }, 15000)

    test.each(['started', 'finished'])(
      '%s 日志输出失败交付实际错误，Host 收尾记录保留真实终态',
      async (failingEvent: string): Promise<void> => {
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        try {
          await workspace.write('setting.json', 'guid: host\nname: 真实工程\nmainMap: ""')
          const host: Host = await Host.open(
            workspace.fullPath,
            ViewMode.Memory,
            pino(
              { base: null },
              {
                write(line: string): void {
                  const event: ReturnType<z.ZodObject<{ event: z.ZodString }>['safeParse']> = z
                    .object({ event: z.string() })
                    .safeParse(JSON.parse(line))
                  if (event.success && event.data.event === failingEvent)
                    throw new Error('注入输出失败')
                },
              },
            ),
          )
          try {
            await expect(
              host.findEntities(
                { kind: 'guid', guids: ['missing'] },
                new AbortController().signal,
                'read_entities_by_guid',
              ),
            ).rejects.toThrow('注入输出失败')
            const snapshots: (readonly InvocationRecord[])[] = await Promise.all([
              firstValueFrom(host.invocationChanges()),
            ])
            const record: InvocationRecord = Option.getOrThrow(
              Option.fromNullishOr(snapshots[0]?.[0]),
            )
            assert.equal(
              Option.getOrThrow(record.completion).outcome,
              failingEvent === 'started' ? 'failed' : 'succeeded',
            )
          } finally {
            await host.close()
          }
        } finally {
          await workspace.close()
        }
      },
    )

    test.each(['succeeded', 'failed', 'canceled', 'closed'])(
      'Host 请求 %s 由同一 Scope 登记终态并输出同源日志',
      async (scenario: string): Promise<void> => {
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        const logFullPath: string = workspace.fullPath + '.log'
        const entered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const controller: AbortController = new AbortController()
        try {
          await workspace.write('setting.json', 'guid: host\nname: 真实工程\nmainMap: ""')
          const host: Host = await Host.open(
            workspace.fullPath,
            ViewMode.Memory,
            pino(
              { base: null, timestamp: false },
              {
                write(record: string): void {
                  appendFileSync(logFullPath, record)
                },
              },
            ),
          )
          const snapshots: (readonly InvocationRecord[])[] = []
          const subscription: Subscription = host
            .invocationChanges()
            .subscribe((records: readonly InvocationRecord[]): void => {
              snapshots.push(records)
            })
          const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
          try {
            assert.deepEqual(snapshots, [[]])
            await host.readWorkspaceStatus()
            if (scenario === 'failed')
              vi.spyOn(ProjectEntities.prototype, 'find').mockImplementationOnce((): never => {
                throw new Error('工程实体读取失败')
              })
            const waiting: boolean = scenario === 'canceled' || scenario === 'closed'
            if (waiting)
              vi.spyOn(DiagnosticsService.prototype, 'read').mockImplementationOnce(
                (): Promise<never> => {
                  entered.resolve(true)
                  return release.promise.then((): never => {
                    throw new Error('诊断等待结束')
                  })
                },
              )
            const response: ReturnType<Host['readDiagnostics']> | ReturnType<Host['findEntities']> =
              waiting
                ? host.readDiagnostics(controller.signal, 'read_lint')
                : host.findEntities(
                    { kind: 'guid', guids: ['missing'] },
                    controller.signal,
                    'read_entities_by_guid',
                  )
            const result: Promise<[PromiseSettledResult<Awaited<typeof response>>]> =
              Promise.allSettled([response])
            if (scenario === 'canceled' || scenario === 'closed') {
              await entered.promise
              const record: InvocationRecord = Option.getOrThrow(
                Option.fromUndefinedOr(snapshots.at(-1)?.[0]),
              )
              assert.ok(Option.isNone(record.completion))
              if (scenario === 'closed') await host.close()
              else controller.abort()
            }
            const [settled]: Awaited<typeof result> = await result
            assert.equal(settled.status, scenario === 'succeeded' ? 'fulfilled' : 'rejected')
            if (settled.status === 'fulfilled') assert.deepEqual(settled.value, [])
            const logEntry: z.ZodType<InvocationLogEntry> = z.object({
              event: z.string(),
              invocationId: z.string(),
              operation: z.string(),
              completion: z
                .object({ outcome: z.string(), diagnostics: z.array(z.string()) })
                .nullable(),
            })
            const entries: InvocationLogEntry[] = (await readFile(logFullPath, 'utf8'))
              .split('\n')
              .filter((line: string): boolean => line.length > 0)
              .map((line: string): unknown => JSON.parse(line))
              .flatMap((entry: unknown): InvocationLogEntry[] => {
                const parsed: ReturnType<typeof logEntry.safeParse> = logEntry.safeParse(entry)
                return parsed.success ? [parsed.data] : []
              })
            assert.equal(entries.length, 2)
            const first: InvocationLogEntry = Option.getOrThrow(Option.fromNullishOr(entries[0]))
            const last: InvocationLogEntry = Option.getOrThrow(Option.fromNullishOr(entries[1]))
            assert.equal(first.event, 'started')
            assert.equal(last.event, 'finished')
            assert.equal(last.operation, waiting ? 'read_lint' : 'read_entities_by_guid')
            assert.equal(last.invocationId, first.invocationId)
            assert.equal(last.completion?.outcome, scenario === 'closed' ? 'canceled' : scenario)
            if (scenario !== 'closed') {
              const record: InvocationRecord = Option.getOrThrow(
                Option.fromUndefinedOr(snapshots.at(-1)?.[0]),
              )
              assert.equal(record.invocationId, first.invocationId)
              assert.equal(Option.getOrThrow(record.completion).outcome, scenario)
              await writeFile(logFullPath, '外部改写日志\n')
              assert.deepEqual(
                Option.getOrThrow(await host.readInvocation(record.invocationId)),
                record,
              )
            }
          } finally {
            vi.restoreAllMocks()
            release.resolve(true)
            subscription.unsubscribe()
            await host.close()
          }
        } finally {
          await workspace.close()
          await rm(logFullPath, { force: true })
        }
      },
    )
  }
}
