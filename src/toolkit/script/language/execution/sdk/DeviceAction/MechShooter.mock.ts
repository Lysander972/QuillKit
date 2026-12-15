import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['MechShooter'], SdkMockEntry>
  > = {
    enableRelativeVelocity: MockRegistration.unsupported,
    generate0: MockRegistration.unsupported,
    generate1: MockRegistration.unsupported,
    generate2: MockRegistration.unsupported,
    generate3: MockRegistration.unsupported,
    generate4: MockRegistration.unsupported,
    generate5: MockRegistration.unsupported,
    generate6: MockRegistration.unsupported,
    generate7: MockRegistration.unsupported,
    generate8: MockRegistration.unsupported,
    setAntiImpulse: MockRegistration.unsupported,
    setGenerator: MockRegistration.unsupported,
    setPosOffset: MockRegistration.unsupported,
    setVelocity: MockRegistration.unsupported,
    shootDir0: MockRegistration.unsupported,
    shootDir1: MockRegistration.unsupported,
    shootDir2: MockRegistration.unsupported,
    shootDir3: MockRegistration.unsupported,
    shootDir4: MockRegistration.unsupported,
    shootDir5: MockRegistration.unsupported,
    shootDir6: MockRegistration.unsupported,
    shootDir7: MockRegistration.unsupported,
    shootDir8: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
