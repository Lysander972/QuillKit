import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestGlobalStringCalls } from './String.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'string.AddColor': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'AddColor'),
    ),
    'string.Format1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'Format'),
    ),
    'string.Format2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'Format'),
    ),
    'string.Format3': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'Format'),
    ),
    'string.Format4': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'Format'),
    ),
    'string.Format5': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'Format'),
    ),
    'string.add': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'add'),
    ),
    'string.add1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'add'),
    ),
    'string.add2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'add'),
    ),
    'string.add3': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'add'),
    ),
    'string.dirtyReplace': MockRegistration.described(
      '完全支持 — 用例 dirtyWordResponses 提供平台过滤响应，按 UTF-16 闭区间替换',
      MockRegistration.global(GameTestGlobalStringCalls.run, 'dirtyReplace'),
    ),
    'string.equal': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'equal'),
    ),
    'string.join': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'join'),
    ),
    'string.md5': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'md5'),
    ),
    'string.notEqual': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'notEqual'),
    ),
    'string.popNotify': MockRegistration.full(
      MockRegistration.global(GameTestGlobalStringCalls.run, 'popNotify'),
    ),
    'string.translate': MockRegistration.described(
      '完全支持 — 用例 translations 提供当前语言的键值表',
      MockRegistration.global(GameTestGlobalStringCalls.run, 'translate'),
    ),
  }
}
// jscpd:ignore-end
