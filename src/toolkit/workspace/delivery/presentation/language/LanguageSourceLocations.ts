import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import ts from 'typescript'
import { CallSourceFields } from '../../../../script/language/format/local_ast/LocalAst.ts'
import type { CallEdge } from '../../../../script/analysis/CallGraph.ts'
import type { SymbolMethod, MethodAnalysis } from '../../../../script/analysis/SymbolTable.ts'
import type { TsViewEntity } from '../../../state/entities/formats/ToolkitEntity.ts'

/** @anchor language-query-input */
export interface LanguagePosition {
  readonly line: number
  readonly character: number
}

/** @anchor language-query-output */
export interface LanguageLocation {
  readonly relativePath: string
  readonly start: LanguagePosition
  readonly end: LanguagePosition
}

export interface ScriptLayout {
  readonly source: Option.Option.Value<MethodAnalysis['ast']['source']>
  readonly parser: ts.SourceFileLike
  readonly bodyLine: number
}

export interface SourceLine {
  readonly relativePath: string
  readonly line: number
}

export class LanguageSourceLocations {
  private readonly layouts: ReadonlyMap<string, ScriptLayout>

  public constructor(methods: readonly SymbolMethod[]) {
    const layouts: Map<string, ScriptLayout> = new Map()
    for (const method of methods) {
      if (Option.isNone(method.analysis)) continue
      const { sourceRelativePath, ast }: MethodAnalysis = method.analysis.value
      if (layouts.has(sourceRelativePath) || Option.isNone(ast.source)) continue
      const source: ScriptLayout['source'] = ast.source.value
      const parser: ts.SourceFileLike = {
        text: source.file.text,
        getLineAndCharacterOfPosition(position: number): ts.LineAndCharacter {
          return ts.getLineAndCharacterOfPosition(this, position)
        },
      }
      layouts.set(sourceRelativePath, {
        source,
        parser,
        bodyLine: source.file.bodyLine,
      })
    }
    this.layouts = layouts
  }

  public findLayout(relativePath: string): Option.Option<ScriptLayout> {
    return Option.fromUndefinedOr(this.layouts.get(relativePath))
  }

  public requireLayout(relativePath: string): ScriptLayout {
    return Option.getOrThrowWith(
      this.findLayout(relativePath),
      (): Error =>
        new Failure('language-queries', '语言查询缺少脚本来源区间: ' + relativePath, {
          relativePath,
        }),
    )
  }

  public callRange(edge: CallEdge): Option.Option<LanguageLocation> {
    const layout: ScriptLayout = this.requireLayout(edge.location.relativePath)
    const node: ScriptLayout['source']['nodes'][number] = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        layout.source.nodes.find((item: ScriptLayout['source']['nodes'][number]): boolean =>
          Option.contains(edge.location.sourceRef, item.id),
        ),
      ),
      (): Error =>
        new Failure(
          'language-queries',
          '调用位置缺少源码节点: ' + edge.location.relativePath + ':' + String(edge.location.line),
          { relativePath: edge.location.relativePath, line: edge.location.line },
        ),
    )
    return Option.map(
      new CallSourceFields(node).name(edge.call.kind),
      (field: ScriptLayout['source']['headers'][number]): LanguageLocation => ({
        relativePath: edge.location.relativePath,
        start: {
          line: layout.bodyLine + edge.location.line - 1,
          character: node.prefix.length + field.start,
        },
        end: {
          line: layout.bodyLine + edge.location.line - 1,
          character: node.prefix.length + field.end,
        },
      }),
    )
  }
}

export class LanguageSourceLines {
  private constructor() {}

  public static resolve(
    documentRelativePath: string,
    line: number,
    view: Option.Option<TsViewEntity>,
  ): readonly SourceLine[] {
    if (Option.isNone(view)) return [{ relativePath: documentRelativePath, line }]
    const lines: SourceLine[] = []
    for (const mapping of view.value.lineMap) {
      if (
        Option.isSome(mapping.source) &&
        mapping.view.startLine <= line &&
        line <= mapping.view.endLine
      ) {
        lines.push({
          relativePath: mapping.source.value.scriptRelativePath,
          line: mapping.source.value.startLine,
        })
      }
    }
    return lines
  }
}
