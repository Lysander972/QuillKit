import assert from 'node:assert/strict'
import { test } from 'vitest'
import { FrontendLog, type LogDestination } from '../../../src/frontend/plugin/FrontendLog.ts'

/**
 * @anchor frontend-log-destination
 * @anchor host-shell-logging
 * @anchor logging-statistics-contract
 */
export class FrontendLogTest {
  private constructor() {}

  static {
    test('各级日志交给原生通道并保留调用性能与异常正文', (): void => {
      const messages: Record<keyof LogDestination, string[]> = {
        trace: [],
        debug: [],
        info: [],
        warn: [],
        error: [],
      }
      const { logger }: FrontendLog = new FrontendLog({
        trace(message: string): void {
          messages.trace.push(message)
        },
        debug(message: string): void {
          messages.debug.push(message)
        },
        info(message: string): void {
          messages.info.push(message)
        },
        warn(message: string): void {
          messages.warn.push(message)
        },
        error(message: string): void {
          messages.error.push(message)
        },
      })
      logger.trace('扫描文件')
      logger.debug('更新索引')
      logger.info(
        {
          event: 'finished',
          operation: 'patch_mech_view',
          invocationId: 'demo',
          completion: {
            outcome: 'succeeded',
            finishedAt: 1230,
            performance: {
              durationMs: 1220,
              stages: [{ stage: 'view-compute', durationMs: 1100 }],
            },
          },
        },
        'Host 调用',
      )
      logger.warn('版本检查失败')
      logger
        .child({ component: 'sidebar' })
        .error(
          { err: new AggregateError([new Error('query failed\n路径')], '刷新失败') },
          '交互失败',
        )
      logger.fatal('Host 停止')
      assert.deepEqual(messages, {
        trace: ['扫描文件'],
        debug: ['更新索引'],
        info: [
          'Host 调用 | finished | patch_mech_view | demo | succeeded | 1220.0ms | view-compute=1100.0ms',
        ],
        warn: ['版本检查失败'],
        error: ['[sidebar] 交互失败 | 刷新失败；query failed ⏎ 路径', 'Host 停止'],
      })
    })
  }
}
