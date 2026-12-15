import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type {
  CallToolResult,
  ServerRequest,
  ServerNotification,
} from '@modelcontextprotocol/sdk/types.js'
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js'
import { z } from 'zod'
import { Option } from 'effect'
import { Failure, FailureGroup } from '@quillkit/host/failures'
import { PatchMatchFailure } from './PatchMatcher.ts'
import type { Host } from '@quillkit/host'
import { AsyncLocalStorage } from 'node:async_hooks'
import { ToolName, ToolDistribution, type ToolAudience } from './ToolAudience.ts'

export interface OutlineQuery {
  readonly device_relative_path: string
}
interface FailureLocation {
  readonly relativePath: string
  readonly line: Option.Option<number>
  readonly functionName: Option.Option<string>
}
interface EditDiagnostic {
  readonly message: string
  readonly relativePath: string
  readonly line: Option.Option<number>
}
interface DeviceIdentity {
  readonly id: number
}

export enum McpPatchScope {
  Target = 'target',
  Workspace = 'workspace',
}

export class McpPatchResult {
  private constructor(
    public readonly structuredContent: NonNullable<CallToolResult['structuredContent']>,
    public readonly content: CallToolResult['content'],
  ) {}

  public static fromTestSource(relativePath: string, written: boolean): McpPatchResult {
    return new McpPatchResult(
      written ? { changed_relative_paths: [relativePath] } : {},
      written ? [] : [{ type: 'text', text: '没有变更。' }],
    )
  }

  public static fromResult(
    result: Awaited<ReturnType<Host['patchView']>>,
    scope: McpPatchScope,
  ): McpPatchResult {
    const {
      diagnostics,
      diagnosticChanges,
      changedRelativePaths,
      previews,
      target,
    }: typeof result = result
    const ownsTarget: (relativePath: string) => boolean = (relativePath: string): boolean =>
      scope === McpPatchScope.Workspace ||
      relativePath === target.relativePath ||
      Option.exists(target.directoryRelativePath, (directoryRelativePath: string): boolean =>
        relativePath.startsWith(directoryRelativePath + '/'),
      )
    const content: CallToolResult['content'] = []
    if (!result.written && diagnostics.length === 0)
      content.push({ type: 'text', text: '没有变更。' })
    const previewSources: string[] = []
    for (const preview of previews) {
      if (!ownsTarget(preview.source)) continue
      previewSources.push(preview.source)
      for (const warning of preview.warnings)
        content.push({ type: 'text', text: preview.source + '：' + warning })
      content.push({
        type: 'image',
        mimeType: 'image/png',
        data: Buffer.from(preview.png).toString('base64'),
      })
    }
    const data: NonNullable<CallToolResult['structuredContent']> = McpPatchResult.diagnosticChanges(
      diagnosticChanges,
      ownsTarget,
    )
    if (diagnostics.length > 0)
      data.diagnostics = diagnostics.map(
        ({ message }: Pick<EditDiagnostic, 'message'>): string => message,
      )
    const targetPaths: readonly string[] = changedRelativePaths.filter(ownsTarget)
    if (targetPaths.length > 0) data.changed_relative_paths = targetPaths
    const otherFiles: number = changedRelativePaths.length - targetPaths.length
    if (otherFiles > 0) data.other_changed_file_count = otherFiles
    if (
      previewSources.length > 0 &&
      (previewSources.length !== 1 ||
        targetPaths.length !== 1 ||
        previewSources[0] !== targetPaths[0])
    )
      data.preview_sources = previewSources
    return new McpPatchResult(data, content)
  }

  private static diagnosticChanges(
    diagnosticChanges: Awaited<ReturnType<Host['patchView']>>['diagnosticChanges'],
    ownsTarget: (relativePath: string) => boolean,
  ): NonNullable<CallToolResult['structuredContent']> {
    const data: NonNullable<CallToolResult['structuredContent']> = {}
    const added: readonly EditDiagnostic[] = diagnosticChanges.added.filter(
      (entry: EditDiagnostic): boolean => ownsTarget(entry.relativePath),
    )
    const removed: readonly EditDiagnostic[] = diagnosticChanges.removed.filter(
      (entry: EditDiagnostic): boolean => ownsTarget(entry.relativePath),
    )
    if (added.length > 0) data.added_diagnostics = added.map(McpPatchResult.diagnostic)
    if (removed.length > 0) data.removed_diagnostics = removed.map(McpPatchResult.diagnostic)
    const otherDiagnostics: number =
      diagnosticChanges.added.length +
      diagnosticChanges.removed.length -
      added.length -
      removed.length
    if (otherDiagnostics > 0) data.other_diagnostic_change_count = otherDiagnostics
    return data
  }

