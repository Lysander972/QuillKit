import type { ServerRequest, ServerNotification } from '@modelcontextprotocol/sdk/types.js'
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js'
import { z } from 'zod'
import type { Host } from '@quillkit/host'
import { McpToolProtocol, McpPatchResult, McpPatchScope } from './McpToolProtocol.ts'
import { ToolName } from './ToolAudience.ts'
import type { OutlineQuery } from './McpToolProtocol.ts'
import { CanvasTargetKind, VariableRefactorKind } from '@quillkit/host/refactors'
import type { RefactorActions } from '@quillkit/host/refactors'

interface ScriptTargetFields {
  readonly device_relative_path: z.ZodString
  readonly script_group: z.ZodString
  readonly script_name: z.ZodString
}
interface CanvasLineFields {
  readonly script_relative_path: z.ZodString
  readonly line: z.ZodNumber
}
interface GuidRefactorInput {
  readonly target_guid: string
}
interface DeleteScriptInput extends DeviceScriptInput {
  readonly force: boolean
}
interface LinkRepositoryInput extends DeleteScriptInput, GuidRefactorInput {}
interface PromoteVariableInput {
  readonly script_group_path: string
  readonly script_name: string
  readonly var_name: string
  readonly allow_other_usages: boolean
}
interface RemoveVariablesInput extends OutlineQuery {
  readonly var_names: readonly string[]
  readonly require_no_refs: boolean
}
interface RenameScriptInput {
  readonly script_relative_path: string
  readonly new_name: string
}
interface CanvasPathInput extends CanvasLineInput {
  readonly source_canvas_relative_path: string
}
interface CanvasGuidInput extends CanvasLineInput, GuidRefactorInput {}
interface DeviceScriptInput extends OutlineQuery {
  readonly script_group: string
  readonly script_name: string
}
interface SymbolRename {
  readonly oldName: string
  readonly newName: string
}
interface RenameEntry {
  readonly old_name: string
  readonly new_name: string
}
interface CanvasLineInput {
  readonly script_relative_path: string
  readonly line: number
}

interface CanvasCall {
  readonly scriptRelativePath: string
  readonly line: number
}
interface DeviceScriptTarget {
  readonly deviceRelativePath: string
  readonly groupName: string
  readonly scriptName: string
}
interface VariableRenameInput {
  readonly renames: readonly RenameEntry[]
}
interface LocalVariableRenameInput extends VariableRenameInput {
  readonly script_relative_path: string
}
interface RenameScopeRegistration {
  readonly tool: ToolName
  readonly description: string
  readonly scope: VariableRefactorKind
}

/** @anchor mcp-workspace-query */
export class McpRefactors {
  private static readonly optIn: z.ZodDefault<z.ZodBoolean> = z.boolean().default(false)
  private static readonly renameEntries: z.ZodType<RenameEntry[]> = z
    .array(
      z.strictObject({
        old_name: McpToolProtocol.originalName,
        new_name: McpToolProtocol.originalName,
      }),
    )
    .min(1)

  private constructor(
    private readonly protocol: McpToolProtocol,
    private readonly host: Host,
  ) {}

  public static register(protocol: McpToolProtocol, host: Host): void {
    const refactors: McpRefactors = new McpRefactors(protocol, host)
    refactors.registerScriptRefactors()
    refactors.registerVariableRefactors()
    refactors.registerCanvasRefactors()
  }

