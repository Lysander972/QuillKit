import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  TsViewCall,
  TextExpression,
  MemberExpression,
  ThisExpression,
  AssertionExpression,
  UnaryExpression,
  TsViewTypeKind,
  TsViewType,
  TextExpressionKind,
  UnaryExpressionKind,
} from './TsViewAst.ts'
import { AwaitMode, ConstantKind } from './ConversionBasis.ts'
import { Equivalence, Option } from 'effect'
import { BescriptTypes, type ScriptParameter, VarTypeName } from '../vocabulary/Vocabulary.ts'
import { type CallArgument, type CallSignature, CallKind } from '../local_ast/LocalAst.ts'
import {
  ConversionBasis,
  type ActTarget,
  type ParameterSemantics,
  type PlatformMethod,
  type TargetMethod,
} from './ConversionBasis.ts'
import { VariableMapping } from './VariableMapping.ts'
import { ConstantMapping } from './ConstantMapping.ts'
import { TsViewExpressions, type TsViewExpression } from './TsViewAst.ts'

export interface ResolvedCall {
  readonly call: CallSignature
  readonly method: PlatformMethod
}

/** @anchor bescript-ts-calls */
export class CallMapping {
  // 自定义脚本没有 SDK 参数注册表，值常量和空常量由其签名类型决定。
  private static readonly sameTypeArguments: Equivalence.Equivalence<readonly VarTypeName[]> =
    Equivalence.Array(Equivalence.strictEqual<VarTypeName>())
  private readonly constants: ConstantMapping
  /** @anchor bescript-ts-calls */
  public constructor(
    private readonly basis: ConversionBasis,
    private readonly variables: VariableMapping,
  ) {
    this.constants = new ConstantMapping(basis)
  }

  /**
   * @anchor bescript-ts-calls
   * @fallback act 目标没有自定义脚本时使用已注册的平台方法映射。
   * @throws {Failure<"conversion-basis", {}>} act 目标不唯一或缺失。
   * @throws {Failure<"call-mapping", {}>} 不能跨零件调用私有脚本。
   */
  public static signature(
    call: CallSignature,
    basis: ConversionBasis,
  ): Option.Option<PlatformMethod> {
    if (call.kind !== CallKind.Action) return basis.findMethod(call)
    const target: ActTarget = basis.target(call)
    const custom: Option.Option<TargetMethod> = Option.fromNullishOr(
      target.methods.find((method: TargetMethod): boolean => method.besName === call.functionName),
    )
    if (Option.isNone(custom)) return basis.findMethod(call)
    return Option.some(CallMapping.customMethod(target, custom.value, basis))
  }

  /**
   * @anchor bescript-ts-calls
   * @throws {Failure<"call-mapping", {}>} 不能跨零件调用私有脚本。
   */
  private static customMethod(
    target: ActTarget,
    custom: TargetMethod,
    basis: ConversionBasis,
  ): PlatformMethod {
    if (custom.isPrivate && !basis.isCurrent(target))
      throw new Failure('call-mapping', '不能跨零件调用私有脚本', {})
    return {
      kind: CallKind.Action,
      ownerType: Option.some(target.deviceType),
      besName: custom.besName,
      tsName: custom.tsName,
      receiver: 'Act',
      typeArguments: [],
      parameters: custom.parameters.map((parameter: ScriptParameter): ParameterSemantics =>
        CallMapping.parameter(parameter.typeName),
      ),
      argumentOrder: custom.parameters.map(
        (_parameter: ScriptParameter, index: number): number => index,
      ),
      returnType: custom.returnType,
      advisory: Option.none(),
      requiresCollision: false,
      awaitMode:
        custom.asynchronous && Option.isSome(custom.returnType)
          ? AwaitMode.ScriptAsync
          : AwaitMode.Sync,
    }
  }

