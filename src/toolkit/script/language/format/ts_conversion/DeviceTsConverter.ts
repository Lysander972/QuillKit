import { Failure } from '../../../../foundation/failures/Failure.ts'
import { ScriptOrigin } from '../../../../project/LogicalEntities.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'
import { LocalAstDocument, LocalAstNodes, StatementKind } from '../local_ast/LocalAst.ts'
import type { NodeSourceCoordinates, ScriptSource } from '../local_ast/SourceLayout.ts'
import { AwaitMode, type PlatformEvent } from './ConversionBasis.ts'
import { Option } from 'effect'
import {
  DeviceContextSchema,
  type BescriptDeviceContext,
  type DeviceFunction,
  type PrintLocalAst,
  type PrintSource,
} from '../device_context/DeviceContext.ts'
import { GlobalVariableSchema, type GlobalVariable } from '../device_context/GlobalVariables.ts'
import { type ScriptGroup, ScriptGroupKind } from '../device_context/ScriptList.ts'
import type { CallSignature, LocalAstNode } from '../local_ast/LocalAst.ts'
import {
  ConversionBasis,
  type CompressionTable,
  type ConversionBasisData,
  type ActTarget,
  type TargetMethod,
  type PlatformMethod,
} from './ConversionBasis.ts'
import {
  TsViewExpressions,
  MemberExpression,
  type TsViewAst,
  type TsViewClass,
  type TsViewEvent,
  TsViewField,
  TsViewMethod,
  MethodVisibility,
  type TsViewMember,
} from './TsViewAst.ts'
import { GlobalMapping } from './GlobalMapping.ts'
import { MethodMapping, type BoundMethod } from './MethodMapping.ts'
import { CallMapping } from './CallMapping.ts'
import { TsViewNames } from './TsViewNames.ts'

export interface PrintBinding {
  readonly binding: DeviceFunction['binding']
  readonly astIndex: number
}

interface IndexedPrintContext extends Omit<BescriptDeviceContext, 'scriptGroups'> {
  readonly scriptGroups: readonly ScriptGroup<PrintBinding>[]
}

export interface DevicePrintData {
  readonly context: IndexedPrintContext
  readonly scripts: readonly PrintLocalAst[]
  readonly basis: ConversionBasisData
}

interface EventMethodRegistration {
  readonly eventName: string
  readonly name: string
}

interface DeviceClassIdentity {
  readonly name: string
  readonly base: string
  readonly exported: boolean
}

interface DeviceClassLayout {
  readonly external: Option.Option<DeviceClassIdentity>
  readonly execution: DeviceClassIdentity
}

/**
 * @anchor bescript-ts-device
 * @anchor bescript-second-language-boundary
 */
export class DevicePrintInput {
  private constructor() {}

