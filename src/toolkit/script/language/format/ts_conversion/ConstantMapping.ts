import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  TsViewConstruction,
  TsViewCall,
  TextExpression,
  ObjectExpression,
  ArrayExpression,
  TsViewTypeKind,
  TsViewType,
  TextExpressionKind,
  MemberExpression,
} from './TsViewAst.ts'
import { ConstantKind } from './ConversionBasis.ts'
import { CanvasText } from '../../../../canvas/CanvasText.ts'
import { CanvasConverter, CanvasLegacyPositions } from '../../../../canvas/CanvasConverter.ts'
import { CanvasTsx } from '../../../../canvas/CanvasTsx.ts'
import { Option } from 'effect'
import { z, type ZodSafeParseResult } from 'zod'
import { VarTypeName, BescriptTypes, BescriptVocabulary } from '../vocabulary/Vocabulary.ts'
import type { CallArgument } from '../local_ast/LocalAst.ts'
import {
  ConversionBasis,
  type ParameterSemantics,
  type CanvasReference,
  type PlatformEnum,
  type PlatformEnumValue,
} from './ConversionBasis.ts'
import { TsViewExpressions, type TsViewExpression } from './TsViewAst.ts'

/** @anchor bescript-ts-constants */
export class ConstantMapping {
  declare private readonly nominal: never

  private static readonly literalKinds: ReadonlyMap<VarTypeName, TextExpressionKind> = new Map([
    [VarTypeName.Bool, TextExpressionKind.Boolean],
    [VarTypeName.Long, TextExpressionKind.BigInt],
    [VarTypeName.Float, TextExpressionKind.Number],
  ])

