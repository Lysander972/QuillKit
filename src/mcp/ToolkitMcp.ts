import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { z } from 'zod'
import { Option } from 'effect'
import { LogicalEntityKind } from '@quillkit/host/project-model/logical-entities'
import { Host } from '@quillkit/host'
import { Failure } from '@quillkit/host/failures'
import { DerivedViewPaths } from '@quillkit/host/project-model/derived-view-paths'
import { McpAssets } from './McpAssets.ts'
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js'
import type { ServerRequest, ServerNotification, Tool } from '@modelcontextprotocol/sdk/types.js'
import { PatchMatcher } from './PatchMatcher.ts'
import { McpToolProtocol, McpPatchResult, McpPatchScope } from './McpToolProtocol.ts'
import type { OutlineQuery } from './McpToolProtocol.ts'
import { McpRefactors } from './McpRefactors.ts'
import manifest from './package.json' with { type: 'json' }
import { ToolAudience, ToolName } from './ToolAudience.ts'
import { GraphDeviceKind, LanguageCallGraph } from '@quillkit/host/language-call-graph'
import { LintSeverity } from '@quillkit/host/lint-contracts'
import {
  CompilerSeverity,
  CompilerStatus,
  type TsCompilerDiagnostic,
} from '@quillkit/host/compiler-diagnostics'

interface GameTestFileAssertion {
  readonly name: string
  readonly expected: string
  readonly actual: string
  readonly passed: boolean
}

interface PatchInput {
  readonly old_string: string
  readonly new_string: string
  readonly replace_all: boolean
}
interface GameTestInput {
  readonly test_path: Option.Option<string>
  readonly test_paths: readonly string[]
}
interface NameQuery {
  readonly name_pattern: string
  readonly kinds: readonly LogicalEntityKind[]
  readonly limit: number
}
interface GuidQuery {
  readonly entity_guids: readonly string[]
}
interface DeviceGraphOptions {
  readonly description: string
  readonly maximum: number
  readonly defaultLimit: number
}
interface PatchFields {
  old_string: z.ZodString
  new_string: z.ZodString
  replace_all: z.ZodDefault<z.ZodBoolean>
}
interface PatchTarget {
  view_path: z.ZodString
}
interface MultiPatchFields extends PatchTarget {
  edits: z.ZodArray<z.ZodType<PatchInput>>
}
interface DiagnosticFields {
  message: z.ZodString
  line: z.ZodOptional<z.ZodNumber>
}
interface LintQueryFields {
  severity: z.ZodOptional<z.ZodEnum<typeof LintSeverity>>
  start: z.ZodDefault<z.ZodNumber>
  limit: z.ZodDefault<z.ZodNumber>
}
interface GraphQueryFields {
  device_path: z.ZodOptional<z.ZodString>
  limit: z.ZodDefault<z.ZodNumber>
}
interface ReorderFields {
  device_relative_path: z.ZodString
  outline: z.ZodOptional<z.ZodType<Option.Option.Value<Parameters<Host['reorderDevice']>[1]>>>
}
interface EntityLocation {
  readonly name: string
  readonly kind: LogicalEntityKind
  readonly relativePath: string
  readonly guid: Option.Option<string>
}
interface GraphResponse {
  readonly calls: Awaited<ReturnType<Host['readCallGraph']>>['calls']
  readonly methods: readonly object[]
}
interface MethodQuery {
  readonly method_name: string
}

/** @anchor mcp-workspace-query */
export class ToolkitMcp {
  private static readonly fileAssertion: z.ZodType<GameTestFileAssertion> =
    Host.gameTestFileAssertionSchema

  private static readonly viewInput: z.ZodString = z.string().min(1)
  private static readonly patchViewFields: PatchTarget = {
    view_path: ToolkitMcp.viewInput,
  }
  private static readonly patchFields: PatchFields = {
    old_string: z.string().describe('从当前视图复制待替换原文。'),
    new_string: z.string().describe('空字符串删除匹配片段。'),
    replace_all: z
      .boolean()
      .default(false)
      .describe('默认仅替换唯一匹配；设为 true 替换全部匹配。'),
  }

