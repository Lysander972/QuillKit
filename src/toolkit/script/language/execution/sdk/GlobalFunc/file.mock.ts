import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'file.copy': MockRegistration.unsupported,
    'file.delete': MockRegistration.unsupported,
    'file.exist': MockRegistration.unsupported,
    'file.info': MockRegistration.unsupported,
    'file.move': MockRegistration.unsupported,
    'file.readBin': MockRegistration.unsupported,
    'file.readText': MockRegistration.unsupported,
    'file.selectFile': MockRegistration.unsupported,
    'file.writeBin': MockRegistration.unsupported,
    'file.writeText': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
