import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'mech.addDevice': MockRegistration.unsupported,
    'mech.addDeviceLogic': MockRegistration.unsupported,
    'mech.addSelection': MockRegistration.unsupported,
    'mech.addStep': MockRegistration.unsupported,
    'mech.canClickDevice': MockRegistration.unsupported,
    'mech.clearSelection': MockRegistration.unsupported,
    'mech.clone': MockRegistration.unsupported,
    'mech.delDevice': MockRegistration.unsupported,
    'mech.deviceEqual': MockRegistration.unsupported,
    'mech.deviceIs': MockRegistration.unsupported,
    'mech.deviceNotNull': MockRegistration.unsupported,
    'mech.deviceNum': MockRegistration.unsupported,
    'mech.focusDevice': MockRegistration.unsupported,
    'mech.getDevice': MockRegistration.unsupported,
    'mech.getNearestEnemyMech': MockRegistration.unsupported,
    'mech.getNearestTeamMech': MockRegistration.unsupported,
    'mech.hideDevice': MockRegistration.unsupported,
    'mech.raycast': MockRegistration.unsupported,
    'mech.raycastNormal': MockRegistration.unsupported,
    'mech.raycastPos': MockRegistration.unsupported,
    'mech.removeSelection': MockRegistration.unsupported,
    'mech.selectionGetIndex': MockRegistration.unsupported,
    'mech.selectionNum': MockRegistration.unsupported,
    'mech.showDevice': MockRegistration.unsupported,
    'mech.showHideAllDevice': MockRegistration.unsupported,
    'mech.teamMechs': MockRegistration.unsupported,
    'mech.undo': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
