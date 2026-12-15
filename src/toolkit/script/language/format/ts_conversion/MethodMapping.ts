import { ScriptOrigin } from '../../../../project/LogicalEntities.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  TextExpression,
  ArrayExpression,
  TsViewMethod,
  TsViewTypeKind,
  TsViewType,
  MethodVisibility,
  TextExpressionKind,
} from './TsViewAst.ts'
import { Array as EffectArray, Option } from 'effect'
import type { DeviceFunction, PrintLocalAst } from '../device_context/DeviceContext.ts'
import type { DeviceMetadata } from '../device_context/DeviceMetadata.ts'
import { type ScriptGroup, ScriptGroupKind } from '../device_context/ScriptList.ts'
import type { GlobalVariable } from '../device_context/GlobalVariables.ts'
import type { LocalAst, LocalAstNode } from '../local_ast/LocalAst.ts'
import type { ScriptParameter } from '../vocabulary/Vocabulary.ts'
import {
  ConversionBasis,
  type PlatformEvent,
  type ActTarget,
  type TargetMethod,
} from './ConversionBasis.ts'
import type { TsViewBlock, TsViewExpression, TsViewProperty } from './TsViewAst.ts'
import { VariableMapping } from './VariableMapping.ts'
import { StatementAwait, StatementMapping } from './StatementMapping.ts'
import { TsViewNames } from './TsViewNames.ts'
import { MethodOrigins } from './MethodOrigins.ts'

/** @anchor bescript-ts-methods */
export interface BoundMethod {
  readonly method: TsViewMethod
  readonly group: ScriptGroup<DeviceFunction>
  readonly item: DeviceFunction
  readonly groupIndex: number
}

interface MethodGroup {
  readonly kind: ScriptGroup<DeviceFunction>['kind']
  readonly eventName: ScriptGroup<DeviceFunction>['eventName']
}

/** @anchor bescript-ts-methods */
interface MethodAccess {
  readonly binding: DeviceFunction['binding']
  readonly isPrivate: boolean
}

/** @anchor bescript-ts-methods */
export class MethodMapping {
  private constructor() {}

  /**
   * @anchor bescript-ts-methods
   * @fallback 事件方法没有返回参数时生成 void 返回类型。
   * @throws {Failure<"statement-mapping", {}>} 语句映射无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 方法转换失败。
   */
  public static toTs(
    item: DeviceFunction<PrintLocalAst>,
    group: MethodGroup,
    globals: readonly GlobalVariable[],
    basis: ConversionBasis,
  ): TsViewMethod {
    const parameters: readonly ScriptParameter[] = MethodMapping.parameters(item.ast, group, basis)
    const returned: Option.Option<ScriptParameter> =
      group.kind === ScriptGroupKind.Event ? Option.none() : item.ast.header.returnParameter
    const variables: VariableMapping = new VariableMapping(basis, globals, parameters)
    const statements: StatementMapping = new StatementMapping(basis, variables, returned)
    const block: TsViewBlock = statements.toTs(
      { ...item.ast, header: { ...item.ast.header, parameters, returnParameter: returned } },
      MethodOrigins.positions(
        Option.toArray(item.ast.source).flatMap(
          (layout: Option.Option.Value<PrintLocalAst['source']>): typeof layout.nodes =>
            layout.nodes,
        ),
        item.binding.sourceRelativePath,
      ),
    )
    const asynchronous: boolean = StatementAwait.hasAwait(block)
    const returnType: TsViewType = Option.isSome(returned)
      ? TsViewType.reference(basis.type(returned.value.typeName), [])
      : TsViewType.voidType
    return new TsViewMethod(
      MethodMapping.name(item, group, basis.data.events),
      group.kind === ScriptGroupKind.Event
        ? MethodVisibility.Event
        : item.binding.isPrivate || item.ast.header.isPrivate
          ? MethodVisibility.Protected
          : MethodVisibility.Public,
      asynchronous,
      parameters.map(
        /**
         * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
         */
        (parameter: ScriptParameter): TsViewMethod['parameters'][number] => ({
          name: TsViewNames.encode(parameter.name),
          type: TsViewType.reference(basis.type(parameter.typeName), []),
        }),
      ),
      asynchronous ? TsViewType.reference('Promise', [returnType]) : returnType,
      block,
      MethodMapping.metadata(item, returned, basis),
      ['sourcePath: ' + item.binding.sourceRelativePath],
    )
  }

