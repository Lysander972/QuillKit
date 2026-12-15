import { Option } from 'effect'
import ts from 'typescript'
import { Failure } from '../../../../../foundation/failures/Failure.ts'
import { GameTestObject, GameTestObjects } from '../../GameTestObjects.ts'
import {
  GameTestScalar,
  type GameTestGlobalAssertion,
  type GameTestValue,
} from '../../GameTestValue.ts'

export interface GameTestPlatformInput {
  readonly translations: ReadonlyMap<string, ts.Expression>
  readonly dirtyWordResponses: ReadonlyMap<string, ts.Expression>
  readonly expectedNotifications: Option.Option<ts.Expression>
}

/** 单次用例的当前语言、平台服务响应和提示记录。 */
export class GameTestPlatform {
  private readonly translations: Map<string, string> = new Map()
  private readonly dirtyWordResponses: Map<string, string> = new Map()
  private readonly notifications: GameTestObject = new GameTestObject('BeList')
  private expectedNotifications: Option.Option<GameTestValue> = Option.none()

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-platform", { relativePath: string; line: number; }>} 平台服务响应无效。
   */
  public configure(input: GameTestPlatformInput): void {
    const textInputs: readonly (readonly [
      ReadonlyMap<string, ts.Expression>,
      Map<string, string>,
    ])[] = [
      [input.translations, this.translations],
      [input.dirtyWordResponses, this.dirtyWordResponses],
    ]
    for (const [source, target] of textInputs) {
      for (const [key, expression] of source) {
        if (!ts.isStringLiteral(expression))
          GameTestPlatform.invalid(expression, '服务响应需要字符串')
        target.set(key, expression.text)
      }
    }
    this.expectedNotifications = Option.map(
      input.expectedNotifications,
      /**
       * @anchor game-test-float-execution
       * @throws {Failure<"game-test-platform", { relativePath: string; line: number; }>} 提示期望值无效。
       */
      (expression: ts.Expression): GameTestValue =>
        Option.getOrElse(
          new GameTestObjects().literal('BeList', expression),
          /**
           * @anchor game-test-float-execution
           * @throws {Failure<"game-test-platform", { relativePath: string; line: number; }>} 提示期望值无效。
           */
          (): never =>
            GameTestPlatform.invalid(
              expression,
              '提示期望值需要 List，每项为含 text 和 duration 的 Dict',
            ),
        ),
    )
  }

  public translation(key: string): Option.Option<string> {
    return Option.fromUndefinedOr(this.translations.get(key))
  }

  public dirtyWordResponse(text: string): Option.Option<string> {
    return Option.fromUndefinedOr(this.dirtyWordResponses.get(text))
  }

  public notify(text: string, duration: number): void {
    const notification: GameTestObject = new GameTestObject('BeDict')
    notification.fields.set('text', new GameTestScalar('BeString', text.replaceAll('\\n', '\n')))
    notification.fields.set(
      'duration',
      new GameTestScalar('BeFloat', String(duration <= 0 ? 3 : duration)),
    )
    this.notifications.fields.set(String(this.notifications.fields.size), notification)
  }

  public assertions(): readonly GameTestGlobalAssertion[] {
    return Option.toArray(
      Option.map(
        this.expectedNotifications,
        (expected: GameTestValue): GameTestGlobalAssertion => ({
          name: 'notifications',
          type: 'BeList',
          expected: GameTestObject.format(expected),
          actual: GameTestObject.format(this.notifications),
          passed: GameTestObjects.matches(this.notifications, expected),
        }),
      ),
    )
  }

  /**
   * @anchor game-test-float-execution
   * @throws {Failure<"game-test-platform", { relativePath: string; line: number; }>} 平台服务响应无效。
   */
  private static invalid(expression: ts.Expression, message: string): never {
    const file: ts.SourceFile = expression.getSourceFile()
    throw new Failure('game-test-platform', message, {
      relativePath: file.fileName,
      line: file.getLineAndCharacterOfPosition(expression.getStart(file)).line + 1,
    })
  }
}
