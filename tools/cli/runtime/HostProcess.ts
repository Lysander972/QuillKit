import { execFile, spawn } from 'node:child_process'
import { dirname } from 'node:path'
import { Option } from 'effect'
import { z } from 'zod'
import type {
  ChildProcess,
  ExecFileOptionsWithStringEncoding,
  Serializable,
} from 'node:child_process'
import { Git } from '@lilysandros/requirements-trace/Git'

/** @anchor process-boundary */
export interface HostLaunch {
  readonly file: string
  readonly args: readonly string[]
  readonly windowsHide: true
}

interface HostOutputFields {
  readonly maxBuffer: number
  readonly timeout: number
}

interface HostOutputOptions extends Pick<
  ExecFileOptionsWithStringEncoding,
  keyof HostOutputFields
> {
  readonly cwd: string
}

/** @anchor process-boundary */
export class HostProcessRunner {
  private constructor() {}

  /** @anchor process-boundary */
  public static run(
    launch: HostLaunch,
    cwd: string,
    input: Option.Option<string> = Option.none(),
    onMessage: Option.Option<(message: Serializable) => void> = Option.none(),
    knipDisableRawTransfer: Option.Option<'1'> = Option.none(),
  ): Promise<number> {
    const ipc: readonly 'ipc'[] = Option.isSome(onMessage) ? ['ipc'] : []
    const child: ChildProcess = spawn(launch.file, [...launch.args], {
      cwd,
      stdio: [Option.isSome(input) ? 'pipe' : 'inherit', 'inherit', 'inherit', ...ipc],
      windowsHide: true,
      env: {
        ...HostProcess.cleanEnv(),
        JITI_FS_CACHE: process.env.JITI_FS_CACHE,
        NODE_OPTIONS: process.env.NODE_OPTIONS,
        TOOLKIT_TEST_MAX_WORKERS: process.env.TOOLKIT_TEST_MAX_WORKERS,
        npm_execpath: process.env.npm_execpath,
        KNIP_DISABLE_RAW_TRANSFER: Option.getOrUndefined(knipDisableRawTransfer),
      },
    })
    if (Option.isSome(input)) Option.getOrThrow(Option.fromNullOr(child.stdin)).end(input.value)
    if (Option.isSome(onMessage)) child.on('message', onMessage.value)
    return new Promise((resolveResult: (code: number) => void): void => {
      child.once('error', (error: Error): void => {
        console.error(error)
        resolveResult(HostProcessRunner.status(Option.none()))
      })
      child.once('close', (): void => {
        if (child.signalCode !== null)
          process.stderr.write(launch.file + ' terminated by ' + child.signalCode + '\n')
        resolveResult(HostProcessRunner.status(Option.fromNullOr(child.exitCode)))
      })
    })
  }

  /**
   * @anchor process-boundary
   * @fallback 子进程未能启动或没有退出码时按检查失败返回 1，不把缺失的退出码当成成功。
   */
  private static status(code: Option.Option<number>): number {
    return Option.getOrElse(code, (): number => 1)
  }
}

/** @anchor process-boundary */
export class PnpmLaunch {
  private constructor() {}

  /** @anchor process-boundary */
  public static forPlatform(platform: NodeJS.Platform, args: readonly string[]): HostLaunch {
    switch (platform) {
      case 'win32':
        return PnpmLaunch.windows(args)
      case 'aix':
      case 'android':
      case 'cygwin':
      case 'darwin':
      case 'freebsd':
      case 'haiku':
      case 'linux':
      case 'netbsd':
      case 'openbsd':
      case 'sunos':
        return PnpmLaunch.posix(args)
    }
  }

  /** @anchor process-boundary */
  private static windows(args: readonly string[]): HostLaunch {
    return {
      file: process.execPath,
      args: [z.string().min(1).parse(process.env.npm_execpath), ...args],
      windowsHide: true,
    }
  }

  /** @anchor process-boundary */
  private static posix(args: readonly string[]): HostLaunch {
    return { file: 'pnpm', args: [...args], windowsHide: true }
  }
}

/** @anchor process-boundary */
export class HostProcess {
  private constructor() {}

  public static cleanEnv(): NodeJS.ProcessEnv {
    return {
      ...Git.cleanEnv(),
      TSX_DISABLE_CACHE: '1',
      NPM_CONFIG_REGISTRY: process.env.NPM_CONFIG_REGISTRY,
      PLAYWRIGHT_DOWNLOAD_HOST: process.env.PLAYWRIGHT_DOWNLOAD_HOST,
      PLAYWRIGHT_DOWNLOAD_CONNECTION_TIMEOUT: process.env.PLAYWRIGHT_DOWNLOAD_CONNECTION_TIMEOUT,
      TOOLKIT_DUPLICATION_BASE: process.env.TOOLKIT_DUPLICATION_BASE,
    }
  }

  /** @anchor process-boundary */
  public static output(
    file: string,
    args: readonly string[],
    options: HostOutputOptions,
    javaFullPath: Option.Option<string> = Option.none(),
  ): Promise<string> {
    return new Promise(
      (resolveOutput: (stdout: string) => void, reject: (error: Error) => void): void => {
        execFile(
          file,
          [...args],
          {
            cwd: options.cwd,
            env: {
              ...HostProcess.cleanEnv(),
              JAVA_HOME: Option.getOrUndefined(
                Option.map(javaFullPath, (fileFullPath: string): string =>
                  dirname(dirname(fileFullPath)),
                ),
              ),
              JAVA_CMD: Option.getOrUndefined(javaFullPath),
            },
            maxBuffer: options.maxBuffer,
            timeout: options.timeout,
            encoding: 'utf8',
            windowsHide: true,
          },
          (error: Error | null, stdout: string): void => {
            if (error === null) resolveOutput(stdout)
            else reject(error)
          },
        )
      },
    )
  }
}
