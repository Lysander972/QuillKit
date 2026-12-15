import { test } from 'vitest'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { VsCodeHostStartup, type VsCodeHost } from '../../../src/frontend/plugin/VsCodeHost.ts'
import pino from 'pino'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {
  CallToolResultSchema,
  type CallToolResult,
  type ListToolsResult,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js'
import type { Logger } from 'pino'
import { Option } from 'effect'

/**
 * @anchor vscode-host-bootstrap
 * @anchor mcp-http-lifecycle
 * @anchor mcp-workspace-query
 * @anchor mcp-read-tool-migration
 * @anchor mcp-schema-result-convergence
 * @anchor deployment-lifecycle-contract
 */
export class VsCodeHostTest {
  private constructor() {}

  /** 本文件不断言日志内容，写入丢弃型 destination。 */
  private static testLogger(): Logger {
    return pino({ level: 'silent' })
  }

  static {
    test('工程设置缺失时报告实际启动错误', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/vscode-missing-'))
      try {
        await assert.rejects((): Promise<VsCodeHost> =>
          VsCodeHostStartup.open(
            workspaceFullPath,
            0,
            VsCodeHostTest.testLogger(),
            resolve('res/fonts/Alibaba-Puhui_Medium.ttf'),
          ),
        )
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })

    test('VS Code Host 以文件模式对外提供真实 HTTP MCP 工程查询', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/vscode-'))
      try {
        await writeFile(
          join(workspaceFullPath, 'setting.json'),
          'guid: vscode\nname: 工程\nmainMap: ""',
          'utf8',
        )
        const session: VsCodeHost = await VsCodeHostStartup.open(
          workspaceFullPath,
          0,
          VsCodeHostTest.testLogger(),
          resolve('res/fonts/Alibaba-Puhui_Medium.ttf'),
        )
        const client: Client = new Client({ name: 'vscode-host', version: '1.0.0' })
        const transport: StreamableHTTPClientTransport = new StreamableHTTPClientTransport(
          session.endpoint,
        )
        // SDK 1.31 declares its session getter wider than the optional Transport field.
        const connection: Omit<StreamableHTTPClientTransport, 'sessionId'> = transport
        try {
          assert.equal((await fetch(session.endpoint)).status, 405)
          await client.connect(connection)
          const sessionId: string = Option.getOrThrow(Option.fromUndefinedOr(transport.sessionId))
          const standalone: Response = await fetch(session.endpoint, {
            headers: { Accept: 'text/event-stream', 'Mcp-Session-Id': sessionId },
          })
          assert.equal(standalone.status, 405)
          const tools: ListToolsResult = await client.listTools()
          assert.deepEqual(
            new Set(tools.tools.map((tool: Tool): string => tool.name)),
            new Set([
              'patch_mech_view',
              'patch_mech_view_multiedit',
              'read_entities_by_name',
              'read_entities_by_guid',
              'read_device_script_outline',
              'read_lint',
              'run_game_tests',
              'read_call_graph_method_calls',
              'read_call_graph_stats',
              'read_call_graph_potential_dead_methods',
              'read_call_graph_entry_points',
              'refactor_apply_device_outline',
              'refactor_script_delete',
              'refactor_script_delete_repository',
              'refactor_script_link_repository',
              'refactor_script_to_repository',
              'refactor_rename_var',
              'refactor_rename_global_var',
              'refactor_var_to_global',
              'refactor_vars_to_local',
              'refactor_rename_script',
              'refactor_canvas_extract',
              'refactor_canvas_import_by_path',
              'refactor_canvas_import_by_guid',
              'refactor_canvas_inline',
            ]),
          )
          assert.equal(client.getInstructions()?.includes('无需额外转义'), true)
          for (const name of ['workspace_status', 'read_view', 'read_sdk_docs']) {
            const unavailable: CallToolResult = CallToolResultSchema.parse(
              await client.callTool({ name, arguments: {} }),
            )
            assert.equal(unavailable.isError, true)
            assert.deepEqual(unavailable.content, [
              { type: 'text', text: 'MCP error -32602: Tool ' + name + ' not found' },
            ])
          }
          const graph: CallToolResult = CallToolResultSchema.parse(
            await client.callTool({ name: 'read_call_graph_stats', arguments: {} }),
          )
          assert.deepEqual(graph, {
            content: [],
            structuredContent: { methods: 0, calls: 0, entries: 0, potentialDead: 0 },
          })
          assert.equal((await session.host.readWorkspaceStatus()).viewMode, 'files')
          const missingRoute: Response = await fetch(new URL('/missing', session.endpoint))
          assert.equal(missingRoute.status, 404)
        } finally {
          await client.close()
          await session.close()
        }
        await assert.rejects(fetch(session.endpoint))
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })
  }
}
