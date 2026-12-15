import {
  FloatScriptExecution,
  type FloatScriptResult,
  type GameTestSkippedCall,
} from '../../../script/language/execution/FloatScriptExecution.ts'
import type { GameTestGlobalInput } from '../../../script/language/execution/GameTestGlobals.ts'
import {
  GameTestValues,
  type GameTestGlobalAssertion,
} from '../../../script/language/execution/GameTestValue.ts'
import { Option } from 'effect'
import ts from 'typescript'
import { z } from 'zod'
import { Failure } from '../../../foundation/failures/Failure.ts'
import type { ProjectViewsPort } from '../../delivery/presentation/views/ProjectViews.ts'
import type { DiagnosticsPort } from '../../delivery/inspection/diagnostics/Diagnostics.ts'

interface FloatTestDeclaration {
  readonly viewRelativePath: string
  readonly method: string
  readonly inputs: readonly number[]
  readonly expected: Option.Option<number>
  readonly globals: GameTestGlobalInput
  readonly strict: boolean
  readonly line: number
}

export interface GameScriptTestResult {
  readonly passed: boolean
  readonly test_path: string
  readonly test_line: number
  readonly view_path: string
  readonly view_line: number
  readonly method: string
  readonly expected: Option.Option<number>
  readonly actual: Option.Option<number>
  readonly globals: readonly GameTestGlobalAssertion[]
  readonly files: FloatScriptResult['files']
  readonly file_writes: FloatScriptResult['file_writes']
  readonly skipped: readonly GameTestSkippedCall[]
}

export interface GameTestFileAssertion {
  readonly name: string
  readonly expected: string
  readonly actual: string
  readonly passed: boolean
}

export interface GameTestFileWrite {
  readonly name: string
  readonly bytes: readonly number[]
  readonly compressed: boolean
}

/** @anchor game-test-execution */
export class GameScriptTests {
  public static readonly fileAssertionSchema: z.ZodType<GameTestFileAssertion> = z.strictObject({
    name: z.string(),
    expected: z.string(),
    actual: z.string(),
    passed: z.boolean(),
  })
  public static readonly fileWriteSchema: z.ZodType<GameTestFileWrite> = z.strictObject({
    name: z.string(),
    bytes: z.array(z.number().int().min(0).max(255)),
    compressed: z.boolean(),
  })
  private static readonly fields: ReadonlySet<string> = new Set([
    'view',
    'method',
    'inputs',
    'expected',
    'initialGlobals',
    'expectedGlobals',
    'initialFiles',
    'expectedFiles',
    'strict',
    'translations',
    'dirtyWordResponses',
    'expectedNotifications',
  ])

  private constructor() {}

  /**
   * @throws {Failure<"game-test-declaration", { relativePath: string; line: number; }>} 用例声明无效。
   * @throws {Failure<"game-test-view", { relativePath: string; }>} 测试目标必须为零件 TS 视图。
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static async run(
    testRelativePath: string,
    text: string,
    views: Pick<ProjectViewsPort, 'readScriptTestView'>,
    diagnostics: Pick<DiagnosticsPort, 'scriptSyntax'>,
    signal: AbortSignal,
  ): Promise<GameScriptTestResult> {
    const test: FloatTestDeclaration = GameScriptTests.parse(testRelativePath, text)
    const view: ReturnType<ProjectViewsPort['readScriptTestView']> = views.readScriptTestView(
      test.viewRelativePath,
    )
    const file: ts.SourceFile = await diagnostics.scriptSyntax(view.viewRelativePath)
    signal.throwIfAborted()
    return GameScriptTests.result(testRelativePath, test, view, file)
  }

  /**
   * @throws {Failure<"game-test-declaration", { relativePath: string; line: number; }>} 用例声明无效。
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static parse(relativePath: string, text: string): FloatTestDeclaration {
    const file: ts.SourceFile = FloatScriptExecution.parseSource(relativePath, text)
    const statement: Option.Option<ts.Statement> = Option.fromUndefinedOr(file.statements.at(0))
    const fail: (node: ts.Node) => never =
      /**
       * @throws {Failure<"game-test-declaration", { relativePath: string; line: number; }>} 用例声明无效。
       */
      (node: ts.Node): never => {
        throw new Failure(
          'game-test-declaration',
          '用例须唯一默认导出 { view, method, inputs, expected?, initialGlobals?, expectedGlobals?, initialFiles?, expectedFiles?, strict? }，并声明至少一项断言',
          { relativePath, line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1 },
        )
      }
    if (
      Option.isNone(statement) ||
      file.statements.length !== 1 ||
      !ts.isExportAssignment(statement.value) ||
      statement.value.isExportEquals === true ||
      !ts.isObjectLiteralExpression(statement.value.expression)
    )
      return fail(file)

