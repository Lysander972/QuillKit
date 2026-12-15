import { Option } from 'effect'
import ts from 'typescript'
import { Failure } from '../../../foundation/failures/Failure.ts'
import {
  GameTestBytes,
  GameTestValues,
  type GameTestFileAssertion,
  type GameTestValue,
} from './GameTestValue.ts'

export interface GameTestFileWrite {
  readonly name: string
  readonly bytes: readonly number[]
  readonly compressed: boolean
}

export class GameTestFiles {
  private readonly files: Map<string, GameTestBytes> = new Map()
  private readonly writeLog: GameTestFileWrite[] = []

  public get writes(): readonly GameTestFileWrite[] {
    return this.writeLog
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-file", { relativePath: string; line: number; }>} 文件初值需要字节数组。
   */
  public configure(initial: ReadonlyMap<string, ts.Expression>): void {
    for (const [name, expression] of initial)
      this.files.set(name, GameTestFiles.bytes(expression, '文件初值需要字节数组'))
  }

  public read(name: string): Option.Option<GameTestBytes> {
    return Option.fromUndefinedOr(this.files.get(name))
  }

  public write(name: string, value: GameTestBytes, compressed: boolean): void {
    const snapshot: GameTestBytes = value.copy()
    this.files.set(name, snapshot)
    this.writeLog.push({ name, bytes: snapshot.bytes, compressed })
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-file", { relativePath: string; line: number; }>} 文件期望值需要字节数组。
   */
  public assertions(
    expected: ReadonlyMap<string, ts.Expression>,
  ): readonly GameTestFileAssertion[] {
    const result: GameTestFileAssertion[] = []
    for (const [name, expression] of expected) {
      const expectedText: string = GameTestValues.format(
        GameTestFiles.bytes(expression, '文件期望值需要字节数组'),
      )
      const actualText: string = Option.match(this.read(name), {
        onSome: (actual: GameTestBytes): string => GameTestValues.format(actual),
        onNone: (): string => 'null',
      })
      result.push({
        name,
        expected: expectedText,
        actual: actualText,
        passed: expectedText === actualText,
      })
    }
    return result
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-file", { relativePath: string; line: number; }>} 表达式不是字节数组。
   */
  private static bytes(expression: ts.Expression, message: string): GameTestBytes {
    const value: Option.Option<GameTestValue> = GameTestValues.literal('BeBytes', expression)
    if (Option.isSome(value) && value.value instanceof GameTestBytes) return value.value
    const file: ts.SourceFile = expression.getSourceFile()
    throw new Failure('game-test-file', message, {
      relativePath: file.fileName,
      line: file.getLineAndCharacterOfPosition(expression.getStart()).line + 1,
    })
  }
}
