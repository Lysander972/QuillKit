import { expect, test } from 'vitest'
import assert from 'node:assert/strict'
import { ArchitectureRules } from '../../../tools/governance/architecture/derive-rules.ts'
import { CheckTextNormalization } from '../../../tools/cli/checks/CheckTextNormalization.ts'
import { FileText } from '../../../src/toolkit/foundation/text/FileText.ts'
import {
  TextNormalization,
  TextPolicy,
  type TextFormatIssue,
} from '../../../src/toolkit/foundation/text/TextNormalization.ts'
import type { ArchitectureDeclarations } from '../../../tools/governance/architecture/derive-rules.ts'
import type { TextViolation } from '../../../tools/cli/checks/CheckTextNormalization.ts'

/** @anchor text-convergence */
export class TextNormalizationTest {
  private constructor() {}

  private static source(): string {
    return (
      'specification { element system\n element container\n element document\n tag pending\n tag tool\n tag doc }\nmodel {\n' +
      " app = system 'app' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { sourcePath 'tools'\n checks 'selfcheck'\n entries ['tools/architecture/model.c4']\n files ['tools/architecture/model.c4'] }\n" +
      " alpha = container 'alpha' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { sourcePath 'tools/alpha'\n files ['tools/alpha/*.ts'] } }\n" +
      " beta = container 'beta' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { sourcePath 'tools/beta'\n files ['tools/beta/*.ts']\n textExempt '夹具保留原始字节' } }\n" +
      " doc = document 'doc' { #doc\n metadata { files ['docs/'] } } }\n" +
      " specs = system 'specs' { description '规范系统；不定义架构' registry = container 'registry' { #doc\n description '规范登记；不定义实现架构'\n metadata { specPath 'specs'\n files ['specs/*.md'] } } }\n" +
      ' app.alpha -> app.beta\n' +
      '\n}\n'
    )
  }

  /** @anchor text-convergence */
  public static async scope(this: void): Promise<void> {
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
      TextNormalizationTest.source(),
    )
    assert.deepEqual(CheckTextNormalization.scope(model), [
      'tools/architecture/model.c4',
      'tools/alpha/*.ts',
    ])
  }

  /** @anchor text-convergence */
  public static verify(this: void): void {
    const count: (relativePath: string, text: string) => number = (
      relativePath: string,
      text: string,
    ): number =>
      CheckTextNormalization.inspect(relativePath, Buffer.from(text, 'utf8')).violations.length
    assert.equal(count('sample.ts', 'export class Example {}\n'), 0)
    assert.equal(count('sample.ts', '\uFEFFexport class Example {}\n'), 1)
    assert.equal(count('sample.ts', 'export class Example {} \n'), 1)
    assert.equal(count('sample.ts', 'export class Example {}\t\n'), 1)
    assert.equal(count('sample.ts', 'export class Example {}\r\n'), 1)
    assert.equal(count('sample.json', '{"a": 1}'), 0)
    assert.equal(count('sample.json', '{"a": 1}\n'), 0)
    assert.equal(count('sample.ts', 'export class Example {}\n\n'), 1)
    assert.equal(count('sample.bin', 'value \u0000\n'), 0)
    const violations: readonly TextViolation[] = CheckTextNormalization.inspect(
      'sample.ts',
      Buffer.from('export class Example {}  \nexport class Other {}\t\n', 'utf8'),
    ).violations
    assert.deepEqual(
      violations.map((violation: TextViolation): string => String(violation.line)),
      ['1', '2'],
    )
    assert.deepEqual(
      CheckTextNormalization.inspect('sample.txt', Buffer.from([0xc3, 0x28])).violations,
      [{ relativePath: 'sample.txt', line: 1, detail: '文件不是有效 UTF-8 文本' }],
    )
  }

  public static workspaceAndArtifact(this: void): void {
    const input: string = '\uFEFFone\t\r\ntwo\t\r\n\r\n'
    const bytes: Buffer = Buffer.from(input, 'utf8')
    assert.equal(FileText.decode(bytes), input.slice(1))
    expect((): void => {
      FileText.requireFile(bytes, 'level.code')
    }).toThrow('存在 UTF-8 BOM')
    expect((): void => {
      FileText.requireFile(Buffer.from('one\r\ntwo'), 'level.code')
    }).toThrow('文件必须使用 LF 换行')
    const artifact: string = TextNormalization.format(input, FileText.policy('level.code'))
    const workspace: string = TextNormalization.format(input, FileText.policy('settings.json'))
    assert.equal(artifact, 'one\t\ntwo\t')
    assert.equal(workspace, 'one\t\ntwo\t\n')
    expect((): void => {
      FileText.requireFile(FileText.encode(workspace), 'level.code')
    }).toThrow('文件输出不得以换行结束')
    FileText.requireFile(FileText.encode(artifact), 'level.code')
    FileText.requireFile(FileText.encode(workspace), 'settings.json')
    const result: ReturnType<typeof TextNormalization.analyze> = TextNormalization.analyze(
      '\uFEFF面板\t\r\n🎮 \r\r',
      TextPolicy.Repository,
    )
    assert.deepEqual(
      result.issues.map(
        (issue: TextFormatIssue): string => `${String(issue.line)}: ${issue.detail}`,
      ),
      [
        '1: 存在 UTF-8 BOM',
        '1: 文件必须使用 LF 换行',
        '1: 行尾存在尾随空白',
        '2: 行尾存在尾随空白',
        '2: 文件尾部存在冗余换行',
      ],
    )
  }

  static {
    test('文本收敛判定范围由架构模型派生并排除文档与豁免元素', TextNormalizationTest.scope)
    test('文本收敛拒绝 BOM、尾随空白', TextNormalizationTest.verify)
    test('工作区文本与脚本产物按各自规则保留内容', TextNormalizationTest.workspaceAndArtifact)
  }
}