  /**
   * @anchor bescript-ts-calls
   * @throws {Failure<"call-mapping", { functionName: string; }>} 调用参数数量不匹配。
   * @throws {Failure<"conversion-basis", {}>} 平台类型不兼容。
   * @throws {Failure<"variable-mapping", {}>} 变量没有声明来源。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 调用转换失败。
   */
  public toTs(call: CallSignature, method: PlatformMethod): TsViewCall {
    if (call.arguments.length !== method.parameters.length)
      throw new Failure('call-mapping', '调用参数数量不匹配: ' + call.functionName, {
        functionName: call.functionName,
      })
    const argumentsList: TsViewExpression[] = method.argumentOrder.map(
      /**
       * @anchor bescript-ts-calls
       * @throws {Failure<"constant-mapping", {}>} 常量映射不能接收变量或类型不一致。
       * @throws {Failure<"conversion-basis", {}>} 平台类型不兼容。
       * @throws {Failure<"variable-mapping", {}>} 变量没有声明来源。
       * @throws {Failure<string, object>} 调用参数下标必须存在。
       */
      (index: number): TsViewExpression => {
        const argument: CallArgument = Option.getOrThrow(
          Option.fromNullishOr(call.arguments[index]),
        )
        const semantic: ParameterSemantics = Option.getOrThrow(
          Option.fromNullishOr(method.parameters[index]),
        )
        if (!argument.variable) return this.constants.toTs(argument, semantic)
        this.basis.checkVariableArgument(this.variables.type(argument.decodedText), semantic)
        return this.variables.expression(argument.decodedText)
      },
    )
    const expression: TsViewExpression = this.receiver(call, method)
    return new TsViewCall(
      expression,
      method.typeArguments.map((type: VarTypeName): TsViewType =>
        TsViewType.reference(this.basis.type(type), []),
      ),
      argumentsList,
    )
  }

  /**
   * @anchor bescript-ts-calls
   * @throws {Failure<"call-mapping", {}>} 调用泛型、参数数量或属主无效。
   * @throws {Failure<"ts-syntax", {}>} 此位置必须是调用。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {Failure<"constant-mapping", {}>} 常量映射不能接收变量或类型不一致。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 调用还原失败。
   */
  public fromTs(expression: TsViewExpression, origin: Option.Option<CallSignature>): ResolvedCall {
    const call: TsViewCall = TsViewExpressions.call(expression)
    const genericTypes: readonly VarTypeName[] = call.typeArguments.map(
      /**
       * @anchor bescript-ts-calls
       * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
       * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
       */
      (type: TsViewType): VarTypeName => this.basis.fromType(type),
    )
    const { call: decoded, method }: ResolvedCall = this.decodeReceiver(call, genericTypes)
    if (!CallMapping.sameTypeArguments(genericTypes, method.typeArguments))
      throw new Failure('call-mapping', '调用泛型与平台映射不一致', {})
    if (call.arguments.length !== method.argumentOrder.length)
      throw new Failure('call-mapping', '调用参数数量不匹配: ' + decoded.functionName, {
        functionName: decoded.functionName,
      })
    const argumentsList: CallArgument[] = []
    for (let index: number = 0; index < method.parameters.length; index += 1) {
      const argumentIndex: number = method.argumentOrder.indexOf(index)
      const expressionArgument: TsViewExpression = Option.getOrThrow(
        Option.fromNullishOr(call.arguments[argumentIndex]),
      )
      const semantic: ParameterSemantics = Option.getOrThrow(
        Option.fromNullishOr(method.parameters[index]),
      )
      const argumentOrigin: Option.Option<CallArgument> = Option.flatMap(
        origin,
        (source: CallSignature): Option.Option<CallArgument> =>
          Option.fromUndefinedOr(source.arguments[index]),
      )
      const binding: Option.Option<ScriptParameter> = this.variables.reference(expressionArgument)
      if (Option.isSome(binding)) {
        const variable: ScriptParameter = binding.value
        this.basis.checkVariableArgument(variable.typeName, semantic)
        argumentsList.push({
          sourceRef: Option.flatMap(
            argumentOrigin,
            (argument: CallArgument): Option.Option<number> => argument.sourceRef,
          ),
          variable: true,
          typeName: 'var',
          decodedText: variable.name,
          varType: Option.none(),
        })
      } else argumentsList.push(this.constants.fromTs(expressionArgument, semantic, argumentOrigin))
    }
    const ownerName: Option.Option<string> =
      decoded.kind === CallKind.Action &&
      !decoded.ownerNameIsAlias &&
      !Option.contains(decoded.ownerName, 'this') &&
      Option.isSome(origin) &&
      origin.value.kind === CallKind.Action &&
      !origin.value.ownerNameIsAlias &&
      Option.isSome(origin.value.ownerName) &&
      origin.value.ownerName.value !== 'this' &&
      Option.contains(decoded.ownerName, BigInt(origin.value.ownerName.value).toString())
        ? origin.value.ownerName
        : decoded.ownerName
    return {
      method,
      call: { ...decoded, ownerName, arguments: argumentsList },
    }
  }