  /** @anchor bescript-ts-constants */
  public constructor(private readonly basis: ConversionBasis) {}

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", {}>} 常量映射不能接收变量或类型不一致。
   * @throws {Failure<string, object>} 常量文本不符合平台语义。
   */
  public toTs(argument: CallArgument, semantic: ParameterSemantics): TsViewExpression {
    if (argument.variable) throw new Failure('constant-mapping', '常量映射不能接收变量', {})
    if (argument.typeName !== semantic.typeName)
      throw new Failure('constant-mapping', '常量类型与平台参数不一致: ' + argument.typeName, {
        typeName: argument.typeName,
      })
    ConstantMapping.validate(argument.decodedText, semantic)
    return this.expression(argument.decodedText, semantic)
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", {}>} 常量映射不能接收变量或类型不一致。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 常量还原失败。
   */
  public fromTs(
    expression: TsViewExpression,
    semantic: ParameterSemantics,
    source: Option.Option<CallArgument>,
  ): CallArgument {
    const decodedText: string = this.value(expression, semantic, source)
    ConstantMapping.validate(decodedText, semantic)
    const parsedType: ZodSafeParseResult<VarTypeName> = BescriptTypes.varType.safeParse(
      semantic.typeName,
    )
    return {
      sourceRef: Option.isSome(source) ? source.value.sourceRef : Option.none(),
      variable: false,
      typeName: semantic.typeName,
      decodedText,
      varType: parsedType.success ? Option.some(parsedType.data) : Option.none(),
    }
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<string, object>} Canvas 内联或 GUID 常量无效。
   */
  private expression(value: string, semantic: ParameterSemantics): TsViewExpression {
    if (semantic.constant === ConstantKind.Enum) {
      const enumeration: PlatformEnum = this.enumeration(semantic)
      const member: PlatformEnumValue = Option.getOrThrow(
        Option.fromNullishOr(
          enumeration.values.find((item: PlatformEnumValue): boolean => item.value === value),
        ),
      )
      return new TsViewConstruction(
        MemberExpression.fromPath(this.basis.type(VarTypeName.Enum) + '.Const'),
        [TsViewType.reference(enumeration.tsName, [])],
        [MemberExpression.fromPath(enumeration.tsName + '.' + member.tsName)],
      )
    }
    const type: string = this.basis.type(semantic.valueType)
    if (semantic.valueType === VarTypeName.UI) return MemberExpression.fromPath(type + '.Empty')
    if (semantic.constant === ConstantKind.Canvas && value.length > 0)
      return new TsViewConstruction(
        MemberExpression.fromPath(type + '.Const'),
        [],
        this.canvasArguments(value),
      )
    if (
      semantic.constant === ConstantKind.Value &&
      semantic.valueType === VarTypeName.Curve &&
      value.length > 0
    )
      return ConstantMapping.curveExpression(value, type)
    if (semantic.valueType === VarTypeName.Color)
      return new TsViewConstruction(
        MemberExpression.fromPath(type + '.Const'),
        [],
        ConstantMapping.colorArguments(value),
      )
    return new TsViewConstruction(
      MemberExpression.fromPath(type + '.Const'),
      [],
      semantic.constant === ConstantKind.Value &&
        (value.length !== 0 ||
          (semantic.valueType !== VarTypeName.Curve && semantic.valueType !== VarTypeName.Icon))
        ? [ConstantMapping.scalarLiteral(semantic.valueType, value)]
        : [],
    )
  }

  /**
   * @fallback 其余单值常量的参数仍由字符串字面量承载。
   */
  private static scalarLiteral(type: VarTypeName, value: string): TextExpression {
    const kind: TextExpressionKind =
      ConstantMapping.literalKinds.get(type) ?? TextExpressionKind.String
    if (kind === TextExpressionKind.Boolean)
      return new TextExpression(kind, value === '1' ? 'true' : 'false')
    if (kind === TextExpressionKind.BigInt) return new TextExpression(kind, value + 'n')
    return new TextExpression(kind, value)
  }

  /**
   * @anchor bescript-ts-constants
   * @fallback 无参构造按原生值表写出固定值，其余允许无参的类型写出空值。
   * @throws {Failure<"constant-mapping", {}>} 常量表达式形状无效。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   * @throws {Failure<string, object>} 常量表达式无法还原。
   */
  private value(
    expression: TsViewExpression,
    semantic: ParameterSemantics,
    source: Option.Option<CallArgument>,
  ): string {
    const call: TsViewExpression = TsViewExpressions.unwrap(expression)
    const type: string = this.basis.type(semantic.valueType)
    if (semantic.valueType === VarTypeName.UI) {
      if (
        !(call instanceof MemberExpression) ||
        TsViewExpressions.pathName(call) !== type + '.Empty'
      )
        throw new Failure('constant-mapping', 'UI 空值必须使用 ' + type + '.Empty', {})
      return ''
    }
    if (!(call instanceof TsViewConstruction))
      throw new Failure('constant-mapping', '常量必须使用 new 构造器', {})
    const name: string = TsViewExpressions.pathName(call.expression)
    if (semantic.constant === ConstantKind.Enum) return this.enumValue(call, name, semantic)
    if (call.typeArguments.length !== 0) throw new Failure('constant-mapping', '常量不接受泛型', {})
    if (name !== type + '.Const') throw new Failure('constant-mapping', '不支持的常量表达式', {})
    if (call.arguments.length === 0) {
      if (
        semantic.constant === ConstantKind.Value &&
        semantic.valueType !== VarTypeName.Curve &&
        semantic.valueType !== VarTypeName.Icon
      )
        throw new Failure('constant-mapping', '此常量构造器必须传值', {})
      return BescriptTypes.fixedParameterValues.get(semantic.valueType) ?? ''
    }
    if (semantic.constant === ConstantKind.Empty)
      throw new Failure('constant-mapping', '此参数的空常量不接受实参', {})
    if (semantic.constant === ConstantKind.Canvas) return this.canvasValue(call, source)
    return ConstantMapping.literalValue(call.arguments, semantic.valueType)
  }

  /**
   * @fallback 其余单值常量的参数仍由字符串字面量承载。
   * @throws {Failure<"constant-mapping", {}>} 常量构造器参数或字面量无效。
   * @throws {Failure<"ts-syntax", {}>} 常量字面量语法无效。
   */
  private static literalValue(args: readonly TsViewExpression[], type: VarTypeName): string {
    if (type === VarTypeName.Curve) return ConstantMapping.curveValue(args)
    if (type === VarTypeName.Color) return ConstantMapping.colorValue(args)
    if (args.length !== 1) throw new Failure('constant-mapping', '常量构造器参数数量错误', {})
    const value: TsViewExpression = Option.getOrThrow(Option.fromNullishOr(args[0]))
    const kind: TextExpressionKind =
      ConstantMapping.literalKinds.get(type) ?? TextExpressionKind.String
    if (!(value instanceof TextExpression) || value.kind !== kind)
      throw new Failure('constant-mapping', `${type} 常量必须使用 ${kind} 字面量`, {})
    if (kind === TextExpressionKind.Boolean) return value.text === 'true' ? '1' : '0'
    if (kind === TextExpressionKind.BigInt) return value.text.slice(0, -1)
    if (type === VarTypeName.Icon && value.text.length === 0)
      throw new Failure('constant-mapping', '空 Icon 常量使用无参构造', {})
    return value.text
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", {}>} 枚举常量必须声明参数槽指定的枚举类型。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   */
  private enumValue(call: TsViewConstruction, name: string, semantic: ParameterSemantics): string {
    const enumeration: PlatformEnum = this.enumeration(semantic)
    const type: Option.Option<TsViewType> = Option.fromUndefinedOr(call.typeArguments[0])
    if (
      name !== this.basis.type(VarTypeName.Enum) + '.Const' ||
      call.typeArguments.length !== 1 ||
      Option.isNone(type) ||
      type.value.kind !== TsViewTypeKind.Reference ||
      type.value.name !== enumeration.tsName ||
      type.value.arguments.length !== 0 ||
      call.arguments.length !== 1
    )
      throw new Failure('constant-mapping', '枚举常量必须声明参数槽指定的枚举类型', {})
    const member: string = TsViewExpressions.pathName(
      Option.getOrThrow(Option.fromUndefinedOr(call.arguments[0])),
    )
    return Option.getOrThrow(
      Option.fromNullishOr(
        enumeration.values.find(
          (item: PlatformEnumValue): boolean => enumeration.tsName + '.' + item.tsName === member,
        ),
      ),
    ).value
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<string, object>} Canvas 内联或 GUID 常量无效。
   */
  private canvasArguments(value: string): readonly TsViewExpression[] {
    if (CanvasConverter.isInline(value)) {
      const document: ReturnType<typeof CanvasConverter.fromInline> =
        CanvasConverter.fromInline(value)
      const tsx: string = CanvasTsx.write(
        document.withImageSlices(this.basis.data.imageSlices),
        Option.none(),
      )
      const base64: boolean = value.startsWith(CanvasText.base64Prefix)
      const template: TsViewExpression = new TextExpression(
        TextExpressionKind.Template,
        '\n' + tsx + '\n',
      )
      return [
        MemberExpression.fromPath(base64 ? 'CanvasFormat.Base64' : 'CanvasFormat.Node'),
        template,
      ]
    }
    const legacy: boolean = value.startsWith(BescriptVocabulary.legacyGuidPrefix)
    const guid: string = Option.getOrThrowWith(
      BescriptVocabulary.canvasGuid(value),
      (): Error => new Failure('constant-mapping', 'Canvas GUID 格式错误', {}),
    )
    const reference: CanvasReference = this.findCanvasReference(
      (entry: CanvasReference): boolean => entry.guid === guid,
      (): Error =>
        new Failure('constant-mapping', 'Canvas GUID 未指向工程中的独立 Canvas: ' + guid, { guid }),
    )
    return [
      MemberExpression.fromPath(legacy ? 'CanvasFormat.LegacyGuid' : 'CanvasFormat.Guid'),
      MemberExpression.fromPath(reference.name),
    ]
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", {}>} Canvas 构造器格式或参数无效。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   * @throws {Failure<string, object>} Canvas 载荷无法解析。
   */
  private canvasValue(call: TsViewConstruction, source: Option.Option<CallArgument>): string {
    if (call.arguments.length !== 2)
      throw new Failure('constant-mapping', 'Canvas 构造器必须接收格式和载荷', {})
    const format: string = TsViewExpressions.pathName(
      Option.getOrThrow(Option.fromUndefinedOr(call.arguments[0])),
    )
    const data: TsViewExpression = Option.getOrThrow(Option.fromUndefinedOr(call.arguments[1]))
    if (format === 'CanvasFormat.LegacyGuid' || format === 'CanvasFormat.Guid')
      return this.canvasGuidValue(data, format === 'CanvasFormat.LegacyGuid')
    if (format !== 'CanvasFormat.Node' && format !== 'CanvasFormat.Base64')
      throw new Failure('constant-mapping', '未知的 Canvas 格式', { format })
    return this.canvasInlineValue(data, format === 'CanvasFormat.Node', source)
  }

  /**
   * @anchor bescript-ts-constants
   * @format-exempt bescript-canvas-path-split Canvas GUID 与 TSX 内联格式必须分别校验。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   */
  private canvasGuidValue(data: TsViewExpression, legacy: boolean): string {
    const name: string = TsViewExpressions.pathName(data)
    const reference: CanvasReference = this.findCanvasReference(
      (entry: CanvasReference): boolean => entry.name === name,
      (): Error => new Failure('constant-mapping', '未知的 Canvas 路径符号: ' + name, { name }),
    )
    return legacy
      ? BescriptVocabulary.legacyGuidPrefix + reference.guid
      : BescriptVocabulary.wrappedGuidPrefix + reference.guid + BescriptVocabulary.wrappedValueEnd
  }

  private findCanvasReference(
    matches: (reference: CanvasReference) => boolean,
    failure: () => Error,
  ): CanvasReference {
    return Option.getOrThrowWith(
      Option.fromUndefinedOr(this.basis.data.canvasReferences.find(matches)),
      failure,
    )
  }

  /**
   * @anchor bescript-ts-constants
   * @format-exempt bescript-canvas-path-split Canvas GUID 与 TSX 内联格式必须分别校验。
   * @throws {Failure<"constant-mapping", {}>} Canvas 只能使用无插值 TSX 模板。
   * @throws {Failure<string, object>} Canvas 内联正文无效。
   */
  private canvasInlineValue(
    template: TsViewExpression,
    nodeMode: boolean,
    source: Option.Option<CallArgument>,
  ): string {
    if (!(template instanceof TextExpression) || template.kind !== TextExpressionKind.Template)
      throw new Failure('constant-mapping', 'Canvas 只能使用无插值 TSX 模板', {})
    const document: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(template.text)
    this.basis.editImageSlices(document.imageSliceEdits(this.basis.data.imageSlices))
    const original: Option.Option<string> = Option.filter(
      Option.map(source, (argument: CallArgument): string => argument.decodedText),
      (text: string): boolean => CanvasConverter.isInline(text),
    )
    const baseline: Option.Option<ReturnType<typeof CanvasConverter.fromInline>> = Option.map(
      original,
      /**
       * @anchor bescript-ts-constants
       * @throws {Failure<string, object>} Canvas 内联正文无效。
       */
      (text: string): ReturnType<typeof CanvasConverter.fromInline> =>
        CanvasConverter.fromInline(text),
    )
    if (
      Option.isSome(original) &&
      Option.isSome(baseline) &&
      nodeMode === original.value.startsWith(CanvasText.hjsonPrefix) &&
      CanvasConverter.toInlineBase64(document) === CanvasConverter.toInlineBase64(baseline.value)
    )
      return original.value
    CanvasLegacyPositions.requireWritablePositions(document, baseline)
    return nodeMode
      ? CanvasConverter.toInlineHjson(document)
      : CanvasConverter.toInlineBase64(document)
  }

  /** @anchor bescript-ts-constants */
  private enumeration(semantic: ParameterSemantics): PlatformEnum {
    return Option.getOrThrow(
      Option.fromNullishOr(
        this.basis.data.enums.find((item: PlatformEnum): boolean =>
          Option.contains(item.name)(semantic.enumName),
        ),
      ),
    )
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", {}>} 常量值不符合平台参数合同。
   */
  private static validate(value: string, semantic: ParameterSemantics): void {
    if (semantic.constant === ConstantKind.Empty) {
      const fixed: Option.Option<string> = Option.fromUndefinedOr(
        BescriptTypes.fixedParameterValues.get(semantic.valueType),
      )
      if (Option.isSome(fixed) && value !== fixed.value)
        throw new Failure('constant-mapping', '此参数的原生常量固定为 ' + fixed.value, {})
      if (Option.isNone(fixed) && value.length !== 0)
        throw new Failure('constant-mapping', '此参数不允许非空常量', {})
    }
    if (semantic.constant !== ConstantKind.Value) return
    if (semantic.valueType === VarTypeName.Bool && value !== '0' && value !== '1')
      throw new Failure('constant-mapping', 'Bool 常量只能是 0 或 1', {})
    if (semantic.valueType === VarTypeName.Long) ConstantMapping.validateLong(value)
    if (semantic.valueType === VarTypeName.Float) ConstantMapping.validateFloat(value)
    if (
      semantic.valueType === VarTypeName.Number &&
      !Number.isFinite(Number(z.string().min(1).parse(value)))
    )
      throw new Failure('constant-mapping', '非法数值常量: ' + value, { value })
  }

  /**
   * @format-exempt bescript-decimal-constant 校验单个原生十进制整数的固定字面格式。
   * @throws {Failure<"constant-mapping", { value: string; }>} Long 常量不是十进制整数或超出范围。
   */
  private static validateLong(value: string): void {
    if (!/^-?(?:0|[1-9][0-9]*)$/u.test(value))
      throw new Failure('constant-mapping', 'Long 常量必须是十进制整数: ' + value, { value })
    const integer: bigint = BigInt(value)
    if (BigInt.asIntN(64, integer) !== integer)
      throw new Failure('constant-mapping', 'Long 常量超出有符号 64 位范围: ' + value, { value })
  }

  /**
   * @format-exempt bescript-decimal-constant 校验单个原生十进制小数的固定字面格式。
   * @throws {Failure<"constant-mapping", { value: string; }>} Float 常量不是十进制数值或超出范围。
   */
  private static validateFloat(value: string): void {
    if (!/^-?(?:(?:0|[1-9][0-9]*)(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/u.test(value))
      throw new Failure('constant-mapping', 'Float 常量必须是十进制数值: ' + value, { value })
    if (!Number.isFinite(Math.fround(Number(value))))
      throw new Failure('constant-mapping', 'Float 常量超出有限 float32 范围: ' + value, { value })
  }

  /**
   * @anchor bescript-ts-constants
   * @format-exempt bescript-curve-constant 原版单行时间、值点列使用固定逗号和分号分隔。
   * @throws {Failure<"constant-mapping", {}>} Curve 点值无效。
   */
  private static curveExpression(value: string, type: string): TsViewConstruction {
    const point: z.ZodType<[string, string]> = z.tuple([z.string(), z.string()])
    const points: TsViewExpression[] = []
    if (value !== '') {
      for (const entry of value.split(';')) {
        const [time, sample]: [string, string] = point.parse(entry.split(','))
        points.push(
          new ObjectExpression(
            [
              {
                name: 'time',
                comment: Option.none(),
                initializer: new TextExpression(
                  TextExpressionKind.Number,
                  ConstantMapping.curveDecimal(time, 'time'),
                ),
              },
              {
                name: 'value',
                comment: Option.none(),
                initializer: new TextExpression(
                  TextExpressionKind.Number,
                  ConstantMapping.curveDecimal(sample, 'value'),
                ),
              },
            ],
            false,
          ),
        )
      }
    }
    return new TsViewConstruction(
      MemberExpression.fromPath(type + '.Const'),
      [],
      [new ArrayExpression(points)],
    )
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", {}>} BeCurve 必须接收一个点数组。
   */
  private static curveValue(args: readonly TsViewExpression[]): string {
    if (args.length !== 1) throw new Failure('constant-mapping', 'BeCurve 必须接收一个点数组', {})
    const array: TsViewExpression = Option.getOrThrow(Option.fromNullishOr(args[0]))
    if (!(array instanceof ArrayExpression))
      throw new Failure('constant-mapping', 'BeCurve 必须接收一个点数组', {})
    return array.elements
      .map(
        /**
         * @anchor bescript-ts-constants
         * @throws {Failure<"constant-mapping", {}>} Curve 点必须包含 time 和 value。
         */
        (element: TsViewExpression): string => {
          if (!(element instanceof ObjectExpression) || element.properties.length !== 2)
            throw new Failure('constant-mapping', 'Curve 点必须包含 time 和 value', {})
          const fields: Map<string, string> = new Map()
          for (const property of element.properties) {
            const literal: TsViewExpression = property.initializer
            if (!(literal instanceof TextExpression) || literal.kind !== TextExpressionKind.Number)
              throw new Failure('constant-mapping', 'Curve 点必须使用十进制数字字面量', {})
            fields.set(property.name, ConstantMapping.curveDecimal(literal.text, property.name))
          }
          const time: string = Option.getOrThrowWith(
            Option.fromNullishOr(fields.get('time')),
            (): Error => new Failure('constant-mapping', 'Curve 点缺少 time', {}),
          )
          const value: string = Option.getOrThrowWith(
            Option.fromNullishOr(fields.get('value')),
            (): Error => new Failure('constant-mapping', 'Curve 点缺少 value', {}),
          )
          return time + ',' + value
        },
      )
      .join(';')
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", { text: string; }>} Curve 点值超出范围。
   */
  private static curveDecimal(text: string, field: string): string {
    const value: number = z.number().parse(JSON.parse(text))
    if (field === 'time' && (value < 0 || value > 1))
      throw new Failure('constant-mapping', 'Curve 时间超出 0..1: ' + text, { text })
    if (!Number.isFinite(Math.fround(value)))
      throw new Failure('constant-mapping', 'Curve 点值超出 Float 范围: ' + text, { text })
    return text
  }

  /** @format-exempt bescript-color-constant 原生颜色保存四个逗号分隔的整数及可选的调色板名称。 */
  private static colorArguments(value: string): readonly TsViewExpression[] {
    const reference: (name: string) => TsViewCall = (name: string): TsViewCall =>
      new TsViewCall(
        MemberExpression.fromPath('ColorPalette.get'),
        [],
        [new TextExpression(TextExpressionKind.String, name)],
      )
    if (!value.includes(',')) return [reference(z.string().min(1).parse(value))]
    return ConstantMapping.colorParts(value).map((part: string, index: number): TsViewExpression =>
      index < 4 ? new TextExpression(TextExpressionKind.Number, part) : reference(part),
    )
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", {}>} 颜色需要四个 RGBA 通道或有效的调色板引用。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   */
  private static colorValue(args: readonly TsViewExpression[]): string {
    if (args.length === 1)
      return ConstantMapping.paletteName(Option.getOrThrow(Option.fromUndefinedOr(args[0])))
    if (args.length !== 4 && args.length !== 5)
      throw new Failure('constant-mapping', '颜色需要四个 RGBA 通道或有效的调色板引用', {})
    const parts: string[] = args.slice(0, 4).map(
      /**
       * @anchor bescript-ts-constants
       * @throws {Failure<"constant-mapping", {}>} 颜色通道需要数字字面量。
       */
      (part: TsViewExpression): string => {
        if (!(part instanceof TextExpression) || part.kind !== TextExpressionKind.Number)
          throw new Failure('constant-mapping', '颜色通道需要数字字面量', {})
        return part.text
      },
    )
    if (args.length === 5)
      parts.push(ConstantMapping.paletteName(Option.getOrThrow(Option.fromUndefinedOr(args[4]))))
    return ConstantMapping.colorParts(parts.join(',')).join(',')
  }

  /**
   * @anchor bescript-ts-constants
   * @throws {Failure<"constant-mapping", {}>} 调色板颜色必须使用 ColorPalette.get 引用。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   */
  private static paletteName(expression: TsViewExpression): string {
    if (
      expression instanceof TsViewCall &&
      TsViewExpressions.pathName(expression.expression) === 'ColorPalette.get' &&
      expression.typeArguments.length === 0 &&
      expression.arguments.length === 1
    ) {
      const argument: TsViewExpression = Option.getOrThrow(
        Option.fromUndefinedOr(expression.arguments[0]),
      )
      if (
        argument instanceof TextExpression &&
        argument.kind === TextExpressionKind.String &&
        argument.text.length > 0
      )
        return argument.text
    }
    throw new Failure('constant-mapping', '调色板颜色必须使用 ColorPalette.get 引用', {})
  }

  /** @format-exempt bescript-color-constant 原生颜色保存四个逗号分隔的整数及可选的调色板名称。 */
  private static colorParts(value: string): readonly string[] {
    const parts: string[] = value.split(',')
    const channel: z.ZodType<number> = z.number().int().min(0).max(255)
    const rgba: string[] = z
      .tuple([channel, channel, channel, channel])
      .parse(parts.slice(0, 4).map((text: string): number => z.number().parse(JSON.parse(text))))
      .map(String)
    if (parts.length === 4) return rgba
    const [palette]: [string] = z.tuple([z.string().min(1)]).parse(parts.slice(4))
    return [...rgba, palette]
  }
}
