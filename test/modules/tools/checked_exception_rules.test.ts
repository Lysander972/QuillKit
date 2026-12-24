import assert from 'node:assert/strict'
import ts from 'typescript'
import { test } from 'vitest'
import { Linter } from 'eslint'
import { Option } from 'effect'
import { resolve } from 'node:path'
import { CodebaseConfiguration } from '../../../tools/governance/coding/eslint/CodebaseConfiguration.ts'

export class CheckedExceptionRulesTest {
  private static readonly failurePath: string = resolve(
    '/repo/src/toolkit/foundation/failures/Failure.ts',
  ).replaceAll('\\', '/')
  private static readonly samplePath: string = resolve('/repo/src/example.ts').replaceAll('\\', '/')
  private static readonly independentPath: string = resolve('/repo/src/independent.ts').replaceAll(
    '\\',
    '/',
  )
  private static readonly failureSource: string =
    'export class QuillKitException extends Error { declare private readonly exceptionBrand: never }'

  private static lint(sample: string): string[] {
    const options: ts.CompilerOptions = {
      strict: true,
      target: ts.ScriptTarget.Latest,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      noEmit: true,
    }
    const host: ts.CompilerHost = {
      ...ts.createCompilerHost(options),
      fileExists: (fileName: string): boolean =>
        fileName === CheckedExceptionRulesTest.failurePath ||
        fileName === CheckedExceptionRulesTest.samplePath ||
        fileName === CheckedExceptionRulesTest.independentPath ||
        ts.sys.fileExists(fileName),
      directoryExists: (directoryName: string): boolean =>
        [
          resolve('/repo').replaceAll('\\', '/'),
          resolve('/repo/src').replaceAll('\\', '/'),
          resolve('/repo/src/toolkit').replaceAll('\\', '/'),
          resolve('/repo/src/toolkit/foundation').replaceAll('\\', '/'),
          resolve('/repo/src/toolkit/foundation/failures').replaceAll('\\', '/'),
        ].includes(directoryName) || ts.sys.directoryExists(directoryName),
      getSourceFile: (
        fileName: string,
        languageVersion: ts.ScriptTarget,
      ): ReturnType<ts.CompilerHost['getSourceFile']> => {
        if (fileName === CheckedExceptionRulesTest.failurePath)
          return ts.createSourceFile(
            fileName,
            CheckedExceptionRulesTest.failureSource,
            languageVersion,
            true,
          )
        if (fileName === CheckedExceptionRulesTest.samplePath)
          return ts.createSourceFile(fileName, sample, languageVersion, true)
        if (fileName === CheckedExceptionRulesTest.independentPath)
          return ts.createSourceFile(
            fileName,
            `import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
             export class IndependentFailure extends QuillKitException {}`,
            languageVersion,
            true,
          )
        return ts.createCompilerHost(options).getSourceFile(fileName, languageVersion)
      },
    }
    const program: ts.Program = ts.createProgram(
      [
        CheckedExceptionRulesTest.failurePath,
        CheckedExceptionRulesTest.samplePath,
        CheckedExceptionRulesTest.independentPath,
      ],
      options,
      host,
    )
    const root: string = resolve('/repo')
    const messages: Linter.LintMessage[] = new Linter({ cwd: root }).verify(
      sample,
      CodebaseConfiguration.javaStyle(
        ['src/example.ts'],
        [],
        Option.some({ programs: [program], tsconfigRootDir: root }),
      ),
      CheckedExceptionRulesTest.samplePath,
    )
    assert.deepEqual(
      messages.filter((message: Linter.LintMessage): boolean => message.fatal === true),
      [],
    )
    return messages
      .filter(
        (message: Linter.LintMessage): boolean =>
          message.ruleId === 'java-style/checked-exceptions',
      )
      .map((message: Linter.LintMessage): string => message.message)
  }

