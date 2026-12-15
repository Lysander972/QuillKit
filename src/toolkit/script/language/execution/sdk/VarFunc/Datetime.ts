import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { GameTestScalar, GameTestValues, type GameTestValue } from '../../GameTestValue.ts'

export class GameTestDatetimeCalls {
  private constructor() {}

  private static readonly dateParts: ReadonlyMap<string, (date: Date) => number> = new Map([
    ['year', (date: Date): number => date.getUTCFullYear()],
    ['month', (date: Date): number => date.getUTCMonth() + 1],
    ['day', (date: Date): number => date.getUTCDate()],
    ['hour', (date: Date): number => date.getUTCHours()],
    ['min', (date: Date): number => date.getUTCMinutes()],
    ['sec', (date: Date): number => date.getUTCSeconds()],
    ['Millisecond', (date: Date): number => date.getUTCMilliseconds()],
  ])

  public static run(
    this: void,
    value: GameTestScalar,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const timestamp: number = Date.parse(value.data)
    switch (call.name) {
      case 'copy': {
        return Option.some(value.copy())
      }
      case 'unixTime': {
        return Option.some(
          new GameTestScalar(
            'BeLong',
            String(BigInt.asUintN(32, BigInt(Math.trunc(timestamp / 1000)))),
          ),
        )
      }
      case 'daysInMonth': {
        const date: Date = new Date(timestamp)
        date.setUTCMonth(date.getUTCMonth() + 1, 0)
        return Option.some(new GameTestScalar('BeLong', String(date.getUTCDate())))
      }
      case 'set': {
        value.update(GameTestDatetimeCalls.dateSet(call))
        return Option.some(GameTestValues.voidValue)
      }
      case 'addSecInt': {
        return Option.some(GameTestDatetimeCalls.addSeconds(timestamp, call))
      }
      case 'addSec': {
        const milliseconds: number = Number(GameTestCall.scalarArgument(call, 0, 'BeFloat')) * 1000
        return Option.some(
          GameTestDatetimeCalls.dateFromMilliseconds(
            timestamp + Math.sign(milliseconds) * Math.round(Math.abs(milliseconds)),
            call,
          ),
        )
      }
      case 'addTime': {
        const seconds: bigint = GameTestDatetimeCalls.int32(call, 0)
        const minutes: bigint = GameTestDatetimeCalls.int32(call, 1)
        const hours: bigint = GameTestDatetimeCalls.int32(call, 2)
        const days: bigint = GameTestDatetimeCalls.int32(call, 3)
        const milliseconds: bigint =
          (((days * 24n + hours) * 60n + minutes) * 60n + seconds) * 1000n
        return Option.some(
          GameTestDatetimeCalls.dateFromMilliseconds(
            Number(BigInt(timestamp) + milliseconds),
            call,
          ),
        )
      }
      case 'fromUnixTime': {
        const seconds: bigint = GameTestDatetimeCalls.int32(call, 0)
        value.update(new Date(Number(seconds * 1000n)).toISOString())
        return Option.some(GameTestValues.voidValue)
      }
      case 'dayDelta':
      case 'delta': {
        const end: number = Date.parse(GameTestCall.scalarArgument(call, 0, 'BeDatetime'))
        const elapsed: number = end - timestamp
        const difference: number =
          call.name === 'dayDelta' ? Math.trunc(elapsed / 86_400_000) : elapsed / 1000
        return Option.some(new GameTestScalar('BeFloat', String(Math.fround(difference))))
      }
      default: {
        const part: Option.Option<(date: Date) => number> = Option.fromUndefinedOr(
          GameTestDatetimeCalls.dateParts.get(call.name),
        )
        return Option.map(
          part,
          (read: (date: Date) => number): GameTestValue =>
            new GameTestScalar('BeFloat', String(read(new Date(timestamp)))),
        )
      }
    }
  }

  private static int32(call: GameTestMemberCall, index: number): bigint {
    return BigInt.asIntN(32, BigInt(GameTestCall.scalarArgument(call, index, 'BeLong')))
  }

  private static dateFromMilliseconds(
    milliseconds: number,
    call: GameTestMemberCall,
  ): GameTestValue {
    const next: Date = new Date(milliseconds)
    if (!(next.getUTCFullYear() >= 1 && next.getUTCFullYear() <= 9999))
      return call.fail('Datetime 超出有效范围')
    return new GameTestScalar('BeDatetime', next.toISOString())
  }

  private static addSeconds(timestamp: number, call: GameTestMemberCall): GameTestValue {
    const seconds: bigint = BigInt(GameTestCall.scalarArgument(call, 0, 'BeLong'))
    const milliseconds: bigint = BigInt(GameTestCall.scalarArgument(call, 1, 'BeLong'))
    const intermediate: number = Number(BigInt(timestamp) + seconds * 1000n)
    GameTestDatetimeCalls.dateFromMilliseconds(intermediate, call)
    return GameTestDatetimeCalls.dateFromMilliseconds(
      Number(BigInt(intermediate) + milliseconds),
      call,
    )
  }

  private static dateSet(call: GameTestMemberCall): string {
    const parts: number[] = call.arguments.map((_argument: GameTestValue, index: number): number =>
      Math.trunc(Number(GameTestCall.scalarArgument(call, index, 'BeFloat'))),
    )
    const [year, month, day, hour, minute, second]: number[] = parts
    const date: Date = new Date(0)
    date.setUTCFullYear(Number(year), Number(month) - 1, Number(day))
    date.setUTCHours(Number(hour), Number(minute), Number(second), 0)
    const read: number[] = Array.from(GameTestDatetimeCalls.dateParts.values())
      .slice(0, 6)
      .map((getter: (date: Date) => number): number => getter(date))
    if (
      Number(year) < 1 ||
      Number(year) > 9999 ||
      read.some((part: number, index: number): boolean => part !== parts.at(index))
    )
      return call.fail('Datetime 的日期或时间无效')
    return date.toISOString()
  }
}
