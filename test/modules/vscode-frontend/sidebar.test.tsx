// @vitest-environment happy-dom
import assert from 'node:assert/strict'
import { expect, test, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Option } from 'effect'
import { Sidebar } from '../../../src/frontend/ui/Sidebar.tsx'
import { CallLog } from '../../../src/frontend/ui/CallLog.tsx'
import { BrowserHostBridge } from '../../../src/frontend/host_client/BrowserHostBridge.ts'
import type {
  SidebarStartupStage,
  SidebarState,
} from '../../../src/frontend/host_client/SidebarMessages.ts'
import { VersionStatus } from '../../../src/frontend/host_client/SidebarMessages.ts'

/** @anchor frontend-readonly-surface */
export class SidebarTest {
  private constructor() {}

  static {
    test('首次渲染后按宿主快照刷新阶段用时和确定进度', async (): Promise<void> => {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
      const requests: unknown[] = []
      vi.stubGlobal('acquireVsCodeApi', (): { postMessage: (message: unknown) => void } => ({
        postMessage: (message: unknown): void => {
          requests.push(message)
        },
      }))
      const element: HTMLDivElement = document.createElement('div')
      document.body.appendChild(element)
      const root: Root = createRoot(element)
      const receive: (
        status: string,
        stages: readonly SidebarStartupStage[],
      ) => Promise<void> = async (
        status: string,
        startupStages: readonly SidebarStartupStage[],
      ): Promise<void> => {
        const payload: SidebarState = {
          starting: true,
          status,
          startupStages,
          endpoint: '',
          version: '0.1.0',
          error: '',
          tools: [],
          toolStatistics: [],
          targets: [],
          sessions: [],
          update: { status: VersionStatus.Idle, label: '' },
        }
        await act(async (): Promise<void> => {
          window.dispatchEvent(new MessageEvent('message', { data: { kind: 'state', payload } }))
          await Promise.resolve()
        })
      }
      const scan: SidebarStartupStage = {
        label: '正在扫描工程…',
        elapsedMs: 20,
        progress: null,
      }
      const views: SidebarStartupStage = {
        label: '正在生成工程视图…',
        elapsedMs: 35,
        progress: { completed: 0, total: 4 },
      }
      try {
        await act(async (): Promise<void> => {
          root.render(<Sidebar bridge={BrowserHostBridge.connect()} />)
          await Promise.resolve()
        })
        expect(element.textContent).toContain('配置指引')
        expect(element.textContent).toContain('正在连接插件…')
        await receive(scan.label, [scan])
        expect(element.querySelector('progress')).toBeNull()
        expect(element.querySelector('time')?.textContent).toBe('20 ms')
        await receive(scan.label, [{ ...scan, elapsedMs: 320 }])
        expect(element.querySelector('time')?.textContent).toBe('320 ms')
        await receive(views.label, [{ ...scan, elapsedMs: 360 }, views])
        const bar: HTMLProgressElement = Option.getOrThrow(
          Option.fromNullishOr(element.querySelector('progress')),
        )
        expect([bar.value, bar.max]).toEqual([0, 4])
        await receive(views.label, [
          { ...scan, elapsedMs: 360 },
          { ...views, elapsedMs: 450, progress: { completed: 3, total: 4 } },
        ])
        expect([bar.value, bar.max]).toEqual([3, 4])
        expect(
          Array.from(
            element.querySelectorAll('time'),
            (time: HTMLTimeElement): string => time.textContent,
          ),
        ).toEqual(['360 ms', '450 ms'])
        expect(requests).toEqual([{ action: 'ready', target: null }])
      } finally {
        await act(async (): Promise<void> => {
          root.unmount()
          await Promise.resolve()
        })
        element.remove()
        vi.unstubAllGlobals()
      }
    })

    test('主页直接展示配置，独立调用记录页展开诊断并清空', async (): Promise<void> => {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
      const interactions: unknown[] = []
      vi.stubGlobal('acquireVsCodeApi', (): { postMessage: (message: unknown) => void } => ({
        postMessage: (message: unknown): void => {
          interactions.push(message)
        },
      }))
      const element: HTMLDivElement = document.createElement('div')
      document.body.appendChild(element)
      const root: Root = createRoot(element)
      try {
        await act(async (): Promise<void> => {
          root.render(<Sidebar bridge={BrowserHostBridge.connect()} />)
          await Promise.resolve()
        })
        assert.deepEqual(interactions, [{ action: 'ready', target: null }])
        assert.doesNotThrow((): void => {
          for (const data of [
            { type: 'unrelated' },
            { kind: 'state', payload: null },
            { kind: 'calls', payload: [{}] },
          ])
            window.dispatchEvent(new MessageEvent('message', { data }))
        })
        await act(async (): Promise<void> => {
          window.dispatchEvent(
            new MessageEvent('message', {
              data: {
                kind: 'state',
                payload: {
                  status: '示例工程',
                  endpoint: 'http://localhost:5050/mcp',
                  version: '0.1.0',
                  error: '',
                  tools: [
                    {
                      title: '工程与读取',
                      tools: [
                        {
                          name: 'read_entities_by_name',
                          title: '查找实体',
                          description: '按名称子串查找工程实体',
                          inputSchema:
                            '{"type":"object","properties":{"name_pattern":{"type":"string"}}}',
                          outputSchema:
                            '{"type":"object","properties":{"entities":{"type":"array"}}}',
                        },
                      ],
                    },
                  ],
                  toolStatistics: [
                    {
                      name: 'read_entities_by_name',
                      calls: 4,
                      successRate: 0.75,
                      latency: {
                        count: 4,
                        p50Ms: 2,
                        p95Ms: 8,
                        maxMs: 8,
                        canvasCacheHit: 0,
                        canvasCacheMiss: 0,
                        writtenBytes: 0,
                        viewCount: 0,
                        computedViewCount: 0,
                      },
                    },
                  ],
                  targets: [
                    {
                      id: 'codex',
                      title: 'Codex',
                      status: 'pending',
                      detail: '.codex/config.toml',
                      canApply: true,
                    },
                    {
                      id: 'workspaceFiles',
                      title: '工作区配置',
                      status: 'ready',
                      detail: '配置已就绪',
                      canApply: false,
                    },
                    {
                      id: 'pi',
                      title: 'Pi 配置',
                      status: 'blocked',
                      detail: 'Pi 扩展包尚未构建',
                      canApply: false,
                    },
                  ],
                  starting: false,
                  startupStages: [],
                  sessions: [],
                  update: { status: 'idle', label: '' },
                },
              },
            }),
          )
          await Promise.resolve()
        })
        assert.ok(element.textContent.includes('示例工程'))
        assert.ok(element.textContent.includes('http://localhost:5050/mcp'))
        assert.ok(element.textContent.includes('read_entities_by_name'))
        const tool: HTMLDetailsElement = Option.getOrThrow(
          Option.fromNullishOr(element.querySelector<HTMLDetailsElement>('.tk-tool')),
        )
        const toolHeading: HTMLElement = Option.getOrThrow(
          Option.fromNullishOr(tool.querySelector('summary')),
        )
        assert.equal(tool.open, false)
        expect(toolHeading.textContent).toContain('调用 4 次 · 成功率 75%')
        toolHeading.click()
        assert.equal(tool.open, true)
        expect(tool.textContent).toContain('按名称子串查找工程实体')
        assert.deepEqual(
          Array.from(tool.querySelectorAll('pre'), (section: HTMLElement): unknown =>
            JSON.parse(section.textContent),
          ),
          [
            { type: 'object', properties: { name_pattern: { type: 'string' } } },
            { type: 'object', properties: { entities: { type: 'array' } } },
          ],
        )
        toolHeading.click()
        assert.equal(tool.open, false)
        assert.equal(element.querySelectorAll('[role="alert"]').length, 0)
        assert.equal(element.querySelectorAll('main').length, 1)
        const configure: HTMLButtonElement = Option.getOrThrow(
          Option.fromNullishOr(element.querySelector<HTMLButtonElement>('.tk-targets button')),
        )
        await act(async (): Promise<void> => {
          configure.click()
          await Promise.resolve()
        })
        assert.deepEqual(interactions[1], { action: 'configure', target: 'codex' })
        assert.equal(
          element.querySelector('main')?.firstElementChild?.querySelector('h2')?.textContent,
          '配置指引',
        )
        assert.deepEqual(
          Array.from(
            element.querySelectorAll<HTMLButtonElement>('main button'),
            (button: HTMLButtonElement): string => button.textContent,
          ),
          ['检查更新', 'Codex需要写入', '工作区配置已就绪', 'Pi 配置当前不可用'],
        )
        for (const button of element.querySelectorAll<HTMLButtonElement>('.tk-setup-card:disabled'))
          button.click()
        assert.equal(interactions.length, 2)
        await act(async (): Promise<void> => {
          element.querySelector<HTMLButtonElement>('.tk-version button')?.click()
          await Promise.resolve()
        })
        assert.deepEqual(interactions.at(-1), { action: 'version', target: null })
        await act(async (): Promise<void> => {
          root.render(<CallLog connection={BrowserHostBridge.connectCallLog()} />)
          await Promise.resolve()
        })
        assert.equal(element.querySelector('main')?.getAttribute('aria-label'), '调用记录')
        assert.deepEqual(interactions.at(-1), { action: 'ready' })
        await act(async (): Promise<void> => {
          window.dispatchEvent(
            new MessageEvent('message', {
              data: {
                kind: 'calls',
                payload: [
                  {
                    id: 'one',
                    startedAt: 1767254400000,
                    durationMs: 2,
                    performance: {
                      durationMs: 2,
                      stages: [{ stage: 'view-read', count: 1, durationMs: 1, maxMs: 1 }],
                      work: {},
                    },
                    tool: 'preview_asset_slice',
                    status: 'canceled',
                    patch: null,
                    diagnostics: ['调用已中断'],
                    summary: {
                      kind: 'asset',
                      taskId: 'test-task',
                      candidateId: 'test-candidate',
                      status: 'preview-failed',
                      resourceGuids: [],
                    },
                  },
                  {
                    id: 'patch',
                    startedAt: 1767254400001,
                    durationMs: 3,
                    performance: null,
                    tool: 'patch_mech_view_multiedit',
                    status: 'failed',
                    diagnostics: ['没有命中'],
                    summary: null,
                    patch: {
                      viewRelativePath: 'layout.html',
                      edits: [
                        {
                          oldText: 'before\nold\nkeep\nx',
                          newText: 'before\nnew\nkeep\ny',
                          replaceAll: false,
                        },
                        { oldText: '', newText: '<canvas/>', replaceAll: true },
                      ],
                    },
                  },
                ],
              },
            }),
          )
          await Promise.resolve()
        })
        assert.ok(element.textContent.includes('已取消'))
        const details: HTMLDetailsElement = Option.getOrThrow(
          Option.fromNullishOr(
            element.querySelector<HTMLDetailsElement>('[data-component="call-details"]'),
          ),
        )
        await act(async (): Promise<void> => {
          details.open = true
          details.dispatchEvent(new Event('toggle'))
          await Promise.resolve()
        })
        const detail: HTMLPreElement = Option.getOrThrow(
          Option.fromNullishOr(element.querySelector('pre')),
        )
        assert.deepEqual(JSON.parse(detail.textContent), {
          status: 'canceled',
          diagnostics: ['调用已中断'],
          performance: {
            durationMs: 2,
            stages: [{ stage: 'view-read', count: 1, durationMs: 1, maxMs: 1 }],
            work: {},
          },
          summary: {
            kind: 'asset',
            taskId: 'test-task',
            candidateId: 'test-candidate',
            status: 'preview-failed',
            resourceGuids: [],
          },
        })
        const patch: HTMLDetailsElement = Option.getOrThrow(
          Option.fromUndefinedOr(Array.from(element.querySelectorAll('details'))[1]),
        )
        await act(async (): Promise<void> => {
          patch.open = true
          patch.dispatchEvent(new Event('toggle'))
          await Promise.resolve()
        })
        assert.equal(details.querySelector('[aria-label="差异"]'), null)
        assert.deepEqual(
          Array.from(
            patch.querySelectorAll('.tk-call-diff-line'),
            (row: Element): string => row.textContent,
          ),
          [' before', '-old', '+new', ' keep', '-x', '+y', '+<canvas/>'],
        )
        expect(patch.textContent).toContain('layout.html')
        // eslint-disable-next-line toolkit-test-regex/usage -- 核对操作名与修改数量之间的显示分隔空白。
        assert.match(patch.textContent, /Edit 2\s+replaceAll/)
        const copied: string[] = []
        vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(
          async (value: string): Promise<void> => {
            await Promise.resolve()
            copied.push(value)
          },
        )
        await act(async (): Promise<void> => {
          patch.querySelector<HTMLButtonElement>('.tk-call-copy')?.click()
          await Promise.resolve()
        })
        assert.equal(copied[0], patch.querySelector('pre')?.textContent)
        await act(async (): Promise<void> => {
          element.querySelector<HTMLButtonElement>('header button')?.click()
          await Promise.resolve()
        })
        assert.deepEqual(interactions.at(-1), { action: 'clear' })
        await act(async (): Promise<void> => {
          window.dispatchEvent(
            new MessageEvent('message', { data: { kind: 'calls', payload: [] } }),
          )
          await Promise.resolve()
        })
        assert.equal(element.querySelectorAll('details').length, 0)
        expect(element.textContent).toContain('暂无调用记录')
        await act(async (): Promise<void> => {
          root.render(<Sidebar bridge={BrowserHostBridge.connect()} />)
          await Promise.resolve()
        })
        await act(async (): Promise<void> => {
          window.dispatchEvent(
            new MessageEvent('message', {
              data: {
                kind: 'state',
                payload: {
                  status: '请打开包含 setting.json 的 CreatAI 工程',
                  endpoint: '',
                  version: '0.1.0',
                  error: '配置失败，请查看运行日志',
                  tools: [],
                  toolStatistics: [],
                  targets: [],
                  starting: false,
                  startupStages: [],
                  sessions: [],
                  update: { status: 'idle', label: '' },
                },
              },
            }),
          )
          await Promise.resolve()
        })
        const alert: Element = Option.getOrThrow(
          Option.fromNullishOr(element.querySelector('[role="alert"]')),
        )
        assert.equal(alert.textContent, '配置失败，请查看运行日志')
        assert.equal(element.querySelectorAll('.tk-targets button').length, 0)
      } finally {
        await act(async (): Promise<void> => {
          root.unmount()
          await Promise.resolve()
        })
        element.remove()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
      }
    })
  }
}
