import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'mouse.enable': MockRegistration.unsupported,
    'mouse.lock': MockRegistration.unsupported,
    'mouse.mouseMove': MockRegistration.unsupported,
    'mouse.pos': MockRegistration.unsupported,
    'mouse.scroll': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
