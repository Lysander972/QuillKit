import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'shader.setGlobalColor': MockRegistration.unsupported,
    'shader.setGlobalFloat': MockRegistration.unsupported,
    'shader.setGlobalTex': MockRegistration.unsupported,
    'shader.setGlobalVector': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
