import { ArchitectureLifecycleValidation } from '../../../tools/governance/architecture/ArchitectureLifecycleValidation.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'
import { expect, test, vi } from 'vitest'
import type { MockInstance } from 'vitest'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { CodeRole, ArchitectureRules } from '@lilysandros/requirements-trace/ArchitectureRules'
import {
  ArchitectureFiles,
  ManualArchitecturePaths,
} from '@lilysandros/requirements-trace/ArchitectureFiles'
import { Git } from '@lilysandros/requirements-trace/Git'
import { WorkspaceFiles } from '@lilysandros/requirements-trace/WorkspaceFiles'
import { CheckArchitectureFiles } from '../../../tools/cli/architecture/CheckArchitecture.ts'
import { ArchitectureProject } from '@lilysandros/requirements-trace/ArchitectureProject'
import { HashComputation } from '../../../tools/governance/coding/eslint/HashComputation.ts'
import { SourceText } from '@lilysandros/requirements-trace/source-text'
import type {
  ArchitectureDeclarations,
  ArchitectureContainer,
  ArchitectureElement,
  ArchitectureReviewTarget,
} from '@lilysandros/requirements-trace/ArchitectureRules'
import type { ArchitectureFileReport } from '@lilysandros/requirements-trace/ArchitectureFiles'

/** @anchor architecture-files */
export class ArchitectureFilesTest {
  private static readonly files: string[] = [
    'tools/architecture/model.c4',
    'tools/alpha/first.ts',
    'tools/beta/second.ts',
    'specs/spec.md',
  ]

  private constructor() {}

  static {
    test('架构引用区分声明种类、可见性和静态性', ArchitectureFilesTest.declarationRoles)
    test('入门视图要求可达且包含交互', async (): Promise<void> => {
      const model: string = ArchitectureFilesTest.source('').replace(
        'tag tool',
        'tag onboarding\n tag tool',
      )
      const homepage: string =
        'view index { #onboarding\n include app.alpha with { navigateTo flow }\n include app.beta }'
      const flow: string = "dynamic view flow { #onboarding\n app.alpha -> app.beta '交付结果' }"
      await ArchitectureRules.declarations(model + `views { ${homepage}\n${flow} }`)
      await assert.rejects(
        ArchitectureRules.declarations(
          model + `views { ${homepage.replace(' with { navigateTo flow }', '')}\n${flow} }`,
        ),
        { message: 'flow: 从架构首页无法跳转' },
      )
      await assert.rejects(
        ArchitectureRules.declarations(
          model + `views { ${homepage}\n view flow { #onboarding\n include app.alpha } }`,
        ),
        { message: 'flow: 必须呈现跨节点交互' },
      )
    })

    test('产品源码顶层保持五个实际包', (): void => {
      const files: readonly string[] = ArchitectureProject.worktreeFiles(resolve('.'))
      const roots: readonly string[] = [
        ...new Set(
          files
            .filter((file: string): boolean => file.startsWith('src/'))
            .map((file: string): string => file.split('/', 2).join('/')),
        ),
      ].sort()
      assert.deepEqual(roots, [
        'src/frontend',
        'src/mcp',
        'src/pi_plugin',
        'src/preview',
        'src/toolkit',
      ])
      assert.deepEqual(CheckArchitectureFiles.checkSourcePackageShape(files), [])
    })
  }

