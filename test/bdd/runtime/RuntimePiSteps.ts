import assert from 'node:assert/strict'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  createAgentSession,
  createMcpExtension,
  type createReadTool,
  DefaultResourceLoader,
  SessionManager,
  SettingsManager,
  type CreateAgentSessionResult,
  type ExtensionAPI,
  type ExtensionError,
  type Skill,
} from '@earendil-works/pi-coding-agent'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { Tool } from '@modelcontextprotocol/sdk/types.js'
import { Option } from 'effect'
import piExtension from '../../../src/pi_plugin/PiExtension.ts'
import type { RuntimeStepRegistration } from './WorkspaceComputeSteps.ts'
import { RuntimeWorkspace } from './RuntimeWorkspace.ts'

interface PiSessionWorld {
  original: string
  toolNames: readonly string[]
  skillNames: readonly string[]
  entries: readonly string[]
  endpointClosed: boolean
}

interface PiReadTool {
  readonly name: string
  readonly execute: ReturnType<typeof createReadTool>['execute']
}

export class RuntimePiSteps {
  private constructor() {}

  public static register({ When, Then }: RuntimeStepRegistration): void {
    When(
      'Pi 会话从 {string} 中读取工程标记，调用原生 read 后结束会话',
      { timeout: 30_000 },
      function (this: PiSessionWorld, directory: string): Promise<void> {
        return RuntimePiSteps.session.call(this, directory)
      },
    )
    Then(
      'Pi 交付普通文件原文和 QuillKit Skill，回环只注册非视图工具，会话结束后端点关闭',
      function (this: PiSessionWorld): void {
        assert.equal(this.original, '工程原文')
        assert.ok(this.skillNames.includes('quillkit'))
        assert.ok(this.toolNames.includes('read_entities_by_name'))
        for (const name of [
          'workspace_status',
          'read_view',
          'patch_mech_view',
          'patch_mech_view_multiedit',
        ]) {
          assert.ok(!this.toolNames.includes(name))
        }
        assert.equal(this.endpointClosed, true)
        assert.deepEqual(
          new Set(this.entries),
          new Set(['setting.json', 'setting.json.guid', '说明.txt', '说明.txt.guid']),
        )
      },
    )
    Then(
      'Pi 交付普通文件原文，工程目录保持原样且不注册 QuillKit Skill 或回环工具',
      function (this: PiSessionWorld): void {
        assert.equal(this.original, '工程原文')
        assert.ok(!this.skillNames.includes('quillkit'))
        assert.deepEqual(this.toolNames, [])
        assert.equal(this.endpointClosed, false)
        assert.deepEqual(new Set(this.entries), new Set(['nested', '说明.txt']))
      },
    )
  }

  private static async session(this: PiSessionWorld, directory: string): Promise<void> {
    await using sandbox: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
      await RuntimeWorkspace.create('pi')
    const cwd: string = join(sandbox.path, 'workspace')
    const agentDir: string = join(sandbox.path, 'agent')
    const settingsFullPath: string = join(cwd, directory, 'setting.json')
    await mkdir(join(cwd, directory), { recursive: true })
    await mkdir(agentDir)
    await writeFile(settingsFullPath, 'guid: pi\nname: Pi 工程\nmainMap: ""')
    await writeFile(join(cwd, '说明.txt'), '工程原文')
    let endpoint: Option.Option<URL> = Option.none()
    const settingsManager: SettingsManager = SettingsManager.inMemory()
    const resourceLoader: DefaultResourceLoader = new DefaultResourceLoader({
      cwd,
      agentDir,
      settingsManager,
      noSkills: true,
      noExtensions: true,
      extensionFactories: [
        createMcpExtension({ logPath: join(agentDir, 'mcp.log') }),
        piExtension,
        (pi: ExtensionAPI): void => {
          pi.on('session_start', (): void => {
            for (const { config } of pi.getMcpServers()) {
              if ('url' in config) endpoint = Option.some(new URL(config.url))
            }
          })
        },
      ],
    })
    await resourceLoader.reload()
    const { session }: CreateAgentSessionResult = await createAgentSession({
      cwd,
      agentDir,
      resourceLoader,
      settingsManager,
      sessionManager: SessionManager.inMemory(cwd),
    })
    try {
      await session.bindExtensions({
        onError: ({ error }: ExtensionError): never => assert.fail(error),
      })
      const read: PiReadTool = Option.getOrThrow(
        Option.fromUndefinedOr(
          session.agent.state.tools.find((tool: PiReadTool): boolean => tool.name === 'read'),
        ),
      )
      const { content }: Awaited<ReturnType<typeof read.execute>> = await read.execute(
        'runtime-bdd',
        { path: '说明.txt' },
        AbortSignal.timeout(10_000),
      )
      const [result]: typeof content = content
      assert.ok(result?.type === 'text')
      this.original = result.text
      this.skillNames = resourceLoader.getSkills().skills.map((skill: Skill): string => skill.name)
      this.toolNames = Option.isSome(endpoint) ? await RuntimePiSteps.tools(endpoint.value) : []
    } finally {
      await session.extensionRunner.emit({ type: 'session_shutdown', reason: 'quit' })
      session.dispose()
    }
    this.endpointClosed = Option.isSome(endpoint)
    if (Option.isSome(endpoint)) {
      await assert.rejects(fetch(endpoint.value, { signal: AbortSignal.timeout(3_000) }), {
        message: 'fetch failed',
      })
    }
    this.entries = await readdir(cwd)
  }

  private static async tools(endpoint: URL): Promise<string[]> {
    const client: Client = new Client({ name: 'runtime-pi-bdd', version: '1' })
    const transport: StreamableHTTPClientTransport = new StreamableHTTPClientTransport(endpoint)
    const connection: Omit<StreamableHTTPClientTransport, 'sessionId'> = transport
    await client.connect(connection)
    try {
      const { tools }: Awaited<ReturnType<Client['listTools']>> = await client.listTools()
      return tools.map((tool: Tool): string => tool.name)
    } finally {
      await transport.terminateSession()
      await client.close()
    }
  }
}
