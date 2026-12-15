import { Failure } from '../../../../foundation/failures/Failure.ts'
import { ControlInstruction, InstructionStatement } from '../ts_conversion/TsViewAst.ts'
import { Option } from 'effect'
import ts from 'typescript'
import type { ScriptPosition } from '../ts_conversion/MethodOrigins.ts'
import { TsSyntax } from './TsSyntax.ts'
import type {
  TsViewBlock,
  TsViewMethod,
  TsViewStatement,
  StatementSource,
} from '../ts_conversion/TsViewAst.ts'

/** @anchor bescript-ts-positions */
export interface TsLinePosition {
  readonly start: number
  readonly end: number
  readonly startLine: number
  readonly endLine: number
}

/** @anchor bescript-ts-positions */
export interface TsLineMapping {
  readonly bindingId: Option.Option<string>
  readonly source: Option.Option<ScriptPosition>
  readonly view: TsLinePosition
  readonly statement: Option.Option<TsStatementOrigin>
}

export interface TsStatementOrigin {
  readonly methodName: string
  readonly end: number
  readonly source: StatementSource
}

/** @anchor bescript-ts-positions */
enum StatementBoundary {
  Statement = 'statement',
  Opening = 'opening',
  Closing = 'closing',
}

interface StatementPlacement {
  readonly source: Option.Option<ScriptPosition>
  readonly start: number
  readonly end: number
  readonly node: TsViewStatement
  readonly boundary: StatementBoundary
}

interface PrintedSlot {
  readonly start: number
  readonly end: number
  readonly statement: Option.Option<ts.Statement>
}

/** @anchor bescript-ts-positions */
export class TsLineMap {
  private constructor() {}

  /**
   * @anchor bescript-ts-positions
   * @throws {Failure<"ts-line-map", {}>} 打印区间多于 DTO 语句。
   */
  private static statements(
    body: TsViewBlock,
    printed: ts.Block,
    file: ts.SourceFile,
    placements: (entry: StatementPlacement) => void,
  ): void {
    const emitted: ArrayIterator<PrintedSlot> = TsLineMap.printedSlots(printed, file).values()
    TsLineMap.ranges(body, emitted, file, placements)
    if (emitted.next().done !== true) throw new Failure('ts-line-map', '打印区间多于 DTO 语句', {})
  }

  private static printedSlots(printed: ts.Block, file: ts.SourceFile): readonly PrintedSlot[] {
    const slots: PrintedSlot[] = []
    const scanner: ts.Scanner = ts.createScanner(ts.ScriptTarget.Latest, false)
    let cursor: number = printed.getStart(file) + 1
    for (const statement of printed.statements) {
      const start: number = statement.getStart(file)
      for (const comment of TsSyntax.trivia(file, cursor, start, scanner))
        slots.push({ start: comment.pos, end: comment.end, statement: Option.none() })
      slots.push({ start, end: statement.end, statement: Option.some(statement) })
      cursor = statement.end
    }
    const closing: ts.Node = Option.getOrThrow(Option.fromUndefinedOr(printed.getLastToken(file)))
    for (const comment of TsSyntax.trivia(file, cursor, closing.getStart(file), scanner))
      slots.push({ start: comment.pos, end: comment.end, statement: Option.none() })
    return slots
  }

  /**
   * @anchor bescript-ts-positions
   * @throws {Failure<"ts-line-map", {}>} 缺少 DTO 语句的打印区间。
   */
  private static ranges(
    body: TsViewBlock,
    emitted: ArrayIterator<PrintedSlot>,
    file: ts.SourceFile,
    placements: (entry: StatementPlacement) => void,
  ): void {
    for (const node of body.statements) {
      const entry: ReturnType<typeof emitted.next> = emitted.next()
      if (entry.done === true) throw new Failure('ts-line-map', '缺少 DTO 语句的打印区间', {})
      const slot: PrintedSlot = entry.value

      const source: Option.Option<ScriptPosition> = Option.flatMap(
        node.source,
        (origin: StatementSource): Option.Option<ScriptPosition> => origin.opening,
      )
      const close: Option.Option<ScriptPosition> = Option.flatMap(
        node.source,
        (origin: StatementSource): Option.Option<ScriptPosition> => origin.closing,
      )
      if (node instanceof InstructionStatement && node.instruction instanceof ControlInstruction) {
        TsLineMap.controlRanges(
          node,
          node.instruction,
          slot,
          emitted,
          file,
          source,
          close,
          placements,
        )
        continue
      }
      placements({
        node,
        boundary: StatementBoundary.Statement,
        source,
        start: slot.start,
        end: slot.end,
      })
    }
  }