  private static async responsibilities(this: void): Promise<void> {
    const source: string = ArchitectureFilesTest.source('')
    await assert.rejects(
      ArchitectureRules.declarations(
        source.replace("description 'Alpha 实现；不拥有 Beta 文件'", ''),
      ),
      { message: 'app.alpha: 必须通过 LikeC4 description 声明职责与边界' },
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        source.replace("description 'Alpha 实现；不拥有 Beta 文件'", "description '   '"),
      ),
      { message: 'app.alpha: 必须通过 LikeC4 description 声明职责与边界' },
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        source.replace(
          "sourcePath 'tools/alpha'",
          "sourcePath 'tools/alpha' responsibility '伪造字段'",
        ),
      ),
      { message: 'app.alpha: 非法架构 metadata 字段: responsibility' },
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        source.replace("sourcePath 'tools/alpha'", "sourcePath 'tools/alpha' budgetFake '1'"),
      ),
      { message: 'app.alpha: 非法架构 metadata 字段: budgetFake' },
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        source.replace(
          'app.alpha -> app.beta',
          "app.alpha -> app.beta { metadata { responsibility '伪造字段' } }",
        ),
      ),
      { message: 'app.alpha->app.beta: 非法依赖边 metadata 字段: responsibility' },
    )
  }

  private static async lifecycleDeclarations(this: void): Promise<void> {
    const source: string =
      'specification { element system element container tag tool }\nmodel {\n' +
      " app = system 'app' { #tool description '应用模块' metadata { sourcePath 'src' checks 'selfcheck' files ['src/*.ts'] }\n" +
      " support = container 'support' { #tool description '测试源码容器' metadata { sourcePath 'support' directLifecycle 'pure' aggregateLifecycle 'pure' files ['support/*.ts'] } } }\n" +
      '}\n'
    const missing: ArchitectureDeclarations = await ArchitectureRules.declarations(source)
    assert.ok(
      ArchitectureLifecycleValidation.lifecycleViolations(missing).includes(
        'app: 必须声明 directLifecycle 和 aggregateLifecycle',
      ),
    )
    const mixed: ArchitectureDeclarations = await ArchitectureRules.declarations(
      source.replace(
        "files ['src/*.ts']",
        "files ['src/*.ts'] directLifecycle ['pure', 'workspace'] aggregateLifecycle 'workspace'",
      ),
    )
    assert.ok(
      ArchitectureLifecycleValidation.lifecycleViolations(mixed).includes(
        'app: pure 不能与 Scope 混合声明',
      ),
    )
    const incomplete: ArchitectureDeclarations = await ArchitectureRules.declarations(
      source.replace(
        "files ['src/*.ts']",
        "files ['src/*.ts'] directLifecycle 'workspace' aggregateLifecycle 'request'",
      ),
    )
    assert.ok(
      ArchitectureLifecycleValidation.lifecycleViolations(incomplete).includes(
        'app: aggregateLifecycle 必须包含 directLifecycle',
      ),
    )
    const declared: ArchitectureDeclarations = await ArchitectureRules.declarations(
      source.replace(
        "files ['src/*.ts']",
        "files ['src/*.ts'] directLifecycle 'workspace' aggregateLifecycle ['workspace', 'request']",
      ),
    )
    const declaredElement: ArchitectureElement = Option.getOrThrow(
      Option.fromUndefinedOr(declared.elements[0]),
    )
    assert.deepEqual(declaredElement.directLifecycle, ['workspace'])
    assert.deepEqual(declaredElement.aggregateLifecycle, ['workspace', 'request'])
    const factMismatch: ArchitectureDeclarations = await ArchitectureRules.declarations(
      source.replace(
        "files ['src/*.ts']",
        "files ['src/*.ts'] directLifecycle 'pure' aggregateLifecycle 'pure'",
      ),
    )
    assert.ok(
      ArchitectureLifecycleValidation.lifecycleFactViolations(
        factMismatch,
        new Map([
          ['src/actual.ts', 'Cache.make({ capacity: 1, lookup: () => Effect.succeed(1) })'],
        ]),
      ).some((message: string): boolean => message.includes('源码事实不一致')),
    )
    const childSource: string =
      'specification { element system element container tag tool }\nmodel {\n' +
      " app = system 'app' { #tool description '父模块' metadata { sourcePath 'src' checks 'selfcheck' directLifecycle 'pure' aggregateLifecycle 'pure' files ['src/app.ts'] } child = container 'child' { #tool description '有状态子模块' metadata { sourcePath 'src' directLifecycle 'workspace' aggregateLifecycle 'workspace' files ['src/child.ts'] } } }\n" +
      '}\n'
    const childModel: ArchitectureDeclarations = await ArchitectureRules.declarations(childSource)
    assert.ok(
      ArchitectureLifecycleValidation.lifecycleViolations(childModel).includes(
        'app: 含有状态子级时 aggregateLifecycle 不能声明 pure',
      ),
    )
  }

  private static async declarationRoles(this: void): Promise<void> {
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source('').replace(
        "sourcePath 'tools/alpha'",
        "sourcePath 'tools/alpha' classes ['tools/alpha/first.ts#Reader'] interfaces ['tools/alpha/first.ts#Input'] signatures ['tools/alpha/first.ts#Input.read'] methods ['tools/alpha/first.ts#Reader.read'] staticMethods ['tools/alpha/first.ts#Reader.open'] privateMethods ['tools/alpha/first.ts#Reader.load'] privateStaticMethods ['tools/alpha/first.ts#Reader.build']",
      ),
    )
    const source: string =
      'export interface Input { read(): void }; export class Reader { public read(): void {} public static open(): void {} private load(): void {} private static build(): void {} }'
    const check: (text: string) => string[] = (text: string): string[] =>
      ArchitectureFiles.codeReferences(model, new Map([['tools/alpha/first.ts', text]]))
    assert.deepEqual(check(source), [])
    const cases: readonly [string, string, string][] = [
      ['interface Input', 'class Input', 'signatures'],
      ['class Reader', 'interface Reader', 'classes'],
      ['public read', 'protected read', 'methods'],
      ['static open', 'open', 'staticMethods'],
      ['private load', 'public load', 'privateMethods'],
      ['private static build', 'private build', 'privateStaticMethods'],
      ['export interface', 'interface', 'interfaces'],
    ]
    for (const [before, after, expected] of cases) {
      assert.ok(
        check(source.replace(before, after)).some((violation: string): boolean =>
          violation.includes('声明类别不符 ' + expected + ':'),
        ),
      )
    }
    const unclassified: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source('').replace(
        "sourcePath 'tools/alpha'",
        "sourcePath 'tools/alpha' code ['tools/alpha/first.ts#Reader']",
      ),
    )
    assert.deepEqual(
      ArchitectureFiles.codeReferences(unclassified, new Map([['tools/alpha/first.ts', source]])),
      ['app.alpha: 声明类别不符 code: tools/alpha/first.ts#Reader'],
    )
  }

  private static async bindings(this: void): Promise<void> {
    const source: string = ArchitectureFilesTest.source(
      " detail = container 'detail' { description '引用 Alpha；不冒领其文件' metadata { classes ['tools/alpha/first.ts#First'] } }",
    )
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(source)
    const sources: ReadonlyMap<string, string> = new Map([
      ['tools/alpha/first.ts', '/** @anchor first */\nexport class First {}'],
    ])
    assert.ok(
      ArchitectureFiles.codeReferences(model, sources).includes(
        'detail: 代码引用越出自身架构边界: tools/alpha/first.ts#First',
      ),
    )
    const owned: ArchitectureDeclarations = {
      ...model,
      elements: model.elements.map((element: ArchitectureElement): ArchitectureElement =>
        element.id === 'detail' ? { ...element, parentId: Option.some('app.alpha') } : element,
      ),
    }
    assert.deepEqual(ArchitectureFiles.codeReferences(owned, sources), [])
    const missingSymbol: ArchitectureDeclarations = {
      ...owned,
      elements: owned.elements.map((element: ArchitectureElement): ArchitectureElement =>
        element.id === 'detail'
          ? {
              ...element,
              code: [
                {
                  role: CodeRole.Classes,
                  relativePath: 'tools/alpha/first.ts',
                  selector: 'Missing',
                },
              ],
            }
          : element,
      ),
    }
    assert.ok(
      ArchitectureFiles.codeReferences(missingSymbol, sources).some((message: string): boolean =>
        message.includes('代码对应不存在'),
      ),
    )
    const invalidEntries: ArchitectureDeclarations = {
      ...owned,
      elements: owned.elements.map((element: ArchitectureElement): ArchitectureElement =>
        element.id === 'app.alpha'
          ? { ...element, entries: ['tools/beta/second.ts', 'tools/alpha/missing.ts'] }
          : element,
      ),
    }
    const violations: string[] = ArchitectureFiles.check(
      invalidEntries,
      ArchitectureFilesTest.files,
    ).violations
    assert.ok(violations.includes('app.alpha: 入口文件越出自身文件边界: tools/beta/second.ts'))
    assert.ok(violations.includes('app.alpha: 入口文件不存在或未登记: tools/alpha/missing.ts'))
  }

  /** @anchor architecture-files */
  private static async externalSystems(this: void): Promise<void> {
    const source: string = ArchitectureFilesTest.source(
      " cloud = system 'Cloud' { #external description '外部协议边界，不拥有仓库文件' } app.alpha -> cloud",
    ).replace('tag doc }', 'tag doc\n tag external }')
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(source)
    assert.deepEqual(ArchitectureFiles.check(model, ArchitectureFilesTest.files).violations, [])
    for (const invalid of [
      source.replace("cloud = system 'Cloud'", "cloud = container 'Cloud'"),
      source.replace(
        '#external description',
        "#external metadata { files ['tools/alpha/*.ts'] } description",
      ),
      source.replace('#external description', '#external #doc description'),
      source.replace(
        "description '外部协议边界，不拥有仓库文件'",
        "description '外部协议边界，不拥有仓库文件' child = container 'child' { description '伪造内部源码' metadata { files ['tools/alpha/*.ts'] } }",
      ),
    ]) {
      await assert.rejects(ArchitectureRules.declarations(invalid), {
        message: 'cloud: #external 只允许无仓库归属与子元素的外部 system',
      })
    }
    await assert.rejects(ArchitectureRules.declarations(source.replace('#external ', '')), {
      message: 'cloud: 叶元素及待迁移元素必须直接登记文件',
    })
  }

  private static source(extra: string): string {
    return (
      'specification { element system\n element container\n element document\n tag tool\n tag doc }\nmodel {\n' +
      " app = system 'app' { #tool\n description '治理系统；不持有业务状态'\n metadata { sourcePath 'tools'\n checks 'selfcheck'\n entries ['tools/architecture/model.c4']\n files ['tools/architecture/model.c4'] }\n" +
      " alpha = container 'alpha' { #tool\n description 'Alpha 实现；不拥有 Beta 文件'\n metadata { sourcePath 'tools/alpha'\n directLifecycle 'pure' aggregateLifecycle 'pure' files ['tools/alpha/*.ts'] } }\n" +
      " beta = container 'beta' { #tool\n description 'Beta 实现；不拥有 Alpha 文件'\n metadata { sourcePath 'tools/beta'\n directLifecycle 'pure' aggregateLifecycle 'pure' files ['tools/beta/*.ts'] } }\n }\n" +
      " specs = system 'specs' { description '约束实现；不定义架构' registry = container 'registry' { #doc\n description '保存规范；不承载业务'\n metadata { specPath 'specs'\n files ['specs/*.md'] } } }\n" +
      ' app.alpha -> app.beta\n' +
      extra +
      '\n}\n'
    )
  }

  private static async coverage(this: void): Promise<void> {
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source(''),
    )
    assert.deepEqual(ArchitectureFiles.check(model, ArchitectureFilesTest.files), {
      violations: [],
    })
    const missing: ArchitectureFileReport = ArchitectureFiles.check(
      model,
      ArchitectureFilesTest.files.slice(1),
    )
    assert.ok(
      missing.violations.some((message: string): boolean =>
        message.includes('app: 文件声明未命中任何文件: tools/architecture/model.c4'),
      ),
    )
    const unexpected: ArchitectureFileReport = ArchitectureFiles.check(model, [
      ...ArchitectureFilesTest.files,
      'tools/alpha/nested/third.ts',
    ])
    assert.deepEqual(unexpected.violations, ['tools/alpha/nested/third.ts: 未在架构模型中登记'])
    const empty: ArchitectureFileReport = ArchitectureFiles.check(
      model,
      ArchitectureFilesTest.files.slice(0, 2),
    )
    assert.ok(
      empty.violations.some((message: string): boolean => message.includes('tools/beta/*.ts')),
    )
    assert.equal(ArchitectureFiles.check(model, []).violations.length, 5)
    const wildcardSource: string = ArchitectureFilesTest.source('')
      .replace(
        "sourcePath 'tools/alpha'\n directLifecycle 'pure' aggregateLifecycle 'pure' files ['tools/alpha/*.ts']",
        "files ['**']",
      )
      .replace(
        "files ['tools/architecture/model.c4']",
        "files ['tools/architecture/model.c4', 'README.md', 'src/a.ts']",
      )
    const wildcardModel: ArchitectureDeclarations =
      await ArchitectureRules.declarations(wildcardSource)
    const wildcardReport: ArchitectureFileReport = ArchitectureFiles.check(wildcardModel, [
      'tools/architecture/model.c4',
      'tools/beta/second.ts',
      'README.md',
      'src/a.ts',
    ])
    assert.ok(
      wildcardReport.violations.some((message: string): boolean =>
        message.includes('README.md: 重复归属'),
      ),
    )
    assert.ok(
      wildcardReport.violations.some((message: string): boolean =>
        message.includes('src/a.ts: 重复归属'),
      ),
    )
  }

  private static async duplicates(this: void): Promise<void> {
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source(
        " extra = container 'extra' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { files ['tools/alpha/'] } }",
      ),
    )
    const report: ArchitectureFileReport = ArchitectureFiles.check(
      model,
      ArchitectureFilesTest.files,
    )
    assert.equal(report.violations.length, 1)
    assert.ok(
      report.violations.some(
        (message: string): boolean =>
          message.startsWith('tools/alpha/first.ts: 重复归属 ') &&
          message.includes('app.alpha') &&
          message.includes('extra'),
      ),
    )
    const conflictingOwner: ArchitectureDeclarations = {
      ...model,
      elements: model.elements.map((element: ArchitectureElement): ArchitectureElement =>
        element.id === 'app.alpha' ? { ...element, files: [] } : element,
      ),
    }
    assert.ok(
      ArchitectureFiles.check(conflictingOwner, ArchitectureFilesTest.files).violations.includes(
        'tools/alpha/first.ts: sourcePath 归属 app.alpha 与文件归属 extra 冲突',
      ),
    )
    const sameOwner: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source('').replace(
        "files ['tools/alpha/*.ts']",
        "files ['tools/alpha/*.ts', 'tools/alpha/first.ts']",
      ),
    )
    assert.equal(
      ArchitectureFiles.check(sameOwner, ArchitectureFilesTest.files).violations.length,
      1,
    )
  }

  private static async directories(this: void): Promise<void> {
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source(
        " assets = system 'assets' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { files ['test/data/', 'docs/Registry'] } }",
      ),
    )
    const files: string[] = [
      ...ArchitectureFilesTest.files,
      'test/data/中文 空格/.hidden/file.guid',
      'docs/Registry',
    ]
    assert.deepEqual(ArchitectureFiles.check(model, files).violations, [])
    assert.ok(
      ArchitectureFiles.check(model, [...files, 'test/database/other']).violations.includes(
        'test/database/other: 未在架构模型中登记',
      ),
    )
    assert.ok(
      ArchitectureFiles.check(model, [...files, 'docs/Registry/source.cs']).violations.includes(
        'docs/Registry/source.cs: 未在架构模型中登记',
      ),
    )
  }

  private static async invalidModel(this: void): Promise<void> {
    await assert.rejects(
      ArchitectureRules.declarations(ArchitectureFilesTest.source(" empty = container 'empty'")),
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source(" empty = container 'empty' { metadata { files [] } }"),
      ),
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source(
          " invalid = container 'invalid' { metadata { files ['../outside'] } }",
        ),
      ),
    )
    await assert.rejects(
      ArchitectureRules.declarations(ArchitectureFilesTest.source(' app.alpha -> missing')),
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source('').replace("checks 'selfcheck'", "checks 'unknown'"),
      ),
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source('').replace(
          "files ['tools/alpha/*.ts']",
          "files ['other/*.ts']",
        ),
      ),
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source('').replace(
          "container 'alpha' { #tool\n",
          "container 'alpha' {",
        ),
      ),
      {
        message:
          'app.alpha: 登记文件的元素必须恰好携带一个用途标签（doc/build/test/tool/common/acl）',
      },
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source('').replace(
          "container 'alpha' { #tool\n",
          "container 'alpha' { #tool #doc\n",
        ),
      ),
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source(
          " old = document 'old' { #tool\n metadata { files ['old/'] } }",
        ),
      ),
      { message: 'old: 文档元素的用途必须是 doc' },
    )
  }

  private static async documents(this: void): Promise<void> {
    const source: string = ArchitectureFilesTest.source(
      " old = document 'old' { #doc\n metadata { files ['src/old/*.cs', 'legacy.json'] } }\n app -> old",
    )
    const regular: ArchitectureDeclarations = await ArchitectureRules.declarations(source)
    const files: string[] = [...ArchitectureFilesTest.files, 'src/old/a.cs', 'legacy.json']
    assert.ok(regular.guardedRelativePaths.includes('src/old/*.cs'))
    assert.ok(
      ArchitectureFiles.check(regular, files.slice(0, -1)).violations.some(
        (message: string): boolean => message.includes('legacy.json'),
      ),
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        source.replace("files ['src/old/*.cs'", "sourcePath 'src/old'\n files ['src/old/*.cs'"),
      ),
      { message: 'old: 文档元素不得声明源码或规范检查范围' },
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        source.replace("files ['src/old/*.cs'", "checks 'selfcheck'\n files ['src/old/*.cs'"),
      ),
      { message: 'old: 文档元素不得声明源码或规范检查范围' },
    )
  }

  private static async guardedInputs(this: void): Promise<void> {
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source(
        " build = system 'build' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { files ['package.json'] } }\n" +
          " lock = container 'lock' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { files ['pnpm-lock.yaml'] } }\n app -> build\n build -> lock\n lock -> build",
      ),
    )
    assert.deepEqual(
      new Set(model.guardedRelativePaths),
      new Set([
        ...['tools/architecture/model.c4', 'tools/alpha/*.ts', 'tools/beta/*.ts'],
        'package.json',
        'pnpm-lock.yaml',
      ]),
    )
  }

  private static async lineTagScope(this: void): Promise<void> {
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source(''),
    )
    assert.deepEqual(
      ManualArchitecturePaths.diagnose(
        model,
        TypeScriptSource.parse(
          "// @non-manual-path 整个表达式\nconst value = join('tools/architecture/model.c4', 'tools/alpha')",
          'tools/alpha/first.ts',
        ),
      ),
      [],
    )
    assert.ok(
      ManualArchitecturePaths.diagnose(
        model,
        TypeScriptSource.parse(
          "// @non-manual-path 非紧邻\n\nconst value = join('tools/architecture/model.c4', 'tools/alpha')",
          'tools/alpha/first.ts',
        ),
      ).length > 0,
    )
  }

  private static async snapshot(this: void): Promise<void> {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const rootFullPath: string = mkdtempSync(resolve('_build/tests', 'toolkit-files-'))
    try {
      Git.run(rootFullPath, ['init'])
      mkdirSync(join(rootFullPath, 'tools/alpha'), { recursive: true })
      mkdirSync(join(rootFullPath, 'tools/beta'), { recursive: true })
      mkdirSync(join(rootFullPath, 'specs'), { recursive: true })
      mkdirSync(join(rootFullPath, 'tools/architecture'), { recursive: true })
      const source: string = ArchitectureFilesTest.source('')
      writeFileSync(join(rootFullPath, 'tools/architecture/model.c4'), source)
      writeFileSync(join(rootFullPath, 'tools/alpha/first.ts'), 'export class First {}')
      writeFileSync(join(rootFullPath, 'specs/spec.md'), '# 规范\n')
      Git.run(rootFullPath, ['add', '.'])
      const before: string = Git.run(rootFullPath, ['write-tree'])
      writeFileSync(join(rootFullPath, 'tools/beta/second.ts'), 'export class Second {}')
      const model: ArchitectureDeclarations = await ArchitectureRules.declarations(source)
      const filesBefore: string[] = Git.run(rootFullPath, [
        'ls-tree',
        '-r',
        '--name-only',
        '-z',
        before,
      ])
        .split('\0')
        .filter(Boolean)
      assert.ok(
        ArchitectureFiles.check(model, filesBefore).violations.some((message: string): boolean =>
          message.includes('tools/beta/*.ts'),
        ),
      )
      Git.run(rootFullPath, ['add', '.'])
      const after: string = Git.run(rootFullPath, ['write-tree'])
      const filesAfter: string[] = Git.run(rootFullPath, [
        'ls-tree',
        '-r',
        '--name-only',
        '-z',
        after,
      ])
        .split('\0')
        .filter(Boolean)
      assert.notEqual(before, after)
      assert.deepEqual(ArchitectureFiles.check(model, filesAfter).violations, [])
      assert.equal(CheckArchitectureFiles.run(model, rootFullPath, filesAfter), 0)
      const markedSource: string = source
        .replace('tag doc }', 'tag doc\n tag gap }')
        .replace("alpha = container 'alpha' { #tool", "alpha = container 'alpha' { #tool #gap")
        .replace("sourcePath 'tools/alpha'", "gap '未实现：读取入口缺失' sourcePath 'tools/alpha'")
        .replace(
          'app.alpha -> app.beta',
          "app.alpha -> app.beta #gap { metadata { gap '偏离：交互仍需收敛' } }",
        )
      const marked: ArchitectureDeclarations = await ArchitectureRules.declarations(markedSource)
      const messages: string[] = []
      const report: MockInstance = vi
        .spyOn(process.stderr, 'write')
        .mockImplementation((message: unknown): boolean => {
          messages.push(String(message))
          return true
        })
      try {
        assert.equal(CheckArchitectureFiles.run(marked, rootFullPath, filesAfter), 1)
        assert.deepEqual(messages, [
          'app.alpha: 架构未收敛 #gap: 未实现：读取入口缺失\n',
          'app.alpha->app.beta: 架构未收敛 #gap: 偏离：交互仍需收敛\n',
        ])
      } finally {
        report.mockRestore()
      }
      const todoSource: string = markedSource
        .replace('tag gap }', 'tag gap\n tag todo }')
        .replaceAll('#gap', '#todo')
        .replaceAll("gap '", "todo '")
        .replace('偏离：交互仍需收敛', '未实现：具名读取合同的执行')
      const todo: ArchitectureDeclarations = await ArchitectureRules.declarations(todoSource)
      assert.equal(CheckArchitectureFiles.run(todo, rootFullPath, filesAfter), 0)
      const missingTodoFile: ArchitectureDeclarations = await ArchitectureRules.declarations(
        todoSource.replace("files ['tools/beta/*.ts']", "files ['tools/beta/missing.ts']"),
      )
      assert.equal(CheckArchitectureFiles.run(missingTodoFile, rootFullPath, filesAfter), 1)
      const danglingTodoReference: ArchitectureDeclarations = await ArchitectureRules.declarations(
        todoSource.replace(
          "sourcePath 'tools/alpha'",
          "sourcePath 'tools/alpha' classes ['tools/alpha/first.ts#Missing']",
        ),
      )
      assert.equal(CheckArchitectureFiles.run(danglingTodoReference, rootFullPath, filesAfter), 1)
      const unownedTodoFile: ArchitectureDeclarations = await ArchitectureRules.declarations(
        todoSource.replace("files ['tools/alpha/*.ts']", "files ['tools/alpha/other.ts']"),
      )
      assert.equal(CheckArchitectureFiles.run(unownedTodoFile, rootFullPath, filesAfter), 1)
      assert.equal(
        CheckArchitectureFiles.run(
          {
            ...todo,
            containers: todo.containers.map(
              (container: ArchitectureContainer): ArchitectureContainer => ({
                ...container,
                sourceRelativePath: container.sourceRelativePath + '/missing',
              }),
            ),
          },
          rootFullPath,
          filesAfter,
        ),
        1,
      )
      await assert.rejects(
        ArchitectureRules.declarations(todoSource.replace("todo '未实现：读取入口缺失' ", '')),
        { message: 'app.alpha: #todo 与 metadata.todo 原因必须成对声明' },
      )
      await assert.rejects(
        ArchitectureRules.declarations(markedSource.replace(' #tool #gap', ' #tool')),
        { message: 'app.alpha: #gap 与 metadata.gap 原因必须成对声明' },
      )
      await assert.rejects(
        ArchitectureRules.declarations(markedSource.replace("gap '未实现：读取入口缺失' ", '')),
        { message: 'app.alpha: #gap 与 metadata.gap 原因必须成对声明' },
      )
      await assert.rejects(
        ArchitectureRules.declarations(markedSource.replace('app.beta #gap', 'app.beta')),
        { message: 'app.alpha->app.beta: #gap 与 metadata.gap 原因必须成对声明' },
      )
      assert.equal(
        CheckArchitectureFiles.run(
          {
            ...model,
            containers: model.containers.map(
              (container: ArchitectureContainer): ArchitectureContainer => ({
                ...container,
                sourceRelativePath: container.sourceRelativePath + '/missing',
              }),
            ),
          },
          rootFullPath,
          filesAfter,
        ),
        1,
      )
      WorkspaceFiles.requireStaged(model, rootFullPath)
      writeFileSync(join(rootFullPath, 'tools/beta/ignored.ts'), 'export class Ignored {}')
      expect((): void => {
        WorkspaceFiles.requireStaged(model, rootFullPath)
      }).toThrow('治理输入尚未全部暂存')
      rmSync(join(rootFullPath, 'tools/beta/ignored.ts'))
      const buildSource: string = ArchitectureFilesTest.source(
        " build = container 'build' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { files ['{package.json,pnpm-workspace.yaml}'] } }\n app -> build",
      )
      writeFileSync(join(rootFullPath, 'tools/architecture/model.c4'), buildSource)
      writeFileSync(join(rootFullPath, 'package.json'), 'original')
      writeFileSync(join(rootFullPath, 'pnpm-workspace.yaml'), 'original')
      Git.run(rootFullPath, ['add', '.'])
      const buildRevision: string = Git.run(rootFullPath, ['write-tree'])
      const buildModel: ArchitectureDeclarations = await ArchitectureRules.declarations(buildSource)
      WorkspaceFiles.requireStaged(buildModel, rootFullPath)
      writeFileSync(join(rootFullPath, 'package.json'), 'changed')
      expect((): void => {
        WorkspaceFiles.requireStaged(buildModel, rootFullPath)
      }).toThrow('治理输入尚未全部暂存')
      writeFileSync(join(rootFullPath, 'package.json'), 'original')
      const commit: string = Git.run(rootFullPath, [
        '-c',
        'user.name=Architecture Test',
        '-c',
        'user.email=architecture@example.invalid',
        'commit-tree',
        buildRevision,
        '-m',
        'snapshot fixture',
      ])
      Git.run(rootFullPath, ['update-ref', 'HEAD', commit])
      rmSync(join(rootFullPath, 'package.json'))
      expect((): void => {
        WorkspaceFiles.requireStaged(buildModel, rootFullPath)
      }).toThrow('治理输入尚未全部暂存')
      rmSync(join(rootFullPath, 'tools/beta/second.ts'))
      Git.run(rootFullPath, ['add', '-u'])
      const removed: string = Git.run(rootFullPath, ['write-tree'])
      const removedFiles: string[] = Git.run(rootFullPath, [
        'ls-tree',
        '-r',
        '--name-only',
        '-z',
        removed,
      ])
        .split('\0')
        .filter(Boolean)
      assert.ok(
        ArchitectureFiles.check(model, removedFiles).violations.some((message: string): boolean =>
          message.includes('tools/beta/*.ts'),
        ),
      )
    } finally {
      rmSync(rootFullPath, { recursive: true })
    }
  }

  private static async hiddenInputs(this: void): Promise<void> {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const rootFullPath: string = mkdtempSync(resolve('_build/tests', 'toolkit-hidden-'))
    try {
      Git.run(rootFullPath, ['init'])
      mkdirSync(join(rootFullPath, 'assets'))
      writeFileSync(join(rootFullPath, 'assets/input'), 'original')
      Git.run(rootFullPath, ['add', '.'])
      const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
        ArchitectureFilesTest.source(
          " assets = container 'assets' { #tool\n description '治理实现；不承载产品运行状态'\n metadata { files ['assets/'] } }\n app -> assets",
        ),
      )
      WorkspaceFiles.requireStaged(model, rootFullPath)
      writeFileSync(join(rootFullPath, 'assets/.hidden'), 'new')
      expect((): void => {
        WorkspaceFiles.requireStaged(model, rootFullPath)
      }).toThrow('治理输入尚未全部暂存')
      rmSync(join(rootFullPath, 'assets/.hidden'))
      mkdirSync(join(rootFullPath, 'assets/.nested'))
      writeFileSync(join(rootFullPath, 'assets/.nested/input'), 'new')
      expect((): void => {
        WorkspaceFiles.requireStaged(model, rootFullPath)
      }).toThrow('治理输入尚未全部暂存')
    } finally {
      rmSync(rootFullPath, { recursive: true })
    }
  }

  private static async reviewSummaries(this: void): Promise<void> {
    const projections: string[] = []
    for (const detail of ['first hidden body', 'second hidden body']) {
      const source: string =
        ArchitectureFilesTest.source('').replace(
          "metadata { sourcePath 'tools/alpha'\n directLifecycle 'pure' aggregateLifecycle 'pure' files ['tools/alpha/*.ts'] }",
          "metadata { sourcePath 'tools/alpha'\n directLifecycle 'pure' aggregateLifecycle 'pure' files ['tools/alpha/*.ts'] }\n" +
            "child = container 'Child' { #tool summary 'Child summary' description '" +
            detail +
            "' metadata { files ['tools/child.ts'] }\n" +
            "grandchild = container 'Grandchild' { #tool description '" +
            detail +
            "' metadata { files ['tools/grandchild.ts'] } } }\n",
        ) +
        "\nmodel { extend app.alpha { extra = container 'Extra' { #tool summary 'Extension summary' description '" +
        detail +
        "' metadata { files ['tools/extra.ts'] } } } }\n"
      const model: ArchitectureDeclarations = await ArchitectureRules.declarations(source)
      const projection: ReturnType<ArchitectureDeclarations['reviewTargets']> =
        model.reviewTargets()
      assert.equal(projection, model.reviewTargets())
      const targets: Awaited<typeof projection> = await projection
      projections.push(
        Option.getOrThrow(Option.fromNullishOr(targets.get('app.alpha')))
          .map((target: ArchitectureReviewTarget): string =>
            SourceText.mergeSourceFragments(source, target.fragments),
          )
          .join('\n'),
      )
    }
    assert.equal(projections[0], projections[1])
    const projected: string = Option.getOrThrow(Option.fromNullishOr(projections[0]))
    expect(projected).toContain("description 'Alpha 实现；不拥有 Beta 文件'")
    expect(projected).toContain("child = container 'Child'")
    expect(projected).toContain("summary 'Child summary'")
    expect(projected).toContain("extra = container 'Extra'")
    expect(projected).toContain("summary 'Extension summary'")
    // eslint-disable-next-line toolkit-test-regex/usage -- 核对压缩投影排除子级正文和下钻文件。
    assert.doesNotMatch(projected, /Grandchild|hidden body|tools\/child\.ts|tools\/extra\.ts/)
  }

  private static async hashes(this: void): Promise<void> {
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source(
          " hashed = container 'hashed' { description '缺少站点' metadata { hash 'sha256' } }",
        ),
      ),
      { message: 'hashed: 哈希站点必须登记方法' },
    )
    await assert.rejects(
      ArchitectureRules.declarations(
        ArchitectureFilesTest.source(
          " hashed = container 'hashed' { description '说明用途' metadata { hash 'sha1' classes ['tools/alpha/first.ts#First'] } }",
        ),
      ),
    )
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
      ArchitectureFilesTest.source(
        " hashed = container 'hashed' { description '钉扎说明必须写清用途' metadata { hash 'sha256' privateStaticMethods ['tools/alpha/first.ts#First.digest'] } }",
      ),
    )
    const sites: ReadonlyMap<string, readonly string[]> = model.hashSites()
    const actual: string =
      "import { createHash as compute } from 'node:crypto'\nexport class First { private static digest(): string { return compute('sha256').digest('hex') } }"
    assert.deepEqual(
      HashComputation.missingSites(sites, new Map([['tools/alpha/first.ts', actual]])),
      [],
    )
    for (const source of [
      actual.replace("compute('sha256').digest('hex')", "'unused'"),
      actual.replace('static digest', 'static unrelated'),
    ])
      assert.deepEqual(
        HashComputation.missingSites(sites, new Map([['tools/alpha/first.ts', source]])),
        ['tools/alpha/first.ts#First.digest: 架构登记了哈希站点但源码未计算哈希'],
      )
  }

  static {
    test('架构正文保留直接子级声明和摘要，扩展同样不下钻', ArchitectureFilesTest.reviewSummaries)
    test(
      '外部系统不冒领仓库文件，现役模块不能借外部标记绕过归属',
      ArchitectureFilesTest.externalSystems,
    )
    test('原生职责描述必填，未知架构字段拒绝', ArchitectureFilesTest.responsibilities)
    test('DDD 边界拒绝反向依赖、第二棵正文树和遗漏淘汰责任', async (): Promise<void> => {
      const source: string = ArchitectureFilesTest.source('')
        .replace(
          "sourcePath 'tools/alpha'",
          "sourcePath 'src/alpha' boundedContext 'views' domainLayer 'domain'",
        )
        .replace("files ['tools/alpha/*.ts']", "files ['src/alpha/*.ts']")
        .replace(
          "sourcePath 'tools/beta'",
          "sourcePath 'src/beta' boundedContext 'workspace' domainLayer 'infrastructure'",
        )
        .replace(
          "directLifecycle 'pure' aggregateLifecycle 'pure' files ['tools/beta/*.ts']",
          "directLifecycle 'workspace-file-generation' aggregateLifecycle 'workspace-file-generation' sourceTree ['workspace-file-generation', '正文', '同代读取', '换代释放'] files ['src/beta/*.ts']",
        )
      const model: ArchitectureDeclarations = await ArchitectureRules.declarations(source)
      const rejected: readonly string[] = ArchitectureLifecycleValidation.domainViolations(model)
      assert.ok(rejected.includes('app.alpha->app.beta: 领域层只能依赖领域模型与共享内核'))
      assert.ok(rejected.includes('app.alpha->app.beta: 视图必须经实体聚合入口访问工程和提交变更'))
      const valid: string = source.replace(
        "boundedContext 'views' domainLayer 'domain'",
        "boundedContext 'workspace' domainLayer 'application'",
      )
      assert.deepEqual(
        ArchitectureLifecycleValidation.domainViolations(
          await ArchitectureRules.declarations(valid),
        ),
        [],
      )
      const duplicate: string = valid.replace(
        "domainLayer 'application'",
        "domainLayer 'infrastructure' sourceTree ['workspace-file-generation', '副本', '绕开文件服务', '换代释放']",
      )
      assert.ok(
        ArchitectureLifecycleValidation.domainViolations(
          await ArchitectureRules.declarations(duplicate),
        ).some((message: string): boolean => message.includes('第二棵文件正文树')),
      )
      await assert.rejects(ArchitectureRules.declarations(valid.replace(", '换代释放'", '')))
    })
    test('架构模块生命周期字段必须显式且一致', ArchitectureFilesTest.lifecycleDeclarations)
    test('入口与真实符号绑定遵循源码容器边界', ArchitectureFilesTest.bindings)
    test('文件登记双向覆盖，父级不隐含放行', ArchitectureFilesTest.coverage)
    test('跨元素与同元素重复登记均拒绝', ArchitectureFilesTest.duplicates)
    test('显式目录覆盖隐藏文件，gitlink 不展开', ArchitectureFilesTest.directories)
    test('模型拒绝悬空声明、非法路径和关联', ArchitectureFilesTest.invalidModel)
    test('旧代码按原路径登记为文档并保留模型关联', ArchitectureFilesTest.documents)
    test('受检输入由归属和依赖闭包派生', ArchitectureFilesTest.guardedInputs)
    test('行级路径豁免只覆盖紧邻下一行表达式', ArchitectureFilesTest.lineTagScope)
    test('文件增删以 Git 快照为准，未暂存文件不能补齐声明', ArchitectureFilesTest.snapshot)
    test('目录声明中的隐藏文件与隐藏目录同受快照保护', ArchitectureFilesTest.hiddenInputs)
    test('哈希站点必须登记说明和方法，白名单以外的计算一律拒绝', ArchitectureFilesTest.hashes)
  }
}
