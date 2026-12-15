import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestGlobalBoolCalls } from './Bool.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'bool.and': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'and')),
    'bool.and1': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'and')),
    'bool.and2': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'and')),
    'bool.and3': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'and')),
    'bool.and4': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'and')),
    'bool.equal': MockRegistration.full(
      MockRegistration.global(GameTestGlobalBoolCalls.run, 'equal'),
    ),
    'bool.not': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'not')),
    'bool.or': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'or')),
    'bool.or1': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'or')),
    'bool.or2': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'or')),
    'bool.or3': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'or')),
    'bool.or4': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'or')),
    'bool.xor': MockRegistration.full(MockRegistration.global(GameTestGlobalBoolCalls.run, 'xor')),
  }
}
// jscpd:ignore-end
