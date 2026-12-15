import { parseShell } from '@yarnpkg/parsers'
import { Option, Record as EffectRecord } from 'effect'
import { parse } from 'smol-toml'
import { z } from 'zod'
import type {
  Argument,
  ArgumentSegment,
  CommandChain,
  CommandLine,
  EnvSegment,
  ShellLine,
} from '@yarnpkg/parsers'

interface BackgroundMiseTasks {
  readonly tasks: Readonly<Record<string, readonly string[]>>
}

interface BackgroundMiseTask {
  readonly run: readonly string[]
}

/** @anchor background-script-boundary */
export class BackgroundScripts {
  private static readonly resourceEntries: ReadonlyMap<string, readonly string[]> = new Map([
    ['eslint', ['check:lint']],
    ['tsc', []],
    ['vitest', ['test', 'test:coverage']],
  ])
  private static readonly resourceScripts: ReadonlySet<string> = new Set(
    [...BackgroundScripts.resourceEntries.values()].flat(),
  )
  private static readonly native: ReadonlySet<string> = new Set(['git', 'uv'])

  private constructor() {}

  public static check(scripts: Readonly<Record<string, string>>): string[] {
    return EffectRecord.toEntries(scripts).flatMap(([name, source]: [string, string]): string[] => {
      return BackgroundScripts.violations(source, scripts, Option.some(name)).map(
        (failure: string): string => `package.json scripts.${name}: ${failure}`,
      )
    })
  }

  public static mise(source: string, scripts: Readonly<Record<string, string>>): string[] {
    const { tasks }: BackgroundMiseTasks = z
      .object({
        tasks: z.record(
          z.string(),
          z
            .object({
              run: z
                .union([
                  z.string().transform((run: string): string[] => [run]),
                  z.array(z.string()),
                ])
                .default([]),
              file: z.never().optional(),
              shell: z.never().optional(),
            })
            .transform((task: BackgroundMiseTask): readonly string[] => task.run),
        ),
      })
      .parse(parse(source))
    return EffectRecord.toEntries(tasks).flatMap(
      ([name, commands]: [string, readonly string[]]): string[] =>
        commands.flatMap((source: string): string[] =>
          BackgroundScripts.violations(source, scripts, Option.none(), true).map(
            (failure: string): string => `mise.toml tasks.${name}: ${failure}`,
          ),
        ),
    )
  }

  private static violations(
    source: string,
    scripts: Readonly<Record<string, string>>,
    scriptName: Option.Option<string>,
    singleCommand: boolean = false,
  ): string[] {
    const shell: ShellLine = parseShell(source)
    const failures: string[] = []
    for (const entry of shell) {
      if (singleCommand && Option.isSome(Option.fromUndefinedOr(entry.command.then)))
        failures.push('mise 任务须逐项直接执行原生程序，复合命令必须拆成 run 数组')
      if (entry.type === '&') failures.push('禁止与调用者分离的后台执行')
      let line: Option.Option<CommandLine> = Option.some(entry.command)
      while (Option.isSome(line)) {
        failures.push(...BackgroundScripts.command(line.value.chain, scripts, scriptName))
        line = Option.fromUndefinedOr(line.value.then?.line)
      }
    }
    return failures
  }

  private static command(
    command: CommandChain,
    scripts: Readonly<Record<string, string>>,
    scriptName: Option.Option<string>,
  ): string[] {
    if (command.type !== 'command' || Option.isSome(Option.fromUndefinedOr(command.then)))
      return ['禁止子 shell、命令组和管道；通过受管 CLI 发起进程']
    const executable: Option.Option<string> = BackgroundScripts.word(command.args, 0)
    const unsafeArgument: boolean = command.args.some(
      (argument: Argument): boolean =>
        argument.type !== 'argument' ||
        argument.segments.some((segment: ArgumentSegment): boolean => segment.type === 'shell'),
    )
    if (
      unsafeArgument ||
      command.envs.some((env: EnvSegment): boolean =>
        env.args.some((arg: EnvSegment['args'][number]): boolean =>
          arg.segments.some((segment: ArgumentSegment): boolean => segment.type === 'shell'),
        ),
      )
    )
      return ['禁止命令替换和重定向']
    if (Option.isNone(executable)) return ['后台入口必须是已登记的静态命令']
    const entries: Option.Option<readonly string[]> = Option.fromUndefinedOr(
      BackgroundScripts.resourceEntries.get(executable.value),
    )
    if (Option.isSome(entries)) {
      return [`${executable.value} 必须经资源受管的根脚本执行`]
    }
    if (executable.value === 'pnpm')
      return ['pnpm 必须经 node tools/workspace.mjs exec -- pnpm 执行']
    if (
      executable.value === 'node' &&
      Option.contains(BackgroundScripts.word(command.args, 1), 'tools/workspace.mjs')
    ) {
      return BackgroundScripts.workspace(command.args, scripts, scriptName)
    }
    if (
      executable.value === 'mise' &&
      command.args.length === 3 &&
      Option.contains(BackgroundScripts.word(command.args, 1), 'run') &&
      Option.exists(
        BackgroundScripts.word(command.args, 2),
        (task: string): boolean => task.length > 0 && !task.startsWith('-'),
      )
    )
      return []
    if (executable.value === 'node' && BackgroundScripts.nodeEntry(command.args, scriptName))
      return []
    if (BackgroundScripts.native.has(executable.value)) return []
    return [`未登记的后台入口 ${executable.value}; 使用根脚本或已登记的原生命令`]
  }

