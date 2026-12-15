import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'

/** @anchor bescript-ts-basis */
// @non-environment-variable X_ 是旧版 TS 标识符的转义前缀。
export class TsViewNames {
  private static readonly prefix: string = 'X_'
  private static readonly reserved: ReadonlySet<string> = new Set(
    (
      'break case catch class const continue debugger default delete do else enum export extends ' +
      'false finally for function if import in instanceof new null return super switch this throw ' +
      'true try typeof var void while with as implements interface let package private protected ' +
      // 对象字面量中的 __proto__ 会设置原型，统一转义以生成普通字段。
      'public static yield __proto__'
    ).split(' '),
  )

  private readonly used: Set<string> = new Set()

  /** @format-exempt legacy-ts-identifier-codec */
  private static spell(name: string): string {
    if (/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name) && !TsViewNames.reserved.has(name)) return name
    return (
      TsViewNames.prefix +
      name.replace(/[^\p{L}\p{Nl}\p{Nd}_$]/gu, (character: string): string => {
        const point: number = Option.getOrThrow(Option.fromUndefinedOr(character.codePointAt(0)))
        // eslint-disable-next-line no-restricted-properties -- 旧版转义使用大写十六进制码点。
        return '_x' + point.toString(16).toUpperCase() + '_'
      })
    )
  }

  /**
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  public static encode(this: void, name: string): string {
    const encoded: string = TsViewNames.spell(name)
    TsViewNames.requireRoundTrip(
      name,
      TsViewNames.recover(encoded),
      '原始名称为空或使用了 TS 转义后的名称: ',
    )
    return encoded
  }

  /**
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  public static decode(this: void, name: string): string {
    const raw: string = TsViewNames.recover(name)
    TsViewNames.requireRoundTrip(name, TsViewNames.spell(raw), '必须使用唯一的 TS 标识符拼写: ')
    return raw
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"ts-view-names", { name: string; }>} 名称无法往返编码。
   */
  private static requireRoundTrip(name: string, roundTrip: string, message: string): void {
    if (name.length === 0 || roundTrip !== name)
      throw new Failure('ts-view-names', message + name, { name })
  }

  public static isEscaped(this: void, raw: string): boolean {
    return TsViewNames.recover(raw) !== raw
  }

  public static qualified(parts: readonly string[]): string {
    return parts.map(TsViewNames.encode).join('.')
  }

  /** @format-exempt legacy-ts-identifier-codec */
  private static recover(name: string): string {
    if (!name.startsWith(TsViewNames.prefix)) return name
    const decoded: string = name
      .slice(TsViewNames.prefix.length)
      .replace(/_x([0-9A-F]+)_/gu, (escape: string, hex: string): string => {
        const point: number = Number.parseInt(hex, 16)
        return point <= 0x10ffff ? String.fromCodePoint(point) : escape
      })
    return decoded.length > 0 && TsViewNames.spell(decoded) === name ? decoded : name
  }

  /**
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  public unique(name: string): string {
    const base: string = TsViewNames.encode(name)
    let candidate: string = base
    for (let suffix: number = 2; this.used.has(candidate); suffix += 1)
      candidate = base + '_' + String(suffix)
    this.used.add(candidate)
    return candidate
  }
}
