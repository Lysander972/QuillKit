import { Failure } from '../../../../foundation/failures/Failure.ts'
import { CallKind } from '../../../../script/language/format/local_ast/LocalAst.ts'
import { Option } from 'effect'
import type { CallGraph } from '../../../../script/analysis/CallGraph.ts'
import type { MethodAnalysis, SymbolMethod } from '../../../../script/analysis/SymbolTable.ts'
import {
  LogicalDevice,
  LogicalScriptGroup,
  UpdateScript,
  UpdateVariables,
  type LogicalEntityOperation,
  type LogicalEntitySnapshot,
  type LogicalVariable,
} from '../../../../project/LogicalEntities.ts'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import { BescriptWriter } from '../../../../script/language/format/conversion/BescriptConverter.ts'
import {
  LocalAstCalls,
  LocalAstCallRewriter,
  type CallArgument,
  type CallSignature,
  type LocalAst,
  type LocalAstNode,
  type VariableBinding,
} from '../../../../script/language/format/local_ast/LocalAst.ts'
import { type RefactorActions, type SymbolRename, VariableRefactorKind } from './RefactorRequest.ts'
import { LogicalEntityId, LogicalEntityKind } from '../../../../project/LogicalEntities.ts'

export class VariableRefactor {
  private constructor() {}

