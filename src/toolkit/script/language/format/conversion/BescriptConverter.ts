import { createHash } from 'node:crypto'
import { Option } from 'effect'
import type { CstNode } from 'chevrotain'
import {
  CodeFileReader,
  CodeFileVersion,
  type CodeFileDocument,
  type ParameterSource,
  type SourceFieldLocation,
} from '../code_file/CodeFile.ts'
import { LocalAstSchema, type LocalAst } from '../local_ast/LocalAst.ts'
import type { SourceField, ScriptSource } from '../local_ast/SourceLayout.ts'
import { BodyParser } from './BodyParser.ts'
import { BodyProjection, type ProjectedBody } from './BodyProjection.ts'
import { BodyWriter } from './BodyWriter.ts'
import { HeaderText } from './HeaderText.ts'
import { SourceWriter } from './SourceWriter.ts'

/**
 * @anchor bescript-converter
 * @anchor bescript-first-language-boundary
 */
export class BescriptConverter {
  private constructor() {}

  /** @anchor bescript-converter */
  public static fingerprint({
    version,
    header,
    nodes,
  }: Pick<LocalAst, 'version' | 'header' | 'nodes'>): string {
    return createHash('sha256')
      .update(JSON.stringify([version, header, nodes]))
      .digest('hex')
  }

  /**
   * @anchor bescript-converter
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} BEScript 文件、正文或本地 AST 无效。
   */
  public static parse(source: string): LocalAst {
    const document: CodeFileDocument = CodeFileReader.read(source)
    const tree: CstNode = BodyParser.parse(document.sourceText)
    const projector: BodyProjection = new BodyProjection(
      document.sourceText,
      document.layout.bodyStart,
      document.layout.bodyLine,
    )
    const body: ProjectedBody = projector.body(tree, 0, 0, document.sourceText.length)
    const header: HeaderText = new HeaderText(document.header)
    const headers: readonly SourceField[] = document.layout.fields.map(
      (field: SourceFieldLocation): SourceField => ({ ...field, value: header.value(field.key) }),
    )
    return LocalAstSchema.parse({
      version: document.version,
      header: document.header,
      sourceText: document.sourceText,
      nodes: body.nodes,
      source: Option.some({
        fingerprint: BescriptConverter.fingerprint({
          version: document.version,
          header: document.header,
          nodes: body.nodes,
        }),
        file: document.layout,
        headers,
        nodes: projector.layouts(),
        tail: body.tail,
      }),
    })
  }
}

/** @anchor bescript-converter */
export class BescriptWriter {
  private constructor() {}

  /**
   * @anchor bescript-converter
   * @fallback source=None 是用户明确要求的显式新建 AST 模式，按固定格式生成而非丢失来源的降级。
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 本地 AST 或正文写出无效。
   */
  public static serialize(input: LocalAst): string {
    if (
      Option.isSome(input.source) &&
      input.source.value.fingerprint === BescriptConverter.fingerprint(input)
    )
      return input.source.value.file.text.slice(
        0,
        input.source.value.file.bodyEnd + CodeFileReader.terminator.length,
      )
    const ast: LocalAst = LocalAstSchema.parse(input)
    const headerText: HeaderText = new HeaderText(ast.header)
    const begin: string = ast.version === CodeFileVersion.V1 ? 'begincode' : 'begincodeV2'
    if (Option.isNone(ast.source)) {
      return (
        begin +
        '\n' +
        [...headerText.lines.values()].join('\n') +
        '\nlines:\n' +
        new BodyWriter([]).write(ast.nodes) +
        CodeFileReader.terminator
      )
    }
    const source: ScriptSource = ast.source.value
    const existing: Set<string> = new Set(
      source.headers.map((field: SourceField): string => field.key),
    )
    const fields: SourceField[] = [
      {
        key: 'version',
        start: source.file.beginStart,
        end: source.file.beginEnd,
        value: source.file.text.slice(source.file.beginStart, source.file.beginEnd),
      },
      ...source.headers,
    ]
    if (source.file.parameters.length === ast.header.parameters.length) {
      const parameterHeader: number = fields.findIndex(
        (field: SourceField): boolean => field.key === 'params',
      )
      if (parameterHeader !== -1) fields.splice(parameterHeader, 1)
      source.file.parameters.forEach((parameter: ParameterSource, index: number): void => {
        fields.push({
          key: 'parameterType' + String(index),
          start: parameter.typeStart,
          end: parameter.typeEnd,
          value: source.file.text.slice(parameter.typeStart, parameter.typeEnd),
        })
        fields.push({
          key: 'parameterName' + String(index),
          start: parameter.nameStart,
          end: parameter.nameEnd,
          value: source.file.text.slice(parameter.nameStart, parameter.nameEnd),
        })
      })
      fields.sort((left: SourceField, right: SourceField): number => left.start - right.start)
    }
    const header: string = SourceWriter.rewrite(
      source.file.text.slice(0, source.file.linesStart),
      fields,
      headerText.replacements(source.headers, begin),
    )
    const added: string = [...headerText.lines.entries()]
      .filter(([key]: [string, string]): boolean => !existing.has(key))
      .map((entry: [string, string]): string => entry[1] + '\n')
      .join('')
    return (
      header +
      added +
      source.file.text.slice(source.file.linesStart, source.file.bodyStart) +
      new BodyWriter(source.nodes).write(ast.nodes) +
      source.tail +
      CodeFileReader.terminator
    )
  }
}