  /**
   * @anchor bescript-ts-positions
   * @throws {Failure<"ts-line-map", {}>} 控制语句打印区间无效。
   */
  private static controlRanges(
    node: InstructionStatement,
    instruction: ControlInstruction,
    slot: PrintedSlot,
    emitted: ArrayIterator<PrintedSlot>,
    file: ts.SourceFile,
    source: Option.Option<ScriptPosition>,
    close: Option.Option<ScriptPosition>,
    placements: (entry: StatementPlacement) => void,
  ): void {
    if (node.disabled) {
      placements({
        node,
        boundary: StatementBoundary.Opening,
        source,
        start: slot.start,
        end: slot.end,
      })
      TsLineMap.ranges(instruction.body, emitted, file, placements)
      const closing: ReturnType<typeof emitted.next> = emitted.next()
      if (closing.done === true || Option.isSome(closing.value.statement))
        throw new Failure('ts-line-map', '缺少禁用控制的结束区间', {})
      placements({
        node,
        boundary: StatementBoundary.Closing,
        source: close,
        start: closing.value.start,
        end: closing.value.end,
      })
      return
    }
    if (Option.isNone(slot.statement))
      throw new Failure('ts-line-map', '启用控制语句缺少语法区间', {})
    const statement: ts.Statement = slot.statement.value
    const block: ts.Statement = Option.isSome(instruction.bindingType)
      ? Option.getOrThrow(TsSyntax.boundControl(statement)).body
      : ts.isIfStatement(statement)
        ? statement.thenStatement
        : ts.isWhileStatement(statement)
          ? statement.statement
          : statement
    if (!ts.isBlock(block)) throw new Failure('ts-line-map', '打印的控制语句没有块', {})
    const opening: number = block.getStart(file)
    placements({
      node,
      boundary: StatementBoundary.Opening,
      source,
      start: slot.start,
      end: opening + 1,
    })
    TsLineMap.statements(instruction.body, block, file, placements)
    placements({
      node,
      boundary: StatementBoundary.Closing,
      source: close,
      start: block.end - 1,
      end: slot.end,
    })
  }

  /** @anchor bescript-ts-positions */
  public static position(lines: ts.SourceFileLike, start: number, end: number): TsLinePosition {
    return {
      start,
      end,
      startLine: lines.getLineAndCharacterOfPosition(start).line + 1,
      endLine: lines.getLineAndCharacterOfPosition(end - 1).line + 1,
    }
  }

  /**
   * @anchor bescript-ts-positions
   * @throws {Failure<"ts-line-map", {}>} 打印区间与 DTO 语句不一致。
   */
  public static locate(
    lines: ts.SourceFile,
    id: string,
    method: TsViewMethod,
    printed: ts.Block,
    methodStart: number,
    methodEnd: number,
  ): readonly TsLineMapping[] {
    const statements: StatementPlacement[] = []
    const mappings: TsLineMapping[] = []
    TsLineMap.statements(method.body, printed, lines, (entry: StatementPlacement): void => {
      statements.push(entry)
    })
    const endings: Map<TsViewStatement, number> = new Map()
    for (const { node, end, boundary } of statements)
      if (boundary === StatementBoundary.Closing) endings.set(node, end)
    const bindingId: Option.Option<string> = Option.some(id)
    let cursor: number = methodStart
    for (const { node, start, end, source, boundary } of statements) {
      if (cursor < start)
        mappings.push({
          bindingId,
          source: Option.none(),
          view: TsLineMap.position(lines, cursor, start),
          statement: Option.none(),
        })
      const statement: Option.Option<TsStatementOrigin> =
        boundary === StatementBoundary.Closing
          ? Option.none()
          : Option.map(node.source, (origin: StatementSource): TsStatementOrigin => ({
              methodName: method.name,
              source: origin,
              end:
                boundary === StatementBoundary.Opening
                  ? Option.getOrThrow(Option.fromUndefinedOr(endings.get(node)))
                  : end,
            }))
      mappings.push({ bindingId, source, view: TsLineMap.position(lines, start, end), statement })
      cursor = end
    }
    if (cursor < methodEnd)
      mappings.push({
        bindingId,
        source: Option.none(),
        view: TsLineMap.position(lines, cursor, methodEnd),
        statement: Option.none(),
      })
    return mappings
  }
}
