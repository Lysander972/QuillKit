import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['CoreDevice'], SdkMockEntry>
  > = {
    bulletFrom: MockRegistration.unsupported,
    ccMove: MockRegistration.unsupported,
    ccOnGround: MockRegistration.unsupported,
    ccSetCenterPosY: MockRegistration.unsupported,
    ccSetHeight: MockRegistration.unsupported,
    die: MockRegistration.unsupported,
    enableGravity: MockRegistration.unsupported,
    enableMechPhysics: MockRegistration.unsupported,
    findPath: MockRegistration.unsupported,
    findPathAsync: MockRegistration.unsupported,
    fixedLoopAct: MockRegistration.unsupported,
    getPathAt: MockRegistration.unsupported,
    getPathCount: MockRegistration.unsupported,
    ignoreCollideWithOtherMech: MockRegistration.unsupported,
    setMechDrag: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
