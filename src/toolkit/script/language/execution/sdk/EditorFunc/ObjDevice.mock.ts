import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.EditorFunc)['ObjDevice'], SdkMockEntry>
  > = {
    getColliderInfo: MockRegistration.unsupported,
    getModelName: MockRegistration.unsupported,
    getNormals: MockRegistration.unsupported,
    getTriangles: MockRegistration.unsupported,
    getUVs: MockRegistration.unsupported,
    getVertics: MockRegistration.unsupported,
    isMirror: MockRegistration.unsupported,
    loadModel: MockRegistration.unsupported,
    setBoolMirror: MockRegistration.unsupported,
    setCollider: MockRegistration.unsupported,
    setVertexIndex: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
