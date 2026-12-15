import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['LaserDevice'], SdkMockEntry>
  > = {
    checkHit: MockRegistration.unsupported,
    getHitDeviceInfo: MockRegistration.unsupported,
    getTargetDevice: MockRegistration.unsupported,
    getTargetPos: MockRegistration.unsupported,
    setCheckLayer: MockRegistration.unsupported,
    setColor: MockRegistration.unsupported,
    setEnemyType: MockRegistration.unsupported,
    setLength: MockRegistration.unsupported,
    setOffset: MockRegistration.unsupported,
    setRaycastElapse: MockRegistration.unsupported,
    setWidth: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
