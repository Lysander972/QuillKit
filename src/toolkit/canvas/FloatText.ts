import { Failure } from '../foundation/failures/Failure.ts'
import { Array as EffectArray } from 'effect'
import BigNumber from 'bignumber.js'
import { z } from 'zod'

interface DecimalFormatters {
  readonly nearest: Intl.NumberFormat
  readonly lower: Intl.NumberFormat
  readonly upper: Intl.NumberFormat
}

/** @anchor canvas-float */
export class FloatText {
  private static readonly singleFormatters: readonly DecimalFormatters[] = Array.from<
    number,
    DecimalFormatters
  >([0, 0, 0, 0, 0, 0, 0, 0, 0], (_value: number, index: number): DecimalFormatters => {
    const options: Intl.NumberFormatOptions = {
      notation: 'scientific',
      maximumSignificantDigits: index + 1,
    }
    return {
      nearest: new Intl.NumberFormat('en-US', { ...options, roundingMode: 'halfEven' }),
      lower: new Intl.NumberFormat('en-US', { ...options, roundingMode: 'floor' }),
      upper: new Intl.NumberFormat('en-US', { ...options, roundingMode: 'ceil' }),
    }
  })
  private static readonly channelDecimal: typeof BigNumber = BigNumber.clone({
    DECIMAL_PLACES: 149,
  })

  private constructor() {}

  /** @anchor canvas-float */
  public static bits(value: number): number {
    const view: DataView = FloatText.view32()
    view.setFloat32(0, value, true)
    return view.getUint32(0, true)
  }

  /** @anchor canvas-float */
  public static fromBits(bits: number): number {
    const view: DataView = FloatText.view32()
    view.setUint32(0, bits, true)
    return view.getFloat32(0, true)
  }

  /**
   * float32 的最短十进制。解析回 float32 后按位相等。
   * @anchor canvas-float
   * @throws {Failure<string, object>} 值不是有限 float32 或无法往返。
   */
  public static format(value: number): string {
    const rounded: number = FloatText.finiteSingle(value, '浮点必须是有限值')
    if (Object.is(rounded, -0)) return '-0'
    if (rounded === 0) return '0'
    const target: number = FloatText.bits(rounded)
    for (const { nearest, lower, upper } of FloatText.singleFormatters) {
      const text: string = nearest.format(rounded)
      const candidate: number = Number(text)
      const candidateBits: number = FloatText.bits(candidate)
      if (candidateBits === target) return FloatText.general(text.split('E'), 9)
      if (Math.abs(candidateBits - target) !== 1) continue
      const opposite: string = (candidate < rounded ? upper : lower).format(rounded)
      if (FloatText.bits(Number(opposite)) === target)
        return FloatText.general(opposite.split('E'), 9)
    }
    throw new Failure('float-text', 'float32 无法按位往返', { value: rounded })
  }

  /**
   * 颜色通道 0..1 写成 0..255。整数能按位还原时用整数，否则用截断后的全精度小数。
   * @anchor canvas-float
   * @throws {Failure<string, object>} 颜色通道或尾数位数无效。
   */
  public static formatChannel(channel: number): string {
    const rounded: number = FloatText.finiteSingle(channel, '颜色通道必须是有限值')
    if (Object.is(rounded, -0)) return '-0'
    const nearest: number = Math.round(rounded * 255)
    if (nearest < 0 || nearest > 255) throw new Failure('float-text', '颜色通道超出 0..255', {})
    if (FloatText.bits(nearest / 255) === FloatText.bits(rounded)) return String(nearest)
    const truncated: number = FloatText.truncateMantissa(rounded * 255, 24)
    const decimal: BigNumber = new FloatText.channelDecimal(truncated.toString(2), 2)
    return FloatText.general(decimal.toExponential(16, BigNumber.ROUND_HALF_EVEN).split('e'), 17)
  }

  /** @throws {Failure<string, object>} 值不是有限 float32。 */
  private static finiteSingle(value: number, message: string): number {
    const rounded: number = Math.fround(value)
    if (!Number.isFinite(rounded)) throw new Failure('float-text', message, {})
    return rounded
  }

