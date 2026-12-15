import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'keyboard.anyKeyDown': MockRegistration.unsupported,
    'keyboard.keyDown': MockRegistration.unsupported,
    'keyboard.keyDown2': MockRegistration.unsupported,
    'keyboard.keyHeld': MockRegistration.unsupported,
    'keyboard.keyHeld2': MockRegistration.unsupported,
    'keyboard.keyName': MockRegistration.unsupported,
    'keyboard.keyUp': MockRegistration.unsupported,
    'keyboard.keyUp2': MockRegistration.unsupported,
    'keyboard.sysEnable': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
