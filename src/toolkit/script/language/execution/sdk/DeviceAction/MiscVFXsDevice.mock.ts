import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['MiscVFXsDevice'], SdkMockEntry>
  > = {
    getAllProperties: MockRegistration.unsupported,
    play: MockRegistration.unsupported,
    setColor: MockRegistration.unsupported,
    setFloat: MockRegistration.unsupported,
    setVector: MockRegistration.unsupported,
    stop: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
