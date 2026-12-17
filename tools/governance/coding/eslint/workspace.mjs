import { Option } from 'effect'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import tseslint from 'typescript-eslint'
import { CodebaseConfiguration } from './CodebaseConfiguration.ts'
import { CheckedExceptionRules } from './CheckedExceptionRules.ts'
import { FieldPresence } from './FieldPresence.ts'
import { ArchitectureProject } from '../../../cli/architecture/ArchitectureProject.ts'
import { WorkspaceFiles } from '../../../cli/workspace/WorkspaceFiles.ts'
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

export function withProgram(program) {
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
    ),
    { files: ['**/*.{ts,tsx}'], languageOptions: { parser } },
  ]
}

export function checkProgram(program) {
  const sources = implementation.map((relativePath) => {
    const source = program.getSourceFile(join(repositoryFullPath, relativePath))
    if (!source) throw new Error(`TypeScript Program 缺少受管文件 ${relativePath}`)
    return source
  })
  const diagnostics = FieldPresence.check(program, sources).map((field) => {
    const source = field.getSourceFile()
    const position = source.getLineAndCharacterOfPosition(field.getStart())
    return `${source.fileName}:${position.line + 1}:${position.character + 1}: TK057 字段 ${field.name.getText()} 的所有写入均有值，移除 Option 包装。`
  })
  return diagnostics.concat(
    sources.flatMap((source, index) => {
      const relativePath = implementation[index]
      return CheckedExceptionRules.check(program, source).map((finding) => {
        const position = source.getLineAndCharacterOfPosition(finding.position)
        return `${relativePath}:${position.line + 1}:${position.character + 1}: ${finding.message}`
      })
    }),
  )
}
