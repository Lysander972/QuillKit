import {
  appendFile,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Option } from 'effect'
import { parse, stringify } from 'smol-toml'
import type { GherkinBlock } from '../../../tools/cli/requirements/ExecutableRequirements.ts'
import type { RequirementSteps } from '../../../tools/cli/requirements/RequirementSteps.ts'
import { ExecutableRequirements } from '../../../tools/cli/requirements/ExecutableRequirements.ts'
import { RequirementsCli } from '../../../tools/cli/requirements/RequirementsCli.ts'
import { CommandDiagnosticsFailure } from '../../../tools/cli/CommandDiagnosticsFailure.ts'
import assert from 'node:assert/strict'
import { RequirementsBddMode } from '../../../tools/cli/requirements/ExecutableRequirements.ts'
import {
  BddDesign,
  RequirementsBddCoverage,
} from '../../../tools/cli/requirements/RequirementsBddCoverage.ts'
import { ConversionBehaviorSteps } from '../../bdd/domain/ConversionBehaviorSteps.ts'
import {
  RequirementsSphinx,
  type RequirementsGraphBuild,
} from '../../../tools/cli/requirements/RequirementsSphinx.ts'
import {
  RequirementsGraphReader,
  type RequirementsGraph,
} from '../../../tools/cli/requirements/RequirementsGraph.ts'

export class ExecutableRequirementsTests {
  private constructor() {}

  private static async expectDiagnostic(result: Promise<number>, text: string): Promise<void> {
    await assert.rejects(result, (failure: unknown): boolean => {
      assert.ok(failure instanceof CommandDiagnosticsFailure)
      assert.equal(failure.code, 'executable-requirements-diagnostics')
      assert.ok(failure.details.diagnostics.some((item: string): boolean => item.includes(text)))
      return true
    })
  }
  private static async fixture(
    this: void,
    source: string,
    check: (projectFullPath: string) => Promise<void>,
  ): Promise<void> {
    await mkdir(resolve('_build/tests'), { recursive: true })
    const projectFullPath: string = await mkdtemp(resolve('_build/tests/bdd-'))
    try {
      await mkdir(join(projectFullPath, 'requirements'))
      await copyFile(
        'requirements/pyproject.toml',
        join(projectFullPath, 'requirements/pyproject.toml'),
      )
      await copyFile('requirements/uv.lock', join(projectFullPath, 'requirements/uv.lock'))
      await writeFile(
        join(projectFullPath, 'requirements/conf.py'),
        [
          'extensions = ["sphinx_needs"]',
          'root_doc = "spec"',
          'exclude_patterns = [".venv/**"]',
          'needs_types = [{"directive": "design", "title": "Design", "prefix": "", "color": "#ffffff", "style": "node"}]',
          'needs_id_regex = "^[0-9a-f-]+$"',
          'def setup(app):',
          '    app.add_config_value("toolkit_sources_file", "", "env")',
        ].join('\n'),
      )
      await writeFile(join(projectFullPath, 'requirements/spec.rst'), source)
      await check(projectFullPath)
    } finally {
      await rm(projectFullPath, { recursive: true, force: true })
    }
  }

  private static design(this: void, source: string, language: string = 'gherkin'): string {
    return `.. design:: 测试\n   :id: 11111111-1111-4111-8111-111111111111\n\n   .. code-block:: ${language}\n\n${source
      .split('\n')
      .map((line: string): string => '      ' + line)
      .join('\n')}\n`
  }

