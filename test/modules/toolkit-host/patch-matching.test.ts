import assert from 'node:assert/strict'
import { expect, test } from 'vitest'
import { PatchMatcher, PatchMatchFailure, type PatchEdit } from '../../../src/mcp/PatchMatcher.ts'

interface PatchExample {
  readonly original: string
  readonly oldText: string
  readonly newText: string
  readonly expected: string
}

/** @anchor patch-matching-contract */
export class PatchMatchingTest {
  private constructor() {}

  static {
    test('迁移单片段替换和多编辑顺序，保持原文及只读编辑集合', (): void => {
      const originalText: string = 'namespace 示例 {\r\n  const 文本 = "\\u4e2d😀"\r\n}\r\n'
      const edits: readonly PatchEdit[] = Object.freeze([
        Object.freeze({ oldText: '文本', newText: '标题', replaceAll: false }),
        Object.freeze({ oldText: '标题', newText: '', replaceAll: true }),
      ])
      const before: readonly PatchEdit[] = structuredClone(edits)
      assert.equal(
        PatchMatcher.apply(originalText, edits),
        'namespace 示例 {\r\n  const  = "\\u4e2d😀"\r\n}\r\n',
      )
      assert.deepEqual(edits, before)
    })

    test.each<PatchExample>([
      {
        original: 'first middle last',
        oldText: 'first',
        newText: '开始',
        expected: '开始 middle last',
      },
      {
        original: 'first middle last',
        oldText: 'last',
        newText: '结束',
        expected: 'first middle 结束',
      },
      { original: '整段😀', oldText: '整段😀', newText: '', expected: '' },
      {
        original: '<Node text="原文"/>',
        oldText: '原文',
        newText: "$&$`$'$$",
        expected: '<Node text="$&$`$\'$$"/>',
      },
      { original: 'a', oldText: 'a', newText: 'aaa', expected: 'aaa' },
      { original: 'same', oldText: 'same', newText: 'same', expected: 'same' },
    ])(
      '唯一精确匹配：$original → $expected',
      ({ original, oldText, newText, expected }: PatchExample): void => {
        assert.equal(
          PatchMatcher.apply(original, [{ oldText, newText, replaceAll: false }]),
          expected,
        )
      },
    )

    test.each<PatchExample>([
      { original: 'a a a', oldText: 'a', newText: 'aa', expected: 'aa aa aa' },
      { original: 'aa aa', oldText: 'aa', newText: '', expected: ' ' },
      { original: 'x--x--x', oldText: 'x', newText: '', expected: '----' },
      { original: '唯一', oldText: '唯一', newText: '替换', expected: '替换' },
      { original: 'same same', oldText: 'same', newText: 'same', expected: 'same same' },
    ])(
      '迁移 replaceAll，替换文本不参与本轮搜索：$original',
      ({ original, oldText, newText, expected }: PatchExample): void => {
        assert.equal(
          PatchMatcher.apply(original, [{ oldText, newText, replaceAll: true }]),
          expected,
        )
      },
    )

    test('拒绝空编辑集合及空 oldText，保留删除语义', (): void => {
      expect((): string => PatchMatcher.apply('source', [])).toThrow('编辑集合不能为空')
      for (const replaceAll of [false, true]) {
        expect((): string =>
          PatchMatcher.apply('source', [{ oldText: '', newText: 'new', replaceAll }]),
        ).toThrow('第 1 项缺少待替换原文')
      }
      assert.equal(
        PatchMatcher.apply('source', [{ oldText: 'source', newText: '', replaceAll: false }]),
        '',
      )
    })

    test.each([false, true])(
      '零命中和同值零命中均失败：replaceAll=%s',
      (replaceAll: boolean): void => {
        for (const newText of ['replacement', 'absent']) {
          expect((): string =>
            PatchMatcher.apply('source', [{ oldText: 'absent', newText, replaceAll }]),
          ).toThrow('第 1 项未找到原文')
        }
      },
    )

    test('多命中报告当前步骤的 UTF-16 位置，包含 emoji、换行及同值替换', (): void => {
      for (const newText of ['changed', '目标']) {
        assert.throws(
          (): string =>
            PatchMatcher.apply('😀目标\r\n目标', [{ oldText: '目标', newText, replaceAll: false }]),
          (failure: unknown): boolean => {
            assert.ok(failure instanceof PatchMatchFailure)
            assert.equal(failure.code, 'patch-ambiguous-match')
            assert.deepEqual(failure.details, { editNumber: 1, offsets: [2, 6] })
            return true
          },
        )
      }
      assert.throws(
        (): string =>
          PatchMatcher.apply('seed', [
            { oldText: 'seed', newText: '😀目标\r\n目标', replaceAll: false },
            { oldText: '目标', newText: 'changed', replaceAll: false },
          ]),
        (failure: unknown): boolean => {
          assert.ok(failure instanceof PatchMatchFailure)
          assert.deepEqual(failure.details, { editNumber: 2, offsets: [2, 6] })
          return true
        },
      )
    })

    test.each([false, true])('重叠命中明确拒绝：replaceAll=%s', (replaceAll: boolean): void => {
      assert.throws(
        (): string => PatchMatcher.apply('ababa', [{ oldText: 'aba', newText: 'x', replaceAll }]),
        (failure: unknown): boolean => {
          assert.ok(failure instanceof PatchMatchFailure)
          assert.equal(failure.code, 'patch-overlapping-matches')
          assert.deepEqual(failure.details, { editNumber: 1, offsets: [0, 2] })
          return true
        },
      )
      expect((): string =>
        PatchMatcher.apply('aaa', [{ oldText: 'aa', newText: 'aa', replaceAll }]),
      ).toThrow('命中区间重叠')
    })

    test('相邻区间可全部替换，末尾不足一个片段的字符原样保留', (): void => {
      assert.equal(
        PatchMatcher.apply('abababa', [{ oldText: 'ab', newText: 'X', replaceAll: true }]),
        'XXXa',
      )
    })

    test('后续编辑消费前一步结果，同一步全部替换不搜索新文本', (): void => {
      assert.equal(
        PatchMatcher.apply('x x', [
          { oldText: 'x', newText: 'xx', replaceAll: true },
          { oldText: 'xx xx', newText: 'done', replaceAll: false },
        ]),
        'done',
      )
    })

    test('后续失败整体抛错，原输入和编辑集合保持原状，下一次调用独立', (): void => {
      const original: string = 'start'
      const edits: readonly PatchEdit[] = Object.freeze([
        Object.freeze({ oldText: 'start', newText: 'middle', replaceAll: false }),
        Object.freeze({ oldText: 'absent', newText: 'end', replaceAll: false }),
      ])
      const before: readonly PatchEdit[] = structuredClone(edits)
      expect((): string => PatchMatcher.apply(original, edits)).toThrow('第 2 项未找到原文')
      assert.equal(original, 'start')
      assert.deepEqual(edits, before)
      assert.equal(
        PatchMatcher.apply(original, [{ oldText: 'start', newText: 'end', replaceAll: false }]),
        'end',
      )
    })

    test.each<PatchExample>([
      {
        original: '保留\r\n😀a\r\nb\r尾部',
        oldText: 'a\nb',
        newText: 'c\nd',
        expected: '保留\r\n😀c\nd\r尾部',
      },
      {
        original: '开头\r\n  a\r\n\tb\r\n  结尾',
        oldText: '\ta\nb\n',
        newText: '  c\n',
        expected: '开头\r\n  c\n  结尾',
      },
      { original: 'she said → ok', oldText: 'said \\u2192 ok', newText: 'X', expected: 'she X' },
      { original: 'said \\u2192 ok', oldText: 'said → ok', newText: 'X', expected: 'X' },
      {
        original: 'grin 😀 done',
        oldText: 'grin \\uD83D\\uDE00 done',
        newText: 'X',
        expected: 'X',
      },
      {
        original: 'grin \\uD83D\\uDE00 done',
        oldText: 'grin 😀 done',
        newText: 'X',
        expected: 'X',
      },
      { original: 'a\r\nb\na\nb', oldText: 'a\nb', newText: 'X', expected: 'a\r\nb\nX' },
    ])(
      '按阶段取得唯一命中并替换原始区间：$oldText',
      ({ original, oldText, newText, expected }: PatchExample): void => {
        assert.equal(
          PatchMatcher.apply(original, [{ oldText, newText, replaceAll: false }]),
          expected,
        )
      },
    )

    test('全量替换可校正换行，后续编辑读取这一阶段的替换结果', (): void => {
      assert.equal(
        PatchMatcher.apply('a\r\nb\r末尾\ra\nb', [
          { oldText: 'a\nb', newText: ' →', replaceAll: true },
          { oldText: '\\u2192\r末尾', newText: '完成', replaceAll: false },
        ]),
        ' 完成\r →',
      )
    })

    test.each([
      { original: 'she said → ok', oldText: 'said \\u2192 ok' },
      { original: 'said \\u2192 ok', oldText: 'said → ok' },
      { original: 'a\n  b', oldText: 'a\nb' },
    ])(
      '全量替换禁止缩进和转义阶段：$original',
      ({ original, oldText }: Pick<PatchExample, 'original' | 'oldText'>): void => {
        expect((): string =>
          PatchMatcher.apply(original, [{ oldText, newText: 'X', replaceAll: true }]),
        ).toThrow('第 1 项未找到原文')
      },
    )

    test.each([
      { original: '→ →', oldText: '\\u2192' },
      { original: '\\u2192 \\u2192', oldText: '→' },
      { original: '→😀 / \\u2192\\uD83D\\uDE00', oldText: '\\u2192😀' },
      { original: 'a\n  b\na\n\tb', oldText: 'a\nb' },
      { original: 'abc', oldText: ' \t' },
      { original: '\\→', oldText: '\\\\u2192' },
      { original: 'Value', oldText: 'value' },
      { original: 'a  b', oldText: 'a b' },
    ])(
      '拒绝多处模糊命中、空投影片段和行内差异：$original',
      ({ original, oldText }: Pick<PatchExample, 'original' | 'oldText'>): void => {
        assert.throws(
          (): string =>
            PatchMatcher.apply(original, [{ oldText, newText: 'X', replaceAll: false }]),
          (failure: unknown): boolean => {
            assert.ok(failure instanceof PatchMatchFailure)
            assert.equal(failure.code, 'patch-no-match')
            assert.deepEqual(failure.details, { editNumber: 1, offsets: [] })
            return true
          },
        )
      },
    )

    test('精确替换保留 BOM、混合换行、Tab、字面转义和未管理文本', (): void => {
      const original: string = '\uFEFF\tconst 文本 = "\\u2192😀";\r\n  next();\nlast\r'
      assert.equal(
        PatchMatcher.apply(original, [
          { oldText: '\\u2192😀', newText: '→\\uD83D\\uDE00', replaceAll: false },
        ]),
        '\uFEFF\tconst 文本 = "→\\uD83D\\uDE00";\r\n  next();\nlast\r',
      )
    })
  }
}
