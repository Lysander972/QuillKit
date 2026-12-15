import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestUICalls } from './UI.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['UIInput'], SdkMockEntry>
  > = {
    DirtyFilter: MockRegistration.unsupported,
    getText: MockRegistration.described(
      '部分支持 — 读取模拟输入框文字',
      MockRegistration.memberValue(GameTestUICalls.run, 'getText'),
    ),
    isFocus: MockRegistration.unsupported,
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
    setFocus: MockRegistration.unsupported,
    setReadOnly: MockRegistration.unsupported,
    setText: MockRegistration.described(
      '部分支持 — 更新模拟输入框文字',
      MockRegistration.memberValue(GameTestUICalls.run, 'setText'),
    ),
  }
}
// jscpd:ignore-end
