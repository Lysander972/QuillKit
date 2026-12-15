import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestScalar, GameTestValues, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestLongCalls {
  private constructor() {}

  public static run(
    this: void,
    value: GameTestScalar,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const current: bigint = BigInt(value.data)
    switch (call.name) {
      case 'set': {
        value.update(GameTestCall.scalarArgument(call, 0, 'BeLong'))
        return Option.some(GameTestValues.voidValue)
      }
      case 'addEqual':
      case 'minusEqual': {
        const operand: bigint = BigInt(GameTestCall.scalarArgument(call, 0, 'BeLong'))
        value.update(
          String(
            BigInt.asIntN(64, call.name === 'addEqual' ? current + operand : current - operand),
          ),
        )
        return Option.some(GameTestValues.voidValue)
      }
      case 'abs': {
        return current === -9223372036854775808n
          ? call.fail('Long 绝对值溢出')
          : Option.some(new GameTestScalar('BeLong', String(current < 0n ? -current : current)))
      }
      case 'toFloat': {
        return Option.some(new GameTestScalar('BeFloat', String(Math.fround(Number(current)))))
      }
      case 'toBinary': {
        return Option.some(
          new GameTestScalar(
            'BeString',
            current < 0n
              ? BigInt.asUintN(64, current).toString(2).padStart(64, '0')
              : current.toString(2),
          ),
        )
      }
      case 'bitSwitch': {
        const index: number = Math.trunc(Number(GameTestCall.scalarArgument(call, 0, 'BeFloat')))
        const enabled: boolean = GameTestCall.scalarArgument(call, 1, 'BeBool') === 'true'
        if (!Number.isInteger(index) || index < 0 || index > 63)
          return call.fail('Long bit 序号超出范围')
        const mask: bigint = 1n << BigInt(index)
        return Option.some(
          new GameTestScalar(
            'BeLong',
            String(BigInt.asIntN(64, enabled ? current | mask : current & ~mask)),
          ),
        )
      }
      case 'inside': {
        const left: bigint = BigInt(GameTestCall.scalarArgument(call, 0, 'BeLong'))
        const right: bigint = BigInt(GameTestCall.scalarArgument(call, 1, 'BeLong'))
        return Option.some(
          new GameTestScalar('BeBool', String(current >= left && current <= right)),
        )
      }
      default:
        return Option.none()
    }
  }
}
