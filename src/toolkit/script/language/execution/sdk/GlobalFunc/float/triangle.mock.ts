import { MockRegistration, type SdkMockEntry } from '../../shared/Registration.ts'
import { GameTestGlobalFloatCalls } from '../Float.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'float.triangle.acos': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'triangle.acos'),
    ),
    'float.triangle.asin': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'triangle.asin'),
    ),
    'float.triangle.atan': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'triangle.atan'),
    ),
    'float.triangle.cos': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'triangle.cos'),
    ),
    'float.triangle.sin': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'triangle.sin'),
    ),
    'float.triangle.tan': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'triangle.tan'),
    ),
    'float.triangle.tanh': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'triangle.tanh'),
    ),
  }
}
// jscpd:ignore-end