  /**
   * @anchor bescript-ts-calls
   * @throws {Failure<"conversion-basis", {}>} act 目标不唯一或平台类型不兼容。
   * @throws {Failure<"variable-mapping", {}>} 变量没有声明来源。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  private receiver(call: CallSignature, method: PlatformMethod): TsViewExpression {
    if (call.kind === CallKind.Function || call.kind === CallKind.ToolFunction)
      return MemberExpression.fromPath(method.receiver + '.' + method.tsName)
    if (call.kind === CallKind.Action) {
      const target: ActTarget = this.basis.target(call)
      const name: string = Option.getOrThrow(call.ownerName)
      const self: boolean = name === 'this' && !call.ownerNameIsAlias
      const selector: string = call.ownerNameIsAlias ? 'Act.byName' : 'Act.byId'
      const argument: TsViewExpression = self
        ? ThisExpression.instance
        : call.ownerNameIsAlias
          ? new TextExpression(TextExpressionKind.String, name)
          : new TextExpression(TextExpressionKind.Number, BigInt(name).toString())
      const receiver: TsViewCall = new TsViewCall(
        MemberExpression.fromPath(self ? 'Act.self' : selector),
        [TsViewType.reference(target.className, [])],
        [argument],
      )
      return new MemberExpression(receiver, method.tsName)
    }
    const ownerType: VarTypeName = BescriptTypes.varType.parse(Option.getOrThrow(call.ownerType))
    const name: string = Option.getOrThrow(call.ownerName)
    const declaredType: VarTypeName = this.variables.type(name)
    const variable: TsViewExpression = this.variables.expression(name)
    if (method.kind === CallKind.VariableFunction && declaredType === ownerType)
      return new MemberExpression(variable, method.tsName)
    this.basis.assignable(declaredType, ownerType)
    const reference: TsViewType = TsViewType.reference(this.basis.type(ownerType), [])
    return new MemberExpression(
      new UnaryExpression(
        UnaryExpressionKind.Parentheses,
        new AssertionExpression(
          variable,
          method.kind === CallKind.DeviceFunction
            ? TsViewType.reference('EditorValue', [reference])
            : reference,
        ),
      ),
      method.tsName,
    )
  }

  /**
   * @anchor bescript-ts-calls
   * @throws {Failure<"call-mapping", {}>} 调用必须指定平台属主。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  private decodeReceiver(call: TsViewCall, genericTypes: readonly VarTypeName[]): ResolvedCall {
    const node: TsViewExpression = TsViewExpressions.unwrap(call.expression)
    if (!(node instanceof MemberExpression))
      throw new Failure('call-mapping', '调用必须指定平台属主', {})
    const name: string = node.name
    const owner: TsViewExpression = TsViewExpressions.unwrap(node.expression)
    if (owner instanceof TsViewCall)
      return this.decodeAct(owner, name, genericTypes, call.arguments.length)
    if (owner instanceof AssertionExpression) {
      const variable: ScriptParameter = this.variables.fromExpression(owner.expression)
      const editor: boolean =
        owner.type.kind === TsViewTypeKind.Reference && owner.type.name === 'EditorValue'
      let reference: TsViewType = owner.type
      if (owner.type.kind === TsViewTypeKind.Reference && editor) {
        if (owner.type.arguments.length !== 1)
          throw new Failure('call-mapping', 'EditorValue 必须携带一个平台类型', {})
        reference = Option.getOrThrow(Option.fromUndefinedOr(owner.type.arguments[0]))
      }
      const type: VarTypeName = this.basis.fromType(reference)
      return this.decodeVariableCall(
        variable,
        editor ? CallKind.DeviceFunction : CallKind.VariableFunction,
        type,
        name,
        genericTypes,
        call.arguments.length,
      )
    }
    const variable: Option.Option<ScriptParameter> = this.variables.reference(owner)
    if (Option.isSome(variable))
      return this.decodeVariableCall(
        variable.value,
        CallKind.VariableFunction,
        variable.value.typeName,
        name,
        genericTypes,
        call.arguments.length,
      )
    const path: string = TsViewExpressions.pathName(call.expression)
    const method: PlatformMethod = this.reverseMethod(
      CallKind.Function,
      Option.none(),
      path,
      genericTypes,
      call.arguments.length,
    )
    return {
      method,
      call: CallMapping.empty(method.kind, method.besName, Option.none(), Option.none(), false),
    }
  }

  /**
   * @throws {Failure<"conversion-basis", {}>} 平台类型不兼容。
   */
  private decodeVariableCall(
    variable: ScriptParameter,
    kind: CallKind,
    type: VarTypeName,
    name: string,
    genericTypes: readonly VarTypeName[],
    argumentCount: number,
  ): ResolvedCall {
    this.basis.assignable(variable.typeName, type)
    const ownerType: Option.Option<VarTypeName> = Option.some(type)
    const method: PlatformMethod = this.reverseMethod(
      kind,
      ownerType,
      name,
      genericTypes,
      argumentCount,
    )
    return {
      method,
      call: CallMapping.empty(
        method.kind,
        method.besName,
        ownerType,
        Option.some(variable.name),
        false,
      ),
    }
  }

