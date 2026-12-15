import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'dyn.getSnapshot': MockRegistration.unsupported,
    'dyn.load': MockRegistration.unsupported,
    'dyn.load_remote': MockRegistration.unsupported,
    'dyn.save': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
