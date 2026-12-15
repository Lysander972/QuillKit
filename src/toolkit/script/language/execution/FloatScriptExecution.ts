import ts from 'typescript'
import { Array as EffectArray, Option } from 'effect'
import { Failure, QuillKitException } from '../../../foundation/failures/Failure.ts'
import { TypeScriptSyntax } from '../../../foundation/typescript/TypeScriptSyntax.ts'
import { TsSyntax, type TsScriptDeclaration } from '../format/ts_text/TsSyntax.ts'
import { TsGeneratedMember } from '../format/ts_conversion/TsGeneratedMember.ts'
import type { TsViewMethod, TsViewMethodParameter } from '../format/ts_conversion/TsViewAst.ts'
import { TsViewNames } from '../format/ts_conversion/TsViewNames.ts'
import { GameTestGlobals, type GameTestGlobalInput } from './GameTestGlobals.ts'
import type { GameTestFileWrite } from './GameTestFiles.ts'
import {
  GameTestBytes,
  type GameTestFileAssertion,
  type GameTestGlobalAssertion,
  GameTestScalar,
  GameTestValues,
  GameTestVector3,
  type GameTestValue,
} from './GameTestValue.ts'
import { GameTestObject, GameTestObjects } from './GameTestObjects.ts'
import type { GameTestMemberCall } from './sdk/shared/Call.ts'
import { SdkMockRegistry } from './sdk/SdkMockRegistry.ts'
import { CallKind } from '../format/local_ast/LocalAst.ts'
import { BescriptTypes, type VarTypeName } from '../format/vocabulary/Vocabulary.ts'
import type { CompressionTable, PlatformMethod } from '../format/ts_conversion/ConversionBasis.ts'

export interface FloatScriptResult {
  readonly value: Option.Option<number>
  readonly line: number
  readonly globals: readonly GameTestGlobalAssertion[]
  readonly files: readonly GameTestFileAssertion[]
  readonly file_writes: readonly GameTestFileWrite[]
  readonly skipped: readonly GameTestSkippedCall[]
  readonly completed: boolean
}

enum SkippedAsyncKind {
  Sync = 'sync',
  Sdk = 'sdk',
  Custom = 'custom',
  Delay = 'delay',
  ExternalAct = 'act',
}

export interface GameTestSkippedCall {
  readonly call: string
  readonly relativePath: string
  readonly line: number
  readonly stack: readonly string[]
  readonly asyncKind: SkippedAsyncKind
}

class UnsupportedGameTestCall extends Failure<'game-test-unsupported', GameTestSkippedCall> {
  declare private readonly nominal: never

  public constructor(
    public readonly node: ts.Node,
    details: GameTestSkippedCall,
    boundary: string,
    public readonly blocked: readonly GameTestSkippedCall[],
  ) {
    super(
      'game-test-unsupported',
      '离线测试不完全支持此调用: ' + [...details.stack, details.call].join(' → ') + boundary,
      details,
    )
  }
}

interface ScriptTarget extends TsScriptDeclaration {
  readonly owner: ts.ClassDeclaration
  readonly methods: ReadonlyMap<string, TsScriptDeclaration>
}

interface ScriptFrame {
  readonly locals: Map<string, GameTestValue>
  readonly localTypes: Map<string, string>
  readonly globals: GameTestGlobals
  readonly fail: (node: ts.Node, message: string) => never
  readonly script: ScriptTarget
  readonly stack: readonly string[]
  readonly strict: boolean
  readonly compression: CompressionTable
  readonly skipped: GameTestSkippedCall[]
}

enum ExecutionSignalKind {
  Return,
  Break,
  Continue,
}

enum NumericOrder {
  Less,
  Equal,
  Greater,
}

class ExecutionSignal extends Error {
  declare private readonly nominal: never

  public constructor(
    public readonly kind: ExecutionSignalKind,
    public readonly node: ts.Node,
  ) {
    super(String(kind))
  }
}

/** @anchor game-test-float-execution */
export class FloatScriptExecution {
  private constructor() {}

