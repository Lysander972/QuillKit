import assert from 'node:assert/strict'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Linter } from 'eslint'
import type { Linter as Eslint } from 'eslint'
import { expect, test } from 'vitest'
import { BackgroundProcess } from '../../../tools/governance/coding/eslint/BackgroundProcess.ts'
import { BackgroundDependencies } from '../../../tools/governance/coding/eslint/BackgroundDependencies.ts'
import { BackgroundScripts } from '../../../tools/governance/boundaries/background-scripts.ts'
import { EnvironmentVariables } from '../../../tools/cli/runtime/EnvironmentVariables.ts'
import { PnpmLaunch, type HostLaunch } from '../../../tools/cli/runtime/HostProcess.ts'

/** @anchor background-process-boundary */
export class BackgroundProcessTests {
  private constructor() {}

  private static verify(source: string): Eslint.LintMessage[] {
    return new Linter().verify(source, {
      plugins: { 'toolkit-process': { rules: { background: BackgroundProcess.rule } } },
      rules: { 'toolkit-process/background': 'error' },
    })
  }

  static {
    test.runIf(process.platform === 'win32')(
      'pnpm 转发根脚本时隐藏各层窗口并回传 Node 错误',
      (): void => {
        const buildFullPath: string = resolve('_build/tests')
        mkdirSync(buildFullPath, { recursive: true })
        using fixture: ReturnType<typeof mkdtempDisposableSync> = mkdtempDisposableSync(
          join(buildFullPath, 'pnpm-window-'),
        )
        const observerFullPath: string = join(fixture.path, 'observe.mjs')
        writeFileSync(
          observerFullPath,
          `
        import { ChildProcess } from 'node:child_process'
        import { win32 } from 'node:path'
        const launch = ChildProcess.prototype.spawn
        ChildProcess.prototype.spawn = function (options) {
          if (win32.basename(options.file).toLowerCase() === 'cmd.exe')
            throw new Error('Forbidden command processor: ' + JSON.stringify(options.args))
          if (options.windowsHide !== true || options.detached !== false)
            throw new Error('Unprotected pnpm launch: ' + options.file)
          return launch.call(this, options)
        }
      `,
        )
        writeFileSync(
          join(fixture.path, 'package.json'),
          JSON.stringify({
            name: 'pnpm-window-probe',
            scripts: { probe: 'node "$npm_execpath" run nested', nested: 'node probe.mjs' },
          }),
        )
        writeFileSync(
          join(fixture.path, 'pnpm-workspace.yaml'),
          'shellEmulator: true\nverifyDepsBeforeRun: false\n',
        )
        writeFileSync(
          join(fixture.path, 'probe.mjs'),
          'process.stderr.write("pnpm probe reached\\n"); process.exitCode = 7\n',
        )
        const preloadFullPath: string = resolve('tools/pnpm-windows-process.mjs')
        const options: string = [observerFullPath, preloadFullPath]
          .map(
            (fileFullPath: string): string =>
              '--require=' + JSON.stringify(fileFullPath.replaceAll('\\', '/')),
          )
          .join(' ')
        const launch: HostLaunch = PnpmLaunch.forPlatform(process.platform, ['run', 'probe'])
        const result: SpawnSyncReturns<string> = spawnSync(launch.file, [...launch.args], {
          cwd: fixture.path,
          env: { ...process.env, [EnvironmentVariables.nodeOptions]: options },
          encoding: 'utf8',
          timeout: 15_000,
          windowsHide: true,
        })
        assert.equal(result.status, 7, result.stderr)
        assert.ok(
          result.stderr
            .split('\n')
            .map((line: string): string => line.trimEnd())
            .includes('pnpm probe reached'),
        )
        writeFileSync(
          join(fixture.path, 'package.json'),
          JSON.stringify({ name: 'pnpm-window-probe', scripts: { probe: 'cmd.exe /c exit 0' } }),
        )
        const refused: SpawnSyncReturns<string> = spawnSync(launch.file, [...launch.args], {
          cwd: fixture.path,
          env: { ...process.env, [EnvironmentVariables.nodeOptions]: options },
          encoding: 'utf8',
          timeout: 15_000,
          windowsHide: true,
        })
        assert.equal(refused.status, 1, refused.stderr)
        assert.ok(
          (refused.stdout + refused.stderr).includes('禁止启动命令解释器'),
          refused.stdout + refused.stderr,
        )
      },
    )

    test.runIf(process.platform === 'win32')(
      '同步与异步进程入口在启动前拒绝命令解释器并保留原生执行',
      (): void => {
        const buildFullPath: string = resolve('_build/tests')
        mkdirSync(buildFullPath, { recursive: true })
        using fixture: ReturnType<typeof mkdtempDisposableSync> = mkdtempDisposableSync(
          join(buildFullPath, 'process-boundary-'),
        )
        const probe: string = [
          "import assert from 'node:assert/strict'",
          "import cp, { execSync, execFileSync, spawnSync, spawn, exec } from 'node:child_process'",
          'const forbidden = /禁止启动命令解释器/',
          "for (const file of ['cmd', 'cmd.exe', 'C:/Windows/System32/CMD.EXE']) {",
          "  assert.throws(() => spawn(file, ['/c', 'exit', '0']), forbidden)",
          "  assert.throws(() => spawnSync(file, ['/c', 'exit', '0']), forbidden)",
          "  assert.throws(() => execFileSync(file, ['/c', 'exit', '0']), forbidden)",
          '}',
          "assert.throws(() => exec('exit 0'), forbidden)",
          "assert.throws(() => execSync('exit 0'), forbidden)",
          "assert.throws(() => cp.execSync('exit 0'), forbidden)",
          "assert.throws(() => spawnSync(process.execPath, ['--version'], { shell: true }), forbidden)",
          'assert.throws(() => execFileSync(process.execPath, { shell: true }), forbidden)',
          "assert.equal(execFileSync(process.execPath, ['--eval', 'process.stdout.write(\"native\")'], { encoding: 'utf8' }), 'native')",
          "assert.equal(spawnSync(process.execPath, ['--version']).status, 0)",
          "assert.equal(spawnSync(process.execPath, undefined, { input: 'process.exitCode = 7' }).status, 7)",
          "assert.equal(execFileSync(process.execPath, null, { encoding: 'utf8', input: 'process.stdout.write(\"null-args\")' }), 'null-args')",
          "assert.equal(execFileSync(process.execPath, { encoding: 'utf8', input: 'process.stdout.write(\"overload\")' }), 'overload')",
        ].join('\n')
        const probeFullPath: string = join(fixture.path, 'probe.mjs')
        writeFileSync(probeFullPath, probe)
        const result: SpawnSyncReturns<string> = spawnSync(
          process.execPath,
          ['--require', resolve('tools/pnpm-windows-process.mjs'), probeFullPath],
          { encoding: 'utf8', timeout: 15_000, windowsHide: true },
        )
        assert.ifError(result.error)
        assert.equal(result.status, 0, result.stderr)
      },
    )

    test.runIf(process.platform === 'win32')(
      'Windows 变异工作进程回收整棵子树，taskkill 配额耗尽时仍能启动下一项',
      (): void => {
        const probe: string = [
          "import assert from 'node:assert/strict'",
          "import { ChildProcess } from 'node:child_process'",
          "import { workerScheduling } from '@stryker-mutator/core'",
          "import { WindowsWorkerJob } from './tools/cli/runtime/WindowsWorkerJob.ts'",
          "import { createRequire } from 'node:module'",
          "import { dirname, join } from 'node:path'",
          "import { pathToFileURL } from 'node:url'",
          'const require = createRequire(import.meta.url)',
          "const core = dirname(require.resolve('@stryker-mutator/core/package.json'))",
          "const { ChildProcessProxy } = await import(pathToFileURL(join(core, 'dist/src/child-proxy/child-process-proxy.js')))",
          "const { LoggingServer } = await import(pathToFileURL(join(core, 'dist/src/logging/logging-server.js')))",
          'const logging = new LoggingServer(console)',
          'const address = await logging.listen()',
          'const source = `',
          "  import { spawn } from 'node:child_process'",
          "  import { once } from 'node:events'",
          '  export class Worker {',
          '    async start() {',
          "      const child = spawn(process.execPath, ['--eval', 'process.stdin.resume()'], { windowsHide: true })",
          "      await once(child, 'spawn')",
          '      return [process.pid, child.pid]',
          '    }',
          '  }`',
          "const moduleUrl = 'data:text/javascript,' + encodeURIComponent(source)",
          'const launch = ChildProcess.prototype.spawn',
          "const taskkill = join(process.env.SystemRoot, 'System32', 'taskkill.exe')",
          'ChildProcess.prototype.spawn = function (options) {',
          "  if (options.file === taskkill) throw new Error('Quota violation')",
          '  assert.equal(options.windowsHide, true)',
          '  return launch.call(this, options)',
          '}',
          'try {',
          '  for (const id of [1, 2]) {',
          '    const proxy = workerScheduling.run(WindowsWorkerJob, () => new ChildProcessProxy(',
          "      moduleUrl, 'Worker', address, { logLevel: 'off', fileLogLevel: 'off' }, [], [], process.cwd(), console, [], { next: () => id }))",
          '    let pids',
          '    try {',
          '      pids = await proxy.proxy.start()',
          '      for (const pid of pids) assert.equal(process.kill(pid, 0), true)',
          '    } finally {',
          '      await proxy.dispose()',
          '    }',
          "    for (const pid of pids) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })",
          '  }',
          '} finally {',
          '  ChildProcess.prototype.spawn = launch',
          '  await logging.dispose()',
          '}',
        ].join('\n')
        const result: SpawnSyncReturns<string> = spawnSync(
          process.execPath,
          ['--import=tsx', '--input-type=module', '--eval', probe],
          { encoding: 'utf8', timeout: 15_000, windowsHide: true },
        )
        assert.ifError(result.error)
        assert.equal(result.status, 0, result.stderr)
      },
    )

    test('重工具只经正式脚本启动，转发时不可覆盖资源参数', (): void => {
      const coverage: string = 'node ./node_modules/vitest/vitest.mjs run --coverage'
      const scripts: Readonly<Record<string, string>> = {
        'check:lint': 'node --import=tsx tools/cli/main.ts check:lint',
        test: 'node ./node_modules/vitest/vitest.mjs run',
        'test:coverage': coverage,
        metrics: 'node tools/workspace.mjs exec -- pnpm --silent run test:coverage',
      }
      assert.deepEqual(BackgroundScripts.check(scripts), [])
      assert.equal(
        BackgroundScripts.check({
          ...scripts,
          'test:coverage':
            'node --optimize-for-size ./node_modules/vitest/vitest.mjs run --coverage',
        }).length,
        1,
      )
      assert.equal(BackgroundScripts.check({ ...scripts, bypass: coverage }).length, 1)
      assert.equal(BackgroundScripts.check({ ...scripts, quick: 'vitest run' }).length, 1)
      assert.equal(
        BackgroundScripts.check({ ...scripts, probe: 'eslint --config other.mjs src' }).length,
        1,
      )
      assert.equal(
        BackgroundScripts.check({ ...scripts, metrics: 'pnpm run test:coverage --maxWorkers 16' })
          .length,
        1,
      )
      assert.equal(
        BackgroundScripts.mise('[tasks.probe]\nrun = "pnpm test --maxWorkers=16"', scripts).length,
        1,
      )
      assert.deepEqual(
        BackgroundScripts.check({
          test: 'node tools/workspace.mjs run --silent build:test-artifacts && TSX_DISABLE_CACHE=1 node ./node_modules/vitest/vitest.mjs run',
          'test:coverage':
            'node tools/workspace.mjs run --silent build:test-artifacts && TSX_DISABLE_CACHE=1 node ./node_modules/vitest/vitest.mjs run --coverage',
          metrics: 'node tools/workspace.mjs exec -- pnpm --silent run test:coverage',
        }),
        [],
      )
    })
    test('拒绝未隐藏、可覆写和绕开调用限制的后台进程', (): void => {
      const samples: readonly string[] = [
        "import { spawn as run } from 'node:child_process'; run('node', [])",
        "import { fork } from 'node:child_process'; fork('worker.js')",
        "import { execFile } from 'child_process'; execFile('node', [], { windowsHide: false })",
        "import { execFileSync } from 'child_process'; execFileSync('node', [], { windowsHide: true, ...options })",
        "import { spawn } from 'child_process'; spawn('node', { windowsHide: false }, { windowsHide: true })",
        "import { execa } from 'execa'; execa('node', [], { windowsHide: true, detached: true })",
        "import { spawn } from 'child_process'; spawn('node', [], { windowsHide: true, shell: true })",
        "import { spawn } from 'child_process'; spawn('node', [], { windowsHide: true, ['windowsHide']: false })",
        "import { spawn } from 'child_process'; const run = spawn; run('node', [])",
        "import * as cp from 'node:child_process'; cp.spawn('node')",
        "const cp = await import('node:child_process'); cp.spawn('node')",
        "const moduleName = 'node:' + 'child_process'; const cp = await import(moduleName); cp.spawn('node')",
        "export { spawn } from 'node:child_process'",
        "process.getBuiltinModule(moduleName).spawn('node')",
        "const { getBuiltinModule: load } = process; load(moduleName).spawn('node')",
        "import.meta.resolve('tsx/cli')",
        "import.meta.resolve('esbuild/bin/esbuild')",
        "import { spawn } from 'node:child_process'; spawn('C:/Windows/System32/CMD.EXE', ['/c', 'start', 'node'], { windowsHide: true })",
        "import { execFile } from 'node:child_process'; const launcher = 'pwsh'; execFile(launcher, ['-Command', 'node'], { windowsHide: true })",
        "import { execa } from 'execa'; execa('tools/build.cmd', [], { windowsHide: true })",
        "const launch = { file: 'cmd.exe', args: ['/c', 'node'], windowsHide: true }",
      ]
      for (const source of samples) {
        const findings: Eslint.LintMessage[] = BackgroundProcessTests.verify(source)
        assert.equal(findings.length, 1, source)
        assert.equal(findings[0]?.ruleId, 'toolkit-process/background', source)
      }
    })

    test('接受显式隐藏的原生执行且不误报同名本地函数', (): void => {
      const findings: Eslint.LintMessage[] = BackgroundProcessTests.verify(`
        import { spawn as run } from 'node:child_process';
        import { execa } from 'execa';
        run('node', ['script.js'], { windowsHide: true, stdio: 'inherit' });
        execa('node', [], { windowsHide: true });
        function f(run) { return run(); }
      `)
      assert.deepEqual(findings, [])
    })

    test.each(['WindowsTerminal.exe', 'OpenConsole.exe', 'conhost.exe'])(
      '拒绝后台调用 Windows 终端宿主 %s',
      (executable: string): void => {
        const findings: Eslint.LintMessage[] = BackgroundProcessTests.verify(
          `import { spawn } from 'node:child_process'; spawn('${executable}', [], { windowsHide: true })`,
        )
        assert.equal(findings.length, 1)
        assert.equal(findings[0]?.messageId, 'shell')
      },
    )

    test('依赖启动检查读取实际选项，拒绝隐藏被覆盖或 Windows 脱离', (): void => {
      const launch: readonly { callee: string; optionsIndex: number; count: number }[] = [
        { callee: 'worker.fork', optionsIndex: 2, count: 1 },
      ]
      assert.deepEqual(
        BackgroundDependencies.diagnostics(
          'worker.js',
          'function start() { const options = { windowsHide: true, detached: process.platform !== "win32" }; worker.fork("file.js", [], options); }',
          launch,
        ),
        [],
      )
      assert.deepEqual(
        BackgroundDependencies.diagnostics(
          'worker.js',
          '(0, worker.fork)("file.js", [], { ...options, windowsHide: true, detached: false })',
          launch,
        ),
        [],
      )
      for (const options of [
        '{}',
        '{ windowsHide: true, "windowsHide": false }',
        '{ windowsHide: true, ...options }',
        '{ ...options, windowsHide: true }',
        '{ windowsHide: true, detached: true }',
      ]) {
        const diagnostics: readonly string[] = BackgroundDependencies.diagnostics(
          'worker.js',
          'worker.fork("file.js", [], ' + options + ')',
          launch,
        )
        expect(diagnostics.join('\n')).toContain('必须在 Windows 隐藏窗口且不脱离')
      }
      expect(
        BackgroundDependencies.diagnostics('worker.js', 'other.fork("file.js")', launch).join('\n'),
      ).toContain('启动点已变化')
    })

    test('mise 任务复用后台入口约束', (): void => {
      assert.deepEqual(
        BackgroundScripts.mise(
          '[tasks.prepare]\nrun = ["node tools/workspace.mjs exec -- pnpm build", "node node_modules/playwright/cli.js install --only-shell chromium"]',
          { build: 'tsc' },
        ),
        [],
      )
      expect(
        BackgroundScripts.mise('[tasks.prepare]\nrun = "cmd /c start node"', {}).join('\n'),
      ).toContain('未登记的后台入口 cmd')
    })

    test('根脚本只通过已知程序与根脚本启动，拒绝另起命令的语法', (): void => {
      assert.deepEqual(
        BackgroundScripts.check({
          build: 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts build:pi',
          test: 'node tools/workspace.mjs exec -- pnpm run build && node ./node_modules/vitest/vitest.mjs run',
        }),
        [],
      )
      for (const script of [
        'pnpm exec run-p check',
        'pnpm run unregistered',
        'node --import=tsx --eval "node"',
        'git status &',
        'git status | pwsh',
        'git status "$(cmd /c start node)"',
        'TOOL="$(cmd /c start node)" git status',
        '(cmd /c start node)',
      ]) {
        const failures: string[] = BackgroundScripts.check({ test: script })
        assert.ok(failures.length > 0, script)
      }
    })
  }
}
