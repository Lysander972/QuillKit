import assert from 'node:assert/strict'
import { test } from 'vitest'
import { getShortestPaths } from 'xstate/graph'
import {
  AssetTaskLifecycle,
  AssetTaskTransitionFailure,
} from '../../../src/toolkit/assets/delivery/candidate_lifecycle/tasks/AssetTaskLifecycle.ts'
import { AssetTaskState } from '../../../src/toolkit/assets/delivery/candidate_lifecycle/tasks/AssetTaskContracts.ts'
export class AssetTaskLifecycleTests {
  private constructor() {}

  static {
    test('公开的素材状态均可从实际状态机到达', (): void => {
      const paths: ReturnType<typeof getShortestPaths<typeof AssetTaskLifecycle.machine>> =
        getShortestPaths(AssetTaskLifecycle.machine)
      assert.deepEqual(
        new Set(paths.map((path: (typeof paths)[number]): unknown => path.state.value)),
        new Set(Object.values(AssetTaskState)),
      )
    })

    test('素材确认期间拒绝取消，提交成功后不能再次进入待确认状态', (): void => {
      const lifecycle: AssetTaskLifecycle = new AssetTaskLifecycle()
      const illegal: (error: unknown) => boolean = (error: unknown): boolean =>
        error instanceof AssetTaskTransitionFailure &&
        error.details.from === AssetTaskState.pending &&
        error.details.target === AssetTaskState.confirmed
      assert.throws((): void => {
        lifecycle.enter(AssetTaskState.confirmed)
      }, illegal)
      lifecycle.enter(AssetTaskState.running)
      lifecycle.enter(AssetTaskState.ready)
      lifecycle.enter(AssetTaskState.confirming)

      assert.throws(
        (): void => {
          lifecycle.enter(AssetTaskState.canceled)
        },
        (error: unknown): boolean =>
          error instanceof AssetTaskTransitionFailure &&
          error.details.from === AssetTaskState.confirming &&
          error.details.target === AssetTaskState.canceled,
      )
      lifecycle.enter(AssetTaskState.confirmed)
      assert.throws(
        (): void => {
          lifecycle.enter(AssetTaskState.ready)
        },
        (error: unknown): boolean =>
          error instanceof AssetTaskTransitionFailure &&
          error.details.from === AssetTaskState.confirmed &&
          error.details.target === AssetTaskState.ready,
      )
      assert.equal(lifecycle.status, 'confirmed')
    })
  }
}
