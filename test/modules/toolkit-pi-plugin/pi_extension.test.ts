import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { beforeAll, expect, test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Option } from 'effect'
import ts from 'typescript'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {
  CallToolResultSchema,
  type CallToolResult,
  type ListToolsResult,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js'
import {
  createAgentSession,
  createMcpExtension,
  DefaultResourceLoader,
  SessionManager,
  SettingsManager,
  type AgentSession,
  type CreateAgentSessionResult,
  type ExtensionAPI,
  type ExtensionError,
  type Skill,
} from '@earendil-works/pi-coding-agent'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import {
  CarrierStructure,
  type CarrierStructureSources,
} from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierTs } from '../../../src/toolkit/project/CarrierTs.ts'
import { BescriptConverter } from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import type {
  CallArgument,
  CallSignature,
  LocalAstNode,
} from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { HostProcessRunner, PnpmLaunch } from '../../../tools/cli/runtime/HostProcess.ts'

interface BoundPi {
  readonly session: AgentSession
  readonly loader: DefaultResourceLoader
  readonly endpoints: readonly string[]
}
/** @anchor pi-host-bootstrap */
export class PiExtensionTest {
  private static packageFullPath: string

  private constructor() {}

  private static async start(
    workspaceFullPath: string,
    agentFullPath: string,
    onError: (event: ExtensionError) => void = (event: ExtensionError): never =>
      assert.fail(event.error),
  ): Promise<BoundPi> {
    const endpoints: string[] = []
    const settingsManager: SettingsManager = SettingsManager.inMemory()
    const loader: DefaultResourceLoader = new DefaultResourceLoader({
      cwd: workspaceFullPath,
      agentDir: agentFullPath,
      settingsManager,
      noSkills: true,
      noExtensions: true,
      additionalExtensionPaths: [PiExtensionTest.packageFullPath],
      extensionFactories: [
        createMcpExtension({ logPath: join(agentFullPath, 'mcp.log') }),
        (pi: ExtensionAPI): void => {
          pi.on('session_start', (): void => {
            for (const { config } of pi.getMcpServers()) {
              if ('url' in config) endpoints.push(config.url)
            }
          })
        },
      ],
    })
    await loader.reload()
    assert.deepEqual(loader.getExtensions().errors, [])
    const { session }: CreateAgentSessionResult = await createAgentSession({
      cwd: workspaceFullPath,
      agentDir: agentFullPath,
      resourceLoader: loader,
      settingsManager,
      sessionManager: SessionManager.inMemory(workspaceFullPath),
    })
    await session.bindExtensions({ onError })
    return { session, loader, endpoints }
  }

