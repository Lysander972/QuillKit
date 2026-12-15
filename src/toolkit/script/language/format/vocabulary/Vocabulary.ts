import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { z } from 'zod'
import { GuidFormat } from '../../../../project/GuidFormat.ts'
import { BescriptEscapes } from './BescriptEscapes.ts'

/** @anchor bescript-vocabulary */
export enum VarTypeName {
  Float = 'Float',
  Datetime = 'Datetime',
  Vector3 = 'Vector3',
  Bool = 'Bool',
  String = 'String',
  UISpine = 'UISpine',
  UIRect = 'UIRect',
  UIButton = 'UIButton',
  UILabel = 'UILabel',
  Color = 'Color',
  Device = 'Device',
  UIInput = 'UIInput',
  UILine = 'UILine',
  List = 'List',
  Dict = 'Dict',
  UIAvatar = 'UIAvatar',
  UIRawImage = 'UIRawImage',
  Mech = 'Mech',
  Player = 'Player',
  Long = 'Long',
  Struct = 'Struct',
  Canvas = 'Canvas',
  Bytes = 'Bytes',
  Icon = 'Icon',
  Mesh = 'Mesh',
  Curve = 'Curve',
  Void = 'Void',
  UI = 'UI',
  Enum = 'Enum',
  UICircle = 'UICircle',
  Any = 'Any',
  Number = 'Number',
}

/** @anchor bescript-vocabulary */
export interface ScriptParameter {
  readonly typeName: VarTypeName
  readonly name: string
}

/** @anchor bescript-vocabulary */
export interface RgbColor {
  readonly red: number
  readonly green: number
  readonly blue: number
}

/** @anchor bescript-vocabulary */
export interface ScriptHeader {
  readonly name: string
  readonly comment: Option.Option<string>
  readonly debug: boolean
  readonly skip: boolean
  readonly isPrivate: boolean
  readonly guid: Option.Option<string>
  readonly color: Option.Option<RgbColor>
  readonly parameters: readonly ScriptParameter[]
  readonly returnParameter: Option.Option<ScriptParameter>
}

/** @anchor bescript-vocabulary */
export class BescriptVocabulary {
  public static readonly wrappedValueEnd: string = '=='
  public static readonly legacyGuidPrefix: string = 'guid:'
  public static readonly wrappedGuidPrefix: string = '==' + BescriptVocabulary.legacyGuidPrefix

  private constructor() {}

  /**
   * @anchor bescript-vocabulary
   */
  public static encode(raw: string): string {
    const wrapped: Option.Option<string> = BescriptVocabulary.encodeGuidReference(raw)
    if (Option.isSome(wrapped)) {
      return wrapped.value
    }
    return BescriptEscapes.encode(raw)
  }

  /** @anchor bescript-vocabulary */
  public static canvasGuid(raw: string): Option.Option<string> {
    const prefix: string = BescriptVocabulary.legacyGuidPrefix
    const payload: Option.Option<string> = raw.startsWith(prefix)
      ? Option.some(raw.slice(prefix.length))
      : BescriptVocabulary.wrappedGuidPayload(raw)
    return Option.map(
      payload,
      /**
       * @anchor bescript-vocabulary
       * @throws {Failure<"vocabulary", {}>} Canvas GUID 格式无效。
       */
      (guid: string): string => {
        if (!GuidFormat.validate(guid)) throw new Failure('vocabulary', 'Canvas GUID 格式无效', {})
        return guid
      },
    )
  }

  private static wrappedGuidPayload(raw: string): Option.Option<string> {
    const prefix: string = BescriptVocabulary.wrappedGuidPrefix
    const suffix: string = BescriptVocabulary.wrappedValueEnd
    if (!raw.startsWith(prefix) || !raw.endsWith(suffix)) {
      return Option.none()
    }
    return Option.some(raw.slice(prefix.length, raw.length - suffix.length))
  }

  private static encodeGuidReference(raw: string): Option.Option<string> {
    return Option.map(
      Option.filter(BescriptVocabulary.wrappedGuidPayload(raw), GuidFormat.validate),
      (guid: string): string => '==guid@1' + guid + BescriptVocabulary.wrappedValueEnd,
    )
  }
}

interface BescriptNameGrammar {
  readonly generatedMemberPrefix: string
  readonly reserved: ReadonlySet<string>
}

/** @anchor bescript-vocabulary */
export class BescriptTypes {
  private constructor() {}

  public static readonly varType: z.ZodEnum<typeof VarTypeName> = z.enum(VarTypeName)