  private registerScriptRefactors(): void {
    const scriptTarget: ScriptTargetFields = {
      device_relative_path: McpToolProtocol.devicePath,
      script_group: McpToolProtocol.originalName,
      script_name: McpToolProtocol.originalName,
    }
    this.registerRefactor(
      ToolName.deleteRepositoryScript,
      '删除没有零件引用的仓库脚本及其 GUID 文件。',
      {
        target_guid: z.string().min(1),
      },
      (input: GuidRefactorInput): Parameters<Host['applyRefactor']>[0] => ({
        kind: 'delete-repository-script',
        guid: input.target_guid,
      }),
    )
    this.registerRefactor(
      ToolName.deleteScript,
      '删除零件中的内联脚本，或解除该零件对仓库脚本的引用。默认拒绝删除仍被调用的脚本。',
      {
        ...scriptTarget,
        force: McpRefactors.optIn.describe('设为 true 跳过调用引用检查。'),
      },
      (input: DeleteScriptInput): Parameters<Host['applyRefactor']>[0] => ({
        kind: 'delete-device-script',
        ...McpRefactors.deviceScriptTarget(input),
        force: input.force,
      }),
    )
    this.registerRefactor(
      ToolName.linkRepositoryScript,
      '按 GUID 将零件脚本绑定到仓库脚本。替换既有条目需要 force。',
      {
        ...scriptTarget,
        target_guid: z.string().min(1),
        force: McpRefactors.optIn.describe('设为 true 可替换已有脚本条目。'),
      },
      (input: LinkRepositoryInput): Parameters<Host['applyRefactor']>[0] => ({
        kind: 'link-repository-script',
        ...McpRefactors.deviceScriptTarget(input),
        guid: input.target_guid,
        force: input.force,
      }),
    )
    this.registerRefactor(
      ToolName.exportRepositoryScript,
      '将内联脚本导出为独立仓库脚本，并将原零件条目改为 GUID 引用。',
      { ...scriptTarget },
      (input: DeviceScriptInput): Parameters<Host['applyRefactor']>[0] => ({
        kind: 'export-repository-script',
        ...McpRefactors.deviceScriptTarget(input),
      }),
    )
    this.registerRefactor(
      ToolName.renameScript,
      '重命名脚本，同步清单及已解析的 Act 调用。',
      {
        script_relative_path: McpToolProtocol.workspacePath,
        new_name: McpToolProtocol.originalName,
      },
      (input: RenameScriptInput): Parameters<Host['applyRefactor']>[0] => ({
        kind: 'rename-script',
        scriptRelativePath: input.script_relative_path,
        newName: input.new_name,
      }),
    )
  }

  private static deviceScriptTarget(input: DeviceScriptInput): DeviceScriptTarget {
    return {
      deviceRelativePath: input.device_relative_path,
      groupName: input.script_group,
      scriptName: input.script_name,
    }
  }

  private registerVariableRefactors(): void {
    const renameScopes: readonly RenameScopeRegistration[] = [
      {
        tool: ToolName.renameLocalVariable,
        description:
          '批量重命名单个 .code 脚本的局部变量。直接传入原始变量名；所有改名通过后才写回。',
        scope: VariableRefactorKind.RenameLocalVariable,
      },
      {
        tool: ToolName.renameGlobalVariable,
        description: '批量重命名零件的全局变量并更新内联脚本引用。仓库脚本仍保留原内容。',
        scope: VariableRefactorKind.RenameGlobalVariable,
      },
    ]
    for (const registration of renameScopes) this.registerVariableRename(registration)
    this.registerRefactor(
      ToolName.promoteVariable,
      '以指定脚本的局部变量为依据，向零件全局变量表添加同名同类型声明；脚本文件保持原样。',
      {
        script_group_path: McpToolProtocol.workspacePath.describe(
          '脚本组目录，例如 主地图.map_/123/scripts。',
        ),
        script_name: McpToolProtocol.originalName,
        var_name: McpToolProtocol.originalName,
        allow_other_usages: McpRefactors.optIn.describe(
          '设为 true 可接受同名同类型的其他局部声明。',
        ),
      },
      (input: PromoteVariableInput): Parameters<Host['applyRefactor']>[0] => ({
        kind: 'promote-variable',
        groupRelativePath: input.script_group_path,
        scriptName: input.script_name,
        variableName: input.var_name,
        allowOtherUsages: input.allow_other_usages,
      }),
    )
    this.registerRefactor(
      ToolName.removeGlobalVariables,
      '移除零件的全局变量声明。默认拒绝移除仍被使用的变量。',
      {
        device_relative_path: McpToolProtocol.devicePath,
        var_names: z.array(McpToolProtocol.originalName).min(1),
        require_no_refs: z
          .boolean()
          .default(true)
          .describe('默认要求没有引用；设为 false 可直接移除声明，调用方需要处理剩余引用。'),
      },
      (input: RemoveVariablesInput): Parameters<Host['applyRefactor']>[0] => ({
        kind: 'remove-global-variables',
        deviceRelativePath: input.device_relative_path,
        names: input.var_names,
        requireNoRefs: input.require_no_refs,
      }),
    )
  }

