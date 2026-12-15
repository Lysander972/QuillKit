import { Option } from 'effect'

export enum TextAnchor {
  UPPER_LEFT = 0,
  UPPER_CENTER = 1,
  UPPER_RIGHT = 2,
  MIDDLE_LEFT = 3,
  MIDDLE_CENTER = 4,
  MIDDLE_RIGHT = 5,
  LOWER_LEFT = 6,
  LOWER_CENTER = 7,
  LOWER_RIGHT = 8,
}

export enum ExtentType {
  ABSOLUTE = 0,
  PERCENT = 1,
  TO_EDGE = 2,
  ASPECT = 3,
}

export enum FillMethodType {
  NONE = -1,
  HORIZONTAL = 0,
  VERTICAL = 1,
  RADIAL_90 = 2,
  RADIAL_180 = 3,
  RADIAL_360 = 4,
}

export enum UIInputContentType {
  STANDARD = 0,
  INTEGER_NUMBER = 1,
  DECIMAL_NUMBER = 2,
  PASSWORD = 3,
}

/** @anchor canvas-enums */
interface EnumPair {
  readonly name: string
  readonly value: bigint
}

class CanvasEnumDomain {
  private readonly pairs: readonly EnumPair[]

  public constructor(
    public readonly name: string,
    values: ReadonlyArray<readonly [string, number]>,
  ) {
    this.pairs = values.map(([name, value]: readonly [string, number]): EnumPair => ({
      name,
      value: BigInt(value),
    }))
  }

  public nameFor(value: bigint): Option.Option<string> {
    return Option.map(
      Option.fromUndefinedOr(this.pairs.find((pair: EnumPair): boolean => pair.value === value)),
      (pair: EnumPair): string => pair.name,
    )
  }

  public valueFor(name: string): Option.Option<bigint> {
    return Option.map(
      Option.fromUndefinedOr(this.pairs.find((pair: EnumPair): boolean => pair.name === name)),
      (pair: EnumPair): bigint => pair.value,
    )
  }

  public declaration(): string {
    const members: string = this.pairs
      .map((pair: EnumPair): string => pair.name + ' = ' + pair.value.toString())
      .join(', ')
    return 'export declare enum ' + this.name + ' { ' + members + ' }'
  }
}

interface CanvasEnumCatalog {
  readonly fields: ReadonlyMap<string, CanvasEnumDomain>
  readonly ordered: readonly CanvasEnumDomain[]
}

/** @anchor canvas-enums */
export class CanvasEnums {
  private constructor() {}

  /** @anchor canvas-enums */
  public static isEnum(fieldName: string): boolean {
    return Option.isSome(CanvasEnums.domainFor(fieldName))
  }

  /** @anchor canvas-enums */
  public static toName(fieldName: string, value: bigint): Option.Option<string> {
    return Option.flatMap(
      CanvasEnums.domainFor(fieldName),
      (domain: CanvasEnumDomain): Option.Option<string> => domain.nameFor(value),
    )
  }

  /** @anchor canvas-enums */
  public static toValue(fieldName: string, name: string): Option.Option<bigint> {
    return Option.flatMap(
      CanvasEnums.domainFor(fieldName),
      (domain: CanvasEnumDomain): Option.Option<bigint> => domain.valueFor(name),
    )
  }

  public static domain(fieldName: string): Option.Option<string> {
    return Option.map(
      CanvasEnums.domainFor(fieldName),
      (domain: CanvasEnumDomain): string => domain.name,
    )
  }

  public static domainNames(): readonly string[] {
    return CanvasEnums.catalog.ordered.map((domain: CanvasEnumDomain): string => domain.name)
  }

  public static declarations(): readonly string[] {
    return CanvasEnums.catalog.ordered.map((domain: CanvasEnumDomain): string =>
      domain.declaration(),
    )
  }

  private static domainFor(fieldName: string): Option.Option<CanvasEnumDomain> {
    return Option.fromUndefinedOr(CanvasEnums.catalog.fields.get(fieldName))
  }

  private static readonly catalog: CanvasEnumCatalog = ((): CanvasEnumCatalog => {
    // jscpd:ignore-start — 显式保留引擎枚举成员原名及数值，表中每行都是独立的格式值。
    // @non-environment-variable Canvas 引擎枚举成员保留原始名称。
    const anchor: CanvasEnumDomain = new CanvasEnumDomain('TextAnchor', [
      ['UPPER_LEFT', TextAnchor.UPPER_LEFT],
      ['UPPER_CENTER', TextAnchor.UPPER_CENTER],
      ['UPPER_RIGHT', TextAnchor.UPPER_RIGHT],
      ['MIDDLE_LEFT', TextAnchor.MIDDLE_LEFT],
      ['MIDDLE_CENTER', TextAnchor.MIDDLE_CENTER],
      ['MIDDLE_RIGHT', TextAnchor.MIDDLE_RIGHT],
      ['LOWER_LEFT', TextAnchor.LOWER_LEFT],
      ['LOWER_CENTER', TextAnchor.LOWER_CENTER],
      ['LOWER_RIGHT', TextAnchor.LOWER_RIGHT],
    ])
    // @non-environment-variable Canvas 引擎枚举成员保留原始名称。
    const extent: CanvasEnumDomain = new CanvasEnumDomain('ExtentType', [
      ['ABSOLUTE', ExtentType.ABSOLUTE],
      ['PERCENT', ExtentType.PERCENT],
      ['TO_EDGE', ExtentType.TO_EDGE],
      ['ASPECT', ExtentType.ASPECT],
    ])
    // @non-environment-variable Canvas 引擎枚举成员保留原始名称。
    const fill: CanvasEnumDomain = new CanvasEnumDomain('FillMethodType', [
      ['NONE', FillMethodType.NONE],
      ['HORIZONTAL', FillMethodType.HORIZONTAL],
      ['VERTICAL', FillMethodType.VERTICAL],
      ['RADIAL_90', FillMethodType.RADIAL_90],
      ['RADIAL_180', FillMethodType.RADIAL_180],
      ['RADIAL_360', FillMethodType.RADIAL_360],
    ])
    // @non-environment-variable Canvas 引擎枚举成员保留原始名称。
    const input: CanvasEnumDomain = new CanvasEnumDomain('UIInputContentType', [
      ['STANDARD', UIInputContentType.STANDARD],
      ['INTEGER_NUMBER', UIInputContentType.INTEGER_NUMBER],
      ['DECIMAL_NUMBER', UIInputContentType.DECIMAL_NUMBER],
      ['PASSWORD', UIInputContentType.PASSWORD],
    ])
    // jscpd:ignore-end
    const fields: ReadonlyMap<string, CanvasEnumDomain> = new Map([
      ['parentAnchor', anchor],
      ['anchor', anchor],
      ['childAlignment', anchor],
      ['Alignment', anchor],
      ['widthExtend', extent],
      ['heightExtend', extent],
      ['fillMethod', fill],
      ['contentType', input],
    ])
    return { fields, ordered: [anchor, extent, fill, input] }
  })()
}
