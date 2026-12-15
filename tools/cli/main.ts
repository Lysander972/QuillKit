import { Cli } from './Cli.ts'
import { CommandDiagnosticsFailure } from './CommandDiagnosticsFailure.ts'
import { inspect } from 'node:util'

/** @anchor cli-boundary */
export class Entrypoint {
  private constructor() {}

  static {
    const args: readonly string[] = process.argv.slice(2)
    const command: string = args.slice(0, 1).join('')
    const start: number = performance.now()
    if (process.report.reportOnFatalError)
      process.stderr.write(`[node] ${command} pid=${String(process.pid)} start\n`)
    Cli.run(args)
      .then(
        (code: number): void => {
          process.exitCode = code
        },
        (failure: unknown): void => {
          console.error(
            failure instanceof CommandDiagnosticsFailure
              ? failure.details.diagnostics.join('\n')
              : inspect(failure, { depth: 4 }),
          )
          process.exitCode = 1
        },
      )
      .finally((): void => {
        if (process.report.reportOnFatalError) {
          const durationMs: number = Math.round(performance.now() - start)
          const peakRssKiB: number = process.resourceUsage().maxRSS
          process.stderr.write(
            `[node] ${command} pid=${String(process.pid)} durationMs=${String(durationMs)} peakRssKiB=${String(peakRssKiB)}\n`,
          )
        }
      })
  }
}
