import { Component } from 'react'
import type { ReactNode } from 'react'
import blockout from '../../../res/preview/blockout_puzzle.png'
import rabbit from '../../../res/preview/兔兔回家.png'

enum GameView {
  Both = 'both',
  Blockout = 'blockout',
  Rabbit = 'rabbit',
}
interface GalleryState {
  readonly view: GameView
}

/** @anchor preview-site */
export class ProductCarousel extends Component<object, GalleryState> {
  declare private readonly nominal: never
  public override readonly state: GalleryState = { view: GameView.Both }

  /** @anchor preview-site */
  public override render(): ReactNode {
    const { view }: GalleryState = this.state
    return (
      <figure className="viewer" aria-label="游戏实机截图">
        <div className="screens" data-view={view}>
          <img
            hidden={view === GameView.Rabbit}
            src={blockout}
            width="660"
            height="1191"
            alt="Blockout Puzzle 第 3 关，彩色积木和四个出口"
          />
          <img
            hidden={view === GameView.Blockout}
            src={rabbit}
            width="667"
            height="1195"
            alt="《兔兔回家》第 90 关，草地棋盘、关卡目标和操作按钮"
          />
        </div>
        <figcaption className="controls" role="group" aria-label="选择实机截图">
          <button
            type="button"
            aria-pressed={view === GameView.Both}
            onClick={(): void => {
              this.setState({ view: GameView.Both })
            }}
          >
            实机对照
          </button>
          <button
            type="button"
            aria-pressed={view === GameView.Blockout}
            onClick={(): void => {
              this.setState({ view: GameView.Blockout })
            }}
          >
            Blockout Puzzle
          </button>
          <button
            type="button"
            aria-pressed={view === GameView.Rabbit}
            onClick={(): void => {
              this.setState({ view: GameView.Rabbit })
            }}
          >
            兔兔回家
          </button>
        </figcaption>
      </figure>
    )
  }
}
