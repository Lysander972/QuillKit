import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'system.giftClaimReq': MockRegistration.unsupported,
    'system.giftListReq': MockRegistration.unsupported,
    'system.giftLockReq': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
