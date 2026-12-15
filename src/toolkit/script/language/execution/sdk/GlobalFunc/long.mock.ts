import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestGlobalLongCalls } from './Long.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'long.BitAnd': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'BitAnd'),
    ),
    'long.BitNot': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'BitNot'),
    ),
    'long.BitOr': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'BitOr'),
    ),
    'long.BitXOr': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'BitXOr'),
    ),
    'long.LeftShift': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'LeftShift'),
    ),
    'long.RightShift': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'RightShift'),
    ),
    'long.abs': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'abs')),
    'long.add': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'add')),
    'long.add1': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'add')),
    'long.add2': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'add')),
    'long.add3': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'add')),
    'long.clamp': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'clamp'),
    ),
    'long.division': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'division'),
    ),
    'long.equal': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'equal'),
    ),
    'long.factorial': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'factorial'),
    ),
    'long.gt': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'gt')),
    'long.gte': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'gte')),
    'long.inRange': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'inRange'),
    ),
    'long.lerp': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'lerp'),
    ),
    'long.lt': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'lt')),
    'long.lte': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'lte')),
    'long.max': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'max')),
    'long.min': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'min')),
    'long.minus': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'minus'),
    ),
    'long.minus1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'minus'),
    ),
    'long.minus2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'minus'),
    ),
    'long.mod': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'mod')),
    'long.multiply': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'multiply'),
    ),
    'long.multiply1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'multiply'),
    ),
    'long.multiply2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'multiply'),
    ),
    'long.notEqual': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'notEqual'),
    ),
    'long.pow': MockRegistration.full(MockRegistration.global(GameTestGlobalLongCalls.run, 'pow')),
    'long.rand': MockRegistration.full(
      MockRegistration.global(GameTestGlobalLongCalls.run, 'rand'),
    ),
  }
}
// jscpd:ignore-end
