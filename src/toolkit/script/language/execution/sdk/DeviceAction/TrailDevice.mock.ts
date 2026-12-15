import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['TrailDevice'], SdkMockEntry>
  > = {
    parts_Duration: MockRegistration.unsupported,
    parts_SmokeSize: MockRegistration.unsupported,
    parts_clearPoints: MockRegistration.unsupported,
    setColor: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
