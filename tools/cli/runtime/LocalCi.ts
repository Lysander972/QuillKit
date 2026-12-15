import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { getHeapStatistics } from 'node:v8'
import { Option } from 'effect'
import { z } from 'zod'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { HostProcess, type HostLaunch } from './HostProcess.ts'
import { LocalCiMonitor, type LocalCiBudget } from './LocalCiMonitor.ts'
import { TestConcurrency } from './TestConcurrency.ts'

/** @anchor local-ci-monitor */
export class LocalCi {
  private static readonly actionsCpuCores: number = 2
  private static readonly actionsHeapMiB: number = 2048
  private static readonly stages: readonly (readonly [string, ...string[]])[] = [
    ['check:dead-code'],
    ['check:typed'],
    ['test:semgrep'],
    ['check:submodules'],
    ['test', '--project=regression'],
  ]

  private constructor() {}

  /**
   * @anchor local-ci-monitor
   * @throws {Failure<"local-ci", {}>} 本地 CI 资源监视仅支持 Windows 和 Linux。
   */
  public static async run(repositoryFullPath: string, actions: boolean): Promise<number> {
    if (process.platform !== 'win32' && process.platform !== 'linux')
      throw new Failure('local-ci', '本地 CI 资源监视支持 Windows 和 Linux', {})
    if (actions && availableParallelism() > LocalCi.actionsCpuCores)
      await LocalCi.limitCpu(repositoryFullPath)
    const budget: LocalCiBudget = await LocalCi.budget(repositoryFullPath, actions)
    const pnpmFullPath: string = z.string().min(1).parse(process.env.npm_execpath)
    process.stderr.write(`[local-ci] profile=${actions ? 'actions' : 'host'}\n`)
    const controller: AbortController = new AbortController()
    const abort: () => void = (): void => {
      controller.abort()
    }
    process.once('SIGINT', abort)
    process.once('SIGTERM', abort)
    try {
      const governance: HostLaunch = {
        file: process.execPath,
        args: [
          '--import=tsx',
          fileURLToPath(new URL('./main.ts', import.meta.url)),
          'check:governance',
        ],
        windowsHide: true,
      }
      const code: number = await LocalCiMonitor.run(
        'check:governance',
        governance,
        repositoryFullPath,
        budget,
        controller.signal,
      )
      if (code !== 0) return code
      for (const stage of LocalCi.stages) {
        const result: number = await LocalCiMonitor.run(
          stage.join(' '),
          { file: process.execPath, args: [pnpmFullPath, 'run', ...stage], windowsHide: true },
          repositoryFullPath,
          budget,
          controller.signal,
          stage[0] === 'test'
            ? Option.some(
                TestConcurrency.workers(
                  Math.max(1, Math.floor(budget.cpuCores)),
                  Math.floor(budget.memoryKiB / 1024),
                  false,
                  Option.fromUndefinedOr(process.env.TOOLKIT_TEST_MAX_WORKERS),
                ),
              )
            : Option.none(),
        )
        if (result !== 0) return result
      }
      return 0
    } finally {
      process.removeListener('SIGINT', abort)
      process.removeListener('SIGTERM', abort)
    }
  }

  private static async limitCpu(repositoryFullPath: string): Promise<void> {
    const pid: string = String(process.pid)
    if (process.platform === 'win32') {
      await HostProcess.output(
        'powershell.exe',
        [
          '-NoLogo',
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '$ErrorActionPreference = "Stop"; $target = Get-Process -Id ' +
            pid +
            '; $available = $target.ProcessorAffinity.ToInt64(); $first = $available -band (-$available); $remaining = $available -bxor $first; $target.ProcessorAffinity = [IntPtr]($first -bor ($remaining -band (-$remaining)))',
        ],
        { cwd: repositoryFullPath, maxBuffer: 4096, timeout: 5000 },
      )
      return
    }
    const status: string = await HostProcess.output('taskset', ['--pid', pid], {
      cwd: repositoryFullPath,
      maxBuffer: 4096,
      timeout: 5000,
    })
    const field: string = z.string().min(1).parse(status.split(' ').at(-1))
    const mask: bigint = BigInt('0x' + field)
    const first: bigint = mask & -mask
    const remaining: bigint = mask ^ first
    const selected: bigint = first | (remaining & -remaining)
    await HostProcess.output('taskset', ['--all-tasks', '--pid', selected.toString(16), pid], {
      cwd: repositoryFullPath,
      maxBuffer: 4096,
      timeout: 5000,
    })
  }

  private static async budget(
    repositoryFullPath: string,
    actions: boolean,
  ): Promise<LocalCiBudget> {
    const availableCpus: number = actions
      ? Math.min(availableParallelism(), LocalCi.actionsCpuCores)
      : availableParallelism()
    const configured: Option.Option<string> = Option.fromUndefinedOr(
      process.env.TOOLKIT_LOCAL_CI_MAX_CPU,
    )
    const heapBytes: number = actions
      ? z.coerce
          .number()
          .int()
          .positive()
          .parse(
            await HostProcess.output(
              process.execPath,
              [
                '--max-old-space-size=' + String(LocalCi.actionsHeapMiB),
                '-p',
                "require('node:v8').getHeapStatistics().heap_size_limit",
              ],
              { cwd: repositoryFullPath, maxBuffer: 1024, timeout: 5000 },
            ),
          )
      : getHeapStatistics().heap_size_limit
    return {
      memoryKiB: Math.floor((heapBytes * 0.8) / 1024),
      cpuCores: Option.match(configured, {
        onNone: (): number => availableCpus,
        onSome: (value: string): number =>
          z.coerce.number().positive().max(availableCpus).parse(value),
      }),
      heapMiB: actions ? Option.some(LocalCi.actionsHeapMiB) : Option.none(),
    }
  }
}
