import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'audio.explode': MockRegistration.unsupported,
    'audio.playAudioFile': MockRegistration.unsupported,
    'audio.playEffect': MockRegistration.unsupported,
    'audio.set3dAudioSource': MockRegistration.unsupported,
    'audio.setRolloffMaxDis': MockRegistration.unsupported,
    'audio.setVolume': MockRegistration.unsupported,
    'audio.stopAudioFile': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
