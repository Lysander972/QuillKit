import { Failure } from '../../../../foundation/failures/Failure.ts'
import {
  ControlInstruction,
  InstructionStatement,
  TsViewMethod,
  type TsViewMember,
} from '../ts_conversion/TsViewAst.ts'
import { Option } from 'effect'
import ts from 'typescript'
import { TextNormalization, TextPolicy } from '../../../../foundation/text/TextNormalization.ts'
import { TsSyntax, type TsScriptPosition } from './TsSyntax.ts'
import { TsStatementRanges } from './TsStatementRanges.ts'
import type {
  TsViewAst,
  TsViewBlock,
  TsViewClass,
  TsViewStatement,
  StatementSource,
  ViewRange,
} from '../ts_conversion/TsViewAst.ts'
import { TsLineMap, type TsLineMapping, type TsStatementOrigin } from './TsLineMap.ts'

/** @anchor bescript-ts-positions */
export interface TsMethodPosition {
  readonly id: string
  readonly start: number
  readonly end: number
  readonly startLine: number
  readonly endLine: number
}

export interface TsViewRevisionSource {
  readonly text: string
  readonly lineMap: readonly RevisionMapping[]
}

interface RevisionMapping {
  readonly view: Pick<TsLineMapping['view'], 'start'>
  readonly statement: TsLineMapping['statement']
}

/** @anchor bescript-ts-text */
export interface TsViewOutput extends TsViewRevisionSource {
  readonly lineMap: readonly TsLineMapping[]
  readonly positions: readonly TsMethodPosition[]
  readonly language: TsLanguageProjection
}

export interface TsCallRange extends ViewRange {
  readonly name: string
  readonly arguments: readonly number[]
}

export interface TsNameRange {
  readonly name: string
  readonly start: ts.LineAndCharacter
  readonly end: ts.LineAndCharacter
}

export interface TsLanguageProjection {
  readonly lines: readonly number[]
  readonly calls: readonly TsCallRange[]
  readonly scripts: readonly TsNameRange[]
  readonly globals: readonly TsNameRange[]
  readonly variables: readonly TsNameRange[]
}

interface ViewMethod extends TsScriptPosition {
  readonly className: string
}

interface MethodBinding {
  readonly id: string
  readonly method: TsViewMethod
}

export interface TsTextEdit extends ViewRange {
  readonly text: string
}

/**
 * @anchor bescript-ts-text
 * @anchor bescript-third-language-boundary
 */
export class TsViewText {
  private constructor() {}

  /**
   * @anchor bescript-ts-text
   * @throws {import('./TsSyntax.ts').TsSyntaxFailure} TS 视图语法无效。
   * @throws {Failure<"ts-view-text", {}>} TS 视图引用由工作区生成，不能编辑。
   */
  public static parse(
    text: string,
    references: Option.Option<readonly ts.FileReference[]> = Option.none(),
  ): TsViewAst {
    const file: ts.SourceFile = TsSyntax.parse(text)
    if (
      Option.exists(
        references,
        (expected: readonly ts.FileReference[]): boolean =>
          expected.length !== file.referencedFiles.length ||
          file.referencedFiles.some(
            (reference: ts.FileReference, index: number): boolean =>
              reference.fileName !== expected[index]?.fileName,
          ) ||
          file.typeReferenceDirectives.length > 0 ||
          file.libReferenceDirectives.length > 0,
      )
    )
      throw new Failure('ts-view-text', 'TS 视图引用由工作区生成，不能编辑', {})
    return TsSyntax.lift(file)
  }

