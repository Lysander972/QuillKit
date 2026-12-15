import { fileURLToPath } from 'node:url'
import { Option } from 'effect'
import type {
  BeforeAgentStartEvent,
  ExtensionAPI,
  ResourcesDiscoverEvent,
  ExtensionHandler,
  ResourcesDiscoverResult,
} from '@earendil-works/pi-coding-agent'
import { DerivedViewPaths } from '@quillkit/host/project-model/derived-view-paths'
import type { PiWorkspace } from './PiWorkspace.ts'

/** @anchor pi-context-boundary */
export class PiContext {
  private constructor() {}

  /** @anchor pi-context-boundary */
  public static register(pi: ExtensionAPI, current: () => Option.Option<PiWorkspace>): void {
    pi.on(
      'resources_discover',
      (): ReturnType<ExtensionHandler<ResourcesDiscoverEvent, ResourcesDiscoverResult>> => {
        if (Option.isSome(current())) {
          // @non-manual-path Pi 和其它调用端使用同一份发布 Skill。
          return {
            skillPaths: [fileURLToPath(new URL('../../res/QuillKit/SKILL.md', import.meta.url))],
          }
        }
      },
    )
    pi.on('before_agent_start', (event: BeforeAgentStartEvent): void => {
      if (Option.isNone(current())) return
      const sections: BeforeAgentStartEvent['systemPromptOptions']['sections'] =
        event.systemPromptOptions.sections
      sections.quillkit = [
        '当前会话已启用 QuillKit 的 Pi 原生视图工具。按 QuillKit Skill 的 Pi 指引工作。',
        `用 read、edit、write 操作 ${DerivedViewPaths.viewsRelativePath}/ 下的虚拟文件，用 read 读取 ${DerivedViewPaths.rootRelativePath}/bescript_reference/sdk.ts 查询平台签名。`,
        '用 mcp__quillkit__* 工具查询实体、诊断和执行具名重构。通过实体的工程路径确定虚拟视图路径。',
        '用 write 新建独立 Canvas TSX 或完整替换视图。用 edit 精确修改视图，提交失败时遵照返回的诊断。',
      ].join('\n')
    })
  }
}
