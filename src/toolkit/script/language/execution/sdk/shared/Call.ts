import { Option } from 'effect'
import type { GameTestFiles } from '../../GameTestFiles.ts'
import type { GameTestPlatform } from './Platform.ts'
import { GameTestBytes, GameTestScalar, type GameTestValue } from '../../GameTestValue.ts'

export interface GameTestMemberCall {
  readonly name: string
  readonly arguments: readonly GameTestValue[]
  readonly returnType: Option.Option<string>
  fail(message: string): never
  unsupported(message: string): never
  readFile(name: string): GameTestBytes
  readonly files: GameTestFiles
  readonly platform: GameTestPlatform
  invoke(name: string, arguments_: readonly GameTestValue[]): GameTestValue
}

export class GameTestCall {
  private constructor() {}

  public static scalarArgument(call: GameTestMemberCall, index: number, type: string): string {
    const value: GameTestValue = GameTestCall.argument(call, index)
    if (!(value instanceof GameTestScalar) || value.type !== type)
      return call.fail('参数需要 ' + type)
    return value.data
  }

  public static argument(call: GameTestMemberCall, index: number): GameTestValue {
    return Option.getOrElse(Option.fromUndefinedOr(call.arguments.at(index)), (): GameTestValue =>
      call.fail('缺少 SDK 实参'),
    )
  }

  public static floatArgument(call: GameTestMemberCall, index: number): number {
    return Number(GameTestCall.scalarArgument(call, index, 'BeFloat'))
  }

  public static floatArguments(call: GameTestMemberCall): readonly number[] {
    return call.arguments.map((_value: GameTestValue, index: number): number =>
      GameTestCall.floatArgument(call, index),
    )
  }
}