  private static async call(
    session: AgentSession,
    name: string,
    args: object,
    signal: AbortSignal = new AbortController().signal,
  ): Promise<string> {
    const tool: AgentSession['agent']['state']['tools'][number] = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        session.agent.state.tools.find(
          (candidate: AgentSession['agent']['state']['tools'][number]): boolean =>
            candidate.name === name,
        ),
      ),
      (): Error => new Error('Pi 工具未启用：' + name),
    )
    const result: Awaited<ReturnType<typeof tool.execute>> = await tool.execute(
      'pi-fixture',
      args,
      signal,
    )
    return result.content
      .map((block: Awaited<ReturnType<typeof tool.execute>>['content'][number]): string =>
        block.type === 'text' ? block.text : '',
      )
      .join('\n')
  }

  static {
    beforeAll(async (): Promise<() => Promise<void>> => {
      await mkdir('_build/tests', { recursive: true })
      const installFullPath: string = await mkdtemp(resolve('_build/tests/pi-install-'))
      try {
        const archiveFullPath: string = resolve('_build/integration/quillkit-pi.tgz')
        const entries: readonly string[] = execFileSync('tar', ['-tzf', archiveFullPath], {
          encoding: 'utf8',
          windowsHide: true,
        })
          .trim()
          .replaceAll('\r\n', '\n')
          .split('\n')
        assert.ok(entries.includes('package/src/pi_plugin/PiExtension.mjs'))
        assert.ok(entries.includes('package/src/pi_plugin/ComputeWorker.mjs'))
        assert.ok(
          entries.filter((entry: string): boolean => entry.endsWith('.mjs')).length <= 18,
          'Pi npm 包超过发行分块预算',
        )
        for (const entry of entries) {
          assert.ok(!entry.startsWith('package/node_modules/') && !entry.endsWith('.map'), entry)
          if (entry.startsWith('package/src/'))
            assert.ok(entry.startsWith('package/src/pi_plugin/') && entry.endsWith('.mjs'), entry)
        }
        await writeFile(
          join(installFullPath, 'package.json'),
          JSON.stringify({
            private: true,
            dependencies: {
              'quillkit-pi': 'file:' + archiveFullPath,
            },
          }),
        )
        const status: number = await HostProcessRunner.run(
          PnpmLaunch.forPlatform(process.platform, [
            'install',
            '--silent',
            '--ignore-workspace',
            '--prefer-offline',
            '--ignore-scripts',
            '--no-frozen-lockfile',
            '--config.auto-install-peers=false',
          ]),
          installFullPath,
        )
        assert.equal(status, 0, '正式 npm 包安装失败')
        PiExtensionTest.packageFullPath = join(installFullPath, 'node_modules/quillkit-pi')
        const manifest: unknown = JSON.parse(
          await readFile(join(PiExtensionTest.packageFullPath, 'package.json'), 'utf8'),
        )
        expect(manifest).toHaveProperty('name', 'quillkit-pi')
        expect(manifest).toHaveProperty(
          'repository.url',
          'git+https://github.com/Lysander972/QuillKit.git',
        )
        return (): Promise<void> => rm(installFullPath, { recursive: true })
      } catch (error: unknown) {
        await rm(installFullPath, { recursive: true })
        throw error
      }
    }, 30_000)
    test('根设置缺少必需字段时，Pi 不启用工程 Skill 或 MCP，仍可读取普通文件', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/pi-invalid-root-'))
      const agentFullPath: string = await mkdtemp(resolve('_build/tests/pi-agent-'))
      try {
        await writeFile(join(workspaceFullPath, 'setting.json'), 'guid: incomplete\nname: 示例')
        await writeFile(join(workspaceFullPath, 'ordinary.txt'), '普通文本')
        const errors: ExtensionError[] = []
        const { session, loader, endpoints }: BoundPi = await PiExtensionTest.start(
          workspaceFullPath,
          agentFullPath,
          (event: ExtensionError): void => {
            errors.push(event)
          },
        )
        try {
          assert.ok(
            errors.some((event: ExtensionError): boolean => event.error.includes('mainMap')),
          )
          assert.ok(
            !loader.getSkills().skills.some((skill: Skill): boolean => skill.name === 'quillkit'),
          )
          assert.deepEqual(endpoints, [])
          assert.equal(
            await PiExtensionTest.call(session, 'read', { path: 'ordinary.txt' }),
            '普通文本',
          )
        } finally {
          await session.extensionRunner.emit({ type: 'session_shutdown', reason: 'quit' })
          session.dispose()
        }
      } finally {
        await rm(workspaceFullPath, { recursive: true })
        await rm(agentFullPath, { recursive: true })
      }
    })

    test('Pi 从本地发行包载入扩展，读写内存视图并在 reload 和关闭时更换及释放 MCP', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/pi-workspace-'))
      const agentFullPath: string = await mkdtemp(resolve('_build/tests/pi-agent-'))
      try {
        const scriptsFullPath: string = join(workspaceFullPath, 'arena.map_/1/scripts')
        await mkdir(scriptsFullPath, { recursive: true })
        const runFullPath: string = join(scriptsFullPath, 'Run.code')
        const carrier: CarrierStructureSources = CarrierStructure.create(
          CarrierTs.read(
            'export default { kind: "map", name: "arena", settings: {}, children: [{ kind: "device", id: 1, type: 54, fields: {} }] }',
          ),
        )
        await writeFile(join(workspaceFullPath, 'arena.map'), carrier.bytes)
        const input: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Pi Arena\nmainMap: ""\n'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', carrier.index],
          ['arena.map_/map.json', Option.getOrThrow(carrier.map)],
          [
            'arena.map_/1/device.json',
            Option.getOrThrow(Option.fromUndefinedOr(carrier.devices.get(1))),
          ],
          ['arena.map_/1/scripts/list.json', '["Run"]'],
          [
            'arena.map_/1/scripts/Run.code',
            'begincodeV2\nname:Run\nlines:\nLong score=fun long.add(Long 1:Long 5)\nLong total=fun long.add(Long 2:Long 6)\nendcode\n',
          ],
        ]
        await Promise.all(
          input.map(([path, value]: readonly [string, string]): Promise<void> =>
            writeFile(join(workspaceFullPath, path), value),
          ),
        )
        const { session, loader, endpoints }: BoundPi = await PiExtensionTest.start(
          workspaceFullPath,
          agentFullPath,
        )
        try {
          await vi.waitFor((): void => {
            assert.ok(session.getActiveToolNames().includes('mcp__quillkit__read_entities_by_guid'))
          })
          const initialEndpoint: string = Option.getOrThrow(Option.fromUndefinedOr(endpoints[0]))
          expect(
            await PiExtensionTest.call(session, 'mcp__quillkit__read_entities_by_guid', {
              entity_guids: ['a'.repeat(32)],
            }),
          ).toContain('arena.map')
          const client: Client = new Client({ name: 'pi-tool-list', version: '1.0.0' })
          const transport: StreamableHTTPClientTransport = new StreamableHTTPClientTransport(
            new URL(initialEndpoint),
          )
          const hidden: readonly string[] = [
            'workspace_status',
            'read_view',
            'patch_mech_view',
            'patch_mech_view_multiedit',
          ]
          const listed: ListToolsResult = await (async (): Promise<ListToolsResult> => {
            // SDK 1.31 uses a getter returning undefined for the optional Transport.sessionId.
            const connection: Omit<StreamableHTTPClientTransport, 'sessionId'> = transport
            await client.connect(connection)
            try {
              for (const name of hidden) {
                const response: CallToolResult = CallToolResultSchema.parse(
                  await client.callTool({ name, arguments: {} }),
                )
                assert.equal(response.isError, true)
                assert.deepEqual(response.content, [
                  { type: 'text', text: 'MCP error -32602: Tool ' + name + ' not found' },
                ])
              }
              return await client.listTools()
            } finally {
              await transport.terminateSession()
              await client.close()
            }
          })()
          assert.ok(
            listed.tools.some((tool: Tool): boolean => tool.name === 'read_entities_by_guid'),
          )
          for (const name of hidden) {
            assert.ok(!session.getCallableToolNames().includes('mcp__quillkit__' + name))
            assert.ok(!listed.tools.some((tool: Tool): boolean => tool.name === name))
          }
          assert.ok(
            loader.getSkills().skills.some((skill: Skill): boolean => skill.name === 'quillkit'),
          )
          const prompt: Awaited<
            ReturnType<AgentSession['extensionRunner']['emitBeforeAgentStart']>
          > = await session.extensionRunner.emitBeforeAgentStart(
            { messageType: 'user', prompt: '修改游戏' },
            { cwd: workspaceFullPath },
          )
          expect(JSON.stringify(prompt)).toContain('虚拟文件')
          assert.equal(
            (
              await PiExtensionTest.call(session, 'read', {
                path: 'arena.map_/1/scripts/Run.code',
              })
            ).trimEnd(),
            (await readFile(runFullPath, 'utf8')).trimEnd(),
          )
          const path: string = 'temp/quillkit/views/arena.map_/1.ts'
          const settingsFullPath: string = join(workspaceFullPath, 'setting.json')
          await PiExtensionTest.call(session, 'edit', {
            path: 'setting.json',
            edits: [{ oldText: 'Pi Arena', newText: 'Pi Studio' }],
          })
          const savedSettings: string = await readFile(settingsFullPath, 'utf8')
          assert.ok(savedSettings.includes('Pi Studio'))
          for (const target of [
            'setting.json',
            'arena.map_/1/device.json',
            'arena.map_/1/scripts/list.json',
          ]) {
            const original: Buffer = await readFile(join(workspaceFullPath, target))
            await assert.rejects(
              PiExtensionTest.call(session, 'write', { path: target, content: '{' }),
            )
            assert.deepEqual(await readFile(join(workspaceFullPath, target)), original)
          }
          const scriptRelativePath: string = 'arena.map_/1/scripts/Run.code'
          const originalScript: string = await readFile(runFullPath, 'utf8')
          await assert.rejects(
            PiExtensionTest.call(session, 'edit', {
              path: scriptRelativePath,
              edits: [
                {
                  oldText: 'Long score=fun long.add(Long 1:Long 5)',
                  newText: 'Long score=fun long.add(',
                },
              ],
            }),
          )
          assert.equal(await readFile(runFullPath, 'utf8'), originalScript)
          await assert.rejects(
            PiExtensionTest.call(session, 'write', {
              path: scriptRelativePath,
              content: 'invalid(',
            }),
          )
          assert.equal(await readFile(runFullPath, 'utf8'), originalScript)
          await PiExtensionTest.call(session, 'edit', {
            path: scriptRelativePath,
            edits: [{ oldText: 'Long 5', newText: 'Long 8' }],
          })
          expect(await PiExtensionTest.call(session, 'read', { path })).toContain(
            'new BeLong.Const(8n)',
          )
          await PiExtensionTest.call(session, 'write', {
            path: scriptRelativePath,
            content: originalScript,
          })
          const before: string = await PiExtensionTest.call(session, 'read', { path })
          expect(
            await PiExtensionTest.call(session, 'edit', {
              path,
              edits: [
                { oldText: 'new BeLong.Const(1n)', newText: 'new BeLong.Const(3n)' },
                { oldText: 'new BeLong.Const(2n)', newText: 'new BeLong.Const(4n)' },
              ],
            }),
          ).toContain('写回')
          const writtenBytes: Buffer = await readFile(runFullPath)
          const writtenCalls: readonly CallSignature[] = BescriptConverter.parse(
            writtenBytes.toString('utf8'),
          ).nodes.map((node: LocalAstNode): CallSignature => Option.getOrThrow(node.call))
          assert.deepEqual(
            writtenCalls.map((call: CallSignature): readonly unknown[] => [
              Option.getOrThrow(call.returnVariable).name,
              call.functionName,
              ...call.arguments.map((argument: CallArgument): string => argument.decodedText),
            ]),
            [
              ['score', 'long.add', '3', '5'],
              ['total', 'long.add', '4', '6'],
            ],
          )
          await assert.rejects(
            PiExtensionTest.call(session, 'edit', {
              path,
              edits: [{ oldText: 'new BeLong.Const(1n)', newText: 'new BeLong.Const(99n)' }],
            }),
          )
          await assert.rejects(
            PiExtensionTest.call(session, 'write', { path, content: 'invalid(' }),
          )
          await assert.rejects(
            PiExtensionTest.call(session, 'write', { path, content: before }, AbortSignal.abort()),
          )
          assert.deepEqual(await readFile(runFullPath), writtenBytes)
          const competingEdits: readonly PromiseSettledResult<string>[] = await Promise.allSettled(
            ['7', '8'].map((value: string): Promise<string> =>
              PiExtensionTest.call(session, 'edit', {
                path,
                edits: [
                  { oldText: 'new BeLong.Const(3n)', newText: `new BeLong.Const(${value}n)` },
                ],
              }),
            ),
          )
          assert.deepEqual(
            competingEdits
              .map((result: PromiseSettledResult<string>): string => result.status)
              .sort(),
            ['fulfilled', 'rejected'],
          )
          const competingSource: string = await readFile(runFullPath, 'utf8')
          const [score]: readonly LocalAstNode[] = BescriptConverter.parse(competingSource).nodes
          assert.notEqual(score, undefined)
          if (score === undefined) assert.fail('写回脚本没有第一条调用')
          const scoreCall: CallSignature = Option.getOrThrow(score.call)
          assert.equal(Option.getOrThrow(scoreCall.returnVariable).name, 'score')
          assert.equal(scoreCall.functionName, 'long.add')
          const [updatedScore, unchangedArgument]: readonly string[] = scoreCall.arguments.map(
            (argument: CallArgument): string => argument.decodedText,
          )
          assert.ok(updatedScore === '7' || updatedScore === '8')
          assert.equal(unchangedArgument, '5')
          const sdkPath: string = 'temp/quillkit/bescript_reference/sdk.ts'
          const sdkPage: string = await PiExtensionTest.call(session, 'read', {
            path: sdkPath,
            offset: 1,
            limit: 32,
          })
          expect(sdkPage).toContain('完整 SDK')
          const nextSdkPage: string = await PiExtensionTest.call(session, 'read', {
            path: sdkPath,
            offset: 17,
            limit: 16,
          })
          assert.deepEqual(nextSdkPage.split('\n').slice(0, 16), sdkPage.split('\n').slice(16, 32))
          let sdkText: string = ''
          for (let offset: number = 1; sdkText.length === 0; offset += 32) {
            const page: string = await PiExtensionTest.call(session, 'read', {
              path: sdkPath,
              offset,
              limit: 32,
            })
            const source: string = page.split('\n').slice(0, 32).join('\n')
            const sdkSyntax: ts.SourceFile = ts.createSourceFile(
              'sdk.ts',
              source,
              ts.ScriptTarget.Latest,
            )
            if (
              sdkSyntax.statements.some(
                (statement: ts.Statement): boolean =>
                  ts.isTypeAliasDeclaration(statement) &&
                  statement.name.text === 'Const' &&
                  ts.isConditionalTypeNode(statement.type) &&
                  ts.isIntersectionTypeNode(statement.type.trueType),
              )
            ) {
              sdkText = source
              break
            }
          }
          assert.ok(sdkText.length > 0, '完整 SDK 应通过分页读到 Const 条件类型')
          await expect(
            PiExtensionTest.call(session, 'write', { path: sdkPath, content: '{}' }),
          ).rejects.toThrow('只读')
          const canvasPath: string = 'temp/quillkit/views/ui.tsx'
          const layout: string = '<Canvas name="初版" />'
          expect(
            await PiExtensionTest.call(session, 'write', { path: canvasPath, content: layout }),
          ).toContain('写回')
          const canvasFullPath: string = join(workspaceFullPath, 'ui.canvas')
          const guid: string = await readFile(canvasFullPath + '.guid', 'utf8')
          // eslint-disable-next-line toolkit-test-regex/usage -- 核对平台写入的 32 位十六进制 GUID。
          assert.match(guid, /[0-9a-f]{32}/iu)
          const nextLayout: string = layout.replace('初版', '新版')
          await PiExtensionTest.call(session, 'write', { path: canvasPath, content: nextLayout })
          const actual: Buffer = await readFile(canvasFullPath)
          assert.deepEqual(
            actual,
            Buffer.from(CanvasConverter.toBinary(CanvasTsx.read(nextLayout))),
          )
          assert.equal(await readFile(canvasFullPath + '.guid', 'utf8'), guid)
          await assert.rejects(
            PiExtensionTest.call(session, 'write', {
              path: pathToFileURL(join(workspaceFullPath, canvasPath)).href,
              content: '<Canvas name="坏布局"><UIRawImage name="缺图" size={invalid} /></Canvas>',
            }),
          )
          assert.deepEqual(await readFile(canvasFullPath), actual)
          assert.equal(await readFile(canvasFullPath + '.guid', 'utf8'), guid)
          expect(
            await PiExtensionTest.call(session, 'read', {
              path: join(workspaceFullPath, canvasPath),
            }),
          ).toContain('新版')
          await PiExtensionTest.call(session, 'write', { path: 'ordinary.txt', content: 'before' })
          await PiExtensionTest.call(session, 'edit', {
            path: 'ordinary.txt',
            edits: [{ oldText: 'before', newText: 'after' }],
          })
          assert.equal(await readFile(join(workspaceFullPath, 'ordinary.txt'), 'utf8'), 'after')
          assert.ok(!(await readdir(workspaceFullPath)).includes('temp'))
          await mkdir(join(workspaceFullPath, 'temp/quillkit/tests'), { recursive: true })
          const testRelativePath: string = 'temp/quillkit/tests/probe.ts'
          await PiExtensionTest.call(session, 'write', {
            path: testRelativePath,
            content: 'before',
          })
          await PiExtensionTest.call(session, 'edit', {
            path: testRelativePath,
            edits: [{ oldText: 'before', newText: 'after' }],
          })
          assert.equal(
            await PiExtensionTest.call(session, 'read', { path: testRelativePath }),
            'after',
          )
          assert.equal(await readFile(join(workspaceFullPath, testRelativePath), 'utf8'), 'after')
          await mkdir(join(workspaceFullPath, 'temp/quillkit/views'))
          const shadowFullPath: string = join(workspaceFullPath, canvasPath)
          await writeFile(shadowFullPath, '磁盘上的同名文件')
          const aliasedView: string = '@temp/quillkit/tests/../views/ui.tsx'
          expect(await PiExtensionTest.call(session, 'read', { path: aliasedView })).toContain(
            '新版',
          )
          await assert.rejects(
            PiExtensionTest.call(session, 'edit', {
              path: aliasedView,
              edits: [{ oldText: '磁盘上的同名文件', newText: '旁路写入' }],
            }),
          )
          await assert.rejects(
            PiExtensionTest.call(session, 'write', { path: aliasedView, content: '无效 TSX' }),
          )
          assert.equal(await readFile(shadowFullPath, 'utf8'), '磁盘上的同名文件')
          assert.deepEqual(await readFile(canvasFullPath), actual)
          await session.reload()
          const finalEndpoint: string = Option.getOrThrow(Option.fromUndefinedOr(endpoints[1]))
          assert.notEqual(initialEndpoint, finalEndpoint)
          await assert.rejects(fetch(initialEndpoint))
          expect(await PiExtensionTest.call(session, 'read', { path: canvasPath })).toContain(
            '新版',
          )
        } finally {
          await session.extensionRunner.emit({ type: 'session_shutdown', reason: 'quit' })
          session.dispose()
        }
        await assert.rejects(fetch(Option.getOrThrow(Option.fromUndefinedOr(endpoints[1]))))
      } finally {
        await rm(workspaceFullPath, { recursive: true })
        await rm(agentFullPath, { recursive: true })
      }
    }, 30_000)
  }
}