  private static diagnostic(this: void, entry: EditDiagnostic): object {
    return {
      message: entry.message,
      relative_path: entry.relativePath,
      ...(Option.isSome(entry.line) ? { line: entry.line.value } : {}),
    }
  }
}

/** @anchor mcp-schema-result-convergence */
export class McpToolProtocol {
  private readonly allowedTools: ReadonlySet<ToolName>
  public constructor(
    private readonly server: McpServer,
    audience: ToolAudience,
  ) {
    this.allowedTools = ToolDistribution.forAudience(audience).mcp
  }
  public static readonly workspacePath: z.ZodString = z.string().min(1)
  public static readonly devicePath: z.ZodString = McpToolProtocol.workspacePath
  public static readonly originalName: z.ZodString = z.string().min(1)
  public static readonly requestSignal: AsyncLocalStorage<AbortSignal> = new AsyncLocalStorage()

  private static readonly diagnostic: z.ZodObject<z.ZodRawShape> = z.strictObject({
    message: z.string(),
    relative_path: z.string(),
    line: z.number().optional(),
  })

  public static readonly patchOutput: z.ZodType<object> = z.strictObject({
    diagnostics: z.array(z.string()).min(1).optional(),
    changed_relative_paths: z.array(z.string()).min(1).readonly().optional(),
    added_diagnostics: z.array(McpToolProtocol.diagnostic).min(1).optional(),
    removed_diagnostics: z.array(McpToolProtocol.diagnostic).min(1).optional(),
    preview_sources: z.array(z.string()).min(1).readonly().optional(),
    other_changed_file_count: z.number().int().positive().optional(),
    other_diagnostic_change_count: z.number().int().positive().optional(),
  })

