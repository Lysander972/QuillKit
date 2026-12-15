import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'debug.clear': MockRegistration.unsupported,
    'debug.enable': MockRegistration.unsupported,
    'debug.enableAStarDebug': MockRegistration.unsupported,
    'debug.enableMechVarLog': MockRegistration.unsupported,
    'debug.enableMethodCallLog': MockRegistration.unsupported,
    'debug.enableNetLog': MockRegistration.unsupported,
    'debug.enablePlayerVarLog': MockRegistration.unsupported,
    'debug.enableStructLog': MockRegistration.unsupported,
    'debug.enableUIMemLog': MockRegistration.unsupported,
    'debug.errorStop': MockRegistration.unsupported,
    'debug.finishMethodProfile': MockRegistration.unsupported,
    'debug.focusUILog': MockRegistration.unsupported,
    'debug.maxRunTime': MockRegistration.unsupported,
    'debug.mechVarCustomDefault': MockRegistration.unsupported,
    'debug.methodProfile': MockRegistration.unsupported,
    'debug.pause': MockRegistration.unsupported,
    'debug.print': MockRegistration.unsupported,
    'debug.reportEvent': MockRegistration.unsupported,
    'debug.reportLevel': MockRegistration.unsupported,
    'debug.setColor': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
