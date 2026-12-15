import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.VarFunc)['UIRawImage'], SdkMockEntry>
  > = {
    GetTexSize: MockRegistration.unsupported,
    LoadUserPic: MockRegistration.unsupported,
    PlayFrameAnim: MockRegistration.unsupported,
    SetDanmuAvatar: MockRegistration.unsupported,
    SetData: MockRegistration.unsupported,
    SetFrameAnim: MockRegistration.unsupported,
    SetFrameAnimCallBack: MockRegistration.unsupported,
    SetURLPic: MockRegistration.unsupported,
    SetURLPicAsync: MockRegistration.unsupported,
    apply: MockRegistration.unsupported,
    clearRT: MockRegistration.unsupported,
    createRT: MockRegistration.unsupported,
    loadPic: MockRegistration.unsupported,
    loadPicAsync: MockRegistration.unsupported,
    paint: MockRegistration.unsupported,
    paint2CreateRT: MockRegistration.unsupported,
    paintAll: MockRegistration.unsupported,
    pauseVideo: MockRegistration.unsupported,
    preDownloadVideo: MockRegistration.unsupported,
    readPixel: MockRegistration.unsupported,
    readPixels: MockRegistration.unsupported,
    ref: MockRegistration.described('完全支持 — 保留原引用', MockRegistration.reference),
    savePic: MockRegistration.unsupported,
    screenPosToLocalPixel: MockRegistration.unsupported,
    setColorParam: MockRegistration.unsupported,
    setFloatParam: MockRegistration.unsupported,
    setImageRect: MockRegistration.unsupported,
    setMirror: MockRegistration.unsupported,
    setShader: MockRegistration.unsupported,
    setShaderName: MockRegistration.unsupported,
    setSize: MockRegistration.unsupported,
    setTextureFrom: MockRegistration.unsupported,
    setVectorParam: MockRegistration.unsupported,
    setVideo: MockRegistration.unsupported,
    setVideoAsync: MockRegistration.unsupported,
    setVideoParam: MockRegistration.unsupported,
    snapShot: MockRegistration.unsupported,
    videoTime: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
