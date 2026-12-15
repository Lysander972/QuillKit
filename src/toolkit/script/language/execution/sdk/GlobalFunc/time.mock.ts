import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'time.FixedFrame': MockRegistration.unsupported,
    'time.SetFixedFrame': MockRegistration.unsupported,
    'time.SetTargetFrameRate': MockRegistration.unsupported,
    'time.datetime': MockRegistration.unsupported,
    'time.deltaTime': MockRegistration.unsupported,
    'time.scaleTime': MockRegistration.unsupported,
    'time.setMaxDeltaTime': MockRegistration.unsupported,
    'time.targetFrameRate': MockRegistration.unsupported,
    'time.time': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
