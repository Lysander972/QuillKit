import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestObject } from '../../GameTestObjects.ts'
import { GameTestListCalls } from './List.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['List'], SdkMockEntry>
  > = {
    add: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'add', GameTestObject),
    ),
    add1: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'add', GameTestObject),
    ),
    add2: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'add', GameTestObject),
    ),
    add3: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'add', GameTestObject),
    ),
    add4: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'add', GameTestObject),
    ),
    add5: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'add', GameTestObject),
    ),
    add6: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'add', GameTestObject),
    ),
    add7: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'add', GameTestObject),
    ),
    clear: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'clear', GameTestObject),
    ),
    clone: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'clone', GameTestObject),
    ),
    count: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'count', GameTestObject),
    ),
    detail: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'detail', GameTestObject),
    ),
    export: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'export', GameTestObject),
    ),
    find: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'find', GameTestObject),
    ),
    find2: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'find2', GameTestObject),
    ),
    fromJson: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'fromJson', GameTestObject),
    ),
    import: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'import', GameTestObject),
    ),
    inserFloats: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'inserFloats', GameTestObject),
    ),
    insert: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'insert', GameTestObject),
    ),
    insertList: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'insertList', GameTestObject),
    ),
    insertMulti: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'insertMulti', GameTestObject),
    ),
    insertVecs: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'insertVecs', GameTestObject),
    ),
    max: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'max', GameTestObject),
    ),
    min: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'min', GameTestObject),
    ),
    multipleRemove: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'multipleRemove', GameTestObject),
    ),
    print: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'print', GameTestObject),
    ),
    random: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'random', GameTestObject),
    ),
    readBool: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readBytes: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readCanvas: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readColor: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readCurve: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readDatetime: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readDevice: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readDict: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readFloat: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readIcon: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readList: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readLong: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readMech: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readPlayer: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readString: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readStruct: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readUIAvatar: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readUIButton: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readUIInput: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readUILabel: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readUILine: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readUIRawImage: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readUIRect: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readUISpine: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    readVector3: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'read', GameTestObject),
    ),
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
    remove: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'remove', GameTestObject),
    ),
    replace: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'replace', GameTestObject),
    ),
    reverse: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'reverse', GameTestObject),
    ),
    sort: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'sort', GameTestObject),
    ),
    sort2: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'sort2', GameTestObject),
    ),
    sortCustom: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'sortCustom', GameTestObject),
    ),
    swap: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'swap', GameTestObject),
    ),
    types: MockRegistration.full(
      MockRegistration.member(GameTestListCalls.run, 'types', GameTestObject),
    ),
  }
}
// jscpd:ignore-end
