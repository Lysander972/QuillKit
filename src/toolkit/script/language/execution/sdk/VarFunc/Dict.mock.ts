import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestDictCalls } from './Dict.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Dict'], SdkMockEntry>
  > = {
    Fun_toJson: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'Fun_toJson', GameTestObject),
    ),
    clear: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'clear', GameTestObject),
    ),
    clone: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'clone', GameTestObject),
    ),
    compressBytes: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'compressBytes', GameTestObject),
    ),
    contains: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'contains', GameTestObject),
    ),
    count: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'count', GameTestObject),
    ),
    detail: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'detail', GameTestObject),
    ),
    export: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'export', GameTestObject),
    ),
    fromFile: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'fromFile', GameTestObject),
    ),
    fromHJson: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'fromHJson', GameTestObject),
    ),
    fromJson: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'fromJson', GameTestObject),
    ),
    import: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'import', GameTestObject),
    ),
    insert: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'insert', GameTestObject),
    ),
    names: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'names', GameTestObject),
    ),
    readBool: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readBytes: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readCanvas: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readColor: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readCurve: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readDatetime: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readDevice: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readDict: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readFloat: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readIcon: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readList: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readLong: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readMech: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readPlayer: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readString: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readStruct: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readUIAvatar: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readUIButton: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readUIInput: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readUILabel: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readUILine: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readUIRawImage: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readUIRect: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readUISpine: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    readVector3: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'read', GameTestObject),
    ),
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
    remove: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'remove', GameTestObject),
    ),
    toFile: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'toFile', GameTestObject),
    ),
    toHJson: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'toHJson', GameTestObject),
    ),
    types: MockRegistration.full(
      MockRegistration.member(GameTestDictCalls.run, 'types', GameTestObject),
    ),
  }
}
// jscpd:ignore-end
