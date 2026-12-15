import { CanvasTestWorkspace } from '../toolkit-file-support/CanvasTestWorkspace.ts'
import assert from 'node:assert/strict'
import { expect, test } from 'vitest'
import { Option } from 'effect'
import { type TsViewConversionPort } from '../../../src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts'
import ts from 'typescript'
import { TsSyntax } from '../../../src/toolkit/script/language/format/ts_text/TsSyntax.ts'
import { TsViewBasisFixture, TsViewFixture } from '../toolkit-script-fixtures/TsViewFixture.ts'
import type { TsViewOutput } from '../../../src/toolkit/script/language/format/ts_text/TsViewText.ts'
import type {
  ConversionBasisData,
  PlatformMethod,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'

/** @anchor bescript-ts-text */
export class TsViewsHostTest {
  private constructor() {}

  static {
    test('打印使用当前零件和平台依据，位置包含引用行', async (): Promise<void> => {
      await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
      const service: TsViewConversionPort = fixture.ts
      const basis: ConversionBasisData = TsViewBasisFixture.basis()
      const changed: ConversionBasisData = {
        ...basis,
        methods: basis.methods.map((method: PlatformMethod): PlatformMethod =>
          method.besName === 'echo' ? { ...method, tsName: 'echoChanged' } : method,
        ),
      }
      const context: ReturnType<typeof TsViewFixture.context> = TsViewFixture.context('原值')
      const original: TsViewOutput = await service.print(context, basis, [])
      const references: readonly string[] = ['../sdk/platform.d.ts', '../sdk/targets.d.ts']
      const updated: TsViewOutput = await service.print(
        TsViewFixture.context('实际修改'),
        changed,
        references,
      )
      const renderedCalls: (readonly [string, readonly string[]])[] = []
      for (const view of [original, updated]) {
        const visit: (node: ts.Node) => void = (node: ts.Node): void => {
          if (
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            ts.isIdentifier(node.expression.expression) &&
            node.expression.expression.text === 'G'
          ) {
            const literals: string[] = []
            const collect: (argument: ts.Node) => void = (argument: ts.Node): void => {
              if (ts.isStringLiteral(argument)) literals.push(argument.text)
              ts.forEachChild(argument, collect)
            }
            for (const argument of node.arguments) collect(argument)
            renderedCalls.push([node.expression.name.text, literals])
          }
          ts.forEachChild(node, visit)
        }
        visit(TsSyntax.parse(view.text))
      }
      expect(renderedCalls).toContainEqual(['echo', ['原值']])
      expect(renderedCalls).toContainEqual(['echoChanged', ['实际修改']])
      assert.deepEqual(
        TsSyntax.parse(updated.text).referencedFiles.map(
          (reference: ts.FileReference): string => reference.fileName,
        ),
        references,
      )
      const first: TsViewOutput['positions'][number] = Option.getOrThrow(
        Option.fromUndefinedOr(updated.positions[0]),
      )
      expect(updated.text.slice(first.start, first.end)).toContain('G.echoChanged(')
      assert.equal(first.startLine, updated.text.slice(0, first.start).split('\n').length)
    })
  }
}