  /**
   * @anchor bescript-ts-calls
   * @fallback 目标没有自定义方法时使用显式注册的平台 act 方法映射。
   * @throws {Failure<"call-mapping", {}>} act 选择器、类型或参数无效。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   */
  private decodeAct(
    owner: TsViewCall,
    name: string,
    genericTypes: readonly VarTypeName[],
    argumentCount: number,
  ): ResolvedCall {
    const path: string = TsViewExpressions.pathName(owner.expression)
    if (!['Act.self', 'Act.byName', 'Act.byId'].includes(path))
      throw new Failure('call-mapping', '不支持的 act 选择器', {})
    if (owner.typeArguments.length !== 1)
      throw new Failure('call-mapping', 'act 必须携带唯一目标类型', {})
    const type: TsViewType = Option.getOrThrow(Option.fromUndefinedOr(owner.typeArguments[0]))
    if (type.kind !== TsViewTypeKind.Reference || type.arguments.length !== 0)
      throw new Failure('call-mapping', 'act 目标类型错误', {})
    const targetClass: string = type.name
    const target: ActTarget = Option.getOrThrow(
      Option.fromNullishOr(
        this.basis.data.targets.find((item: ActTarget): boolean => item.className === targetClass),
      ),
    )
    let ownerName: string = 'this'
    const argument: TsViewExpression = Option.getOrThrow(Option.fromUndefinedOr(owner.arguments[0]))
    if (owner.arguments.length !== 1)
      throw new Failure('call-mapping', 'act 选择器必须有一个参数', {})
    if (path === 'Act.self') {
      if (!(argument instanceof ThisExpression) || !this.basis.isCurrent(target))
        throw new Failure('call-mapping', 'Act.self 只能指向当前零件', {})
    } else {
      if (
        (path === 'Act.byName' &&
          argument instanceof TextExpression &&
          argument.kind === TextExpressionKind.String) ||
        (path === 'Act.byId' &&
          argument instanceof TextExpression &&
          argument.kind === TextExpressionKind.Number)
      )
        ownerName = argument.text
      else
        throw new Failure('call-mapping', 'Act.byId 使用整数 ID，Act.byName 使用字符串逻辑名', {})
    }
    const stub: CallSignature = CallMapping.empty(
      CallKind.Action,
      '',
      Option.some(target.deviceType),
      Option.some(ownerName),
      path === 'Act.byName',
    )
    const resolved: ActTarget = this.basis.target(stub)
    if (resolved.className !== targetClass)
      throw new Failure('call-mapping', 'act 选择器与目标类型不一致', {})
    const custom: Option.Option<TargetMethod> = Option.fromNullishOr(
      target.methods.find((method: TargetMethod): boolean => method.tsName === name),
    )
    const method: PlatformMethod = Option.isSome(custom)
      ? CallMapping.customMethod(target, custom.value, this.basis)
      : this.reverseMethod(
          CallKind.Action,
          Option.some(target.deviceType),
          name,
          genericTypes,
          argumentCount,
        )
    return { method, call: { ...stub, functionName: method.besName } }
  }

  /** @anchor bescript-ts-calls */
  private reverseMethod(
    kind: CallKind,
    ownerType: Option.Option<string>,
    name: string,
    genericTypes: readonly VarTypeName[],
    argumentCount: number,
  ): PlatformMethod {
    return Option.getOrThrowWith(
      this.basis.compression.reverse(kind, ownerType, name, genericTypes, argumentCount),
      (): Error =>
        new Failure('call-mapping', '无对应的 TS 调用: ' + name, { kind, name, argumentCount }),
    )
  }

  /** @anchor bescript-ts-calls */
  public static parameter(typeName: VarTypeName): ParameterSemantics {
    return {
      typeName,
      valueType: typeName,
      implicitString: false,
      constant: BescriptTypes.valueParameterTypes.has(typeName)
        ? ConstantKind.Value
        : ConstantKind.Empty,
      enumName: Option.none(),
    }
  }

  /** @anchor bescript-ts-calls */
  public static empty(
    kind: CallKind,
    functionName: string,
    ownerType: Option.Option<string>,
    ownerName: Option.Option<string>,
    ownerNameIsAlias: boolean,
  ): CallSignature {
    return {
      kind,
      functionName,
      ownerType,
      ownerName,
      ownerNameIsAlias,
      arguments: [],
      returnVariable: Option.none(),
      discardsReturn: false,
    }
  }
}
