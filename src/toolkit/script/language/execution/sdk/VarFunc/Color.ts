import { Option } from 'effect'
import { GameTestCall, type GameTestMemberCall } from '../shared/Call.ts'
import { z } from 'zod'
import {
  GameTestScalar,
  GameTestVector3,
  GameTestValues,
  type GameTestValue,
} from '../../GameTestValue.ts'

export class GameTestColorCalls {
  private constructor() {}

  private static readonly channels: readonly string[] = ['r', 'g', 'b', 'a']

  private static readonly colorChannels: z.ZodType<[number, number, number, number]> = z.tuple([
    z.number(),
    z.number(),
    z.number(),
    z.number(),
  ])

  public static run(
    this: void,
    value: GameTestScalar,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    // jscpd:ignore-start — 颜色 getter、lerp、equal 和 fromHSV 分别对应独立 SDK 签名。
    if (call.arguments.length === 0) return GameTestColorCalls.readColor(value, call.name)
    if (call.name === 'lerp' && call.arguments.length === 2)
      return Option.some(GameTestColorCalls.colorLerp(value, call))
    if (call.name === 'equal' && call.arguments.length === 1)
      return Option.some(GameTestColorCalls.colorEqual(value, call))
    if (call.name === 'fromHSV' && call.arguments.length === 1)
      return Option.some(GameTestColorCalls.colorFromHSV(value, call))
    // jscpd:ignore-end
    return call.arguments.length === 1 ? GameTestColorCalls.colorSetter(value, call) : Option.none()
  }

  private static colorLerp(value: GameTestScalar, call: GameTestMemberCall): GameTestValue {
    const rate: number = Number(GameTestCall.scalarArgument(call, 1, 'BeFloat'))
    const left: number[] = GameTestColorCalls.parseColor(value.data)
    const right: number[] = GameTestColorCalls.parseColor(
      GameTestCall.scalarArgument(call, 0, 'BeColor'),
    )
    const clampedRate: number = Math.max(0, Math.min(1, rate))
    return new GameTestScalar(
      'BeColor',
      JSON.stringify(
        left.map((item: number, index: number): number =>
          Math.fround(item + (Number(right.at(index)) - item) * clampedRate),
        ),
      ),
    )
  }

  private static colorEqual(value: GameTestScalar, call: GameTestMemberCall): GameTestValue {
    const left: number[] = GameTestColorCalls.parseColor(value.data)
    const right: number[] = GameTestColorCalls.parseColor(
      GameTestCall.scalarArgument(call, 0, 'BeColor'),
    )
    const squaredDifference: number = left.reduce(
      (sum: number, channel: number, index: number): number =>
        sum + (channel - Number(right.at(index))) ** 2,
      0,
    )
    return new GameTestScalar('BeBool', String(squaredDifference < 1e-10))
  }

  private static colorFromHSV(value: GameTestScalar, call: GameTestMemberCall): GameTestValue {
    const hsv: GameTestValue = GameTestCall.argument(call, 0)
    if (!(hsv instanceof GameTestVector3)) return call.fail('Color.fromHSV 需要 Vector3 参数')
    if (hsv.values.some((item: number): boolean => item < 0 || item > 1))
      return call.fail('Color.fromHSV 参数范围无效')
    value.update(JSON.stringify(GameTestColorCalls.fromHSV(hsv.values)))
    return GameTestValues.voidValue
  }

  public static parseColor(text: string): [number, number, number, number] {
    return GameTestColorCalls.colorChannels.parse(JSON.parse(text))
  }

  private static readColor(value: GameTestScalar, name: string): Option.Option<GameTestValue> {
    if (name === 'copy') return Option.some(value.copy())
    const channels: [number, number, number, number] = GameTestColorCalls.parseColor(value.data)
    if (name === 'toHSV') return Option.some(GameTestColorCalls.toHSV(channels))
    if (name === 'toHex')
      return Option.some(new GameTestScalar('BeString', GameTestColorCalls.toHex(channels)))
    if (name === 'toVec') return Option.some(new GameTestVector3(channels.slice(0, 3)))
    const index: number = GameTestColorCalls.channels.indexOf(name)
    if (index < 0) return Option.none()
    return Option.some(new GameTestScalar('BeFloat', String(channels.at(index))))
  }

  private static fromHSV(values: readonly number[]): number[] {
    const h: number = Number(values.at(0)) * 6
    const s: number = Number(values.at(1))
    const v: number = Number(values.at(2))
    const c: number = v * s
    const x: number = c * (1 - Math.abs((h % 2) - 1))
    const m: number = v - c
    const rgb: readonly [number, number, number] =
      h < 1
        ? [c, x, 0]
        : h < 2
          ? [x, c, 0]
          : h < 3
            ? [0, c, x]
            : h < 4
              ? [0, x, c]
              : h < 5
                ? [x, 0, c]
                : [c, 0, x]
    return [Math.fround(rgb[0] + m), Math.fround(rgb[1] + m), Math.fround(rgb[2] + m), 1]
  }

  private static toHSV([r, g, b]: readonly [number, number, number, number]): GameTestVector3 {
    const max: number = Math.max(r, g, b)
    const min: number = Math.min(r, g, b)
    const delta: number = max - min
    let h: number = 0
    if (delta !== 0) {
      h =
        max === r
          ? 60 * (((g - b) / delta) % 6)
          : max === g
            ? 60 * ((b - r) / delta + 2)
            : 60 * ((r - g) / delta + 4)
      if (h < 0) h += 360
    }
    return new GameTestVector3([
      Math.fround(h / 360),
      max === 0 ? 0 : Math.fround(delta / max),
      Math.fround(max),
    ])
  }

  private static toHex(channels: readonly number[]): string {
    const digits: string = '0123456789ABCDEF'
    return channels
      .map((channel: number): string => {
        const byte: number = Math.round(Math.max(0, Math.min(1, channel)) * 255)
        return digits.charAt(byte >>> 4) + digits.charAt(byte & 15)
      })
      .join('')
  }

  private static colorSetter(
    value: GameTestScalar,
    call: GameTestMemberCall,
  ): Option.Option<GameTestValue> {
    const index: number = ['setR', 'setG', 'setB', 'setA'].indexOf(call.name)
    if (index < 0) return Option.none()
    const channel: number = Number(GameTestCall.scalarArgument(call, 0, 'BeFloat'))
    if (channel < 0 || channel > 1) return call.fail('Color 通道必须在 0 到 1 之间')
    const channels: number[] = GameTestColorCalls.parseColor(value.data)
    channels.splice(index, 1, channel)
    value.update(JSON.stringify(channels))
    return Option.some(GameTestValues.voidValue)
  }
}