  /**
   * @anchor bescript-ts-text
   * @throws {Failure<"ts-view-text", {}>} 编辑区间超出当前视图或补丁重放不一致。
   * @throws {import('./TsSyntax.ts').TsSyntaxFailure} TS 视图语法无效。
   */
  public static revise(
    original: TsViewRevisionSource,
    expectedText: string,
    edits: readonly TsTextEdit[],
  ): TsViewAst {
    let updated: string = original.text
    const changes: Int32Array = new Int32Array(edits.length * 3)
    let editOffset: number = 0
    for (const edit of edits) {
      if (
        !Number.isInteger(edit.start) ||
        !Number.isInteger(edit.end) ||
        edit.start < 0 ||
        edit.start > edit.end ||
        edit.end > updated.length
      )
        throw new Failure('ts-view-text', '编辑区间超出当前视图', {})
      updated = updated.slice(0, edit.start) + edit.text + updated.slice(edit.end)
      changes[editOffset] = edit.start
      changes[editOffset + 1] = edit.end
      changes[editOffset + 2] = edit.text.length - (edit.end - edit.start)
      editOffset += 3
    }
    if (updated !== expectedText)
      throw new Failure('ts-view-text', '补丁区间重放后的文本与本次编辑不一致', {})
    const references: readonly ts.FileReference[] = ts.preProcessFile(
      original.text,
      false,
    ).referencedFiles
    const lifted: TsViewAst = TsViewText.parse(updated, Option.some(references))
    const placements: ReadonlyMap<number, TsStatementOrigin> = TsViewText.placements(
      original.lineMap,
      changes,
    )
    return {
      ...lifted,
      classes: lifted.classes.map((declaration: TsViewClass): TsViewClass => ({
        ...declaration,
        members: declaration.members.map((member: TsViewMember): TsViewMember =>
          member instanceof TsViewMethod
            ? member.withBody(TsViewText.bind(member.body, member.name, placements))
            : member,
        ),
      })),
    }
  }
  private static placements(
    lineMap: readonly RevisionMapping[],
    changes: Int32Array,
  ): ReadonlyMap<number, TsStatementOrigin> {
    const placements: Map<number, TsStatementOrigin> = new Map()
    if (changes.length === 0) {
      for (const mapping of lineMap)
        if (Option.isSome(mapping.statement))
          placements.set(mapping.view.start, mapping.statement.value)
      return placements
    }
    const sources: TsStatementOrigin[] = []
    const ranges: Int32Array = new Int32Array(lineMap.length * 2)
    let offset: number = 0
    for (const mapping of lineMap) {
      if (Option.isNone(mapping.statement)) continue
      sources.push(mapping.statement.value)
      ranges[offset] = mapping.view.start
      ranges[offset + 1] = mapping.statement.value.end
      offset += 2
    }
    if (sources.length === 0) return placements
    const coordinates: Int32Array = ranges.subarray(0, offset)
    const moved: Int32Array = TsStatementRanges.move(coordinates, changes)
    const result: DataView = new DataView(moved.buffer, moved.byteOffset, moved.byteLength)
    offset = 0
    for (const source of sources) {
      const start: number = result.getInt32(offset, true)
      if (start >= 0) placements.set(start, { ...source, end: result.getInt32(offset + 4, true) })
      offset += 8
    }
    return placements
  }

  private static bind(
    body: TsViewBlock,
    methodName: string,
    placements: ReadonlyMap<number, TsStatementOrigin>,
  ): TsViewBlock {
    return {
      ...body,
      statements: body.statements.map((statement: TsViewStatement): TsViewStatement => {
        const range: ViewRange = Option.getOrThrow(statement.range)
        const position: Option.Option<TsStatementOrigin> = Option.filter(
          Option.fromUndefinedOr(placements.get(range.start)),
          (entry: TsStatementOrigin): boolean =>
            entry.end === range.end && entry.methodName === methodName,
        )
        const source: TsViewStatement['source'] = Option.map(
          position,
          (entry: TsStatementOrigin): StatementSource => entry.source,
        )
        if (
          statement instanceof InstructionStatement &&
          statement.instruction instanceof ControlInstruction
        )
          return new InstructionStatement(
            statement.instruction.withBody(
              TsViewText.bind(statement.instruction.body, methodName, placements),
            ),
            statement.disabled,
            { source, range: statement.range },
          )
        return statement.withSource(source)
      }),
    }
  }
}

/** @anchor bescript-ts-text */
export class TsViewPrinter {
  private constructor() {}

  /**
   * @throws {Failure<"ts-view-text", {}>} 打印的方法与绑定身份不一致。
   * @throws {import('./TsSyntax.ts').TsSyntaxFailure} TS 视图语法无效。
   * @throws {Failure<"ts-line-map", {}>} 行映射区间无效。
   */
  public static render(
    tree: TsViewAst,
    references: readonly string[],
    methodIds: readonly string[],
  ): TsViewOutput {
    return TsViewPrinter.locate(tree, TsViewPrinter.print(tree, references), methodIds)
  }

  /**
   * @anchor bescript-ts-text
   * @throws {import('./TsSyntax.ts').TsSyntaxFailure} TS 视图语法无效。
   */
  public static print(tree: TsViewAst, references: readonly string[] = []): string {
    return TextNormalization.format(
      TsSyntax.formatView(ts.createPrinter().printFile(TsSyntax.lower(tree, references))),
      TextPolicy.Artifact,
    )
  }

