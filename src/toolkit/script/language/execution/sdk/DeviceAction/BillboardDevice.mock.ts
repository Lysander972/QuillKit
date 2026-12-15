import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['BillboardDevice'], SdkMockEntry>
  > = {
    PlayFrameAnim: MockRegistration.unsupported,
    SetFrameAnim: MockRegistration.unsupported,
    SetPic: MockRegistration.unsupported,
    SetPicOffset: MockRegistration.unsupported,
    picRot: MockRegistration.unsupported,
    setFrameAnimCallBack: MockRegistration.unsupported,
    setMirror: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
