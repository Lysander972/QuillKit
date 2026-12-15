import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'screen.RenderScale': MockRegistration.unsupported,
    'screen.ScreenToWorldPoint': MockRegistration.unsupported,
    'screen.WorldToScreenPoint': MockRegistration.unsupported,
    'screen.fromPixel': MockRegistration.unsupported,
    'screen.getResolutions': MockRegistration.unsupported,
    'screen.setResolution': MockRegistration.unsupported,
    'screen.shake': MockRegistration.unsupported,
    'screen.size': MockRegistration.unsupported,
    'screen.systemShakeRate': MockRegistration.unsupported,
    'screen.toPixel': MockRegistration.unsupported,
    'screen.uiSize': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
