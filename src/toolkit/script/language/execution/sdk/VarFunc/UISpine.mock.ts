import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['UISpine'], SdkMockEntry>
  > = {
    AnimDuration: MockRegistration.unsupported,
    BonePos: MockRegistration.unsupported,
    PlayAnim: MockRegistration.unsupported,
    SetCallBack: MockRegistration.unsupported,
    SetMirror: MockRegistration.unsupported,
    SetSkin: MockRegistration.unsupported,
    SetTex: MockRegistration.unsupported,
    SetTimeScale: MockRegistration.unsupported,
    boneIndex: MockRegistration.unsupported,
    boneList: MockRegistration.unsupported,
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
  }
}
// jscpd:ignore-end
