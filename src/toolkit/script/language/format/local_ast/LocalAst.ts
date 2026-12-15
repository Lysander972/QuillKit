import { Failure } from '../../../../foundation/failures/Failure.ts'
import { CanvasText } from '../../../../canvas/CanvasText.ts'
import { Option } from 'effect'
import { z } from 'zod'
import { GuidFormat } from '../../../../project/GuidFormat.ts'
import { CodeFileVersion } from '../code_file/CodeFile.ts'
import { BodyFieldKey, BodySignatureField, SourceLayoutSchema } from './SourceLayout.ts'
import type { NodeSource, ScriptSource, SourceField } from './SourceLayout.ts'

import {
  BescriptSchema,
  BescriptNames,
  BescriptTypes,
  type ScriptHeader,
  type ScriptParameter,
  VarTypeName,
} from '../vocabulary/Vocabulary.ts'

/** @anchor bescript-local-ast */
export enum StatementKind {
  If = 'if',
  While = 'while',
  Delay = 'delay',
  Async = 'async',
  Comment = 'comment',
  Skip = 'skip',
  Break = 'break',
  Continue = 'continue',
  Call = 'call',
}

/** @anchor bescript-local-ast */
export enum CallKind {
  Function = 'fun',
  ToolFunction = 'toolf',
  VariableFunction = 'varf',
  Action = 'act',
  DeviceFunction = 'dvf',
}

/** @anchor bescript-local-ast */
export interface CallArgument {
  readonly sourceRef: Option.Option<number>
  readonly variable: boolean
  readonly typeName: string
  readonly decodedText: string
  readonly varType: Option.Option<VarTypeName>
}

/** @anchor bescript-local-ast */
export interface CallSignature {
  readonly kind: CallKind
  readonly functionName: string
  readonly ownerType: Option.Option<string>
  readonly ownerName: Option.Option<string>
  readonly ownerNameIsAlias: boolean
  readonly arguments: readonly CallArgument[]
  readonly returnVariable: Option.Option<ScriptParameter>
  readonly discardsReturn: boolean
}

/** @anchor bescript-local-ast */
export interface LocalAstNode {
  readonly sourceRef: Option.Option<number>
  readonly kind: StatementKind
  readonly line: number
  readonly depth: number
  readonly disabled: boolean
  readonly text: string
  readonly children: readonly LocalAstNode[]
  readonly call: Option.Option<CallSignature>
}

/** @anchor bescript-local-ast */
export interface VariableBinding {
  readonly name: string
  readonly typeName: VarTypeName
}

/** @anchor bescript-local-ast */
export interface LocalAstBody {
  readonly header: ScriptHeader
  readonly nodes: readonly LocalAstNode[]
}

export interface LocalAst extends LocalAstBody {
  readonly source: Option.Option<ScriptSource>
  readonly version: CodeFileVersion
  readonly sourceText: string
}

export interface CanvasArgumentSite {
  readonly node: LocalAstNode
  readonly argument: CallArgument
}

interface CallSite {
  readonly node: LocalAstNode
  readonly call: CallSignature
}

/** @anchor bescript-local-ast */
export class LocalAstNodes {
  private constructor() {}

  public static byLevel(roots: readonly LocalAstNode[]): readonly LocalAstNode[] {
    const nodes: LocalAstNode[] = [...roots]
    for (const node of nodes) nodes.push(...node.children)
    return nodes
  }

  public static callsByLevel(roots: readonly LocalAstNode[]): readonly CallSite[] {
    const sites: CallSite[] = []
    for (const node of LocalAstNodes.byLevel(roots))
      if (Option.isSome(node.call)) sites.push({ node, call: node.call.value })
    return sites
  }
}

/** @anchor bescript-local-ast */
export class CallArguments {
  private constructor() {}

  public static stringConstant(call: CallSignature, index: number): Option.Option<string> {
    return Option.map(
      Option.filter(
        Option.fromUndefinedOr(call.arguments[index]),
        (argument: CallArgument): boolean =>
          !argument.variable && Option.contains(VarTypeName.String)(argument.varType),
      ),
      (argument: CallArgument): string => argument.decodedText,
    )
  }
}

/** @anchor bescript-local-ast */
export class LocalAstCalls {
  private constructor() {}

  public static readVariables(nodes: readonly LocalAstNode[]): readonly string[] {
    const variables: string[] = []
    for (const { node, call } of LocalAstCalls.sites(nodes)) {
      if (node.disabled) continue
      for (const argument of call.arguments)
        if (argument.variable) variables.push(argument.decodedText)
      if (call.kind === CallKind.DeviceFunction || call.kind === CallKind.VariableFunction)
        variables.push(Option.getOrThrow(call.ownerName))
    }
    return variables
  }

