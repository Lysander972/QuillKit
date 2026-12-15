import type { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { test } from 'vitest'
import { RuntimeMcpSteps } from '../../bdd/runtime/RuntimeMcpSteps.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { SdkValueSteps } from '../../bdd/runtime/SdkValueSteps.ts'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Option } from 'effect'
import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { CallToolResultSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

export class RuntimeMcpMockTest {
  private static readonly gameTestResults: z.ZodType<
    { expected: number; actual: number; passed: boolean }[]
  > = z.array(z.object({ expected: z.number(), actual: z.number(), passed: z.boolean() }))

  private constructor() {}

  static {
    test('MCP 精确编辑测试源码并运行测试列表', async (): Promise<void> => {
      for (const mode of [ViewMode.Files, ViewMode.Memory]) {
        await RuntimeMcpSteps.session(
          async (client: Client, workspaceFullPath: string): Promise<void> => {
            const call: (
              name: string,
              args: Record<string, unknown>,
            ) => Promise<CallToolResult> = async (
              name: string,
              args: Record<string, unknown>,
            ): Promise<CallToolResult> =>
              CallToolResultSchema.parse(await client.callTool({ name, arguments: args }))
            const empty: CallToolResult = await call('run_game_tests', { test_paths: [] })
            assert.equal(empty.isError, true)
            assert.ok(JSON.stringify(empty.content).includes('temp/quillkit/tests'))
            const missing: CallToolResult = await call('run_game_tests', {
              test_paths: ['temp/quillkit/tests/missing.ts'],
            })
            assert.equal(missing.isError, true)
            assert.ok(JSON.stringify(missing.content).includes('新建'))
            const original: string =
              '\uFEFF// 3 3\r\nexport default {\r\n  view: "views/arena.map_/1.ts", method: "Calculate", inputs: [2, 3], expected: 5\r\n}\r\n'
            const created: CallToolResult = await call('patch_mech_view', {
              view_path: 'tests/float.ts',
              old_string: '',
              new_string: original,
            })
            assert.notEqual(created.isError, true, JSON.stringify(created.content))
            const mismatch: CallToolResult = await call('patch_mech_view', {
              view_path: 'tests/float.ts',
              old_string: '5\n}',
              new_string: '6\n}',
            })
            assert.equal(mismatch.isError, true)
            assert.equal(
              await readFile(join(workspaceFullPath, 'temp/quillkit/tests/float.ts'), 'utf8'),
              original,
            )
            const multiple: CallToolResult = await call('patch_mech_view', {
              view_path: 'tests/float.ts',
              old_string: '3',
              new_string: '4',
              replace_all: true,
            })
            assert.notEqual(multiple.isError, true, JSON.stringify(multiple.content))
            assert.equal(
              await readFile(join(workspaceFullPath, 'temp/quillkit/tests/float.ts'), 'utf8'),
              original.replaceAll('3', '4'),
            )
            const edit: CallToolResult = await call('patch_mech_view_multiedit', {
              view_path: 'tests/float.ts',
              edits: [
                { old_string: '4', new_string: '3', replace_all: true },
                { old_string: 'expected: 5', new_string: 'expected: 5' },
              ],
            })
            assert.notEqual(edit.isError, true, JSON.stringify(edit.content))
            assert.equal(
              await readFile(join(workspaceFullPath, 'temp/quillkit/tests/float.ts'), 'utf8'),
              original,
            )
            const all: CallToolResult = await call('run_game_tests', { test_paths: [] })
            assert.notEqual(all.isError, true, JSON.stringify(all.content))
            assert.equal(all.structuredContent?.passed, true)
            assert.equal(z.array(z.unknown()).parse(all.structuredContent.results).length, 1)
            const selected: CallToolResult = await call('run_game_tests', {
              test_paths: ['temp/quillkit/tests/float.ts'],
            })
            assert.deepEqual(selected.structuredContent, all.structuredContent)
            const changed: CallToolResult = await call('patch_mech_view', {
              view_path: 'views/arena.map_/1.ts',
              old_string: 'G.float.add(',
              new_string: 'G.float.multiply(',
            })
            assert.notEqual(changed.isError, true, JSON.stringify(changed.content))
            const rerun: CallToolResult = await call('run_game_tests', {
              test_paths: ['temp/quillkit/tests/float.ts'],
            })
            assert.notEqual(rerun.isError, true, JSON.stringify(rerun.content))
            assert.deepEqual(
              RuntimeMcpMockTest.gameTestResults.parse(rerun.structuredContent?.results),
              [{ expected: 5, actual: 6, passed: false }],
            )
          },
          mode,
          Option.some((workspaceFullPath: string): Promise<void> =>
            RuntimeMcpSteps.gameFixture(
              workspaceFullPath,
              [
                [
                  'Calculate',
                  'begincodeV2\nname:Calculate\nparams:Float first,Float second\nreturn:Float result\nlines:\nFloat result=fun float.add(var first:var second)\nendcode',
                ],
              ],
              [],
            ),
          ),
        )
      }
    }, 120_000)
    test('MCP 执行原生条件分支与循环跳转', async (): Promise<void> => {
      const testRelativePath: string = 'temp/quillkit/tests/control-flow.ts'
      const branchCases: readonly (readonly [number, number])[] = [
        [2, 15],
        [-2, 1],
      ]
      const loopSource: string =
        'export default { view: "views/arena.map_/1.ts", method: "Loop", inputs: [], expected: 6 }'
      for (const mode of [ViewMode.Files, ViewMode.Memory]) {
        await RuntimeMcpSteps.session(
          async (
            client: Client,
            _workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<void> => {
            for (const [input, expected] of branchCases) {
              const source: string =
                'export default { view: "views/arena.map_/1.ts", method: "Branch", inputs: [' +
                String(input) +
                '], expected: ' +
                String(expected) +
                ' }'
              await RuntimeMcpSteps.saveTest(host, testRelativePath, source)
              const result: CallToolResult = await RuntimeMcpSteps.runGameTest(
                client,
                testRelativePath,
              )
              assert.notEqual(result.isError, true, JSON.stringify(result.content))
              assert.equal(result.structuredContent?.passed, true, JSON.stringify(result.content))
              assert.equal(result.structuredContent.actual, expected)
            }
            await RuntimeMcpSteps.saveTest(host, testRelativePath, loopSource)
            const loop: CallToolResult = await RuntimeMcpSteps.runGameTest(client, testRelativePath)
            assert.notEqual(loop.isError, true, JSON.stringify(loop.content))
            assert.equal(loop.structuredContent?.passed, true, JSON.stringify(loop.content))
            assert.equal(loop.structuredContent.actual, 6)
          },
          mode,
          Option.some((workspaceFullPath: string): Promise<void> =>
            RuntimeMcpSteps.gameFixture(
              workspaceFullPath,
              [
                [
                  'Branch',
                  'begincodeV2\nname:Branch\nparams:Float input\nreturn:Float result\nlines:\nFloat result=fun float.add(var input:Float 3)\nif{fun float.gt(var input:Float 0)\n  Float result=fun float.add(var result:Float 10)\n}\nendcode',
                ],
                [
                  'Loop',
                  'begincodeV2\nname:Loop\nreturn:Float result\nlines:\nFloat result=fun create.float(Float 0)\nwhile{fun float.lt(var result:Float 10)\n  Float result=fun float.add(var result:Float 1)\n  if{fun float.Approximately(var result:Float 3)\n    fun continue()\n  }\n  if{fun float.Approximately(var result:Float 6)\n    fun break()\n  }\n}\nendcode',
                ],
              ],
              [[testRelativePath, loopSource]],
            ),
          ),
        )
      }
    }, 120_000)
    test('SDK 值类型通过真实 MCP 覆盖精度、复制、排序和序列化', async (): Promise<void> => {
      await SdkValueSteps.verify(ViewMode.Files)
      await SdkValueSteps.verify(ViewMode.Memory)
    }, 120_000)
    test('真实脚本通过 MCP 覆盖 files 和 memory 模式', async (): Promise<void> => {
      await RuntimeMcpSteps.verifyExtendedGlobalState(ViewMode.Files)
      await RuntimeMcpSteps.verifyExtendedGlobalState(ViewMode.Memory)
    }, 120_000)
  }
}
