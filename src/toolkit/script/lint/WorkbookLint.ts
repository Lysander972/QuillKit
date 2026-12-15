import { Option, Result } from 'effect'
import { TextLint, type TextIssue } from './TextLint.ts'

interface WorkbookColumn {
  readonly name: string
  readonly type: string
}

interface WorkbookIssue {
  readonly ruleId: string
  readonly line: number
  readonly message: string
}

/** @anchor legacy-workbook-lint */
export class WorkbookLint {
  private static readonly types: ReadonlySet<string> = new Set([
    'float',
    'long',
    'string',
    'vector',
    'color',
    'bool',
  ])

  private constructor() {}

  public static inspect(
    rows: readonly (readonly Option.Option<string>[])[],
  ): Option.Option<WorkbookIssue> {
    const columns: Result.Result<readonly WorkbookColumn[], WorkbookIssue> =
      WorkbookLint.columns(rows)
    if (Result.isFailure(columns)) return Option.some(columns.failure)
    const ids: Set<number> = new Set()
    for (const [offset, row] of rows.slice(3).entries()) {
      const line: number = offset + 4
      const idCell: Option.Option<string> = Option.flatten(Option.fromUndefinedOr(row[0]))
      if (Option.isNone(idCell)) continue
      // eslint-disable-next-line no-restricted-properties -- 工作簿读取遇到只有空白的 ID 停止。
      const idText: string = idCell.value.trim()
      if (idText === '') break
      if (!WorkbookLint.isInteger(idText, 32))
        return Option.some(WorkbookLint.format(line, 'ID 必须为 32 位整数: ' + idText))
      const id: number = Number(idText)
      if (ids.has(id)) return Option.some(WorkbookLint.format(line, 'ID 重复: ' + idText))
      ids.add(id)
      const issue: Option.Option<WorkbookIssue> = WorkbookLint.cells(row, columns.success, line)
      if (Option.isSome(issue)) return issue
    }
    return Option.none()
  }

  private static columns(
    rows: readonly (readonly Option.Option<string>[])[],
  ): Result.Result<readonly WorkbookColumn[], WorkbookIssue> {
    const names: Set<string> = new Set()
    for (const header of Option.toArray(Option.fromUndefinedOr(rows[0])).flat()) {
      if (Option.isNone(header)) break
      if (names.has(header.value))
        return Result.fail(WorkbookLint.format(1, '列名重复: ' + header.value))
      names.add(header.value)
    }
    if (names.size < 2) return Result.fail(WorkbookLint.format(1, '表格至少需要两列'))
    if ([...names][0] !== 'id') return Result.fail(WorkbookLint.format(1, "首列必须命名为 'id'"))
    const typeRow: readonly Option.Option<string>[] = Option.toArray(
      Option.fromUndefinedOr(rows[2]),
    ).flat()
    const columns: WorkbookColumn[] = []
    for (const [index, name] of [...names].entries()) {
      const typeCell: Option.Option<string> = Option.flatten(
        Option.fromUndefinedOr(typeRow.at(index)),
      )
      const type: Option.Option<string> = Option.map(typeCell, (value: string): string =>
        // eslint-disable-next-line no-restricted-properties -- 运行时读取类型名时去除首尾空白。
        value.trim(),
      )
      if (Option.isNone(type) || !WorkbookLint.types.has(type.value))
        return Result.fail(WorkbookLint.format(3, '列类型无效: ' + name))
      columns.push({ name, type: type.value })
    }
    return Result.succeed(columns)
  }

  private static cells(
    row: readonly Option.Option<string>[],
    columns: readonly WorkbookColumn[],
    line: number,
  ): Option.Option<WorkbookIssue> {
    for (const [offset, { name, type }] of columns.slice(1).entries()) {
      const cell: Option.Option<string> = Option.flatten(Option.fromUndefinedOr(row.at(offset + 1)))
      if (Option.isNone(cell) || cell.value === '') continue
      if (!WorkbookLint.matchesType(type, cell.value))
        return Option.some(
          WorkbookLint.format(line, '列 ' + name + ' 的值无法转换为 ' + type + ': ' + cell.value),
        )
      if (type !== 'string') continue
      const text: Option.Option<TextIssue> = Option.fromUndefinedOr(
        TextLint.unsupported(cell.value, 'Excel 列 ' + name).at(0),
      )
      if (Option.isSome(text))
        return Option.some({
          ruleId: 'LINT-TEXT-UNSUPPORTED-CHARACTER',
          line,
          message: text.value.message,
        })
    }
    return Option.none()
  }

  private static format(line: number, message: string): WorkbookIssue {
    return { ruleId: 'LINT-STRUCT-TABLE-FORMAT', line, message }
  }

  private static matchesType(type: string, value: string): boolean {
    switch (type) {
      case 'float':
        return WorkbookLint.isFloat(value)
      case 'long':
        return WorkbookLint.isInteger(value, 64)
      case 'vector': {
        const components: readonly string[] = value.split(';')
        return components.length === 3 && components.every(WorkbookLint.isFloat)
      }
      case 'color': {
        const channels: readonly string[] = value.split(';')
        return (
          (channels.length === 3 || channels.length === 4) &&
          channels.every((item: string): boolean => WorkbookLint.isInteger(item, 32))
        )
      }
      default:
        return true
    }
  }

  /** @format-exempt bescript-scalar-text */
  private static isFloat(this: void, value: string): boolean {
    // eslint-disable-next-line no-restricted-properties -- 游戏表格数字允许外围空白。
    const text: string = value.trim()
    return /^[+-]?(?:(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?|Infinity|NaN)$/i.test(
      text,
    )
  }

  /** @format-exempt bescript-scalar-text */
  private static isInteger(value: string, bits: number): boolean {
    // eslint-disable-next-line no-restricted-properties -- 游戏表格数字允许外围空白。
    if (!/^[+-]?[0-9]+$/.test(value.trim())) return false
    const integer: bigint = BigInt(value)
    return BigInt.asIntN(bits, integer) === integer
  }
}