  static {
    const repositoryFullPath: string = resolve('.')
    const needId: string = '11111111-1111-4111-8111-111111111111'
    const feature: string =
      '# language: zh-CN\n功能: 中文规范\n  场景: 校验路径\n    当 校验工程相对路径 "地图/123/code"\n    那么 路径校验成功并返回 "地图/123/code"'
    const fixture: typeof ExecutableRequirementsTests.fixture = ExecutableRequirementsTests.fixture
    const design: typeof ExecutableRequirementsTests.design = ExecutableRequirementsTests.design
    describe('RST executable requirements', (): void => {
      it('counts expanded examples with both action and outcome', async (): Promise<void> => {
        const source: string = [
          '# language: zh-CN',
          '功能: 场景计量',
          '  场景: 只有动作',
          '    当 校验工程相对路径 "地图/123/code"',
          '  场景: 只有结果',
          '    那么 路径校验成功并返回 "地图/123/code"',
          '  场景大纲: 路径',
          '    当 校验工程相对路径 "<路径>"',
          '    那么 路径校验成功并返回 "<路径>"',
          '    例子:',
          '      | 路径         |',
          '      | 地图/123/code |',
          '      | 地图/456/code |',
        ].join('\n')
        await fixture(design(source), async (projectFullPath: string): Promise<void> => {
          const suite: Awaited<ReturnType<typeof ExecutableRequirements.parseFiles>> =
            await ExecutableRequirements.parseFiles(
              repositoryFullPath,
              ['requirements/spec.rst'],
              projectFullPath,
            )
          assert.equal(suite.scenarios.get(needId), 2)
          await writeFile(
            join(projectFullPath, 'requirements/ubproject.toml'),
            stringify({
              ...parse(await readFile('requirements/ubproject.toml', 'utf8')),
              source: { dir: '.', include: ['spec.rst'] },
            }),
          )
          const build: RequirementsGraphBuild = await RequirementsSphinx.graph(
            repositoryFullPath,
            projectFullPath,
            '_build/requirements/sources.json',
            join(projectFullPath, '_build/graph'),
          )
          assert.equal(build.code, 0)
          const graph: RequirementsGraph = RequirementsGraphReader.load(build.needsJsonFullPath)
          assert.equal(graph.need(needId).type, 'design')
          assert.deepEqual(
            ExecutableRequirements.parse(await readFile(build.gherkinJsonFullPath, 'utf8')),
            suite,
          )
        })
      })

      it('excludes only uncovered exemptions and detects a coverage drop', (): void => {
        const covered: BddDesign = new BddDesign(needId, '原设计', true, 1)
        const exempt: BddDesign = new BddDesign(
          '22222222-2222-4222-8222-222222222222',
          '豁免设计',
          true,
          0,
        )
        const baseline: readonly BddDesign[] = [covered, exempt]
        const current: readonly BddDesign[] = [
          covered,
          new BddDesign(exempt.id, exempt.location, false, 0),
        ]
        assert.equal(RequirementsBddCoverage.summary(baseline), '1/1 个设计')
        assert.deepEqual(RequirementsBddCoverage.regressions(current, baseline), [
          '豁免设计: 设计退出 BDD 豁免时缺少可执行场景',
          'BDD 覆盖率倒退（1/1 个设计 → 1/2 个设计）',
        ])
      })

      it('rejects moving coverage between designs even when the percentage is unchanged', (): void => {
        const covered: BddDesign = new BddDesign(needId, '原设计', false, 1)
        const uncovered: BddDesign = new BddDesign(
          '22222222-2222-4222-8222-222222222222',
          '另一设计',
          false,
          0,
        )
        const baseline: readonly BddDesign[] = [covered, uncovered]
        const current: readonly BddDesign[] = [
          new BddDesign(covered.id, covered.location, false, 0),
          new BddDesign(uncovered.id, uncovered.location, false, 1),
        ]
        assert.equal(
          RequirementsBddCoverage.summary(current),
          RequirementsBddCoverage.summary(baseline),
        )
        assert.deepEqual(RequirementsBddCoverage.regressions(current, baseline), [
          '原设计: BDD 场景减少（1 → 0）',
        ])
      })

      it('imports the isolated project source before extracting linked scenarios', async (): Promise<void> => {
        await fixture('', async (projectFullPath: string): Promise<void> => {
          const sourceId: string = '22222222-2222-4222-8222-222222222222'
          const sourceFullPath: string = join(projectFullPath, '_build/inputs/需求 source.json')
          const sourceRelativePath: string = relative(repositoryFullPath, sourceFullPath)
          await copyFile('requirements/conf.py', join(projectFullPath, 'requirements/conf.py'))
          await writeFile(join(projectFullPath, 'requirements/spec.rst'), ':orphan:\n')
          await copyFile(
            'requirements/ubproject.toml',
            join(projectFullPath, 'requirements/ubproject.toml'),
          )
          await writeFile(
            join(projectFullPath, 'requirements/index.rst'),
            `Fixture\n=======\n\n.. needimport:: toolkit_sources\n\n.. design:: 测试\n   :id: ${needId}\n   :status: active\n   :implements: ${sourceId}\n\n   .. code-block:: gherkin\n\n${feature
              .split('\n')
              .map((line: string): string => '      ' + line)
              .join('\n')}\n`,
          )
          await mkdir(join(projectFullPath, '_build/inputs'), { recursive: true })
          const parse: () => Promise<{ readonly blocks: readonly GherkinBlock[] }> = (): Promise<{
            readonly blocks: readonly GherkinBlock[]
          }> =>
            ExecutableRequirements.parseFiles(
              repositoryFullPath,
              ['requirements/index.rst'],
              projectFullPath,
              sourceRelativePath,
            )
          await expect(parse()).rejects.toThrow()
          await writeFile(
            sourceFullPath,
            JSON.stringify({
              current_version: '1',
              versions: {
                '1': {
                  needs: {
                    [sourceId]: {
                      id: sourceId,
                      type: 'source',
                      title: '原文',
                      status: 'active',
                      implements: [],
                      content: '原文内容',
                    },
                  },
                },
              },
              anchors: {},
            }),
          )
          const result: { readonly blocks: readonly GherkinBlock[] } = await parse()
          expect(result.blocks).toHaveLength(1)
          expect(result.blocks[0]?.needId).toBe(needId)
          expect(result.blocks[0]?.source).toBe(feature)
        })
      })

      it.each(['success', 'failure'])(
        'releases isolated AST and Cucumber directories after %s',
        async (outcome: string): Promise<void> => {
          await fixture(design(feature), async (projectFullPath: string): Promise<void> => {
            await copyFile(
              resolve('requirements/gherkin_extract.py'),
              join(projectFullPath, 'requirements/gherkin_extract.py'),
            )
            await symlink(
              resolve('requirements/.venv'),
              join(projectFullPath, 'requirements/.venv'),
              process.platform === 'win32' ? 'junction' : 'dir',
            )
            const register: (steps: RequirementSteps) => void = (steps: RequirementSteps): void => {
              steps.When('校验工程相对路径 {string}', (projectRelativePath: string): void => {
                expect(projectRelativePath).toBe('地图/123/code')
                if (outcome === 'failure') throw new Error('lifecycle step failed')
              })
              steps.Then('路径校验成功并返回 {string}', (projectRelativePath: string): void => {
                expect(projectRelativePath).toBe('地图/123/code')
              })
            }
            const result: Promise<number> = ExecutableRequirements.run(
              projectFullPath,
              RequirementsBddMode.Run,
              ['requirements/spec.rst'],
              projectFullPath,
              Option.some(register),
            )
            if (outcome === 'failure')
              await ExecutableRequirementsTests.expectDiagnostic(result, 'lifecycle step failed')
            else expect(await result).toBe(0)
            expect(await readdir(join(projectFullPath, '_build/requirements/gherkin'))).toEqual([])
          })
        },
      )

      it('keeps concurrent AST tasks isolated and releases both directories', async (): Promise<void> => {
        await Promise.all(
          [feature, feature + '\n功能: 重复功能'].map(
            async (source: string, index: number): Promise<void> => {
              await fixture(design(source), async (projectFullPath: string): Promise<void> => {
                await copyFile(
                  resolve('requirements/gherkin_extract.py'),
                  join(projectFullPath, 'requirements/gherkin_extract.py'),
                )
                await symlink(
                  resolve('requirements/.venv'),
                  join(projectFullPath, 'requirements/.venv'),
                  process.platform === 'win32' ? 'junction' : 'dir',
                )
                const result: Promise<unknown> = ExecutableRequirements.parseFiles(
                  projectFullPath,
                  ['requirements/spec.rst'],
                )
                if (index === 0) await expect(result).resolves.toHaveProperty('blocks.length', 1)
                else await expect(result).rejects.toThrow('requirements/spec.rst:')
                expect(await readdir(join(projectFullPath, '_build/requirements/gherkin'))).toEqual(
                  [],
                )
              })
            },
          ),
        )
      })

      it('runs a normative design through the real CLI', async (): Promise<void> => {
        expect(
          await RequirementsCli.run(repositoryFullPath, [
            'bdd',
            'run',
            '--design',
            '7a64e49a-2782-434f-9e0a-26da17c66b4e',
          ]),
        ).toBe(0)
      })

      it('preserves Chinese, CRLF, nested RST and multiple blocks with exact source locations', async (): Promise<void> => {
        const source: string =
          design(feature) +
          '\n' +
          design(feature).replace(needId, '22222222-2222-4222-8222-222222222222') +
          '\n.. note::\n\n' +
          design(feature)
            .replace(needId, '33333333-3333-4333-8333-333333333333')
            .split('\n')
            .map((line: string): string => '   ' + line)
            .join('\n')
        await fixture(
          source.replaceAll('\n', '\r\n'),
          async (projectFullPath: string): Promise<void> => {
            const { blocks }: { readonly blocks: readonly GherkinBlock[] } =
              await ExecutableRequirements.parseFiles(
                repositoryFullPath,
                ['requirements/spec.rst'],
                projectFullPath,
              )
            expect(blocks).toHaveLength(3)
            expect(blocks[0]?.needId).toBe(needId)
            expect(blocks[0]?.lines[0]).toEqual({ line: 6, column: 7 })
            expect(blocks[0]?.source).toBe(feature)
            expect(blocks[2]?.source).toBe(feature)
          },
        )
      })

      it('extracts explicit gherkin while ignoring other languages and plain literal blocks', async (): Promise<void> => {
        const source: string =
          design(feature) +
          ['python', 'typescript', 'Gherkin', '']
            .map(
              (language: string): string =>
                '\n   .. code-block:: ' + language + '\n\n      这不是 Gherkin\n',
            )
            .join('') +
          '\n普通文本::\n\n   # language: zh-CN\n   功能: 示例\n'
        await fixture(source, async (projectFullPath: string): Promise<void> => {
          await appendFile(
            join(projectFullPath, 'requirements/conf.py'),
            '\nhighlight_language = "gherkin"\n',
          )
          expect(
            (
              await ExecutableRequirements.parseFiles(
                repositoryFullPath,
                ['requirements/spec.rst'],
                projectFullPath,
              )
            ).blocks.map((block: GherkinBlock): string => block.source),
          ).toEqual([feature])
        })
      })

      it('rejects recognized blocks outside design', async (): Promise<void> => {
        await fixture(
          '.. code-block:: gherkin\n\n   # language: zh-CN\n',
          async (projectFullPath: string): Promise<void> => {
            await expect(
              ExecutableRequirements.parseFiles(
                repositoryFullPath,
                ['requirements/spec.rst'],
                projectFullPath,
              ),
            ).rejects.toThrow('必须位于 design')
          },
        )
      })

      it.each([
        '',
        '功能: 无方言',
        '# language: en\nFeature: wrong',
        '# language: zh-CN\n功能: 无场景',
      ])(
        'rejects empty, missing dialect and zero-scenario input: %s',
        async (source: string): Promise<void> => {
          await fixture(design(source), async (projectFullPath: string): Promise<void> => {
            await expect(
              ExecutableRequirements.parseFiles(
                repositoryFullPath,
                ['requirements/spec.rst'],
                projectFullPath,
              ),
            ).rejects.toThrow()
          })
        },
      )

      it('reports Gherkin grammar errors at their original RST line and column', async (): Promise<void> => {
        await fixture(
          design('# language: zh-CN\n功能: 错误\n  场景: 错误\n    那么 步骤\n功能: 重复功能'),
          async (projectFullPath: string): Promise<void> => {
            await expect(
              ExecutableRequirements.parseFiles(
                repositoryFullPath,
                ['requirements/spec.rst'],
                projectFullPath,
              ),
            ).rejects.toThrow('requirements/spec.rst:10:')
          },
        )
      })

      it('rejects invalid RST directive arguments', async (): Promise<void> => {
        await fixture(
          design(feature, 'gherkin extra'),
          async (projectFullPath: string): Promise<void> => {
            await expect(
              ExecutableRequirements.parseFiles(
                repositoryFullPath,
                ['requirements/spec.rst'],
                projectFullPath,
              ),
            ).rejects.toThrow()
          },
        )
      })

      it('fails for every Cucumber failure status and reports the RST step', async (): Promise<void> => {
        await fixture(
          design('# language: zh-CN\n功能: 执行失败\n  场景: 实际失败\n    当 测试步骤'),
          async (projectFullPath: string): Promise<void> => {
            const { blocks }: { readonly blocks: readonly GherkinBlock[] } =
              await ExecutableRequirements.parseFiles(
                repositoryFullPath,
                ['requirements/spec.rst'],
                projectFullPath,
              )
            for (const failure of ['undefined', 'ambiguous', 'pending', 'skipped', 'assertion']) {
              const register: (steps: RequirementSteps) => void = (
                steps: RequirementSteps,
              ): void => {
                if (failure === 'undefined') return
                if (failure === 'ambiguous') {
                  steps.When('测试步骤', (): void => {})
                  steps.When('测试步骤', (): void => {})
                  return
                }
                steps.When('测试步骤', (): string => {
                  if (failure === 'assertion') {
                    expect(1).toBe(2)
                  }
                  return failure
                })
              }
              await ExecutableRequirementsTests.expectDiagnostic(
                ExecutableRequirements.execute(repositoryFullPath, blocks, register),
                'requirements/spec.rst:9:11',
              )
            }
          },
        )
      })

      it('fails when a real domain step produces a different result', async (): Promise<void> => {
        await fixture(
          design(feature.replace('返回 "地图/123/code"', '返回 "错误结果"')),
          async (projectFullPath: string): Promise<void> => {
            await ExecutableRequirementsTests.expectDiagnostic(
              ExecutableRequirements.run(
                repositoryFullPath,
                RequirementsBddMode.Run,
                ['requirements/spec.rst'],
                projectFullPath,
                Option.some(ConversionBehaviorSteps.register),
              ),
              'FAILED',
            )
          },
        )
      })

      it('executes standard Doc Strings and data tables', async (): Promise<void> => {
        const source: string =
          '# language: zh-CN\n功能: 参数\n  场景: 结构参数\n    当 文档\n      """\n      中文正文\n      """\n    那么 表格\n      | 名称 |\n      | 中文 |'
        await fixture(design(source), async (projectFullPath: string): Promise<void> => {
          const register: (steps: RequirementSteps) => void = (steps: RequirementSteps): void => {
            steps.When('文档', (text: string): void => {
              expect(text).toBe('中文正文')
            })
            steps.Then('表格', (table: { raw(): string[][] }): void => {
              expect(table.raw()).toEqual([['名称'], ['中文']])
            })
          }
          expect(
            await ExecutableRequirements.run(
              repositoryFullPath,
              RequirementsBddMode.Run,
              ['requirements/spec.rst'],
              projectFullPath,
              Option.some(register),
            ),
          ).toBe(0)
        })
      })
    })
  }
}