  private static sites(nodes: readonly LocalAstNode[]): readonly CallSite[] {
    const sites: CallSite[] = []
    const pending: LocalAstNode[] = [...nodes].reverse()
    while (pending.length !== 0) {
      const node: LocalAstNode = Option.getOrThrow(Option.fromUndefinedOr(pending.pop()))
      if (Option.isSome(node.call)) sites.push({ node, call: node.call.value })
      for (let index: number = node.children.length - 1; index >= 0; index -= 1)
        pending.push(Option.getOrThrow(Option.fromUndefinedOr(node.children[index])))
    }
    return sites
  }

  public static canvasArguments(nodes: readonly LocalAstNode[]): readonly CanvasArgumentSite[] {
    const argumentsFound: CanvasArgumentSite[] = []
    for (const { node, call } of LocalAstCalls.sites(nodes))
      for (const argument of call.arguments)
        if (argument.typeName === 'Canvas') argumentsFound.push({ node, argument })
    return argumentsFound
  }

  /** @anchor bescript-local-ast */
  public static bindings(ast: LocalAstBody): readonly VariableBinding[] {
    const bindings: Map<string, VarTypeName> = new Map<string, VarTypeName>()
    for (const parameter of ast.header.parameters) {
      bindings.set(parameter.name, parameter.typeName)
    }
    for (const { call } of LocalAstCalls.sites(ast.nodes)) {
      if (Option.isSome(call.returnVariable)) {
        const variable: ScriptParameter = call.returnVariable.value
        if (!bindings.has(variable.name)) bindings.set(variable.name, variable.typeName)
      }
    }
    return Array.from(bindings, ([name, typeName]: [string, VarTypeName]): VariableBinding => ({
      name,
      typeName,
    }))
  }
}

/** @anchor bescript-local-ast */
export class CallSourceFields {
  private readonly source: NodeSource

  public constructor(source: NodeSource) {
    this.source = source
  }

  public name(kind: CallKind): Option.Option<SourceField> {
    return this.field(
      BodySignatureField.part(kind === CallKind.Function || kind === CallKind.ToolFunction ? 0 : 2),
    )
  }

  public argumentAt(column: number): Option.Option<number> {
    const offset: number = column - this.source.prefix.length
    const range: SourceField = Option.getOrThrow(this.field(BodyFieldKey.arguments))
    if (offset < range.start || offset > range.end) return Option.none()
    let activeParameter: number = 0
    for (let index: number = 1; index < this.source.argumentCount; index += 1) {
      const type: SourceField = Option.getOrThrow(this.field(BodyFieldKey.argumentType(index)))
      if (type.start > offset) break
      activeParameter = index
    }
    return Option.some(activeParameter)
  }

  private field(key: string): Option.Option<SourceField> {
    return Option.fromUndefinedOr(
      this.source.fields.find((field: SourceField): boolean => field.key === key),
    )
  }
}

/** @anchor bescript-local-ast */
export class LocalAstCallRewriter {
  private constructor() {}

  /** @anchor bescript-local-ast */
  public static map(
    nodes: readonly LocalAstNode[],
    change: (call: CallSignature, node: LocalAstNode) => CallSignature,
  ): readonly LocalAstNode[] {
    return nodes.map((node: LocalAstNode): LocalAstNode => ({
      ...node,
      children: LocalAstCallRewriter.map(node.children, change),
      call: Option.map(node.call, (call: CallSignature): CallSignature => change(call, node)),
    }))
  }
}

/** @anchor bescript-local-ast */
export class LocalAstDocument {
  private constructor() {}

  /** @anchor bescript-local-ast */
  public static newScript(name: string): LocalAst {
    return {
      source: Option.none(),
      version: CodeFileVersion.V2,
      sourceText: '',
      nodes: [],
      header: {
        name,
        comment: Option.none(),
        debug: false,
        skip: false,
        isPrivate: false,
        guid: Option.none(),
        color: Option.none(),
        parameters: [],
        returnParameter: Option.none(),
      },
    }
  }
}

/** @anchor bescript-local-ast */
export class LocalAstSchema {
  public static readonly statementKind: z.ZodEnum<typeof StatementKind> = z.enum(StatementKind)
  public static readonly callKind: z.ZodEnum<typeof CallKind> = z.enum(CallKind)

