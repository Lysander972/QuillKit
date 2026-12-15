import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['ObjDevice'], SdkMockEntry>
  > = {
    AddMixingTransform: MockRegistration.unsupported,
    appendDevice: MockRegistration.unsupported,
    clearAnimEvent: MockRegistration.unsupported,
    enableSkin: MockRegistration.unsupported,
    getAnimationLength: MockRegistration.unsupported,
    getAnimationNameList: MockRegistration.unsupported,
    getMesh: MockRegistration.unsupported,
    getMeshIndicies: MockRegistration.unsupported,
    getMeshNormals: MockRegistration.unsupported,
    getMeshUVs: MockRegistration.unsupported,
    getVertexs: MockRegistration.unsupported,
    playAnimation: MockRegistration.unsupported,
    replaceMesh: MockRegistration.unsupported,
    replaceMesh2: MockRegistration.unsupported,
    setAnimEvent: MockRegistration.unsupported,
    setAnimLayer: MockRegistration.unsupported,
    setAnimState: MockRegistration.unsupported,
    setBoneSpringEffect: MockRegistration.unsupported,
    setDynamicMatPic2: MockRegistration.unsupported,
    setMutiDynamicColor: MockRegistration.unsupported,
    setMutiDynamicFloat: MockRegistration.unsupported,
    setMutiDynamicVector: MockRegistration.unsupported,
    setVertexIndex: MockRegistration.unsupported,
    stopAnimation: MockRegistration.unsupported,
    stopNameAnimation: MockRegistration.unsupported,
    updateOffScreen: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
