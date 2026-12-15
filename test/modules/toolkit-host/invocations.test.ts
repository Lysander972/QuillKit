import type { Subscription } from 'rxjs'
import { firstValueFrom, filter } from 'rxjs'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import pino from 'pino'
import { expect, test } from 'vitest'
import {
  InvocationRecordsService,
  StartedInvocationEvent,
  FinishedInvocationEvent,
  type InvocationRecord,
  type InvocationRecordsPort,
  type InvocationStatistics,
} from '../../../src/toolkit/workspace/host/composition/invocations/InvocationRecords.ts'
import { InvocationOutcome } from '../../../src/toolkit/workspace/host/composition/invocations/InvocationRecords.ts'

/**
 * @anchor invocation-records-contract
 * @anchor invocation-event-contract
 * @anchor invocation-display-flow
 */
export class InvocationRecordsTest {
  private constructor() {}

  static {
    test('会话统计累计开始次数，成功率只按成功与失败的终态计算', async (): Promise<void> => {
      const first: InvocationRecordsService = InvocationRecordsService.open(
        pino({ level: 'silent' }),
      )
      const second: InvocationRecordsService = InvocationRecordsService.open(
        pino({ level: 'silent' }),
      )
      try {
        const records: InvocationRecordsPort = first
        const isolated: InvocationRecordsPort = second
        const cases: readonly (readonly [string, string, FinishedInvocationEvent['outcome']])[] = [
          ['1', 'query', InvocationOutcome.Succeeded],
          ['2', 'query', InvocationOutcome.Failed],
          ['3', 'query', InvocationOutcome.Canceled],
          ['4', 'read', InvocationOutcome.Canceled],
        ]
        for (const [id, operation, outcome] of cases) {
          records.run(new StartedInvocationEvent(id, operation, Number(id)))
          records.run(
            new FinishedInvocationEvent(
              id,
              Number(id) + 4,
              outcome,
              outcome === InvocationOutcome.Failed ? ['文件不可读'] : [],
            ),
          )
        }
        records.run(new StartedInvocationEvent('5', 'query', 9))
        assert.deepEqual(await firstValueFrom(records.statisticsChanges()), records.statistics())
        assert.deepEqual(records.statistics(), [
          {
            operation: 'query',
            started: 4,
            succeeded: 1,
            failed: 1,
            canceled: 1,
            successRate: Option.some(0.5),
            from: 1,
            until: 7,
            diagnostics: ['文件不可读'],
            latency: Option.none(),
          },
          {
            operation: 'read',
            started: 1,
            succeeded: 0,
            failed: 0,
            canceled: 1,
            successRate: Option.none(),
            from: 4,
            until: 8,
            diagnostics: [],
            latency: Option.none(),
          },
        ])
        assert.deepEqual(isolated.statistics(), [])
      } finally {
        await Promise.all([first[Symbol.asyncDispose](), second[Symbol.asyncDispose]()])
      }
    })
    test.each<FinishedInvocationEvent['outcome']>([
      InvocationOutcome.Succeeded,
      InvocationOutcome.Failed,
      InvocationOutcome.Canceled,
    ])(
      '开始到 %s 终态保留输入并交付独立只读快照',
      async (outcome: FinishedInvocationEvent['outcome']): Promise<void> => {
        const runtime: InvocationRecordsService = InvocationRecordsService.open(
          pino({ level: 'silent' }),
        )
        try {
          const records: InvocationRecordsPort = runtime
          assert.ok(Option.isNone(records.read('missing')))
          const started: StartedInvocationEvent = new StartedInvocationEvent(
            'call',
            'read_entities_by_name',
            1,
          )
          Object.freeze(started)
          const running: InvocationRecord = records.run(started)
          assert.ok(Option.isNone(running.completion))
          const diagnostics: string[] = ['实际诊断："引号"\\路径\n😀']
          const finished: FinishedInvocationEvent = new FinishedInvocationEvent(
            'call',
            2,
            outcome,
            diagnostics,
          )
          Object.freeze(finished)
          const result: InvocationRecord = records.run(finished)
          diagnostics.push('调用方后续变化')
          assert.deepEqual(Option.getOrThrow(result.completion), {
            finishedAt: 2,
            outcome,
            diagnostics: ['实际诊断："引号"\\路径\n😀'],
            summary: Option.none(),
            performance: Option.none(),
          })
          assert.ok(Option.isNone(running.completion))
          assert.equal(Option.getOrThrow(records.read('call')), result)
          assert.throws((): void => {
            Object.assign(result, { operation: '污染' })
          }, TypeError)
          assert.throws((): void => {
            Object.assign(Option.getOrThrow(result.completion).diagnostics, { 0: '污染' })
          }, TypeError)
          assert.equal(started.operation, 'read_entities_by_name')
        } finally {
          await runtime[Symbol.asyncDispose]()
        }
      },
    )

    test('重复开始、未知结束、重复终态及错误时间不改变已有记录', async (): Promise<void> => {
      const runtime: InvocationRecordsService = InvocationRecordsService.open(
        pino({ level: 'silent' }),
      )
      try {
        const records: InvocationRecordsPort = runtime
        await expect(
          Promise.resolve().then((): ReturnType<typeof records.run> =>
            records.run(new FinishedInvocationEvent('unknown', 2, InvocationOutcome.Failed, [])),
          ),
        ).rejects.toThrow('调用未开始')
        await expect(
          Promise.resolve().then((): ReturnType<typeof records.run> =>
            records.run(new StartedInvocationEvent('', 'query', 1)),
          ),
        ).rejects.toThrow('必须非空')
        const started: InvocationRecord = records.run(
          new StartedInvocationEvent('call', 'query', 10),
        )
        await expect(
          Promise.resolve().then((): ReturnType<typeof records.run> =>
            records.run(new StartedInvocationEvent('call', 'other', 12)),
          ),
        ).rejects.toThrow('调用已开始')
        await expect(
          Promise.resolve().then((): ReturnType<typeof records.run> =>
            records.run(
              new FinishedInvocationEvent('call', Number.NaN, InvocationOutcome.Failed, []),
            ),
          ),
        ).rejects.toThrow('完成时间')
        assert.equal(Option.getOrThrow(records.read('call')), started)
        const finished: InvocationRecord = records.run(
          new FinishedInvocationEvent('call', 12, InvocationOutcome.Failed, ['原始失败']),
        )
        await expect(
          Promise.resolve().then((): ReturnType<typeof records.run> =>
            records.run(new FinishedInvocationEvent('call', 13, InvocationOutcome.Succeeded, [])),
          ),
        ).rejects.toThrow('调用已结束')
        assert.equal(Option.getOrThrow(records.read('call')), finished)
      } finally {
        await runtime[Symbol.asyncDispose]()
      }
    })

    test('并发重复事件只有一次开始和一次真实终态', async (): Promise<void> => {
      const output: string[] = []
      const runtime: InvocationRecordsService = InvocationRecordsService.open(
        pino(
          { timestamp: false, base: null },
          {
            write: (line: string): void => {
              output.push(line)
            },
          },
        ),
      )
      try {
        const records: InvocationRecordsPort = runtime
        const started: PromiseSettledResult<InvocationRecord>[] = await Promise.allSettled(
          Array.from({ length: 16 }, (): Promise<InvocationRecord> =>
            Promise.resolve().then((): ReturnType<typeof records.run> =>
              records.run(new StartedInvocationEvent('same', 'query', 1)),
            ),
          ),
        )
        assert.equal(
          started.filter(
            (result: PromiseSettledResult<InvocationRecord>): boolean =>
              result.status === 'fulfilled',
          ).length,
          1,
        )
        const finished: PromiseSettledResult<InvocationRecord>[] = await Promise.allSettled(
          Array.from({ length: 16 }, (): Promise<InvocationRecord> =>
            Promise.resolve().then((): ReturnType<typeof records.run> =>
              records.run(new FinishedInvocationEvent('same', 2, InvocationOutcome.Succeeded, [])),
            ),
          ),
        )
        assert.equal(
          finished.filter(
            (result: PromiseSettledResult<InvocationRecord>): boolean =>
              result.status === 'fulfilled',
          ).length,
          1,
        )
        assert.equal(output.length, 2)
        assert.equal(
          Option.getOrThrow(Option.getOrThrow(records.read('same')).completion).outcome,
          'succeeded',
        )
      } finally {
        await runtime[Symbol.asyncDispose]()
      }
    })

    test('最近500条终态淘汰旧历史，活动记录不丢失，展示始终有界', async (): Promise<void> => {
      const runtime: InvocationRecordsService = InvocationRecordsService.open(
        pino({ level: 'silent' }),
      )
      try {
        const records: InvocationRecordsPort = runtime
        records.run(new StartedInvocationEvent('active', 'long', 0))
        for (let index: number = 0; index < 502; index++) {
          records.run(new StartedInvocationEvent(String(index), 'short', 1))
          records.run(
            new FinishedInvocationEvent(String(index), 2, InvocationOutcome.Succeeded, []),
          )
        }
        assert.ok(Option.isNone(records.read('0')))
        assert.ok(Option.isNone(records.read('1')))
        assert.ok(Option.isSome(records.read('2')))
        assert.ok(Option.isNone(Option.getOrThrow(records.read('active')).completion))
        const snapshots: (readonly InvocationRecord[])[] = [await firstValueFrom(records.changes())]
        assert.equal(snapshots[0]?.length, 500)
        const statistics: readonly InvocationStatistics[] = await firstValueFrom(
          records.statisticsChanges(),
        )
        assert.equal(
          statistics.find((entry: InvocationStatistics): boolean => entry.operation === 'short')
            ?.started,
          502,
        )
        records.run(new FinishedInvocationEvent('active', 3, InvocationOutcome.Canceled, []))
        assert.ok(Option.isNone(records.read('2')))
        assert.equal(
          Option.getOrThrow(Option.getOrThrow(records.read('active')).completion).outcome,
          'canceled',
        )
      } finally {
        await runtime[Symbol.asyncDispose]()
      }
    })

    test('订阅立即交付当前快照并按序发布全部终态，取消订阅后停止交付', async (): Promise<void> => {
      await using records: InvocationRecordsService = InvocationRecordsService.open(
        pino({ enabled: false }),
      )
      const snapshots: (readonly InvocationRecord[])[] = []
      const subscription: Subscription = records
        .changes()
        .subscribe((items: readonly InvocationRecord[]): void => {
          snapshots.push(items)
        })
      assert.deepEqual(snapshots, [[]])
      for (let index: number = 0; index < 10; index++) {
        const id: string = String(index)
        records.run(new StartedInvocationEvent(id, 'query', 1))
        records.run(new FinishedInvocationEvent(id, 2, InvocationOutcome.Succeeded, []))
      }
      assert.equal(snapshots.length, 21)
      assert.equal(
        snapshots
          .at(-1)
          ?.filter((item: InvocationRecord): boolean => Option.isSome(item.completion)).length,
        10,
      )
      subscription.unsubscribe()
      records.run(new StartedInvocationEvent('later', 'query', 3))
      assert.equal(snapshots.length, 21)
    })
    test('订阅和登记竞争后终态可达', async (): Promise<void> => {
      await using records: InvocationRecordsService = InvocationRecordsService.open(
        pino({ enabled: false }),
      )
      const completed: Promise<readonly InvocationRecord[]> = firstValueFrom(
        records
          .changes()
          .pipe(
            filter((items: readonly InvocationRecord[]): boolean =>
              items.some((item: InvocationRecord): boolean => Option.isSome(item.completion)),
            ),
          ),
      )
      records.run(new StartedInvocationEvent('race', 'query', 1))
      const result: InvocationRecord = records.run(
        new FinishedInvocationEvent('race', 2, InvocationOutcome.Succeeded, []),
      )
      assert.deepEqual(await completed, [result])
    })
    test('关闭释放记录并结束等待订阅，两个工作区互相隔离', async (): Promise<void> => {
      const records: InvocationRecordsService = InvocationRecordsService.open(
        pino({ enabled: false }),
      )
      await using other: InvocationRecordsService = InvocationRecordsService.open(
        pino({ enabled: false }),
      )
      const done: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      records.changes().subscribe({
        complete: (): void => {
          done.resolve(true)
        },
      })
      records.run(new StartedInvocationEvent('same', 'first', 1))
      other.run(new StartedInvocationEvent('same', 'second', 1))
      await records[Symbol.asyncDispose]()
      await done.promise
      assert.throws((): ReturnType<typeof records.read> => records.read('same'), {
        code: 'invocation-records',
      })
      assert.throws(
        (): ReturnType<typeof records.run> =>
          records.run(new StartedInvocationEvent('new', 'query', 1)),
        { code: 'invocation-records' },
      )
      assert.equal(Option.getOrThrow(other.read('same')).operation, 'second')
    })
    test('日志输出异常如实交付，实际终态保持成功', async (): Promise<void> => {
      const runtime: InvocationRecordsService = InvocationRecordsService.open(
        pino(
          { timestamp: false, base: null },
          {
            write: (): void => {
              throw new Error('输出失败')
            },
          },
        ),
      )
      try {
        const records: InvocationRecordsPort = runtime
        await expect(
          Promise.resolve().then((): ReturnType<typeof records.run> =>
            records.run(new StartedInvocationEvent('call', 'query', 1)),
          ),
        ).rejects.toThrow('输出失败')
        await expect(
          Promise.resolve().then((): ReturnType<typeof records.run> =>
            records.run(new FinishedInvocationEvent('call', 2, InvocationOutcome.Succeeded, [])),
          ),
        ).rejects.toThrow('输出失败')
        assert.equal(
          Option.getOrThrow(Option.getOrThrow(records.read('call')).completion).outcome,
          'succeeded',
        )
      } finally {
        await runtime[Symbol.asyncDispose]()
      }
    })
  }
}