  private static readonly asynchronousBoundary: string = '（异步脚本需要跨帧执行）'

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {import('../format/ts_text/TsSyntax.ts').TsSyntaxFailure} TS 视图语法无效。
   * @throws {Failure<"game-test-method", { relativePath: string; }>} 零件视图中未找到唯一的脚本方法。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {Failure<string, object>} 全局变量、文件初值或平台服务响应无效。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  public static run(
    file: ts.SourceFile,
    method: string,
    inputs: readonly number[],
    expected: Option.Option<number>,
    globalInput: GameTestGlobalInput,
    strict: boolean,
    compression: CompressionTable,
  ): FloatScriptResult {
    const relativePath: string = file.fileName
    const script: ScriptTarget = FloatScriptExecution.findScript(file, relativePath, method)
    /**
     * @anchor game-test-float-execution
     * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
     * @throws {QuillKitException} 受检失败向上传播。
     */
    const fail: (node: ts.Node, message: string) => never = (
      node: ts.Node,
      message: string,
    ): never => {
      throw new Failure('game-test-float', message, {
        relativePath,
        line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
      })
    }
    const { signature }: ScriptTarget = script
    const skipped: GameTestSkippedCall[] = []
    try {
      if (signature.asynchronous && !FloatScriptExecution.hasSimulatedAwaits(script.body))
        return FloatScriptExecution.skipAsync(script.node, method, script, [], strict)
      const locals: Map<string, GameTestValue> = FloatScriptExecution.bindInputs(
        script,
        signature,
        inputs,
        expected,
        fail,
      )
      const globals: GameTestGlobals = new GameTestGlobals(script.owner, file)
      const expectations: ReadonlyMap<string, GameTestValue> = globals.configure(globalInput)
      const localTypes: Map<string, string> = new Map(
        signature.parameters.map((parameter: TsViewMethodParameter): [string, string] => [
          parameter.name,
          parameter.type.name,
        ]),
      )
      const frame: ScriptFrame = {
        locals,
        localTypes,
        globals,
        fail,
        script,
        stack: [method],
        strict,
        compression,
        skipped,
      }
      const returned: ts.Node = FloatScriptExecution.execute(frame)
      const value: Option.Option<GameTestValue> = FloatScriptExecution.returnValue(returned, frame)
      return {
        value: Option.map(
          value,
          /**
           * @anchor game-test-float-execution
           * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
           * @throws {QuillKitException} 受检失败向上传播。
           */
          (result: GameTestValue): number => {
            if (result.type !== 'BeFloat') return fail(returned, '需要 Float 返回值')
            return Number(Option.getOrThrow(result.payload))
          },
        ),
        line: file.getLineAndCharacterOfPosition(returned.getStart(file)).line + 1,
        globals: globals.assertions(expectations),
        files: globals.fileAssertions(globalInput),
        file_writes: globals.files.writes,
        skipped,
        completed: true,
      }
    } catch (cause: unknown) {
      if (cause instanceof UnsupportedGameTestCall) {
        if (strict) throw cause
        skipped.push(cause.details, ...cause.blocked)
        return {
          value: Option.none(),
          line: cause.details.line,
          globals: [],
          files: [],
          file_writes: [],
          skipped,
          completed: false,
        }
      } else if (cause instanceof QuillKitException) {
        throw cause
      } else {
        throw cause
      }
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static execute(frame: ScriptFrame): ts.Node {
    try {
      FloatScriptExecution.executeStatements(frame.script.body.statements, frame)
      return frame.script.node
    } catch (cause: unknown) {
      if (cause instanceof QuillKitException) {
        throw cause
      } else if (cause instanceof Error) {
        if (!(cause instanceof ExecutionSignal)) throw cause
        if (cause.kind === ExecutionSignalKind.Return) return cause.node
        return frame.fail(cause.node, 'break 或 continue 必须位于循环内')
      } else {
        throw cause
      }
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeStatements(statements: readonly ts.Statement[], frame: ScriptFrame): void {
    for (const statement of statements) FloatScriptExecution.executeStatement(statement, frame)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeStatement(statement: ts.Statement, frame: ScriptFrame): void {
    if (FloatScriptExecution.executeSimpleStatement(statement, frame)) return
    if (FloatScriptExecution.executeExpressionStatement(statement, frame)) return
    if (FloatScriptExecution.executeControlStatement(statement, frame)) return
    return frame.fail(statement, '不支持的控制语句: ' + statement.getText())
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeSimpleStatement(statement: ts.Statement, frame: ScriptFrame): boolean {
    if (ts.isBlock(statement)) {
      FloatScriptExecution.executeStatements(statement.statements, frame)
      return true
    }
    if (ts.isReturnStatement(statement))
      throw new ExecutionSignal(ExecutionSignalKind.Return, statement)
    if (ts.isBreakStatement(statement))
      throw new ExecutionSignal(ExecutionSignalKind.Break, statement)
    if (ts.isContinueStatement(statement))
      throw new ExecutionSignal(ExecutionSignalKind.Continue, statement)
    if (ts.isVariableStatement(statement)) {
      FloatScriptExecution.assign(statement, frame)
      return true
    }
    return false
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeExpressionStatement(statement: ts.Statement, frame: ScriptFrame): boolean {
    if (ts.isExpressionStatement(statement)) {
      const expression: ts.Expression = statement.expression
      const call: ts.Expression = ts.isAwaitExpression(expression)
        ? expression.expression
        : ts.isVoidExpression(expression)
          ? expression.expression
          : expression
      if (ts.isCallExpression(call)) FloatScriptExecution.statementCall(call, frame)
      else FloatScriptExecution.value(expression, frame)
      return true
    }
    return false
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeControlStatement(statement: ts.Statement, frame: ScriptFrame): boolean {
    if (ts.isIfStatement(statement)) {
      if (FloatScriptExecution.condition(statement.expression, frame))
        FloatScriptExecution.executeStatement(statement.thenStatement, frame)
      else
        FloatScriptExecution.executeAlternative(
          Option.fromUndefinedOr(statement.elseStatement),
          frame,
        )
      return true
    }
    if (
      ts.isWhileStatement(statement) ||
      ts.isDoStatement(statement) ||
      ts.isForStatement(statement) ||
      ts.isForOfStatement(statement) ||
      ts.isForInStatement(statement)
    ) {
      FloatScriptExecution.executeLoop(statement, frame)
      return true
    }
    if (ts.isSwitchStatement(statement)) {
      FloatScriptExecution.executeSwitch(statement, frame)
      return true
    }
    return ts.isEmptyStatement(statement) || ts.isNotEmittedStatement(statement)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeAlternative(
    statement: Option.Option<ts.Statement>,
    frame: ScriptFrame,
  ): void {
    Option.map(
      statement,
      /**
       * @anchor game-test-float-execution
       * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
       * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
       * @throws {QuillKitException} 受检失败向上传播。
       */
      (alternative: ts.Statement): void => {
        FloatScriptExecution.executeStatement(alternative, frame)
      },
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeWhile(statement: ts.WhileStatement, frame: ScriptFrame): void {
    while (FloatScriptExecution.condition(statement.expression, frame)) {
      if (FloatScriptExecution.loopBreaks(statement.statement, frame)) return
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeDo(statement: ts.DoStatement, frame: ScriptFrame): void {
    do {
      if (FloatScriptExecution.loopBreaks(statement.statement, frame)) return
    } while (FloatScriptExecution.condition(statement.expression, frame))
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeLoop(statement: ts.Statement, frame: ScriptFrame): void {
    if (ts.isWhileStatement(statement)) {
      FloatScriptExecution.executeWhile(statement, frame)
      return
    }
    if (ts.isDoStatement(statement)) {
      FloatScriptExecution.executeDo(statement, frame)
      return
    }
    if (ts.isForStatement(statement)) {
      FloatScriptExecution.executeFor(statement, frame)
      return
    }
    if (ts.isForOfStatement(statement) || ts.isForInStatement(statement))
      FloatScriptExecution.executeForEach(statement, frame)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeFor(statement: ts.ForStatement, frame: ScriptFrame): void {
    Option.map(
      Option.fromUndefinedOr(statement.initializer),
      /**
       * @anchor game-test-float-execution
       * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
       * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
       * @throws {QuillKitException} 受检失败向上传播。
       */
      (initializer: ts.ForInitializer): void => {
        if (ts.isVariableDeclarationList(initializer))
          FloatScriptExecution.assignDeclarations(initializer, frame)
        else FloatScriptExecution.value(initializer, frame)
      },
    )
    while (
      Option.match(Option.fromUndefinedOr(statement.condition), {
        /**
         * @anchor game-test-float-execution
         * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
         * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
         * @throws {QuillKitException} 受检失败向上传播。
         */
        onSome: (condition: ts.Expression): boolean =>
          FloatScriptExecution.condition(condition, frame),
        onNone: (): boolean => true,
      })
    ) {
      if (FloatScriptExecution.loopBreaks(statement.statement, frame)) return
      Option.map(
        Option.fromUndefinedOr(statement.incrementor),
        /**
         * @anchor game-test-float-execution
         * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
         * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
         * @throws {QuillKitException} 受检失败向上传播。
         */
        (incrementor: ts.Expression): void => {
          FloatScriptExecution.value(incrementor, frame)
        },
      )
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeForEach(statement: ts.ForInOrOfStatement, frame: ScriptFrame): void {
    const iterable: GameTestValue = FloatScriptExecution.value(statement.expression, frame)
    if (!(iterable instanceof GameTestObject))
      return frame.fail(statement.expression, 'for...of 与 for...in 需要容器对象')
    if (ts.isForOfStatement(statement) && iterable.type !== 'BeList')
      return frame.fail(statement.expression, 'for...of 需要 BeList')
    if (!ts.isVariableDeclarationList(statement.initializer))
      return frame.fail(statement.initializer, '迭代变量需要局部变量声明')
    const declaration: Option.Option<ts.VariableDeclaration> = Option.fromUndefinedOr(
      statement.initializer.declarations.at(0),
    )
    if (Option.isNone(declaration) || !ts.isIdentifier(declaration.value.name))
      return frame.fail(statement.initializer, '迭代变量需要标识符名称')
    if (statement.initializer.declarations.length !== 1)
      return frame.fail(statement.initializer, '只支持一个迭代变量')
    const values: readonly GameTestValue[] = ts.isForOfStatement(statement)
      ? [...iterable.fields.values()]
      : [...iterable.fields.keys()].map(
          (name: string): GameTestValue => new GameTestScalar('BeString', name),
        )
    for (const value of values) {
      FloatScriptExecution.assignLoopVariable(declaration.value, value, frame)
      if (FloatScriptExecution.loopBreaks(statement.statement, frame)) return
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static executeSwitch(statement: ts.SwitchStatement, frame: ScriptFrame): void {
    const start: number = FloatScriptExecution.switchStart(statement, frame)
    if (start < 0) return
    try {
      const clauses: readonly ts.CaseOrDefaultClause[] = statement.caseBlock.clauses
      for (const clause of clauses.slice(start))
        FloatScriptExecution.executeStatements(clause.statements, frame)
    } catch (cause: unknown) {
      if (cause instanceof QuillKitException) {
        throw cause
      } else if (cause instanceof Error) {
        if (!(cause instanceof ExecutionSignal) || cause.kind !== ExecutionSignalKind.Break)
          throw cause
      } else {
        throw cause
      }
    }
  }

  /** @throws {QuillKitException} 计算 switch 或 case 表达式失败。 */
  private static switchStart(statement: ts.SwitchStatement, frame: ScriptFrame): number {
    const value: GameTestValue = FloatScriptExecution.value(statement.expression, frame)
    let start: number = -1
    let defaultIndex: number = -1
    for (const [index, clause] of statement.caseBlock.clauses.entries()) {
      if (ts.isDefaultClause(clause)) {
        defaultIndex = index
        continue
      }
      const caseValue: GameTestValue = FloatScriptExecution.value(clause.expression, frame)
      if (GameTestObjects.matches(value, caseValue)) {
        start = index
        break
      }
    }
    return start < 0 ? defaultIndex : start
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static assignLoopVariable(
    declaration: ts.VariableDeclaration,
    value: GameTestValue,
    frame: ScriptFrame,
  ): void {
    if (!ts.isIdentifier(declaration.name)) return frame.fail(declaration, '迭代变量需要标识符名称')
    const type: string = Option.getOrElse(
      Option.map(Option.fromUndefinedOr(declaration.type), (annotation: ts.TypeNode): string =>
        annotation.getText(),
      ),
      (): string => value.type,
    )
    FloatScriptExecution.bindLocal(
      declaration.name.text,
      type,
      value,
      declaration,
      '迭代变量声明与元素类型不一致',
      frame,
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static loopSignal(
    statement: ts.Statement,
    frame: ScriptFrame,
  ): Option.Option<ExecutionSignalKind> {
    try {
      FloatScriptExecution.executeStatement(statement, frame)
      return Option.none()
    } catch (cause: unknown) {
      if (cause instanceof QuillKitException) {
        throw cause
      } else if (cause instanceof Error) {
        if (!(cause instanceof ExecutionSignal)) throw cause
        if (cause.kind === ExecutionSignalKind.Return) throw cause
        return Option.some(cause.kind)
      } else {
        throw cause
      }
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static loopBreaks(statement: ts.Statement, frame: ScriptFrame): boolean {
    return Option.exists(
      FloatScriptExecution.loopSignal(statement, frame),
      (kind: ExecutionSignalKind): boolean => kind === ExecutionSignalKind.Break,
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static statementCall(call: ts.CallExpression, frame: ScriptFrame): void {
    try {
      FloatScriptExecution.call(call, frame)
    } catch (cause: unknown) {
      if (cause instanceof UnsupportedGameTestCall) {
        if (frame.strict || cause.node !== call) throw cause
        frame.skipped.push(cause.details, ...cause.blocked)
      } else if (cause instanceof QuillKitException) {
        throw cause
      } else {
        throw cause
      }
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static returnValue(node: ts.Node, frame: ScriptFrame): Option.Option<GameTestValue> {
    if (!ts.isReturnStatement(node)) return Option.none()
    return Option.map(
      Option.fromUndefinedOr(node.expression),
      /**
       * @anchor game-test-float-execution
       * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
       * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
       * @throws {QuillKitException} 受检失败向上传播。
       */
      (expression: ts.Expression): GameTestValue => FloatScriptExecution.value(expression, frame),
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {import('../format/ts_text/TsSyntax.ts').TsSyntaxFailure} TS 视图语法无效。
   * @throws {Failure<"game-test-method", { relativePath: string; }>} 零件视图中未找到唯一的脚本方法。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static findScript(
    file: ts.SourceFile,
    relativePath: string,
    method: string,
  ): ScriptTarget {
    const matches: ScriptTarget[] = []
    for (const declaration of TsSyntax.namespace(file).block.statements) {
      if (!ts.isClassDeclaration(declaration)) continue
      const methods: ReadonlyMap<string, TsScriptDeclaration> = TsSyntax.scriptDeclarations(
        declaration,
        file,
      )
      const entry: Option.Option<TsScriptDeclaration> = Option.fromUndefinedOr(methods.get(method))
      if (Option.isSome(entry)) matches.push({ owner: declaration, methods, ...entry.value })
    }
    if (matches.length !== 1)
      throw new Failure('game-test-method', '零件视图中未找到唯一的脚本方法: ' + method, {
        relativePath,
      })
    return EffectArray.getUnsafe(matches, 0)
  }

  private static bindInputs(
    script: ScriptTarget,
    signature: TsViewMethod,
    inputs: readonly number[],
    expected: Option.Option<number>,
    fail: (node: ts.Node, message: string) => never,
  ): Map<string, GameTestValue> {
    const returnType: string = signature.asynchronous
      ? EffectArray.getUnsafe(signature.type.arguments, 0).name
      : signature.type.name
    if (
      returnType !== (Option.isSome(expected) ? 'BeFloat' : 'void') ||
      signature.parameters.length !== inputs.length
    )
      return fail(script.node, '脚本返回类型必须与断言一致，参数与输入必须一一对应')

    const locals: Map<string, GameTestValue> = new Map()
    for (const [index, parameter] of signature.parameters.entries()) {
      if (parameter.type.name !== 'BeFloat') return fail(script.node, '首版只支持 Float 参数')
      const input: number = EffectArray.getUnsafe(inputs, index)
      locals.set(parameter.name, FloatScriptExecution.float(input, script.node, fail))
    }
    return locals
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static assign(statement: ts.Statement, frame: ScriptFrame): void {
    if (ts.isVariableStatement(statement)) {
      FloatScriptExecution.assignDeclarations(statement.declarationList, frame)
      return
    }
    if (ts.isExpressionStatement(statement) && ts.isBinaryExpression(statement.expression)) {
      const { left, operatorToken, right }: ts.BinaryExpression = statement.expression
      if (operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        FloatScriptExecution.writeValue(left, FloatScriptExecution.value(right, frame), frame)
        return
      }
    }
    return frame.fail(statement, '首版不支持语句: ' + statement.getText())
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static assignDeclarations(
    declarations: ts.VariableDeclarationList,
    frame: ScriptFrame,
  ): void {
    for (const declaration of declarations.declarations) {
      if (!ts.isIdentifier(declaration.name))
        return frame.fail(declaration, '局部变量需要标识符名称')
      const type: string = Option.getOrElse(Option.fromUndefinedOr(declaration.type), (): never =>
        frame.fail(declaration, '局部变量需要显式类型'),
      ).getText()
      const value: GameTestValue = Option.match(Option.fromUndefinedOr(declaration.initializer), {
        /**
         * @anchor game-test-float-execution
         * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
         * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
         * @throws {QuillKitException} 受检失败向上传播。
         */
        onSome: (initializer: ts.Expression): GameTestValue =>
          FloatScriptExecution.value(initializer, frame),
        onNone: (): GameTestValue => GameTestValues.defaultValue(type),
      })
      FloatScriptExecution.bindLocal(
        declaration.name.text,
        type,
        value,
        declaration,
        '局部变量声明与赋值类型不一致',
        frame,
      )
    }
  }

  private static bindLocal(
    name: string,
    type: string,
    value: GameTestValue,
    node: ts.Node,
    message: string,
    frame: ScriptFrame,
  ): void {
    if (!GameTestValues.compatibleType(type, value.type)) return frame.fail(node, message)
    frame.localTypes.set(name, type)
    frame.locals.set(name, GameTestValues.copyValue(value))
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static writeValue(target: ts.Expression, value: GameTestValue, frame: ScriptFrame): void {
    const global: Option.Option<string> = FloatScriptExecution.globalName(target)
    if (Option.isSome(global) && frame.globals.assign(global.value, value)) return
    if (
      ts.isIdentifier(target) &&
      Option.exists(
        Option.fromUndefinedOr(frame.localTypes.get(target.text)),
        (type: string): boolean => GameTestValues.compatibleType(type, value.type),
      )
    ) {
      frame.locals.set(target.text, GameTestValues.copyValue(value))
      return
    }
    if (ts.isPropertyAccessExpression(target)) {
      const owner: GameTestValue = FloatScriptExecution.value(target.expression, frame)
      if (owner instanceof GameTestObject) {
        const existing: Option.Option<GameTestValue> = Option.fromUndefinedOr(
          owner.fields.get(target.name.text),
        )
        if (
          Option.isSome(existing) &&
          !GameTestValues.compatibleType(existing.value.type, value.type)
        )
          return frame.fail(target, '成员赋值类型不一致: ' + target.getText())
        owner.fields.set(target.name.text, GameTestValues.copyValue(value))
        return
      }
    }
    return frame.fail(target, '变量赋值目标未声明或类型不一致: ' + target.getText())
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-syntax", { relativePath: string; line: number; }>} TS 源码存在语法诊断。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  public static parseSource(relativePath: string, text: string): ts.SourceFile {
    const file: ts.SourceFile = TsSyntax.syntax(text, relativePath)
    const syntaxError: Option.Option<ts.Diagnostic> = EffectArray.head(
      TypeScriptSyntax.diagnostics(file),
    )
    if (Option.isSome(syntaxError)) {
      const start: Option.Option<number> = Option.fromUndefinedOr(syntaxError.value.start)
      throw new Failure(
        'game-test-syntax',
        ts.flattenDiagnosticMessageText(syntaxError.value.messageText, '\n'),
        {
          relativePath,
          ...(Option.isSome(start)
            ? { line: file.getLineAndCharacterOfPosition(start.value).line + 1 }
            : {}),
        },
      )
    }
    return file
  }

  private static float(
    value: number,
    expression: ts.Node,
    fail: (node: ts.Node, message: string) => never,
  ): GameTestValue {
    const float: number = Math.fround(value)
    if (!Number.isFinite(float)) return fail(expression, '需要有限的 Float 值')
    return new GameTestScalar('BeFloat', String(float))
  }

  private static globalName(expression: ts.Expression): Option.Option<string> {
    if (
      !ts.isPropertyAccessExpression(expression) ||
      !ts.isPropertyAccessExpression(expression.expression) ||
      expression.expression.name.text !== TsGeneratedMember.globals ||
      expression.expression.expression.kind !== ts.SyntaxKind.ThisKeyword
    )
      return Option.none()
    return Option.some(expression.name.text)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static value(expression: ts.Expression, frame: ScriptFrame): GameTestValue {
    if (ts.isIdentifier(expression)) {
      const value: Option.Option<GameTestValue> = Option.fromUndefinedOr(
        frame.locals.get(expression.text),
      )
      return Option.isNone(value)
        ? frame.fail(expression, '未知局部变量: ' + expression.text)
        : value.value
    }
    const global: Option.Option<string> = FloatScriptExecution.globalName(expression)
    if (Option.isSome(global))
      return Option.getOrElse(frame.globals.read(global.value), (): GameTestValue =>
        frame.fail(expression, '未知全局变量: ' + global.value),
      )
    const primitive: Option.Option<GameTestValue> = FloatScriptExecution.primitiveValue(
      expression,
      frame,
    )
    if (Option.isSome(primitive)) return primitive.value
    if (ts.isVoidExpression(expression)) {
      FloatScriptExecution.value(expression.expression, frame)
      return GameTestValues.voidValue
    }
    if (ts.isPrefixUnaryExpression(expression))
      return FloatScriptExecution.prefix(expression, frame)
    if (ts.isPostfixUnaryExpression(expression))
      return FloatScriptExecution.postfix(expression, frame)
    if (ts.isBinaryExpression(expression)) return FloatScriptExecution.binary(expression, frame)
    if (ts.isConditionalExpression(expression))
      return FloatScriptExecution.condition(expression.condition, frame)
        ? FloatScriptExecution.value(expression.whenTrue, frame)
        : FloatScriptExecution.value(expression.whenFalse, frame)
    const structured: Option.Option<GameTestValue> = FloatScriptExecution.structuredValue(
      expression,
      frame,
    )
    if (Option.isSome(structured)) return structured.value
    if (ts.isNewExpression(expression)) return FloatScriptExecution.constant(expression, frame)
    if (ts.isCallExpression(expression)) return FloatScriptExecution.call(expression, frame)
    return frame.fail(expression, '首版不支持表达式: ' + expression.getText())
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static primitiveValue(
    expression: ts.Expression,
    frame: ScriptFrame,
  ): Option.Option<GameTestValue> {
    if (
      ts.isNumericLiteral(expression) ||
      ts.isBigIntLiteral(expression) ||
      ts.isStringLiteral(expression) ||
      expression.kind === ts.SyntaxKind.TrueKeyword ||
      expression.kind === ts.SyntaxKind.FalseKeyword
    )
      return Option.some(
        Option.getOrElse(GameTestValues.inferred(expression), (): never =>
          frame.fail(expression, '字面量无法转换为 SDK 值'),
        ),
      )
    if (expression.kind === ts.SyntaxKind.NullKeyword)
      return Option.some(GameTestValues.defaultValue('BeAny'))
    if (
      ts.isParenthesizedExpression(expression) ||
      ts.isAwaitExpression(expression) ||
      ts.isAsExpression(expression)
    )
      return Option.some(FloatScriptExecution.value(expression.expression, frame))
    return Option.none()
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static structuredValue(
    expression: ts.Expression,
    frame: ScriptFrame,
  ): Option.Option<GameTestValue> {
    if (ts.isArrayLiteralExpression(expression))
      return Option.some(FloatScriptExecution.objectLiteral('BeList', expression, frame))
    if (ts.isObjectLiteralExpression(expression))
      return Option.some(FloatScriptExecution.objectLiteral('BeDict', expression, frame))
    if (!ts.isPropertyAccessExpression(expression)) return Option.none()
    const owner: GameTestValue = FloatScriptExecution.value(expression.expression, frame)
    if (!(owner instanceof GameTestObject))
      return Option.some(frame.fail(expression, '值没有可读取的成员: ' + expression.getText()))
    return Option.some(
      Option.getOrElse(Option.fromUndefinedOr(owner.fields.get(expression.name.text)), (): never =>
        frame.fail(expression, '未知对象成员: ' + expression.name.text),
      ),
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static objectLiteral(
    type: string,
    expression: ts.Expression,
    frame: ScriptFrame,
  ): GameTestValue {
    return Option.getOrElse(new GameTestObjects().literal(type, expression), (): never =>
      frame.fail(expression, '对象字面量无法转换为 ' + type),
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static condition(expression: ts.Expression, frame: ScriptFrame): boolean {
    const value: GameTestValue = FloatScriptExecution.value(expression, frame)
    if (!(value instanceof GameTestScalar) || value.type !== 'BeBool')
      return frame.fail(expression, '条件表达式需要 BeBool')
    return value.data === 'true'
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static prefix(expression: ts.PrefixUnaryExpression, frame: ScriptFrame): GameTestValue {
    if (expression.operator === ts.SyntaxKind.ExclamationToken) {
      const value: GameTestValue = FloatScriptExecution.value(expression.operand, frame)
      if (!(value instanceof GameTestScalar) || value.type !== 'BeBool')
        return frame.fail(expression, '逻辑非需要 BeBool')
      return new GameTestScalar('BeBool', value.data === 'true' ? 'false' : 'true')
    }
    if (
      expression.operator === ts.SyntaxKind.PlusPlusToken ||
      expression.operator === ts.SyntaxKind.MinusMinusToken
    ) {
      return FloatScriptExecution.updateNumeric(expression.operand, expression.operator, frame)
    }
    if (
      expression.operator === ts.SyntaxKind.PlusToken ||
      expression.operator === ts.SyntaxKind.MinusToken
    ) {
      const value: GameTestValue = FloatScriptExecution.value(expression.operand, frame)
      return FloatScriptExecution.numericUnary(value, expression.operator, expression, frame)
    }
    return frame.fail(expression, '不支持的一元表达式: ' + expression.getText())
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static postfix(expression: ts.PostfixUnaryExpression, frame: ScriptFrame): GameTestValue {
    const value: GameTestValue = FloatScriptExecution.value(expression.operand, frame)
    const updated: GameTestValue = FloatScriptExecution.updateNumeric(
      expression.operand,
      expression.operator,
      frame,
    )
    return GameTestValues.copyValue(value.type === updated.type ? value : updated)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static updateNumeric(
    target: ts.Expression,
    operator: ts.SyntaxKind,
    frame: ScriptFrame,
  ): GameTestValue {
    const value: GameTestValue = FloatScriptExecution.value(target, frame)
    const one: GameTestValue =
      value.type === 'BeLong'
        ? new GameTestScalar('BeLong', '1')
        : new GameTestScalar('BeFloat', '1')
    const result: GameTestValue = FloatScriptExecution.numericBinary(
      value,
      one,
      operator === ts.SyntaxKind.PlusPlusToken ? ts.SyntaxKind.PlusToken : ts.SyntaxKind.MinusToken,
      target,
      frame,
    )
    FloatScriptExecution.writeValue(target, result, frame)
    return result
  }

  private static numericUnary(
    value: GameTestValue,
    operator: ts.SyntaxKind,
    node: ts.Node,
    frame: ScriptFrame,
  ): GameTestValue {
    if (!(value instanceof GameTestScalar) || !['BeFloat', 'BeLong'].includes(value.type))
      return frame.fail(node, '数值一元运算需要 BeFloat 或 BeLong')
    if (operator === ts.SyntaxKind.PlusToken) return value.copy()
    if (value.type === 'BeLong') return new GameTestScalar('BeLong', String(-BigInt(value.data)))
    return new GameTestScalar('BeFloat', String(Math.fround(-Number(value.data))))
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static binary(expression: ts.BinaryExpression, frame: ScriptFrame): GameTestValue {
    if (expression.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const value: GameTestValue = FloatScriptExecution.value(expression.right, frame)
      FloatScriptExecution.writeValue(expression.left, value, frame)
      return value
    }
    const compound: Option.Option<ts.SyntaxKind> = FloatScriptExecution.compoundOperator(
      expression.operatorToken.kind,
    )
    if (Option.isSome(compound)) {
      const left: GameTestValue = FloatScriptExecution.value(expression.left, frame)
      const right: GameTestValue = FloatScriptExecution.value(expression.right, frame)
      const result: GameTestValue = FloatScriptExecution.numericBinary(
        left,
        right,
        compound.value,
        expression,
        frame,
      )
      FloatScriptExecution.writeValue(expression.left, result, frame)
      return result
    }
    if (expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      const left: boolean = FloatScriptExecution.condition(expression.left, frame)
      if (!left) return new GameTestScalar('BeBool', 'false')
      return new GameTestScalar(
        'BeBool',
        FloatScriptExecution.condition(expression.right, frame) ? 'true' : 'false',
      )
    }
    if (expression.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
      const left: boolean = FloatScriptExecution.condition(expression.left, frame)
      if (left) return new GameTestScalar('BeBool', 'true')
      return new GameTestScalar(
        'BeBool',
        FloatScriptExecution.condition(expression.right, frame) ? 'true' : 'false',
      )
    }
    const left: GameTestValue = FloatScriptExecution.value(expression.left, frame)
    const right: GameTestValue = FloatScriptExecution.value(expression.right, frame)
    return FloatScriptExecution.numericBinary(
      left,
      right,
      expression.operatorToken.kind,
      expression,
      frame,
    )
  }

  private static compoundOperator(operator: ts.SyntaxKind): Option.Option<ts.SyntaxKind> {
    if (operator === ts.SyntaxKind.PlusEqualsToken) return Option.some(ts.SyntaxKind.PlusToken)
    if (operator === ts.SyntaxKind.MinusEqualsToken) return Option.some(ts.SyntaxKind.MinusToken)
    if (operator === ts.SyntaxKind.AsteriskEqualsToken)
      return Option.some(ts.SyntaxKind.AsteriskToken)
    if (operator === ts.SyntaxKind.SlashEqualsToken) return Option.some(ts.SyntaxKind.SlashToken)
    return Option.none()
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static numericBinary(
    left: GameTestValue,
    right: GameTestValue,
    operator: ts.SyntaxKind,
    node: ts.Node,
    frame: ScriptFrame,
  ): GameTestValue {
    if (
      !(left instanceof GameTestScalar) ||
      !(right instanceof GameTestScalar) ||
      !FloatScriptExecution.numericTypes.has(left.type) ||
      !FloatScriptExecution.numericTypes.has(right.type)
    )
      return frame.fail(node, '二元运算需要受支持的标量值')
    if (left.type === 'BeString' || right.type === 'BeString')
      return FloatScriptExecution.stringBinary(left, right, operator, node, frame)
    const arithmetic: Option.Option<GameTestValue> =
      left.type === 'BeLong' && right.type === 'BeLong'
        ? FloatScriptExecution.longArithmetic(left, right, operator)
        : FloatScriptExecution.floatArithmetic(left, right, operator, node, frame)
    return Option.getOrElse(
      arithmetic,
      /**
       * @anchor game-test-float-execution
       * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
       * @throws {QuillKitException} 受检失败向上传播。
       */
      (): GameTestValue => FloatScriptExecution.compareNumbers(left, right, operator, node, frame),
    )
  }

  private static readonly numericTypes: ReadonlySet<string> = new Set([
    'BeFloat',
    'BeLong',
    'BeString',
  ])

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static stringBinary(
    left: GameTestScalar,
    right: GameTestScalar,
    operator: ts.SyntaxKind,
    node: ts.Node,
    frame: ScriptFrame,
  ): GameTestValue {
    if (
      operator === ts.SyntaxKind.PlusToken &&
      left.type === 'BeString' &&
      right.type === 'BeString'
    )
      return new GameTestScalar('BeString', left.data + right.data)
    const same: boolean = left.data === right.data
    if (
      operator === ts.SyntaxKind.EqualsEqualsToken ||
      operator === ts.SyntaxKind.EqualsEqualsEqualsToken
    )
      return new GameTestScalar('BeBool', same ? 'true' : 'false')
    if (
      operator === ts.SyntaxKind.ExclamationEqualsToken ||
      operator === ts.SyntaxKind.ExclamationEqualsEqualsToken
    )
      return new GameTestScalar('BeBool', same ? 'false' : 'true')
    return frame.fail(node, '字符串只支持相等比较')
  }

  private static longArithmetic(
    left: GameTestScalar,
    right: GameTestScalar,
    operator: ts.SyntaxKind,
  ): Option.Option<GameTestValue> {
    const leftValue: bigint = BigInt(left.data)
    const rightValue: bigint = BigInt(right.data)
    if (operator === ts.SyntaxKind.PlusToken)
      return Option.some(
        new GameTestScalar('BeLong', String(BigInt.asIntN(64, leftValue + rightValue))),
      )
    if (operator === ts.SyntaxKind.MinusToken)
      return Option.some(
        new GameTestScalar('BeLong', String(BigInt.asIntN(64, leftValue - rightValue))),
      )
    return Option.none()
  }

  private static floatArithmetic(
    left: GameTestScalar,
    right: GameTestScalar,
    operator: ts.SyntaxKind,
    node: ts.Node,
    frame: ScriptFrame,
  ): Option.Option<GameTestValue> {
    const leftValue: number = Number(left.data)
    const rightValue: number = Number(right.data)
    if (operator === ts.SyntaxKind.PlusToken)
      return Option.some(new GameTestScalar('BeFloat', String(Math.fround(leftValue + rightValue))))
    if (operator === ts.SyntaxKind.MinusToken)
      return Option.some(new GameTestScalar('BeFloat', String(Math.fround(leftValue - rightValue))))
    if (operator === ts.SyntaxKind.AsteriskToken)
      return Option.some(new GameTestScalar('BeFloat', String(Math.fround(leftValue * rightValue))))
    if (operator !== ts.SyntaxKind.SlashToken) return Option.none()
    if (rightValue === 0) return Option.some(frame.fail(node, 'Float 除数不能为零'))
    return Option.some(new GameTestScalar('BeFloat', String(Math.fround(leftValue / rightValue))))
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static compareNumbers(
    left: GameTestScalar,
    right: GameTestScalar,
    operator: ts.SyntaxKind,
    node: ts.Node,
    frame: ScriptFrame,
  ): GameTestValue {
    const order: NumericOrder = FloatScriptExecution.numericOrder(left, right)
    const result: Option.Option<boolean> = FloatScriptExecution.comparison(operator, order)
    if (Option.isNone(result)) return frame.fail(node, '不支持的二元运算: ' + node.getText())
    return new GameTestScalar('BeBool', result.value ? 'true' : 'false')
  }

  private static numericOrder(left: GameTestScalar, right: GameTestScalar): NumericOrder {
    if (left.type === 'BeLong' && right.type === 'BeLong') {
      const leftValue: bigint = BigInt(left.data)
      const rightValue: bigint = BigInt(right.data)
      if (leftValue < rightValue) return NumericOrder.Less
      if (leftValue > rightValue) return NumericOrder.Greater
      return NumericOrder.Equal
    }
    const leftValue: number = Number(left.data)
    const rightValue: number = Number(right.data)
    if (leftValue < rightValue) return NumericOrder.Less
    if (leftValue > rightValue) return NumericOrder.Greater
    return NumericOrder.Equal
  }

  private static comparison(operator: ts.SyntaxKind, order: NumericOrder): Option.Option<boolean> {
    if (
      operator === ts.SyntaxKind.EqualsEqualsToken ||
      operator === ts.SyntaxKind.EqualsEqualsEqualsToken
    )
      return Option.some(order === NumericOrder.Equal)
    if (
      operator === ts.SyntaxKind.ExclamationEqualsToken ||
      operator === ts.SyntaxKind.ExclamationEqualsEqualsToken
    )
      return Option.some(order !== NumericOrder.Equal)
    if (operator === ts.SyntaxKind.LessThanToken) return Option.some(order === NumericOrder.Less)
    if (operator === ts.SyntaxKind.LessThanEqualsToken)
      return Option.some(order !== NumericOrder.Greater)
    if (operator === ts.SyntaxKind.GreaterThanToken)
      return Option.some(order === NumericOrder.Greater)
    if (operator === ts.SyntaxKind.GreaterThanEqualsToken)
      return Option.some(order !== NumericOrder.Less)
    return Option.none()
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   * @fallback TypeScript 允许无括号 new，语法树省略参数列表时按无实参处理。
   */
  private static constant(expression: ts.NewExpression, frame: ScriptFrame): GameTestValue {
    const target: ts.Expression = expression.expression
    if (
      !ts.isPropertyAccessExpression(target) ||
      !ts.isIdentifier(target.expression) ||
      target.name.text !== 'Const'
    )
      return frame.fail(expression, '未支持的常量: ' + expression.getText())
    const type: string = target.expression.text
    const args: readonly ts.Expression[] = Option.getOrElse(
      Option.fromUndefinedOr(expression.arguments),
      (): readonly ts.Expression[] => [],
    )
    if (type === 'BeColor')
      return Option.match(GameTestValues.colorBytes(args), {
        onSome: (payload: string): GameTestValue => new GameTestScalar(type, payload),
        onNone: (): GameTestValue => frame.fail(expression, 'Color 常量需要四个 RGBA 整数通道'),
      })
    if (args.length === 0 && ['BeAny', 'BeBytes', 'BeDatetime', 'BeCurve'].includes(type))
      return GameTestValues.defaultValue(type)
    if (args.length !== 1) return frame.fail(expression, '未支持的常量: ' + expression.getText())
    const literal: ts.Expression = EffectArray.getUnsafe(args, 0)
    if (type === 'BeVector3') return FloatScriptExecution.vectorConstant(literal, frame)
    if (type === 'BeCurve')
      return Option.getOrElse(GameTestValues.curveValue(literal), (): never =>
        frame.fail(literal, 'Curve 常量需要控制点数组'),
      )
    return Option.getOrElse(GameTestValues.scalarValue(type, literal), (): GameTestValue =>
      frame.fail(expression, '未支持的常量或值与类型不一致: ' + target.getText()),
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static vectorConstant(literal: ts.Expression, frame: ScriptFrame): GameTestVector3 {
    if (!ts.isStringLiteral(literal)) return frame.fail(literal, 'Vector3 常量需要三个数值分量')
    const values: number[] = literal.text.split(',').map(Number)
    if (values.length !== 3 || !values.every(Number.isFinite))
      return frame.fail(literal, 'Vector3 常量需要三个数值分量')
    return new GameTestVector3(values.map(Math.fround))
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static call(expression: ts.CallExpression, frame: ScriptFrame): GameTestValue {
    const target: ts.Expression = expression.expression
    if (!ts.isPropertyAccessExpression(target))
      return FloatScriptExecution.unsupported(expression, frame)
    if (ts.isCallExpression(target.expression)) {
      const selector: ts.CallExpression = target.expression
      const owner: ts.Expression = selector.expression
      const [subject]: readonly ts.Expression[] = selector.arguments
      if (
        ts.isPropertyAccessExpression(owner) &&
        ts.isIdentifier(owner.expression) &&
        owner.expression.text === 'Act' &&
        owner.name.text === 'self' &&
        selector.arguments.length === 1 &&
        subject?.kind === ts.SyntaxKind.ThisKeyword &&
        selector.typeArguments?.[0]?.getText() === frame.script.owner.name?.text
      )
        return FloatScriptExecution.localCall(expression, target.name.text, frame)
      return FloatScriptExecution.memberCall(expression, target, frame)
    }
    const path: Option.Option<readonly string[]> = FloatScriptExecution.globalPath(target)
    if (Option.isSome(path))
      return FloatScriptExecution.registeredCall(
        expression,
        CallKind.Function,
        'G.' + path.value.join('.'),
        GameTestValues.voidValue,
        frame,
      )
    return FloatScriptExecution.memberCall(expression, target, frame)
  }

  private static globalPath(target: ts.PropertyAccessExpression): Option.Option<readonly string[]> {
    const path: string[] = []
    let namespace: ts.Expression = target
    while (ts.isPropertyAccessExpression(namespace)) {
      path.unshift(namespace.name.text)
      namespace = namespace.expression
    }
    return ts.isIdentifier(namespace) && namespace.text === 'G' ? Option.some(path) : Option.none()
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static localCall(
    expression: ts.CallExpression,
    name: string,
    frame: ScriptFrame,
    arguments_: readonly GameTestValue[] = expression.arguments.map(
      /**
       * @anchor game-test-float-execution
       * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
       * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
       * @throws {QuillKitException} 受检失败向上传播。
       */
      (argument: ts.Expression): GameTestValue => FloatScriptExecution.value(argument, frame),
    ),
  ): GameTestValue {
    const { owner, methods }: ScriptTarget = frame.script
    const script: Option.Option<TsScriptDeclaration> = Option.fromUndefinedOr(methods.get(name))
    if (Option.isNone(script)) return FloatScriptExecution.unsupported(expression, frame)
    const target: ScriptTarget = { owner, methods, ...script.value }
    const { signature }: ScriptTarget = target
    if (signature.asynchronous && !FloatScriptExecution.hasSimulatedAwaits(target.body))
      return FloatScriptExecution.skipAsync(
        expression,
        expression.expression.getText(),
        target,
        frame.stack,
        frame.strict,
      )
    if (frame.stack.includes(name))
      return frame.fail(expression, '离线测试检测到循环调用: ' + [...frame.stack, name].join(' → '))
    if (signature.parameters.length !== arguments_.length)
      return frame.fail(expression, '脚本调用参数数量不匹配: ' + name)
    const locals: Map<string, GameTestValue> = new Map()
    for (const [index, parameter] of signature.parameters.entries()) {
      const value: GameTestValue = EffectArray.getUnsafe(arguments_, index)
      if (!GameTestValues.compatibleType(parameter.type.name, value.type))
        return frame.fail(expression, '脚本调用参数需要 ' + parameter.type.name)
      locals.set(parameter.name, GameTestValues.copyValue(value))
    }
    const nested: ScriptFrame = {
      ...frame,
      locals,
      localTypes: new Map(
        signature.parameters.map((parameter: TsViewMethodParameter): [string, string] => [
          parameter.name,
          parameter.type.name,
        ]),
      ),
      script: target,
      stack: [...frame.stack, name],
    }
    const returned: ts.Node = FloatScriptExecution.execute(nested)
    const value: GameTestValue = Option.getOrElse(
      FloatScriptExecution.returnValue(returned, nested),
      (): GameTestValue => GameTestValues.voidValue,
    )
    if (!GameTestValues.compatibleType(signature.type.name, value.type))
      return frame.fail(returned, '脚本调用返回值需要 ' + signature.type.name)
    return GameTestValues.copyValue(value)
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static unsupported(
    node: ts.CallExpression,
    context: Pick<ScriptFrame, 'stack'>,
    boundary: string = '',
  ): never {
    throw new UnsupportedGameTestCall(
      node,
      {
        ...FloatScriptExecution.callLocation(node, node.expression.getText(), context.stack),
        asyncKind: SkippedAsyncKind.Sync,
      },
      boundary,
      [],
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static skipAsync(
    node: ts.Node,
    call: string,
    script: ScriptTarget,
    stack: readonly string[],
    strict: boolean,
  ): never {
    const blocked: GameTestSkippedCall[] = []
    if (!strict) {
      const bodyStack: readonly string[] = [...stack, script.node.name.getText()]
      const visit: (child: ts.Node) => void = (child: ts.Node): void => {
        if (ts.isAwaitExpression(child) && ts.isCallExpression(child.expression)) {
          const call: ts.CallExpression = child.expression
          blocked.push({
            ...FloatScriptExecution.callLocation(call, call.expression.getText(), bodyStack),
            asyncKind: FloatScriptExecution.awaitKind(call.expression, script.methods),
          })
        }
        ts.forEachChild(child, visit)
      }
      visit(script.body)
    }
    throw new UnsupportedGameTestCall(
      node,
      {
        ...FloatScriptExecution.callLocation(node, call, stack),
        asyncKind: SkippedAsyncKind.Custom,
      },
      FloatScriptExecution.asynchronousBoundary,
      blocked,
    )
  }

  private static hasSimulatedAwaits(body: ts.Block): boolean {
    let simulated: number = 0
    let other: number = 0
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isAwaitExpression(node)) {
        const call: ts.Expression = node.expression
        const path: Option.Option<readonly string[]> =
          ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression)
            ? FloatScriptExecution.globalPath(call.expression)
            : Option.none()
        // Registry 的过滤调用通过响应夹具即时完成，delay 和其他跨帧调用仍走异步边界。
        if (
          Option.exists(
            path,
            (members: readonly string[]): boolean => members.join('.') === 'string.dirtyReplace',
          )
        )
          simulated += 1
        else other += 1
      }
      ts.forEachChild(node, visit)
    }
    visit(body)
    return simulated > 0 && other === 0
  }

  private static awaitKind(
    target: ts.Expression,
    localMethods: ReadonlyMap<string, TsScriptDeclaration>,
  ): SkippedAsyncKind {
    if (ts.isIdentifier(target) && target.text === 'delay') return SkippedAsyncKind.Delay
    if (!ts.isPropertyAccessExpression(target) || !ts.isCallExpression(target.expression))
      return SkippedAsyncKind.Sdk
    const selector: ts.Expression = target.expression.expression
    if (
      !ts.isPropertyAccessExpression(selector) ||
      !ts.isIdentifier(selector.expression) ||
      selector.expression.text !== 'Act'
    )
      return SkippedAsyncKind.Sdk
    if (selector.name.text !== 'self') return SkippedAsyncKind.ExternalAct
    return localMethods.has(target.name.text) ? SkippedAsyncKind.Custom : SkippedAsyncKind.Sdk
  }

  private static callLocation(
    node: ts.Node,
    call: string,
    stack: readonly string[],
  ): Omit<GameTestSkippedCall, 'asyncKind'> {
    const file: ts.SourceFile = node.getSourceFile()
    return {
      call,
      relativePath: file.fileName,
      line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
      stack,
    }
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static memberCall(
    expression: ts.CallExpression,
    target: ts.PropertyAccessExpression,
    frame: ScriptFrame,
  ): GameTestValue {
    const value: GameTestValue = FloatScriptExecution.value(target.expression, frame)
    return FloatScriptExecution.registeredCall(
      expression,
      CallKind.VariableFunction,
      target.name.text,
      value,
      frame,
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
   * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
   * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
   * @throws {QuillKitException} 受检失败向上传播。
   */
  private static registeredCall(
    expression: ts.CallExpression,
    kind: CallKind,
    name: string,
    receiver: GameTestValue,
    frame: ScriptFrame,
  ): GameTestValue {
    const owner: Option.Option<string> =
      kind === CallKind.VariableFunction ? Option.some(receiver.type.slice(2)) : Option.none()
    const types: VarTypeName[] = []
    const typeArguments: Option.Option<readonly ts.TypeNode[]> = Option.fromUndefinedOr(
      expression.typeArguments,
    )
    for (const node of Option.toArray(typeArguments).flat()) {
      const literal: string =
        ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)
          ? node.literal.text
          : node.getText()
      const parsed: ReturnType<typeof BescriptTypes.varType.safeParse> =
        BescriptTypes.varType.safeParse(literal.startsWith('Be') ? literal.slice(2) : literal)
      if (!parsed.success) return FloatScriptExecution.unsupported(expression, frame)
      types.push(parsed.data)
    }
    const method: Option.Option<PlatformMethod> = frame.compression.reverse(
      kind,
      owner,
      name,
      types,
      expression.arguments.length,
    )
    if (Option.isNone(method)) return FloatScriptExecution.unsupported(expression, frame)
    const entry: ReturnType<typeof SdkMockRegistry.entry> = SdkMockRegistry.entry(
      method.value,
      Option.none(),
    )
    if (Option.isNone(entry.operation)) return FloatScriptExecution.unsupported(expression, frame)
    const call: GameTestMemberCall = FloatScriptExecution.sdkCall(
      expression,
      TsViewNames.decode(method.value.tsName),
      frame,
    )
    return Option.getOrElse(
      entry.operation.value(call, receiver),
      /**
       * @anchor game-test-float-execution
       * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
       * @throws {QuillKitException} 受检失败向上传播。
       */
      (): GameTestValue => FloatScriptExecution.unsupported(expression, frame),
    )
  }

  private static sdkCall(
    expression: ts.CallExpression,
    name: string,
    frame: ScriptFrame,
  ): GameTestMemberCall {
    return {
      name,
      arguments: expression.arguments.map(
        /**
         * @anchor game-test-float-execution
         * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
         * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
         * @throws {QuillKitException} 受检失败向上传播。
         */
        (argument: ts.Expression): GameTestValue => FloatScriptExecution.value(argument, frame),
      ),
      returnType: Option.map(
        Option.fromUndefinedOr(expression.typeArguments?.at(0)),
        (type: ts.TypeNode): string => type.getText(),
      ),
      fail(message: string): never {
        return frame.fail(expression, message)
      },
      /**
       * @anchor game-test-float-execution
       * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
       * @throws {QuillKitException} 受检失败向上传播。
       */
      unsupported(message: string): never {
        return FloatScriptExecution.unsupported(expression, frame, '（' + message + '）')
      },
      readFile(name: string): GameTestBytes {
        return Option.getOrElse(frame.globals.files.read(name), (): never =>
          frame.fail(expression, '模拟文件不存在: ' + name),
        )
      },
      files: frame.globals.files,
      platform: frame.globals.platform,
      /**
       * @anchor game-test-float-execution
       * @throws {UnsupportedGameTestCall} 离线测试不完全支持此调用。
       * @throws {Failure<"game-test-float", { relativePath: string; line: number; }>} 脚本执行失败。
       * @throws {QuillKitException} 受检失败向上传播。
       */
      invoke(name: string, arguments_: readonly GameTestValue[]): GameTestValue {
        return FloatScriptExecution.localCall(expression, name, frame, arguments_)
      },
    }
  }
}
