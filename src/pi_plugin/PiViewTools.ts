import { Option } from 'effect'
import {
  createReadToolDefinition,
  createEditToolDefinition,
  createWriteToolDefinition,
  type ExtensionAPI,
  type ReadOperations,
  type ToolDefinition,
} from '@earendil-works/pi-coding-agent'
import type { Host } from '@quillkit/host'
import { DerivedViewPaths } from '@quillkit/host/project-model/derived-view-paths'
import { WorkspacePaths } from '@quillkit/host/project-model/paths'
import { FileTool, ToolDistribution } from '@quillkit/mcp/tool-audience'
import { Failure } from '@quillkit/host/failures'
import type { PiWorkspace } from './PiWorkspace.ts'

interface PiViewTarget {
  readonly viewRelativePath: string
  readonly host: Host
  readonly signal: AbortSignal
}

interface PiFileInput {
  readonly path: string
}

interface PiPathResolver {
  resolveToCwd(filePath: string, cwd: string): string
}

interface PiReadOperations
  extends Pick<ReadOperations, 'access'>, Pick<ReadOperations, 'readFile'> {}

/** @anchor pi-native-view-tools */
export class PiViewTools {
  private constructor() {}

  public static register(pi: ExtensionAPI, current: () => Option.Option<PiWorkspace>): void {
    const cwd: string = process.cwd()
    const inputPath: (input: PiFileInput) => string = (input: PiFileInput): string => input.path
    for (const tool of ToolDistribution.pi.files) {
      switch (tool) {
        case FileTool.Read:
          PiViewTools.registerTool(
            pi,
            current,
            createReadToolDefinition(cwd),
            inputPath,
            PiViewTools.readView,
          )
          break
        case FileTool.Edit:
          PiViewTools.registerTool(
            pi,
            current,
            createEditToolDefinition(cwd),
            inputPath,
            PiViewTools.editView,
          )
          break
        case FileTool.Write:
          PiViewTools.registerTool(
            pi,
            current,
            createWriteToolDefinition(cwd),
            inputPath,
            PiViewTools.writeView,
          )
          break
      }
    }
  }

  private static registerTool<Schema extends ToolDefinition['parameters'], Details, State>(
    pi: ExtensionAPI,
    current: () => Option.Option<PiWorkspace>,
    native: ToolDefinition<Schema, Details, State>,
    inputPath: (input: Parameters<ToolDefinition<Schema, Details, State>['execute']>[1]) => string,
    derived: (
      target: PiViewTarget,
      ...args: Parameters<ToolDefinition<Schema, Details, State>['execute']>
    ) => ReturnType<ToolDefinition<Schema, Details, State>['execute']>,
  ): void {
    pi.registerTool<Schema, Details, State>({
      ...native,
      execute:
        /**
         * @anchor pi-native-view-tools
         * @throws {import('@quillkit/host/failures').QuillKitException} 工作区路径或视图读写失败。
         */
        async (...args: Parameters<typeof native.execute>): ReturnType<typeof native.execute> => {
          const workspace: Option.Option<PiWorkspace> = current()
          if (Option.isNone(workspace)) return native.execute(...args)
          const viewRelativePath: Option.Option<string> = await PiViewTools.workspacePath(
            inputPath(args[1]),
            args[4].cwd,
            workspace.value.workspaceFullPath,
          )
          if (Option.isNone(viewRelativePath)) return native.execute(...args)
          const relativePath: string = viewRelativePath.value
          if (
            !DerivedViewPaths.contains(relativePath) &&
            (native.name === 'read' ||
              (!DerivedViewPaths.isTestFile(relativePath) &&
                !(await workspace.value.host.managesSource(relativePath))))
          )
            return native.execute(...args)
          return derived(
            {
              viewRelativePath: viewRelativePath.value,
              host: workspace.value.host,
              signal: workspace.value.signal(args[2]),
            },
            ...args,
          )
        },
    })
  }

  /**
   * @anchor pi-native-view-tools
   * @throws {Failure<string, object>} 读取派生视图失败。
   */
  private static async readView(
    this: void,
    { host, signal, viewRelativePath }: PiViewTarget,
    ...args: Parameters<ReturnType<typeof createReadToolDefinition>['execute']>
  ): ReturnType<ReturnType<typeof createReadToolDefinition>['execute']> {
    const { text }: Awaited<ReturnType<Host['readView']>> = await host.readView(
      viewRelativePath,
      signal,
      Option.some('pi.read'),
    )
    return createReadToolDefinition(args[4].cwd, {
      operations: PiViewTools.readOperations(text),
    }).execute(...args)
  }

