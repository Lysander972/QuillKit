import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  TsViewCall,
  ObjectExpression,
  AssertionExpression,
  MemberExpression,
  TextExpression,
  TsViewField,
  type TsViewMember,
  TsViewType,
  TextExpressionKind,
} from './TsViewAst.ts'
import type { GlobalVariable } from '../device_context/GlobalVariables.ts'
import { BescriptTypes, VarTypeName } from '../vocabulary/Vocabulary.ts'
import type { ConversionBasis } from './ConversionBasis.ts'
import { TsViewExpressions, type TsViewExpression, type TsViewProperty } from './TsViewAst.ts'
import { TsGeneratedMember } from './TsGeneratedMember.ts'
import { TsViewNames } from './TsViewNames.ts'
import type { Option } from 'effect'

interface GlobalProjection {
  readonly name: string
  readonly type: TsViewType
  readonly comment: Option.Option<string>
  readonly hasInitializer: boolean
}

/** @anchor bescript-ts-device */
export class GlobalMapping {
  private static readonly initializer: string = 'GlobalVarInitialize'
  private constructor() {}

  public static toTs(variables: readonly GlobalVariable[], basis: ConversionBasis): TsViewField {
    return new TsViewField(
      TsGeneratedMember.globals,
      new ObjectExpression(
        variables.map(
          /**
           * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
           */
          (variable: GlobalVariable): TsViewProperty => ({
            name: TsViewNames.encode(variable.name),
            comment: variable.comment,
            initializer: BescriptTypes.hasGlobalInitializer(variable.typeName)
              ? new TsViewCall(
                  MemberExpression.fromPath(
                    basis.type(variable.typeName) + '.' + GlobalMapping.initializer,
                  ),
                  [],
                  [],
                )
              : new AssertionExpression(
                  new ObjectExpression([], false),
                  TsViewType.reference(basis.type(variable.typeName), []),
                ),
          }),
        ),
        true,
      ),
    )
  }

  /**
   * @throws {Failure<"global-mapping", {}>} 全局变量必须声明为 readonly #globals 对象。
   */
  public static fromTs(member: TsViewField, basis: ConversionBasis): readonly GlobalVariable[] {
    return GlobalMapping.projectedTypes(member).map(
      /**
       * @anchor bescript-ts-device
       * @throws {Failure<"global-mapping", {}>} 全局类型与声明初始化方式不一致。
       * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
       * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
       */
      (property: GlobalProjection): GlobalVariable => {
        const typeName: VarTypeName = BescriptTypes.globalVarType.parse(
          basis.fromType(property.type),
        )
        if (BescriptTypes.hasGlobalInitializer(typeName) !== property.hasInitializer)
          throw new Failure('global-mapping', '全局类型与声明初始化方式不一致', {})
        return { name: TsViewNames.decode(property.name), typeName, comment: property.comment }
      },
    )
  }

  /**
   * @anchor bescript-ts-device
   * @throws {Failure<"global-mapping", {}>} 全局变量必须声明为 readonly #globals 对象。
   */
  public static projectedTypes(member: TsViewMember): readonly GlobalProjection[] {
    if (
      !(member instanceof TsViewField) ||
      member.name !== TsGeneratedMember.globals ||
      !(member.initializer instanceof ObjectExpression)
    )
      throw new Failure('global-mapping', '全局变量必须声明为 readonly #globals 对象', {})
    return member.initializer.properties.map(
      /**
       * @anchor bescript-ts-device
       * @throws {Failure<"global-mapping", {}>} 全局变量声明初始化方式无效。
       */
      (property: TsViewProperty): GlobalProjection => {
        const expression: TsViewExpression = property.initializer
        if (expression instanceof AssertionExpression) {
          if (
            !(expression.expression instanceof ObjectExpression) ||
            expression.expression.properties.length !== 0
          )
            throw new Failure('global-mapping', '该全局类型不能使用空对象作为声明占位', {})
          return {
            name: property.name,
            type: expression.type,
            comment: property.comment,
            hasInitializer: false,
          }
        }
        const initializer: TsViewExpression = TsViewExpressions.unwrap(expression)
        if (!(initializer instanceof TsViewCall))
          throw new Failure('global-mapping', '全局变量只允许固定默认初始化', {})
        const callee: TsViewExpression = initializer.expression
        if (
          initializer.arguments.length !== 0 ||
          initializer.typeArguments.length !== 0 ||
          !(callee instanceof MemberExpression) ||
          !(callee.expression instanceof TextExpression) ||
          callee.expression.kind !== TextExpressionKind.Identifier ||
          callee.name !== GlobalMapping.initializer
        )
          throw new Failure('global-mapping', '全局变量只允许固定默认初始化', {})
        return {
          name: property.name,
          type: TsViewType.reference(callee.expression.text, []),
          comment: property.comment,
          hasInitializer: true,
        }
      },
    )
  }
}
