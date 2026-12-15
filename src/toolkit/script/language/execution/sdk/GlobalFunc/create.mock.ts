import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestGlobalCreateCalls } from './Create.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'create.bool': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'bool'),
    ),
    'create.bytes': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'bytes'),
    ),
    'create.canvas': MockRegistration.unsupported,
    'create.color': MockRegistration.described(
      '部分支持 — 复制模拟 RGBA 值',
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'color'),
    ),
    'create.curve': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'curve'),
    ),
    'create.dict': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'dict'),
    ),
    'create.float': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'float'),
    ),
    'create.icon': MockRegistration.unsupported,
    'create.list': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list10': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list3': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list4': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list5': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list6': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list7': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list8': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.list9': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'listN'),
    ),
    'create.long': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'long'),
    ),
    'create.string': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'string'),
    ),
    'create.struct': MockRegistration.full(
      MockRegistration.global(GameTestGlobalCreateCalls.run, 'struct'),
    ),
  }
}
// jscpd:ignore-end