  public register<Input, Output extends object, Result extends object>(
    name: ToolName,
    description: string,
    inputSchema: z.ZodType<Input>,
    outputSchema: z.ZodType<Output>,
    readOnlyHint: boolean,
    run: (
      input: Input,
      extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
    ) => Promise<Result>,
  ): void {
    if (!this.allowedTools.has(name)) return
    const { server }: McpToolProtocol = this
    server.registerTool<z.core.$ZodType<Output>, z.core.$ZodType<Input>>(
      name,
      {
        description,
        inputSchema,
        outputSchema,
        annotations: { readOnlyHint },
      },
      async (
        input: Input,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<CallToolResult> => {
        try {
          const httpSignal: Option.Option<AbortSignal> = Option.fromUndefinedOr(
            McpToolProtocol.requestSignal.getStore(),
          )
          const result: Result = await run(
            input,
            Option.isSome(httpSignal)
              ? { ...extra, signal: AbortSignal.any([extra.signal, httpSignal.value]) }
              : extra,
          )
          const response: CallToolResult =
            result instanceof McpPatchResult
              ? { structuredContent: result.structuredContent, content: result.content }
              : {
                  structuredContent: Object.assign<
                    NonNullable<CallToolResult['structuredContent']>,
                    object
                  >({}, result),
                  content: [],
                }
          const validation: z.ZodSafeParseResult<Output> = outputSchema.safeParse(
            response.structuredContent,
          )
          if (!validation.success) {
            server.server.onerror?.(validation.error)
            return McpToolProtocol.error('工具结果无法交付。请查看 QuillKit 宿主日志。')
          }
          return response
        } catch (cause: unknown) {
          if (cause instanceof Error) {
            server.server.onerror?.(cause)
            return McpToolProtocol.failureResult(cause)
          } else {
            throw cause
          }
        }
      },
    )
  }

  private static readonly failureAdvice: ReadonlyMap<string, string> = new Map([
    ['baseline-conflict', '工程内容已变化。请重新读取目标，核对后再提交修改。'],
    ['canvas-draw-node', 'Canvas 候选渲染失败，本次未写入。请检查图片资源、字体和节点配置后重试。'],
    ['view-not-found', '找不到视图。请核对 view_path 是否为相对于 temp/quillkit/ 的视图路径。'],
    ['target-exists', '目标已存在。请修改现有目标，或指定其他位置。'],
    [
      'game-test-missing',
      '找不到测试文件。请在 temp/quillkit/tests/ 新建 TS 文件，默认导出包含 view、method、inputs 和断言的对象，参见 Skill 的测试、调试与日志。',
    ],
    ['game-test-source', '测试用例必须是 temp/quillkit/tests/ 内的 TS 文件。'],
  ])
  private static readonly failureLocation: z.ZodType<FailureLocation> = z.object({
    relativePath: z.string(),
    line: z.number().optional().transform(Option.fromUndefinedOr),
    functionName: z.string().optional().transform(Option.fromUndefinedOr),
  })
  private static readonly missingParent: z.ZodObject<z.ZodRawShape> = z.object({
    parentRelativePath: z.string(),
  })
  private static readonly deviceIdentity: z.ZodType<DeviceIdentity> = z.object({ id: z.number() })
  private static readonly gameTestFailures: ReadonlySet<string> = new Set([
    'game-test-declaration',
    'game-test-view',
    'game-test-method',
    'game-test-syntax',
    'game-test-float',
    'game-test-global',
    'game-test-unsupported',
  ])

  private static failureResult(cause: Error): CallToolResult {
    if (cause instanceof PatchMatchFailure) return McpToolProtocol.error(cause.message)
    if (cause instanceof FailureGroup && cause.code === 'editing-validation')
      return McpToolProtocol.candidateFailure(cause.errors)
    return McpToolProtocol.error(
      cause instanceof Failure && typeof cause.code === 'string'
        ? McpToolProtocol.publicFailure(
            cause.code,
            cause.message,
            McpToolProtocol.failureDetails.parse(cause.details),
          )
        : McpToolProtocol.executionFailed,
    )
  }

  private static readonly executionFailed: string =
    '工具执行失败。请查看 QuillKit 宿主日志中的对应调用记录。'

  private static readonly failureDetails: z.ZodType<object> = z.looseObject({})

  /**
   * @fallback 错误码没有面向 MCP 客户端的专用建议时使用通用失败建议，具体错误仍随结果报告。
   */
  private static publicFailure(code: string, message: string, details: object): string {
    if (McpToolProtocol.gameTestFailures.has(code)) {
      const location: z.ZodSafeParseResult<FailureLocation> =
        McpToolProtocol.failureLocation.safeParse(details)
      if (!location.success) return message
      const { relativePath, line }: FailureLocation = location.data
      return relativePath + (Option.isSome(line) ? ':' + String(line.value) : '') + ' ' + message
    }
    if (code === 'carrier-view')
      return McpToolProtocol.missingParent.safeParse(details).success
        ? '载体父目录不存在。请选择已有目录。'
        : '新建视图的 name 和 kind 必须与视图文件名一致。'
    if (code === 'carrier-structure') {
      const duplicate: z.ZodSafeParseResult<DeviceIdentity> =
        McpToolProtocol.deviceIdentity.safeParse(details)
      return duplicate.success && message === '零件 ID 重复'
        ? `零件 ID ${String(duplicate.data.id)} 重复。请为每个零件指定唯一 ID。`
        : '载体结构无效。请核对零件 ID、类型和引用。'
    }
    return McpToolProtocol.failureAdvice.get(code) ?? McpToolProtocol.executionFailed
  }

  private static candidateFailure(errors: readonly Error[]): CallToolResult {
    const diagnostics: Set<string> = new Set()
    for (const error of errors) {
      if (!(error instanceof Failure)) continue
      const location: z.ZodSafeParseResult<FailureLocation> =
        McpToolProtocol.failureLocation.safeParse(error.details)
      if (!location.success) continue
      const { relativePath, line, functionName }: FailureLocation = location.data
      const position: string = Option.isSome(line)
        ? relativePath + ':' + String(line.value)
        : relativePath
      diagnostics.add(
        Option.isSome(functionName)
          ? `${position} 检查调用 ${functionName.value} 的目标方法。`
          : position + '：检查候选声明。',
      )
    }
    return McpToolProtocol.error(
      ['候选未写入。请检查编辑后的声明和方法引用。', ...diagnostics].join('\n'),
    )
  }

  private static error(text: string): CallToolResult {
    return { isError: true, content: [{ type: 'text', text }] }
  }
}