  private registerVariableRename(registration: RenameScopeRegistration): void {
    const { tool, description, scope }: RenameScopeRegistration = registration
    if (scope === VariableRefactorKind.RenameLocalVariable) {
      this.registerRefactor(
        tool,
        description,
        {
          script_relative_path: McpToolProtocol.workspacePath,
          renames: McpRefactors.renameEntries,
        },
        (input: LocalVariableRenameInput): RefactorActions['rename-local-variable'] => ({
          kind: scope,
          scriptRelativePath: input.script_relative_path,
          renames: McpRefactors.symbolRenames(input.renames),
        }),
      )
      return
    }
    this.registerRefactor(
      tool,
      description,
      { device_relative_path: McpToolProtocol.devicePath, renames: McpRefactors.renameEntries },
      (input: VariableRenameInput & OutlineQuery): RefactorActions['rename-global-variable'] => ({
        kind: VariableRefactorKind.RenameGlobalVariable,
        deviceRelativePath: input.device_relative_path,
        renames: McpRefactors.symbolRenames(input.renames),
      }),
    )
  }

  private static symbolRenames(entries: readonly RenameEntry[]): readonly SymbolRename[] {
    return entries.map(({ old_name, new_name }: RenameEntry): SymbolRename => ({
      oldName: old_name,
      newName: new_name,
    }))
  }

  private registerCanvasRefactors(): void {
    const canvasLine: CanvasLineFields = {
      script_relative_path: McpToolProtocol.workspacePath,
      line: z
        .number()
        .int()
        .positive()
        .describe('原始 BeScript .code 文件中创建 Canvas 的行号，从 1 计数。'),
    }
    this.registerCanvasConversion(
      ToolName.extractCanvas,
      '提取指定原始 BeScript 行的内联 Canvas。',
      canvasLine,
      (call: CanvasCall): RefactorActions['extract-canvas'] => ({
        kind: 'extract-canvas',
        ...call,
      }),
    )
    this.registerRefactor(
      ToolName.bindCanvasPath,
      '按路径替换指定原始 BeScript 行的 Canvas 引用。',
      {
        ...canvasLine,
        source_canvas_relative_path: McpToolProtocol.workspacePath,
      },
      (input: CanvasPathInput): RefactorActions['bind-canvas'] =>
        McpRefactors.bindCanvas(input, CanvasTargetKind.Path, input.source_canvas_relative_path),
    )
    this.registerRefactor(
      ToolName.bindCanvasGuid,
      '按 GUID 替换指定原始 BeScript 行的 Canvas 引用。',
      {
        ...canvasLine,
        target_guid: z.string().min(1),
      },
      (input: CanvasGuidInput): RefactorActions['bind-canvas'] =>
        McpRefactors.bindCanvas(input, CanvasTargetKind.Guid, input.target_guid),
    )
    this.registerCanvasConversion(
      ToolName.inlineCanvas,
      '将独立 Canvas 内联到指定原始 BeScript 行。最后一个引用移除时删除独立文件。',
      canvasLine,
      (call: CanvasCall): RefactorActions['inline-canvas'] => ({ kind: 'inline-canvas', ...call }),
    )
  }

  private registerCanvasConversion(
    tool: ToolName,
    description: string,
    fields: CanvasLineFields,
    action: (call: CanvasCall) => Parameters<Host['applyRefactor']>[0],
  ): void {
    this.registerRefactor(
      tool,
      description,
      { ...fields },
      (input: CanvasLineInput): Parameters<Host['applyRefactor']>[0] =>
        action(McpRefactors.canvasCall(input)),
    )
  }

  private static canvasCall(input: CanvasLineInput): CanvasCall {
    return { scriptRelativePath: input.script_relative_path, line: input.line }
  }

  private static bindCanvas(
    input: CanvasLineInput,
    kind: CanvasTargetKind,
    value: string,
  ): RefactorActions['bind-canvas'] {
    return { kind: 'bind-canvas', ...McpRefactors.canvasCall(input), target: { kind, value } }
  }

  private registerRefactor<Fields extends z.ZodRawShape>(
    tool: ToolName,
    description: string,
    fields: Fields,
    action: (input: z.output<z.ZodObject<Fields>>) => Parameters<Host['applyRefactor']>[0],
  ): void {
    const schema: z.ZodObject<Fields> = z.strictObject(fields)
    this.protocol.register(
      tool,
      description,
      schema,
      McpToolProtocol.patchOutput,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 工作区重构失败。
       */
      async (
        input: z.output<z.ZodObject<Fields>>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<McpPatchResult> => {
        const result: Awaited<ReturnType<Host['applyRefactor']>> = await this.host.applyRefactor(
          action(input),
          extra.signal,
          tool,
        )
        return McpPatchResult.fromResult(result, McpPatchScope.Workspace)
      },
    )
  }
}
