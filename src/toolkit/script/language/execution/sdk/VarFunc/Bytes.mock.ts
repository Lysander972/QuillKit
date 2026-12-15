import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestBytes } from '../../GameTestValue.ts'
import { GameTestBytesCalls } from './Bytes.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['Bytes'], SdkMockEntry>
  > = {
    fromFile: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'fromFile', GameTestBytes),
    ),
    len: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'len', GameTestBytes),
    ),
    readBool: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'read', GameTestBytes),
    ),
    readByte: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'readByte', GameTestBytes),
    ),
    readBytes: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'read', GameTestBytes),
    ),
    readColor: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'read', GameTestBytes),
    ),
    readDatetime: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'read', GameTestBytes),
    ),
    readFloat: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'read', GameTestBytes),
    ),
    readLong: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'read', GameTestBytes),
    ),
    readOffset: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'readOffset', GameTestBytes),
    ),
    readString: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'read', GameTestBytes),
    ),
    readVector: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'read', GameTestBytes),
    ),
    setReadOffset: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'setReadOffset', GameTestBytes),
    ),
    skipRead: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'skipRead', GameTestBytes),
    ),
    toFile: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'toFile', GameTestBytes),
    ),
    writeBool: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'write', GameTestBytes),
    ),
    writeByte: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'writeByte', GameTestBytes),
    ),
    writeBytes: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'write', GameTestBytes),
    ),
    writeColor: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'write', GameTestBytes),
    ),
    writeDatetime: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'write', GameTestBytes),
    ),
    writeFloat: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'write', GameTestBytes),
    ),
    writeLong: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'write', GameTestBytes),
    ),
    writeString: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'write', GameTestBytes),
    ),
    writeVector: MockRegistration.full(
      MockRegistration.member(GameTestBytesCalls.run, 'write', GameTestBytes),
    ),
  }
}
// jscpd:ignore-end
