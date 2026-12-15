import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'guid.addMember': MockRegistration.unsupported,
    'guid.changeAvatar': MockRegistration.unsupported,
    'guid.changeData': MockRegistration.unsupported,
    'guid.changeName': MockRegistration.unsupported,
    'guid.changeShortData': MockRegistration.unsupported,
    'guid.changeSlogan': MockRegistration.unsupported,
    'guid.create': MockRegistration.unsupported,
    'guid.createAsync': MockRegistration.unsupported,
    'guid.del': MockRegistration.unsupported,
    'guid.delAsync': MockRegistration.unsupported,
    'guid.delMail': MockRegistration.unsupported,
    'guid.delMailAsync': MockRegistration.unsupported,
    'guid.getAll': MockRegistration.unsupported,
    'guid.getAllAsync': MockRegistration.unsupported,
    'guid.getMails': MockRegistration.unsupported,
    'guid.getMailsAsync': MockRegistration.unsupported,
    'guid.getState': MockRegistration.unsupported,
    'guid.getStateAsync': MockRegistration.unsupported,
    'guid.leave': MockRegistration.unsupported,
    'guid.leaveAsync': MockRegistration.unsupported,
    'guid.members': MockRegistration.unsupported,
    'guid.membersAsync': MockRegistration.unsupported,
    'guid.sendMail': MockRegistration.unsupported,
    'guid.setPlayerType': MockRegistration.unsupported,
    'guid.talk': MockRegistration.unsupported,
  }
}
// jscpd:ignore-end
