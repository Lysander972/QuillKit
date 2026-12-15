import { spawn } from 'node:child_process'
import { WorkspaceFailure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { readFile } from 'node:fs/promises'
import { setTimeout } from 'node:timers/promises'
import { Option } from 'effect'
import { z } from 'zod'
import type { ChildProcess } from 'node:child_process'
import { HostProcess, type HostLaunch } from './HostProcess.ts'
import { Git } from '../git/Git.ts'

interface ProcessSample {
  readonly pid: number
  readonly parentPid: number
  readonly rssKiB: number
  readonly name: string
}

interface TimedProcessSample extends ProcessSample {
  readonly cpuMilliseconds: number
}

interface ProcessTreeSample {
  readonly members: readonly ProcessSample[]
  readonly cpuMilliseconds: ReadonlyMap<number, number>
}

interface WindowsProcessSample {
  readonly ProcessId: number
  readonly ParentProcessId: number
  readonly WorkingSetSize: number
  readonly KernelModeTime: number
  readonly UserModeTime: number
  readonly Name: string
}

export interface LocalCiBudget {
  readonly memoryKiB: number
  readonly cpuCores: number
  readonly heapMiB: Option.Option<number>
}

interface ResourceSample {
  readonly at: number
  readonly cpuMilliseconds: ReadonlyMap<number, number>
  readonly rssKiB: number
  readonly cpuCores: number
  readonly largest: string
}

/** @anchor local-ci-monitor */
export class LocalCiMonitor {
  private static readonly windowsSample: z.ZodType<readonly WindowsProcessSample[]> = z.array(
    z.object({
      ProcessId: z.number().int(),
      ParentProcessId: z.number().int(),
      WorkingSetSize: z.coerce.number().nonnegative(),
      KernelModeTime: z.coerce.number().nonnegative(),
      UserModeTime: z.coerce.number().nonnegative(),
      Name: z.string(),
    }),
  )

  private constructor() {}

  /** @anchor local-ci-monitor */
  public static async run(
    name: string,
    launch: HostLaunch,
    repositoryFullPath: string,
    budget: LocalCiBudget,
    signal: AbortSignal,
    coverageWorkers: Option.Option<number> = Option.none(),
  ): Promise<number> {
    signal.throwIfAborted()
    const windows: boolean = process.platform === 'win32'
    const clockTicks: number = windows ? 0 : await LocalCiMonitor.clockTicks(repositoryFullPath)
    const workers: Option.Option<string> = Option.orElse(
      Option.map(coverageWorkers, String),
      (): Option.Option<string> => Option.fromUndefinedOr(process.env.TOOLKIT_TEST_MAX_WORKERS),
    )
    const inherited: Option.Option<string> = Option.fromUndefinedOr(process.env.NODE_OPTIONS)
    const nodeOptions: Option.Option<string> = Option.match(budget.heapMiB, {
      onNone: (): Option.Option<string> => inherited,
      onSome: (size: number): Option.Option<string> =>
        Option.some(
          [...Option.toArray(inherited), '--max-old-space-size=' + String(size)].join(' '),
        ),
    })
    process.stderr.write(
      `[local-ci] ${name} start limitRssKiB=${String(budget.memoryKiB)} limitCpuCores=${String(budget.cpuCores)}\n`,
    )
    const invocation: HostLaunch = windows
      ? launch
      : { file: 'setsid', args: ['--wait', launch.file, ...launch.args], windowsHide: true }
    const child: ChildProcess = spawn(invocation.file, [...invocation.args], {
      cwd: repositoryFullPath,
      stdio: 'inherit',
      windowsHide: true,
      env: {
        ...Git.cleanEnv(),
        NODE_OPTIONS: Option.getOrUndefined(nodeOptions),
        TOOLKIT_LOCAL_CI_HEAP_MIB: Option.getOrUndefined(Option.map(budget.heapMiB, String)),
        TOOLKIT_TEST_MAX_WORKERS: Option.getOrUndefined(workers),
      },
    })
    const completion: PromiseWithResolvers<number> = Promise.withResolvers<number>()
    child.once('error', completion.reject)
    child.once('exit', (): void => {
      completion.resolve(Option.getOrElse(Option.fromNullOr(child.exitCode), (): number => 1))
    })
    const exit: Promise<number> = completion.promise
    const pid: Option.Option<number> = Option.fromUndefinedOr(child.pid)
    if (Option.isNone(pid)) return exit
    try {
      return await LocalCiMonitor.watch(
        name,
        pid.value,
        exit,
        budget,
        signal,
        clockTicks,
        repositoryFullPath,
      )
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        await LocalCiMonitor.terminate(pid.value, windows, repositoryFullPath)
        await exit
      }
    }
  }

  private static async watch(
    name: string,
    pid: number,
    exit: Promise<number>,
    budget: LocalCiBudget,
    signal: AbortSignal,
    clockTicks: number,
    repositoryFullPath: string,
  ): Promise<number> {
    const start: number = performance.now()
    const finished: Promise<Option.Option<number>> = exit.then(Option.some)
    let previous: ResourceSample = {
      at: start,
      cpuMilliseconds: new Map(),
      rssKiB: 0,
      cpuCores: 0,
      largest: '',
    }
    let peakKiB: number = 0
    let peakCpuCores: number = 0
    let loggedAt: number = start - 5000
    for (;;) {
      const result: Option.Option<number> = await Promise.race([
        finished,
        setTimeout(1000, Option.none<number>(), { signal, ref: false }),
      ])
      if (Option.isSome(result)) {
        process.stderr.write(
          `[local-ci] ${name} exit=${String(result.value)} peakTreeRssKiB=${String(peakKiB)} peakCpuCores=${peakCpuCores.toFixed(2)}\n`,
        )
        return result.value
      }
      const sample: ResourceSample = await LocalCiMonitor.measure(
        pid,
        previous,
        clockTicks,
        repositoryFullPath,
      )
      previous = sample
      peakKiB = Math.max(peakKiB, sample.rssKiB)
      peakCpuCores = Math.max(peakCpuCores, sample.cpuCores)
      const exceeded: boolean =
        sample.rssKiB > budget.memoryKiB || sample.cpuCores > budget.cpuCores
      if (exceeded || sample.at - loggedAt >= 5000) {
        process.stderr.write(
          `[local-ci] ${name} ${exceeded ? 'resource limit exceeded' : 'sample'} treeRssKiB=${String(sample.rssKiB)}/${String(budget.memoryKiB)} cpuCores=${sample.cpuCores.toFixed(2)}/${String(budget.cpuCores)} largest=${sample.largest}\n`,
        )
        loggedAt = sample.at
      }
      if (exceeded) return 1
    }
  }

  private static async measure(
    pid: number,
    previous: ResourceSample,
    clockTicks: number,
    repositoryFullPath: string,
  ): Promise<ResourceSample> {
    const { members, cpuMilliseconds }: ProcessTreeSample = await LocalCiMonitor.sample(
      pid,
      clockTicks,
      repositoryFullPath,
    )
    const at: number = performance.now()
    let delta: number = 0
    for (const [id, cpu] of cpuMilliseconds) {
      const before: Option.Option<number> = Option.fromUndefinedOr(previous.cpuMilliseconds.get(id))
      delta += Math.max(0, cpu - Option.getOrElse(before, (): number => 0))
    }
    return {
      at,
      cpuMilliseconds,
      rssKiB: members.reduce(
        (total: number, member: ProcessSample): number => total + member.rssKiB,
        0,
      ),
      cpuCores: delta / (at - previous.at),
      largest: members
        .toSorted((left: ProcessSample, right: ProcessSample): number => right.rssKiB - left.rssKiB)
        .slice(0, 3)
        .map(
          ({ name, pid, rssKiB }: ProcessSample): string =>
            `${name}#${String(pid)}=${String(rssKiB)}KiB`,
        )
        .join(','),
    }
  }

  private static tree<T extends ProcessSample>(samples: readonly T[], pid: number): readonly T[] {
    const children: Map<number, T[]> = new Map()
    const root: Option.Option<T> = Option.fromUndefinedOr(
      samples.find((sample: T): boolean => sample.pid === pid),
    )
    if (Option.isNone(root)) return []
    for (const sample of samples) {
      const siblings: Option.Option<T[]> = Option.fromUndefinedOr(children.get(sample.parentPid))
      if (Option.isSome(siblings)) siblings.value.push(sample)
      else children.set(sample.parentPid, [sample])
    }
    const result: T[] = [root.value]
    for (const member of result) {
      const descendants: Option.Option<T[]> = Option.fromUndefinedOr(children.get(member.pid))
      if (Option.isSome(descendants)) result.push(...descendants.value)
    }
    return result
  }

  private static async sample(
    pid: number,
    clockTicks: number,
    repositoryFullPath: string,
  ): Promise<ProcessTreeSample> {
    if (process.platform === 'win32') {
      const stdout: string = await HostProcess.output(
        'powershell.exe',
        [
          '-NoLogo',
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '[Console]::OutputEncoding = [Text.Encoding]::UTF8; $ErrorActionPreference = "Stop"; $columns = "ProcessId","ParentProcessId","WorkingSetSize","KernelModeTime","UserModeTime","Name"; ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process -Property $columns | Select-Object -Property $columns)',
        ],
        { cwd: repositoryFullPath, maxBuffer: 1024 * 1024, timeout: 5000 },
      )
      const processes: readonly TimedProcessSample[] = LocalCiMonitor.windowsSample
        .parse(JSON.parse(stdout))
        .map(
          ({
            ProcessId,
            ParentProcessId,
            WorkingSetSize,
            KernelModeTime,
            UserModeTime,
            Name,
          }: WindowsProcessSample): TimedProcessSample => ({
            pid: ProcessId,
            parentPid: ParentProcessId,
            rssKiB: Math.ceil(WorkingSetSize / 1024),
            name: Name,
            cpuMilliseconds: (KernelModeTime + UserModeTime) / 10000,
          }),
        )
      const members: readonly TimedProcessSample[] = LocalCiMonitor.tree(processes, pid)
      return {
        members,
        cpuMilliseconds: new Map(
          members.map((row: TimedProcessSample): [number, number] => [
            row.pid,
            row.cpuMilliseconds,
          ]),
        ),
      }
    }
    const stdout: string = await HostProcess.output('ps', ['-A', '-o', 'pid=,ppid=,rss=,comm='], {
      cwd: repositoryFullPath,
      maxBuffer: 1024 * 1024,
      timeout: 5000,
    })
    const processes: ProcessSample[] = stdout
      .split('\n')
      .filter(Boolean)
      .map((line: string): ProcessSample => {
        const [pid, parentPid, rssKiB, ...name]: string[] = line.split(' ').filter(Boolean)
        return {
          pid: Number(pid),
          parentPid: Number(parentPid),
          rssKiB: Number(rssKiB),
          name: name.join(' '),
        }
      })
    const members: readonly ProcessSample[] = LocalCiMonitor.tree(processes, pid)
    const cpu: (readonly [number, number])[] = await Promise.all(
      members.map(async (member: ProcessSample): Promise<readonly [number, number]> => [
        member.pid,
        await LocalCiMonitor.linuxCpu(member.pid, clockTicks),
      ]),
    )
    return { members, cpuMilliseconds: new Map(cpu) }
  }

  private static async clockTicks(repositoryFullPath: string): Promise<number> {
    // @non-environment-variable getconf 定义的系统配置键。
    const stdout: string = await HostProcess.output('getconf', ['CLK_TCK'], {
      cwd: repositoryFullPath,
      maxBuffer: 1024,
      timeout: 5000,
    })
    return z.coerce.number().int().positive().parse(stdout)
  }

  /** @format-exempt /proc/<pid>/stat 将可含括号的进程名包在第二字段中，末尾右括号之后是固定字段。 */
  private static async linuxCpu(pid: number, clockTicks: number): Promise<number> {
    let stat: string
    try {
      stat = await readFile(`/proc/${String(pid)}/stat`, 'utf8')
    } catch (error: unknown) {
      if (WorkspaceFailure.isMissingFile(error)) return 0
      throw error
    }
    const fields: string[] = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
    return ((Number(fields[11]) + Number(fields[12])) * 1000) / clockTicks
  }

  private static async terminate(
    pid: number,
    windows: boolean,
    repositoryFullPath: string,
  ): Promise<void> {
    if (windows) {
      await HostProcess.output('taskkill.exe', ['/F', '/T', '/PID', String(pid)], {
        cwd: repositoryFullPath,
        maxBuffer: 1024 * 1024,
        timeout: 5000,
      })
    } else {
      process.kill(-pid, 'SIGKILL')
    }
  }
}
