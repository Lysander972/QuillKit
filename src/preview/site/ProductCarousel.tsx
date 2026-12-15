import { Component } from 'react'
import type { ReactNode } from 'react'
import { Option } from 'effect'

interface CarouselState {
  readonly index: number
}
interface CarouselSlide {
  readonly title: string
  readonly detail: string
}

/** @anchor preview-site */
export class ProductCarousel extends Component<object, CarouselState> {
  declare private readonly nominal: never
  private static readonly slides: readonly CarouselSlide[] = [
    {
      title: 'BeScript · 找到计分事件',
      detail: '从更新分数的方法反查调用方，确认哪些事件会改变本局得分，再修改计分规则。',
    },
    {
      title: 'Canvas · 调整按钮',
      detail:
        '在 TSX 里找到「再玩一局」。按钮宽 290、高 66，文字字号为 24。只改文字字号，保留按钮尺寸。',
    },
    {
      title: '验证 · 检查改动',
      detail: '对照首帧检查文字有没有超出按钮，再运行脚本测试，核对重新开始时分数是否归零。',
    },
  ]
  public override readonly state: CarouselState = { index: 0 }
  private move(offset: number): void {
    const count: number = ProductCarousel.slides.length
    this.setState((state: CarouselState): CarouselState => ({
      index: (state.index + offset + count) % count,
    }))
  }
  /** @anchor preview-site */
  public override render(): ReactNode {
    const slide: CarouselSlide = Option.getOrThrow(
      Option.fromNullishOr(ProductCarousel.slides[this.state.index]),
    )
    return (
      <div className="carousel" role="group" aria-label="开发步骤">
        <div aria-live="polite" aria-atomic="true">
          <h3>{slide.title}</h3>
          <p>{slide.detail}</p>
        </div>
        <div className="controls">
          <button
            type="button"
            aria-label="上一张"
            onClick={(): void => {
              this.move(-1)
            }}
          >
            ←
          </button>
          <span>
            {this.state.index + 1} / {ProductCarousel.slides.length}
          </span>
          <button
            type="button"
            aria-label="下一张"
            onClick={(): void => {
              this.move(1)
            }}
          >
            →
          </button>
        </div>
      </div>
    )
  }
}
