import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { Option } from 'effect'
import { tsImport } from 'tsx/esm/api'

const { TestConcurrency } = await tsImport(
  './tools/cli/runtime/TestConcurrency.ts',
  import.meta.url,
)
const coverage = process.argv.includes('--coverage')
const timeout = 60_000
const hostPerformance = 'test/modules/toolkit-host/mcp-script-lifecycle.test.ts'
const cliIntegration = [
  'architecture_files_rules',
  'architecture_project',
  'cli_entrypoint_rules',
  'duplication',
  'executable_requirements',
  'format_rules',
  'gitlink_rules',
  'governance_rules',
  'hook_boundary_rules',
  'legacy_freeze_rules',
  'requirements_debt',
  'requirements_integration',
  'requirements_review_store',
  'requirements_sources',
  'test_metrics',
  'workspace_hook_runtime',
].map((name) => 'test/modules/tools/' + name + '.test.ts')
const canvasRender = [
  'test/modules/canvas-render/**/*.test.ts',
  'test/modules/preview/assets.test.ts',
  'test/modules/toolkit-host/legacy_view_artifacts.test.ts',
  'test/modules/toolkit-host/preview.test.ts',
]
const coverageConfig = {}
if (coverage) {
  const [{ ArchitectureProject }, { TestMetrics }] = await Promise.all([
    tsImport('./tools/cli/architecture/ArchitectureProject.ts', import.meta.url),
    tsImport('./tools/cli/reports/TestMetrics.ts', import.meta.url),
  ])
  const { model, files } = await ArchitectureProject.load(process.cwd(), Option.none())
  coverageConfig.coverage = {
    provider: 'v8',
    include: TestMetrics.measuredFiles(model, files),
    reportsDirectory: '_build/testing/coverage',
    reporter: ['text', 'json-summary'],
  }
}

export default defineConfig({
  cacheDir: '_build/vitest',
  plugins: [
    react(),
    {
      name: 'vitest-module-url',
      enforce: 'pre',
      resolveId(specifier) {
        if (specifier.startsWith('/node_modules/'))
          return resolve(import.meta.dirname, specifier.slice(1))
      },
    },
  ],
  esbuild: { target: 'es2022' },
  test: {
    ...coverageConfig,
    env: { TOOLKIT_TEST_LOG_LEVEL: 'silent' },
    reporters: ['verbose'],
    setupFiles: ['test/setup/quiet-stdio.mjs'],
    server: { deps: { inline: ['@actions/workflow-parser'] } },
    exclude: ['test/bdd/**', 'test/support/**'],
    pool: 'threads',
    isolate: true,
    silent: true,
    restoreMocks: true,
    passWithNoTests: false,
    testTimeout: timeout,
    hookTimeout: timeout,
    experimental: { fsModuleCache: true, fsModuleCachePath: '_build/vitest/modules' },
    fileParallelism: true,
    maxWorkers: TestConcurrency.forRun(coverage),
    projects: [
      {
        extends: true,
        test: {
          name: 'regression',
          include: ['test/modules/**/*.test.{ts,tsx}', 'test/modules/tools/*.ts'],
          exclude: [hostPerformance, ...cliIntegration, ...canvasRender],
        },
      },
      { extends: true, test: { name: 'cli-integration', include: cliIntegration } },
      { extends: true, test: { name: 'canvas-render', include: canvasRender } },
      {
        cacheDir: '_build/vitest',
        test: {
          name: 'host-performance',
          include: [hostPerformance],
          pool: 'threads',
          restoreMocks: true,
          testTimeout: timeout,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
})
