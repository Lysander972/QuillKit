import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestCreatVariableCalls } from './CreatVariable.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'creatVariable.Vector3': MockRegistration.full(
      MockRegistration.global(GameTestCreatVariableCalls.run, 'Vector3'),
    ),
    'creatVariable.device': MockRegistration.unsupported,
    'creatVariable.mech': MockRegistration.unsupported,
    'creatVariable.player': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
