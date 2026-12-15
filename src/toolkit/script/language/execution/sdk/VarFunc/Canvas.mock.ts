import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Canvas'], SdkMockEntry>
  > = {
    breakLink: MockRegistration.unsupported,
    exist: MockRegistration.unsupported,
    getAllUIPaths: MockRegistration.unsupported,
    readUIButton: MockRegistration.unsupported,
    readUIInput: MockRegistration.unsupported,
    readUILabel: MockRegistration.unsupported,
    readUIRawImage: MockRegistration.unsupported,
    readUIRect: MockRegistration.unsupported,
    readUISpine: MockRegistration.unsupported,
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
  }
}
// jscpd:ignore-end
