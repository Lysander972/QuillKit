import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['SLGLogicDevice'], SdkMockEntry>
  > = {
    Fun_getGlobalData: MockRegistration.unsupported,
    asyncEnterWorld: MockRegistration.unsupported,
    exitWorld: MockRegistration.unsupported,
    findItemAsync: MockRegistration.unsupported,
    getAllItemInView: MockRegistration.unsupported,
    getItem: MockRegistration.unsupported,
    getItemAt: MockRegistration.unsupported,
    initialWorld: MockRegistration.unsupported,
    worldChangeGlobalData: MockRegistration.unsupported,
    worldChangeItem: MockRegistration.unsupported,
    worldDeleteItem: MockRegistration.unsupported,
    worldItemVarAddAsync: MockRegistration.unsupported,
    worldItemVarLimit: MockRegistration.unsupported,
    worldMoveFocus: MockRegistration.unsupported,
    worldMoveItem: MockRegistration.unsupported,
    worldNewItem: MockRegistration.unsupported,
    worldSetItemOwner: MockRegistration.unsupported,
    worldTalk: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
