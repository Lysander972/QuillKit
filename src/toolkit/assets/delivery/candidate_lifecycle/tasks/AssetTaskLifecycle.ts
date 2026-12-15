import { createMachine, initialTransition, transition } from 'xstate'
import type { EventObject, SnapshotFrom } from 'xstate'
import { z } from 'zod'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { AssetTaskState } from './AssetTaskContracts.ts'
import type { AssetTaskStatus } from './AssetTaskContracts.ts'

interface AssetTaskTransitionDetails {
  readonly from: AssetTaskState
  readonly target: AssetTaskState
}

export class AssetTaskTransitionFailure extends Failure<
  'asset-task-transition',
  AssetTaskTransitionDetails
> {
  declare private readonly nominal: never

  public constructor(from: AssetTaskState, target: AssetTaskState) {
    super('asset-task-transition', '素材任务状态转换非法', { from, target })
  }
}

export class AssetTaskLifecycle {
  public static readonly machine: ReturnType<typeof createMachine> = createMachine({
    id: 'assetTask',
    initial: AssetTaskState.pending,
    states: {
      pending: {
        on: {
          running: AssetTaskState.running,
          canceled: AssetTaskState.canceled,
        },
      },
      running: {
        on: {
          ready: AssetTaskState.ready,
          failed: AssetTaskState.failed,
          canceled: AssetTaskState.canceled,
        },
      },
      ready: { on: { confirming: AssetTaskState.confirming } },
      confirming: {
        on: {
          failed: AssetTaskState.failed,
          confirmed: AssetTaskState.confirmed,
        },
      },
      failed: { type: 'final' },
      canceled: { type: 'final' },
      confirmed: { type: 'final' },
    },
  })

  private static readonly statusSchema: z.ZodEnum<typeof AssetTaskState> = z.enum(AssetTaskState)
  private snapshot: SnapshotFrom<typeof AssetTaskLifecycle.machine> = initialTransition(
    AssetTaskLifecycle.machine,
  )[0]

  public get status(): AssetTaskStatus['status'] {
    return AssetTaskLifecycle.statusSchema.parse(this.snapshot.value)
  }

  /** @throws {AssetTaskTransitionFailure} 状态转换不合法。 */
  public enter(target: AssetTaskStatus['status']): void {
    const event: EventObject = { type: target }
    if (!this.snapshot.can(event)) {
      throw new AssetTaskTransitionFailure(this.status, target)
    }
    this.snapshot = transition(AssetTaskLifecycle.machine, this.snapshot, event)[0]
  }
}
