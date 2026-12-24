import { Option } from 'effect'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tseslint from 'typescript-eslint'
import { CodebaseConfiguration } from './CodebaseConfiguration.ts'
import { CheckTask } from '../../../cli/checks/CheckTask.ts'
import { ArchitectureProject } from '@lilysandros/requirements-trace/ArchitectureProject'
import { WorkspaceFiles } from '@lilysandros/requirements-trace/WorkspaceFiles'
import { BackgroundDependencies } from './BackgroundDependencies.ts'
import { BackgroundScripts } from '../../boundaries/background-scripts.ts'

const repositoryFullPath = fileURLToPath(new URL('../../../../', import.meta.url))
const { scripts } = JSON.parse(
  readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'),
)
const backgroundViolations = [
  ...BackgroundScripts.check(scripts),
  ...BackgroundScripts.mise(
    readFileSync(new URL('../../../../mise.toml', import.meta.url), 'utf8'),
    scripts,
  ),
  ...BackgroundDependencies.check(repositoryFullPath),
]
if (backgroundViolations.length > 0) throw new Error(backgroundViolations.join('\n'))

const { model, files } = await ArchitectureProject.load(repositoryFullPath, Option.none())

const implementation = WorkspaceFiles.implementationTypeScript(model, files)
const tests = WorkspaceFiles.testTypeScript(model, files)
const hashes = model.hashSites()

export function withProgram(program, strict) {
  const parser = {
    meta: { name: 'toolkit-typescript-eslint', version: tseslint.parser.meta.version },
    parseForESLint(source, options) {
      return tseslint.parser.parseForESLint(source, { ...options, programs: [program] })
    },
  }
  return [
    ...CodebaseConfiguration.create(
      implementation,
      tests,
      hashes,
      Option.some({ tsconfigRootDir: repositoryFullPath }),
      {
        ...CodebaseConfiguration.style,
        baseline: CheckTask.sourceBaseline(
          repositoryFullPath,
          files.filter((file) => file.endsWith('.ts') || file.endsWith('.tsx')),
        ),
        strict,
      },
    ),
    { files: ['**/*.{ts,tsx}'], languageOptions: { parser } },
  ]
}
