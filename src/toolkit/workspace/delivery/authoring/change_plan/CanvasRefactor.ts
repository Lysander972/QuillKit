import { Failure } from '../../../../foundation/failures/Failure.ts'
import { CallKind } from '../../../../script/language/format/local_ast/LocalAst.ts'
import { Option } from 'effect'
import { posix } from 'node:path'
import ts from 'typescript'
import { CanvasConverter } from '../../../../canvas/CanvasConverter.ts'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'
import { BescriptVocabulary } from '../../../../script/language/format/vocabulary/Vocabulary.ts'
import {
  CreateFileEntity,
  DeleteEntity,
  LogicalGuidAsset,
  UpdateScript,
  LogicalEntity,
  type LogicalEntityOperation,
  type LogicalEntitySnapshot,
} from '../../../../project/LogicalEntities.ts'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import { BescriptWriter } from '../../../../script/language/format/conversion/BescriptConverter.ts'
import { CodeFileVersion } from '../../../../script/language/format/code_file/CodeFile.ts'
import {
  LocalAstCalls,
  LocalAstCallRewriter,
  type CallArgument,
  type CallSignature,
  type LocalAst,
  type LocalAstNode,
} from '../../../../script/language/format/local_ast/LocalAst.ts'
import type { ScriptEntity } from '../../../state/entities/formats/ScriptEntity.ts'
import type { CanvasEntity } from '../../../state/entities/formats/CanvasEntity.ts'
import {
  CanvasRefactorKind,
  type CanvasReferenceUsage,
  type RefactorActions,
  type WorkspaceRefactorRequest,
  CanvasTargetKind,
} from './RefactorRequest.ts'
import { LogicalEntityId, LogicalEntityKind } from '../../../../project/LogicalEntities.ts'

interface Site {
  readonly node: LocalAstNode
  readonly argument: CallArgument
  readonly line: number
}

interface CanvasExtraction {
  readonly operation: CreateFileEntity
  readonly guid: string
}

export class CanvasRefactor {
  private constructor() {}

  public static sites(ast: LocalAst): readonly Site[] {
    const source: Option.Option.Value<LocalAst['source']> = Option.getOrThrow(ast.source)
    const parser: ts.SourceFile = ts.createSourceFile(
      'source',
      source.file.text,
      ts.ScriptTarget.Latest,
      false,
    )
    const bodyLine: number = parser.getLineAndCharacterOfPosition(source.file.bodyStart).line
    const sites: Site[] = []
    for (const { node, argument } of LocalAstCalls.canvasArguments(ast.nodes)) {
      const call: CallSignature = Option.getOrThrow(node.call)
      if (call.kind === CallKind.Function && call.functionName === 'create.canvas')
        sites.push({ node, argument, line: bodyLine + node.line })
    }
    return sites
  }

  public static site(script: ScriptEntity, line: number): Site {
    const sites: readonly Site[] = CanvasRefactor.sites(script.ast)
    return Option.getOrThrowWith(
      Option.fromUndefinedOr(sites.find((site: Site): boolean => site.line === line)),
      (): Error =>
        new Failure('canvas-refactor-site-missing', '没有找到该行的 create.canvas', { sites }),
    )
  }

