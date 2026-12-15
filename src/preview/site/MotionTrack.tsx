import { Component } from 'react'
import type { ReactNode } from 'react'

interface MotionTrackProps {
  readonly sectionId: string
  readonly trackId: string
  readonly children: ReactNode
  readonly className: string
  readonly stageClassName: string
}

/** @anchor preview-site */
export class MotionTrack extends Component<MotionTrackProps> {
  /** @anchor preview-motion */
  declare private readonly nominal: never

  public override render(): ReactNode {
    return (
      <div
        id={this.props.sectionId}
        className={`motion-track ${this.props.className}`}
        data-motion-track={this.props.trackId}
      >
        <div className="motion-stage">
          <section className={this.props.stageClassName}>{this.props.children}</section>
        </div>
      </div>
    )
  }
}