  private static metadata(
    item: DeviceFunction<PrintLocalAst>,
    returned: Option.Option<ScriptParameter>,
    basis: ConversionBasis,
  ): readonly TsViewProperty[] {
    const fields: Map<string, TsViewExpression> = new Map([
      ['name', new TextExpression(TextExpressionKind.String, item.binding.name)],
    ])
    const { header }: PrintLocalAst = item.ast
    if (Option.isSome(item.binding.guid))
      fields.set(
        'repo',
        new TextExpression(TextExpressionKind.Identifier, 'guid_' + item.binding.guid.value),
      )
    if (Option.isSome(header.color))
      fields.set(
        'color',
        new ArrayExpression(
          [header.color.value.red, header.color.value.green, header.color.value.blue].map(
            (channel: number): TsViewExpression =>
              new TextExpression(TextExpressionKind.Number, String(channel)),
          ),
        ),
      )
    const flags: readonly (readonly [string, boolean])[] = [
      ['debug', header.debug],
      ['skip', header.skip],
      ['private', header.isPrivate || item.binding.isPrivate],
    ]
    for (const [key, enabled] of flags)
      if (enabled) fields.set(key, new TextExpression(TextExpressionKind.Boolean, 'true'))
    if (Option.isSome(header.comment))
      fields.set('comment', new TextExpression(TextExpressionKind.String, header.comment.value))
    if (Option.isSome(returned)) {
      fields.set('retVar', new TextExpression(TextExpressionKind.String, returned.value.name))
      fields.set(
        'retVarType',
        new TextExpression(TextExpressionKind.String, basis.type(returned.value.typeName)),
      )
    }
    return [...fields].map(([name, initializer]: [string, TsViewExpression]): TsViewProperty => ({
      name,
      initializer,
      comment: Option.none(),
    }))
  }

  /**
   * @anchor bescript-ts-methods
   * @throws {Failure<"method-mapping", { expected: string; }>} 脚本名称不能修改。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   * @throws {Failure<"statement-mapping", {}>} 语句映射无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 方法还原失败。
   */
  public static fromTs(
    { method, group, item }: BoundMethod,
    globals: readonly GlobalVariable[],
    basis: ConversionBasis,
  ): DeviceFunction {
    const declaredName: Option.Option<TsViewProperty> = Option.fromUndefinedOr(
      method.metadata.find((property: TsViewProperty): boolean => property.name === 'name'),
    )
    if (
      Option.isSome(declaredName) &&
      (!(declaredName.value.initializer instanceof TextExpression) ||
        declaredName.value.initializer.kind !== TextExpressionKind.String ||
        declaredName.value.initializer.text !== item.binding.name)
    )
      throw new Failure('method-mapping', '脚本名称不能修改', {
        expected: item.binding.name,
      })
    const parameters: readonly ScriptParameter[] = MethodMapping.readParameters(method, basis)
    const returned: Option.Option<ScriptParameter> =
      group.kind === ScriptGroupKind.Event ? Option.none() : item.ast.header.returnParameter
    MethodMapping.checkReturnType(method, returned, basis)
    if (group.kind === ScriptGroupKind.Event) {
      const expected: readonly ScriptParameter[] = MethodMapping.parameters(item.ast, group, basis)
      if (
        parameters.length !== expected.length ||
        expected.some((parameter: ScriptParameter, index: number): boolean => {
          const actual: ScriptParameter = EffectArray.getUnsafe(parameters, index)
          return parameter.name !== actual.name || parameter.typeName !== actual.typeName
        })
      )
        throw new Failure('method-mapping', '事件签名由平台决定，不能修改', {})
    }
    const visibility: MethodAccess = MethodMapping.visibility(method, item, group.kind)
    const variables: VariableMapping = new VariableMapping(basis, globals, parameters)
    const block: TsViewBlock = method.body
    if (StatementAwait.hasAwait(block) !== method.asynchronous)
      throw new Failure('method-mapping', '方法 async 修饰符必须与实际等待一致', {})
    const nodes: readonly LocalAstNode[] = new StatementMapping(basis, variables, returned).fromTs(
      block,
      item.ast,
    )
    return {
      binding: visibility.binding,
      ast: {
        ...item.ast,
        header: {
          ...item.ast.header,
          parameters:
            group.kind === ScriptGroupKind.Event ? item.ast.header.parameters : parameters,
          isPrivate: visibility.isPrivate,
        },
        nodes,
      },
    }
  }

  /**
   * @anchor bescript-ts-targets
   * @throws {Failure<"method-mapping", {}>} 方法可见性与脚本分组不一致。
   * @throws {Failure<"conversion-basis", {}>} 当前 act 目标身份与转换依据不一致。
   */
  public static targets(
    methods: readonly BoundMethod[],
    metadata: DeviceMetadata,
    lookup: ConversionBasis,
  ): ConversionBasis {
    const entries: DeviceFunction[] = []
    const asynchronous: Set<string> = new Set()
    for (const { method, group, item } of methods) {
      if (group.kind !== ScriptGroupKind.Custom) continue
      const visibility: MethodAccess = MethodMapping.visibility(method, item, group.kind)
      entries.push({
        binding: visibility.binding,
        ast: {
          ...item.ast,
          header: {
            ...item.ast.header,
            parameters: MethodMapping.readParameters(method, lookup),
            isPrivate: visibility.isPrivate,
          },
        },
      })
      if (method.asynchronous) asynchronous.add(item.binding.name)
    }
    const own: ActTarget = ConversionBasis.currentTarget(
      {
        metadata,
        globalVariables: [],
        scriptGroups: [{ kind: ScriptGroupKind.Custom, eventName: Option.none(), entries }],
      },
      lookup.data,
    )
    return lookup.withCurrentTarget({
      ...own,
      methods: own.methods.map((method: TargetMethod): TargetMethod => ({
        ...method,
        asynchronous: asynchronous.has(method.besName),
      })),
    })
  }