  private static readonly argument: z.ZodType<CallArgument> = z.strictObject({
    sourceRef: BescriptSchema.option(z.number().int().min(0)),
    variable: z.boolean(),
    typeName: z.string().min(1).refine(BescriptNames.isBareIdentifier),
    decodedText: z.string(),
    varType: BescriptSchema.option(BescriptTypes.varType),
  })

  private static readonly call: z.ZodType<CallSignature> = z.strictObject({
    kind: LocalAstSchema.callKind,
    functionName: z
      .string()
      .min(1)
      .refine((name: string): boolean => !BescriptNames.rejectsName(name)),
    ownerType: BescriptSchema.option(z.string().min(1).refine(BescriptNames.isBareIdentifier)),
    ownerName: BescriptSchema.option(
      z
        .string()
        .min(1)
        .refine((name: string): boolean => !BescriptNames.rejectsName(name)),
    ),
    ownerNameIsAlias: z.boolean(),
    arguments: z.array(LocalAstSchema.argument),
    returnVariable: BescriptSchema.option(BescriptSchema.parameter),
    discardsReturn: z.boolean(),
  })

  private static readonly node: z.ZodType<LocalAstNode> = z.lazy((): z.ZodType<LocalAstNode> =>
    z.strictObject({
      sourceRef: BescriptSchema.option(z.number().int().min(0)),
      kind: LocalAstSchema.statementKind,
      line: z.number().int().min(1),
      depth: z.number().int().min(0),
      disabled: z.boolean(),
      text: z.string(),
      children: z.array(LocalAstSchema.node),
      call: BescriptSchema.option(LocalAstSchema.call),
    }),
  )

  private static readonly header: z.ZodType<ScriptHeader> = z.strictObject({
    name: z.string().min(1),
    comment: BescriptSchema.option(z.string()),
    debug: z.boolean(),
    skip: z.boolean(),
    isPrivate: z.boolean(),
    guid: BescriptSchema.option(z.string().refine(GuidFormat.validate)),
    color: BescriptSchema.option(BescriptSchema.color),
    parameters: z.array(BescriptSchema.parameter),
    returnParameter: BescriptSchema.option(BescriptSchema.parameter),
  })

  private static readonly document: z.ZodType<LocalAst> = z.strictObject({
    source: BescriptSchema.option(SourceLayoutSchema.source),
    version: z.enum(CodeFileVersion),
    header: LocalAstSchema.header,
    sourceText: z.string(),
    nodes: z.array(LocalAstSchema.node),
  })

  private constructor() {}

  /**
   * @anchor bescript-local-ast
   * @external-input-exempt BeScript 编辑载体的语法树在这里按 schema 校验。
   * @throws {Failure<"local-ast", {}>} 根节点深度必须为 0。
   */
  public static parse(input: unknown): LocalAst {
    const ast: LocalAst = LocalAstSchema.document.parse(input)
    LocalAstSchema.checkHeader(ast.header)
    for (const node of ast.nodes) {
      if (node.depth !== 0) {
        throw new Failure('local-ast', '根节点深度必须为 0', {})
      }
      LocalAstSchema.checkNode(node)
    }
    return ast
  }

  /**
   * @anchor bescript-local-ast
   * @throws {Failure<"local-ast", {}>} 脚本名包含保留前缀或需要转义的字符。
   */
  private static checkHeader(header: ScriptHeader): void {
    if (BescriptNames.rejectsName(header.name)) {
      throw new Failure('local-ast', '脚本名包含保留前缀或需要转义的字符', {})
    }
    LocalAstSchema.checkNames(header)
  }

  /**
   * @anchor bescript-local-ast
   * @throws {Failure<"local-ast", { name: string; }>} 参数名重复。
   */
  private static checkNames(header: ScriptHeader): void {
    const names: Set<string> = new Set<string>()
    for (const parameter of header.parameters) {
      if (names.has(parameter.name)) {
        throw new Failure('local-ast', '参数名 重复: ' + parameter.name, { name: parameter.name })
      }
      names.add(parameter.name)
    }
  }

