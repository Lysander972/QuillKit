import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['SpineDevice'], SdkMockEntry>
  > = {
    AnimDuration: MockRegistration.unsupported,
    BonePos: MockRegistration.unsupported,
    PlayAnim: MockRegistration.unsupported,
    SetCallBack: MockRegistration.unsupported,
    SetMirror: MockRegistration.unsupported,
    SetSkin: MockRegistration.unsupported,
    SetSortingOrder: MockRegistration.unsupported,
    SetTimeScale: MockRegistration.unsupported,
    boneIndex: MockRegistration.unsupported,
    boneList: MockRegistration.unsupported,
    setSpineTex: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