  /**
   * @fallback 工程没有 ui 目录时，提取的独立 Canvas 放在工程根目录。
   * @throws {Failure<string, object>} 内联布局、独立 Canvas 或工程路径无效。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static plan(
    snapshot: LogicalEntitySnapshot,
    request: WorkspaceRefactorRequest,
    action: RefactorActions[CanvasRefactorKind],
  ): readonly LogicalEntityOperation[] {
    const script: ScriptEntity = Option.getOrThrow(request.originalScript)
    const site: Site = CanvasRefactor.site(script, action.line)
    const current: string = site.argument.decodedText
    const existingGuid: Option.Option<string> = BescriptVocabulary.canvasGuid(current)
    const operations: LogicalEntityOperation[] = []
    let next: string
    if (action.kind === 'extract-canvas') {
      const { operation, guid }: CanvasExtraction = CanvasRefactor.extract(
        snapshot,
        current,
        request.createdGuid,
      )
      operations.push(operation)
      next = BescriptVocabulary.legacyGuidPrefix + guid
    } else if (action.kind === 'inline-canvas') {
      const canvas: Option.Option.Value<WorkspaceRefactorRequest['canvas']> = Option.getOrThrow(
        request.canvas,
      )
      next =
        script.ast.version === CodeFileVersion.V1
          ? CanvasConverter.toInlineBase64(canvas.document)
          : CanvasConverter.toInlineHjson(canvas.document)
    } else {
      if (Option.isNone(existingGuid)) CanvasConverter.fromInline(current)
      const target: LogicalEntity = Option.getOrThrowWith(
        Option.fromUndefinedOr(
          snapshot.entities.find(
            /**
             * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
             */
            (item: LogicalEntity): boolean =>
              item instanceof LogicalGuidAsset &&
              item.kind === LogicalEntityKind.Canvas &&
              (action.target.kind === CanvasTargetKind.Guid
                ? item.guid === action.target.value
                : item.primaryRelativePath === WorkspacePaths.require(action.target.value)),
          ),
        ),
        /**
         * @throws {Failure<string, object>} 独立 Canvas 不存在。
         */
        (): Error =>
          new Failure('canvas-refactor', '独立 Canvas 不存在: ' + action.target.value, {
            value: action.target.value,
          }),
      )
      const guid: string = target.require(LogicalGuidAsset).guid
      if (Option.contains(existingGuid, guid))
        throw new Failure('canvas-refactor', 'Canvas 已引用该 GUID: ' + guid, { guid })
      next = BescriptVocabulary.legacyGuidPrefix + guid
    }
    const updated: string = BescriptWriter.serialize({
      ...script.ast,
      nodes: LocalAstCallRewriter.map(
        script.ast.nodes,
        (call: CallSignature, node: LocalAstNode): CallSignature =>
          node === site.node
            ? {
                ...call,
                arguments: call.arguments.map((argument: CallArgument): CallArgument =>
                  argument === site.argument ? { ...argument, decodedText: next } : argument,
                ),
              }
            : call,
      ),
    })
    operations.unshift(new UpdateScript(script.id, updated))
    if (action.kind === 'inline-canvas') {
      const canvas: CanvasEntity = Option.getOrThrow(request.canvas)
      const guid: string = canvas.id
      // 脚本的普通字符串参数也可能引用 Canvas；布局按节点的资源字段识别引用。
      const referenced: boolean =
        updated.includes(guid) ||
        request.referenceScripts.some(
          (other: ScriptEntity): boolean =>
            other.id !== script.id && Option.getOrThrow(other.ast.source).file.text.includes(guid),
        ) ||
        request.referenceCanvases.some((other: CanvasReferenceUsage): boolean => other.referenced)
      if (!referenced)
        operations.push(
          new DeleteEntity(
            LogicalEntityId.fromPath(LogicalEntityKind.Canvas, canvas.sourceRelativePath),
          ),
        )
    }
    return operations
  }

  /**
   * @throws {Failure<string, object>} Canvas 名称或内联布局无效。
   */
  private static extract(
    snapshot: LogicalEntitySnapshot,
    current: string,
    createdGuid: Option.Option<string>,
  ): CanvasExtraction {
    const document: CanvasDocument = CanvasConverter.fromInline(current)
    const name: string = WorkspacePaths.require(document.name)
    if (name === '.' || name.includes('/'))
      throw new Failure('canvas-refactor', 'Canvas 名称必须是单一路径片段', {})
    const guid: string = Option.getOrThrow(createdGuid)
    const directory: Option.Option<LogicalEntity> = Option.fromUndefinedOr(
      snapshot.entities.find(
        (item: LogicalEntity): boolean =>
          item.primaryRelativePath === 'ui' && item.kind === LogicalEntityKind.Directory,
      ),
    )
    const parent: LogicalEntity = Option.getOrElse(
      directory,
      /**
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (): LogicalEntity => snapshot.entity('root'),
    )
    const filename: string = name + '.canvas'
    const collision: boolean = snapshot.entities.some(
      (item: LogicalEntity): boolean =>
        item.primaryRelativePath === posix.join(parent.primaryRelativePath, filename),
    )
    const operation: CreateFileEntity = new CreateFileEntity(
      parent.id,
      LogicalEntityKind.Canvas,
      collision ? name + '-' + guid + '.canvas' : filename,
      CanvasConverter.toBinary(document),
      Option.some(guid),
    )
    return { operation, guid }
  }
}
