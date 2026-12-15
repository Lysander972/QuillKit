import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {
  CallToolResultSchema,
  type CallToolResult,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js'
import { Option } from 'effect'
import pino from 'pino'
import ts from 'typescript'
import { z } from 'zod'
import { CanvasConverter } from '@quillkit/host/canvas'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { HttpMcp } from '../../../src/mcp/HttpMcp.ts'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import {
  ProjectWatcher,
  type ProjectFileChanges,
} from '../../../src/toolkit/workspace/state/files/ProjectWatcher.ts'
import { CanvasPreviewBackend } from '../../../src/toolkit/workspace/compute/CanvasPreviewBackend.ts'
import { DeviceMetadataSchema } from '../../../src/toolkit/script/language/format/device_context/DeviceMetadata.ts'
import { GlobalVariableSchema } from '../../../src/toolkit/script/language/format/device_context/GlobalVariables.ts'
import {
  ScriptListSchema,
  type ScriptEntry,
} from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import { TsSyntax } from '../../../src/toolkit/script/language/format/ts_text/TsSyntax.ts'
import { SdkDocument } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import type { RuntimeStepRegistration } from './WorkspaceComputeSteps.ts'
import { RuntimeWorkspace } from './RuntimeWorkspace.ts'
import { McpPayloadMeasurement, type McpPayloadSample } from './McpPayloadMeasurement.ts'

interface McpQueryWorld {
  instructions: string
  paths: readonly string[]
}

interface McpNegotiationWorld {
  standalone: number
  tools: readonly string[]
  graph: unknown
}

interface RepairedSourceWorld {
  source: string
  companion: string
  view: string
}

interface McpPayloadWorld {
  payload: McpPayloadSample
}

interface McpPatchWorld {
  rejected: boolean
  before: Buffer
  after: Buffer
  beforeView: string
  afterView: string
}

interface McpTestPatchWorld {
  outcomes: {
    empty: CallToolResult
    created: CallToolResult
    mismatch: CallToolResult
    source: string
    result: CallToolResult
  }[]
}

interface McpIndependentWrites {
  canvases: readonly string[]
}

interface McpCanvasNameWorld {
  canvasName: string
}

interface McpDiagnosticsWorld {
  complete: McpCompilerResult
  page: McpCompilerResult
}

interface PublishedCanvasWorld {
  name: string
}

interface CanvasLintWorld {
  diagnostics: readonly { readonly ruleId: string; readonly sourceRelativePath: string }[]
}

interface FixtureCanvasFont {
  readonly name: string
  readonly revision: string
  readonly bytes: Uint8Array
}

interface McpEntity {
  readonly relativePath: string
}

interface McpEntityResults {
  readonly entities: readonly McpEntity[]
}

interface McpDiagnosticPosition {
  readonly code: string
  readonly sourceRelativePath: Option.Option<string>
  readonly line: Option.Option<number>
  readonly column: Option.Option<number>
}

interface McpCompilerResult {
  readonly status: string
  readonly total: number
  readonly diagnostics: readonly McpDiagnosticPosition[]
}

interface McpLintResult {
  readonly tsc: McpCompilerResult
}

interface McpWriteResult {
  readonly changed_relative_paths: readonly string[]
}

interface McpView {
  readonly text: string
}

interface McpCarrierWorld {
  remaining: readonly string[]
}

interface FixtureGlobalVariable {
  readonly name: string
  readonly type: string
}

interface GameStateAssertion {
  readonly name: string
  readonly passed: boolean
  readonly type: string
  readonly expected: string
  readonly actual: string
}

interface GameFileAssertion {
  readonly name: string
  readonly expected: string
  readonly actual: string
  readonly passed: boolean
}

interface GameTestFileWrite {
  readonly name: string
  readonly bytes: readonly number[]
  readonly compressed: boolean
}

interface GameTestBoundary {
  readonly method: string
  readonly call: string
  readonly projection: string
  readonly message: string
}

interface FloatTestRun {
  readonly passed: CallToolResult
  readonly failed: CallToolResult
  readonly unsupported: CallToolResult
  readonly skipped: CallToolResult
  readonly returnLine: number
  readonly unsupportedLine: number
  readonly source: string
}

interface McpGameTestWorld {
  gameState: readonly GameStateAssertion[]
  sdk: McpView
  floatRun: FloatTestRun
  strictRun: CallToolResult
  relaxedRun: CallToolResult
  asyncSummary: unknown
  skippedLine: number
}

interface McpAsyncSkipped {
  readonly call: string
  readonly asyncKind: string
}

enum GameStateScenario {
  Scalar = '基础类型',
  Extended = 'SDK 模拟覆盖',
}

interface FailureText {
  readonly type: 'text'
  readonly text: string
}

export class RuntimeMcpSteps {
  private static readonly failure: z.ZodType<readonly [FailureText]> = z.tuple([
    z.strictObject({ type: z.literal('text'), text: z.string() }),
  ])

  private constructor() {}

  public static async verifyExtendedGlobalState(mode: ViewMode): Promise<void> {
    const assertions: readonly GameStateAssertion[] =
      await RuntimeMcpSteps.extendedGlobalState(mode)
    assert.deepEqual(
      assertions.map((assertion: GameStateAssertion): string => assertion.name),
      RuntimeMcpSteps.extendedAssertionNames,
    )
    assert.ok(assertions.every((assertion: GameStateAssertion): boolean => assertion.passed))
  }

  // jscpd:ignore-start — 清单逐项锁定 SDK 行为场景的全局结果。
  private static readonly extendedAssertionNames: readonly string[] = [
    'tint',
    'tintCopy',
    'hsv',
    'hex',
    'rgb',
    'blendedHex',
    'colorEqual',
    'sameColor',
    'clock',
    'items',
    'lookup',
    'record',
    'label',
    'alias',
    'owner',
    'visible',
    'red',
    'green',
    'blue',
    'alpha',
    'elapsed',
    'count',
    'hasLabel',
    'missing',
    'cleared',
    'emptyDict',
    'button',
    'input',
    'inputText',
    'vacantExists',
    'mixed',
    'and2',
    'and3',
    'and4',
    'and5',
    'and6',
    'or2',
    'or3',
    'or4',
    'or5',
    'or6',
    'notValue',
    'equalValue',
    'xorValue',
    'blobLength',
    'firstByte',
    'skippedOffset',
    'endOffset',
    'reloadedOffset',
    'remaining',
    'decodedBytes',
    'decodedBool',
    'decodedFloat',
    'decodedLong',
    'decodedString',
    'decodedVector',
    'decodedColor',
    'decodedDate',
    'marker',
    'terminator',
  ]
  // jscpd:ignore-end

  public static register({ When, Then }: RuntimeStepRegistration): void {
    When(
      '通过 MCP 精确编辑测试区并运行测试列表',
      { timeout: 30_000 },
      async function (this: McpTestPatchWorld): Promise<void> {
        this.outcomes = []
        for (const mode of [ViewMode.Files, ViewMode.Memory]) {
          await RuntimeMcpSteps.session(
            async (client: Client, workspaceFullPath: string): Promise<void> => {
              const empty: CallToolResult = CallToolResultSchema.parse(
                await client.callTool({ name: 'run_game_tests', arguments: { test_paths: [] } }),
              )
              const source: string =
                'export default { view: "views/arena.map_/1.ts", method: "Calculate", inputs: [2, 3], expected: 5 }\r\n'
              const created: CallToolResult = CallToolResultSchema.parse(
                await client.callTool({
                  name: 'patch_mech_view',
                  arguments: { view_path: 'tests/float.ts', old_string: '', new_string: source },
                }),
              )
              const mismatch: CallToolResult = CallToolResultSchema.parse(
                await client.callTool({
                  name: 'patch_mech_view',
                  arguments: {
                    view_path: 'tests/float.ts',
                    old_string: '5 }\n',
                    new_string: '6 }\n',
                  },
                }),
              )
              const saved: string = await readFile(
                join(workspaceFullPath, 'temp/quillkit/tests/float.ts'),
                'utf8',
              )
              const result: CallToolResult = CallToolResultSchema.parse(
                await client.callTool({ name: 'run_game_tests', arguments: { test_paths: [] } }),
              )
              this.outcomes.push({ empty, created, mismatch, source: saved, result })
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
      },
    )
    Then('测试区保留原文并返回创建指引和全量测试结果', function (this: McpTestPatchWorld): void {
      assert.equal(this.outcomes.length, 2)
      for (const outcome of this.outcomes) {
        assert.equal(outcome.empty.isError, true)
        assert.ok(JSON.stringify(outcome.empty.content).includes('新建'))
        assert.notEqual(outcome.created.isError, true, JSON.stringify(outcome.created.content))
        assert.equal(outcome.mismatch.isError, true)
        assert.equal(
          outcome.source,
          'export default { view: "views/arena.map_/1.ts", method: "Calculate", inputs: [2, 3], expected: 5 }\r\n',
        )
        assert.equal(
          outcome.result.structuredContent?.passed,
          true,
          JSON.stringify(outcome.result.content),
        )
      }
    })
    When(
      '官方 MCP 客户端完成初始化后协商独立事件流',
      { timeout: 15_000 },
      async function (this: McpNegotiationWorld): Promise<void> {
        await RuntimeMcpSteps.session(
          async (client: Client, _workspaceFullPath: string, endpoint: URL): Promise<void> => {
            const id: string = Option.getOrThrow(
              Option.fromUndefinedOr(client.transport?.sessionId),
            )
            this.standalone = (
              await fetch(endpoint, {
                headers: { Accept: 'text/event-stream', 'Mcp-Session-Id': id },
              })
            ).status
            this.tools = (await client.listTools()).tools.map((tool: Tool): string => tool.name)
            const query: CallToolResult = CallToolResultSchema.parse(
              await client.callTool({ name: 'read_call_graph_stats', arguments: {} }),
            )
            assert.notEqual(query.isError, true, JSON.stringify(query.content))
            this.graph = query.structuredContent
            for (const name of ['workspace_status', 'read_view']) {
              const result: CallToolResult = CallToolResultSchema.parse(
                await client.callTool({ name, arguments: {} }),
              )
              assert.equal(result.isError, true)
              assert.deepEqual(result.content, [
                { type: 'text', text: 'MCP error -32602: Tool ' + name + ' not found' },
              ])
            }
          },
        )
      },
    )
    Then(
      '独立 GET 返回 405，客户端能枚举两种补丁并查询调用图，退役的工具无法枚举或调用',
      function (this: McpNegotiationWorld): void {
        assert.equal(this.standalone, 405)
        assert.ok(this.tools.includes('read_call_graph_stats'))
        assert.ok(this.tools.includes('patch_mech_view'))
        assert.ok(this.tools.includes('patch_mech_view_multiedit'))
        assert.ok(!this.tools.includes('workspace_status'))
        assert.ok(!this.tools.includes('read_view'))
        assert.deepEqual(this.graph, { methods: 0, calls: 0, entries: 0, potentialDead: 0 })
      },
    )
    When(
      '在 Host 启动前放入带 BOM 和 CRLF 的仓库脚本',
      { timeout: 15_000 },
      async function (this: RepairedSourceWorld): Promise<void> {
        await RuntimeMcpSteps.session(
          async (
            _client: Client,
            workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<void> => {
            this.view = (await RuntimeMcpSteps.view(host, 'bescript_reference/CodeRepo.ts')).text
            this.source = await readFile(join(workspaceFullPath, 'Repair.code'), 'utf8')
            this.companion = await readFile(join(workspaceFullPath, 'Repair.code.guid'), 'utf8')
          },
          ViewMode.Memory,
          Option.some((workspaceFullPath: string): Promise<void> =>
            writeFile(
              join(workspaceFullPath, 'Repair.code'),
              '\uFEFFbegincodeV2\r\nname:Repair\r\nguid:' +
                'a'.repeat(32) +
                '\r\nlines:\r\nendcode\r\n',
            ),
          ),
        )
      },
    )
    Then(
      '派生仓库视图包含该脚本，正文已改为 UTF-8 无 BOM LF，伴生保留头部 GUID',
      function (this: RepairedSourceWorld): void {
        assert.equal(
          this.source,
          'begincodeV2\nname:Repair\nguid:' + 'a'.repeat(32) + '\nlines:\nendcode',
        )
        assert.equal(this.companion, 'a'.repeat(32))
        assert.ok(this.view.includes('function Repair('))
      },
    )
    When(
      '同时提交两个独立 Canvas 的 MCP 单补丁与批量补丁',
      { timeout: 30_000 },
      async function (this: McpIndependentWrites): Promise<void> {
        const names: readonly [string, string] = ['left', 'right']
        this.canvases = await RuntimeMcpSteps.session(
          async (client: Client, workspaceFullPath: string): Promise<readonly string[]> => {
            const both: readonly CallToolResult[] = await Promise.all([
              client
                .callTool({
                  name: 'patch_mech_view',
                  arguments: {
                    view_path: 'views/left.tsx',
                    old_string: '初始',
                    new_string: '左侧',
                  },
                })
                .then((result: unknown): CallToolResult => CallToolResultSchema.parse(result)),
              client
                .callTool({
                  name: 'patch_mech_view_multiedit',
                  arguments: {
                    view_path: 'views/right.tsx',
                    edits: [{ old_string: '初始', new_string: '右侧' }],
                  },
                })
                .then((result: unknown): CallToolResult => CallToolResultSchema.parse(result)),
            ])
            for (const result of both)
              assert.equal(result.isError, undefined, JSON.stringify(result.content))
            return Promise.all(
              names.map(
                async (name: string): Promise<string> =>
                  CanvasConverter.fromBinary(
                    await readFile(join(workspaceFullPath, name + '.canvas')),
                  ).name,
              ),
            )
          },
          ViewMode.Memory,
          Option.some(async (workspaceFullPath: string): Promise<void> => {
            const bytes: Uint8Array = CanvasConverter.toBinary(
              CanvasTsx.read('<Canvas name="初始" />'),
            )
            await Promise.all(
              names.flatMap((name: string, index: number): Promise<void>[] => [
                writeFile(join(workspaceFullPath, name + '.canvas'), bytes),
                writeFile(
                  join(workspaceFullPath, name + '.canvas.guid'),
                  String(index + 1).repeat(32),
                ),
              ]),
            )
          }),
        )
      },
    )
    Then(
      '两个独立 Canvas 的源文件分别交付 {string} 与 {string}',
      function (this: McpIndependentWrites, left: string, right: string): void {
        assert.deepEqual(this.canvases, [left, right])
      },
    )
    When(
      '读取画布原文，修改名称的一处后仍用原文编辑另一处',
      { timeout: 15_000 },
      async function (this: McpCanvasNameWorld): Promise<void> {
        this.canvasName = await RuntimeMcpSteps.session(
          async (
            client: Client,
            workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<string> => {
            const viewRelativePath: string = 'views/ui.tsx'
            await RuntimeMcpSteps.createCanvas(client, viewRelativePath, '左旧 右旧')
            const original: McpView = await RuntimeMcpSteps.view(host, viewRelativePath)
            const name: string = CanvasTsx.read(original.text).name
            const [left, right]: [string, string] = z
              .tuple([z.string(), z.string()])
              .parse(name.split(' '))
            await RuntimeMcpSteps.patch(client, viewRelativePath, left, '左新')
            await RuntimeMcpSteps.patch(client, viewRelativePath, right, '右新')
            return CanvasConverter.fromBinary(await readFile(join(workspaceFullPath, 'ui.canvas')))
              .name
          },
        )
      },
    )
    Then(
      '画布二进制包含两次编辑后的名称 {string}',
      function (this: McpCanvasNameWorld, expected: string): void {
        assert.equal(this.canvasName, expected)
      },
    )
    When(
      '在 {string} 模式读取 SDK 定义中的离线模拟覆盖',
      { timeout: 30_000 },
      async function (this: McpGameTestWorld, mode: string): Promise<void> {
        this.sdk = await RuntimeMcpSteps.session(
          (
            _client: Client,
            _workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<McpView> => RuntimeMcpSteps.view(host, 'bescript_reference/sdk.ts'),
          z.enum(ViewMode).parse(mode),
        )
      },
    )
    Then(
      '只有指定 BeScript 类型和真实 SDK 方法各有一条模拟说明',
      function (this: McpGameTestWorld): void {
        RuntimeMcpSteps.gameTestCoverage(this.sdk)
      },
    )
    When(
      '在 {string} 模式验证异步脚本的离线测试反馈',
      { timeout: 30_000 },
      async function (this: McpGameTestWorld, mode: string): Promise<void> {
        const testRelativePath: string = 'temp/quillkit/tests/async.ts'
        const source: string =
          'export default { view: "views/arena.map_/1.ts", method: "Start", inputs: [], initialGlobals: { score: 2 }, expectedGlobals: { score: 5 } }'
        await RuntimeMcpSteps.session(
          async (
            client: Client,
            _workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<void> => {
            const strict: CallToolResult = await RuntimeMcpSteps.runGameTest(
              client,
              testRelativePath,
            )
            assert.equal(strict.isError, true)
            const [{ text: failure }]: z.output<typeof RuntimeMcpSteps.failure> =
              RuntimeMcpSteps.failure.parse(strict.content)
            assert.ok(failure.includes('Start → Act.self'), failure)
            assert.ok(failure.includes('.RunLater（异步脚本需要跨帧执行）'), failure)

            const relaxedSource: string = source.replace('method:', 'strict: false, method:')
            await RuntimeMcpSteps.saveTest(host, testRelativePath, relaxedSource)
            const relaxed: CallToolResult = await RuntimeMcpSteps.runGameTest(
              client,
              testRelativePath,
            )
            assert.notEqual(relaxed.isError, true, JSON.stringify(relaxed.structuredContent))
            assert.equal(relaxed.structuredContent?.passed, true)
            assert.deepEqual(relaxed.structuredContent.globals, [
              { name: 'score', type: 'BeFloat', expected: '5', actual: '5', passed: true },
            ])
            this.asyncSummary = relaxed.structuredContent.skipped_more
            const skipped: readonly McpAsyncSkipped[] = z
              .array(z.object({ call: z.string(), asyncKind: z.string() }))
              .parse(relaxed.structuredContent.skipped)
            assert.deepEqual(
              skipped.map((call: McpAsyncSkipped): string => call.asyncKind),
              ['custom', 'sdk', 'delay', 'custom', 'sdk'],
            )
            assert.equal(skipped[1]?.call, 'G.findPlayerAsync')

            await RuntimeMcpSteps.saveTest(
              host,
              testRelativePath,
              relaxedSource.replace('"Start"', '"RunLater"'),
            )
            const entry: CallToolResult = await RuntimeMcpSteps.runGameTest(
              client,
              testRelativePath,
            )
            assert.notEqual(entry.isError, true, JSON.stringify(entry.structuredContent))
            assert.equal(entry.structuredContent?.passed, false)
            assert.equal(entry.structuredContent.skipped_more, undefined)
            assert.equal(z.array(z.unknown()).parse(entry.structuredContent.skipped).length, 3)
            assert.equal(entry.structuredContent.globals, undefined)
            await RuntimeMcpSteps.saveTest(
              host,
              testRelativePath,
              source.replace('"Start"', '"RunLater"'),
            )
            const strictEntry: CallToolResult = await RuntimeMcpSteps.runGameTest(
              client,
              testRelativePath,
            )
            assert.equal(strictEntry.isError, true)
            assert.ok(
              RuntimeMcpSteps.failure
                .parse(strictEntry.content)[0]
                .text.includes('RunLater（异步脚本需要跨帧执行）'),
            )
            const tool: Tool = Option.getOrThrow(
              Option.fromUndefinedOr(
                (await client.listTools()).tools.find(
                  ({ name }: Tool): boolean => name === 'run_game_tests',
                ),
              ),
            )
            const description: string = z.string().parse(tool.description)
            assert.ok(description.includes('仅执行单帧同步脚本'))
            assert.ok(description.includes('skipped 最多列 5 条'))
          },
          z.enum(ViewMode).parse(mode),
          Option.some((workspaceFullPath: string): Promise<void> =>
            RuntimeMcpSteps.gameFixture(
              workspaceFullPath,
              [
                [
                  'Start',
                  [
                    'begincodeV2',
                    'name:Start',
                    'lines:',
                    ...Array<string>(6).fill('act 54.this.RunLater()'),
                    'Float score=fun float.add(var score:Float 3)',
                    'endcode',
                  ].join('\n'),
                ],
                [
                  'RunLater',
                  'begincodeV2\nname:RunLater\nlines:\nPlayer player=fun findPlayerAsync(Long 1)\nFloat score=fun create.float(Float 99)\ndelay fun create.float(Float 0)\nendcode',
                ],
              ],
              [
                ['arena.map_/1/vars.json', '[{"name":"score","type":"Float"}]'],
                [testRelativePath, source],
              ],
            ),
          ),
        )
      },
    )
    Then('仅按种类汇总省略的 13 条跳过记录', function (this: McpGameTestWorld): void {
      assert.deepEqual(this.asyncSummary, { custom: 4, sdk: 4, delay: 5 })
    })
    When(
      '在 {string} 模式通过 MCP 执行 {string} 原生脚本',
      { timeout: 30_000 },
      async function (this: McpGameTestWorld, mode: string, scenario: string): Promise<void> {
        const viewMode: ViewMode = z.enum(ViewMode).parse(mode)
        const kind: GameStateScenario = z.enum(GameStateScenario).parse(scenario)
        this.gameState =
          kind === GameStateScenario.Scalar
            ? await RuntimeMcpSteps.globalState(viewMode)
            : await RuntimeMcpSteps.extendedGlobalState(viewMode)
      },
    )
    Then('全局状态保留精确的标量值和引用身份', function (this: McpGameTestWorld): void {
      const expected: readonly (readonly [string, string, string])[] = [
        ['score', 'BeFloat', '6.5'],
        ['ready', 'BeBool', 'true'],
        ['title', 'BeString', '"open"'],
        ['total', 'BeLong', '9223372036854775807n'],
        ['alias', 'BeUIRect', '{"ref":"menu"}'],
        ['other', 'BeUIRect', '{"ref":"other"}'],
        ['vacant', 'BeUIRect', 'null'],
      ]
      assert.deepEqual(
        this.gameState,
        expected.map(
          ([name, type, value]: readonly [string, string, string]): GameStateAssertion => ({
            name,
            type,
            expected: value,
            actual: value,
            passed: true,
          }),
        ),
      )
    })
    Then('颜色、日期、容器和 UI 状态断言全部通过', function (this: McpGameTestWorld): void {
      assert.ok(this.gameState.every((assertion: GameStateAssertion): boolean => assertion.passed))
    })
    When(
      '在 {string} 模式通过 MCP 运行同一个 Float 用例并修改真实脚本',
      { timeout: 30_000 },
      async function (this: McpGameTestWorld, mode: string): Promise<void> {
        const deviceRelativePath: string = 'views/arena.map_/1.ts'
        const testRelativePath: string = 'temp/quillkit/tests/float.ts'
        const testSource: string =
          'export default { view: "views/arena.map_/1.ts", method: "Calculate", inputs: [2.5, -4], expected: -1.5 }\n'
        this.floatRun = await RuntimeMcpSteps.session(
          async (
            client: Client,
            workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<McpGameTestWorld['floatRun']> => {
            const testFullPath: string = join(workspaceFullPath, testRelativePath)
            const passed: CallToolResult = await RuntimeMcpSteps.runGameTest(
              client,
              testRelativePath,
            )
            const added: McpView = await RuntimeMcpSteps.view(host, deviceRelativePath)
            await RuntimeMcpSteps.patch(
              client,
              deviceRelativePath,
              'G.float.add(',
              'G.float.multiply(',
            )
            const failed: CallToolResult = await RuntimeMcpSteps.runGameTest(
              client,
              testRelativePath,
            )
            const source: string = await readFile(testFullPath, 'utf8')
            await RuntimeMcpSteps.patch(
              client,
              deviceRelativePath,
              'G.float.multiply(',
              'G.float.division(',
            )
            const unsupported: CallToolResult = await RuntimeMcpSteps.runGameTest(
              client,
              testRelativePath,
            )
            await RuntimeMcpSteps.saveTest(
              host,
              testRelativePath,
              testSource.replace('method:', 'strict: false, method:'),
            )
            const skipped: CallToolResult = await RuntimeMcpSteps.runGameTest(
              client,
              testRelativePath,
            )
            const updated: McpView = await RuntimeMcpSteps.view(host, deviceRelativePath)
            return {
              passed,
              failed,
              unsupported,
              skipped,
              source,
              returnLine:
                added.text
                  .split('\n')
                  .findIndex((line: string): boolean => line.includes('return result;')) + 1,
              unsupportedLine:
                updated.text
                  .split('\n')
                  .findIndex((line: string): boolean => line.includes('G.float.division(')) + 1,
            }
          },
          z.enum(ViewMode).parse(mode),
          Option.some((workspaceFullPath: string): Promise<void> =>
            RuntimeMcpSteps.gameFixture(
              workspaceFullPath,
              [
                [
                  'Calculate',
                  'begincodeV2\nname:Calculate\nparams:Float first,Float second\nreturn:Float result\nlines:\nFloat result=fun float.add(var first:var second)\nendcode',
                ],
              ],
              [[testRelativePath, testSource]],
            ),
          ),
        )
      },
    )
    Then('Float 用例保留源码并报告脚本修改后的结果', function (this: McpGameTestWorld): void {
      const {
        passed,
        failed,
        unsupported,
        skipped,
        source,
        returnLine,
        unsupportedLine,
      }: McpGameTestWorld['floatRun'] = this.floatRun
      const viewRelativePath: string = 'temp/quillkit/views/arena.map_/1.ts'
      assert.notEqual(passed.isError, true, JSON.stringify(passed.content))
      assert.deepEqual(passed.structuredContent, {
        passed: true,
        test_path: 'temp/quillkit/tests/float.ts',
        test_line: 1,
        view_path: viewRelativePath,
        view_line: returnLine,
        method: 'Calculate',
        expected: -1.5,
        actual: -1.5,
      })
      assert.notEqual(failed.isError, true, JSON.stringify(failed.content))
      assert.deepEqual(failed.structuredContent, {
        ...passed.structuredContent,
        passed: false,
        actual: -10,
      })
      assert.equal(
        source,
        'export default { view: "views/arena.map_/1.ts", method: "Calculate", inputs: [2.5, -4], expected: -1.5 }\n',
      )
      assert.notEqual(unsupported.isError, true)
      assert.equal(unsupported.structuredContent?.actual, -0.625)
      assert.notEqual(skipped.isError, true)
      const result: NonNullable<CallToolResult['structuredContent']> = Option.getOrThrow(
        Option.fromUndefinedOr(skipped.structuredContent),
      )
      assert.equal(result.passed, false)
      assert.equal(result.actual, -0.625)
      assert.equal(result.skipped, undefined)
      assert.ok(unsupportedLine > 0)
    })
    When(
      '在 {string} 模式以两种严格度运行三层原生脚本',
      { timeout: 30_000 },
      async function (this: McpGameTestWorld, mode: string): Promise<void> {
        const testRelativePath: string = 'temp/quillkit/tests/strict.ts'
        const relaxedRelativePath: string = 'temp/quillkit/tests/relaxed.ts'
        const testSource: string =
          'export default { view: "views/arena.map_/1.ts", method: "Start", inputs: [], initialGlobals: { score: 2 }, expectedGlobals: { score: 5 } }'
        await RuntimeMcpSteps.session(
          async (
            client: Client,
            _workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<void> => {
            const view: McpView = await RuntimeMcpSteps.view(host, 'views/arena.map_/1.ts')
            this.skippedLine =
              view.text
                .split('\n')
                .findIndex((line: string): boolean => line.includes('G.time.setMaxDeltaTime(')) + 1
            this.strictRun = await RuntimeMcpSteps.runGameTest(client, testRelativePath)
            this.relaxedRun = await RuntimeMcpSteps.runGameTest(client, relaxedRelativePath)
          },
          z.enum(ViewMode).parse(mode),
          Option.some((workspaceFullPath: string): Promise<void> =>
            RuntimeMcpSteps.gameFixture(
              workspaceFullPath,
              [
                ['Start', 'begincodeV2\nname:Start\nlines:\nact 54.this.Middle()\nendcode'],
                ['Middle', 'begincodeV2\nname:Middle\nlines:\nact 54.this.Leaf()\nendcode'],
                [
                  'Leaf',
                  'begincodeV2\nname:Leaf\nlines:\nfun time.setMaxDeltaTime(Float 0)\nFloat score=fun float.add(var score:Float 3)\nendcode',
                ],
              ],
              [
                ['arena.map_/1/vars.json', '[{"name":"score","type":"Float"}]'],
                [testRelativePath, testSource],
                [relaxedRelativePath, testSource.replace('method:', 'strict: false, method:')],
              ],
            ),
          ),
        )
      },
    )
    Then(
      '严格用例报告底层缺失模拟，非严格用例跳过并断言后续状态',
      function (this: McpGameTestWorld): void {
        const viewRelativePath: string = 'temp/quillkit/views/arena.map_/1.ts'
        const call: string = 'G.time.setMaxDeltaTime'
        const stack: readonly string[] = ['Start', 'Middle', 'Leaf']
        assert.ok(this.skippedLine > 0)
        assert.equal(this.strictRun.isError, true)
        assert.deepEqual(this.strictRun.content, [
          {
            type: 'text',
            text:
              `${viewRelativePath}:${String(this.skippedLine)} 离线测试不完全支持此调用: ` +
              [...stack, call].join(' → '),
          },
        ])
        assert.notEqual(this.relaxedRun.isError, true, JSON.stringify(this.relaxedRun.content))
        const result: NonNullable<CallToolResult['structuredContent']> = Option.getOrThrow(
          Option.fromUndefinedOr(this.relaxedRun.structuredContent),
        )
        assert.equal(result.passed, true)
        assert.deepEqual(result.globals, [
          { name: 'score', type: 'BeFloat', expected: '5', actual: '5', passed: true },
        ])
        assert.deepEqual(result.skipped, [
          {
            call,
            relativePath: viewRelativePath,
            line: this.skippedLine,
            stack,
            asyncKind: 'sync',
          },
        ])
      },
    )
    When(
      '用补丁新建地图和机械，再编辑新机械的零件、方法和变量',
      { timeout: 30_000 },
      async function (this: McpCarrierWorld): Promise<void> {
        await RuntimeMcpSteps.session(
          async (
            client: Client,
            workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<void> => {
            const mapViewRelativePath: string = 'views/arena.map.ts'
            const mechViewRelativePath: string = 'views/ship.mech.ts'
            const map: string =
              'export default { kind: "map", name: "arena", settings: { groundType: 4 }, children: [] }'
            const mech: string = 'export default { kind: "mech", name: "ship", children: [] }'
            await RuntimeMcpSteps.patch(client, mapViewRelativePath, '', map)
            await RuntimeMcpSteps.patch(client, mechViewRelativePath, '', mech)
            assert.ok((await readFile(join(workspaceFullPath, 'arena.map'))).length > 0)
            assert.ok((await readFile(join(workspaceFullPath, 'ship.mech'))).length > 0)

            const device: string = mech.replace(
              '[]',
              '[{ kind: "device", id: 7, type: 54, fields: { stickToBone: "root" } }]',
            )
            await RuntimeMcpSteps.patch(
              client,
              mechViewRelativePath,
              (await RuntimeMcpSteps.view(host, mechViewRelativePath)).text,
              device,
            )
            const deviceFullPath: string = join(workspaceFullPath, 'ship.mech_/7')
            const metadataFullPath: string = join(deviceFullPath, 'device.json')
            assert.equal(
              DeviceMetadataSchema.read(await readFile(metadataFullPath, 'utf8')).deviceType,
              54,
            )
            const deviceViewRelativePath: string = 'views/ship.mech_/7.ts'
            const original: string = (await RuntimeMcpSteps.view(host, deviceViewRelativePath)).text
            const scope: ReturnType<typeof TsSyntax.namespace> = TsSyntax.namespace(
              TsSyntax.parse(original),
            )
            const declaration: ts.ClassDeclaration = Option.getOrThrow(
              Option.fromUndefinedOr(scope.block.statements.find(ts.isClassDeclaration)),
            )
            const offset: number = declaration.members.end
            const members: string =
              '\nreadonly #globals = { ready: BeBool.GlobalVarInitialize() };\n' +
              'public Run = BeScript({ name: "Run" })(() => {});\n'
            await RuntimeMcpSteps.patch(
              client,
              deviceViewRelativePath,
              original,
              original.slice(0, offset) + members + original.slice(offset),
            )
            const codeFullPath: string = join(deviceFullPath, 'scripts/Run.code')
            const variablesFullPath: string = join(deviceFullPath, 'vars.json')
            assert.equal(
              await readFile(codeFullPath, 'utf8'),
              'begincodeV2\nname:Run\nlines:\nendcode',
            )
            assert.deepEqual(
              ScriptListSchema.read({
                directoryName: 'scripts',
                listText: await readFile(join(deviceFullPath, 'scripts/list.json'), 'utf8'),
              }).entries.map((entry: ScriptEntry): string => entry.name),
              ['Run'],
            )
            assert.deepEqual(GlobalVariableSchema.read(await readFile(variablesFullPath, 'utf8')), [
              { name: 'ready', typeName: 'Bool', comment: Option.none() },
            ])

            const withDevice: string = (await RuntimeMcpSteps.view(host, mechViewRelativePath)).text
            await RuntimeMcpSteps.patch(
              client,
              mechViewRelativePath,
              withDevice,
              device.replace('"root"', '"arm"'),
            )
            assert.deepEqual(
              DeviceMetadataSchema.read(await readFile(metadataFullPath, 'utf8')).stickToBone,
              Option.some('arm'),
            )
            const withMembers: string = (await RuntimeMcpSteps.view(host, deviceViewRelativePath))
              .text
            const revised: string = withMembers
              .replace('public Run', 'protected Run')
              .replace('BeBool.GlobalVarInitialize()', 'BeString.GlobalVarInitialize()')
            await RuntimeMcpSteps.patch(client, deviceViewRelativePath, withMembers, revised)
            assert.equal(
              await readFile(codeFullPath, 'utf8'),
              'begincodeV2\nname:Run\nprivate:1\nlines:\nendcode',
            )
            assert.deepEqual(GlobalVariableSchema.read(await readFile(variablesFullPath, 'utf8')), [
              { name: 'ready', typeName: 'String', comment: Option.none() },
            ])

            await RuntimeMcpSteps.patch(
              client,
              deviceViewRelativePath,
              (await RuntimeMcpSteps.view(host, deviceViewRelativePath)).text,
              original,
            )
            await assert.rejects(readdir(join(deviceFullPath, 'scripts')), { code: 'ENOENT' })
            assert.deepEqual(
              GlobalVariableSchema.read(await readFile(variablesFullPath, 'utf8')),
              [],
            )
            await RuntimeMcpSteps.patch(
              client,
              mechViewRelativePath,
              (await RuntimeMcpSteps.view(host, mechViewRelativePath)).text,
              mech,
            )
            await assert.rejects(readdir(deviceFullPath), { code: 'ENOENT' })
            for (const viewRelativePath of [mechViewRelativePath, mapViewRelativePath])
              await RuntimeMcpSteps.patch(
                client,
                viewRelativePath,
                (await RuntimeMcpSteps.view(host, viewRelativePath)).text,
                '',
              )
            this.remaining = (await readdir(workspaceFullPath)).filter(
              (name: string): boolean => name !== 'temp',
            )
          },
        )
      },
    )
    Then(
      '新建和修改写入原生工程，删除后清空变量表并移除方法组和载体文件',
      function (this: McpCarrierWorld): void {
        assert.deepEqual(this.remaining, ['setting.json', 'setting.json.guid'])
      },
    )
    When(
      '用下列声明尝试非法创建，分别检查诊断并确认工程目录只有设置文件',
      { timeout: 15_000 },
      async function (structure: string): Promise<void> {
        await RuntimeMcpSteps.session(
          async (client: Client, workspaceFullPath: string): Promise<void> => {
            const duplicates: string = structure.replace(
              '[]',
              '[{ kind: "device", id: 7, type: 54, fields: {} }, { kind: "device", id: 7, type: 1, fields: {} }]',
            )
            const attempts: readonly (readonly [string, string, string])[] = [
              ['views/missing/ship.mech.ts', structure, '载体父目录不存在'],
              ['views/other.mech.ts', structure, 'name 和 kind'],
              ['views/ship.mech.ts', duplicates, '零件 ID 7 重复。请为每个零件指定唯一 ID。'],
            ]
            for (const [viewRelativePath, text, reason] of attempts) {
              const result: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
                name: 'patch_mech_view',
                arguments: { view_path: viewRelativePath, old_string: '', new_string: text },
              })
              assert.equal(result.isError, true, JSON.stringify(result.content))
              const [{ text: message }]: z.output<typeof RuntimeMcpSteps.failure> =
                RuntimeMcpSteps.failure.parse(result.content)
              assert.ok(message.includes(reason), message)
              assert.deepEqual(await readdir(workspaceFullPath), [
                'setting.json',
                'setting.json.guid',
              ])
            }
          },
        )
      },
    )
    When(
      '对新建机械重复创建并提交已失去原文匹配的补丁',
      { timeout: 15_000 },
      async function (): Promise<void> {
        await RuntimeMcpSteps.session(
          async (
            client: Client,
            workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<void> => {
            const viewRelativePath: string = 'views/ship.mech.ts'
            const structure: string =
              'export default { kind: "mech", name: "ship", children: [{ kind: "device", id: 7, type: 54, fields: { stickToBone: "root" } }] }'
            await RuntimeMcpSteps.patch(client, viewRelativePath, '', structure)
            await RuntimeMcpSteps.patch(client, viewRelativePath, '"root"', '"arm"')
            const updated: McpView = await RuntimeMcpSteps.view(host, viewRelativePath)
            const paths: readonly string[] = [
              'ship.mech',
              'ship.mech.guid',
              'ship.mech_/mech.json',
              'ship.mech_/7/device.json',
            ]
            const before: readonly Buffer[] = await Promise.all(
              paths.map((relativePath: string): Promise<Buffer> =>
                readFile(join(workspaceFullPath, relativePath)),
              ),
            )
            const duplicate: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
              name: 'patch_mech_view',
              arguments: { view_path: viewRelativePath, old_string: '', new_string: structure },
            })
            assert.equal(duplicate.isError, true)
            assert.deepEqual(duplicate.content, [
              { type: 'text', text: '目标已存在。请修改现有目标，或指定其他位置。' },
            ])
            const stale: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
              name: 'patch_mech_view',
              arguments: {
                view_path: viewRelativePath,
                old_string: '"root"',
                new_string: '"leg"',
              },
            })
            assert.equal(stale.isError, true)
            assert.deepEqual(stale.content, [
              {
                type: 'text',
                text: '整次编辑未写入。第 1 项未找到原文。请重新读取目标并复制待替换片段。',
              },
            ])
            assert.deepEqual(await RuntimeMcpSteps.view(host, viewRelativePath), updated)
            for (const [index, relativePath] of paths.entries())
              assert.deepEqual(await readFile(join(workspaceFullPath, relativePath)), before[index])
          },
        )
      },
    )
    Then('独立文件重命名工具无法枚举或调用', { timeout: 15_000 }, async function (): Promise<void> {
      await RuntimeMcpSteps.session(async (client: Client): Promise<void> => {
        const retired: string = 'refactor_rename_file'
        const { tools }: Awaited<ReturnType<Client['listTools']>> = await client.listTools()
        assert.ok(!tools.some((tool: Tool): boolean => tool.name === retired))
        const result: CallToolResult = CallToolResultSchema.parse(
          await client.callTool({
            name: retired,
            arguments: { old_relative_path: 'ship.mech', new_relative_path: 'other.mech' },
          }),
        )
        assert.equal(result.isError, true)
        assert.deepEqual(result.content, [
          { type: 'text', text: 'MCP error -32602: Tool ' + retired + ' not found' },
        ])
      })
    })
    When(
      '通过 MCP 枚举工具并依次提交实际修改、无变化和原文不存在的补丁',
      { timeout: 15_000 },
      async function (this: McpPayloadWorld): Promise<void> {
        this.payload = await RuntimeMcpSteps.session(
          (client: Client, workspaceFullPath: string): Promise<McpPayloadSample> =>
            McpPayloadMeasurement.observe(client, workspaceFullPath),
        )
      },
    )
    Then(
      '工具说明只交付一次、调用图列表不附带统计且成功结果不复制 JSON 文本',
      function (this: McpPayloadWorld): void {
        McpPayloadMeasurement.verify(this.payload)
      },
    )
    When(
      '通过 MCP 枚举工具后用 {string} 查询 Canvas 原名',
      { timeout: 15_000 },
      async function (this: McpQueryWorld, pattern: string): Promise<void> {
        await RuntimeMcpSteps.session(async (client: Client): Promise<void> => {
          await RuntimeMcpSteps.createCanvas(client, 'views/界面 [图标].tsx', '图标')
          const { tools }: Awaited<ReturnType<Client['listTools']>> = await client.listTools()
          const queryName: string = 'read_entities_by_name'
          assert.ok(tools.some((tool: Tool): boolean => tool.name === queryName))
          this.instructions = Option.getOrThrow(Option.fromUndefinedOr(client.getInstructions()))
          const result: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
            name: queryName,
            arguments: { name_pattern: pattern, kinds: ['canvas'] },
          })
          assert.notEqual(result.isError, true, JSON.stringify(result.content))
          const entity: z.ZodType<McpEntity> = z.object({ relativePath: z.string() })
          const output: z.ZodType<McpEntityResults> = z.object({ entities: z.array(entity) })
          const { entities }: McpEntityResults = output.parse(result.structuredContent)
          this.paths = entities.map(({ relativePath }: McpEntity): string => relativePath)
        })
      },
    )
    Then(
      '工具说明原文参数规则，查询只找到 {string}',
      function (this: McpQueryWorld, expected: string): void {
        assert.ok(this.instructions.includes('无需额外转义'))
        assert.deepEqual(this.paths, [expected])
      },
    )
    When(
      '通过 MCP 修改画布名称 {string} 并在下一步匹配不存在的文字',
      { timeout: 15_000 },
      async function (this: McpPatchWorld, name: string): Promise<void> {
        await RuntimeMcpSteps.session(
          async (
            client: Client,
            workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<void> => {
            const viewPath: string = 'views/ui.tsx'
            await RuntimeMcpSteps.createCanvas(client, viewPath, name)
            const canvasFullPath: string = join(workspaceFullPath, 'ui.canvas')
            this.before = await readFile(canvasFullPath)
            this.beforeView = (await RuntimeMcpSteps.view(host, viewPath)).text
            const result: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
              name: 'patch_mech_view_multiedit',
              arguments: {
                view_path: viewPath,
                edits: [
                  { old_string: name, new_string: '下一步' },
                  { old_string: '此处不存在', new_string: '不会写回' },
                ],
              },
            })
            const failure: CallToolResult = CallToolResultSchema.parse(result)
            assert.deepEqual(failure.content, [
              {
                type: 'text',
                text: '整次编辑未写入。第 2 项未找到原文。请重新读取目标并复制待替换片段。',
              },
            ])
            this.rejected = failure.isError === true
            this.after = await readFile(canvasFullPath)
            this.afterView = (await RuntimeMcpSteps.view(host, viewPath)).text
          },
        )
      },
    )
    Then('MCP 编辑返回错误，源文件字节与视图原文保持原值', function (this: McpPatchWorld): void {
      assert.equal(this.rejected, true)
      assert.deepEqual(this.after, this.before)
      assert.equal(this.afterView, this.beforeView)
    })
    When(
      '在运行中的工程确认未发布视图缺失，再写入独立 Canvas 并等待派生文件',
      { timeout: 15_000 },
      async function (this: PublishedCanvasWorld): Promise<void> {
        this.name = await RuntimeMcpSteps.session(
          async (
            _client: Client,
            workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<string> => {
            const viewRelativePath: string = 'views/new.tsx'
            const derivedRelativePath: string = 'temp/quillkit/' + viewRelativePath
            await assert.rejects(RuntimeMcpSteps.view(host, viewRelativePath), {
              message: '找不到视图：' + derivedRelativePath,
            })
            await using watcher: ProjectWatcher = await ProjectWatcher.make(workspaceFullPath)
            await writeFile(join(workspaceFullPath, 'new.canvas.guid'), 'a'.repeat(32))
            await writeFile(
              join(workspaceFullPath, 'new.canvas'),
              CanvasConverter.toBinary(CanvasTsx.read('<Canvas name="新建布局" />')),
            )
            const signal: AbortSignal = AbortSignal.timeout(10_000)
            let changes: ProjectFileChanges
            do {
              changes = await watcher.take(signal)
            } while (!changes.changedRelativePaths.includes(derivedRelativePath))
            const view: McpView = await RuntimeMcpSteps.view(host, viewRelativePath)
            return CanvasTsx.read(view.text).name
          },
          ViewMode.Files,
        )
      },
    )
    Then('视图正文显示布局名 {string}', function (this: PublishedCanvasWorld, name: string): void {
      assert.equal(this.name, name)
    })
    When(
      '在首次宿主读取内存视图前通过 MCP 修改已有 Canvas',
      { timeout: 15_000 },
      async function (this: PublishedCanvasWorld): Promise<void> {
        this.name = await RuntimeMcpSteps.session(
          async (
            client: Client,
            _workspaceFullPath: string,
            _endpoint: URL,
            host: Host,
          ): Promise<string> => {
            await RuntimeMcpSteps.patch(client, 'views/existing.tsx', '原布局', '修改后')
            const view: McpView = await RuntimeMcpSteps.view(host, 'views/existing.tsx')
            return CanvasTsx.read(view.text).name
          },
          ViewMode.Memory,
          Option.some(async (workspaceFullPath: string): Promise<void> => {
            await writeFile(
              join(workspaceFullPath, 'existing.canvas'),
              CanvasConverter.toBinary(CanvasTsx.read('<Canvas name="原布局" />')),
            )
            await writeFile(join(workspaceFullPath, 'existing.canvas.guid'), 'a'.repeat(32))
          }),
        )
      },
    )
    When(
      '通过 MCP 读取两个使用同一字体的超高字号布局的警告并重复读取十次',
      { timeout: 15_000 },
      async function (this: CanvasLintWorld): Promise<void> {
        const text: string =
          '<Canvas name="文字"><UILabel name="标题" size={[120,8,0]} text="文字" fontSize={24} boolBestFit={false} /></Canvas>'
        const font: FixtureCanvasFont = {
          name: 'ToolkitAlibabaPuHuiTiMedium',
          revision: 'bdd',
          bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
        }
        this.diagnostics = await RuntimeMcpSteps.session(
          async (client: Client): Promise<CanvasLintWorld['diagnostics']> => {
            const result: CallToolResult = CallToolResultSchema.parse(
              await client.callTool({ name: 'read_lint', arguments: { severity: 'warning' } }),
            )
            assert.notEqual(result.isError, true, JSON.stringify(result.content))
            for (let index: number = 0; index < 10; index += 1) {
              const repeated: CallToolResult = CallToolResultSchema.parse(
                await client.callTool({ name: 'read_lint', arguments: { severity: 'warning' } }),
              )
              assert.deepEqual(repeated.structuredContent, result.structuredContent)
            }
            return z
              .object({
                diagnostics: z.array(
                  z.object({ ruleId: z.string(), sourceRelativePath: z.string() }),
                ),
              })
              .parse(result.structuredContent).diagnostics
          },
          ViewMode.Memory,
          Option.some(async (workspaceFullPath: string): Promise<void> => {
            const bytes: Uint8Array = CanvasConverter.toBinary(CanvasTsx.read(text))
            for (const name of ['a', 'b']) {
              await writeFile(join(workspaceFullPath, name + '.canvas'), bytes)
              await writeFile(join(workspaceFullPath, name + '.canvas.guid'), name.repeat(32))
            }
          }),
          [font],
        )
      },
    )
    Then(
      '字号警告分别定位到 {string} 和 {string}',
      function (this: CanvasLintWorld, first: string, second: string): void {
        assert.deepEqual(
          this.diagnostics,
          [first, second].map((sourceRelativePath: string): object => ({
            ruleId: 'LINT-CANVAS-TEXT-INVISIBLE',
            sourceRelativePath,
          })),
        )
      },
    )
    When(
      '以含下列 BeScript 的工程启动 Host 并通过 MCP 读取编译错误及单条分页',
      { timeout: 15_000 },
      async function (this: McpDiagnosticsWorld, source: string): Promise<void> {
        await RuntimeMcpSteps.session(
          async (client: Client): Promise<void> => {
            this.complete = await RuntimeMcpSteps.compiler(client, 1, 100)
            const offset: number = this.complete.diagnostics.findIndex(
              (issue: McpDiagnosticPosition): boolean =>
                Option.contains(issue.sourceRelativePath, 'temp/quillkit/views/arena.map.ts'),
            )
            assert.ok(offset >= 0, JSON.stringify(this.complete))
            this.page = await RuntimeMcpSteps.compiler(client, offset + 1, 1)
          },
          ViewMode.Memory,
          Option.some((workspaceFullPath: string): Promise<void> =>
            RuntimeMcpSteps.gameFixture(workspaceFullPath, [['Start', source]], []),
          ),
        )
      },
    )
    Then(
      '单条分页保留载体视图的编译诊断码 {string} 和位置 {int} 行 {int} 列',
      function (this: McpDiagnosticsWorld, code: string, line: number, column: number): void {
        assert.equal(this.complete.status, 'checked')
        assert.deepEqual(this.page, {
          status: 'checked',
          total: this.complete.total,
          diagnostics: [
            {
              code,
              sourceRelativePath: Option.some('temp/quillkit/views/arena.map.ts'),
              line: Option.some(line),
              column: Option.some(column),
            },
          ],
        })
      },
    )
  }

  private static globalState(mode: ViewMode): Promise<readonly GameStateAssertion[]> {
    const testRelativePath: string = 'temp/quillkit/tests/globals.ts'
    const source: string = [
      'export default { view: "views/arena.map_/1.ts", method: "UpdateState", inputs: [2.5],',
      '  initialGlobals: { score: 4, original: { ref: "menu" }, alias: { ref: "previous" }, other: { ref: "other" }, total: 9223372036854775807n },',
      '  expectedGlobals: { score: 6.5, ready: true, title: "open", total: 9223372036854775807n, alias: { ref: "menu" }, other: { ref: "other" }, vacant: null },',
      '}',
    ].join('\n')
    return RuntimeMcpSteps.session(
      async (
        client: Client,
        _workspaceFullPath: string,
        _endpoint: URL,
        host: Host,
      ): Promise<readonly GameStateAssertion[]> => {
        const first: readonly GameStateAssertion[] = await RuntimeMcpSteps.repeatedGlobalResult(
          client,
          testRelativePath,
        )

        await RuntimeMcpSteps.assertGlobalFailure(
          client,
          host,
          testRelativePath,
          source.replace('alias: { ref: "menu" }', 'alias: { ref: "previous" }'),
          {
            name: 'alias',
            type: 'BeUIRect',
            expected: '{"ref":"previous"}',
            actual: '{"ref":"menu"}',
            passed: false,
          },
        )
        await RuntimeMcpSteps.saveTest(
          host,
          testRelativePath,
          source.replace('score: 4', 'score: true'),
        )
        const invalid: CallToolResult = await RuntimeMcpSteps.runGameTest(client, testRelativePath)
        assert.equal(invalid.isError, true)
        assert.deepEqual(invalid.content, [
          {
            type: 'text',
            text: testRelativePath + ':2 全局变量 score 需要 BeFloat 初值或期望值',
          },
        ])
        return first
      },
      mode,
      Option.some(async (workspaceFullPath: string): Promise<void> => {
        const variables: readonly (readonly [string, string])[] = [
          ['score', 'Float'],
          ['ready', 'Bool'],
          ['title', 'String'],
          ['total', 'Long'],
          ['original', 'UIRect'],
          ['alias', 'UIRect'],
          ['other', 'UIRect'],
          ['vacant', 'UIRect'],
        ]
        await RuntimeMcpSteps.gameFixture(
          workspaceFullPath,
          [
            [
              'UpdateState',
              [
                'begincodeV2',
                'name:UpdateState',
                'params:Float delta',
                'lines:',
                'Float score=fun float.add(var score:var delta)',
                'Bool ready=fun create.bool(Bool 1)',
                'String title=fun create.string(String open)',
                'UIRect alias=varf UIRect.original.ref()',
                'endcode',
              ].join('\n'),
            ],
          ],
          [
            [
              'arena.map_/1/vars.json',
              JSON.stringify(
                variables.map(([name, type]: readonly [string, string]): FixtureGlobalVariable => ({
                  name,
                  type,
                })),
              ),
            ],
            [testRelativePath, source],
          ],
        )
      }),
    )
  }

  private static extendedGlobalState(mode: ViewMode): Promise<readonly GameStateAssertion[]> {
    const testRelativePath: string = 'temp/quillkit/tests/extended-globals.ts'
    const source: string = `export default { view: "views/arena.map_/1.ts", method: "UpdateValues", inputs: [],
  initialGlobals: { tint: [255, 0, 0, 255], clock: "2026-12-31T23:59:59Z", items: [2],
    lookup: { old: 5 }, record: { label: "old", nested: { type: "BeList", value: [7] } },
    label: { ref: "menu", active: true, text: "old" }, alias: { ref: "menu" },
    owner: { ref: "ship" }, button: { ref: "submit", enabled: true },
    input: { ref: "name", text: "before" }, cleared: [32], emptyDict: { present: 3 } },
  expectedGlobals: { tint: [255, 0, 255, 0], tintCopy: [0, 255, 255, 255],
    hsv: [0.8333333134651184, 1, 1], hex: "FF00FF00", rgb: [1, 0, 1],
    blendedHex: "8080FF80", colorEqual: false, sameColor: true, clock: "2027-01-01T00:00:01Z",
    items: [2, 1, 7, { type: "BeMech", value: { ref: "ship" } }], lookup: { added: 2 },
    record: { label: "new", nested: { type: "BeList", value: [7] } },
    label: { ref: "menu", active: false, text: "new", color: [255, 0, 255, 0] },
    alias: { ref: "menu", text: "new" }, owner: { ref: "ship" },
    visible: false, red: 1, green: 0, blue: 1, alpha: 0, elapsed: 2,
    count: 4, hasLabel: true, missing: 0, cleared: [], emptyDict: {},
    button: { ref: "submit", enabled: false, text: "new" },
    input: { ref: "name", text: "new" }, inputText: "new", vacantExists: false,
    mixed: [true, "new", { type: "BeBytes", value: [6, 7, 8] }],
    and2: true, and3: true, and4: true, and5: true, and6: false,
    or2: false, or3: false, or4: false, or5: false, or6: true,
    notValue: true, equalValue: true, xorValue: true,
    blobLength: 12n, firstByte: 1n, skippedOffset: 5n, endOffset: 12n, reloadedOffset: 12n,
    remaining: [6, 7, 8], decodedBytes: [6, 7, 8], decodedBool: true, decodedFloat: 1.5,
    decodedLong: -2n, decodedString: "字", decodedVector: [1, -2, 0.5],
    decodedColor: [255, 0, 255, 0], decodedDate: "0001-01-01T00:00:00Z",
    marker: 255n, terminator: 0n },
  initialFiles: { "seed.bin": [1, 0, 0, 128, 63, 3, 0, 0, 0, 6, 7, 8], "saved.bin": [3] },
  expectedFiles: {
    "seed.bin": [1, 0, 0, 128, 63, 3, 0, 0, 0, 6, 7, 8],
    "saved.bin": [1, 0, 0, 192, 63, 254, 255, 255, 255, 255, 255, 255, 255,
      3, 229, 173, 151, 0, 0, 128, 63, 0, 0, 0, 192, 0, 0, 0, 63,
      0, 0, 128, 63, 0, 0, 0, 0, 0, 0, 128, 63, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 64, 3, 0, 0, 0, 6, 7, 8, 255, 0],
  },
}`
    return RuntimeMcpSteps.session(
      async (
        client: Client,
        _workspaceFullPath: string,
        _endpoint: URL,
        host: Host,
      ): Promise<readonly GameStateAssertion[]> => {
        RuntimeMcpSteps.gameTestCoverage(
          await RuntimeMcpSteps.view(host, 'bescript_reference/sdk.ts'),
        )
        const assertions: readonly GameStateAssertion[] =
          await RuntimeMcpSteps.repeatedGlobalResult(client, testRelativePath, true)
        const fileSource: string = source.replace(
          'expectedFiles: {\n    "seed.bin": [1, 0, 0, 128, 63, 3, 0, 0, 0, 6, 7, 8]',
          'expectedFiles: {\n    "seed.bin": [3]',
        )
        await RuntimeMcpSteps.assertFileFailure(client, host, testRelativePath, fileSource, {
          name: 'seed.bin',
          expected: '[3]',
          actual: '[1,0,0,128,63,3,0,0,0,6,7,8]',
          passed: false,
        })
        await RuntimeMcpSteps.assertGlobalFailure(
          client,
          host,
          testRelativePath,
          source.replace('items: [2, 1, 7,', 'items: [1, 2, 7,'),
          {
            name: 'items',
            type: 'BeList',
            expected: '[1,2,7,{"ref":"ship"}]',
            actual: '[2,1,7,{"ref":"ship"}]',
            passed: false,
          },
        )
        await RuntimeMcpSteps.gameTestFailures(
          client,
          host,

          testRelativePath,
          source,
        )
        return assertions
      },
      mode,
      Option.some((workspaceFullPath: string): Promise<void> =>
        RuntimeMcpSteps.extendedGlobalFixture(workspaceFullPath, testRelativePath, source),
      ),
    )
  }

  private static extendedGlobalFixture(
    workspaceFullPath: string,
    testRelativePath: string,
    source: string,
  ): Promise<void> {
    const variables: readonly FixtureGlobalVariable[] = Object.entries({
      Color: ['tint', 'tintCopy', 'decodedColor'],
      Vector3: ['hsv', 'rgb', 'decodedVector'],
      Bytes: ['blob', 'remaining', 'decodedBytes'],
      Datetime: ['clock', 'decodedDate'],
      List: ['items', 'cleared', 'mixed'],
      Dict: ['lookup', 'emptyDict'],
      Struct: ['record'],
      UILabel: ['label', 'alias'],
      Mech: ['owner'],
      Bool: [
        'visible',
        'hasLabel',
        'vacantExists',
        'colorEqual',
        'sameColor',
        'and2',
        'and3',
        'and4',
        'and5',
        'and6',
        'or2',
        'or3',
        'or4',
        'or5',
        'or6',
        'notValue',
        'equalValue',
        'xorValue',
        'decodedBool',
      ],
      Float: ['red', 'green', 'blue', 'alpha', 'elapsed', 'count', 'missing', 'decodedFloat'],
      Long: [
        'blobLength',
        'firstByte',
        'skippedOffset',
        'endOffset',
        'reloadedOffset',
        'marker',
        'terminator',
        'decodedLong',
      ],
      UIButton: ['button'],
      UIInput: ['input'],
      String: ['inputText', 'hex', 'blendedHex', 'decodedString'],
      UIRect: ['vacant'],
    }).flatMap(([type, names]: [string, string[]]): FixtureGlobalVariable[] =>
      names.map((name: string): FixtureGlobalVariable => ({ name, type })),
    )
    const script: string = `begincodeV2
name:UpdateValues
lines:
Color tintCopy=varf Color.tint.copy()
varf Color.tint.setR(Float 1)
varf Color.tint.setG(Float 0)
varf Color.tint.setB(Float 1)
varf Color.tint.setA(Float 0)
Float red=varf Color.tint.r()
Float green=varf Color.tint.g()
Float blue=varf Color.tint.b()
Float alpha=varf Color.tint.a()
Vector3 hsv=varf Color.tint.toHSV()
varf Color.tintCopy.fromHSV(Vector3 0.5,1,1)
String hex=varf Color.tint.toHex()
Vector3 rgb=varf Color.tint.toVec()
Color blended=varf Color.tint.lerp(var tintCopy:Float 0.5)
String blendedHex=varf Color.blended.toHex()
Bool colorEqual=varf Color.tint.equal(var tintCopy)
Color copy=varf Color.tint.copy()
Bool sameColor=varf Color.tint.equal(var copy)
Datetime originalClock=varf Datetime.clock.copy()
Datetime clock=varf Datetime.clock.addSecInt(Long 2:Long 0)
Float elapsed=varf Datetime.originalClock.delta(var clock)
Float day=varf Datetime.clock.day()
varf List.items.add(var day)
Float first=varf List.items.readFloat(Float 0)
varf Dict.lookup.insert(String added:var first)
varf Dict.lookup.remove(String old)
Float added=varf Dict.lookup.readFloat(String added:Bool 1)
varf List.items.replace(Float 0:var added)
String nextTitle=fun create.string(String new)
varf Struct.record.set(String label:var nextTitle)
String title=varf Struct.record.getString(String label:Bool 1)
List nested=varf Struct.record.getList(String nested:Bool 1)
Float member=varf List.nested.readFloat(Float 0)
varf List.items.add(var member)
varf UILabel.alias.active(Bool 0)
varf UILabel.alias.text(var title)
varf UILabel.alias.setColor(var tint)
Bool visible=varf UILabel.label.isActive()
varf List.items.add(var owner)
Float count=varf List.items.count()
Bool hasLabel=varf Struct.record.contains(String label)
Float missing=varf Dict.lookup.readFloat(String missing:Bool 0)
varf List.cleared.clear()
varf Dict.emptyDict.clear()
varf UIButton.button.enabelButton(Bool 0)
varf UIButton.button.text(var title)
varf UIInput.input.setText(var title)
String inputText=varf UIInput.input.getText()
Bool vacantExists=varf UIRect.vacant.exist()
varf Bytes.blob.fromFile(String seed.bin)
Long blobLength=varf Bytes.blob.len()
Long firstByte=varf Bytes.blob.readByte()
varf Bytes.blob.setReadOffset(Long 1)
varf Bytes.blob.skipRead(Long 1)
Long skippedOffset=varf Bytes.blob.readOffset()
Bytes remaining=varf Bytes.blob.readBytes()
Long endOffset=varf Bytes.blob.readOffset()
varf Bytes.blob.fromFile(String seed.bin)
Long reloadedOffset=varf Bytes.blob.readOffset()
varf Bytes.blob.toFile(String seed.bin:Bool 0)
Bool madeBool=fun create.bool(Bool 1)
Bool and2=fun bool.and(Bool 1:Bool 1)
Bool and3=fun bool.and1(Bool 1:Bool 1:Bool 1)
Bool and4=fun bool.and2(Bool 1:Bool 1:Bool 1:Bool 1)
Bool and5=fun bool.and3(Bool 1:Bool 1:Bool 1:Bool 1:Bool 1)
Bool and6=fun bool.and4(var madeBool:Bool 1:Bool 1:Bool 1:Bool 1:Bool 0)
Bool or2=fun bool.or(Bool 0:Bool 0)
Bool or3=fun bool.or1(Bool 0:Bool 0:Bool 0)
Bool or4=fun bool.or2(Bool 0:Bool 0:Bool 0:Bool 0)
Bool or5=fun bool.or3(Bool 0:Bool 0:Bool 0:Bool 0:Bool 0)
Bool or6=fun bool.or4(Bool 0:Bool 0:Bool 0:Bool 0:Bool 0:var madeBool)
Bool notValue=fun bool.not(var and6)
Bool equalValue=fun bool.equal(var notValue:var madeBool)
Bool xorValue=fun bool.xor(var equalValue:var and6)
List mixed=fun create.list3(var madeBool:var title:var remaining)
Bytes output=fun create.bytes(Bytes )
varf Bytes.output.writeBool(var madeBool)
varf Bytes.output.writeFloat(Float 1.5)
varf Bytes.output.writeLong(Long -2)
varf Bytes.output.writeString(String 字)
varf Bytes.output.writeVector(Vector3 1,-2,0.5)
varf Bytes.output.writeColor(var tint)
varf Bytes.output.writeDatetime(Datetime 0)
varf Bytes.output.writeBytes(var remaining)
varf Bytes.output.writeByte(Long 255)
varf Bytes.output.toFile(String saved.bin:Bool 1)
varf Bytes.output.writeByte(Long 0)
varf Bytes.output.toFile(String saved.bin:Bool 1)
Bool decodedBool=varf Bytes.output.readBool()
Float decodedFloat=varf Bytes.output.readFloat()
Long decodedLong=varf Bytes.output.readLong()
String decodedString=varf Bytes.output.readString()
Vector3 decodedVector=varf Bytes.output.readVector()
Color decodedColor=varf Bytes.output.readColor()
Datetime decodedDate=varf Bytes.output.readDatetime()
Bytes decodedBytes=varf Bytes.output.readBytes()
Long marker=varf Bytes.output.readByte()
Long terminator=varf Bytes.output.readByte()
endcode`
    return RuntimeMcpSteps.gameFixture(
      workspaceFullPath,
      [
        ['UpdateValues', script],
        ...RuntimeMcpSteps.gameTestBoundaries.map(
          (boundary: GameTestBoundary): readonly [string, string] => [
            boundary.method,
            ['begincodeV2', 'name:' + boundary.method, 'lines:', boundary.call, 'endcode'].join(
              '\n',
            ),
          ],
        ),
      ],
      [
        ['arena.map_/1/vars.json', JSON.stringify(variables)],
        [testRelativePath, source],
      ],
    )
  }

  // jscpd:ignore-start — 每条边界分别给出原生调用、SDK 投影和错误断言。
  private static readonly gameTestBoundaries: readonly GameTestBoundary[] = (
    [
      ['InvalidColor', 'varf Color.tint.setA(Float 1.5)', '.setA(', 'Color 通道必须在 0 到 1 之间'],
      [
        'InvalidHSV',
        'varf Color.tintCopy.fromHSV(Vector3 1.1,1,1)',
        '.fromHSV(',
        'Color.fromHSV 参数范围无效',
      ],
      [
        'InvalidByte',
        'varf Bytes.blob.writeByte(Long 256)',
        '.writeByte(',
        'Bytes 单字节必须在 0 到 255 之间',
      ],
      [
        'InvalidBytesOffset',
        'varf Bytes.blob.fromFile(String seed.bin)\nvarf Bytes.blob.setReadOffset(Long 12)',
        '.setReadOffset(',
        'Bytes 读指针超出范围',
      ],
      [
        'InvalidSkipRead',
        'varf Bytes.blob.fromFile(String seed.bin)\nvarf Bytes.blob.skipRead(Long 0)',
        '.skipRead(',
        'Bytes 跳过位置超出范围',
      ],
      [
        'MissingFile',
        'varf Bytes.blob.fromFile(String missing.bin)',
        '.fromFile(',
        '模拟文件不存在: missing.bin',
      ],
      [
        'ReadPastEnd',
        'Float count=varf Bytes.blob.readFloat()',
        '.read<',
        'Bytes 读取位置超出范围',
      ],
      [
        'InvalidDate',
        'varf Datetime.clock.set(Float 2026:Float 2:Float 29:Float 0:Float 0:Float 0)',
        '.set(',
        'Datetime 的日期或时间无效',
      ],
      [
        'MissingIndex',
        'Float count=varf List.items.readFloat(Float -1)',
        '.read<',
        'List 下标超出范围: -1',
      ],
      [
        'MissingKey',
        'Float count=varf Dict.lookup.readFloat(String missing:Bool 1)',
        '.read<',
        '容器中没有该成员: missing',
      ],
      [
        'BindMember',
        'String bound=varf Struct.record.getString(String label:Bool 0)',
        '.get<',
        'Struct.get 仅支持复制成员',
      ],
      [
        'InvalidSort',
        'Bool first=fun create.bool(Bool 1)\nBool second=fun create.bool(Bool 0)\nList sorted=fun create.list2(var first:var second)\nvarf List.sorted.sort(Bool 1)',
        '.sort(',
        'List 排序不支持类型: BeBool',
      ],
    ] satisfies readonly (readonly [string, string, string, string])[]
  ).map(
    ([method, call, projection, message]: readonly [
      string,
      string,
      string,
      string,
    ]): GameTestBoundary => ({ method, call, projection, message }),
  )
  // jscpd:ignore-end

  private static async gameTestFailures(
    client: Client,
    host: Host,

    testRelativePath: string,
    source: string,
  ): Promise<void> {
    const view: McpView = await RuntimeMcpSteps.view(host, 'views/arena.map_/1.ts')
    for (const boundary of RuntimeMcpSteps.gameTestBoundaries) {
      await RuntimeMcpSteps.saveTest(
        host,
        testRelativePath,
        source.replace('method: "UpdateValues"', 'method: "' + boundary.method + '"'),
      )
      const result: CallToolResult = await RuntimeMcpSteps.runGameTest(client, testRelativePath)
      assert.equal(result.isError, true)
      const [{ text }]: z.output<typeof RuntimeMcpSteps.failure> = RuntimeMcpSteps.failure.parse(
        result.content,
      )
      assert.ok(text.includes(boundary.message), text)
      const lines: readonly string[] = view.text.split('\n')
      assert.ok(
        lines.some(
          (sourceLine: string, index: number): boolean =>
            sourceLine.includes(boundary.projection) &&
            text.startsWith(`temp/quillkit/views/arena.map_/1.ts:${String(index + 1)} `),
        ),
        text,
      )
    }
  }

  private static gameTestCoverage(sdk: McpView): void {
    const source: ts.SourceFile = TsSyntax.parse(sdk.text)
    const types: Set<string> = new Set(
      (
        'BeBool BeBytes BeCanvas BeColor BeCurve BeDatetime BeDevice BeDict BeFloat BeIcon ' +
        'BeList BeLong BeMech BeMesh BeNumber BePlayer BeString BeStruct BeUI BeUIAvatar ' +
        'BeUIButton BeUICircle BeUIInput BeUILabel BeUILine BeUIRawImage BeUIRect BeUISpine BeVector3 BeAny'
      ).split(' '),
    )
    const declaredTypes: Set<string> = new Set()
    const coverage: Map<string, string> = new Map()
    const inspect: (node: ts.Node, qualifiedName: string, expected: boolean) => void = (
      node: ts.Node,
      qualifiedName: string,
      expected: boolean,
    ): void => {
      const tags: readonly ts.JSDocTag[] = ts
        .getJSDocTags(node)
        .filter(
          (tag: ts.JSDocTag): boolean =>
            tag.parent.parent === node && tag.tagName.text === 'mockSupport',
        )
      const position: ts.LineAndCharacter = source.getLineAndCharacterOfPosition(
        node.getStart(source),
      )
      const location: string = qualifiedName + '（sdk.ts:' + String(position.line + 1) + '）'
      assert.equal(tags.length, Number(expected), location)
      if (!expected) return
      const tag: ts.JSDocTag = Option.getOrThrow(Option.fromUndefinedOr(tags[0]))
      const value: string = z.string().parse(tag.comment)
      assert.ok(
        value === '完全支持' ||
          value === '不支持' ||
          ['完全支持 — ', '部分支持 — ', '不支持 — '].some(
            (prefix: string): boolean => value.startsWith(prefix) && value.length > prefix.length,
          ),
        location,
      )
      coverage.set(qualifiedName, value)
    }
    const visit: (node: ts.Node, scope: string) => void = (node: ts.Node, scope: string): void => {
      let name: string = scope + '辅助声明'
      let childScope: string = scope
      let expected: boolean = false
      if (ts.isModuleDeclaration(node) || ts.isPropertyDeclaration(node)) {
        name = scope + node.name.getText(source)
        childScope = name + '.'
      } else if (
        ts.isClassDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node)
      ) {
        name = scope + Option.getOrThrow(Option.fromUndefinedOr(node.name)).text
        childScope = name + '.'
        expected =
          (ts.isClassDeclaration(node) || ts.isTypeAliasDeclaration(node)) && types.has(name)
        if (expected) declaredTypes.add(name)
      } else if (ts.isMethodDeclaration(node) || ts.isMethodSignature(node)) {
        const member: string = node.name.getText(source)
        name = scope + member
        expected =
          (types.has(scope.slice(0, -1)) && member !== 'GlobalVarInitialize') ||
          scope.startsWith('DeviceActions') ||
          scope === 'ICollidable.'
      } else if (ts.isFunctionDeclaration(node)) {
        name = scope + Option.getOrThrow(Option.fromUndefinedOr(node.name)).text
        expected = scope.startsWith('G.') || name === 'delay'
      }
      inspect(node, name, expected)
      ts.forEachChild(node, (child: ts.Node): void => {
        visit(child, childScope)
      })
    }
    visit(source, '')
    assert.deepEqual(declaredTypes, types)
    assert.ok(
      [...coverage].some(
        ([name, value]: [string, string]): boolean =>
          name.startsWith('DeviceActionsDevice.') && value === '不支持',
      ),
    )
    assert.ok(
      [...coverage].some(
        ([name, value]: [string, string]): boolean =>
          name.startsWith('ICollidable.') && value === '不支持',
      ),
    )
    // jscpd:ignore-start — 每个完全支持声明都由下方实际行为场景覆盖。
    const examples: Readonly<Record<string, string>> = {
      BeList: '完全支持 — 有序成员增删改查、排序、克隆和序列化',
      'BeList.clear': '完全支持',
      'BeList.clone': '完全支持',
      'BeStruct.get': '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      BeMech: '部分支持 — 仅保留带类型的引用身份或 null',
      'BeUI.exist': '部分支持 — 查询控件是否绑定',
      BeUICircle: '不支持',
      'G.float.add': '完全支持',
      'G.float.perlinNoise': '不支持',
      'G.float.triangle.sin': '完全支持',
      delay: '不支持 — 离线模拟不执行跨帧等待',
      'G.create.bool': '完全支持',
      'G.create.bytes': '完全支持',
      'G.create.listN': '完全支持',
      'G.bool.and': '完全支持',
      'G.bool.or': '完全支持',
      'G.bool.not': '完全支持',
      'G.bool.equal': '完全支持',
      'G.bool.xor': '完全支持',
      BeAny: '完全支持',
      BeBool: '完全支持',
      BeBytes: '完全支持 — 字节数组及读写指针状态',
      BeColor: '完全支持 — RGBA 值、HSV、十六进制和向量转换',
      'BeBytes.fromFile': '完全支持',
      'BeBytes.len': '完全支持',
      'BeBytes.read': '完全支持',
      'BeBytes.readByte': '完全支持',
      'BeBytes.readOffset': '完全支持',
      'BeBytes.setReadOffset': '完全支持',
      'BeBytes.skipRead': '完全支持',
      'BeBytes.toFile': '完全支持',
      'BeBytes.write': '完全支持',
      'BeBytes.writeByte': '完全支持',
      'BeColor.equal': '完全支持',
      'BeColor.r': '完全支持',
      'BeColor.g': '完全支持',
      'BeColor.b': '完全支持',
      'BeColor.a': '完全支持',
      'BeColor.setR': '完全支持',
      'BeColor.setG': '完全支持',
      'BeColor.setB': '完全支持',
      'BeColor.setA': '完全支持',
      'BeColor.copy': '完全支持',
      'BeColor.fromHSV': '完全支持',
      'BeColor.lerp': '完全支持',
      'BeColor.toHSV': '完全支持',
      'BeColor.toHex': '完全支持',
      'BeColor.toVec': '完全支持',
    }
    for (const [name, expected] of Object.entries(examples)) {
      assert.equal(coverage.get(name), expected, name)
    }
    // jscpd:ignore-end
  }

  private static readonly globalAssertions: z.ZodType<readonly GameStateAssertion[]> = z.array(
    z.object({
      name: z.string(),
      type: z.string(),
      expected: z.string(),
      actual: z.string(),
      passed: z.boolean(),
    }),
  )

  private static readonly fileAssertions: z.ZodType<readonly GameFileAssertion[]> = z.array(
    z.object({
      name: z.string(),
      expected: z.string(),
      actual: z.string(),
      passed: z.boolean(),
    }),
  )

  // jscpd:ignore-start — 分别验证全局状态与文件内容的断言结果。
  private static async assertGlobalFailure(
    client: Client,
    host: Host,
    testRelativePath: string,
    source: string,
    expected: GameStateAssertion,
  ): Promise<void> {
    const result: CallToolResult = await RuntimeMcpSteps.failedGameTest(
      client,
      host,
      testRelativePath,
      source,
    )
    const failures: readonly GameStateAssertion[] = RuntimeMcpSteps.globalAssertions
      .parse(result.structuredContent?.globals)
      .filter((assertion: GameStateAssertion): boolean => !assertion.passed)
    assert.deepEqual(failures, [expected])
  }

  private static async assertFileFailure(
    client: Client,
    host: Host,
    testRelativePath: string,
    source: string,
    expected: GameFileAssertion,
  ): Promise<void> {
    const result: CallToolResult = await RuntimeMcpSteps.failedGameTest(
      client,
      host,
      testRelativePath,
      source,
    )
    const failures: readonly GameFileAssertion[] = RuntimeMcpSteps.fileAssertions
      .parse(result.structuredContent?.files)
      .filter((assertion: GameFileAssertion): boolean => !assertion.passed)
    assert.deepEqual(failures, [expected])
  }

  private static async failedGameTest(
    client: Client,
    host: Host,
    testRelativePath: string,
    source: string,
  ): Promise<CallToolResult> {
    await RuntimeMcpSteps.saveTest(host, testRelativePath, source)
    const result: CallToolResult = await RuntimeMcpSteps.runGameTest(client, testRelativePath)
    assert.equal(result.structuredContent?.passed, false, JSON.stringify(result.content))
    return result
  }
  // jscpd:ignore-end

  private static async repeatedGlobalResult(
    client: Client,
    testRelativePath: string,
    checksFiles: boolean = false,
  ): Promise<readonly GameStateAssertion[]> {
    const passed: CallToolResult = await RuntimeMcpSteps.runGameTest(client, testRelativePath)
    assert.notEqual(passed.isError, true, JSON.stringify(passed.content))
    assert.equal(passed.structuredContent?.passed, true, JSON.stringify(passed.structuredContent))
    if (checksFiles) {
      const files: readonly GameFileAssertion[] = RuntimeMcpSteps.fileAssertions.parse(
        passed.structuredContent.files,
      )
      assert.deepEqual(
        files.map((assertion: GameFileAssertion): string => assertion.name),
        ['seed.bin', 'saved.bin'],
      )
      assert.ok(files.every((assertion: GameFileAssertion): boolean => assertion.passed))
      const writes: readonly GameTestFileWrite[] = z
        .array(Host.gameTestFileWriteSchema)
        .parse(passed.structuredContent.file_writes)
      assert.deepEqual(
        writes.map((write: GameTestFileWrite): readonly [string, boolean] => [
          write.name,
          write.compressed,
        ]),
        [
          ['seed.bin', false],
          ['saved.bin', true],
          ['saved.bin', true],
        ],
      )
      const initialWrite: GameTestFileWrite = Option.getOrThrow(Option.fromUndefinedOr(writes[1]))
      const appendedWrite: GameTestFileWrite = Option.getOrThrow(Option.fromUndefinedOr(writes[2]))
      assert.deepEqual(initialWrite.bytes, appendedWrite.bytes.slice(0, -1))
      assert.equal(appendedWrite.bytes.at(-1), 0)
      assert.equal(appendedWrite.bytes.length, 62)
    }
    const repeated: CallToolResult = await RuntimeMcpSteps.runGameTest(client, testRelativePath)
    assert.deepEqual(repeated.structuredContent, passed.structuredContent)
    return RuntimeMcpSteps.globalAssertions.parse(passed.structuredContent.globals)
  }

  public static async gameFixture(
    workspaceFullPath: string,
    scripts: readonly (readonly [string, string])[],
    files: readonly (readonly [string, string])[],
  ): Promise<void> {
    await mkdir(join(workspaceFullPath, 'temp/quillkit/tests'), { recursive: true })
    await mkdir(join(workspaceFullPath, 'arena.map_/1/scripts'), { recursive: true })
    await writeFile(
      join(workspaceFullPath, 'arena.map'),
      await readFile('test/data/projects/颜色对对碰/test.map'),
    )
    const entries: readonly (readonly [string, string])[] = [
      ['arena.map.guid', 'a'.repeat(32)],
      ['arena.map_/map.json', 'version:1\nsetting:{}'],
      ['arena.map_/mech.json', 'list:["1-54"]'],
      ['arena.map_/1/device.json', 'type:54'],
      [
        'arena.map_/1/scripts/list.json',
        JSON.stringify(scripts.map(([name]: readonly [string, string]): string => name)),
      ],
      ...scripts.map(([name, content]: readonly [string, string]): readonly [string, string] => [
        'arena.map_/1/scripts/' + name + '.code',
        content,
      ]),
      ...files,
    ]
    for (const [relativePath, content] of entries)
      await writeFile(join(workspaceFullPath, relativePath), content)
  }

  public static async saveTest(
    host: Host,
    testRelativePath: string,
    source: string,
  ): Promise<void> {
    await host.patchGameTestSource(
      testRelativePath,
      (): Promise<string> => Promise.resolve(source),
      Option.some(source),
      new AbortController().signal,
      'patch_mech_view',
      Option.none(),
    )
  }
  public static async runGameTest(
    client: Client,
    testRelativePath: string,
  ): Promise<CallToolResult> {
    return CallToolResultSchema.parse(
      await client.callTool({
        name: 'run_game_tests',
        arguments: { test_path: testRelativePath },
      }),
    )
  }

  public static async session<Result>(
    exercise: (
      client: Client,
      workspaceFullPath: string,
      endpoint: URL,
      host: Host,
    ) => Promise<Result>,
    mode: ViewMode = ViewMode.Memory,
    prepare: Option.Option<(workspaceFullPath: string) => Promise<void>> = Option.none(),
    fonts: readonly FixtureCanvasFont[] = [],
  ): Promise<Result> {
    await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
      await RuntimeWorkspace.create('mcp')
    await writeFile(join(workspace.path, 'setting.json'), 'guid: mcp\nname: 工程\nmainMap: ""')
    if (Option.isSome(prepare)) await prepare.value(workspace.path)
    let hostDiagnostics: string = ''
    const host: Host = await Host.open(
      workspace.path,
      mode,
      pino(
        { level: 'error' },
        {
          write(message: string): void {
            hostDiagnostics += message
          },
        },
      ),
      Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
      Option.some({
        backend: (): ReturnType<typeof CanvasPreviewBackend.initialize> =>
          CanvasPreviewBackend.initialize(),
        fonts,
      }),
    )
    try {
      const binding: HttpMcp = await HttpMcp.listen(host, 0)
      const client: Client = new Client({ name: 'runtime-bdd', version: '1' })
      const transport: StreamableHTTPClientTransport = new StreamableHTTPClientTransport(
        binding.endpoint(),
      )
      const connection: Omit<StreamableHTTPClientTransport, 'sessionId'> = transport
      try {
        await client.connect(connection)
        const result: Result = await exercise(client, workspace.path, binding.endpoint(), host)
        await transport.terminateSession()
        return result
      } finally {
        await client.close()
        await binding.close()
      }
    } catch (error: unknown) {
      throw new Failure(
        'runtime-mcp-session',
        'MCP 行为用例失败',
        { hostDiagnostics },
        { cause: error },
      )
    } finally {
      await host.close()
    }
  }

  private static async createCanvas(client: Client, viewPath: string, name: string): Promise<void> {
    const source: string = `<Canvas name=${JSON.stringify(name)}></Canvas>`
    await RuntimeMcpSteps.patch(client, viewPath, '', source)
  }

  private static async patch(
    client: Client,
    viewRelativePath: string,
    oldText: string,
    newText: string,
  ): Promise<void> {
    const result: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
      name: 'patch_mech_view',
      arguments: { view_path: viewRelativePath, old_string: oldText, new_string: newText },
    })
    assert.notEqual(result.isError, true, JSON.stringify(result.content))
    const output: z.ZodType<McpWriteResult> = z.object({
      changed_relative_paths: z.array(z.string()).min(1),
    })
    output.parse(result.structuredContent)
  }

  private static async view(host: Host, viewRelativePath: string): Promise<McpView> {
    const { text }: Awaited<ReturnType<Host['readView']>> = await host.readView(
      'temp/quillkit/' + viewRelativePath,
      new AbortController().signal,
      Option.none(),
    )
    return { text }
  }

  private static async compiler(
    client: Client,
    start: number,
    limit: number,
  ): Promise<McpCompilerResult> {
    const result: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
      name: 'read_lint',
      arguments: { severity: 'error', start, limit },
    })
    assert.notEqual(result.isError, true, JSON.stringify(result.content))
    const position: z.ZodType<McpDiagnosticPosition> = z.object({
      code: z.string(),
      sourceRelativePath: z.string().optional().transform(Option.fromUndefinedOr),
      line: z.number().optional().transform(Option.fromUndefinedOr),
      column: z.number().optional().transform(Option.fromUndefinedOr),
    })
    const tsc: z.ZodType<McpCompilerResult> = z.object({
      status: z.string(),
      total: z.number(),
      diagnostics: z.array(position),
    })
    const output: z.ZodType<McpLintResult> = z.object({ tsc })
    return output.parse(result.structuredContent).tsc
  }
}
