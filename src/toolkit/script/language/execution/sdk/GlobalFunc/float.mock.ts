import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestGlobalFloatCalls } from './Float.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'float.Approximately': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'Approximately'),
    ),
    'float.SmoothStep': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'SmoothStep'),
    ),
    'float.abs': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'abs'),
    ),
    'float.add': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'add'),
    ),
    'float.add1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'add'),
    ),
    'float.add2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'add'),
    ),
    'float.add3': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'add'),
    ),
    'float.clamp': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'clamp'),
    ),
    'float.division': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'division'),
    ),
    'float.e': MockRegistration.full(MockRegistration.global(GameTestGlobalFloatCalls.run, 'e')),
    'float.factorial': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'factorial'),
    ),
    'float.gt': MockRegistration.full(MockRegistration.global(GameTestGlobalFloatCalls.run, 'gt')),
    'float.gte': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'gte'),
    ),
    'float.inRange': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'inRange'),
    ),
    'float.lerp': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'lerp'),
    ),
    'float.log': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'log'),
    ),
    'float.lt': MockRegistration.full(MockRegistration.global(GameTestGlobalFloatCalls.run, 'lt')),
    'float.lte': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'lte'),
    ),
    'float.max': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'max'),
    ),
    'float.max1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'max'),
    ),
    'float.max2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'max'),
    ),
    'float.min': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'min'),
    ),
    'float.min1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'min'),
    ),
    'float.min2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'min'),
    ),
    'float.minus': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'minus'),
    ),
    'float.minus1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'minus'),
    ),
    'float.minus2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'minus'),
    ),
    'float.mod': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'mod'),
    ),
    'float.multiply': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'multiply'),
    ),
    'float.multiply1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'multiply'),
    ),
    'float.multiply2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'multiply'),
    ),
    'float.notEqual': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'notEqual'),
    ),
    'float.perlinNoise': MockRegistration.unsupported,
    'float.pi': MockRegistration.full(MockRegistration.global(GameTestGlobalFloatCalls.run, 'pi')),
    'float.pow': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'pow'),
    ),
    'float.root': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'root'),
    ),
    'float.round': MockRegistration.full(
      MockRegistration.global(GameTestGlobalFloatCalls.run, 'round'),
    ),
  }
}
// jscpd:ignore-end
