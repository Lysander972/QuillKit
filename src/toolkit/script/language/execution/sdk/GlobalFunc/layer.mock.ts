import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'layer.enableCollide': MockRegistration.unsupported,
    'layer.enableOverlap': MockRegistration.unsupported,
    'layer.getCollide': MockRegistration.unsupported,
    'layer.getOverlap': MockRegistration.unsupported,
    'layer.setLightMask': MockRegistration.unsupported,
    'layer.visible': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
