import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'input.Gyroscope': MockRegistration.unsupported,
    'input.Location': MockRegistration.unsupported,
    'input.attitude': MockRegistration.unsupported,
    'input.deltaByIndex': MockRegistration.unsupported,
    'input.enableGyro': MockRegistration.unsupported,
    'input.gravity': MockRegistration.unsupported,
    'input.overUI': MockRegistration.unsupported,
    'input.press': MockRegistration.unsupported,
    'input.pressPosByIndex': MockRegistration.unsupported,
    'input.release': MockRegistration.unsupported,
    'input.setMiniGameKeyPressCB': MockRegistration.unsupported,
    'input.setMiniGameKeyReleaseCB': MockRegistration.unsupported,
    'input.setTouchCB': MockRegistration.unsupported,
    'input.touchCount': MockRegistration.unsupported,
    'input.touchPos': MockRegistration.unsupported,
    'input.touchPosByIndex': MockRegistration.unsupported,
    'input.userAcceleration': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
