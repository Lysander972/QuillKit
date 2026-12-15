import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'danmu.addRank': MockRegistration.unsupported,
    'danmu.clearRank': MockRegistration.unsupported,
    'danmu.getByID': MockRegistration.unsupported,
    'danmu.getDict': MockRegistration.unsupported,
    'danmu.getDicts': MockRegistration.unsupported,
    'danmu.setDict': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
