import { CheckArchitecture } from '@lilysandros/requirements-trace/CheckArchitecture'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempDisposableSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { supportCodeLibraryBuilder } from '@cucumber/cucumber'
import {
  ArchitectureRules,
  type ArchitectureElement,
  type ArchitectureDeclarations,
} from '@lilysandros/requirements-trace/ArchitectureRules'
import { ArchitectureFiles } from '@lilysandros/requirements-trace/ArchitectureFiles'
import { Option } from 'effect'
import {
  ArchitectureProject,
  type ArchitectureSnapshot,
} from '@lilysandros/requirements-trace/ArchitectureProject'
import { BddGitFixture } from './BddGitFixture.ts'
import { CheckArchitectureFiles } from '../../../tools/cli/architecture/CheckArchitecture.ts'
import { CheckGitlink } from '../../../tools/cli/checks/CheckGitlink.ts'
import { CheckTask } from '../../../tools/cli/checks/CheckTask.ts'
import { CheckWorkspaceHygiene } from '../../../tools/cli/checks/CheckWorkspaceHygiene.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { StructuralRules } from '../../../tools/governance/coding/eslint/StructuralRules.ts'
import ts from 'typescript'
import { Linter } from 'eslint'
import { javaStyle } from 'ts-java-rules'
import { CodebaseConfiguration } from '../../../tools/governance/coding/eslint/CodebaseConfiguration.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'
import {
  WorkspaceTree,
  type WorkspaceTreeEntry,
} from '@lilysandros/requirements-trace/WorkspaceTree'

interface ArchitectureStepRegistration {
  readonly When: typeof supportCodeLibraryBuilder.methods.When
  readonly Then: typeof supportCodeLibraryBuilder.methods.Then
}

interface DependenciesWorld {
  statuses: readonly number[]
}

interface SourcePackageWorld {
  violations: readonly string[]
}

interface ArchitectureViewWorld {
  snapshot: ArchitectureSnapshot
  repositoryFullPath: string
}

interface SnapshotWorld {
  committed: ArchitectureSnapshot
  working: ArchitectureSnapshot
  taskStatus: number
  committedTaskStatus: number
}

interface TypeScriptGraphWorld {
  configs: readonly string[]
  source: readonly string[]
}

interface SkillTreeWorld {
  normalStatus: number
  staleStatus: number
  skillEntries: readonly WorkspaceTreeEntry[]
  ignoredReference: string
}

export class ArchitectureBehaviorSteps {
  private static readonly model: string = `
    specification { element system
      element container
      tag tool
    }
    model {
      app = system 'app' {
        description '检查来源'
        metadata { sourcePath 'tools' checks 'selfcheck' componentDependencyLimit '1' }
        consumer = container 'consumer' { #tool
          description '引用入口'
          metadata { sourcePath 'tools/consumer' files ['tools/consumer/*.ts'] }
        }
        library = container 'library' { #tool
          description '公开库'
          metadata { sourcePath 'tools/library' files ['tools/library/*.ts'] publicFiles ['tools/library/api.ts'] }
        }
      }
      app.consumer -> app.library
    }
  `

  private constructor() {}

  private static lint(source: string, rules: readonly string[]): string[] {
    const result: Linter.LintMessage[] = new Linter().verify(
      source,
      javaStyle({ ...CodebaseConfiguration.style, typed: false }),
      'src/example/entry.ts',
    )
    return result.flatMap((item: Linter.LintMessage): string[] =>
      item.ruleId !== null && rules.includes(item.ruleId)
        ? [item.ruleId + '@' + String(item.line)]
        : [],
    )
  }

