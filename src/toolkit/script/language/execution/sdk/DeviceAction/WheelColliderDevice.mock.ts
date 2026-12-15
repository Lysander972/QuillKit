import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['WheelColliderDevice'], SdkMockEntry>
  > = {
    brakeTorque: MockRegistration.unsupported,
    forceAppPointDis: MockRegistration.unsupported,
    forwardFriction: MockRegistration.unsupported,
    isOnGround: MockRegistration.unsupported,
    motorTorque: MockRegistration.unsupported,
    rpm: MockRegistration.unsupported,
    sidewaysFriction: MockRegistration.unsupported,
    steerAngle: MockRegistration.unsupported,
    suspensionSpring: MockRegistration.unsupported,
    wheelDampingRate: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
