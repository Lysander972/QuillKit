import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import {
  CallToolResultSchema,
  type CallToolResult,
  type ContentBlock,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js'
import { CanvasConverter } from '@quillkit/host/canvas'
import { Option } from 'effect'

interface PayloadMeasurement {
  readonly scenario: string
  readonly argumentsBytes: number
  readonly responseBytes: number
  readonly imageBytes: number
  readonly verifiedFacts: number
  readonly factsPerKiB: number
}

interface PatchRequest extends Record<string, unknown> {
  readonly view_path: string
  readonly old_string: string
  readonly new_string: string
}

interface PatchObservation {
  readonly request: PatchRequest
  readonly response: CallToolResult
  readonly source: Buffer
}

export interface McpPayloadSample {
  readonly tools: readonly Tool[]
  readonly instructions: string
  readonly sourceRelativePath: string
  readonly modification: PatchObservation
  readonly unchanged: PatchObservation
  readonly rejected: PatchObservation
  readonly graph: CallToolResult
}

export class McpPayloadMeasurement {
  private static readonly patchTool: string = 'patch_mech_view'
  private static readonly editOutputBytes: number = 1085
  // 初始化、说明、输入和输出分别计量。修改上限须说明对应调用场景增加了什么事实。
  // jscpd:ignore-start — 每行是独立工具的实测预算。
  private static readonly schemaBudgets: ReadonlyMap<string, readonly [number, number, number]> =
    new Map([
      // 测试路径列表及汇总结果加入 run_game_tests，输出包括文件状态和跳过统计。
      ['run_game_tests', [332, 240, 3555]],
      ['patch_mech_view', [104, 657, McpPayloadMeasurement.editOutputBytes]],
      ['patch_mech_view_multiedit', [87, 786, McpPayloadMeasurement.editOutputBytes]],
      ['read_entities_by_name', [72, 584, 524]],
      ['read_entities_by_guid', [109, 299, 524]],
      ['read_device_script_outline', [96, 204, 774]],
      ['read_lint', [115, 466, 1360]],
      ['read_call_graph_method_calls', [72, 186, 765]],
      ['read_call_graph_stats', [24, 114, 510]],
      ['read_call_graph_potential_dead_methods', [123, 272, 374]],
      ['read_call_graph_entry_points', [42, 272, 374]],
      ['refactor_apply_device_outline', [155, 665, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_script_delete_repository', [60, 186, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_script_delete', [120, 425, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_script_link_repository', [81, 488, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_script_to_repository', [87, 326, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_rename_script', [59, 258, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_rename_var', [115, 445, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_rename_global_var', [99, 445, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_var_to_global', [123, 516, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_vars_to_local', [78, 467, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_canvas_extract', [50, 374, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_canvas_import_by_path', [60, 466, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_canvas_import_by_guid', [60, 434, McpPayloadMeasurement.editOutputBytes]],
      ['refactor_canvas_inline', [102, 374, McpPayloadMeasurement.editOutputBytes]],
    ])
  // jscpd:ignore-end

  private constructor() {}

  public static async observe(
    this: void,
    client: Client,
    workspaceFullPath: string,
  ): Promise<McpPayloadSample> {
    const { tools }: Awaited<ReturnType<Client['listTools']>> = await client.listTools()
    const instructions: string = Option.getOrThrow(Option.fromUndefinedOr(client.getInstructions()))
    const view_path: string = 'views/panel.tsx'
    const sourceRelativePath: string = 'panel.canvas'
    const sourceFullPath: string = join(workspaceFullPath, sourceRelativePath)
    const call: (request: PatchRequest) => Promise<PatchObservation> = async (
      request: PatchRequest,
    ): Promise<PatchObservation> => {
      const response: CallToolResult = CallToolResultSchema.parse(
        await client.callTool({ name: McpPayloadMeasurement.patchTool, arguments: request }),
      )
      return { request, response, source: await readFile(sourceFullPath) }
    }
    const created: PatchObservation = await call({
      view_path,
      old_string: '',
      new_string: '<Canvas name="原名"></Canvas>',
    })
    assert.equal(created.response.isError, undefined)
    const modification: PatchObservation = await call({
      view_path,
      old_string: '原名',
      new_string: '新名',
    })
    const unchanged: PatchObservation = await call({
      view_path,
      old_string: '新名',
      new_string: '新名',
    })
    const rejected: PatchObservation = await call({
      view_path,
      old_string: '不存在的片段',
      new_string: '新名',
    })
    const graph: CallToolResult = CallToolResultSchema.parse(
      await client.callTool({
        name: 'read_call_graph_method_calls',
        arguments: { method_name: 'NoMatchingMethod' },
      }),
    )
    return {
      tools,
      instructions,
      sourceRelativePath,
      modification,
      unchanged,
      rejected,
      graph,
    }
  }

  public static verify(sample: McpPayloadSample): void {
    const {
      tools,
      instructions,
      sourceRelativePath,
      modification,
      unchanged,
      rejected,
      graph,
    }: McpPayloadSample = sample
    assert.ok(Buffer.byteLength(instructions) <= 230)
    assert.ok(instructions.includes('字符串按原文传入，无需额外转义'))
    assert.ok(!JSON.stringify(tools).includes('无需额外转义'))
    const patch: Tool = Option.getOrThrow(
      Option.fromUndefinedOr(
        tools.find((tool: Tool): boolean => tool.name === McpPayloadMeasurement.patchTool),
      ),
    )
    const multiedit: Tool = Option.getOrThrow(
      Option.fromUndefinedOr(
        tools.find((tool: Tool): boolean => tool.name === 'patch_mech_view_multiedit'),
      ),
    )
    const outputSchema: NonNullable<Tool['outputSchema']> = Option.getOrThrow(
      Option.fromUndefinedOr(patch.outputSchema),
    )
    assert.deepEqual(patch.inputSchema.required, ['old_string', 'new_string', 'view_path'])
    assert.ok(patch.inputSchema.properties, '补丁工具必须发布输入属性')
    assert.deepEqual(Object.keys(patch.inputSchema.properties).sort(), [
      'new_string',
      'old_string',
      'replace_all',
      'view_path',
    ])
    assert.ok(outputSchema.properties, '补丁工具必须发布输出属性')
    assert.deepEqual(Object.keys(outputSchema.properties).sort(), [
      'added_diagnostics',
      'changed_relative_paths',
      'diagnostics',
      'other_changed_file_count',
      'other_diagnostic_change_count',
      'preview_sources',
      'removed_diagnostics',
    ])
    assert.equal(outputSchema.required, undefined)
    assert.deepEqual(multiedit.inputSchema.required, ['view_path', 'edits'])
    assert.deepEqual(multiedit.outputSchema, outputSchema)
    assert.deepEqual(
      tools.map(({ name }: Tool): string => name).sort(),
      [...McpPayloadMeasurement.schemaBudgets.keys()].sort(),
    )
    const toolMeasurements: readonly object[] = tools.map(
      ({ name, description, inputSchema, outputSchema: output }: Tool): object => {
        const descriptionBytes: number = Buffer.byteLength(
          Option.getOrThrow(Option.fromUndefinedOr(description)),
        )
        const inputSchemaBytes: number = McpPayloadMeasurement.bytes(inputSchema)
        const outputSchemaBytes: number = McpPayloadMeasurement.bytes(
          Option.getOrThrow(Option.fromUndefinedOr(output)),
        )
        const [descriptionLimit, inputLimit, outputLimit]: readonly [number, number, number] =
          Option.getOrThrow(Option.fromUndefinedOr(McpPayloadMeasurement.schemaBudgets.get(name)))
        assert.ok(
          descriptionBytes <= descriptionLimit,
          `${name} 说明 ${String(descriptionBytes)} > ${String(descriptionLimit)} B`,
        )
        assert.ok(
          inputSchemaBytes <= inputLimit,
          `${name} 输入 schema ${String(inputSchemaBytes)} > ${String(inputLimit)} B`,
        )
        assert.ok(
          outputSchemaBytes <= outputLimit,
          `${name} 输出 schema ${String(outputSchemaBytes)} > ${String(outputLimit)} B`,
        )
        return { name, descriptionBytes, inputSchemaBytes, outputSchemaBytes }
      },
    )

    const written: CallToolResult = modification.response
    assert.equal(CanvasConverter.fromBinary(modification.source).name, '新名')
    assert.deepEqual(written.structuredContent, { changed_relative_paths: [sourceRelativePath] })
    assert.equal(written.isError, undefined)
    assert.equal(written.content.length, 1)
    assert.equal(written.content[0]?.type, 'image')

    assert.deepEqual(unchanged.response, {
      structuredContent: {},
      content: [{ type: 'text', text: '没有变更。' }],
    })
    assert.deepEqual(unchanged.source, modification.source)

    assert.deepEqual(rejected.response, {
      isError: true,
      content: [
        {
          type: 'text',
          text: '整次编辑未写入。第 1 项未找到原文。请重新读取目标并复制待替换片段。',
        },
      ],
    })
    assert.deepEqual(rejected.source, modification.source)
    assert.deepEqual(graph, {
      content: [],
      structuredContent: { methods: [], calls: [] },
    })

    process.stdout.write(
      JSON.stringify({
        mcpPayload: {
          instructionsBytes: Buffer.byteLength(instructions),
          tools: toolMeasurements,
          cases: [
            McpPayloadMeasurement.measure('修改', modification, 2, 117),
            McpPayloadMeasurement.measure('无变化', unchanged, 1, 77),
            McpPayloadMeasurement.measure('匹配失败', rejected, 3, 153),
          ],
          graphBytes: McpPayloadMeasurement.bytes(graph),
        },
      }) + '\n',
    )
  }

  private static measure(
    scenario: string,
    observation: PatchObservation,
    verifiedFacts: number,
    maxResponseBytes: number,
  ): PayloadMeasurement {
    const { content, ...fields }: CallToolResult = observation.response
    let imageBytes: number = 0
    const reportedContent: readonly object[] = content.map((block: ContentBlock): object => {
      if (block.type !== 'image') return block
      const { data, ...metadata }: typeof block = block
      imageBytes += Buffer.byteLength(data)
      return metadata
    })
    const argumentsBytes: number = McpPayloadMeasurement.bytes(observation.request)
    const responseBytes: number = McpPayloadMeasurement.bytes({
      ...fields,
      content: reportedContent,
    })
    assert.ok(
      responseBytes <= maxResponseBytes,
      `${scenario}: ${String(responseBytes)} > ${String(maxResponseBytes)} B`,
    )
    return {
      scenario,
      argumentsBytes,
      responseBytes,
      imageBytes,
      verifiedFacts,
      factsPerKiB: Number(((verifiedFacts * 1024) / responseBytes).toFixed(2)),
    }
  }

  private static bytes(this: void, value: object): number {
    return Buffer.byteLength(JSON.stringify(value))
  }
}
