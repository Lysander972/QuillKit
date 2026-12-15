import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['UIAvatar'], SdkMockEntry>
  > = {
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
    setSize: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