  private static readonly patchEdit: z.ZodType<PatchInput> = z.strictObject({
    ...ToolkitMcp.patchFields,
  })
  private static readonly graphMethods: z.ZodArray<z.ZodObject<z.ZodRawShape>> = z.array(
    z.strictObject({
      key: z.string(),
      deviceId: z.string(),
      name: z.string(),
      event: z.string().optional(),
    }),
  )
  private static readonly graphOutput: z.ZodObject<z.ZodRawShape> = z.strictObject({
    methods: ToolkitMcp.graphMethods,
    calls: z.array(
      z.strictObject({
        from: z.string(),
        to: z.string(),
        kind: LanguageCallGraph.edgeKindSchema,
        relativePath: z.string(),
        line: z.number().int(),
      }),
    ),
  })
  private static readonly methodListOutput: z.ZodObject<z.ZodRawShape> = z.strictObject({
    methods: ToolkitMcp.graphMethods,
  })
  private static readonly graphStats: z.ZodType<
    Awaited<ReturnType<Host['readCallGraph']>>['stats']
  > = z.strictObject({
    methods: z.number().int(),
    calls: z.number().int(),
    entries: z.number().int(),
    potentialDead: z.number().int(),
  })

  private static readonly entityKind: z.ZodEnum<typeof LogicalEntityKind> =
    z.enum(LogicalEntityKind)
  private static readonly byGuidInput: z.ZodType<GuidQuery> = z.strictObject({
    entity_guids: z
      .array(z.string().min(1))
      .min(1)
      .describe('直接传入工程中的 GUID，可一次查询多个。'),
  })

  private static readonly entitiesOutput: z.ZodObject<z.ZodRawShape> = z.strictObject({
    entities: z.array(
      z.strictObject({
        kind: ToolkitMcp.entityKind,
        name: z.string(),
        relativePath: z.string(),
        guid: z.string().optional(),
      }),
    ),
  })
  private static readonly outlineOutput: z.ZodObject<z.ZodRawShape> = z.strictObject({
    script_groups: z.array(
      z.strictObject({
        group_name: z.string(),
        event: z.string().optional(),
        scripts: z.array(
          z.strictObject({
            name: z.string(),
            private: z.boolean(),
            guid: z.string().optional(),
          }),
        ),
      }),
    ),
    global_variables: z.array(
      z.strictObject({
        name: z.string(),
        type: z.string(),
        comment: z.string().optional(),
      }),
    ),
  })
  private static readonly diagnosticFields: DiagnosticFields = {
    message: z.string(),
    line: z.number().int().optional(),
  }
  private static readonly toolLintDiagnostic: z.ZodObject<z.ZodRawShape> = z.strictObject({
    ...ToolkitMcp.diagnosticFields,
    severity: z.enum(LintSeverity),
    sourceRelativePath: z.string(),
    ruleId: z.string(),
  })
  private static readonly lintOutput: z.ZodObject<z.ZodRawShape> = z.strictObject({
    total: z.number().int(),
    diagnostics: z.array(ToolkitMcp.toolLintDiagnostic),
    tsc: z.strictObject({
      status: z.enum(CompilerStatus),
      total: z.number().int(),
      diagnostics: z.array(
        z.strictObject({
          code: z.string(),
          severity: z.enum(CompilerSeverity),
          ...ToolkitMcp.diagnosticFields,
          sourceRelativePath: z.string().optional(),
          column: z.number().int().optional(),
        }),
      ),
    }),
  })

  private static async graphResponse(
    current: Promise<Awaited<ReturnType<Host['readCallGraph']>>>,
  ): Promise<GraphResponse> {
    const { calls, methods }: Awaited<ReturnType<Host['readCallGraph']>> = await current
    return {
      calls,
      methods: methods.map(
        (method: Awaited<ReturnType<Host['readCallGraph']>>['methods'][number]): object => {
          const { event, ...identity }: typeof method = method
          return { ...identity, ...(Option.isSome(event) ? { event: event.value } : {}) }
        },
      ),
    }
  }

