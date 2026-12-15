import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'dir.currentProject': MockRegistration.unsupported,
    'dir.del': MockRegistration.unsupported,
    'dir.exist': MockRegistration.unsupported,
    'dir.listDirs': MockRegistration.unsupported,
    'dir.listFiles': MockRegistration.unsupported,
    'dir.new': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
