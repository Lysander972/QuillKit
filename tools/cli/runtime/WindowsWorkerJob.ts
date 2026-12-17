import type { ChildProcess } from 'node:child_process'
import koffi, { type LibraryHandle, type TypeObject } from 'koffi'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'

/** @anchor mutation-workers */
export class WindowsWorkerJob {
  private constructor() {}

  private static readonly kernel: LibraryHandle = koffi.load('kernel32.dll')
  private static readonly create: (attributes: null, name: null) => number =
    WindowsWorkerJob.kernel.func('uintptr_t CreateJobObjectW(void *, void *)')
  private static readonly open: (access: number, inherit: number, pid: number) => number =
    WindowsWorkerJob.kernel.func('uintptr_t OpenProcess(uint32, int, uint32)')
  private static readonly assign: (job: number, child: number) => number =
    WindowsWorkerJob.kernel.func('int AssignProcessToJobObject(uintptr_t, uintptr_t)')
  private static readonly close: (handle: number) => number = WindowsWorkerJob.kernel.func(
    'int CloseHandle(uintptr_t)',
  )
  private static readonly lastError: () => number =
    WindowsWorkerJob.kernel.func('uint32 GetLastError()')
  // winnt.h 的 JOBOBJECT_EXTENDED_LIMIT_INFORMATION。仅设置关闭时回收进程树。
  private static readonly limits: TypeObject = koffi.struct({
    BasicLimitInformation: koffi.struct({
      PerProcessUserTimeLimit: 'int64',
      PerJobUserTimeLimit: 'int64',
      LimitFlags: 'uint32',
      MinimumWorkingSetSize: 'size_t',
      MaximumWorkingSetSize: 'size_t',
      ActiveProcessLimit: 'uint32',
      Affinity: 'uintptr_t',
      PriorityClass: 'uint32',
      SchedulingClass: 'uint32',
    }),
    IoInfo: koffi.array('uint64', 6),
    ProcessMemoryLimit: 'size_t',
    JobMemoryLimit: 'size_t',
    PeakProcessMemoryUsed: 'size_t',
    PeakJobMemoryUsed: 'size_t',
  })
  private static readonly configure: (
    job: number,
    kind: number,
    value: object,
    size: number,
  ) => number = WindowsWorkerJob.kernel.func('SetInformationJobObject', 'int', [
    'uintptr_t',
    'int',
    koffi.pointer(WindowsWorkerJob.limits),
    'uint32',
  ])

  /** @throws {Failure<"worker-job", {}>} Windows 作业对象操作失败。 */
  private static check(result: number, operation: string): number {
    if (result === 0)
      throw new Failure(
        'worker-job',
        operation + ' 失败，Win32 ' + String(WindowsWorkerJob.lastError()),
        {},
      )
    return result
  }

  /**
   * @anchor mutation-workers
   * @throws {Failure<"worker-job", {}>} 无法将工作进程加入独立作业。
   */
  public static bindWorker(this: void, worker: ChildProcess, pid: number): () => Promise<void> {
    const job: number = WindowsWorkerJob.check(
      WindowsWorkerJob.create(null, null),
      'CreateJobObjectW',
    )
    let assigned: boolean = false
    try {
      // JobObjectExtendedLimitInformation / JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
      WindowsWorkerJob.check(
        WindowsWorkerJob.configure(
          job,
          9,
          {
            BasicLimitInformation: { LimitFlags: 0x2000 },
          },
          koffi.sizeof(WindowsWorkerJob.limits),
        ),
        'SetInformationJobObject',
      )
      // PROCESS_SET_QUOTA | PROCESS_TERMINATE
      const child: number = WindowsWorkerJob.check(
        WindowsWorkerJob.open(0x101, 0, pid),
        'OpenProcess',
      )
      try {
        WindowsWorkerJob.check(WindowsWorkerJob.assign(job, child), 'AssignProcessToJobObject')
        assigned = true
      } finally {
        WindowsWorkerJob.close(child)
      }
    } finally {
      if (!assigned) WindowsWorkerJob.close(job)
    }
    // 进程意外退出时也要释放后代。后代可能继承标准流，不能等 close 才释放作业。
    const release: () => void = (): void => {
      WindowsWorkerJob.close(job)
    }
    worker.once('exit', release)
    const closed: Promise<void> = new Promise((resolve: () => void): void => {
      worker.once('close', resolve)
    })
    return (): Promise<void> => {
      if (worker.exitCode === null && worker.signalCode === null) {
        worker.removeListener('exit', release)
        release()
      }
      return closed
    }
  }
}
