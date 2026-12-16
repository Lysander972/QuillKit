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
    test('主页按章节导航，在实机对照和两款游戏的独立截图之间切换', async (): Promise<void> => {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
      const element: HTMLDivElement = document.createElement('div')
      document.body.appendChild(element)
      const root: Root = createRoot(element)
      try {
        await act(async (): Promise<void> => {
          await Promise.resolve()
          root.render(<PreviewPage />)
        })
        const screenshots: NodeListOf<HTMLImageElement> = element.querySelectorAll('#proof img')
        assert.deepEqual(
          Array.from(screenshots, (image: HTMLImageElement): string =>
            decodeURIComponent(new URL(image.src).pathname),
          ),
          ['/res/preview/blockout_puzzle.png', '/res/preview/兔兔回家.png'],
        )
        assert.equal(element.querySelectorAll('#proof img:not([hidden])').length, 2)
        const escape: Element = Option.getOrThrow(
          Option.fromNullishOr(element.querySelector('#mcp code')),
        )
        assert.equal(escape.textContent, String.raw`\u5173\u5361`)
        assert.equal(element.querySelectorAll('iframe').length, 0)
        const architecture: HTMLAnchorElement = Option.getOrThrow(
          Option.fromNullishOr(
            element.querySelector<HTMLAnchorElement>('a[href="/QuillKit/architecture/"]'),
          ),
        )
        assert.equal(architecture.textContent, '工程架构')
        for (const link of element.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
          assert.equal(element.querySelectorAll(link.hash).length, 1, link.hash)
        }
        for (const link of element.querySelectorAll<HTMLAnchorElement>('a[href^="https:"]')) {
          const target: URL = new URL(link.href)
          assert.ok(
            target.pathname.startsWith('/abs/') || link.closest('#docs') !== null,
            link.href,
          )
        }
        const buttons: NodeListOf<HTMLButtonElement> = element.querySelectorAll('.controls button')
        assert.equal(buttons.length, 3)
        const selections: readonly [number, number[]][] = [
          [1, [0]],
          [2, [1]],
          [0, [0, 1]],
        ]
        for (const [index, visible] of selections) {
          const button: HTMLButtonElement = buttons.item(index)
          await act(async (): Promise<void> => {
            await Promise.resolve()
            button.click()
          })
          assert.deepEqual(
            Array.from(element.querySelectorAll('#proof img:not([hidden])')),
            visible.map((i: number): HTMLImageElement => screenshots.item(i)),
          )
          assert.equal(button.getAttribute('aria-pressed'), 'true')
          assert.equal(element.querySelectorAll('[aria-pressed="true"]').length, 1)
        }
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
