import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'net.get': MockRegistration.unsupported,
    'net.post': MockRegistration.unsupported,
    'net.postSign': MockRegistration.unsupported,
    'net.postStr': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
