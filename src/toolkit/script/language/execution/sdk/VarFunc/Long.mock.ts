import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestScalar } from '../../GameTestValue.ts'
import { GameTestLongCalls } from './Long.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Long'], SdkMockEntry>
  > = {
    abs: MockRegistration.full(
      MockRegistration.member(GameTestLongCalls.run, 'abs', GameTestScalar),
    ),
    addEqual: MockRegistration.full(
      MockRegistration.member(GameTestLongCalls.run, 'addEqual', GameTestScalar),
    ),
    bitSwitch: MockRegistration.full(
      MockRegistration.member(GameTestLongCalls.run, 'bitSwitch', GameTestScalar),
    ),
    inside: MockRegistration.full(
      MockRegistration.member(GameTestLongCalls.run, 'inside', GameTestScalar),
    ),
    minusEqual: MockRegistration.full(
      MockRegistration.member(GameTestLongCalls.run, 'minusEqual', GameTestScalar),
    ),
    set: MockRegistration.full(
      MockRegistration.member(GameTestLongCalls.run, 'set', GameTestScalar),
    ),
    toBinary: MockRegistration.full(
      MockRegistration.member(GameTestLongCalls.run, 'toBinary', GameTestScalar),
    ),
    toFloat: MockRegistration.full(
      MockRegistration.member(GameTestLongCalls.run, 'toFloat', GameTestScalar),
    ),
  }
}
// jscpd:ignore-end
