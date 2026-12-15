import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'gpui.addSoldier': MockRegistration.unsupported,
    'gpui.changeSoldier': MockRegistration.unsupported,
    'gpui.delDamageRange': MockRegistration.unsupported,
    'gpui.getAddSoldierParam': MockRegistration.unsupported,
    'gpui.getChangeSoldierParam': MockRegistration.unsupported,
    'gpui.setDamageRange': MockRegistration.unsupported,
    'gpui.setEventCB': MockRegistration.unsupported,
    'gpui.setHero': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