  /**
   * @anchor mcp-workspace-query
   * @throws {Failure<string, object>} 编辑集合为空、补丁未匹配或工作区失败。
   */
  private static async patch(
    host: Host,
    operation: ToolName,
    viewRelativePath: string,
    edits: readonly PatchInput[],
    extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
  ): Promise<McpPatchResult> {
    const patch: Option.Option.Value<NonNullable<Parameters<Host['patchView']>[4]>> = {
      viewRelativePath,
      edits: edits.map((edit: PatchInput): Parameters<typeof PatchMatcher.apply>[1][number] => ({
        oldText: edit.old_string,
        newText: edit.new_string,
        replaceAll: edit.replace_all,
      })),
    }
    const creation: Option.Option<string> = Option.filter(
      Option.fromUndefinedOr(edits[0]),
      (edit: PatchInput): boolean =>
        operation === ToolName.patch && edit.old_string === '' && !edit.replace_all,
    ).pipe(Option.map((edit: PatchInput): string => edit.new_string))
    const workspaceViewRelativePath: string = DerivedViewPaths.fromView(viewRelativePath)
    // 测试区存放普通 TS，补丁仅使用逐字符精确匹配。
    if (DerivedViewPaths.isTestSource(workspaceViewRelativePath)) {
      const written: boolean = await host.patchGameTestSource(
        workspaceViewRelativePath,
        /**
         * @anchor mcp-workspace-query
         * @throws {Failure<string, object>} 编辑集合为空或补丁未匹配。
         */
        (text: string): Promise<string> =>
          Promise.resolve(PatchMatcher.apply(text, patch.edits, (): void => {}, true)),
        creation,
        extra.signal,
        operation,
        Option.some(patch),
      )
      return McpPatchResult.fromTestSource(workspaceViewRelativePath, written)
    }
    const result: Awaited<ReturnType<Host['patchView']>> = await host.patchView(
      workspaceViewRelativePath,
      /**
       * @anchor mcp-workspace-query
       * @throws {Failure<string, object>} 编辑集合为空或补丁未匹配。
       */
      (
        view: Awaited<ReturnType<Host['readView']>>,
        applied: Parameters<Parameters<Host['patchView']>[1]>[1],
      ): Promise<string> => Promise.resolve(PatchMatcher.apply(view.text, patch.edits, applied)),
      extra.signal,
      operation,
      Option.some(patch),
      creation,
    )
    return McpPatchResult.fromResult(result, McpPatchScope.Target)
  }

  private constructor() {}

  /**
   * @anchor mcp-workspace-query
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  public static async listTools(host: Host): Promise<readonly Tool[]> {
    const server: McpServer = ToolkitMcp.create(host)
    const client: Client = new Client({ name: 'quillkit-sidebar', version: manifest.version })
    const [clientTransport, serverTransport]: [InMemoryTransport, InMemoryTransport] =
      InMemoryTransport.createLinkedPair()
    try {
      await server.connect(serverTransport)
      await client.connect(clientTransport)
      return (await client.listTools()).tools
    } finally {
      await Promise.all([client.close(), server.close()])
    }
  }

  /**
   * @anchor mcp-workspace-query
   * @anchor mcp-read-tool-migration
   * @anchor mcp-schema-result-convergence
   * @anchor pi-read-closure-reservation
   * @throws {Failure<"host", {}>} Host 已关闭。
   */
  public static create(host: Host, audience: ToolAudience = ToolAudience.Mcp): McpServer {
    const server: McpServer = new McpServer(
      { name: 'quillkit', version: manifest.version },
      {
        instructions:
          '路径相对工程根目录（.）并使用 /。view_path 相对 temp/quillkit/，例如 views/界面.tsx 或 bescript_reference/sdk.ts。零件目录示例：主地图.map_/123。字符串按原文传入，无需额外转义。',
      },
    )
    server.server.onerror = host.logMcpError.bind(host)
    const protocol: McpToolProtocol = new McpToolProtocol(server, audience)
    ToolkitMcp.registerGameTests(protocol, host)
    ToolkitMcp.registerPatches(protocol, host)
    ToolkitMcp.registerEntityQueries(protocol, host)
    ToolkitMcp.registerAnalysisQueries(protocol, host)
    ToolkitMcp.registerDeviceOutline(protocol, host)
    McpRefactors.register(protocol, host)
    McpAssets.register(protocol, host)
    return server
  }

