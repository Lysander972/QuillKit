import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['EnergyShieldDevice'], SdkMockEntry>
  > = {
    setFresnelColor: MockRegistration.unsupported,
    setFresnelPower: MockRegistration.unsupported,
    setFrontColor: MockRegistration.unsupported,
    setHitPos: MockRegistration.unsupported,
    setMesh: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
