import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestScalar } from '../../GameTestValue.ts'
import { GameTestFloatCalls } from './Float.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Float'], SdkMockEntry>
  > = {
    abs: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'abs', GameTestScalar),
    ),
    addEqual: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'addEqual', GameTestScalar),
    ),
    ceiling: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'ceiling', GameTestScalar),
    ),
    floor: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'floor', GameTestScalar),
    ),
    inside: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'inside', GameTestScalar),
    ),
    minusEqual: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'minusEqual', GameTestScalar),
    ),
    round: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'round', GameTestScalar),
    ),
    set: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'set', GameTestScalar),
    ),
    toLong: MockRegistration.full(
      MockRegistration.member(GameTestFloatCalls.run, 'toLong', GameTestScalar),
    ),
  }
}
// jscpd:ignore-end