  /** @anchor game-test-mcp */
  private static registerGameTests(protocol: McpToolProtocol, host: Host): void {
    const input: z.ZodType<GameTestInput> = z.strictObject({
      test_path: McpToolProtocol.workspacePath.optional().transform(Option.fromUndefinedOr),
      test_paths: z.array(McpToolProtocol.workspacePath).default([]),
    })
    const resultOutput: z.ZodObject = z.strictObject({
      passed: z.boolean(),
      test_path: z.string(),
      test_line: z.number(),
      view_path: z.string(),
      view_line: z.number(),
      method: z.string(),
      expected: z.number().optional(),
      actual: z.number().optional(),
      skipped: z
        .array(
          z.strictObject({
            call: z.string(),
            relativePath: z.string(),
            line: z.number().int().positive(),
            stack: z.array(z.string()),
            asyncKind: z.enum(['sync', 'sdk', 'custom', 'delay', 'act']),
          }),
        )
        .optional(),
      skipped_more: z.record(z.string(), z.int().positive()).optional(),
      globals: z
        .array(z.intersection(ToolkitMcp.fileAssertion, z.strictObject({ type: z.string() })))
        .optional(),
      files: z.array(ToolkitMcp.fileAssertion).optional(),
      file_writes: z.array(Host.gameTestFileWriteSchema).optional(),
    })
    const output: z.ZodType<object> = resultOutput.partial().extend({
      passed: z.boolean(),
      results: z.array(resultOutput).optional(),
    })
    protocol.register(
      ToolName.gameTests,
      'test_paths 为测试文件路径列表，空列表或省略时执行测试区全部 TS 文件。仅执行单帧同步脚本。默认严格，未模拟调用报告调用链。strict:false 跳过独立调用，异步入口或依赖跳过结果时失败。skipped 最多列 5 条，其余按种类汇总。范围见 SDK @mockSupport。',
      input,
      output,
      true,
      /**
       * @anchor game-test-mcp
       * @throws {Failure<"game-test-missing", {}>} 找不到测试文件。
       * @throws {import('@quillkit/host/failures').QuillKitException} 测试执行失败。
       */
      async (
        { test_path, test_paths }: GameTestInput,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<object> => {
        const paths: readonly string[] = Option.isNone(test_path)
          ? test_paths.length === 0
            ? await host.gameTestSources(extra.signal, ToolName.gameTests)
            : test_paths
          : [test_path.value]
        if (paths.length === 0) throw new Failure('game-test-missing', '找不到测试文件', {})
        const results: object[] = []
        let passed: boolean = true
        for (const path of paths) {
          const result: Awaited<ReturnType<Host['runGameTest']>> = await host.runGameTest(
            path,
            extra.signal,
            ToolName.gameTests,
          )
          passed = passed && result.passed
          results.push(ToolkitMcp.gameTestResult(result))
        }
        return Option.isNone(test_path)
          ? { passed, results }
          : Option.getOrThrow(Option.fromUndefinedOr(results[0]))
      },
    )
  }

  /**
   * @fallback 每个跳过类别首次出现时从零计数。
   */
  private static gameTestResult(input: Awaited<ReturnType<Host['runGameTest']>>): object {
    const { expected, actual, globals, files, file_writes, skipped, ...result }: typeof input =
      input
    const counts: Map<string, number> = new Map()
    for (const call of skipped.slice(5))
      counts.set(call.asyncKind, (counts.get(call.asyncKind) ?? 0) + 1)
    return {
      ...result,
      ...(Option.isSome(expected) ? { expected: expected.value } : {}),
      ...(Option.isSome(actual) ? { actual: actual.value } : {}),
      ...(globals.length > 0 ? { globals } : {}),
      ...(skipped.length > 0 ? { skipped: skipped.slice(0, 5) } : {}),
      ...(counts.size > 0 ? { skipped_more: Object.fromEntries(counts) } : {}),
      ...(files.length > 0 ? { files } : {}),
      ...(file_writes.length > 0 ? { file_writes } : {}),
    }
  }

  private static registerPatches(protocol: McpToolProtocol, host: Host): void {
    const patchInput: z.ZodObject<Readonly<PatchFields & PatchTarget>> = z.strictObject({
      ...ToolkitMcp.patchFields,
      ...ToolkitMcp.patchViewFields,
    })
    // jscpd:ignore-start — 单条与批量补丁各有独立输入 schema。
    protocol.register(
      ToolName.patch,
      '修改一段视图原文。新建地图、机械或 Canvas 时使用空 old_string 和完整新正文。',
      patchInput,
      McpToolProtocol.patchOutput,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 视图补丁失败。
       */
      (
        input: z.output<typeof patchInput>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): ReturnType<typeof ToolkitMcp.patch> =>
        ToolkitMcp.patch(host, ToolName.patch, input.view_path, [input], extra),
    )
    // jscpd:ignore-end
    const multieditInput: z.ZodObject<Readonly<MultiPatchFields>> = z.strictObject({
      ...ToolkitMcp.patchViewFields,
      edits: z.array(ToolkitMcp.patchEdit).min(1),
    })
    protocol.register(
      ToolName.multiedit,
      '按顺序修改同一视图。每项匹配上一步的结果，整组通过才写入。',
      multieditInput,
      McpToolProtocol.patchOutput,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 视图补丁失败。
       */
      (
        input: z.output<typeof multieditInput>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): ReturnType<typeof ToolkitMcp.patch> =>
        ToolkitMcp.patch(host, ToolName.multiedit, input.view_path, input.edits, extra),
    )
  }

  private static registerEntityQueries(protocol: McpToolProtocol, host: Host): void {
    const byNameInput: z.ZodType<NameQuery> = z.strictObject({
      name_pattern: z.string().min(1).describe('区分大小写。'),
      kinds: z
        .array(ToolkitMcp.entityKind)
        .default([])
        .describe('实体类型筛选；省略或传空数组时查询所有类型。'),
      limit: z.number().int().positive().max(200).default(50),
    })
    ToolkitMcp.registerEntityQuery(
      protocol,
      host,
      ToolName.byName,
      '按名称子串查找工程实体。正则符号按普通字符处理。',
      byNameInput,
      (input: NameQuery): Parameters<Host['findEntities']>[0] => ({
        kind: 'name',
        pattern: input.name_pattern,
        kinds: input.kinds,
        limit: input.limit,
      }),
    )
    ToolkitMcp.registerEntityQuery<GuidQuery>(
      protocol,
      host,
      ToolName.byGuid,
      '按原始 GUID 查找有 GUID 的工程实体，例如地图、机械和 Canvas。零件请按名称查找。',
      ToolkitMcp.byGuidInput,
      (input: GuidQuery): Parameters<Host['findEntities']>[0] => ({
        kind: 'guid',
        guids: input.entity_guids,
      }),
    )
    const outlineInput: z.ZodType<OutlineQuery> = z.strictObject({
      device_relative_path: McpToolProtocol.devicePath,
    })
    protocol.register(
      ToolName.outline,
      '读取零件的脚本组、仓库引用和全局变量。各组 scripts 按工程顺序排列。',
      outlineInput,
      ToolkitMcp.outlineOutput,
      true,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 读取零件大纲失败。
       */
      async (
        { device_relative_path }: OutlineQuery,
        { signal }: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<object> => {
        const outline: Awaited<ReturnType<Host['readOutline']>> = await host.readOutline(
          device_relative_path,
          signal,
          ToolName.outline,
        )
        return {
          script_groups: outline.groups.map(
            (group: Awaited<ReturnType<Host['readOutline']>>['groups'][number]): object => ({
              group_name: group.group_name,
              ...(Option.isSome(group.event) ? { event: group.event.value } : {}),
              scripts: group.scripts.map(
                (
                  script: Awaited<
                    ReturnType<Host['readOutline']>
                  >['groups'][number]['scripts'][number],
                ): object => ({
                  name: script.name,
                  private: script.private,
                  ...(Option.isSome(script.guid) ? { guid: script.guid.value } : {}),
                }),
              ),
            }),
          ),
          global_variables: outline.globals.map(
            (variable: Awaited<ReturnType<Host['readOutline']>>['globals'][number]): object => ({
              name: variable.name,
              type: variable.type,
              ...(Option.isSome(variable.comment) ? { comment: variable.comment.value } : {}),
            }),
          ),
        }
      },
    )
  }

  private static registerEntityQuery<Input>(
    protocol: McpToolProtocol,
    host: Host,
    name: ToolName,
    description: string,
    schema: z.ZodType<Input>,
    query: (input: Input) => Parameters<Host['findEntities']>[0],
  ): void {
    protocol.register(
      name,
      description,
      schema,
      ToolkitMcp.entitiesOutput,
      true,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 查找工程实体失败。
       */
      async (
        input: Input,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<object> => {
        const matches: Awaited<ReturnType<Host['findEntities']>> = await host.findEntities(
          query(input),
          extra.signal,
          name,
        )
        return {
          entities: matches.map(({ name, kind, relativePath, guid }: EntityLocation): object => ({
            name,
            kind,
            relativePath,
            ...(Option.isSome(guid) ? { guid: guid.value } : {}),
          })),
        }
      },
    )
  }

  private static registerAnalysisQueries(protocol: McpToolProtocol, host: Host): void {
    const lintInput: z.ZodObject<Readonly<LintQueryFields>> = z.strictObject({
      severity: z.enum(LintSeverity).optional(),
      start: z.number().int().positive().default(1).describe('从第几条开始，从 1 计数。'),
      limit: z.number().int().positive().default(100).describe('每组诊断最多返回多少条。'),
    })
    protocol.register(
      ToolName.lint,
      '读取脚本、调用图、Canvas 文字可见性及 TypeScript 编译诊断，可按严重程度过滤和分页。',
      lintInput,
      ToolkitMcp.lintOutput,
      true,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 读取诊断失败。
       */
      async (
        input: z.output<typeof lintInput>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<object> => {
        const result: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
          extra.signal,
          ToolName.lint,
        )
        const severity: Option.Option<LintSeverity> = Option.fromUndefinedOr(input.severity)
        const offset: number = input.start - 1
        const end: number = offset + input.limit
        const diagnostics: typeof result.diagnostics = result.diagnostics.filter(
          (item: Awaited<ReturnType<Host['readDiagnostics']>>['diagnostics'][number]): boolean =>
            Option.isNone(severity) || item.severity === severity.value,
        )
        const compilerDiagnostics: typeof result.tsc.diagnostics = result.tsc.diagnostics.filter(
          (item: (typeof result.tsc.diagnostics)[number]): boolean =>
            Option.isNone(severity) ||
            (severity.value === LintSeverity.Info && item.severity === CompilerSeverity.Info) ||
            (severity.value === LintSeverity.Warning &&
              item.severity === CompilerSeverity.Warning) ||
            (severity.value === LintSeverity.Error && item.severity === CompilerSeverity.Error),
        )
        return {
          total: diagnostics.length,
          diagnostics: diagnostics
            .slice(offset, end)
            .map(
              (
                item: Awaited<ReturnType<Host['readDiagnostics']>>['diagnostics'][number],
              ): object => ({
                ruleId: item.ruleId,
                severity: item.severity,
                message: item.message,
                sourceRelativePath: item.location.sourceRelativePath,
                ...(Option.isSome(item.location.line) ? { line: item.location.line.value } : {}),
              }),
            ),
          tsc: {
            status: result.tsc.status,
            total: compilerDiagnostics.length,
            diagnostics: compilerDiagnostics
              .slice(offset, end)
              .map(
                ({
                  sourceRelativePath,
                  line,
                  column,
                  ...diagnostic
                }: TsCompilerDiagnostic): object => ({
                  ...diagnostic,
                  ...(Option.isSome(sourceRelativePath)
                    ? { sourceRelativePath: sourceRelativePath.value }
                    : {}),
                  ...(Option.isSome(line) ? { line: line.value } : {}),
                  ...(Option.isSome(column) ? { column: column.value } : {}),
                }),
              ),
          },
        }
      },
    )
    const callsInput: z.ZodType<MethodQuery> = z.strictObject({
      method_name: z.string().min(1),
    })
    protocol.register(
      ToolName.calls,
      '按原始方法名读取所有同名方法的调用者与被调用者。',
      callsInput,
      ToolkitMcp.graphOutput,
      true,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 读取调用图失败。
       */
      (
        input: MethodQuery,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<GraphResponse> =>
        ToolkitMcp.graphResponse(
          host.readCallGraph(
            { kind: 'calls', name: input.method_name },
            extra.signal,
            ToolName.calls,
          ),
        ),
    )
    const statsInput: z.ZodType<Record<string, never>> = z.strictObject({})
    protocol.register(
      ToolName.stats,
      '读取调用图统计。',
      statsInput,
      ToolkitMcp.graphStats,
      true,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 读取调用图失败。
       */
      async (
        _input: Record<string, never>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<z.output<typeof ToolkitMcp.graphStats>> =>
        (await host.readCallGraph({ kind: 'stats' }, extra.signal, ToolName.stats)).stats,
    )
    ToolkitMcp.registerDeviceGraphQuery(protocol, host, GraphDeviceKind.Dead, {
      description:
        '列出从已识别入口不可达的方法，供排查潜在死代码。动态调用可能在运行时到达这些方法。',
      maximum: 200,
      defaultLimit: 50,
    })
    ToolkitMcp.registerDeviceGraphQuery(protocol, host, GraphDeviceKind.Entries, {
      description: '读取事件和已解析的回调入口。',
      maximum: 100,
      defaultLimit: 20,
    })
  }

  private static registerDeviceGraphQuery(
    protocol: McpToolProtocol,
    host: Host,
    kind: GraphDeviceKind,
    options: DeviceGraphOptions,
  ): void {
    const name: ToolName = kind === GraphDeviceKind.Dead ? ToolName.dead : ToolName.entries
    const schema: z.ZodObject<Readonly<GraphQueryFields>> = z.strictObject({
      device_path: McpToolProtocol.devicePath.optional().describe('省略时查询整个工程。'),
      limit: z.number().int().min(1).max(options.maximum).default(options.defaultLimit),
    })
    protocol.register(
      name,
      options.description,
      schema,
      ToolkitMcp.methodListOutput,
      true,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 读取调用图失败。
       */
      async (
        input: z.output<typeof schema>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<object> => ({
        methods: (
          await ToolkitMcp.graphResponse(
            host.readCallGraph(
              {
                kind,
                deviceRelativePath: Option.fromUndefinedOr(input.device_path),
                limit: input.limit,
              },
              extra.signal,
              name,
            ),
          )
        ).methods,
      }),
    )
  }

  private static registerDeviceOutline(protocol: McpToolProtocol, host: Host): void {
    const outline: z.ZodType<Option.Option.Value<Parameters<Host['reorderDevice']>[1]>> = z.object({
      script_groups: z.array(
        z.object({
          group_name: McpToolProtocol.originalName,
          ordered_names: z.array(McpToolProtocol.originalName),
        }),
      ),
      global_variables: z.array(z.object({ name: McpToolProtocol.originalName })),
    })
    const reorderInput: z.ZodObject<Readonly<ReorderFields>> = z.strictObject({
      device_relative_path: McpToolProtocol.devicePath,
      outline: outline.optional(),
    })
    protocol.register(
      ToolName.reorder,
      '调整零件脚本和全局变量顺序。用各组 scripts 的原始名称填写 ordered_names，保留所有成员。省略 outline 时按名称排序。',
      reorderInput,
      McpToolProtocol.patchOutput,
      false,
      /**
       * @anchor mcp-workspace-query
       * @throws {import('@quillkit/host/failures').QuillKitException} 调整零件顺序失败。
       */
      async (
        input: z.output<typeof reorderInput>,
        extra: RequestHandlerExtra<ServerRequest, ServerNotification>,
      ): Promise<McpPatchResult> => {
        const result: Awaited<ReturnType<Host['reorderDevice']>> = await host.reorderDevice(
          input.device_relative_path,
          Option.fromUndefinedOr(input.outline),
          extra.signal,
          ToolName.reorder,
        )
        return McpPatchResult.fromResult(result, McpPatchScope.Workspace)
      },
    )
  }
}