  /**
   * @throws {Failure<"conversion-basis", {}>} 平台参数映射必须是完整的双向排列。
   * @throws {Failure<"compression-table", {}>} SDK 调用映射不是双射。
   */
  public static prepare(
    context: BescriptDeviceContext,
    basis: ConversionBasisData,
  ): DevicePrintData {
    const compression: CompressionTable = ConversionBasis.validatePlatform(basis)
    const methods: Set<PlatformMethod> = new Set()
    const scripts: PrintLocalAst[] = []
    const indices: Map<DeviceFunction['ast'], number> = new Map()
    const scriptGroups: readonly ScriptGroup<PrintBinding>[] = context.scriptGroups.map(
      (group: ScriptGroup<DeviceFunction>): ScriptGroup<PrintBinding> => ({
        kind: group.kind,
        eventName: group.eventName,
        entries: group.entries.map(({ binding, ast }: DeviceFunction): PrintBinding => {
          const existing: Option.Option<number> = Option.fromUndefinedOr(indices.get(ast))
          if (Option.isSome(existing)) return { binding, astIndex: existing.value }
          const astIndex: number = scripts.length
          indices.set(ast, astIndex)
          for (const { call } of LocalAstNodes.callsByLevel(ast.nodes)) {
            const method: Option.Option<PlatformMethod> = compression.forward(
              call.kind,
              call.ownerType,
              call.functionName,
            )
            if (Option.isSome(method)) methods.add(method.value)
          }
          scripts.push({
            header: ast.header,
            nodes: DevicePrintInput.nodes(ast.nodes),
            source: Option.map(ast.source, ({ nodes }: ScriptSource): PrintSource => ({
              nodes: nodes.map(
                ({
                  id,
                  openingRange,
                  closingRange,
                }: NodeSourceCoordinates): NodeSourceCoordinates => ({
                  id,
                  openingRange,
                  closingRange,
                }),
              ),
            })),
          })
          return { binding, astIndex }
        }),
      }),
    )
    const methodList: PlatformMethod[] = []
    for (const method of methods) methodList.push(method)
    return {
      context: {
        metadata: context.metadata,
        globalVariables: context.globalVariables,
        scriptGroups,
      },
      scripts,
      basis: {
        identity: basis.identity,
        targets: basis.targets,
        types: basis.types,
        methods: methodList,
        events: basis.events,
        enums: basis.enums,
        canvasReferences: basis.canvasReferences,
        imageSlices: basis.imageSlices,
      },
    }
  }

  private static nodes(nodes: readonly LocalAstNode[]): readonly LocalAstNode[] {
    return nodes.map((node: LocalAstNode): LocalAstNode => ({
      sourceRef: node.sourceRef,
      kind: node.kind,
      line: node.line,
      depth: node.depth,
      disabled: node.disabled,
      text: Option.isSome(node.call) ? '' : node.text,
      children: DevicePrintInput.nodes(node.children),
      call: node.call,
    }))
  }
}

/** @anchor bescript-ts-device */
export class DeviceTsConverter {
  /** @anchor bescript-ts-device */
  private constructor() {}

  /**
   * @anchor bescript-ts-device
   * @throws {Failure<"device-ts-converter", {}>} 图片切片修改需要事务写入入口。
   */
  public static rejectImageSliceEdits(this: void, edits: readonly ImageSliceReference[]): void {
    if (edits.length !== 0)
      throw new Failure('device-ts-converter', '图片切片修改需要事务写入入口', {})
  }

  /**
   * @anchor bescript-ts-device
   * @anchor bescript-conversion-boundary
   * @fallback 有机械核心时使用核心身份生成实现 class 名。
   * @fallback 没有机械核心时使用零件身份生成实现 class 名。
   * @throws {Failure<"device-context", {}>} 零件上下文结构无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 零件 TS 视图生成失败。
   */
  public static toTs(context: BescriptDeviceContext, basis: ConversionBasisData): TsViewAst {
    DeviceContextSchema.parse(context)
    return DeviceTsConverter.print(context, basis)
  }

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 零件 TS 视图生成失败。
   */
  public static print(
    context: BescriptDeviceContext<PrintLocalAst>,
    basis: ConversionBasisData,
    executionTarget: Option.Option<ActTarget> = Option.none(),
  ): TsViewAst {
    const resolved: ConversionBasis = Option.match(executionTarget, {
      onSome:
        /**
         * @throws {Failure<"conversion-basis", {}>} act 目标身份与转换依据不一致。
         * @throws {Failure<string, object>} 零件相对路径无效。
         */
        (target: ActTarget): ConversionBasis =>
          ConversionBasis.create(basis).withCurrentTarget(target),
      onNone:
        /**
         * @throws {Failure<"conversion-basis", {}>} 当前 act 目标身份与转换依据不一致。
         * @throws {Failure<string, object>} 零件相对路径无效。
         */
        (): ConversionBasis => DeviceTsConverter.resolve(context, basis),
    })
    const members: TsViewMember[] = []
    if (context.globalVariables.length !== 0)
      members.push(GlobalMapping.toTs(context.globalVariables, resolved))
    for (const group of context.scriptGroups)
      for (const item of group.entries)
        members.push(MethodMapping.toTs(item, group, context.globalVariables, resolved))
    const identity: ConversionBasisData['identity'] = basis.identity
    const classes: TsViewClass[] = []
    const layout: DeviceClassLayout = DeviceTsConverter.classLayout(identity)
    if (Option.isSome(layout.external))
      classes.push(DeviceTsConverter.classDeclaration(layout.external.value, [], []))
    classes.push(
      DeviceTsConverter.classDeclaration(
        layout.execution,
        members,
        DeviceTsConverter.events(context, basis),
      ),
    )
    return {
      namespace: identity.namespaceName,
      classes,
      documentation: [
        '零件 TS 聚合视图（临时）',
        '- devicePath: ' + identity.deviceRelativePath,
        '此文件必须通过 MCP 修改才有效，绝对禁止 MCP 之外的任何修改途径',
        '此段为固定结构，不得随意修改。',
      ],
    }
  }

