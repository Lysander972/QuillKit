import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['UIRect'], SdkMockEntry>
  > = {
    Radius: MockRegistration.unsupported,
    Thickness: MockRegistration.unsupported,
    autoLayout: MockRegistration.unsupported,
    fallOffEffect: MockRegistration.unsupported,
    fillMode: MockRegistration.unsupported,
    flexLayout: MockRegistration.unsupported,
    loadPic: MockRegistration.unsupported,
    loadPicAsync: MockRegistration.unsupported,
    mask: MockRegistration.unsupported,
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
    scrollView: MockRegistration.unsupported,
    tiled: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