    const fields: ReadonlyMap<string, ts.Expression> = GameScriptTests.properties(
      statement.value.expression,
      fail,
    )
    for (const name of fields.keys())
      if (!GameScriptTests.fields.has(name)) return fail(statement.value)
    const view: Option.Option<ts.Expression> = Option.fromUndefinedOr(fields.get('view'))
    const method: Option.Option<ts.Expression> = Option.fromUndefinedOr(fields.get('method'))
    const inputs: Option.Option<ts.Expression> = Option.fromUndefinedOr(fields.get('inputs'))
    const expected: Option.Option<ts.Expression> = Option.fromUndefinedOr(fields.get('expected'))
    const strict: Option.Option<ts.Expression> = Option.fromUndefinedOr(fields.get('strict'))
    if (
      Option.isSome(strict) &&
      strict.value.kind !== ts.SyntaxKind.TrueKeyword &&
      strict.value.kind !== ts.SyntaxKind.FalseKeyword
    )
      return fail(strict.value)
    if (
      Option.isNone(view) ||
      !ts.isStringLiteral(view.value) ||
      Option.isNone(method) ||
      !ts.isStringLiteral(method.value) ||
      Option.isNone(inputs) ||
      !ts.isArrayLiteralExpression(inputs.value)
    )
      return fail(statement.value)
    const numeric: (expression: ts.Expression) => number = (expression: ts.Expression): number => {
      const value: number = Math.fround(GameTestValues.numberLiteral(expression))
      return Number.isFinite(value) ? value : fail(expression)
    }
    const viewRelativePath: string = view.value.text
    // jscpd:ignore-start — 各字段对应独立测试输入，使用同一结构化读取入口。
    const globals: GameTestGlobalInput = {
      initial: GameScriptTests.globalFields(fields, 'initialGlobals', fail),
      expected: GameScriptTests.globalFields(fields, 'expectedGlobals', fail),
      initialFiles: GameScriptTests.globalFields(fields, 'initialFiles', fail),
      expectedFiles: GameScriptTests.globalFields(fields, 'expectedFiles', fail),
      translations: GameScriptTests.globalFields(fields, 'translations', fail),
      dirtyWordResponses: GameScriptTests.globalFields(fields, 'dirtyWordResponses', fail),
      expectedNotifications: Option.fromUndefinedOr(fields.get('expectedNotifications')),
    }
    // jscpd:ignore-end
    if (
      Option.isNone(expected) &&
      globals.expected.size === 0 &&
      globals.expectedFiles.size === 0 &&
      Option.isNone(globals.expectedNotifications)
    )
      return fail(statement.value)
    return {
      viewRelativePath,
      method: method.value.text,
      inputs: inputs.value.elements.map(numeric),
      expected: Option.map(expected, numeric),
      globals,
      strict: !Option.exists(
        strict,
        (value: ts.Expression): boolean => value.kind === ts.SyntaxKind.FalseKeyword,
      ),
      line: file.getLineAndCharacterOfPosition(statement.value.getStart(file)).line + 1,
    }
  }

  private static globalFields(
    fields: ReadonlyMap<string, ts.Expression>,
    name: string,
    fail: (node: ts.Node) => never,
  ): ReadonlyMap<string, ts.Expression> {
    const expression: Option.Option<ts.Expression> = Option.fromUndefinedOr(fields.get(name))
    if (Option.isNone(expression)) return new Map()
    if (!ts.isObjectLiteralExpression(expression.value)) return fail(expression.value)
    return GameScriptTests.properties(expression.value, fail)
  }

  private static properties(
    expression: ts.ObjectLiteralExpression,
    fail: (node: ts.Node) => never,
  ): ReadonlyMap<string, ts.Expression> {
    const fields: Map<string, ts.Expression> = new Map()
    for (const property of expression.properties) {
      if (
        !ts.isPropertyAssignment(property) ||
        (!ts.isIdentifier(property.name) && !ts.isStringLiteral(property.name)) ||
        fields.has(property.name.text)
      )
        return fail(property)
      fields.set(property.name.text, property.initializer)
    }
    return fields
  }

  /**
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  private static result(
    testRelativePath: string,
    test: FloatTestDeclaration,
    view: ReturnType<ProjectViewsPort['readScriptTestView']>,
    file: ts.SourceFile,
  ): GameScriptTestResult {
    const result: FloatScriptResult = FloatScriptExecution.run(
      file,
      test.method,
      test.inputs,
      test.expected,
      test.globals,
      test.strict,
      view.compression,
    )
    const expected: Option.Option<number> = test.expected
    const actual: Option.Option<number> = result.value
    const returnMatched: boolean = Option.isNone(expected)
      ? Option.isNone(actual)
      : Option.contains(actual, expected.value)
    return {
      passed:
        result.completed &&
        returnMatched &&
        result.globals.every((assertion: GameTestGlobalAssertion): boolean => assertion.passed) &&
        result.files.every((assertion: GameTestFileAssertion): boolean => assertion.passed),
      test_path: testRelativePath,
      test_line: test.line,
      view_path: view.viewRelativePath,
      view_line: result.line,
      method: test.method,
      expected,
      actual,
      globals: result.globals,
      files: result.files,
      file_writes: result.file_writes,
      skipped: result.skipped,
    }
  }
}