  /**
   * @anchor bescript-ts-device
   * @anchor bescript-conversion-boundary
   * @fallback 官方 namespace 语句没有首项时按结构错误暴露。
   * @fallback 有机械核心时按两 class 结构读取，其他情况按单 class 结构读取。
   * @fallback 有机械核心时从核心身份读取 class 名和基类名。
   * @fallback 没有机械核心时从零件身份读取 class 名和基类名。
   * @throws {Failure<"device-ts-converter", {}>} 零件视图结构或成员无效。
   * @throws {Failure<string, object>} 零件相对路径无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 零件视图还原失败。
   */
  public static fromTs(
    sourceFile: TsViewAst,
    basis: ConversionBasisData,
    baseline: BescriptDeviceContext,
    editImageSlices: (
      edits: readonly ImageSliceReference[],
    ) => void = DeviceTsConverter.rejectImageSliceEdits,
  ): BescriptDeviceContext {
    const base: ConversionBasis = ConversionBasis.create(basis, editImageSlices)
    const declaration: TsViewClass = DeviceTsConverter.executionClass(sourceFile, basis)
    let globalObject: Option.Option<TsViewField> = Option.none()
    const methods: TsViewMethod[] = []
    for (const member of declaration.members) {
      if (member instanceof TsViewField) {
        if (Option.isSome(globalObject))
          throw new Failure('device-ts-converter', '零件只允许一个全局变量对象', {})
        globalObject = Option.some(member)
      } else if (member instanceof TsViewMethod) methods.push(member)
    }
    const globals: readonly GlobalVariable[] = GlobalVariableSchema.parse(
      Option.toArray(globalObject).flatMap(
        /**
         * @throws {Failure<"global-mapping", {}>} 全局变量必须声明为 readonly #globals 对象。
         */
        (member: TsViewField): readonly GlobalVariable[] => GlobalMapping.fromTs(member, base),
      ),
    )
    const groups: ScriptGroup<DeviceFunction>[] = [...baseline.scriptGroups]
    const associations: Map<string, Omit<BoundMethod, 'method'>> = new Map()
    for (const [groupIndex, group] of groups.entries()) {
      for (const item of group.entries) {
        const name: string = MethodMapping.name(item, group, basis.events)
        if (associations.has(name))
          throw new Failure('device-ts-converter', '方法身份与来源关联不唯一', { name })
        associations.set(name, { item, groupIndex, group })
      }
    }
    const used: Set<string> = new Set()
    const bound: readonly BoundMethod[] = methods.map(
      /**
       * @anchor bescript-ts-device
       * @throws {Failure<"device-ts-converter", { name: string; }>} 方法来源重复。
       * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
       */
      (method: TsViewMethod): BoundMethod => {
        const name: string = method.name
        if (used.has(name)) throw new Failure('device-ts-converter', '方法来源重复', { name })
        used.add(name)
        const existing: Option.Option<Omit<BoundMethod, 'method'>> = Option.fromUndefinedOr(
          associations.get(name),
        )
        if (Option.isSome(existing)) return { ...existing.value, method }
        const source: Omit<BoundMethod, 'method'> = DeviceTsConverter.newMethod(
          method,
          declaration.events,
          basis,
          groups,
        )
        if (source.groupIndex === groups.length) groups.push(source.group)
        return { ...source, method }
      },
    )
    const lookup: ConversionBasis = MethodMapping.targets(bound, baseline.metadata, base)
    const entries: Map<number, DeviceFunction[]> = new Map()
    for (const [index] of groups.entries()) entries.set(index, [])
    for (const method of bound) {
      const group: DeviceFunction[] = Option.getOrThrow(
        Option.fromUndefinedOr(entries.get(method.groupIndex)),
      )
      group.push(MethodMapping.fromTs(method, globals, lookup))
    }
    const scriptGroups: readonly ScriptGroup<DeviceFunction>[] = groups
      .map((group: ScriptGroup<DeviceFunction>, index: number): ScriptGroup<DeviceFunction> => ({
        kind: group.kind,
        eventName: group.eventName,
        entries: Option.getOrThrow(Option.fromUndefinedOr(entries.get(index))),
      }))
      .filter(
        (group: ScriptGroup<DeviceFunction>, index: number): boolean =>
          group.entries.length !== 0 || baseline.scriptGroups[index]?.entries.length === 0,
      )
    return DeviceContextSchema.parse({
      metadata: baseline.metadata,
      globalVariables: globals,
      scriptGroups,
    })
  }

