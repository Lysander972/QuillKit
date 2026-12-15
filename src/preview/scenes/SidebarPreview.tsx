import { Component } from 'react'
import type { ReactNode } from 'react'
import { BrowserHostBridge } from 'quillkit/sidebar/bridge'
import type { SidebarConnection } from 'quillkit/sidebar/bridge'
import { Sidebar } from 'quillkit/sidebar'

/** @anchor preview-scenes */
export class SidebarPreview extends Component {
  private readonly bridge: SidebarConnection = BrowserHostBridge.connect()
  /** @anchor preview-scenes */
  public override render(): ReactNode {
    return (
      <div className="preview-context" data-testid="preview-context">
        <aside className="preview-activity" aria-label="插件侧栏上下文">
          ◈
        </aside>
        <div className="preview-panel">
          <p className="preview-label">模拟宿主数据 · 正式产品 UI · 刷新恢复初始场景</p>
          <Sidebar bridge={this.bridge} />
          <section className="preview-canvases">
            <h2>真实 Canvas</h2>
            <p>CPU 预览待接入，生成后展示 PNG 和完整 TSX 布局文本。</p>
            <details>
              <summary>菜单 Canvas</summary>
              <p role="status">菜单 Canvas：PNG 和 TSX 产物待接入。</p>
            </details>
            <details>
              <summary>结算 Canvas</summary>
              <p role="status">结算 Canvas：PNG 和 TSX 产物待接入。</p>
            </details>
          </section>
        </div>
      </div>
    )
  }
}
