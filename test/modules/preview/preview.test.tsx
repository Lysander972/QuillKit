// @vitest-environment happy-dom
import assert from 'node:assert/strict'
import { test, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Option } from 'effect'
import { PreviewPage } from '../../../src/preview/site/PreviewPage.tsx'
import { SidebarPreview } from '../../../src/preview/scenes/SidebarPreview.tsx'
import { PreviewScenario } from '../../../src/preview/scenes/PreviewScenario.ts'
import { BrowserHostBridge } from '../../../src/frontend/host_client/BrowserHostBridge.ts'
import type { SidebarConnection } from '../../../src/frontend/host_client/BrowserHostBridge.ts'

/**
 * @anchor preview-site
 * @anchor preview-browser
 */
export class PreviewPageTest {
  private constructor() {}

  static {
    test('正式侧栏场景完成一键配置', async (): Promise<void> => {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
      const bridge: SidebarConnection = PreviewScenario.connect(PreviewScenario.initial)
      vi.spyOn(BrowserHostBridge, 'connect').mockReturnValue(bridge)
      const element: HTMLDivElement = document.createElement('div')
      document.body.appendChild(element)
      const root: Root = createRoot(element)
      try {
        await act(async (): Promise<void> => {
          await Promise.resolve()
          root.render(<SidebarPreview />)
        })
        assert.ok(element.textContent.includes('水果切切切 · files'))
        assert.equal(element.querySelectorAll('iframe').length, 0)
        assert.ok(element.textContent.includes('MCP HTTP 地址'))
        const configure: HTMLButtonElement = Option.getOrThrow(
          Option.fromNullishOr(
            Array.from(element.querySelectorAll('button')).find(
              (button: HTMLButtonElement): boolean => button.textContent.includes('Codex'),
            ),
          ),
        )
        await act(async (): Promise<void> => {
          await Promise.resolve()
          configure.click()
        })
        assert.ok(element.textContent.includes('水果切切切 · Codex 模拟配置完成'))
        assert.equal(configure.disabled, true)
      } finally {
        await act(async (): Promise<void> => {
          await Promise.resolve()
          root.unmount()
        })
        element.remove()
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
      }
    })
    test('主页展示静态 Canvas 图片、开发步骤与架构入口', async (): Promise<void> => {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
      const element: HTMLDivElement = document.createElement('div')
      document.body.appendChild(element)
      const root: Root = createRoot(element)
      try {
        await act(async (): Promise<void> => {
          await Promise.resolve()
          root.render(<PreviewPage />)
        })
        const canvas: HTMLImageElement = Option.getOrThrow(
          Option.fromNullishOr(element.querySelector<HTMLImageElement>('#proof img')),
        )
        assert.equal(canvas.alt, '果园接力 Canvas 布局示例')
        assert.ok(canvas.src.endsWith('/canvas-demo.png'))
        assert.equal(element.querySelectorAll('iframe').length, 0)
        const architecture: HTMLAnchorElement = Option.getOrThrow(
          Option.fromNullishOr(
            element.querySelector<HTMLAnchorElement>('a[href="/QuillKit/architecture/"]'),
          ),
        )
        assert.equal(architecture.textContent, '查看工程结构 ↗')
        assert.ok(element.textContent.includes('找到计分事件'))
        const next: HTMLButtonElement = Option.getOrThrow(
          Option.fromNullishOr(element.querySelector<HTMLButtonElement>('[aria-label="下一张"]')),
        )
        await act(async (): Promise<void> => {
          await Promise.resolve()
          next.click()
        })
        assert.ok(element.textContent.includes('调整按钮'))
        assert.ok(element.textContent.includes('按钮宽 290'))
        await act(async (): Promise<void> => {
          await Promise.resolve()
          next.click()
        })
        assert.ok(element.textContent.includes('检查改动'))
      } finally {
        await act(async (): Promise<void> => {
          await Promise.resolve()
          root.unmount()
        })
        element.remove()
        vi.unstubAllGlobals()
      }
    })
  }
}
