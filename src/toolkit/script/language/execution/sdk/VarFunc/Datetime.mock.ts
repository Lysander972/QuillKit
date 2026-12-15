import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestScalar } from '../../GameTestValue.ts'
import { GameTestDatetimeCalls } from './Datetime.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Datetime'], SdkMockEntry>
  > = {
    Millisecond: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'Millisecond', GameTestScalar),
    ),
    addSec: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'addSec', GameTestScalar),
    ),
    addSecInt: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'addSecInt', GameTestScalar),
    ),
    addTime: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'addTime', GameTestScalar),
    ),
    copy: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'copy', GameTestScalar),
    ),
    day: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'day', GameTestScalar),
    ),
    dayDelta: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'dayDelta', GameTestScalar),
    ),
    daysInMonth: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'daysInMonth', GameTestScalar),
    ),
    delta: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'delta', GameTestScalar),
    ),
    fromUnixTime: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'fromUnixTime', GameTestScalar),
    ),
    hour: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'hour', GameTestScalar),
    ),
    min: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'min', GameTestScalar),
    ),
    month: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'month', GameTestScalar),
    ),
    sec: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'sec', GameTestScalar),
    ),
    set: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'set', GameTestScalar),
    ),
    unixTime: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'unixTime', GameTestScalar),
    ),
    year: MockRegistration.full(
      MockRegistration.member(GameTestDatetimeCalls.run, 'year', GameTestScalar),
    ),
  }
}
// jscpd:ignore-end
