import assert from 'node:assert/strict'
import { test } from 'vitest'
import type ts from 'typescript'
import { TypeScriptSource } from '../../../tools/governance/source/typescript-source.ts'
import { CognitiveComplexity } from '../../../tools/governance/coding/source/CognitiveComplexity.ts'

export class CognitiveComplexityTest {
  private constructor() {}

  private static source(...functions: readonly string[]): ts.SourceFile {
    return TypeScriptSource.parse(functions.join('\n'), 'src/feature.ts')
  }

  private static branches(score: number): string {
    return Array.from(
      { length: score },
      (_value: unknown, index: number): string => 'if (input === ' + String(index) + ') return',
    ).join('\n')
  }

  private static declaration(name: string, score: number): string {
    return (
      'function ' +
      name +
      '(input: number): void {\n' +
      CognitiveComplexityTest.branches(score) +
      '\n}'
    )
  }

  static {
    test('15 分通过，第 16 分和清偿后的回归均失败', (): void => {
      const rule: CognitiveComplexity = new CognitiveComplexity()
      const atLimit: ts.SourceFile = CognitiveComplexityTest.source(
        CognitiveComplexityTest.declaration('convert', 15),
      )
      const excessive: ts.SourceFile = CognitiveComplexityTest.source(
        CognitiveComplexityTest.declaration('convert', 16),
      )
      const diagnostic: string =
        'src/feature.ts:1: sonarjs/cognitive-complexity: convert 认知复杂度 16，允许 15。'
      assert.deepEqual(rule.check(atLimit, ''), [])
      assert.deepEqual(rule.check(excessive, ''), [diagnostic])
      assert.deepEqual(rule.check(excessive, atLimit.text), [diagnostic])
    })

    test('存量函数可以移动行号、维持或降分，升分和转移存量额度失败', (): void => {
      const rule: CognitiveComplexity = new CognitiveComplexity()
      const legacy: string = CognitiveComplexityTest.declaration('convert', 20)
      assert.deepEqual(rule.check(CognitiveComplexityTest.source('', legacy), legacy), [])
      const reduced: ts.SourceFile = CognitiveComplexityTest.source(
        CognitiveComplexityTest.declaration('convert', 19),
      )
      assert.deepEqual(rule.check(reduced, legacy), [])
      assert.deepEqual(rule.check(CognitiveComplexityTest.source(legacy), reduced.text), [
        'src/feature.ts:1: sonarjs/cognitive-complexity: convert 认知复杂度 20，允许 19。',
      ])
      const replacement: ts.SourceFile = CognitiveComplexityTest.source(
        CognitiveComplexityTest.declaration('replace', 16),
      )
      assert.deepEqual(rule.check(replacement, legacy), [
        'src/feature.ts:1: sonarjs/cognitive-complexity: replace 认知复杂度 16，允许 15。',
      ])
    })

    test('同名静态和实例方法、不同调用位置的回调分别比较', (): void => {
      const rule: CognitiveComplexity = new CognitiveComplexity()
      const body: string = CognitiveComplexityTest.branches(16)
      const legacy: ts.SourceFile = CognitiveComplexityTest.source(
        'class Converter { static run(input: number): void { ' + body + ' } }',
        'left.map((input: number): void => { ' + body + ' })',
      )
      const current: ts.SourceFile = CognitiveComplexityTest.source(
        'class Converter { run(input: number): void { ' + body + ' } }',
        'right.map((input: number): void => { ' + body + ' })',
      )
      assert.deepEqual(rule.check(current, legacy.text), [
        'src/feature.ts:1: sonarjs/cognitive-complexity: run 认知复杂度 16，允许 15。',
        'src/feature.ts:17: sonarjs/cognitive-complexity: right.map callback 1 认知复杂度 16，允许 15。',
      ])
    })
  }
}
