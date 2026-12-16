import { firstValueFrom, filter } from 'rxjs'
import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { Option } from 'effect'
import pino from 'pino'
import { test, vi, type MockInstance } from 'vitest'
import ts from 'typescript'
import { z } from 'zod'
import { HjsonDocument } from '../../../src/toolkit/foundation/hjson/HjsonDocument.ts'
import { ToolkitMcp } from '../../../src/mcp/ToolkitMcp.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import {
  SdkDocument,
  type SemanticPlatformInput,
} from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { CanvasConverter } from '@quillkit/host/canvas'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { CanvasRenderer } from '@quillkit/host/canvas/render'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import type { InvocationRecord } from '../../../src/toolkit/workspace/host/composition/invocations/InvocationRecords.ts'
import type { RuntimePerformanceSnapshot } from '../../../src/toolkit/workspace/compute/performance/RuntimePerformance.ts'

interface OutlineGroup {
  readonly group_name: string
  readonly ordered_names: readonly string[]
}

interface OutlineOrder {
  readonly script_groups: readonly OutlineGroup[]
  readonly global_variables: readonly { readonly name: string }[]
}

interface OutlineMethodName {
  readonly name: string
}

interface OutlineReadGroup {
  readonly group_name: string
  readonly scripts: readonly OutlineMethodName[]
}

interface OutlineRead {
  readonly script_groups: readonly OutlineReadGroup[]
  readonly global_variables: OutlineOrder['global_variables']
}

export class McpScriptLifecycleTest {
  private constructor() {}

  static {
    test('大型单文件 MCP 补丁命中尾部并低于旧版 1 秒上限', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const deviceRelativePath: string = 'arena.map_/1'
      const scriptsRelativePath: string = deviceRelativePath + '/scripts'
      try {
        await mkdir(join(workspace.fullPath, scriptsRelativePath), { recursive: true })
        const lines: string[] = Array.from(
          { length: 2000 },
          (_: unknown, index: number): string =>
            'Float value_' +
            String(index).padStart(4, '0') +
            '=fun float.add(var first:var second)',
        )
        const source: string =
          'begincodeV2\nname:bulk\nparams:Float first,Float second\nreturn:Float result\nlines:\n' +
          lines.join('\n') +
          '\nendcode'
        await workspace.write('setting.json', 'guid: large-patch\nname: Arena\nmainMap: ""')
        await workspace.write('arena.map', 'carrier')
        await workspace.write('arena.map.guid', 'a'.repeat(32))
        await workspace.write('arena.map_/mech.json', 'list:["1-10"]')
        await workspace.write(deviceRelativePath + '/device.json', 'type:10')
        await workspace.write(scriptsRelativePath + '/list.json', '["bulk"]')
        await workspace.write(
          scriptsRelativePath + '/bulk.code',
          source.replace('value_1999', 'seedValue'),
        )
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [],
          }),
        )
        const client: Client = new Client({ name: 'large-patch', version: '1.0.0' })
        const server: ReturnType<typeof ToolkitMcp.create> = ToolkitMcp.create(host)
        const [outgoing, incoming]: ReturnType<typeof InMemoryTransport.createLinkedPair> =
          InMemoryTransport.createLinkedPair()
        try {
          await server.connect(incoming)
          await client.connect(outgoing)
          const viewPath: string = 'views/' + deviceRelativePath + '.ts'
          const patchTail: (
            before: string,
            after: string,
          ) => Promise<RuntimePerformanceSnapshot> = async (
            before: string,
            after: string,
          ): Promise<RuntimePerformanceSnapshot> => {
            const patched: CallToolResult = CallToolResultSchema.parse(
              await client.callTool({
                name: 'patch_mech_view',
                arguments: { view_path: viewPath, old_string: before, new_string: after },
              }),
            )
            assert.equal(patched.isError, undefined, JSON.stringify(patched.content))
            const writtenSource: Buffer = await readFile(
              join(workspace.fullPath, scriptsRelativePath, 'bulk.code'),
            )
            assert.equal(writtenSource.toString('utf8'), source.replace('value_1999', after))
            const records: readonly InvocationRecord[] = await firstValueFrom(
              host.invocationChanges(),
            )
            const invocation: InvocationRecord = Option.getOrThrow(
              Option.fromUndefinedOr(
                records.findLast(
                  (entry: InvocationRecord): boolean => entry.operation === 'patch_mech_view',
                ),
              ),
            )
            const timing: RuntimePerformanceSnapshot = Option.getOrThrow(
              Option.getOrThrow(invocation.completion).performance,
            )
            McpScriptLifecycleTest.assertSingleRevision(timing)
            assert.equal(timing.work.writtenBytes, writtenSource.byteLength)
            return timing
          }
          // 首次写回建立线程方法表。热补丁使用同一工程已交付的原始 2,000 行基准。
          const firstWrite: RuntimePerformanceSnapshot = await patchTail('seedValue', 'value_1999')
          const timing: RuntimePerformanceSnapshot = await patchTail('value_1999', 'tailValue')
          process.stdout.write(
            JSON.stringify({ operation: 'patch_mech_view', firstWrite, timing }) + '\n',
          )
          assert.ok(timing.durationMs < 1000, JSON.stringify({ firstWrite, timing }))
          const { text: writtenText }: Awaited<ReturnType<Host['readView']>> = await host.readView(
            'temp/quillkit/' + viewPath,
            new AbortController().signal,
            Option.none(),
          )
          const writtenAst: ts.SourceFile = ts.createSourceFile(
            'large-view.ts',
            writtenText,
            ts.ScriptTarget.Latest,
            true,
          )
          const declarations: ts.VariableDeclaration[] = []
          const visit: (node: ts.Node) => void = (node: ts.Node): void => {
            if (
              ts.isVariableDeclaration(node) &&
              ts.isIdentifier(node.name) &&
              node.name.text === 'tailValue'
            )
              declarations.push(node)
            ts.forEachChild(node, visit)
          }
          visit(writtenAst)
          assert.equal(declarations.length, 1)
          assert.notEqual(firstWrite, timing)
        } finally {
          await client.close()
          await server.close()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }

