import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestCurve } from '../../GameTestValue.ts'
import { GameTestCurveCalls } from './Curve.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Curve'], SdkMockEntry>
  > = {
    evaluate: MockRegistration.full(
      MockRegistration.member(GameTestCurveCalls.run, 'evaluate', GameTestCurve),
    ),
    points: MockRegistration.full(
      MockRegistration.member(GameTestCurveCalls.run, 'points', GameTestCurve),
    ),
    setValue: MockRegistration.full(
      MockRegistration.member(GameTestCurveCalls.run, 'setValue', GameTestCurve),
    ),
  }
}
// jscpd:ignore-end
