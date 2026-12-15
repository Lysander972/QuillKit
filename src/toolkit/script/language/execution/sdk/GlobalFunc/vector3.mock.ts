import { MockRegistration, type SdkMockEntry } from '../shared/Registration.ts'
import { GameTestGlobalVector3Calls } from './Vector3.ts'

// jscpd:ignore-start — 每个条目独立声明 Registry 签名的模拟状态。
export class SdkMocks {
  private constructor() {}

  public static readonly registration: Readonly<Record<string, SdkMockEntry>> = {
    'vector3.add': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'add'),
    ),
    'vector3.add1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'add'),
    ),
    'vector3.add2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'add'),
    ),
    'vector3.add3': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'add'),
    ),
    'vector3.angle': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'angle'),
    ),
    'vector3.bezier': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'bezier'),
    ),
    'vector3.cross': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'cross'),
    ),
    'vector3.distance': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'distance'),
    ),
    'vector3.dividVec': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'dividVec'),
    ),
    'vector3.division': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'division'),
    ),
    'vector3.division1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'division'),
    ),
    'vector3.dot': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'dot'),
    ),
    'vector3.equal': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'equal'),
    ),
    'vector3.lerp': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'lerp'),
    ),
    'vector3.minus': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'minus'),
    ),
    'vector3.minus1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'minus'),
    ),
    'vector3.multilply': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'multilply'),
    ),
    'vector3.multilply1': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'multilply'),
    ),
    'vector3.multilply2': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'multilply'),
    ),
    'vector3.notEqual': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'notEqual'),
    ),
    'vector3.reflect': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'reflect'),
    ),
    'vector3.rotateAround': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'rotateAround'),
    ),
    'vector3.rotateAroundPos': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'rotateAroundPos'),
    ),
    'vector3.rotateTo': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'rotateTo'),
    ),
    'vector3.signedAngle': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'signedAngle'),
    ),
    'vector3.slerp': MockRegistration.full(
      MockRegistration.global(GameTestGlobalVector3Calls.run, 'slerp'),
    ),
  }
}
// jscpd:ignore-end
