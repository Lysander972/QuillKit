import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestScalar } from '../../GameTestValue.ts'
import { GameTestStringCalls } from './String.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['String'], SdkMockEntry>
  > = {
    ToLower: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'ToLower', GameTestScalar),
    ),
    ToUpper: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'ToUpper', GameTestScalar),
    ),
    contain: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'contain', GameTestScalar),
    ),
    equal: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'equal', GameTestScalar),
    ),
    find: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'find', GameTestScalar),
    ),
    getChar: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'getChar', GameTestScalar),
    ),
    length: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'length', GameTestScalar),
    ),
    replace: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'replace', GameTestScalar),
    ),
    set: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'set', GameTestScalar),
    ),
    split: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'split', GameTestScalar),
    ),
    substring: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'substring', GameTestScalar),
    ),
    toAsc: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'toAsc', GameTestScalar),
    ),
    toFloat: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'toFloat', GameTestScalar),
    ),
    toLong: MockRegistration.full(
      MockRegistration.member(GameTestStringCalls.run, 'toLong', GameTestScalar),
    ),
  }
}
// jscpd:ignore-end
