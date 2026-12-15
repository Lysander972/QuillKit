import type {} from '@quillkit/host/failures'
import { ToolkitMcp } from '@quillkit/mcp'
import { Option } from 'effect'
import type { SidebarTool, ToolGroup } from '../host_client/SidebarMessages.ts'

/**
 * 按实际发布的 MCP 工具生成侧栏分组。
 * @anchor frontend-mcp-tool-catalog
 */
export class McpToolCatalog {
  /**
   * @throws {import('@quillkit/host/failures').Failure<"host", {}>} Host 已关闭。
   * @fallback 工具未发布可选标题时，目录显示协议名。
   * @fallback 工具未发布可选说明时，目录留空。
   */
  public static async groups(
    host: Parameters<typeof ToolkitMcp.listTools>[0],
  ): Promise<readonly ToolGroup[]> {
    const entries: Awaited<ReturnType<typeof ToolkitMcp.listTools>> =
      await ToolkitMcp.listTools(host)
    const reading: SidebarTool[] = []
    const editing: SidebarTool[] = []
    const assets: SidebarTool[] = []
    for (const entry of entries) {
      const tool: SidebarTool = {
        name: entry.name,
        title: entry.title ?? entry.name,
        description: entry.description ?? '',
        inputSchema: JSON.stringify(entry.inputSchema, null, 2),
        outputSchema: Option.match(Option.fromUndefinedOr(entry.outputSchema), {
          onNone: (): string => '',
          onSome: (schema: NonNullable<typeof entry.outputSchema>): string =>
            JSON.stringify(schema, null, 2),
        }),
      }
      if (entry.name.split('_').includes('asset') || entry.name.endsWith('_assets'))
        assets.push(tool)
      else if (entry.annotations?.readOnlyHint === true) reading.push(tool)
      else editing.push(tool)
    }
    const groups: readonly ToolGroup[] = [
      { title: '工程与读取', tools: reading },
      { title: '编辑与重构', tools: editing },
      { title: '资产', tools: assets },
    ]
    return groups.filter((group: ToolGroup): boolean => group.tools.length > 0)
  }

  private constructor() {}
}
