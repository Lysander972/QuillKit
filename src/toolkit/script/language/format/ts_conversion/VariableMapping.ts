import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  TextExpression,
  ThisExpression,
  MemberExpression,
  TsViewType,
  VariableStatement,
  TextExpressionKind,
} from './TsViewAst.ts'
import { Option } from 'effect'
import { LocalAstCalls, type LocalAstBody, type VariableBinding } from '../local_ast/LocalAst.ts'
import type { GlobalVariable } from '../device_context/GlobalVariables.ts'
import { type ScriptParameter, VarTypeName } from '../vocabulary/Vocabulary.ts'
import { ConversionBasis } from './ConversionBasis.ts'
import { TsViewExpressions, type TsViewExpression } from './TsViewAst.ts'
import { TsViewNames } from './TsViewNames.ts'
import { TsGeneratedMember } from './TsGeneratedMember.ts'

/** @anchor bescript-ts-bindings */
export class VariableMapping {
  private readonly locals: Map<string, VarTypeName> = new Map()
  private readonly globals: Map<string, VarTypeName>
  private readonly emitted: Set<string> = new Set()
  /** @anchor bescript-ts-bindings */
  public constructor(
    private readonly basis: ConversionBasis,
    globals: readonly GlobalVariable[],
    parameters: readonly ScriptParameter[],
  ) {
    this.globals = new Map(
      globals.map((variable: GlobalVariable): [string, VarTypeName] => [
        variable.name,
        variable.typeName,
      ]),
    )
    for (const parameter of parameters) {
      this.locals.set(parameter.name, parameter.typeName)
      this.emitted.add(parameter.name)
    }
  }

  /** @anchor bescript-ts-bindings */
  public collect(ast: LocalAstBody): void {
    const parameters: Set<string> = new Set(
      ast.header.parameters.map((parameter: ScriptParameter): string => parameter.name),
    )
    for (const binding of LocalAstCalls.bindings(ast)) {
      if (parameters.has(binding.name) || !this.globals.has(binding.name))
        this.locals.set(binding.name, binding.typeName)
    }
    if (
      Option.isSome(ast.header.returnParameter) &&
      !this.locals.has(ast.header.returnParameter.value.name) &&
      !this.globals.has(ast.header.returnParameter.value.name)
    )
      this.locals.set(
        ast.header.returnParameter.value.name,
        ast.header.returnParameter.value.typeName,
      )
  }

  /**
   * @anchor bescript-ts-bindings
   * @throws {Failure<"variable-mapping", { name: string; }>} 变量没有声明来源。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  public expression(name: string): TsViewExpression {
    if (this.locals.has(name))
      return new TextExpression(TextExpressionKind.Identifier, TsViewNames.encode(name))
    if (this.globals.has(name))
      return new MemberExpression(
        new MemberExpression(ThisExpression.instance, TsGeneratedMember.globals),
        TsViewNames.encode(name),
      )
    throw new Failure('variable-mapping', '变量没有声明来源: ' + name, { name })
  }

  /**
   * @anchor bescript-ts-bindings
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  public fromExpression(expression: TsViewExpression): ScriptParameter {
    return Option.getOrThrowWith(
      this.reference(expression),
      (): Error => new Failure('variable-mapping', '不支持的变量引用', {}),
    )
  }

  /**
   * @anchor bescript-ts-bindings
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  public reference(expression: TsViewExpression): Option.Option<ScriptParameter> {
    const node: TsViewExpression = TsViewExpressions.unwrap(expression)
    let name: string
    let variables: ReadonlyMap<string, VarTypeName>
    if (node instanceof TextExpression && node.kind === TextExpressionKind.Identifier) {
      name = TsViewNames.decode(node.text)
      variables = this.locals
    } else if (
      node instanceof MemberExpression &&
      node.expression instanceof MemberExpression &&
      node.expression.expression instanceof ThisExpression &&
      node.expression.name === TsGeneratedMember.globals
    ) {
      name = TsViewNames.decode(node.name)
      variables = this.globals
    } else return Option.none()
    return Option.map(
      Option.fromUndefinedOr(variables.get(name)),
      (typeName: VarTypeName): ScriptParameter => ({ name, typeName }),
    )
  }

  /** @anchor bescript-ts-bindings */
  public type(name: string): VarTypeName {
    return Option.getOrThrow(
      Option.fromNullishOr(this.locals.has(name) ? this.locals.get(name) : this.globals.get(name)),
    )
  }

  /**
   * @anchor bescript-ts-bindings
   * @throws {Failure<"variable-mapping", { name: string; }>} 局部绑定类型冲突或重复声明。
   */
  public declare(parameter: ScriptParameter): void {
    if (this.locals.has(parameter.name) && this.locals.get(parameter.name) !== parameter.typeName)
      throw new Failure('variable-mapping', '局部绑定类型冲突: ' + parameter.name, {
        name: parameter.name,
      })
    if (this.emitted.has(parameter.name))
      throw new Failure('variable-mapping', '局部绑定重复声明: ' + parameter.name, {
        name: parameter.name,
      })
    this.locals.set(parameter.name, parameter.typeName)
    this.emitted.add(parameter.name)
  }

  /**
   * @anchor bescript-ts-bindings
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   */
  public declaration(name: string): Option.Option<VariableStatement> {
    if (!this.locals.has(name) || this.emitted.has(name)) return Option.none()
    this.emitted.add(name)
    return Option.some(
      new VariableStatement(
        TsViewNames.encode(name),
        TsViewType.reference(this.basis.type(this.type(name)), []),
        { source: Option.none(), range: Option.none() },
        Option.none(),
      ),
    )
  }

  /** @anchor bescript-ts-bindings */
  public bindings(): readonly VariableBinding[] {
    return Array.from(this.locals, ([name, typeName]: [string, VarTypeName]): VariableBinding => ({
      name,
      typeName,
    }))
  }
}
