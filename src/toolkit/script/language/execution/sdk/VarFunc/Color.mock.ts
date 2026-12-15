import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestScalar } from '../../GameTestValue.ts'
import { GameTestColorCalls } from './Color.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Color'], SdkMockEntry>
  > = {
    a: MockRegistration.full(MockRegistration.member(GameTestColorCalls.run, 'a', GameTestScalar)),
    b: MockRegistration.full(MockRegistration.member(GameTestColorCalls.run, 'b', GameTestScalar)),
    copy: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'copy', GameTestScalar),
    ),
    equal: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'equal', GameTestScalar),
    ),
    fromHSV: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'fromHSV', GameTestScalar),
    ),
    g: MockRegistration.full(MockRegistration.member(GameTestColorCalls.run, 'g', GameTestScalar)),
    lerp: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'lerp', GameTestScalar),
    ),
    r: MockRegistration.full(MockRegistration.member(GameTestColorCalls.run, 'r', GameTestScalar)),
    setA: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'setA', GameTestScalar),
    ),
    setB: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'setB', GameTestScalar),
    ),
    setG: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'setG', GameTestScalar),
    ),
    setR: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'setR', GameTestScalar),
    ),
    toHSV: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'toHSV', GameTestScalar),
    ),
    toHex: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'toHex', GameTestScalar),
    ),
    toVec: MockRegistration.full(
      MockRegistration.member(GameTestColorCalls.run, 'toVec', GameTestScalar),
    ),
  }
}
// jscpd:ignore-end