  /**
   * @anchor bescript-local-ast
   * @throws {Failure<"local-ast", { kind: StatementKind; }>} 语句必须携带或不携带调用，且不能包含子节点。
   */
  private static checkNode(node: LocalAstNode): void {
    const opensBlock: boolean = node.kind === StatementKind.If || node.kind === StatementKind.While
    const carriesCall: boolean =
      node.kind !== StatementKind.Comment && node.kind !== StatementKind.Skip
    if (carriesCall && Option.isNone(node.call)) {
      throw new Failure('local-ast', node.kind + ' 语句必须携带调用', { kind: node.kind })
    }
    if (!carriesCall && Option.isSome(node.call)) {
      throw new Failure('local-ast', node.kind + ' 语句不能携带调用', { kind: node.kind })
    }
    if (!opensBlock && node.children.length !== 0) {
      throw new Failure('local-ast', node.kind + ' 语句不能包含子节点', { kind: node.kind })
    }
    if (Option.isSome(node.call)) {
      LocalAstSchema.checkCall(node.call.value)
    }
    for (const child of node.children) {
      if (child.depth !== node.depth + 1) {
        throw new Failure('local-ast', '子节点深度必须比块语句深一层', {})
      }
      LocalAstSchema.checkNode(child)
    }
  }

  /**
   * @anchor bescript-local-ast
   * @format-exempt bescript-scalar-text
   * @throws {Failure<"local-ast", { kind: CallKind; }>} 调用的属主类型、属主名或别名标记无效。
   */
  private static checkCall(call: CallSignature): void {
    LocalAstSchema.checkSignature(call)
    const owned: boolean =
      call.kind === CallKind.VariableFunction ||
      call.kind === CallKind.Action ||
      call.kind === CallKind.DeviceFunction
    if (owned && (Option.isNone(call.ownerType) || Option.isNone(call.ownerName))) {
      throw new Failure('local-ast', call.kind + ' 调用必须携带属主类型和属主名', {
        kind: call.kind,
      })
    }
    if (
      call.kind === CallKind.VariableFunction &&
      Option.isSome(call.ownerType) &&
      !BescriptTypes.varType.safeParse(call.ownerType.value).success
    ) {
      throw new Failure('local-ast', call.kind + ' 的属主类型必须是词表类型', { kind: call.kind })
    }
    if (!owned && (Option.isSome(call.ownerType) || Option.isSome(call.ownerName))) {
      throw new Failure('local-ast', call.kind + ' 调用不能携带属主', { kind: call.kind })
    }
    if (!owned && call.ownerNameIsAlias) {
      throw new Failure('local-ast', call.kind + ' 调用不能把属主名标成别名', { kind: call.kind })
    }
    if (
      call.kind === CallKind.Action &&
      Option.isSome(call.ownerType) &&
      !z
        .string()
        .regex(/^[0-9]+$/u)
        .safeParse(call.ownerType.value).success
    ) {
      throw new Failure('local-ast', 'act 的属主类型必须是数字', {})
    }
    if (Option.isSome(call.returnVariable) && call.discardsReturn) {
      throw new Failure('local-ast', '调用不能同时保存返回值并丢弃返回值', {})
    }
    for (const argument of call.arguments) LocalAstSchema.checkArgument(argument)
  }

  /**
   * @anchor bescript-local-ast
   * @throws {Failure<"local-ast", {}>} 变量参数标记、名称、换行或内联 Canvas 结束标记无效。
   */
  private static checkArgument(argument: CallArgument): void {
    if (argument.variable !== (argument.typeName === 'var'))
      throw new Failure('local-ast', '变量参数标记必须与 var 参数头一致', {})
    if (
      argument.variable &&
      (argument.decodedText.length === 0 || BescriptNames.rejectsName(argument.decodedText))
    )
      throw new Failure('local-ast', '变量参数名无效', {})
    const inlineCanvas: boolean =
      argument.typeName === 'Canvas' && argument.decodedText.startsWith(CanvasText.hjsonPrefix)
    if (
      argument.decodedText.includes('\r') ||
      (!inlineCanvas && argument.decodedText.includes('\n'))
    )
      throw new Failure('local-ast', '参数换行只允许内联 Canvas 的 LF', {})
    if (inlineCanvas && !argument.decodedText.endsWith(CanvasText.wrapper))
      throw new Failure('local-ast', '内联 Canvas 缺少结束标记', {})
  }

  /**
   * @anchor bescript-local-ast
   * @throws {Failure<"local-ast", {}>} 调用签名部分不能包含空白、点或块定界符。
   */
  private static checkSignature(call: CallSignature): void {
    const methodParts: readonly string[] = call.functionName.split('.')
    const parts: string[] = [...methodParts]
    if (Option.isSome(call.ownerName)) parts.push(call.ownerName.value)
    if (Option.isSome(call.ownerType)) parts.push(call.ownerType.value)
    for (const part of parts) {
      if (!BescriptNames.isBareIdentifier(part) || part.includes('.'))
        throw new Failure('local-ast', '调用签名部分不能包含空白、点或块定界符', {})
    }
  }
}
