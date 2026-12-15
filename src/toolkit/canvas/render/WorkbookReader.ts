import { readSheet, type Row } from 'read-excel-file/node'
import { Failure } from '../../foundation/failures/Failure.ts'

export type WorkbookRows = readonly Row[]

export class WorkbookReader {
  private constructor() {}

  /** @throws {Failure<"workbook-format", {}>} 工作簿无法读取。 */
  public static async read(bytes: Uint8Array): Promise<WorkbookRows> {
    try {
      return await readSheet(Buffer.from(bytes), 1, { trim: false })
    } catch (cause: unknown) {
      if (cause instanceof Error) {
        throw new Failure('workbook-format', cause.message, {}, { cause })
      } else {
        throw cause
      }
    }
  }
}
