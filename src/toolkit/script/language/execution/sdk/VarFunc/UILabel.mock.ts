import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestUICalls } from './UI.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['UILabel'], SdkMockEntry>
  > = {
    floatText: MockRegistration.unsupported,
    getTextSize: MockRegistration.unsupported,
    labelBevel: MockRegistration.unsupported,
    labelEffect: MockRegistration.unsupported,
    labelGlow: MockRegistration.unsupported,
    labelGradient: MockRegistration.unsupported,
    labelLightEffect: MockRegistration.unsupported,
    labelShadow: MockRegistration.unsupported,
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
    setFontSize: MockRegistration.unsupported,
    setWidth: MockRegistration.unsupported,
    text: MockRegistration.described(
      '部分支持 — 更新模拟标签文字',
      MockRegistration.memberValue(GameTestUICalls.run, 'text'),
    ),
    textDirtyFilter: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
