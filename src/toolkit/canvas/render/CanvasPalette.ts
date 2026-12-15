import { Option } from 'effect'
import { ColorVar, type CanvasDocument, type CanvasNode } from '../CanvasValues.ts'
import type { Row } from 'read-excel-file/node'
import { WorkbookReader } from './WorkbookReader.ts'
import { z } from 'zod'
import { Failure } from '../../foundation/failures/Failure.ts'
import type { CanvasColor } from './CanvasTypesBase.ts'

interface PaletteRow {
  readonly name: string
  readonly color: readonly [number, number, number, number]
}

/** @anchor preview-render-dependencies */
export class CanvasPaletteReader {
  private static readonly paletteName: z.ZodType<string> = z.string().min(1)
  private static readonly paletteChannels: z.ZodType<readonly [number, number, number, number]> =
    z.tuple([
      z.coerce.number().int().min(0).max(255),
      z.coerce.number().int().min(0).max(255),
      z.coerce.number().int().min(0).max(255),
      z.coerce.number().int().min(0).max(255),
    ])

  private constructor() {}

  public static names(documents: readonly CanvasDocument[]): ReadonlySet<string> {
    const names: Set<string> = new Set()
    for (const document of documents) {
      CanvasPaletteReader.collectNames(document.root, (name: string): void => {
        names.add(name)
      })
    }
    return names
  }

  private static collectNames(node: CanvasNode, register: (name: string) => void): void {
    for (const [, field] of node.fields.entries())
      if (field instanceof ColorVar && Option.isSome(field.palette)) register(field.palette.value)
    for (const child of node.children()) CanvasPaletteReader.collectNames(child, register)
  }

  /** @anchor preview-render-dependencies */
  public static async read(
    bytes: Uint8Array,
    requiredNames: Option.Option<ReadonlySet<string>>,
  ): Promise<ReadonlyMap<string, CanvasColor>> {
    const rows: readonly Row[] = await WorkbookReader.read(bytes)
    return CanvasPaletteReader.fromRows(rows, requiredNames)
  }

  public static fromRows(
    rows: readonly Row[],
    requiredNames: Option.Option<ReadonlySet<string>>,
  ): ReadonlyMap<string, CanvasColor> {
    const headers: Row = Option.getOrThrowWith(
      Option.fromUndefinedOr(rows[0]),
      (): Error => new Failure('canvas-palette', '颜色表缺少 name 或 color 列', {}),
    )
    const nameColumn: number = headers.indexOf('name')
    const colorColumn: number = headers.indexOf('color')
    if (nameColumn < 0 || colorColumn < 0)
      throw new Failure('canvas-palette', '颜色表缺少 name 或 color 列', {})

    const rowsByName: Map<string, PaletteRow> = new Map()
    for (const [index, row] of rows.slice(3).entries()) {
      const parsed: PaletteRow = CanvasPaletteReader.row(row, index + 4, nameColumn, colorColumn)
      rowsByName.set(parsed.name, parsed)
    }
    const colors: Map<string, CanvasColor> = new Map()
    for (const row of rowsByName.values())
      colors.set(row.name, {
        r: row.color[0] / 255,
        g: row.color[1] / 255,
        b: row.color[2] / 255,
        a: row.color[3] / 255,
        palette: Option.none(),
      })
    return CanvasPaletteReader.require(colors, requiredNames)
  }

  public static require(
    colors: ReadonlyMap<string, CanvasColor>,
    requiredNames: Option.Option<ReadonlySet<string>>,
  ): ReadonlyMap<string, CanvasColor> {
    if (Option.isNone(requiredNames)) return colors
    const selected: Map<string, CanvasColor> = new Map()
    for (const name of requiredNames.value)
      selected.set(
        name,
        Option.getOrThrowWith(
          Option.fromNullishOr(colors.get(name)),
          (): Error => new Failure('canvas-palette', `展示颜色未命中：${name}`, { name }),
        ),
      )
    return selected
  }

  private static row(
    row: Row,
    rowNumber: number,
    nameColumn: number,
    colorColumn: number,
  ): PaletteRow {
    const parsedName: ReturnType<typeof CanvasPaletteReader.paletteName.safeParse> =
      CanvasPaletteReader.paletteName.safeParse(row[nameColumn])
    if (!parsedName.success)
      throw new Failure('canvas-palette', `颜色表第 ${String(rowNumber)} 行缺少有效 name`, {
        row: rowNumber,
      })
    const parsedChannels: ReturnType<typeof CanvasPaletteReader.paletteChannels.safeParse> =
      CanvasPaletteReader.paletteChannels.safeParse(
        typeof row[colorColumn] === 'string' ? row[colorColumn].split(';') : row[colorColumn],
      )
    if (!parsedChannels.success)
      throw new Failure(
        'canvas-palette',
        `颜色表第 ${String(rowNumber)} 行 color 必须是四个 0–255 通道`,
        { row: rowNumber },
      )
    return { name: parsedName.data, color: parsedChannels.data }
  }
}