  static {
    test('按真实 TypeScript Program 检查受检异常契约传播、继承分派和终止重抛', (): void => {
      const valid: string = `
    import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
    export class DataFailure extends QuillKitException {}
    export class DetailedDataFailure extends DataFailure {}
    /** @throws {DetailedDataFailure} */
    export function readData(): void { throw new DetailedDataFailure() }
    /** @throws {DetailedDataFailure} */
    export function forwardData(): void { readData() }
    export function consumeData(): void {
      try { forwardData() } catch (cause: unknown) {
        if (cause instanceof DetailedDataFailure) { return }
        else if (cause instanceof DataFailure) { return }
        else { throw cause }
      }
    }
  `
      assert.deepEqual(CheckedExceptionRulesTest.lint(valid), [])

      const invalid: string = `
    import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
    export class DataFailure extends QuillKitException {}
    export class DetailedDataFailure extends DataFailure {}
    export class PlainError extends Error {}
    export function missingContract(): void { throw new DetailedDataFailure() }
    /** @throws {PlainError} */
    export function wrongContract(): void { throw new DetailedDataFailure() }
    /** @throws {DetailedDataFailure} */
    export function readData(): void { throw new DetailedDataFailure() }
    /** @throws {DetailedDataFailure} */
    export function forwardData(): void { readData() }
    export function invalidOrder(): void {
      try { forwardData() } catch (cause: unknown) {
        if (cause instanceof DataFailure) { return }
        else if (cause instanceof DetailedDataFailure) { return }
        else { throw cause }
      }
    }
    export function missingElse(): void {
      try { forwardData() } catch (cause: unknown) {
        if (cause instanceof DetailedDataFailure) { return }
        throw cause
      }
    }
  `
      assert.deepEqual(CheckedExceptionRulesTest.lint(invalid), [
        '缺少覆盖 DetailedDataFailure 的 JSDoc @throws 契约。',
        '@throws 类型必须继承 QuillKitException。',
        '缺少覆盖 DetailedDataFailure 的 JSDoc @throws 契约。',
        '异常分支必须按具体派生类型到父类型排列。',
        '缺少覆盖 DetailedDataFailure 的 JSDoc @throws 契约。',
        '受检异常捕获必须使用按类型分派并以直接重抛收尾的 if 链。',
      ])
    })

    test('抛出表达式中的函数调用仍需传播异常契约', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class PrepareFailure extends QuillKitException {}
        export class ResultFailure extends QuillKitException {}
        /** @throws {PrepareFailure} */
        export function createFailure(): ResultFailure { throw new PrepareFailure() }
        /** @throws {ResultFailure} */
        export function run(): never { throw createFailure() }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 PrepareFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('条件重抛会向调用方传播受检异常', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        /** @throws {DataFailure} */
        export function readData(): void { throw new DataFailure() }
        export function consumeData(rethrow: boolean): void {
          try { readData() } catch (cause: unknown) {
            if (cause instanceof DataFailure) {
              if (rethrow) throw cause
              return
            } else { throw cause }
          }
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 DataFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('通过父类型分支重抛时保留实际声明的子类型', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        export class DetailedFailure extends DataFailure {}
        /** @throws {DetailedFailure} */
        export function readData(): void { throw new DetailedFailure() }
        /** @throws {DetailedFailure} */
        export function forwardData(rethrow: boolean): void {
          try { readData() } catch (cause: unknown) {
            if (cause instanceof DataFailure) {
              if (rethrow) throw cause
              return
            } else { throw cause }
          }
        }
        /** @throws {DetailedFailure} */
        export function replaceOrForward(rethrow: boolean): void {
          try { readData() } catch (cause: unknown) {
            if (cause instanceof DataFailure) {
              if (rethrow) throw new DataFailure()
              throw cause
            } else { throw cause }
          }
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 DataFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('处理异常后可以继续执行后续语句', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        /** @throws {DataFailure} */
        export function readData(): void { throw new DataFailure() }
        export function consumeData(): number {
          let recovered = false
          try { readData() } catch (cause: unknown) {
            if (cause instanceof DataFailure) { recovered = true }
            else { throw cause }
          }
          return recovered ? 1 : 0
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [])
    })

    test('受检异常分支后允许按继承顺序处理 Error', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        /** @throws {DataFailure} */
        export function readData(): void { throw new DataFailure() }
        export function consumeData(): void {
          try { readData() } catch (cause: unknown) {
            if (cause instanceof DataFailure) { return }
            else if (cause instanceof Error) { return }
            else { throw cause }
          }
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [])
    })

    test('Error 父类型分支中的条件重抛保留受检异常', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        /** @throws {DataFailure} */
        export function readData(): void { throw new DataFailure() }
        export function consumeData(rethrow: boolean): void {
          try { readData() } catch (cause: unknown) {
            if (cause instanceof Error) {
              if (rethrow) throw cause
            } else { throw cause }
          }
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 DataFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('重抛受检异常时即使存在未受检联合成员也要传播', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        export class OtherError extends Error {}
        /** @throws {DataFailure} */
        export function readData(): void { throw new DataFailure() }
        export function consumeData(): void {
          try { readData() } catch (cause: unknown) {
            if (cause instanceof Error) {
              if (cause instanceof DataFailure || cause instanceof OtherError) throw cause
            } else { throw cause }
          }
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 DataFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('嵌套捕获会追踪外层异常的重抛与处理', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        /** @throws {DataFailure} */
        export function readData(): void { throw new DataFailure() }
        export function consumeData(): void {
          try { readData() } catch (cause: unknown) {
            if (cause instanceof Error) {
              try { throw cause } catch (nested: unknown) {
                if (nested instanceof DataFailure) { return }
                else { throw nested }
              }
            } else { throw cause }
          }
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [])
    })

    test('父类契约覆盖的派生异常可在分支中单独重抛', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class ReadFailure extends QuillKitException {}
        export class MissingRecord extends ReadFailure {}
        /** @throws {ReadFailure} */
        export function read(): void { throw new MissingRecord() }
        export function recover(): void {
          try { read() } catch (cause: unknown) {
            if (cause instanceof MissingRecord) { throw cause }
            else if (cause instanceof ReadFailure) { return }
            else { throw cause }
          }
        }
        /** @throws {MissingRecord} */
        export function forward(): void {
          try { read() } catch (cause: unknown) {
            if (cause instanceof MissingRecord) { throw cause }
            else if (cause instanceof ReadFailure) { return }
            else { throw cause }
          }
        }
        export function recoverWhenPresent(): void {
          try { read() } catch (cause: unknown) {
            if (cause instanceof ReadFailure) {
              if (cause instanceof MissingRecord) throw cause
            } else { throw cause }
          }
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 MissingRecord 的 JSDoc @throws 契约。',
        '缺少覆盖 MissingRecord 的 JSDoc @throws 契约。',
      ])
    })

    test('解析仅在 JSDoc 契约中引用的模块异常类型', (): void => {
      const sample: string = `
        /** @throws {import('./independent.js').IndependentFailure} */
        export function source(): void {}
        export function caller(): void { source() }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 IndependentFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('通过接口调用时传播方法声明的异常契约', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        export interface Reader {
          /** @throws {DataFailure} */
          read(): void
        }
        export function run(reader: Reader): void { reader.read() }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 DataFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('捕获后原样重抛只传播原异常，不要求类型分派链', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        /** @throws {DataFailure} */
        export function readData(): void { throw new DataFailure() }
        export function forwardData(): void {
          try { readData() } catch (cause: unknown) { throw cause }
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 DataFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('父类异常传播覆盖同一方法内传播的派生异常', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class DataFailure extends QuillKitException {}
        export class DetailedFailure extends DataFailure {}
        /** @throws {DataFailure} */
        export function readData(): void { throw new DataFailure() }
        /** @throws {DetailedFailure} */
        export function readDetailedData(): void { throw new DetailedFailure() }
        export function forwardData(): void {
          readData()
          readDetailedData()
        }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [
        '缺少覆盖 DataFailure 的 JSDoc @throws 契约。',
      ])
    })

    test('泛型受检异常契约覆盖可赋值的具体子类', (): void => {
      const sample: string = `
        import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
        export class Failure<Code extends string, Details extends object> extends QuillKitException {
          public constructor(public readonly code: Code, public readonly details: Details) {
            super(code)
          }
        }
        export class FailureGroup<Code extends string> extends Failure<Code, { failures: readonly Error[] }> {}
        export class DataFailure extends Failure<'data', { id: string }> {
          public constructor() { super('data', { id: 'record' }) }
        }
        export class DataFailureGroup extends FailureGroup<'data-group'> {}
        export type AnyFailure = Failure<string, object>
        export type AnyFailureGroup = FailureGroup<string>
        /** @throws {AnyFailure} */
        export function readData(): void { throw new DataFailure() }
        /** @throws {AnyFailureGroup} */
        export function readDataGroup(): void { throw new DataFailureGroup('data-group', { failures: [] }) }
        /** @throws {AnyFailure} */
        export function forwardData(): void { readData() }
        /** @throws {AnyFailureGroup} */
        export function forwardDataGroup(): void { readDataGroup() }
      `
      assert.deepEqual(CheckedExceptionRulesTest.lint(sample), [])
    })
  }
}
