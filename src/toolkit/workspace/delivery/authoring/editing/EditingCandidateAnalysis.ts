import { CanvasConverter } from '../../../../canvas/CanvasConverter.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { UpdateSourceText } from '../../../../project/LogicalEntities.ts'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'
import { LocalAstCalls } from '../../../../script/language/format/local_ast/LocalAst.ts'
import { Option } from 'effect'
import { isDeepStrictEqual } from 'node:util'
import type { CallGraph, UnresolvedCall } from '../../../../script/analysis/CallGraph.ts'
import type { SymbolDiagnostic, SymbolMethod } from '../../../../script/analysis/SymbolTable.ts'
import type { LogicalDiagnostic, LogicalEntity } from '../../../../project/LogicalEntities.ts'
import type { SemanticAssemblyInput } from '../../../../script/semantic/SemanticAssembly.ts'
import {
  OperationChangePlanRequest,
  RefactorChangePlanRequest,
  type ChangePlanInput,
} from '../change_plan/ChangePlan.ts'
import { ReorderDeviceRequest } from '../change_plan/RefactorRequest.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'

interface EditDiagnostic {
  readonly subjectId: string
  readonly message: string
  readonly relativePath: string
  readonly line: Option.Option<number>
}

export interface DiagnosticInput {
  readonly analysis: SemanticAssemblyInput['analysis']
  readonly entities: SemanticAssemblyInput['entities']
}

export interface EditDiagnosticChanges {
  readonly added: readonly EditDiagnostic[]
  readonly removed: readonly EditDiagnostic[]
}

export interface CandidateAnalysis {
  readonly inlineCanvases: ReadonlyMap<string, CanvasDocument>
  readonly diagnosticChanges: EditDiagnosticChanges
}

export class EditingCandidateAnalysis {
  private constructor() {}

  /**
   * @throws {Failure<"editing", { relativePath: string; }>} 候选引入了新的逻辑诊断。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static compare(
    source: DiagnosticInput,
    candidate: SemanticAssemblyInput,
    request: ChangePlanInput['request'],
  ): CandidateAnalysis {
    if (
      request instanceof OperationChangePlanRequest &&
      request.operation instanceof UpdateSourceText
    ) {
      for (const issue of candidate.entities.diagnostics)
        if (
          issue.relativePath === request.operation.relativePath ||
          !source.entities.diagnostics.some((original: LogicalDiagnostic): boolean =>
            isDeepStrictEqual(issue, original),
          )
        )
          throw new Failure('editing', issue.detail, { relativePath: issue.relativePath })
    }
    return {
      diagnosticChanges: EditingCandidateAnalysis.diagnosticChanges(source, candidate),
      inlineCanvases:
        request instanceof RefactorChangePlanRequest &&
        request.intent instanceof ReorderDeviceRequest
          ? new Map<string, CanvasDocument>()
          : EditingCandidateAnalysis.changedInlineCanvases(source.analysis, candidate.analysis),
    }
  }

  /** @anchor editing-service-contract */
  private static diagnosticChanges(
    before: DiagnosticInput,
    after: SemanticAssemblyInput,
  ): EditDiagnosticChanges {
    const previous: EditDiagnostic[] = EditingCandidateAnalysis.locatedDiagnostics(before)
    const current: EditDiagnostic[] = EditingCandidateAnalysis.locatedDiagnostics(after)
    const added: EditDiagnostic[] = []
    for (const diagnostic of current) {
      const index: number = previous.findIndex((entry: EditDiagnostic): boolean =>
        isDeepStrictEqual(entry, diagnostic),
      )
      if (index === -1) added.push(diagnostic)
      else previous.splice(index, 1)
    }
    return { added, removed: previous }
  }

  private static locatedDiagnostics(input: DiagnosticInput): EditDiagnostic[] {
    const methods: ReadonlyMap<string, SymbolMethod> = input.analysis.table.methodsByKey
    return [
      ...input.entities.diagnostics.map((item: LogicalDiagnostic): EditDiagnostic => ({
        subjectId: item.kind,
        message: item.detail,
        relativePath: item.relativePath,
        line: Option.none(),
      })),
      ...input.analysis.table.diagnostics.map(
        /**
         * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
         */
        (item: SymbolDiagnostic): EditDiagnostic => {
          const method: SymbolMethod = Option.getOrThrow(
            Option.fromUndefinedOr(methods.get(item.key)),
          )
          const group: LogicalEntity = Option.getOrThrow(input.entities.findEntity(method.groupId))
          return {
            subjectId: item.key,
            message: item.kind + ': ' + method.bindingName,
            relativePath: LogicalEntityPaths.scriptList(group.primaryRelativePath),
            line: Option.none(),
          }
        },
      ),
      ...input.analysis.unresolved.map((item: UnresolvedCall): EditDiagnostic => ({
        subjectId: item.from,
        message: item.call.functionName + ': ' + item.reason,
        relativePath: item.location.relativePath,
        line: Option.some(item.location.line),
      })),
    ]
  }

  /**
   * @throws {Failure<string, object>} 内联 Canvas 无法解析。
   */
  private static changedInlineCanvases(
    before: CallGraph,
    after: CallGraph,
  ): ReadonlyMap<string, CanvasDocument> {
    const previous: ReadonlyMap<
      string,
      ReadonlySet<string>
    > = EditingCandidateAnalysis.inlineSources(before)
    const changed: Map<string, CanvasDocument> = new Map()
    for (const [sourceRelativePath, canvases] of EditingCandidateAnalysis.inlineSources(after)) {
      const originals: Option.Option<ReadonlySet<string>> = Option.fromUndefinedOr(
        previous.get(sourceRelativePath),
      )
      for (const [index, text] of [...canvases].entries()) {
        if (Option.isSome(originals) && originals.value.has(text)) continue
        changed.set(sourceRelativePath + '#' + String(index + 1), CanvasConverter.fromInline(text))
      }
    }
    return changed
  }

  private static inlineSources(graph: CallGraph): ReadonlyMap<string, ReadonlySet<string>> {
    const sources: Map<string, ReadonlySet<string>> = new Map()
    for (const method of graph.table.methods) {
      if (Option.isNone(method.analysis)) continue
      const { sourceRelativePath, ast }: Option.Option.Value<SymbolMethod['analysis']> =
        method.analysis.value
      if (sources.has(sourceRelativePath)) continue
      const values: Set<string> = new Set()
      for (const { argument } of LocalAstCalls.canvasArguments(ast.nodes))
        if (!argument.variable && CanvasConverter.isInline(argument.decodedText))
          values.add(argument.decodedText)
      sources.set(sourceRelativePath, values)
    }
    return sources
  }
}
