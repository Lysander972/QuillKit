import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestStructCalls } from './Struct.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Struct'], SdkMockEntry>
  > = {
    contains: MockRegistration.full(
      MockRegistration.member(GameTestStructCalls.run, 'contains', GameTestObject),
    ),
    count: MockRegistration.full(
      MockRegistration.member(GameTestStructCalls.run, 'count', GameTestObject),
    ),
    detail: MockRegistration.full(
      MockRegistration.member(GameTestStructCalls.run, 'detail', GameTestObject),
    ),
    exist: MockRegistration.described(
      '完全支持 — 根据成员是否为空判断',
      MockRegistration.member(GameTestStructCalls.run, 'exist', GameTestObject),
    ),
    getBool: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getBytes: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getCanvas: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getColor: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getCurve: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getDatetime: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getDevice: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getDict: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getFloat: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getIcon: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getList: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getLong: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getMech: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getPlayer: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getString: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getStruct: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getUIAvatar: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getUIButton: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getUIInput: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getUILabel: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getUILine: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getUIRawImage: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getUIRect: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getUISpine: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    getVector3: MockRegistration.described(
      '部分支持 — 仅支持复制读取；引用式读方法绑定不支持模拟且不推荐使用',
      MockRegistration.member(GameTestStructCalls.run, 'get', GameTestObject),
    ),
    members: MockRegistration.full(
      MockRegistration.member(GameTestStructCalls.run, 'members', GameTestObject),
    ),
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
    set: MockRegistration.described(
      '完全支持 — 同名成员要求同类型，复制值或底层引用',
      MockRegistration.member(GameTestStructCalls.run, 'set', GameTestObject),
    ),
  }
}
// jscpd:ignore-end