  /**
   * @anchor bescript-ts-positions
   * @throws {Failure<"ts-view-text", {}>} 打印的方法与绑定身份不一致。
   * @throws {import('./TsSyntax.ts').TsSyntaxFailure} TS 视图语法无效。
   * @throws {Failure<"ts-line-map", {}>} 行映射区间无效。
   */
  public static locate(tree: TsViewAst, text: string, methodIds: readonly string[]): TsViewOutput {
    const file: ts.SourceFile = TsSyntax.syntax(text)
    const methods: Map<string, MethodBinding> = new Map()
    let index: number = 0
    for (const declaration of tree.classes)
      for (const member of declaration.members)
        if (member instanceof TsViewMethod) {
          const id: string = Option.getOrThrow(Option.fromUndefinedOr(methodIds[index]))
          methods.set(declaration.name + '.' + member.name, { id, method: member })
          index += 1
        }
    const positions: TsMethodPosition[] = []
    const lineMap: TsLineMapping[] = []
    let mappedEnd: number = 0
    const globalNames: ts.PropertyName[] = []
    const printed: readonly ViewMethod[] = TsViewPrinter.printedMethods(
      file,
      globalNames.push.bind(globalNames),
    )
    for (const emitted of printed) {
      const key: string = emitted.className + '.' + emitted.name
      const { id, method }: MethodBinding = Option.getOrThrow(
        Option.fromUndefinedOr(methods.get(key)),
      )
      methods.delete(key)
      const start: number = emitted.node.getStart(file)
      const end: number = emitted.node.end
      positions.push({ id, ...TsLineMap.position(file, start, end) })
      if (mappedEnd < start)
        lineMap.push({
          bindingId: Option.none(),
          source: Option.none(),
          view: TsLineMap.position(file, mappedEnd, start),
          statement: Option.none(),
        })
      for (const entry of TsLineMap.locate(file, id, method, emitted.body, start, end))
        lineMap.push(entry)
      mappedEnd = end
    }
    if (methods.size !== 0 || index !== methodIds.length)
      throw new Failure('ts-view-text', '打印的方法与绑定身份不一致', {})
    if (mappedEnd < text.length)
      lineMap.push({
        bindingId: Option.none(),
        source: Option.none(),
        view: TsLineMap.position(file, mappedEnd, text.length),
        statement: Option.none(),
      })
    return {
      text,
      positions,
      lineMap,
      language: TsViewPrinter.language(file, printed, globalNames),
    }
  }

  private static language(
    file: ts.SourceFile,
    methods: readonly ViewMethod[],
    globalNames: readonly ts.PropertyName[],
  ): TsLanguageProjection {
    const calls: TsCallRange[] = []
    const scripts: TsNameRange[] = []
    const globals: TsNameRange[] = []
    const variables: TsNameRange[] = []
    const range: (node: ts.Node) => TsNameRange = (node: ts.Node): TsNameRange => ({
      name: node.getText(file),
      start: file.getLineAndCharacterOfPosition(node.getStart(file)),
      end: file.getLineAndCharacterOfPosition(node.end),
    })
    for (const name of globalNames) globals.push(range(name))
    for (const method of methods) {
      scripts.push({ ...range(method.identifier), name: method.name })
      const locals: Set<string> = new Set()
      for (const parameter of method.parameters) {
        locals.add(parameter.name.getText(file))
        variables.push(range(parameter.name))
      }
      const visit: (node: ts.Node) => void = (node: ts.Node): void => {
        if (ts.isTypeNode(node)) return
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) locals.add(node.name.text)
        if (ts.isIdentifier(node)) {
          const parent: ts.Node = node.parent
          if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
            const owner: ts.Expression = parent.expression
            if (
              ts.isPropertyAccessExpression(owner) &&
              owner.expression.kind === ts.SyntaxKind.ThisKeyword &&
              ts.isPrivateIdentifier(owner.name)
            )
              globals.push(range(node))
          } else if (locals.has(node.text)) variables.push(range(node))
        }
        ts.forEachChild(node, visit)
        if (ts.isCallExpression(node))
          calls.push({
            name: node.expression.getText(file),
            start: node.arguments.pos,
            end: node.arguments.end,
            arguments: node.arguments.map((argument: ts.Expression): number =>
              argument.getFullStart(),
            ),
          })
      }
      visit(method.body)
    }
    return { lines: file.getLineStarts(), calls, scripts, globals, variables }
  }

  /**
   * @anchor bescript-ts-text
   * @throws {import('./TsSyntax.ts').TsSyntaxFailure} TS 视图语法无效。
   * @throws {Failure<"ts-view-text", {}>} TS 零件视图 namespace 只允许 class。
   */
  private static printedMethods(
    file: ts.SourceFile,
    addGlobal: (name: ts.PropertyName) => void,
  ): readonly ViewMethod[] {
    const block: ts.ModuleBlock = TsSyntax.namespace(file).block
    const methods: ViewMethod[] = []
    for (const declaration of block.statements) {
      if (!ts.isClassDeclaration(declaration))
        throw new Failure('ts-view-text', 'TS 零件视图 namespace 只允许 class', {})
      const className: string = Option.getOrThrow(Option.fromUndefinedOr(declaration.name)).text
      for (const name of TsViewPrinter.globalNames(declaration)) addGlobal(name)
      for (const position of TsSyntax.scriptPositions(declaration, file))
        methods.push({ className, ...position })
    }
    return methods
  }

  private static globalNames(declaration: ts.ClassDeclaration): readonly ts.PropertyName[] {
    const names: ts.PropertyName[] = []
    for (const member of declaration.members) {
      if (!ts.isPropertyDeclaration(member) || !ts.isPrivateIdentifier(member.name)) continue
      const initializer: ts.Expression = Option.getOrThrow(
        Option.fromUndefinedOr(member.initializer),
      )
      if (!ts.isObjectLiteralExpression(initializer)) continue
      for (const property of initializer.properties)
        if (ts.isPropertyAssignment(property)) names.push(property.name)
    }
    return names
  }
}
