import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'ui.2dmode': MockRegistration.unsupported,
    'ui.button': MockRegistration.unsupported,
    'ui.deviceSprite': MockRegistration.unsupported,
    'ui.deviceSprite1': MockRegistration.unsupported,
    'ui.icon': MockRegistration.unsupported,
    'ui.inputField': MockRegistration.unsupported,
    'ui.line': MockRegistration.unsupported,
    'ui.newAvatar': MockRegistration.unsupported,
    'ui.newDanmuAvatar': MockRegistration.unsupported,
    'ui.newGuidAvatar': MockRegistration.unsupported,
    'ui.rawImage': MockRegistration.unsupported,
    'ui.rect': MockRegistration.unsupported,
    'ui.text': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
