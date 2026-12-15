import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { CallToolResultSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { CanvasConverter } from '@quillkit/host/canvas'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { Option } from 'effect'
import pino from 'pino'
import { test } from 'vitest'
import { HttpMcp } from '../../../src/mcp/HttpMcp.ts'
import type {
  AssetProvider,
  GenerationJob,
  GenerationOutput,
  GenerationRequest,
} from '../../../src/toolkit/assets/remote/generation/GenerationContracts.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { SdkDocument } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { AssetCapability } from '../../../src/toolkit/assets/remote/config/AssetGenerationConfig.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'

export class McpOriginalTextTest {
  private constructor() {}

  static {
    test('官方 HTTP MCP 客户端直接传入路径、查询文字、视图原文和提示词', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: mcp\nname: 工程\nmainMap: ""')
        const forwarded: PromiseWithResolvers<GenerationRequest> = Promise.withResolvers()
        const provider: AssetProvider = {
          capabilities: [AssetCapability.ImageGeneration],
          submit: (request: GenerationRequest): Promise<GenerationJob> => {
            forwarded.resolve(request)
            return Promise.resolve({
              wait: (): Promise<GenerationOutput> => Promise.resolve({ artifacts: [] }),
              cancel: (): Promise<Option.Option<boolean>> => Promise.resolve(Option.some(true)),
            })
          },
        }
        const logs: string[] = []
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino(
            { level: 'debug' },
            {
              write: (message: string): void => {
                logs.push(message)
              },
            },
          ),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [],
            player: Option.none(),
          }),
          Option.some(provider),
        )
        try {
          const http: HttpMcp = await HttpMcp.listen(host, 0)
          const client: Client = new Client({ name: 'original-text', version: '1.0.0' })
          const transport: Omit<StreamableHTTPClientTransport, 'sessionId'> =
            new StreamableHTTPClientTransport(http.endpoint())
          try {
            await client.connect(transport)
            const call: (
              request: Parameters<Client['callTool']>[0],
            ) => Promise<CallToolResult> = async (
              request: Parameters<Client['callTool']>[0],
            ): Promise<CallToolResult> => {
              const result: CallToolResult = CallToolResultSchema.parse(
                await client.callTool(request),
              )
              assert.equal(
                result.isError,
                undefined,
                JSON.stringify({ content: result.content, logs }),
              )
              return result
            }
            const view_path: string = 'views/面板 [原文].tsx'
            const initial: string = '<Canvas\n  name={"旧值 😀 \\"引号\\" \\\\u4E2D"}\n></Canvas>'
            const created: CallToolResult = await call({
              name: 'patch_mech_view',
              arguments: { view_path, old_string: '', new_string: initial },
            })
            assert.ok(Array.isArray(created.structuredContent?.changed_relative_paths))
            const viewFullPath: string = join(workspace.fullPath, 'temp/quillkit', view_path)
            const original: string = await readFile(viewFullPath, 'utf8')
            assert.equal(CanvasTsx.read(original).name, CanvasTsx.read(initial).name)
            const replacement: string =
              '<Canvas\n  name={"中间 😀 \\"引号\\" \\\\u4E2D"}\n></Canvas>'
            const single: CallToolResult = await call({
              name: 'patch_mech_view',
              arguments: {
                view_path,
                old_string: original,
                new_string: replacement,
              },
            })
            assert.ok(Array.isArray(single.structuredContent?.changed_relative_paths))
            const middle: string = await readFile(viewFullPath, 'utf8')
            const batch: CallToolResult = await call({
              name: 'patch_mech_view_multiedit',
              arguments: {
                view_path,
                edits: [
                  { old_string: middle, new_string: replacement.replace('中间', '下一步') },
                  { old_string: '下一步 😀', new_string: '最终 🚀' },
                ],
              },
            })
            assert.ok(Array.isArray(batch.structuredContent?.changed_relative_paths))
            const expected: Uint8Array = CanvasConverter.toBinary(
              CanvasTsx.read(replacement.replace('中间 😀', '最终 🚀')),
            )
            assert.deepEqual(
              Uint8Array.from(await readFile(join(workspace.fullPath, '面板 [原文].canvas'))),
              expected,
            )
            const found: CallToolResult = await call({
              name: 'read_entities_by_name',
              arguments: { name_pattern: '[原文]', kinds: ['canvas'] },
            })
            assert.deepEqual(found.structuredContent, {
              entities: [
                {
                  kind: 'canvas',
                  name: '面板 [原文]',
                  relativePath: '面板 [原文].canvas',
                  guid: await readFile(join(workspace.fullPath, '面板 [原文].canvas.guid'), 'utf8'),
                },
              ],
            })
            const prompt: string = '生成“界面” 😀\n文字："原文"；路径：A\\B；字面量：\\u4E2D'
            await call({
              name: 'submit_asset_task',
              arguments: {
                capability: 'image-generation',
                prompt,
                seed: 1,
                width: 24,
                height: 24,
                transparent: false,
              },
            })
            assert.equal((await forwarded.promise).prompt, prompt)
          } finally {
            await client.close()
            await http.close()
          }
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}
