import { Component } from 'react'
import type { ReactNode } from 'react'
import canvasDemoUrl from '../../../res/preview/canvas-demo.png'
import { MotionTrack } from './MotionTrack.tsx'
import { ProductCarousel } from './ProductCarousel.tsx'

/** @anchor preview-site */
export class PreviewPage extends Component {
  private static readonly builtAt: string = '本地开发'
  /** @anchor preview-site */
  declare private readonly nominal: never
  public override render(): ReactNode {
    return (
      <main className="site" data-page="preview-site">
        <header>
          <a href="#proof" className="brand">
            QuillKit
          </a>
          <nav aria-label="主导航">
            <a href="#workflow">开发流程</a>
            <a href="https://github.com/Lysander972/QuillKit/tree/main/res/QuillKit">使用指南</a>
            <a href="https://github.com/Lysander972/QuillKit">GitHub ↗</a>
          </nav>
        </header>
        <MotionTrack
          sectionId="proof"
          trackId="canvas"
          className="workbench"
          stageClassName="spread"
        >
          <div className="intro">
            <h1>QuillKit</h1>
            <h2>让 AI 看懂你的 CreatAI 工程</h2>
            <p>
              用 TypeScript 追踪 BeScript 事件，用 TSX 调整游戏界面。QuillKit
              在写回原生文件前检查改动，生成 Canvas 首帧供你核对。
            </p>
            <a className="primary" href="https://github.com/Lysander972/QuillKit#从源码构建和安装">
              构建与安装
            </a>
            <a className="secondary" href="#workflow">
              看开发示例
            </a>
            <p className="hosts">支持 VS Code、Cursor 和 Pi</p>
          </div>
          <figure>
            <img src={canvasDemoUrl} width="432" height="640" alt="果园接力 Canvas 布局示例" />
            <figcaption>果园接力　Canvas 首帧</figcaption>
          </figure>
        </MotionTrack>
        <MotionTrack
          sectionId="workflow"
          trackId="workflow"
          className="examples"
          stageClassName="spread"
        >
          <div>
            <h2>改一块计分面板</h2>
            <p>从「本局得分」到「再玩一局」，看看 Agent 如何在同一个游戏工程里处理脚本和界面。</p>
            <a href="https://github.com/Lysander972/QuillKit/blob/main/res/preview/canvas-demo.tsx.txt">
              阅读示例 TSX ↗
            </a>
          </div>
          <ProductCarousel />
        </MotionTrack>
        <footer>
          <div>
            <strong>QuillKit</strong>　
            <a href="https://github.com/Lysander972/QuillKit/blob/main/LICENSE">MIT 许可</a>
          </div>
          <a href="/QuillKit/architecture/">查看工程结构 ↗</a>
          <small>构建于 {PreviewPage.builtAt}</small>
        </footer>
      </main>
    )
  }
}