  /**
   * @anchor pi-native-view-tools
   * @throws {Failure<"pi-view-edit", { diagnostics: string[]; }>} 视图未写入且存在诊断。
   * @throws {Failure<string, object>} 视图补丁失败。
   */
  private static async editView(
    this: void,
    target: PiViewTarget,
    ...args: Parameters<ReturnType<typeof createEditToolDefinition>['execute']>
  ): ReturnType<ReturnType<typeof createEditToolDefinition>['execute']> {
    const { host, signal, viewRelativePath }: PiViewTarget = target
    let patched: Option.Option<
      Awaited<ReturnType<ReturnType<typeof createEditToolDefinition>['execute']>>
    > = Option.none()
    const transform: (text: string) => Promise<string> = async (text: string): Promise<string> => {
      let updated: string = text
      const tool: ReturnType<typeof createEditToolDefinition> = createEditToolDefinition(
        args[4].cwd,
        {
          operations: {
            ...PiViewTools.readOperations(text),
            writeFile: (_fileFullPath: string, content: string): Promise<void> => {
              updated = content
              return Promise.resolve()
            },
          },
        },
      )
      patched = Option.some(await tool.execute(args[0], args[1], signal, args[3], args[4]))
      return updated
    }
    if (DerivedViewPaths.isTestFile(viewRelativePath)) {
      await host.patchGameTestSource(
        viewRelativePath,
        transform,
        Option.none(),
        signal,
        'pi.edit',
        Option.none(),
      )
      return Option.getOrThrow(patched)
    }
    const result: Awaited<ReturnType<Host['patchView']>> = DerivedViewPaths.contains(
      viewRelativePath,
    )
      ? await host.patchView(
          viewRelativePath,
          (view: Awaited<ReturnType<Host['readView']>>): Promise<string> => transform(view.text),
          signal,
          'pi.edit',
        )
      : await host.patchSource(viewRelativePath, transform, signal, 'pi.edit')
    return {
      ...Option.getOrThrow(patched),
      content: [{ type: 'text', text: PiViewTools.describe(result) }],
    }
  }

  /**
   * @anchor pi-native-view-tools
   * @throws {Failure<"pi-view-edit", { diagnostics: string[]; }>} 视图未写入且存在诊断。
   * @throws {Failure<string, object>} 视图写入失败。
   */
  private static async writeView(
    this: void,
    { host, signal, viewRelativePath }: PiViewTarget,
    ...args: Parameters<ReturnType<typeof createWriteToolDefinition>['execute']>
  ): ReturnType<ReturnType<typeof createWriteToolDefinition>['execute']> {
    const content: string = args[1].content
    if (DerivedViewPaths.isTestFile(viewRelativePath)) {
      const written: boolean = await host.patchGameTestSource(
        viewRelativePath,
        (): Promise<string> => Promise.resolve(content),
        Option.some(content),
        signal,
        'pi.write',
        Option.none(),
      )
      return {
        content: [{ type: 'text', text: written ? '测试源码已写入。' : '测试源码内容未变化。' }],
        details: undefined,
      }
    }
    const result: Awaited<ReturnType<Host['writeView']>> = DerivedViewPaths.contains(
      viewRelativePath,
    )
      ? await host.writeView(viewRelativePath, content, signal, 'pi.write')
      : await host.patchSource(
          viewRelativePath,
          (): Promise<string> => Promise.resolve(content),
          signal,
          'pi.write',
        )
    return {
      content: [{ type: 'text', text: PiViewTools.describe(result) }],
      details: undefined,
    }
  }

  private static readOperations(text: string): PiReadOperations {
    return {
      access: (): Promise<void> => Promise.resolve(),
      readFile: (): Promise<Buffer> => Promise.resolve(Buffer.from(text)),
    }
  }

  /**
   * @anchor pi-native-view-tools
   * @module-path-exempt 固定版本 Pi 原生路径解析器随实际安装的宿主包定位。
   * @throws {Failure<string, object>} 文件路径不是绝对路径。
   */
  private static async workspacePath(
    filePath: string,
    cwd: string,
    workspaceFullPath: string,
  ): Promise<Option.Option<string>> {
    // Pi 1.7.0 的根入口未导出原生工具共用的路径解析器。包清单固定该版本。
    const entry: string = import.meta.resolve('@earendil-works/pi-coding-agent')
    const resolver: PiPathResolver = await import(
      new URL('./core/tools/path-utils.js', entry).href
    ).then((api: PiPathResolver): PiPathResolver => api)
    const resolved: string = resolver.resolveToCwd(filePath, cwd)
    return WorkspacePaths.fromFullPath(workspaceFullPath, resolved)
  }

  /**
   * @anchor pi-native-view-tools
   * @throws {Failure<"pi-view-edit", { diagnostics: string[]; }>} 视图未写入且存在诊断。
   */
  private static describe(result: Awaited<ReturnType<Host['patchView']>>): string {
    const diagnostics: string[] = result.diagnostics.map(
      (entry: (typeof result)['diagnostics'][number]): string =>
        `${entry.subjectId}: ${entry.message}`,
    )
    if (!result.written && diagnostics.length > 0)
      throw new Failure('pi-view-edit', diagnostics.join('\n'), { diagnostics })
    return [result.written ? '视图修改已写回游戏工程。' : '视图内容未变化。', ...diagnostics].join(
      '\n',
    )
  }
}
