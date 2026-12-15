import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestVector3 } from '../../GameTestValue.ts'
import { GameTestVector3Calls } from './Vector3.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Vector3'], SdkMockEntry>
  > = {
    copy: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'copy', GameTestVector3),
    ),
    equal: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'equal', GameTestVector3),
    ),
    length: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'length', GameTestVector3),
    ),
    limitLength: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'limitLength', GameTestVector3),
    ),
    rotAxis: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'rotAxis', GameTestVector3),
    ),
    rotPos: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'rotPos', GameTestVector3),
    ),
    set: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'set', GameTestVector3),
    ),
    setLength: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'setLength', GameTestVector3),
    ),
    setX: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'setX', GameTestVector3),
    ),
    setY: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'setY', GameTestVector3),
    ),
    setZ: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'setZ', GameTestVector3),
    ),
    toColor: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'toColor', GameTestVector3),
    ),
    x: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'x', GameTestVector3),
    ),
    y: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'y', GameTestVector3),
    ),
    z: MockRegistration.full(
      MockRegistration.member(GameTestVector3Calls.run, 'z', GameTestVector3),
    ),
  }
}
// jscpd:ignore-end