  /** @anchor bescript-ts-methods */
  private static readParameters(
    method: TsViewMethod,
    basis: ConversionBasis,
  ): readonly ScriptParameter[] {
    return method.parameters.map(
      /**
       * @anchor bescript-ts-methods
       * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
       * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
       */
      (parameter: TsViewMethod['parameters'][number]): ScriptParameter => ({
        name: TsViewNames.decode(parameter.name),
        typeName: basis.fromType(parameter.type),
      }),
    )
  }

  /**
   * @anchor bescript-ts-methods
   * @throws {Failure<"method-mapping", {}>} 方法可见性与脚本分组不一致。
   */
  private static visibility(
    method: TsViewMethod,
    item: DeviceFunction,
    kind: MethodGroup['kind'],
  ): MethodAccess {
    if (kind === ScriptGroupKind.Event) {
      if (method.visibility !== MethodVisibility.Event)
        throw new Failure('method-mapping', '事件脚本必须在注册回调内', {})
      return { binding: item.binding, isPrivate: item.ast.header.isPrivate }
    }
    if (method.visibility === MethodVisibility.Event)
      throw new Failure('method-mapping', '自定义脚本只能是 public 或 protected', {})
    const protectedMethod: boolean = method.visibility === MethodVisibility.Protected
    const original: boolean = item.ast.header.isPrivate || item.binding.isPrivate
    if (original === protectedMethod)
      return { binding: item.binding, isPrivate: item.ast.header.isPrivate }
    if (item.binding.origin === ScriptOrigin.Inline)
      return { binding: item.binding, isPrivate: protectedMethod }
    if (!protectedMethod && item.ast.header.isPrivate)
      throw new Failure('method-mapping', '源码 private 不能通过公开仓库引用绕过', {})
    return {
      binding: { ...item.binding, isPrivate: protectedMethod },
      isPrivate: item.ast.header.isPrivate,
    }
  }

  /** @anchor bescript-ts-methods */
  private static parameters(
    ast: Pick<LocalAst, 'header'>,
    group: MethodGroup,
    basis: ConversionBasis,
  ): readonly ScriptParameter[] {
    if (group.kind === ScriptGroupKind.Custom) return ast.header.parameters
    return Option.getOrThrow(
      Option.fromNullishOr(
        basis.data.events.find((event: PlatformEvent): boolean =>
          Option.contains(event.name)(group.eventName),
        ),
      ),
    ).parameters
  }

  /**
   * @anchor bescript-ts-methods
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  public static name(
    item: Pick<DeviceFunction, 'binding'>,
    group: MethodGroup,
    events: readonly PlatformEvent[],
  ): string {
    const name: string = TsViewNames.encode(item.binding.name)
    return Option.match(group.eventName, {
      onNone: (): string => name,
      onSome: (event: string): string =>
        Option.getOrThrow(
          Option.fromUndefinedOr(
            events.find((entry: PlatformEvent): boolean => entry.name === event),
          ),
        ).registrationName +
        '.' +
        name,
    })
  }

  /**
   * @anchor bescript-ts-methods
   * @fallback 异步方法没有泛型返回类型数组时按空数组校验 Promise 合同。
   * @fallback 没有脚本返回参数时校验 void 返回类型。
   * @throws {Failure<"method-mapping", {}>} 方法返回类型与脚本头不一致。
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   */
  private static checkReturnType(
    method: TsViewMethod,
    returned: Option.Option<ScriptParameter>,
    basis: ConversionBasis,
  ): void {
    let type: TsViewType = method.type
    if (method.asynchronous) {
      if (
        type.kind !== TsViewTypeKind.Reference ||
        type.name !== 'Promise' ||
        type.arguments.length !== 1
      )
        throw new Failure('method-mapping', '异步方法必须返回 Promise', {})
      type = Option.getOrThrow(Option.fromUndefinedOr(type.arguments[0]))
    }
    if (
      Option.isSome(returned)
        ? basis.fromType(type) !== returned.value.typeName
        : type.kind !== TsViewTypeKind.Void
    )
      throw new Failure('method-mapping', '方法返回类型与脚本头不一致', {})
  }
}
