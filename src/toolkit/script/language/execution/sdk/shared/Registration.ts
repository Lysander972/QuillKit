import { Option } from 'effect'
import type { GameTestMemberCall } from './Call.ts'
import type { GameTestValue } from '../../GameTestValue.ts'

export interface MockOperation {
  (call: GameTestMemberCall, receiver: GameTestValue): Option.Option<GameTestValue>
}

interface GlobalOperation {
  (name: string, call: GameTestMemberCall): Option.Option<GameTestValue>
}

interface MemberOperation<Value extends GameTestValue> {
  (value: Value, call: GameTestMemberCall): Option.Option<GameTestValue>
}

export interface SdkMockEntry {
  readonly support: string
  readonly operation: Option.Option<MockOperation>
}

export class MockRegistration {
  private constructor() {}

  public static readonly unsupported: SdkMockEntry = {
    support: '不支持',
    operation: Option.none(),
  }

  public static readonly reference: MockOperation = (
    _call: GameTestMemberCall,
    receiver: GameTestValue,
  ): Option.Option<GameTestValue> => Option.some(receiver)

  public static full(operation: MockOperation): SdkMockEntry {
    return { support: '完全支持', operation: Option.some(operation) }
  }

  public static described(support: string, operation: MockOperation): SdkMockEntry {
    return { support, operation: Option.some(operation) }
  }

  public static global(execute: GlobalOperation, name: string): MockOperation {
    return (call: GameTestMemberCall): Option.Option<GameTestValue> => execute(name, call)
  }

  public static member<Value extends GameTestValue>(
    execute: MemberOperation<Value>,
    name: string,
    receiverType: abstract new (...args: never[]) => Value,
  ): MockOperation {
    return (call: GameTestMemberCall, receiver: GameTestValue): Option.Option<GameTestValue> =>
      receiver instanceof receiverType ? execute(receiver, { ...call, name }) : Option.none()
  }

  public static memberValue(execute: MemberOperation<GameTestValue>, name: string): MockOperation {
    return (call: GameTestMemberCall, receiver: GameTestValue): Option.Option<GameTestValue> =>
      execute(receiver, { ...call, name })
  }
}