  public static readonly globalVarType: z.ZodType<VarTypeName> = BescriptTypes.varType.extract([
    VarTypeName.Float,
    VarTypeName.Datetime,
    VarTypeName.Vector3,
    VarTypeName.Bool,
    VarTypeName.String,
    VarTypeName.UISpine,
    VarTypeName.UIRect,
    VarTypeName.UIButton,
    VarTypeName.UILabel,
    VarTypeName.Color,
    VarTypeName.Device,
    VarTypeName.UIInput,
    VarTypeName.UILine,
    VarTypeName.List,
    VarTypeName.Dict,
    VarTypeName.UIAvatar,
    VarTypeName.UIRawImage,
    VarTypeName.Mech,
    VarTypeName.Player,
    VarTypeName.Long,
    VarTypeName.Struct,
    VarTypeName.Canvas,
    VarTypeName.Bytes,
    VarTypeName.Icon,
    VarTypeName.Mesh,
    VarTypeName.Curve,
  ])

  /** 这四种全局声明由新版格式接受；旧版 SDK 没有为它们发布默认初始化方法。 */
  private static readonly extendedGlobalTypes: ReadonlySet<VarTypeName> = new Set([
    VarTypeName.Bytes,
    VarTypeName.Curve,
    VarTypeName.Icon,
    VarTypeName.Mesh,
  ])

  public static hasGlobalInitializer(type: VarTypeName): boolean {
    return (
      BescriptTypes.globalVarType.safeParse(type).success &&
      !BescriptTypes.extendedGlobalTypes.has(type)
    )
  }

  public static readonly valueParameterTypes: ReadonlySet<VarTypeName> = new Set<VarTypeName>([
    VarTypeName.Float,
    VarTypeName.Long,
    VarTypeName.String,
    VarTypeName.Bool,
    VarTypeName.Vector3,
    VarTypeName.Color,
    VarTypeName.Enum,
    VarTypeName.Curve,
  ])

  public static readonly fixedParameterValues: ReadonlyMap<VarTypeName, string> = new Map([
    [VarTypeName.Number, '?'],
    [VarTypeName.Datetime, '0'],
  ])
}

/** @anchor bescript-vocabulary */
export class BescriptSchema {
  private constructor() {}

  public static readonly parameter: z.ZodType<ScriptParameter> = z.strictObject({
    typeName: BescriptTypes.varType,
    name: z
      .string()
      .min(1)
      .refine((name: string): boolean => !BescriptNames.rejectsName(name)),
  })

  public static readonly color: z.ZodType<RgbColor> = z.strictObject({
    red: z.number().int().min(0).max(255),
    green: z.number().int().min(0).max(255),
    blue: z.number().int().min(0).max(255),
  })

  /**
   * @anchor bescript-vocabulary
   * @external-input-exempt Option 的输入和值均来自待校验的 BeScript 格式数据。
   * @fallback None 明确表示可选字段缺席，校验接受缺席，不补造字段值。
   */
  public static option<T>(schema: z.ZodType<T>): z.ZodType<Option.Option<T>> {
    return z.custom<Option.Option<T>>(
      (input: unknown): boolean =>
        Option.isOption(input) &&
        Option.match(input, {
          onNone: (): boolean => true,
          onSome: (value: unknown): boolean => schema.safeParse(value).success,
        }),
    )
  }
}

/** @anchor bescript-vocabulary */
export class BescriptNames {
  private constructor() {}

  private static readonly grammar: BescriptNameGrammar = {
    generatedMemberPrefix: '#',
    reserved: new Set([
      'if',
      'while',
      'delay',
      'async',
      'break',
      'continue',
      'fun',
      'varf',
      'act',
      'toolf',
      'dvf',
    ]),
  }

  public static get generatedMemberPrefix(): string {
    return BescriptNames.grammar.generatedMemberPrefix
  }

  /**
   * 名称排除 BES 转义字符；首字符 # 留给 TS 生成成员。
   * @anchor bescript-vocabulary
   */
  public static rejectsName(raw: string): boolean {
    if (raw.startsWith(BescriptNames.generatedMemberPrefix)) return true
    for (const character of raw)
      if (character === '\n' || character === '\r' || BescriptEscapes.writes(character)) return true
    return false
  }

  public static isReservedName(this: void, raw: string): boolean {
    return BescriptNames.grammar.reserved.has(raw)
  }

  /**
   * @anchor bescript-vocabulary
   */
  public static isBareIdentifier(this: void, raw: string): boolean {
    if (raw.startsWith(BescriptNames.generatedMemberPrefix)) return false
    for (let index: number = 0; index < raw.length; index += 1) {
      const character: string = raw.charAt(index)
      // eslint-disable-next-line no-restricted-properties -- BEScript 裸标识符语法排除所有空白字符。
      if (character.trim().length === 0 || '.=():{}'.includes(character)) return false
    }
    return raw.length > 0
  }
}
