import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'camera.2d': MockRegistration.unsupported,
    'camera.foward': MockRegistration.unsupported,
    'camera.localToWorldDir': MockRegistration.unsupported,
    'camera.localToWorldPos': MockRegistration.unsupported,
    'camera.pos': MockRegistration.unsupported,
    'camera.setSubCameraRT': MockRegistration.unsupported,
    'camera.setSubCameras': MockRegistration.unsupported,
    'camera.setpos': MockRegistration.unsupported,
    'camera.setpos2': MockRegistration.unsupported,
    'camera.setposdir': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