  private static workspace(
    args: readonly Argument[],
    scripts: Readonly<Record<string, string>>,
    scriptName: Option.Option<string>,
  ): string[] {
    if (
      Option.contains(BackgroundScripts.word(args, 2), 'exec') &&
      Option.contains(BackgroundScripts.word(args, 3), '--') &&
      Option.contains(BackgroundScripts.word(args, 4), 'pnpm')
    )
      return BackgroundScripts.pnpm(args.slice(4), scripts, scriptName)
    const quietRun: boolean = Option.contains(BackgroundScripts.word(args, 3), '--silent')
    const taskIndex: number = quietRun ? 4 : 3
    if (
      args.length === taskIndex + 1 &&
      Option.contains(BackgroundScripts.word(args, 2), 'run') &&
      Option.exists(
        BackgroundScripts.word(args, taskIndex),
        (task: string): boolean => task.length > 0 && !task.startsWith('-'),
      )
    )
      return []
    return ['workspace 入口只接受 run 任务或 exec -- pnpm 根命令']
  }

  private static nodeEntry(args: readonly Argument[], scriptName: Option.Option<string>): boolean {
    const optimize: boolean = Option.contains(
      BackgroundScripts.word(args, 1),
      '--optimize-for-size',
    )
    if (Option.contains(scriptName, 'test:coverage') || Option.contains(scriptName, 'test'))
      return (
        !optimize &&
        Option.contains(BackgroundScripts.word(args, 1), './node_modules/vitest/vitest.mjs')
      )
    if (
      Option.exists(BackgroundScripts.word(args, 1), (entry: string): boolean =>
        [
          'node_modules/playwright/cli.js',
          'node_modules/vite/bin/vite.js',
          'node_modules/likec4/bin/likec4.mjs',
          'node_modules/storybook/dist/bin/dispatcher.js',
          'node_modules/@stryker-mutator/core/bin/stryker.js',
        ].includes(entry),
      )
    )
      return true
    const loaderIndex: number = optimize && Option.contains(scriptName, 'check:typed') ? 2 : 1
    return (
      Option.contains(BackgroundScripts.word(args, loaderIndex), '--import=tsx') &&
      Option.exists(
        BackgroundScripts.word(args, loaderIndex + 1),
        (file: string): boolean => file.length > 0 && file.charAt(0) !== '-',
      )
    )
  }

  private static pnpm(
    args: readonly Argument[],
    scripts: Readonly<Record<string, string>>,
    scriptName: Option.Option<string>,
  ): string[] {
    const quiet: boolean = Option.contains(BackgroundScripts.word(args, 1), '--silent')
    const offset: number = quiet ? 1 : 0
    const verb: Option.Option<string> = BackgroundScripts.word(args, 1 + offset)
    const target: Option.Option<string> = BackgroundScripts.word(args, 2 + offset)
    const run: boolean = Option.contains(verb, 'run')
    const forwarded: Option.Option<string> = run ? target : verb
    const resourceScript: boolean = Option.exists(forwarded, (name: string): boolean =>
      BackgroundScripts.resourceScripts.has(name),
    )
    if (resourceScript && args.length > (run ? 3 : 2) + offset)
      return ['转发 lint 或测试根脚本时禁止追加参数']
    if (Option.contains(verb, 'install')) return []
    const knownScript: boolean = Option.exists(forwarded, (name: string): boolean =>
      Option.isSome(EffectRecord.get(scripts, name)),
    )
    if (knownScript && (run || Option.isNone(scriptName))) return []
    if (
      Option.isNone(scriptName) &&
      Option.contains(verb, 'exec') &&
      Option.contains(target, 'playwright') &&
      ['install', 'install-deps'].some((step: string): boolean =>
        Option.contains(BackgroundScripts.word(args, 3), step),
      )
    )
      return []
    return ['未登记的后台入口 pnpm; 使用根脚本或已登记的原生命令']
  }

  private static word(args: readonly Argument[], index: number): Option.Option<string> {
    const argument: Option.Option<Argument> = Option.fromUndefinedOr(args[index])
    if (
      Option.isSome(argument) &&
      argument.value.type === 'argument' &&
      argument.value.segments.length === 1 &&
      argument.value.segments[0]?.type === 'text'
    ) {
      return Option.some(argument.value.segments[0].text)
    }
    return Option.none()
  }
}