  /**
   * @throws {Failure<string, object>} 变量、脚本组或工程路径无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static plan(
    snapshot: LogicalEntitySnapshot,
    analysis: CallGraph,
    action: RefactorActions[VariableRefactorKind],
  ): readonly LogicalEntityOperation[] {
    const methods: readonly SymbolMethod[] = analysis.table.methods
    if (action.kind === 'rename-local-variable')
      return VariableRefactor.renameLocal(analysis, action)
    const group: Option.Option<LogicalScriptGroup> =
      action.kind === 'promote-variable'
        ? Option.some(
            snapshot
              .entity(
                LogicalEntityId.fromPath(
                  LogicalEntityKind.ScriptGroup,
                  WorkspacePaths.require(action.groupRelativePath),
                ),
              )
              .require(LogicalScriptGroup),
          )
        : Option.none()
    const deviceId: string =
      action.kind === 'promote-variable'
        ? Option.getOrThrow(group).parentEntityId
        : LogicalEntityId.fromPath(
            LogicalEntityKind.Device,
            WorkspacePaths.require(action.deviceRelativePath),
          )
    const device: LogicalDevice = snapshot.entity(deviceId).require(LogicalDevice)
    const variables: readonly LogicalVariable[] = Option.toArray(device.variables).flat()
    const attached: readonly SymbolMethod[] = methods.filter(
      (method: SymbolMethod): boolean => method.deviceKey === deviceId,
    )
    const sources: readonly MethodAnalysis[] = attached.flatMap(
      (method: SymbolMethod): readonly MethodAnalysis[] => Option.toArray(method.analysis),
    )
    const names: ReadonlySet<string> = new Set(
      variables.map((variable: LogicalVariable): string => variable.name),
    )
    if (action.kind === 'promote-variable')
      return VariableRefactor.promote(
        action,
        Option.getOrThrow(group),
        attached,
        sources,
        names,
        variables,
      )
    if (action.kind === 'remove-global-variables')
      return VariableRefactor.remove(action, deviceId, sources, names, variables)
    const occupied: ReadonlySet<string> = new Set([
      ...names,
      ...sources.flatMap((source: MethodAnalysis): string[] =>
        source.localVariables.map((variable: VariableBinding): string => variable.name),
      ),
    ])
    const renames: ReadonlyMap<string, string> = VariableRefactor.renames(
      action.renames,
      names,
      occupied,
    )
    const operations: LogicalEntityOperation[] = [
      new UpdateVariables(
        deviceId,
        Option.some(
          variables.map((variable: LogicalVariable): LogicalVariable => ({
            ...variable,
            name: VariableRefactor.name(renames, variable.name),
          })),
        ),
      ),
    ]
    const renamedSources: Set<string> = new Set()
    const renamedNames: ReadonlySet<string> = new Set(renames.keys())
    for (const source of sources) {
      if (
        renamedSources.has(source.sourceKey) ||
        !VariableRefactor.uses(source.ast.nodes, renamedNames)
      )
        continue
      const otherBinding: Option.Option<SymbolMethod> = Option.fromUndefinedOr(
        methods.find(
          (method: SymbolMethod): boolean =>
            method.deviceKey !== deviceId &&
            Option.exists(
              method.analysis,
              (other: MethodAnalysis): boolean => other.sourceKey === source.sourceKey,
            ),
        ),
      )
      if (Option.isSome(otherBinding))
        throw new Failure(
          'variable-refactor',
          '全局变量改名会改变共享脚本在其他零件中的引用: ' +
            source.sourceRelativePath +
            ' (' +
            otherBinding.value.deviceKey +
            ')',
          {
            sourceRelativePath: source.sourceRelativePath,
            deviceKey: otherBinding.value.deviceKey,
          },
        )
      renamedSources.add(source.sourceKey)
      operations.push(
        new UpdateScript(
          source.sourceKey,
          BescriptWriter.serialize(VariableRefactor.rename(source.ast, renames, false)),
        ),
      )
    }
    return operations
  }

  /**
   * @throws {Failure<string, object>} 局部变量或脚本路径无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static renameLocal(
    analysis: CallGraph,
    action: RefactorActions['rename-local-variable'],
  ): readonly LogicalEntityOperation[] {
    const methods: readonly SymbolMethod[] = analysis.table.methods
    const scriptRelativePath: string = WorkspacePaths.require(action.scriptRelativePath)
    const sources: readonly MethodAnalysis[] = methods.flatMap(
      (method: SymbolMethod): MethodAnalysis[] =>
        Option.isSome(method.analysis) &&
        method.analysis.value.sourceRelativePath === scriptRelativePath
          ? [method.analysis.value]
          : [],
    )
    const script: MethodAnalysis = Option.getOrThrowWith(
      Option.fromUndefinedOr(sources[0]),
      (): Error =>
        new Failure('variable-refactor', '脚本不存在或没有零件绑定: ' + scriptRelativePath, {
          scriptRelativePath,
        }),
    )
    const locals: ReadonlySet<string> = new Set(
      script.localVariables
        .filter((variable: VariableBinding): boolean =>
          sources.every((source: MethodAnalysis): boolean =>
            source.localVariables.some(
              (entry: VariableBinding): boolean => entry.name === variable.name,
            ),
          ),
        )
        .map((variable: VariableBinding): string => variable.name),
    )
    const names: ReadonlySet<string> = new Set([
      ...LocalAstCalls.bindings(script.ast).map(
        (variable: VariableBinding): string => variable.name,
      ),
      ...methods.flatMap((method: SymbolMethod): string[] =>
        Option.exists(
          method.analysis,
          (source: MethodAnalysis): boolean => source.sourceKey === script.sourceKey,
        )
          ? Option.toArray(
              Option.fromUndefinedOr(analysis.table.globalVariables.get(method.deviceKey)),
            )
              .flat()
              .map((variable: LogicalVariable): string => variable.name)
          : [],
      ),
    ])
    const renames: ReadonlyMap<string, string> = VariableRefactor.renames(
      action.renames,
      locals,
      names,
    )
    return [
      new UpdateScript(
        script.sourceKey,
        BescriptWriter.serialize(VariableRefactor.rename(script.ast, renames, true)),
      ),
    ]
  }

  /**
   * @throws {Failure<"variable-refactor", { variableName: string; }>} 全局变量已存在或局部变量不可提升。
   */
  private static promote(
    action: RefactorActions['promote-variable'],
    group: LogicalScriptGroup,
    attached: readonly SymbolMethod[],
    sources: readonly MethodAnalysis[],
    names: ReadonlySet<string>,
    variables: readonly LogicalVariable[],
  ): readonly LogicalEntityOperation[] {
    if (names.has(action.variableName))
      throw new Failure('variable-refactor', '全局变量已存在: ' + action.variableName, {
        variableName: action.variableName,
      })
    const subject: SymbolMethod = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        attached.find(
          (method: SymbolMethod): boolean =>
            method.bindingName === action.scriptName &&
            group.eventName.pipe(
              Option.match({
                onNone: (): boolean => Option.isNone(method.eventName),
                onSome: (event: string): boolean => Option.contains(method.eventName, event),
              }),
            ),
        ),
      ),
      (): Error =>
        new Failure('variable-refactor', '脚本组没有指定的脚本: ' + action.scriptName, {
          scriptName: action.scriptName,
        }),
    )
    const selected: MethodAnalysis = Option.getOrThrow(subject.analysis)
    const variable: VariableBinding = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        selected.localVariables.find(
          (item: VariableBinding): boolean => item.name === action.variableName,
        ),
      ),
      (): Error =>
        new Failure('variable-refactor', '局部变量不存在: ' + action.variableName, {
          variableName: action.variableName,
        }),
    )
    for (const source of sources) {
      if (source.sourceKey === selected.sourceKey) continue
      const usage: Option.Option<VariableBinding> = Option.fromUndefinedOr(
        source.localVariables.find((item: VariableBinding): boolean => item.name === variable.name),
      )
      if (
        Option.isSome(usage) &&
        (!action.allowOtherUsages || usage.value.typeName !== variable.typeName)
      )
        throw new Failure(
          'variable-refactor',
          '其他脚本声明了同名局部变量: ' + source.sourceRelativePath,
          { sourceRelativePath: source.sourceRelativePath },
        )
    }
    return [
      new UpdateVariables(
        group.parentEntityId,
        Option.some([...variables, { ...variable, comment: Option.none() }]),
      ),
    ]
  }

  /**
   * @throws {Failure<"variable-refactor", { name: string; }>} 全局变量不存在或仍被引用。
   */
  private static remove(
    action: RefactorActions['remove-global-variables'],
    deviceId: string,
    sources: readonly MethodAnalysis[],
    names: ReadonlySet<string>,
    variables: readonly LogicalVariable[],
  ): readonly LogicalEntityOperation[] {
    const removed: ReadonlySet<string> = new Set(action.names)
    for (const name of removed)
      if (!names.has(name))
        throw new Failure('variable-refactor', '全局变量不存在: ' + name, { name })
    for (const source of action.requireNoRefs ? sources : [])
      if (VariableRefactor.uses(source.ast.nodes, removed))
        throw new Failure('variable-refactor', '全局变量仍被引用: ' + source.sourceRelativePath, {
          sourceRelativePath: source.sourceRelativePath,
        })
    return [
      new UpdateVariables(
        deviceId,
        Option.some(
          variables.filter((variable: LogicalVariable): boolean => !removed.has(variable.name)),
        ),
      ),
    ]
  }

  private static uses(nodes: readonly LocalAstNode[], names: ReadonlySet<string>): boolean {
    return nodes.some(
      (node: LocalAstNode): boolean =>
        Option.exists(
          node.call,
          (call: CallSignature): boolean =>
            Option.exists(call.returnVariable, (binding: VariableBinding): boolean =>
              names.has(binding.name),
            ) ||
            call.arguments.some(
              (argument: CallArgument): boolean =>
                argument.variable && names.has(argument.decodedText),
            ) ||
            (call.kind === CallKind.VariableFunction &&
              Option.exists(call.ownerName, (name: string): boolean => names.has(name))),
        ) || VariableRefactor.uses(node.children, names),
    )
  }

  /**
   * @throws {Failure<"variable-refactor", { oldName: string; }>} 变量不存在、重复改名或新名称冲突。
   */
  private static renames(
    entries: readonly SymbolRename[],
    allowed: ReadonlySet<string>,
    occupied: ReadonlySet<string>,
  ): ReadonlyMap<string, string> {
    const targets: Set<string> = new Set(occupied)
    const result: Map<string, string> = new Map()
    for (const { oldName, newName } of entries) {
      if (!allowed.has(oldName) || result.has(oldName))
        throw new Failure('variable-refactor', '变量不存在或重复改名: ' + oldName, { oldName })
      if (targets.has(newName))
        throw new Failure('variable-refactor', '变量名称已存在: ' + newName, { newName })
      targets.add(newName)
      result.set(oldName, newName)
    }
    return result
  }

  /**
   * @fallback 名称不在重构映射中时保留原来的绑定。
   */
  private static name(renames: ReadonlyMap<string, string>, name: string): string {
    return Option.getOrElse(Option.fromUndefinedOr(renames.get(name)), (): string => name)
  }

  private static rename(
    ast: LocalAst,
    renames: ReadonlyMap<string, string>,
    parameters: boolean,
  ): LocalAst {
    const named: (binding: VariableBinding) => VariableBinding = (
      binding: VariableBinding,
    ): VariableBinding => ({ ...binding, name: VariableRefactor.name(renames, binding.name) })
    return {
      ...ast,
      header: parameters
        ? { ...ast.header, parameters: ast.header.parameters.map(named) }
        : ast.header,
      nodes: LocalAstCallRewriter.map(ast.nodes, (call: CallSignature): CallSignature => ({
        ...call,
        ownerName:
          call.kind === CallKind.VariableFunction
            ? Option.map(call.ownerName, (name: string): string =>
                VariableRefactor.name(renames, name),
              )
            : call.ownerName,
        returnVariable: Option.map(call.returnVariable, named),
        arguments: call.arguments.map((argument: CallArgument): CallArgument =>
          argument.variable
            ? { ...argument, decodedText: VariableRefactor.name(renames, argument.decodedText) }
            : argument,
        ),
      })),
    }
  }
}
