import { Option } from 'effect'
import { CanvasComponentType } from '../../canvas/CanvasTags.ts'
import {
  StringVar,
  type CanvasDocument,
  type CanvasNode,
  type Var,
} from '../../canvas/CanvasValues.ts'
import { CallArguments, CallKind, LocalAstNodes } from '../language/format/local_ast/LocalAst.ts'
import { VarTypeName } from '../language/format/vocabulary/Vocabulary.ts'
import type { MethodAnalysis, SymbolMethod } from '../analysis/SymbolTable.ts'
import { LintSeverity, type LintDiagnostic } from './LintContracts.ts'
import { TextLint, type TextIssue } from './TextLint.ts'

/** @anchor legacy-canvas-lint */
export class CanvasLint {
  private static readonly pathTypes: ReadonlyMap<string, VarTypeName> = new Map([
    [CanvasComponentType.UIButton, VarTypeName.UIButton],
    [CanvasComponentType.UIInput, VarTypeName.UIInput],
    [CanvasComponentType.UILabel, VarTypeName.UILabel],
    [CanvasComponentType.TextPro, VarTypeName.UILabel],
    [CanvasComponentType.UIRawImage, VarTypeName.UIRawImage],
    [CanvasComponentType.UIRect, VarTypeName.UIRect],
    [CanvasComponentType.ScrollRect, VarTypeName.UIRect],
    [CanvasComponentType.UISpine, VarTypeName.UISpine],
  ])

  private constructor() {}

  public static paths(document: CanvasDocument): readonly string[] {
    const paths: string[] = []
    const pending: (readonly [CanvasNode, string])[] = document.root
      .children()
      .map((child: CanvasNode): readonly [CanvasNode, string] => [child, ''])
    for (const [node, parent] of pending) {
      const name: Option.Option<Var> = node.fields.get('name')
      const path: string =
        Option.isSome(name) && name.value instanceof StringVar && name.value.value !== ''
          ? [parent, name.value.value].filter(Boolean).join('/')
          : parent
      const type: Option.Option<VarTypeName> = Option.fromUndefinedOr(
        CanvasLint.pathTypes.get(node.typeName),
      )
      if (path !== '' && Option.isSome(type)) paths.push(JSON.stringify([type.value, path]))
      for (const child of node.children()) pending.push([child, path])
    }
    return paths
  }

  public static missingPaths(
    method: SymbolMethod,
    paths: ReadonlySet<string>,
  ): readonly LintDiagnostic[] {
    const diagnostics: LintDiagnostic[] = []
    if (Option.isNone(method.analysis) || method.analysis.value.ast.header.skip) return diagnostics
    const { ast, sourceRelativePath }: MethodAnalysis = method.analysis.value
    for (const { node, call } of LocalAstNodes.callsByLevel(ast.nodes)) {
      if (
        node.disabled ||
        call.kind !== CallKind.VariableFunction ||
        !Option.contains<string>(VarTypeName.Canvas)(call.ownerType) ||
        !call.functionName.startsWith('readUI')
      )
        continue
      const type: string = call.functionName.slice('read'.length)
      if (
        ![...CanvasLint.pathTypes.values()].some((name: VarTypeName): boolean =>
          Object.is(name, type),
        )
      )
        continue
      const argument: Option.Option<string> = CallArguments.stringConstant(call, 0)
      if (Option.isNone(argument) || paths.has(JSON.stringify([type, argument.value]))) continue
      diagnostics.push({
        ruleId: 'LINT-CALL-CANVAS-UI-PATH-NOT-FOUND',
        severity: LintSeverity.Error,
        methodKey: method.key,
        message: 'Canvas 路径不存在或类型不匹配: ' + argument.value + ' (' + type + ')',
        location: { sourceRelativePath, line: Option.some(node.line), sourceRef: node.sourceRef },
      })
    }
    return diagnostics
  }

  public static unsupportedText(document: CanvasDocument): readonly TextIssue[] {
    const issues: TextIssue[] = []
    const nodes: CanvasNode[] = [document.root]
    for (const node of nodes) {
      nodes.push(...node.children())
      if (node !== document.root && !CanvasLint.pathTypes.has(node.typeName)) continue
      const fields: readonly string[] = Object.is(node.typeName, CanvasComponentType.UIButton)
        ? ['name', 'label']
        : ['name', 'text']
      for (const field of fields) {
        const value: Option.Option<Var> = node.fields.get(field)
        if (Option.isSome(value) && value.value instanceof StringVar)
          issues.push(
            ...TextLint.unsupported(
              value.value.value,
              'Canvas 字段 ' + node.typeName + '.' + field,
            ),
          )
      }
    }
    return issues
  }
}