  private static assertSingleRevision({ work }: RuntimePerformanceSnapshot): void {
    const {
      scriptParseCount,
      symbolTableCount,
      callGraphCount,
    }: RuntimePerformanceSnapshot['work'] = work
    assert.deepEqual(
      { scriptParseCount, symbolTableCount, callGraphCount },
      {
        scriptParseCount: 1,
        symbolTableCount: 1,
        callGraphCount: 1,
      },
    )
  }

  private static removeMethod(text: string, name: string): string {
    const source: ts.SourceFile = ts.createSourceFile('view.ts', text, ts.ScriptTarget.Latest, true)
    const matches: ts.Node[] = []
    const locate: (node: ts.Node) => void = (node: ts.Node): void => {
      if (
        (ts.isPropertyDeclaration(node) || ts.isMethodDeclaration(node)) &&
        (ts.isIdentifier(node.name) || ts.isPrivateIdentifier(node.name)) &&
        node.name.text === name
      )
        matches.push(node)
      ts.forEachChild(node, locate)
    }
    locate(source)
    assert.equal(matches.length, 1)
    const member: ts.Node = Option.getOrThrow(Option.fromUndefinedOr(matches[0]))
    return text.slice(0, member.getFullStart()) + text.slice(member.end)
  }

  static {
    test('Canvas 校验期间脚本、变量、仓库和清单重构可提交，内联与抽取保留正确引用', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const entered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      const render: typeof CanvasRenderer.render = CanvasRenderer.render.bind(CanvasRenderer)
      const gate: MockInstance<typeof CanvasRenderer.render> = vi.spyOn(CanvasRenderer, 'render')
      gate.mockImplementation(
        async (
          ...args: Parameters<typeof CanvasRenderer.render>
        ): ReturnType<typeof CanvasRenderer.render> => {
          if (args[0].document.name === '等待提交') {
            entered.resolve(true)
            await release.promise
          }
          return render(...args)
        },
      )
      try {
        const device_relative_path: string = 'arena.map_/1'
        const groupRelativePath: string = device_relative_path + '/scripts'
        const script_relative_path: string = groupRelativePath + '/run.code'
        const listRelativePath: string = groupRelativePath + '/list.json'
        const layoutRelativePath: string = 'arena.map_/2/scripts/layout.code'
        const unaffectedRelativePath: string = 'arena.map_/2/scripts/otherLayout.code'
        const writable: Readonly<Record<string, string>> = {
          'setting.json': 'guid: patch-refactor\nname: Arena\nmainMap: ""',
          'arena.map': 'carrier',
          'arena.map.guid': 'a'.repeat(32),
          'arena.map_/mech.json': 'list:["1-10","2-10"]',
          [device_relative_path + '/device.json']: 'type:10',
          [listRelativePath]: '["run","other"]',
          [script_relative_path]:
            'begincodeV2\nname:run\nlines:\nString local=fun AppID()\nact 10.1.other()\nendcode',
          [groupRelativePath + '/other.code']: 'begincodeV2\nname:other\nlines:\nendcode',
          'arena.map_/2/device.json': 'type:10',
          'arena.map_/2/scripts/list.json': '["layout","otherLayout"]',
          /* @not-escape 固定原始 BeScript Canvas GUID 调用。 */
          [layoutRelativePath]:
            'begincodeV2\nname:layout\nlines:\nfun create.canvas(Canvas guid@1cccccccccccccccccccccccccccccccc)\nendcode',
          /* @not-escape 固定共享 Canvas 的原始 BeScript GUID 调用。 */
          [unaffectedRelativePath]:
            'begincodeV2\nname:otherLayout\nlines:\nfun create.canvas(Canvas guid@1cccccccccccccccccccccccccccccccc)\nendcode',
          'preview.canvas.guid': 'b'.repeat(32),
          'source.canvas.guid': 'c'.repeat(32),
        }
        await Promise.all(
          [groupRelativePath, 'arena.map_/2/scripts'].map(
            async (relativePath: string): Promise<void> => {
              await mkdir(join(workspace.fullPath, relativePath), { recursive: true })
            },
          ),
        )
        for (const [relativePath, contents] of Object.entries(writable))
          await workspace.write(relativePath, contents)
        await workspace.write(
          'preview.canvas',
          CanvasConverter.toBinary(CanvasTsx.read('<Canvas name="旧画布" />')),
        )
        await workspace.write(
          'source.canvas',
          CanvasConverter.toBinary(CanvasTsx.read('<Canvas name="面板" />')),
        )
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [],
          }),
        )
        const client: Client = new Client({ name: 'concurrent-refactor', version: '1.0.0' })
        const server: ReturnType<typeof ToolkitMcp.create> = ToolkitMcp.create(host)
        const [outgoing, incoming]: ReturnType<typeof InMemoryTransport.createLinkedPair> =
          InMemoryTransport.createLinkedPair()
        const signal: AbortSignal = AbortSignal.timeout(30_000)
        try {
          await server.connect(incoming)
          await client.connect(outgoing)
          const call: (
            name: string,
            args: Record<string, unknown>,
          ) => Promise<CallToolResult> = async (
            name: string,
            args: Record<string, unknown>,
          ): Promise<CallToolResult> =>
            CallToolResultSchema.parse(
              await client.callTool({ name, arguments: args }, CallToolResultSchema, { signal }),
            )
          const edit: (
            name: string,
            args: Record<string, unknown>,
          ) => Promise<CallToolResult> = async (
            name: string,
            args: Record<string, unknown>,
          ): Promise<CallToolResult> => {
            const response: CallToolResult = await call(name, args)
            assert.equal(response.isError, undefined, JSON.stringify(response.content))
            return response
          }
          const source: (relativePath: string) => Promise<string> = (
            relativePath: string,
          ): Promise<string> => readFile(join(workspace.fullPath, relativePath), 'utf8')
          const view_path: string = 'views/arena.map_/1.ts'
          await edit('read_lint', {})
          const viewRead: MockInstance<PlatformFiles['read']> = vi.spyOn(
            PlatformFiles.prototype,
            'read',
          )
          try {
            const view: Awaited<ReturnType<Host['readView']>> = await host.readView(
              'temp/quillkit/' + view_path,
              new AbortController().signal,
              Option.none(),
            )
            assert.equal(view.viewRelativePath, 'temp/quillkit/' + view_path)
            assert.equal(
              viewRead.mock.calls.filter(
                ([relativePath]: Parameters<PlatformFiles['read']>): boolean =>
                  relativePath.endsWith('/device.json') || relativePath.endsWith('/list.json'),
              ).length,
              0,
            )
          } finally {
            viewRead.mockRestore()
          }
          const patch: Promise<CallToolResult> = edit('patch_mech_view', {
            view_path: 'views/preview.tsx',
            old_string: '旧画布',
            new_string: '等待提交',
          })
          try {
            await Promise.race([
              entered.promise,
              patch.then((): never => {
                throw new Error('首个补丁应进入 Canvas 校验')
              }),
            ])
            const queuedRename: Promise<CallToolResult> = edit('refactor_rename_var', {
              script_relative_path,
              renames: [{ old_name: 'local', new_name: '消息' }],
            })
            await Promise.race([
              firstValueFrom(
                host
                  .invocationChanges()
                  .pipe(
                    filter((records: readonly InvocationRecord[]): boolean =>
                      records.some(
                        (entry: InvocationRecord): boolean =>
                          entry.operation === 'refactor_rename_var' &&
                          Option.isNone(entry.completion),
                      ),
                    ),
                  ),
              ),
              queuedRename.then((): never => {
                throw new Error('Canvas 校验持有全局写队列时，重构必须等待')
              }),
            ])
            assert.ok((await source(script_relative_path)).includes('String local='))
            release.resolve(true)
            await patch
            const renameResult: CallToolResult = await queuedRename
            assert.deepEqual(renameResult.structuredContent?.changed_relative_paths, [
              script_relative_path,
            ])
            assert.equal(renameResult.structuredContent.other_changed_file_count, undefined)
            assert.ok((await source(script_relative_path)).includes('String 消息='))
            let previous: string = '消息'
            const names: readonly string[] = ['甲一', '甲二', '甲三', '甲四', '甲五', '消息']
            for (const next of names) {
              await edit('patch_mech_view_multiedit', {
                view_path,
                edits: [{ old_string: previous, new_string: next, replace_all: true }],
              })
              assert.ok((await source(script_relative_path)).includes('String ' + next + '='))
              previous = next
            }
            const invocations: readonly InvocationRecord[] = await firstValueFrom(
              host.invocationChanges(),
            )
            const timings: readonly RuntimePerformanceSnapshot[] = invocations
              .filter(
                (entry: InvocationRecord): boolean =>
                  entry.operation === 'patch_mech_view_multiedit',
              )
              .map((entry: InvocationRecord): RuntimePerformanceSnapshot =>
                Option.getOrThrow(Option.getOrThrow(entry.completion).performance),
              )
            assert.equal(timings.length, names.length)
            const sourceBytes: number = Buffer.byteLength(await source(script_relative_path))
            for (const timing of timings) {
              McpScriptLifecycleTest.assertSingleRevision(timing)
              assert.equal(timing.work.writtenBytes, sourceBytes)
            }
            const averageDurationMs: number =
              timings.reduce(
                (total: number, timing: RuntimePerformanceSnapshot): number =>
                  total + timing.durationMs,
                0,
              ) / timings.length
            assert.ok(averageDurationMs < 200, JSON.stringify({ averageDurationMs, timings }))
            process.stdout.write(
              JSON.stringify({
                operation: 'patch_mech_view_multiedit',
                mode: ViewMode.Memory,
                averageDurationMs,
                timings,
              }) + '\n',
            )
            await edit('refactor_var_to_global', {
              script_group_path: groupRelativePath,
              script_name: 'run',
              var_name: '消息',
            })
            assert.ok((await source(device_relative_path + '/vars.json')).includes('消息'))
            await edit('refactor_rename_global_var', {
              device_relative_path,
              renames: [{ old_name: '消息', new_name: '状态' }],
            })
            assert.ok((await source(script_relative_path)).includes('String 状态='))
            await edit('refactor_vars_to_local', {
              device_relative_path,
              var_names: ['状态'],
              require_no_refs: false,
            })
            assert.ok(!(await source(device_relative_path + '/vars.json')).includes('状态'))
            await edit('refactor_rename_script', {
              script_relative_path: groupRelativePath + '/other.code',
              new_name: '下一步',
            })
            assert.ok((await source(script_relative_path)).includes('10.1.下一步()'))
            await assert.rejects(source(groupRelativePath + '/other.code'), { code: 'ENOENT' })
            const target: Record<string, unknown> = {
              device_relative_path,
              script_group: 'scripts',
              script_name: '下一步',
            }
            await edit('refactor_script_to_repository', target)
            const target_guid: string = await source('下一步.code.guid')
            assert.equal(
              await source('下一步.code'),
              'begincodeV2\nname:下一步\nguid:' + target_guid + '\nlines:\nendcode',
            )
            await assert.rejects(source(groupRelativePath + '/下一步.code'), { code: 'ENOENT' })
            assert.equal(
              (await call('refactor_script_delete_repository', { target_guid })).isError,
              true,
            )
            await edit('refactor_script_delete', { ...target, force: true })
            await edit('refactor_script_link_repository', { ...target, target_guid })
            assert.ok((await source(listRelativePath)).includes(target_guid))
            const outlineRead: OutlineRead = z
              .object({
                script_groups: z.array(
                  z.object({
                    scripts: z.array(z.object({ name: z.string() })),
                    group_name: z.string(),
                  }),
                ),
                global_variables: z.array(z.object({ name: z.string() })),
              })
              .parse(
                (await call('read_device_script_outline', { device_relative_path }))
                  .structuredContent,
              )
            const firstGroup: OutlineReadGroup = Option.getOrThrow(
              Option.fromUndefinedOr(outlineRead.script_groups[0]),
            )
            const reversedNames: string[] = firstGroup.scripts.map(
              (script: OutlineMethodName): string => script.name,
            )
            reversedNames.reverse()
            const outline: OutlineOrder = {
              global_variables: outlineRead.global_variables,
              script_groups: outlineRead.script_groups.map(
                (group: OutlineReadGroup): OutlineGroup => ({
                  group_name: group.group_name,
                  ordered_names:
                    group === firstGroup
                      ? reversedNames
                      : group.scripts.map((script: OutlineMethodName): string => script.name),
                }),
              ),
            }
            await edit('refactor_apply_device_outline', { device_relative_path, outline })
            assert.ok(
              (await source(listRelativePath)).indexOf('下一步') <
                (await source(listRelativePath)).indexOf('run'),
            )
            await edit('refactor_script_delete', { ...target, force: true })
            const dangling: CallToolResult = await edit('refactor_script_delete_repository', {
              target_guid,
            })
            assert.ok(Array.isArray(dangling.structuredContent?.changed_relative_paths))
            await assert.rejects(source('下一步.code.guid'), { code: 'ENOENT' })
            assert.equal(await source(unaffectedRelativePath), writable[unaffectedRelativePath])
            assert.equal(
              CanvasConverter.fromBinary(await readFile(join(workspace.fullPath, 'preview.canvas')))
                .name,
              '等待提交',
            )
          } finally {
            release.resolve(true)
            await patch
          }
          const site: Record<string, unknown> = {
            script_relative_path: layoutRelativePath,
            line: 4,
          }
          await edit('refactor_canvas_inline', {
            ...site,
            script_relative_path: unaffectedRelativePath,
          })
          assert.equal(await source(layoutRelativePath), writable[layoutRelativePath])
          assert.equal(
            CanvasConverter.fromBinary(await readFile(join(workspace.fullPath, 'source.canvas')))
              .name,
            '面板',
          )
          await edit('refactor_canvas_inline', site)
          await assert.rejects(source('source.canvas.guid'), { code: 'ENOENT' })
          await edit('refactor_canvas_extract', site)
          const guid: string = await source('面板.canvas.guid')
          assert.equal(
            await source(layoutRelativePath),
            String(writable[layoutRelativePath]).replace('c'.repeat(32), guid),
          )
          await edit('refactor_canvas_import_by_path', {
            ...site,
            source_canvas_relative_path: 'preview.canvas',
          })
          assert.equal(
            await source(layoutRelativePath),
            String(writable[layoutRelativePath]).replace('c'.repeat(32), 'b'.repeat(32)),
          )
          await edit('refactor_canvas_import_by_guid', { ...site, target_guid: guid })
          assert.equal(
            await source(layoutRelativePath),
            String(writable[layoutRelativePath]).replace('c'.repeat(32), guid),
          )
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
    }, 45_000)

    test('零件 TS 创建方法与脚本组，增删时源码、清单和大纲一致', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const device_relative_path: string = 'arena.map_/1'
        const groupRelativePath: string = device_relative_path + '/scripts'
        await mkdir(join(workspace.fullPath, device_relative_path), { recursive: true })
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Arena\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          [device_relative_path + '/device.json', 'type:54'],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some({
            ...sdk,
            platform: {
              ...sdk.platform,
              events: [
                {
                  name: 'TickTest',
                  registrationName: 'TickTest',
                  deviceTypeId: 54,
                  summary: Option.none(),
                  parameters: [],
                },
              ],
            },
          }),
        )
        const client: Client = new Client({ name: 'script-lifecycle', version: '1.0.0' })
        const server: ReturnType<typeof ToolkitMcp.create> = ToolkitMcp.create(host)
        const [outgoing, incoming]: ReturnType<typeof InMemoryTransport.createLinkedPair> =
          InMemoryTransport.createLinkedPair()
        try {
          await server.connect(incoming)
          await client.connect(outgoing)
          const call: (
            request: Parameters<Client['callTool']>[0],
          ) => Promise<CallToolResult> = async (
            request: Parameters<Client['callTool']>[0],
          ): Promise<CallToolResult> => {
            const response: CallToolResult = CallToolResultSchema.parse(
              await client.callTool(request),
            )
            assert.equal(response.isError, undefined, JSON.stringify(response.content))
            return response
          }
          const view_path: string = 'views/arena.map_/1.ts'
          const patch: (transform: (text: string) => string) => Promise<void> = async (
            transform: (text: string) => string,
          ): Promise<void> => {
            const view: Awaited<ReturnType<Host['readView']>> = await host.readView(
              'temp/quillkit/' + view_path,
              new AbortController().signal,
              Option.none(),
            )
            const updated: string = transform(view.text)
            assert.notEqual(updated, view.text)
            const response: CallToolResult = await call({
              name: 'patch_mech_view',
              arguments: {
                view_path,
                old_string: view.text,
                new_string: updated,
              },
            })
            assert.ok(Array.isArray(response.structuredContent?.changed_relative_paths))
          }
          const groupFullPath: string = join(workspace.fullPath, groupRelativePath)
          await assert.rejects(readdir(groupFullPath), { code: 'ENOENT' })
          const edits: readonly (readonly [string, readonly string[]])[] = [
            ['public 首次 = BeScript({ name: "首次" })(() => {});', ['首次']],
            ['protected 追加 = BeScript({ name: "追加" })(() => {});', ['首次', '追加']],
          ]
          for (const [member, names] of edits) {
            await patch((text: string): string =>
              // eslint-disable-next-line toolkit-test-regex/usage -- 准备 MCP 文本补丁，锚定源视图末尾保留原缩进与换行。
              text.replace(/(\n[ \t]*\}\n\}\s*)$/u, '\n        ' + member + '$1'),
            )
            assert.deepEqual(
              HjsonDocument.parse(await readFile(join(groupFullPath, 'list.json'), 'utf8')),
              names,
            )
            assert.deepEqual(
              (await readdir(groupFullPath)).sort(),
              ['list.json', ...names.map((name: string): string => name + '.code')].sort(),
            )
          }
          assert.equal(
            await readFile(join(groupFullPath, '首次.code'), 'utf8'),
            'begincodeV2\nname:首次\nlines:\nendcode',
          )
          assert.equal(
            await readFile(join(groupFullPath, '追加.code'), 'utf8'),
            'begincodeV2\nname:追加\nprivate:1\nlines:\nendcode',
          )
          await patch((text: string): string => McpScriptLifecycleTest.removeMethod(text, '首次'))
          assert.deepEqual((await readdir(groupFullPath)).sort(), ['list.json', '追加.code'].sort())
          assert.deepEqual(
            HjsonDocument.parse(await readFile(join(groupFullPath, 'list.json'), 'utf8')),
            ['追加'],
          )
          const deleted: CallToolResult = await call({
            name: 'refactor_script_delete',
            arguments: { device_relative_path, script_group: 'scripts', script_name: '追加' },
          })
          assert.ok(Array.isArray(deleted.structuredContent?.changed_relative_paths))
          await assert.rejects(readdir(groupFullPath), { code: 'ENOENT' })
          const outline: CallToolResult = await call({
            name: 'read_device_script_outline',
            arguments: { device_relative_path },
          })
          assert.deepEqual(outline.structuredContent?.script_groups, [])
          await patch((text: string): string =>
            text.replace(
              // eslint-disable-next-line toolkit-test-regex/usage -- 准备添加成员的 MCP 文本补丁，保留源视图末尾。
              /(\n[ \t]*\}\n\}\s*)$/u,
              '\n        public 再建 = BeScript({ name: "再建" })(() => {});$1',
            ),
          )
          assert.deepEqual(
            HjsonDocument.parse(await readFile(join(groupFullPath, 'list.json'), 'utf8')),
            ['再建'],
          )
          await patch((text: string): string => McpScriptLifecycleTest.removeMethod(text, '再建'))
          await assert.rejects(readdir(groupFullPath), { code: 'ENOENT' })
          const registration: string = 'this.registerEvent_TickTest(this, {});'
          const registered: string =
            'this.registerEvent_TickTest(this, { 处理: BeScript({ name: "处理" })(function (this: Device_anonymous_1) { return; }) });'
          await patch((text: string): string => text.replace(registration, registered))
          const eventFullPath: string = join(
            workspace.fullPath,
            device_relative_path,
            'event_TickTest',
          )
          assert.deepEqual(
            HjsonDocument.parse(await readFile(join(eventFullPath, 'list.json'), 'utf8')),
            ['处理'],
          )
          assert.equal(
            await readFile(join(eventFullPath, '处理.code'), 'utf8'),
            'begincodeV2\nname:处理\nlines:\nendcode',
          )
          const eventDeleted: CallToolResult = await call({
            name: 'refactor_script_delete',
            arguments: {
              device_relative_path,
              script_group: 'event_TickTest',
              script_name: '处理',
            },
          })
          assert.ok(Array.isArray(eventDeleted.structuredContent?.changed_relative_paths))
          await assert.rejects(readdir(eventFullPath), { code: 'ENOENT' })
        } finally {
          await client.close()
          await server.close()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}
