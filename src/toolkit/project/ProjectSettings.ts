import { HjsonDocument } from '../foundation/hjson/HjsonDocument.ts'
import { Option } from 'effect'
import { z } from 'zod'

/** @anchor project-settings */
export interface ProjectSettings {
  readonly guid: string
  readonly name: string
  readonly mainMap: string
}

interface PaletteSettings {
  readonly paletteExcel: Option.Option<string>
}

/** @anchor project-settings */
export class ProjectSettingsParser {
  private static readonly schema: z.ZodType<ProjectSettings> = z.object({
    guid: z.string().min(1),
    name: z.string(),
    mainMap: z.string(),
  })
  private static readonly palette: z.ZodType<PaletteSettings> = z.object({
    paletteExcel: z.string().optional().transform(Option.fromUndefinedOr),
  })

  private constructor() {}

  /** @anchor project-settings */
  public static parse(source: string): ProjectSettings {
    return ProjectSettingsParser.read(source, ProjectSettingsParser.schema)
  }

  /** @anchor logical-entity-formats */
  public static update(source: string, name: string, mainMap: string): string {
    const current: ProjectSettings = ProjectSettingsParser.parse(source)
    const next: ProjectSettings = ProjectSettingsParser.schema.parse({ ...current, name, mainMap })
    if (current.name === next.name && current.mainMap === next.mainMap) return source
    const document: HjsonDocument = HjsonDocument.read(source)
    const fields: Map<string, z.output<z.ZodJSONSchema>> = document.fields
    fields.set('name', next.name)
    fields.set('mainMap', next.mainMap)
    return document.text()
  }

  public static paletteGuid(source: string): Option.Option<string> {
    return Option.filter(
      ProjectSettingsParser.read(source, ProjectSettingsParser.palette).paletteExcel,
      (guid: string): boolean => guid !== '',
    )
  }

  private static read<T>(source: string, schema: z.ZodType<T>): T {
    return schema.parse(HjsonDocument.parse(source))
  }
}