  /**
   * @anchor canvas-float
   * @throws {Failure<string, object>} 文本不是有效的有限 float32。
   */
  public static parse(text: string, fieldName: string): number {
    const value: number = FloatText.parseDecimal(text, fieldName)
    const magnitude: number = Math.abs(value)
    const nearest: number = Math.fround(magnitude)
    const direction: number = Math.sign(magnitude - nearest)
    let roundedMagnitude: number = nearest
    if (direction !== 0) {
      const neighbor: number = FloatText.fromBits(FloatText.bits(nearest) + direction)
      const lower: number = Math.min(nearest, neighbor)
      const upper: number = Math.max(nearest, neighbor)
      const midpoint: number = (lower + (upper === Infinity ? 2 ** 128 : upper)) / 2
      if (magnitude === midpoint) {
        const scale: number = 2 ** 150
        const midpointUnits: bigint = BigInt(midpoint * scale)
        const units: BigNumber = new BigNumber(text).abs().times(String(BigInt(scale)))
        const boundary: string = String(midpointUnits)
        if (units.isLessThan(boundary)) roundedMagnitude = lower
        if (units.isGreaterThan(boundary)) roundedMagnitude = upper
      }
    }
    const rounded: number = value < 0 || Object.is(value, -0) ? -roundedMagnitude : roundedMagnitude
    if (!Number.isFinite(rounded))
      throw new Failure('float-text', `字段 ${fieldName} 超出有限 float32 范围: ${text}`, {
        fieldName,
        text,
      })
    return rounded
  }

  /**
   * @anchor canvas-view-precision-readability
   * @throws {Failure<string, object>} 文本不是有效十进制数值。
   */
  public static parseDecimal(text: string, fieldName: string): number {
    if (
      text.length === 0 ||
      // eslint-disable-next-line no-restricted-properties -- 校验用户输入不含首尾空白并整体拒绝，非格式转换。
      text !== text.trim()
    )
      throw new Failure('float-text', `字段 ${fieldName} 需要数值`, { fieldName })
    let parsed: number
    try {
      parsed = z.number().parse(JSON.parse(text))
    } catch (cause: unknown) {
      throw new Failure(
        'float-text',
        `字段 ${fieldName} 必须为十进制数值: ${text}`,
        { fieldName, text },
        { cause },
      )
    }
    return parsed
  }

  /**
   * @anchor canvas-float
   * @throws {Failure<string, object>} 尾数保留位数无效。
   */
  public static truncateMantissa(value: number, keepFractionBits: number): number {
    if (!Number.isFinite(value) || value === 0) return value
    if (keepFractionBits < 0 || keepFractionBits > 52) {
      throw new Failure('float-text', '尾数保留位数必须在 0..52', {})
    }
    const view: DataView = new DataView(new ArrayBuffer(8))
    view.setFloat64(0, value, true)
    const bits: bigint = view.getBigUint64(0, true)
    const signAndExponent: bigint = bits & 0xfff0_0000_0000_0000n
    const mantissa: bigint = bits & 0x000f_ffff_ffff_ffffn
    const drop: bigint = BigInt(52 - keepFractionBits)
    const truncated: bigint = signAndExponent | (mantissa & ~((1n << drop) - 1n))
    view.setBigUint64(0, truncated, true)
    return view.getFloat64(0, true)
  }

  private static general(parts: readonly string[], exponentLimit: number): string {
    const coefficient: string = EffectArray.getUnsafe(parts, 0)
    const exponent: number = Number(EffectArray.getUnsafe(parts, 1))
    const sign: string = coefficient.startsWith('-') ? '-' : ''
    const digitsOnly: string = coefficient.replace('-', '').replace('.', '')
    if (exponent >= 0 && exponent < exponentLimit) {
      const whole: string = digitsOnly.slice(0, exponent + 1).padEnd(exponent + 1, '0')
      const fraction: string = digitsOnly.slice(exponent + 1)
      const body: string = fraction.length === 0 ? whole : `${whole}.${fraction}`
      return FloatText.trimZeros(sign + body)
    }
    if (exponent < 0 && exponent >= -4) {
      const zeros: string = '0'.repeat(-exponent - 1)
      return FloatText.trimZeros(`${sign}0.${zeros}${digitsOnly}`)
    }
    return (
      FloatText.trimZeros(coefficient) +
      'E' +
      (exponent < 0 ? '-' : '+') +
      String(Math.abs(exponent)).padStart(2, '0')
    )
  }

  private static trimZeros(text: string): string {
    if (!text.includes('.')) return text
    let end: number = text.length
    while (end > 0 && text.charAt(end - 1) === '0') end -= 1
    if (end > 0 && text.charAt(end - 1) === '.') end -= 1
    return end === text.length ? text : text.slice(0, end)
  }

  private static view32(): DataView {
    return new DataView(new ArrayBuffer(4))
  }
}
