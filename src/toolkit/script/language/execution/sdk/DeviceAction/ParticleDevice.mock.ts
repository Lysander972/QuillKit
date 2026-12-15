import type { sdk } from '../../../../../sdk_registry/sdk.ts'
import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<
    Record<keyof (typeof sdk.methods.DeviceAction)['ParticleDevice'], SdkMockEntry>
  > = {
    active: MockRegistration.unsupported,
    activeAtPos: MockRegistration.unsupported,
    angle: MockRegistration.unsupported,
    color: MockRegistration.unsupported,
    colorOverLifetime: MockRegistration.unsupported,
    emit: MockRegistration.unsupported,
    exportParticle: MockRegistration.unsupported,
    gravityModifierMultiplier: MockRegistration.unsupported,
    importParticle: MockRegistration.unsupported,
    lengthScale: MockRegistration.unsupported,
    matType: MockRegistration.unsupported,
    orbital: MockRegistration.unsupported,
    radius: MockRegistration.unsupported,
    rateOverTime: MockRegistration.unsupported,
    renderMode: MockRegistration.unsupported,
    resizeParticleSystem: MockRegistration.unsupported,
    rotSpeed: MockRegistration.unsupported,
    setBright: MockRegistration.unsupported,
    setCollideLayerMask: MockRegistration.unsupported,
    setOffset: MockRegistration.unsupported,
    setParticleDir: MockRegistration.unsupported,
    sizeOverLifetime: MockRegistration.unsupported,
    startLifetimeMultiplier: MockRegistration.unsupported,
    startSize: MockRegistration.unsupported,
    startSpeed: MockRegistration.unsupported,
    velocityOverLifetime: MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
