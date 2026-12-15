import { Option } from 'effect'
import ts from 'typescript'
import { Failure } from '../../../foundation/failures/Failure.ts'
import { GlobalMapping } from '../format/ts_conversion/GlobalMapping.ts'
import { TsGeneratedMember } from '../format/ts_conversion/TsGeneratedMember.ts'
import { TsSyntax } from '../format/ts_text/TsSyntax.ts'
import {
  GameTestValues,
  type GameTestFileAssertion,
  type GameTestGlobalAssertion,
  type GameTestValue,
} from './GameTestValue.ts'
import { GameTestObject, GameTestObjects } from './GameTestObjects.ts'
import { GameTestFiles } from './GameTestFiles.ts'
import { GameTestPlatform, type GameTestPlatformInput } from './sdk/shared/Platform.ts'

export interface GameTestGlobalInput extends GameTestPlatformInput {
  readonly initial: ReadonlyMap<string, ts.Expression>
  readonly expected: ReadonlyMap<string, ts.Expression>
  readonly initialFiles: ReadonlyMap<string, ts.Expression>
  readonly expectedFiles: ReadonlyMap<string, ts.Expression>
}

/** @anchor game-test-global-state */
export class GameTestGlobals {
  private readonly values: Map<string, GameTestValue> = new Map()
  private readonly types: Map<string, string> = new Map()
  public readonly files: GameTestFiles = new GameTestFiles()
  public readonly platform: GameTestPlatform = new GameTestPlatform()

  /**
   * @anchor game-test-global-state
   * @throws {import('../format/ts_text/TsSyntax.ts').TsSyntaxFailure} TS 视图属性声明无效。
   * @throws {Failure<"global-mapping", {}>} 全局变量声明无效。
   */
  public constructor(declaration: ts.ClassDeclaration, file: ts.SourceFile) {
    for (const member of declaration.members) {
      if (
        !ts.isPropertyDeclaration(member) ||
        !ts.isPrivateIdentifier(member.name) ||
        member.name.text !== TsGeneratedMember.globals
      )
        continue
      for (const variable of GlobalMapping.projectedTypes(TsSyntax.liftProperty(member, file))) {
        this.types.set(variable.name, variable.type.name)
        this.values.set(
          variable.name,
          GameTestObjects.containers.has(variable.type.name)
            ? new GameTestObject(variable.type.name)
            : GameTestValues.defaultValue(variable.type.name),
        )
      }
    }
  }

  /**
   * @anchor game-test-global-state
   * @throws {Failure<"game-test-global", { relativePath: string; line: number; }>} 全局变量未声明或类型不符。
   * @throws {Failure<"game-test-file", { relativePath: string; line: number; }>} 文件初值需要字节数组。
   * @throws {Failure<"game-test-platform", { relativePath: string; line: number; }>} 平台服务响应无效。
   */
  public configure(input: GameTestGlobalInput): ReadonlyMap<string, GameTestValue> {
    const initialObjects: GameTestObjects = new GameTestObjects()
    for (const [name, expression] of input.initial)
      this.values.set(name, this.parseValue(name, expression, initialObjects))
    const expected: Map<string, GameTestValue> = new Map()
    const expectedObjects: GameTestObjects = new GameTestObjects()
    for (const [name, expression] of input.expected)
      expected.set(name, this.parseValue(name, expression, expectedObjects))
    this.files.configure(input.initialFiles)
    this.platform.configure(input)
    return expected
  }

  /**
   * @anchor game-test-global-state
   * @throws {Failure<"game-test-file", { relativePath: string; line: number; }>} 文件期望值需要字节数组。
   */
  public fileAssertions(input: GameTestGlobalInput): readonly GameTestFileAssertion[] {
    return this.files.assertions(input.expectedFiles)
  }

  public read(name: string): Option.Option<GameTestValue> {
    return Option.fromUndefinedOr(this.values.get(name))
  }

  public assign(name: string, value: GameTestValue): boolean {
    if (
      !Option.exists(Option.fromUndefinedOr(this.types.get(name)), (type: string): boolean =>
        GameTestValues.compatibleType(type, value.type),
      )
    )
      return false
    this.values.set(name, GameTestValues.copyValue(value))
    return true
  }

  public assertions(
    expected: ReadonlyMap<string, GameTestValue>,
  ): readonly GameTestGlobalAssertion[] {
    const assertions: GameTestGlobalAssertion[] = []
    for (const [name, value] of expected) {
      const actual: GameTestValue = Option.getOrThrow(this.read(name))
      const expectedText: string = GameTestObject.format(value)
      const actualText: string = GameTestObject.format(actual)
      assertions.push({
        name,
        type: actual.type,
        expected: expectedText,
        actual: actualText,
        passed: GameTestObjects.matches(actual, value),
      })
    }
    return [...assertions, ...this.platform.assertions()]
  }

  /**
   * @anchor game-test-global-state
   * @throws {Failure<"game-test-global", { relativePath: string; line: number; }>} 全局变量未声明或类型不符。
   */
  private parseValue(
    name: string,
    expression: ts.Expression,
    objects: GameTestObjects,
  ): GameTestValue {
    const file: ts.SourceFile = expression.getSourceFile()
    const details: GlobalTestLocation = {
      relativePath: file.fileName,
      line: file.getLineAndCharacterOfPosition(expression.getStart(file)).line + 1,
    }
    const variable: GameTestValue = Option.getOrThrowWith(
      this.read(name),
      (): Error => new Failure('game-test-global', '零件未声明全局变量: ' + name, details),
    )
    return Option.getOrThrowWith(
      objects.literal(Option.getOrThrow(Option.fromUndefinedOr(this.types.get(name))), expression),
      (): Error =>
        new Failure(
          'game-test-global',
          '全局变量 ' + name + ' 需要 ' + variable.type + ' 初值或期望值',
          details,
        ),
    )
  }
}

interface GlobalTestLocation {
  readonly relativePath: string
  readonly line: number
}
