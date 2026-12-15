import { tsImport } from 'tsx/esm/api'
import { Option } from 'effect'

const { ArchitectureProject } = await tsImport(
  '../tools/cli/architecture/ArchitectureProject.ts',
  import.meta.url,
)
const { TestMetrics } = await tsImport('../tools/cli/reports/TestMetrics.ts', import.meta.url)
const { EnvironmentVariables } = await tsImport(
  '../tools/cli/runtime/EnvironmentVariables.ts',
  import.meta.url,
)
const { model, files } = await ArchitectureProject.load(process.cwd(), Option.none())

process.env[EnvironmentVariables.mutationSourceRoot] = process.cwd()

export default {
  plugins: ['@stryker-mutator/vitest-runner', '@stryker-mutator/typescript-checker'],
  testRunner: 'vitest',
  checkers: ['typescript'],
  symlinkNodeModules: false,
  buildCommand: 'mise --yes run prepare:mutation:sandbox',
  tsconfigFile: 'tsconfig.json',
  vitest: { configFile: 'vitest.config.mjs', related: false },
  mutate: TestMetrics.measuredFiles(model, files),
  ignorePatterns: ['requirements/.venv', '.gitnexus', '_build/**'],
  dryRunTimeoutMinutes: 30,
  incremental: true,
  incrementalFile: '_build/testing/mutation/stryker-incremental.json',
  tempDirName: '_build/testing/stryker-sandbox',
  cleanTempDir: 'always',
  reporters: ['progress-append-only', 'clear-text', 'json'],
  jsonReporter: { fileName: '_build/testing/mutation/mutation.json' },
}