  /**
   * @anchor bescript-ts-device
   * @throws {Failure<"device-ts-converter", {}>} 零件 namespace 或 class 结构不一致。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   */
  private static executionClass(sourceFile: TsViewAst, basis: ConversionBasisData): TsViewClass {
    if (sourceFile.namespace !== basis.identity.namespaceName)
      throw new Failure('device-ts-converter', '零件 namespace 与转换依据不一致', {})
    const layout: DeviceClassLayout = DeviceTsConverter.classLayout(basis.identity)
    if (sourceFile.classes.length !== (Option.isSome(layout.external) ? 2 : 1))
      throw new Failure('device-ts-converter', '零件 class 数量不一致', {})
    if (Option.isSome(layout.external)) {
      const external: TsViewClass = Option.getOrThrow(Option.fromUndefinedOr(sourceFile.classes[0]))
      if (external.members.length !== 0)
        throw new Failure('device-ts-converter', '机械产生器外部入口必须为空 class', {})
      DeviceTsConverter.checkClass(external, layout.external.value)
    }
    const declaration: TsViewClass = Option.getOrThrow(
      Option.fromUndefinedOr(sourceFile.classes[Option.isSome(layout.external) ? 1 : 0]),
    )
    DeviceTsConverter.checkClass(declaration, layout.execution)
    return declaration
  }

  private static classLayout(identity: ConversionBasisData['identity']): DeviceClassLayout {
    const external: Option.Option<DeviceClassIdentity> = Option.map(
      identity.internalCore,
      (): DeviceClassIdentity => ({
        name: identity.className,
        base: identity.baseClassName,
        exported: true,
      }),
    )
    const execution: ReturnType<typeof ConversionBasis.executionIdentity> =
      ConversionBasis.executionIdentity(identity)
    return {
      external,
      execution: {
        name: execution.className,
        base: execution.baseClassName,
        exported: Option.isNone(external),
      },
    }
  }

