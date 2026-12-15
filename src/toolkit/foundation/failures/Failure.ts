import { z } from 'zod'

/** @anchor checked-exception-contracts */
export class QuillKitException extends Error {
  declare private readonly exceptionBrand: never
  public override readonly name: string = 'QuillKitException'

  public constructor(message: string, options: ErrorOptions = {}) {
    super(message, options)
  }
}

/** @anchor structured-failure */
export class Failure<Code extends string, Details extends object> extends QuillKitException {
  declare private readonly failureBrand: never
  public override readonly name: string = 'Failure'

  public constructor(
    public readonly code: Code,
    message: string,
    public readonly details: Details,
    options: ErrorOptions = {},
  ) {
    super(message, options)
  }
}

interface FailureGroupDetails {
  readonly failures: readonly Error[]
}

export class WorkspaceFailure extends Failure<'external-workspace-failure', object> {
  private static readonly missingFile: z.ZodType = z.object({ code: z.literal('ENOENT') })

  /** @external-input-exempt Node 文件 API 的拒绝值需要在 IO 边界识别。 */
  public static isMissingFile(cause: unknown): boolean {
    return cause instanceof Error && WorkspaceFailure.missingFile.safeParse(cause).success
  }
  /** @external-input-exempt JavaScript 拒绝原因归一化时保留原始值。 */
  private constructor(cause: unknown) {
    super('external-workspace-failure', '工作区操作抛出了非 Error 值', {}, { cause })
  }

  /** @external-input-exempt JavaScript 异常和 Promise 拒绝原因可以是任意值。 */
  public static from(this: void, cause: unknown): Error {
    return cause instanceof Error ? cause : new WorkspaceFailure(cause)
  }
}

/** @anchor structured-failure */
export class FailureGroup<Code extends string> extends Failure<Code, FailureGroupDetails> {
  declare private readonly groupBrand: never
  public override readonly name: string = 'FailureGroup'
  public readonly errors: Error[]

  public constructor(
    public override readonly code: Code,
    message: string,
    failures: readonly Error[],
    options: ErrorOptions = {},
  ) {
    super(code, message, { failures }, options)
    this.errors = [...failures]
  }
}
