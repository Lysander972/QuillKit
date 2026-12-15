import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.EditorFunc)['Device'], SdkMockEntry>
  > = {
    WorldToLocalDir: MockRegistration.unsupported,
    clearMat: MockRegistration.unsupported,
    getAnchorLocal2WorldDir: MockRegistration.unsupported,
    getAnchorPos: MockRegistration.unsupported,
    getAnchors: MockRegistration.unsupported,
    getCenterPos: MockRegistration.unsupported,
    getColor: MockRegistration.unsupported,
    getGloss: MockRegistration.unsupported,
    getID: MockRegistration.unsupported,
    getIndex: MockRegistration.unsupported,
    getMetalic: MockRegistration.unsupported,
    getNickname: MockRegistration.unsupported,
    getPos: MockRegistration.unsupported,
    getReadableName: MockRegistration.unsupported,
    getScale: MockRegistration.unsupported,
    getTypeID: MockRegistration.unsupported,
    getTypeName: MockRegistration.unsupported,
    localToWorldDir: MockRegistration.unsupported,
    localToWorldPos: MockRegistration.unsupported,
    setCanPress: MockRegistration.unsupported,
    setColor: MockRegistration.unsupported,
    setEmmit: MockRegistration.unsupported,
    setGlossiness: MockRegistration.unsupported,
    setLogicName: MockRegistration.unsupported,
    setManualWeld: MockRegistration.unsupported,
    setMetalic: MockRegistration.unsupported,
    setPic: MockRegistration.unsupported,
    setPos: MockRegistration.unsupported,
    setRot: MockRegistration.unsupported,
    setScale: MockRegistration.unsupported,
    setTag: MockRegistration.unsupported,
    setTransparent: MockRegistration.unsupported,
    worldToLocalPos: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