  /**
   * @anchor bescript-ts-device
   * @throws {Failure<"device-ts-converter", { name: string; }>} 新增脚本的方法身份或仓库绑定无效。
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  private static newMethod(
    method: TsViewMethod,
    events: readonly TsViewEvent[],
    basis: ConversionBasisData,
    groups: readonly ScriptGroup<DeviceFunction>[],
  ): Omit<BoundMethod, 'method'> {
    let eventName: Option.Option<string> = Option.none()
    let name: string
    if (method.visibility === MethodVisibility.Event) {
      const registrations: readonly EventMethodRegistration[] = events.flatMap(
        (event: TsViewEvent): EventMethodRegistration[] =>
          event.handlers
            .filter(
              (handler: TsViewEvent['handlers'][number]): boolean =>
                handler.methodName === method.name,
            )
            .map(
              /**
               * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
               */
              (handler: TsViewEvent['handlers'][number]): EventMethodRegistration => ({
                eventName: Option.getOrThrow(
                  Option.fromUndefinedOr(
                    basis.events.find(
                      (entry: PlatformEvent): boolean =>
                        entry.registrationName === event.registrationName,
                    ),
                  ),
                ).name,
                name: TsViewNames.decode(handler.name),
              }),
            ),
      )
      if (registrations.length !== 1)
        throw new Failure('device-ts-converter', '新增事件方法必须属于一个平台事件', {
          name: method.name,
        })
      const registration: (typeof registrations)[number] = Option.getOrThrow(
        Option.fromUndefinedOr(registrations[0]),
      )
      eventName = Option.some(registration.eventName)
      name = registration.name
    } else name = TsViewNames.decode(method.name)
    const existingIndex: number = groups.findIndex((group: ScriptGroup<DeviceFunction>): boolean =>
      Option.isSome(eventName)
        ? Option.contains(eventName.value)(group.eventName)
        : Option.isNone(group.eventName),
    )
    const groupIndex: number = existingIndex < 0 ? groups.length : existingIndex
    const group: ScriptGroup<DeviceFunction> =
      existingIndex < 0
        ? {
            kind: Option.isSome(eventName) ? ScriptGroupKind.Event : ScriptGroupKind.Custom,
            eventName,
            entries: [],
          }
        : Option.getOrThrow(Option.fromUndefinedOr(groups[groupIndex]))
    if (name.includes('/'))
      throw new Failure('device-ts-converter', '脚本名必须是单个路径段', { name })
    const item: DeviceFunction = {
      binding: {
        name,
        origin: ScriptOrigin.Inline,
        guid: Option.none(),
        isPrivate: false,
        sourceRelativePath: LogicalEntityPaths.inlineScript(
          LogicalEntityPaths.scriptGroup(basis.identity.deviceRelativePath, eventName),
          name,
        ),
      },
      ast: LocalAstDocument.newScript(name),
    }
    if (
      MethodMapping.name(item, group, basis.events) !== method.name ||
      method.metadata.some(
        (property: TsViewMethod['metadata'][number]): boolean => property.name === 'repo',
      )
    )
      throw new Failure('device-ts-converter', '新增脚本的方法身份或仓库绑定无效', { name })
    return { item, group, groupIndex }
  }

  private static classDeclaration(
    identity: DeviceClassIdentity,
    members: TsViewClass['members'],
    events: readonly TsViewEvent[],
  ): TsViewClass {
    return { ...identity, base: MemberExpression.fromPath(identity.base), members, events }
  }

  private static events(
    context: BescriptDeviceContext<PrintLocalAst>,
    basis: ConversionBasisData,
  ): readonly TsViewEvent[] {
    return basis.events
      .map((event: PlatformEvent): TsViewEvent => {
        const group: Option.Option<ScriptGroup<DeviceFunction<PrintLocalAst>>> =
          Option.fromUndefinedOr(
            context.scriptGroups.find((item: ScriptGroup<DeviceFunction<PrintLocalAst>>): boolean =>
              Option.contains(event.name)(item.eventName),
            ),
          )
        return {
          name: event.name,
          registrationName: event.registrationName,
          summary: event.summary,
          handlers: Option.match(group, {
            onNone: (): TsViewEvent['handlers'] => [],
            onSome: (item: ScriptGroup<DeviceFunction<PrintLocalAst>>): TsViewEvent['handlers'] =>
              item.entries.map(
                /**
                 * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
                 */
                (script: DeviceFunction<PrintLocalAst>): TsViewEvent['handlers'][number] => ({
                  name: TsViewNames.encode(script.binding.name),
                  methodName: MethodMapping.name(script, item, basis.events),
                }),
              ),
          }),
        }
      })
      .toSorted(
        (left: TsViewEvent, right: TsViewEvent): number =>
          Number(left.registrationName > right.registrationName) -
          Number(left.registrationName < right.registrationName),
      )
  }

  /**
   * @anchor bescript-ts-device
   * @throws {Failure<"device-ts-converter", {}>} class 身份、修饰符或继承类型不能改变。
   * @throws {Failure<"ts-syntax", {}>} 不支持的调用属主或成员表达式。
   */
  private static checkClass(declaration: TsViewClass, identity: DeviceClassIdentity): void {
    if (declaration.name !== identity.name || declaration.exported !== identity.exported)
      throw new Failure('device-ts-converter', 'class 身份或修饰符不能改变', {})
    if (TsViewExpressions.pathName(declaration.base) !== identity.base)
      throw new Failure('device-ts-converter', '零件继承类型不能改变', {})
  }

  /**
   * @anchor bescript-ts-async-dependencies
   * @throws {Failure<"conversion-basis", {}>} 当前 act 目标身份与转换依据不一致。
   * @throws {Failure<string, object>} 零件相对路径无效。
   */
  public static resolve(
    context: BescriptDeviceContext<PrintLocalAst>,
    basis: ConversionBasisData,
  ): ConversionBasis {
    const own: ActTarget = ConversionBasis.currentTarget(context, basis)
    let lookup: ConversionBasis = ConversionBasis.create(basis).withCurrentTarget(own)
    const scripts: ReadonlyMap<string, PrintLocalAst> = new Map(
      context.scriptGroups
        .filter(
          (group: ScriptGroup<DeviceFunction<PrintLocalAst>>): boolean =>
            group.kind === ScriptGroupKind.Custom,
        )
        .flatMap(
          (
            group: ScriptGroup<DeviceFunction<PrintLocalAst>>,
          ): Array<readonly [string, PrintLocalAst]> =>
            group.entries.map(
              (entry: DeviceFunction<PrintLocalAst>): readonly [string, PrintLocalAst] => [
                entry.binding.name,
                entry.ast,
              ],
            ),
        ),
    )
    let methods: readonly TargetMethod[] = own.methods
    for (;;) {
      let changed: boolean = false
      const updated: TargetMethod[] = []
      for (const method of methods) {
        if (
          !method.asynchronous &&
          DeviceTsConverter.asyncNodes(
            Option.getOrThrow(Option.fromNullishOr(scripts.get(method.besName))).nodes,
            lookup,
          )
        ) {
          updated.push({ ...method, asynchronous: true })
          changed = true
        } else {
          updated.push(method)
        }
      }
      if (!changed) return lookup
      lookup = lookup.withCurrentMethods(updated)
      methods = updated
    }
  }

  /**
   * @anchor bescript-ts-async-dependencies
   * @fallback act 调用没有自定义方法时使用平台方法的异步语义。
   * @throws {Failure<"conversion-basis", {}>} act 目标不唯一或缺失。
   * @throws {Failure<"call-mapping", {}>} 调用签名无法解析。
   */
  private static asyncNodes(nodes: readonly LocalAstNode[], basis: ConversionBasis): boolean {
    for (const node of nodes) {
      if (!node.disabled && node.kind === StatementKind.Delay) return true
      if (
        !node.disabled &&
        Option.isSome(node.call) &&
        node.kind !== StatementKind.Break &&
        node.kind !== StatementKind.Continue
      ) {
        const call: CallSignature = node.call.value
        if (
          Option.exists(
            CallMapping.signature(call, basis),
            (method: PlatformMethod): boolean => method.awaitMode !== AwaitMode.Sync,
          )
        )
          return true
      }
      if (DeviceTsConverter.asyncNodes(node.children, basis)) return true
    }
    return false
  }
}
import type { ImageSliceReference } from '../../../../canvas/ImageSlice.ts'