  public static register(steps: ArchitectureStepRegistration): void {
    steps.When(
      '架构门禁检查同名端口的服务、错层适配器、错名实现和未实现端口的类',
      async function (this: SourcePackageWorld): Promise<void> {
        const model: ArchitectureDeclarations = await ArchitectureRules.declarations(
          ArchitectureBehaviorSteps.model.replace(
            "sourcePath 'tools/library'",
            "sourcePath 'tools/library' domainLayer 'application' applicationServices ['tools/library/api.ts#ReadService', 'tools/library/api.ts#ReadAdapter', 'tools/library/api.ts#WriteService', 'tools/library/api.ts#SaveService']",
          ),
        )
        this.violations = ArchitectureFiles.codeReferences(
          model,
          new Map([
            [
              'tools/library/api.ts',
              'export interface ReadPort {} export interface SavePort {} export class ReadService implements ReadPort {} export class ReadAdapter implements ReadPort {} export class WriteService implements ReadPort {} export class SaveService {}',
            ],
          ]),
        )
      },
    )
    steps.Then('只有应用层的同名服务通过端口检查', function (this: SourcePackageWorld): void {
      assert.deepEqual(
        this.violations,
        ['ReadAdapter', 'WriteService', 'SaveService'].map(
          (name: string): string =>
            'app.library: applicationServices 必须匹配所属层和同名 Port 接口及实现: tools/library/api.ts#' +
            name,
        ),
      )
    })

    steps.When(
      '正式架构入口载入当前仓库模型',
      async function (this: ArchitectureViewWorld): Promise<void> {
        this.repositoryFullPath = resolve('.')
        this.snapshot = await ArchitectureProject.load(this.repositoryFullPath, Option.none())
      },
    )
    steps.Then('架构文件和入门视图检查通过', function (this: ArchitectureViewWorld): void {
      const { model, files }: ArchitectureSnapshot = this.snapshot
      assert.equal(CheckArchitectureFiles.run(model, this.repositoryFullPath, files), 0)
    })
    steps.When(
      '分别对齐、移走及隐藏一个源码模块的架构声明，再去掉首页标记',
      async function (this: DependenciesWorld): Promise<void> {
        const moduleRelativePath: string = 'tools/architecture/product/module.c4'
        const viewRelativePath: string = 'tools/architecture/views.c4'
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([
            ...ArchitectureBehaviorSteps.sources,
            [
              'tools/architecture/model.c4',
              `specification { element system element container tag tool tag build }
              model {
                app = system '检查应用' {
                  description '组织正式检查输入'
                  metadata { sourcePath 'tools' checks 'selfcheck' }
                  configuration = container '配置' {
                    #build
                    description '工作区与架构输入'
                    metadata { files ['tools/architecture/**/*.c4', 'src/product/package.json'] }
                  }
                  consumer = container '引用方' {
                    #tool
                    description '读取公开能力'
                    metadata { sourcePath 'tools/consumer' directLifecycle 'pure' aggregateLifecycle 'pure' files ['tools/consumer/*.ts'] }
                  }
                  library = container '库' {
                    #tool
                    description '交付公开能力'
                    metadata { sourcePath 'tools/library' directLifecycle 'pure' aggregateLifecycle 'pure' files ['tools/library/*.ts'] }
                  }
                }
                app.consumer -> app.library
              }`,
            ],
            ['src/product/package.json', '{"name":"product"}'],
            ['src/product/index.ts', "export { Value } from '../../tools/library/api.ts'\n"],
            [
              moduleRelativePath,
              `model {
                product = container '产品入口' {
                  #tool
                  description '交付库计算结果'
                  metadata { sourcePath 'src/product' boundedContext 'product' domainLayer 'presentation' directLifecycle 'pure' aggregateLifecycle 'pure' files ['src/product/*.ts'] }
                }
                product -> app.library '读取公开值'
              }`,
            ],
            [
              viewRelativePath,
              'specification { tag onboarding } views { view index { #onboarding include product, app.library } }',
            ],
          ]),
        )
        const aligned: ArchitectureSnapshot = await ArchitectureProject.load(
          fixture.path,
          Option.none(),
        )
        const moduleFullPath: string = join(fixture.path, moduleRelativePath)
        // @non-manual-path 使用夹具中故意错误的声明位置验证正式目录检查。
        const movedFullPath: string = join(fixture.path, 'tools/architecture/wrong.c4')
        renameSync(moduleFullPath, movedFullPath)
        const moved: ArchitectureSnapshot = await ArchitectureProject.load(
          fixture.path,
          Option.none(),
        )
        renameSync(movedFullPath, moduleFullPath)
        writeFileSync(
          join(fixture.path, viewRelativePath),
          'specification { tag onboarding } views { view index { #onboarding include app.consumer, app.library } }',
        )
        const hidden: ArchitectureSnapshot = await ArchitectureProject.load(
          fixture.path,
          Option.none(),
        )
        assert.deepEqual(hidden.model.onboardingModuleViolations, [
          '从架构首页无法查看源码模块：product (src/product)',
        ])
        writeFileSync(
          join(fixture.path, viewRelativePath),
          'views { view index { include product, app.library } }',
        )
        const unmarked: ArchitectureSnapshot = await ArchitectureProject.load(
          fixture.path,
          Option.none(),
        )
        this.statuses = [
          CheckArchitectureFiles.run(aligned.model, fixture.path, aligned.files),
          CheckArchitectureFiles.run(moved.model, fixture.path, moved.files),
          CheckArchitectureFiles.run(hidden.model, fixture.path, hidden.files),
          CheckArchitectureFiles.run(unmarked.model, fixture.path, unmarked.files),
        ]
      },
    )
    steps.Then(
      '对齐时通过，目录漂移、导航遗漏和去掉首页标记均被拒绝',
      function (this: DependenciesWorld): void {
        assert.deepEqual(this.statuses, [0, 1, 1, 1])
      },
    )
    steps.When(
      '检查包内已有源码且新增 {string} 的产品目录',
      function (this: SourcePackageWorld, addedRelativePath: string): void {
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([
            ['src/product/package.json', '{"name":"product"}'],
            ['src/product/index.ts', 'export const value = 1\n'],
            [addedRelativePath, 'export const extra = 2\n'],
          ]),
        )
        this.violations = CheckArchitectureFiles.checkSourcePackageShape(
          ArchitectureProject.worktreeFiles(fixture.path),
        )
      },
    )
    steps.Then('顶层包形状检查通过', function (this: SourcePackageWorld): void {
      assert.deepEqual(this.violations, [])
    })
    steps.Then(
      '顶层包形状检查报告 {string}',
      function (this: SourcePackageWorld, diagnostic: string): void {
        assert.deepEqual(this.violations, [diagnostic])
      },
    )
    steps.When(
      '架构门禁分别检查脱离入口和接回入口的包内模块组',
      { timeout: 30_000 },
      async function (this: DependenciesWorld): Promise<void> {
        const entryRelativePath: string = 'src/product/module/entry.ts'
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([
            ...ArchitectureBehaviorSteps.sources,
            ['tsconfig.json', '{}'],
            ['src/product/package.json', '{"name":"product"}'],
            [
              'tools/product.c4',
              `model {
              product = system '产品' {
                description '部署包'
                module = container '模块' {
                  #tool
                  description '从入口交付产品能力'
                  metadata {
                    sourcePath 'src/product/module'
                    files ['src/product/module/*.ts']
                    entries ['${entryRelativePath}']
                  }
                }
              }
            }`,
            ],
            [entryRelativePath, 'export const entry = 1\n'],
            ['src/product/module/detached.ts', "export { value } from './value.ts'\n"],
            ['src/product/module/value.ts', 'export const value = 2\n'],
          ]),
        )
        this.statuses = await ArchitectureBehaviorSteps.checkDependencyEdit(
          fixture.path,
          entryRelativePath,
          "export { value } from './detached.ts'\n",
        )
      },
    )
    steps.Then(
      '脱离入口的模块组检查失败，接回入口后通过',
      function (this: DependenciesWorld): void {
        assert.deepEqual(this.statuses, [1, 0])
      },
    )
    steps.When(
      '架构门禁依次检查导向库公开文件和库内部文件的真实别名导入',
      { timeout: 30_000 },
      async function (this: DependenciesWorld): Promise<void> {
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([
            ...ArchitectureBehaviorSteps.sources,
            [
              'tsconfig.json',
              '{"compilerOptions":{"module":"NodeNext","moduleResolution":"NodeNext","allowImportingTsExtensions":true,"noEmit":true,"baseUrl":".","ignoreDeprecations":"6.0","paths":{"@fixture/*":["tools/library/*.ts"]}}}',
            ],
            ['tools/consumer/entry.ts', "export { Value } from '@fixture/api'"],
          ]),
        )
        this.statuses = await ArchitectureBehaviorSteps.checkDependencyEdit(
          fixture.path,
          'tools/consumer/entry.ts',
          "export { Value } from '@fixture/internal'",
        )
      },
    )
    steps.Then(
      '通过公开文件的架构检查返回 {int}，访问内部文件返回 {int}',
      function (this: DependenciesWorld, allowed: number, rejected: number): void {
        assert.deepEqual(this.statuses, [allowed, rejected])
      },
    )
    steps.When(
      '对同一组真实导入分别使用合格与超限的分层预算',
      async function (this: DependenciesWorld): Promise<void> {
        const architectureRelativePath: string = 'tools/architecture/model.c4'
        const model: string = ArchitectureBehaviorSteps.model
          .replace(
            "componentDependencyLimit '1'",
            "componentDependencyLimit '1' componentFanInLimit '2' componentWidthLimit '3' componentDepthLimit '1'",
          )
          .replace(
            '        library =',
            `        second = container 'second' { #tool
            description '第二个调用方'
            metadata { sourcePath 'tools/second' files ['tools/second/*.ts'] }
          }
        library =`,
          )
          .replace(
            '      app.consumer -> app.library',
            `      app.consumer -> app.library
      app.second -> app.library
      app.library -> core.value
      core = system 'core' {
        description '底层常量'
        value = container 'value' { #tool
          description '独立常量'
          metadata { sourcePath 'tools/value' files ['tools/value/*.ts'] }
        }
      }`,
          )
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([
            ...ArchitectureBehaviorSteps.sources,
            [architectureRelativePath, model],
            ['tsconfig.json', '{}'],
            ['tools/second/entry.ts', "export { Value } from '../library/api.ts'"],
            ['tools/value/index.ts', 'export const base = 1'],
            [
              'tools/library/internal.ts',
              "import { base } from '../value/index.ts'; export class Value { public static readonly number = base }",
            ],
          ]),
        )
        const variants: readonly string[] = [
          model,
          model.replace("componentFanInLimit '2'", "componentFanInLimit '1'"),
          model.replace("componentWidthLimit '3'", "componentWidthLimit '2'"),
          model
            .replace('core.value', 'core.constants.value')
            .replace(
              '        value = container',
              "        constants = container '常量模块' { description '常量分组'\n        value = container",
            )
            .replace(
              "files ['tools/value/*.ts'] }\n        }",
              "files ['tools/value/*.ts'] }\n        } }",
            ),
        ]
        const statuses: number[] = []
        for (const variant of variants) {
          writeFileSync(join(fixture.path, architectureRelativePath), variant)
          const { model: declarations, files }: ArchitectureSnapshot =
            await ArchitectureProject.load(fixture.path, Option.none())
          statuses.push(await CheckArchitecture.run(declarations, fixture.path, files))
        }
        this.statuses = statuses
      },
    )
    steps.Then(
      '合格结构通过，扇入、直属分支或深度超限均失败',
      function (this: DependenciesWorld): void {
        assert.deepEqual(this.statuses, [0, 1, 1, 1])
      },
    )
    steps.When(
      '正式架构门禁对同一真实依赖分别检查扁平分组和两组内聚划分',
      async function (this: DependenciesWorld): Promise<void> {
        const models: readonly string[] = [
          ArchitectureBehaviorSteps.scoreModel(false),
          ArchitectureBehaviorSteps.scoreModel(true),
        ]
        const relativePath: string = 'tools/architecture/model.c4'
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([
            [relativePath, Option.getOrThrow(Option.fromUndefinedOr(models[0]))],
            ['tsconfig.json', '{}'],
            ['src/score/a/value.ts', 'export const a = 1'],
            ['src/score/b/value.ts', "export { a } from '../a/value.ts'"],
            ['src/score/c/value.ts', 'export const c = 2'],
            ['src/score/d/value.ts', "export { c } from '../c/value.ts'"],
          ]),
        )
        const statuses: number[] = []
        for (const modelText of models) {
          writeFileSync(join(fixture.path, relativePath), modelText)
          const { model, files }: ArchitectureSnapshot = await ArchitectureProject.load(
            fixture.path,
            Option.none(),
          )
          statuses.push(
            await CheckArchitecture.run(
              model,
              fixture.path,
              files,
              false,
              false,
              Option.some(CheckArchitectureFiles.solverRoot),
            ),
          )
        }
        this.statuses = statuses
      },
    )
    steps.Then('扁平结构因候选分差失败，内聚划分通过', function (this: DependenciesWorld): void {
      assert.deepEqual(this.statuses, [1, 0])
    })
    steps.When(
      '向已暂存架构之外的工作树增加实现模块，并在新源码中使用业务 Wasm 路径',
      { timeout: 30_000 },
      async function (this: SnapshotWorld): Promise<void> {
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          ArchitectureBehaviorSteps.sources,
        )
        const tree: string = Git.run(fixture.path, ['write-tree'], false)
        // @non-manual-path 夹具在暂存后显式添加一个架构文件。
        writeFileSync(
          join(fixture.path, 'tools/extra.c4'),
          `model { extend app { extra = container 'extra' {
            #tool description '新增受检实现'
            metadata { sourcePath 'tools/extra' files ['tools/extra/*.ts'] }
          } } }`,
        )
        // @non-manual-path 创建新架构模块的单个夹具目录。
        mkdirSync(join(fixture.path, 'tools/extra'))
        // @non-manual-path 新工作树模块的单个违规夹具文件。
        writeFileSync(
          join(fixture.path, 'tools/extra/entry.ts'),
          "export { ToolkitKernel } from './ToolkitKernel.wasm'",
        )
        const [working, committed]: readonly [ArchitectureSnapshot, ArchitectureSnapshot] =
          await ArchitectureProject.compare(fixture.path, tree)
        this.working = working
        this.committed = committed
        this.taskStatus = CheckTask.run(this.working.model, fixture.path, this.working.files)
        this.committedTaskStatus = CheckTask.run(
          this.committed.model,
          fixture.path,
          this.committed.files,
        )
      },
    )
    steps.Then(
      '新模块和源码只出现在工作树快照，逐文件治理只拒绝工作树的违规输入',
      function (this: SnapshotWorld): void {
        assert.ok(
          this.working.model.elements.some(
            (element: ArchitectureElement): boolean => element.id === 'app.extra',
          ),
        )
        assert.ok(this.working.files.includes('tools/extra/entry.ts'))
        assert.ok(
          this.committed.model.elements.every(
            (element: ArchitectureElement): boolean => element.id !== 'app.extra',
          ),
        )
        assert.ok(!this.committed.files.includes('tools/extra/entry.ts'))
        assert.equal(this.taskStatus, 1)
        assert.equal(this.committedTaskStatus, 0)
      },
    )
    steps.When(
      '检查下列业务 TypeScript 同时引入独立配置和第二套编译产物',
      function (this: TypeScriptGraphWorld, source: string): void {
        this.configs = CheckWorkspaceHygiene.verify(
          ['tsconfig.json', 'src/example/tsconfig.build.json', 'test/data/tsconfig.json'],
          [],
        )
        this.source = StructuralRules.check(
          TypeScriptSource.parse(source, 'src/example/entry.ts'),
          true,
        )
      },
    )
    steps.Then(
      '单一工程门禁仅拒绝业务目录的额外配置，结构门禁拒绝业务 Wasm 导入',
      function (this: TypeScriptGraphWorld): void {
        assert.deepEqual(this.configs, [
          'src/example/tsconfig.build.json: TypeScript 工程只使用根 tsconfig.json',
        ])
        assert.deepEqual(this.source, [
          'src/example/entry.ts:1: no-business-wasm 业务计算只保留 TypeScript 实现，禁止恢复 AssemblyScript、ToolkitKernel 或 toolkitWasm 双路径。',
        ])
      },
    )
    steps.When(
      '以空基线检查下列 TypeScript 成员访问',
      function (this: TypeScriptGraphWorld, source: string): void {
        this.source = ArchitectureBehaviorSteps.lint(source, ['java-style/no-reflection'])
      },
    )
    steps.Then('新增的两处成员反射被拒绝', function (this: TypeScriptGraphWorld): void {
      assert.deepEqual(this.source, ['java-style/no-reflection@1', 'java-style/no-reflection@2'])
    })
    steps.When(
      '执行静态结构规则检查下列 TypeScript 的空值兜底',
      function (this: TypeScriptGraphWorld, source: string): void {
        this.source = ArchitectureBehaviorSteps.lint(source, ['java-style/require-fallback-reason'])
      },
    )
    steps.When(
      '以空基线执行静态结构规则检查下列 TypeScript',
      function (this: TypeScriptGraphWorld, source: string): void {
        this.source = ArchitectureBehaviorSteps.lint(source, [
          'java-style/no-reflection',
          'java-style/no-internal-unknown',
          'java-style/catch-dispatch',
        ])
      },
    )
    steps.Then(
      '静态结构诊断按顺序出现在 {string}',
      function (this: TypeScriptGraphWorld, expected: string): void {
        assert.deepEqual(this.source, expected.split(' '))
      },
    )
    steps.When(
      /^对下列同一 TypeScript Program 执行(受检异常|字段可空性)检查$/,
      function (this: TypeScriptGraphWorld, rule: string, text: string): void {
        const sampleFullPath: string = resolve('src/checked-exception-scenario.ts')
        const options: ts.CompilerOptions = {
          strict: true,
          target: ts.ScriptTarget.Latest,
          module: ts.ModuleKind.NodeNext,
          moduleResolution: ts.ModuleResolutionKind.NodeNext,
          noEmit: true,
        }
        const original: ts.CompilerHost = ts.createCompilerHost(options)
        const host: ts.CompilerHost = {
          ...original,
          fileExists: (fileName: string): boolean =>
            resolve(fileName) === sampleFullPath || original.fileExists(fileName),
          getSourceFile: (
            fileName: string,
            languageVersion: ts.ScriptTarget,
          ): ReturnType<ts.CompilerHost['getSourceFile']> =>
            resolve(fileName) === sampleFullPath
              ? ts.createSourceFile(fileName, text, languageVersion, true)
              : original.getSourceFile(fileName, languageVersion),
        }
        const program: ts.Program = ts.createProgram(
          [sampleFullPath, resolve('src/toolkit/foundation/failures/Failure.ts')],
          options,
          host,
        )
        const messages: Linter.LintMessage[] = new Linter().verify(
          text,
          CodebaseConfiguration.javaStyle(
            ['src/checked-exception-scenario.ts'],
            [],
            Option.some({ programs: [program] }),
          ),
          sampleFullPath,
        )
        assert.deepEqual(
          messages.filter((item: Linter.LintMessage): boolean => item.fatal === true),
          [],
        )
        const source: ts.SourceFile = Option.getOrThrow(
          Option.fromUndefinedOr(program.getSourceFile(sampleFullPath)),
        )
        if (rule === '字段可空性') {
          assert.deepEqual(
            program
              .getSemanticDiagnostics(source)
              .map((issue: ts.Diagnostic): ts.Diagnostic['messageText'] => issue.messageText),
            [],
          )
          this.source = messages
            .filter(
              (item: Linter.LintMessage): boolean =>
                item.ruleId === 'java-style/no-redundant-option',
            )
            .map((item: Linter.LintMessage): string => String(item.line))
          return
        }
        this.source = messages.flatMap((item: Linter.LintMessage): string[] =>
          item.ruleId === 'java-style/checked-exceptions' ? [item.ruleId + ' ' + item.message] : [],
        )
      },
    )
    steps.Then(
      '仅第 {string} 行的字段被判定为恒有值',
      function (this: TypeScriptGraphWorld, lines: string): void {
        assert.deepEqual(this.source, lines.split(' '))
      },
    )
    steps.Then(
      '有效传播与消费无诊断，invalidOrder 和 missingElse 均报告受检异常违规',
      function (this: TypeScriptGraphWorld): void {
        assert.deepEqual(this.source, [
          'java-style/checked-exceptions 异常分支必须按具体派生类型到父类型排列。',
          'java-style/checked-exceptions 缺少覆盖 DetailedDataFailure 的 JSDoc @throws 契约。',
          'java-style/checked-exceptions 受检异常捕获必须使用按类型分派并以直接重抛收尾的 if 链。',
        ])
      },
    )
    steps.When(
      '将正式技能正文与忽略规则放入隔离 Git 索引，并在参考目录加入可选资料',
      function (this: SkillTreeWorld): void {
        const skillRelativePath: string = 'res/QuillKit/SKILL.md'
        const referenceRelativePath: string = 'docs/reference/material.md'
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([
            [skillRelativePath, readFileSync(skillRelativePath, 'utf8')],
            ['.gitignore', readFileSync('.gitignore', 'utf8')],
          ]),
        )
        // @non-manual-path 在隔离夹具中放置仓外资料，验证 Git 无需将其纳入索引。
        mkdirSync(join(fixture.path, 'docs/reference'), { recursive: true })
        writeFileSync(join(fixture.path, referenceRelativePath), '# 可选资料\n')
        const tree: string = Git.run(fixture.path, ['write-tree'], false)
        this.normalStatus = CheckGitlink.run(fixture.path, tree)
        this.skillEntries = WorkspaceTree.list(fixture.path, tree, [skillRelativePath])
        this.ignoredReference = Git.run(
          fixture.path,
          ['check-ignore', referenceRelativePath],
          false,
        )
        writeFileSync(
          join(fixture.path, '.gitmodules'),
          '[submodule "quillkit"]\n path = res/QuillKit\n url = ../skill.git\n',
        )
        Git.run(fixture.path, ['add', '.gitmodules'], false)
        this.staleStatus = CheckGitlink.run(
          fixture.path,
          Git.run(fixture.path, ['write-tree'], false),
        )
      },
    )
    steps.Then(
      '正式子模块检查通过，技能正文进入索引，参考资料被 Git 忽略',
      function (this: SkillTreeWorld): void {
        assert.equal(this.normalStatus, 0)
        assert.equal(this.skillEntries.length, 1)
        assert.partialDeepStrictEqual(this.skillEntries[0], {
          mode: '100644',
          relativePath: 'res/QuillKit/SKILL.md',
        })
        assert.equal(this.ignoredReference, 'docs/reference/material.md')
      },
    )
    steps.Then(
      '为普通技能目录留下旧的子模块登记会被正式检查拒绝',
      function (this: SkillTreeWorld): void {
        assert.equal(this.staleStatus, 1)
      },
    )
  }

  private static async checkDependencyEdit(
    fixtureFullPath: string,
    entryRelativePath: string,
    editedSource: string,
  ): Promise<readonly number[]> {
    const { model, files }: ArchitectureSnapshot = await ArchitectureProject.load(
      fixtureFullPath,
      Option.none(),
    )
    const before: number = await CheckArchitecture.run(model, fixtureFullPath, files)
    writeFileSync(join(fixtureFullPath, entryRelativePath), editedSource)
    return [before, await CheckArchitecture.run(model, fixtureFullPath, files)]
  }

  private static scoreModel(grouped: boolean): string {
    const [a, b, c, d]: string[] = ['a', 'b', 'c', 'd'].map(
      (id: string): string => `${id} = container '${id}' {
        #tool
        description '独立源码组件'
        metadata { sourcePath 'src/score/${id}' files ['src/score/${id}/*.ts'] }
      }`,
    )
    const leaves: string = grouped
      ? `left = container 'left' { description '第一组' ${a} ${b} }
         right = container 'right' { description '第二组' ${c} ${d} }`
      : `${a} ${b} ${c} ${d}`
    const left: string = grouped ? 'toolkit.left' : 'toolkit'
    const right: string = grouped ? 'toolkit.right' : 'toolkit'
    return `specification { element system
      element container
      tag tool
    }
    model {
      tools = system 'tools' {
        #tool
        description '检查配置'
        metadata { sourcePath 'tools' checks 'selfcheck' componentDependencyLimit '4'
          componentFanInLimit '4' componentWidthLimit '4' componentDepthLimit '3'
          files ['tools/architecture/*.c4'] }
      }
      toolkit = system 'Toolkit' { description '真实源码分组' ${leaves} }
      ${left}.b -> ${left}.a
      ${right}.d -> ${right}.c
    }`
  }

  private static readonly sources: ReadonlyMap<string, string> = new Map([
    ['tools/architecture/model.c4', ArchitectureBehaviorSteps.model],
    ['tools/consumer/entry.ts', "export { Value } from '../library/api.ts'"],
    ['tools/library/api.ts', "export { Value } from './internal.ts'"],
    ['tools/library/internal.ts', 'export class Value { private constructor() {} }'],
  ])
}
