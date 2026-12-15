import { Option } from 'effect'
import { CanvasComponentType } from '../CanvasTags.ts'
import type { CanvasUISchema } from './CanvasViewSchema.ts'

/** @anchor canvas-render-effective-values */
export class CanvasFieldValues {
  private constructor() {}

  /**
   * @anchor canvas-render-effective-values
   * @anchor canvas-render-whitelist-merge
   */
  public static resolve<Type extends CanvasComponentType>(
    input: CanvasUISchema[Type],
    defaults: CanvasUISchema[Type],
    enabled: ReadonlySet<keyof CanvasUISchema[Type]>,
  ): CanvasUISchema[Type] {
    const effective: CanvasUISchema[Type] = { ...input }
    for (const key in effective) {
      const field: CanvasUISchema[Type][typeof key] = input[key]
      if (Option.isOption(field))
        Object.defineProperty(effective, key, {
          value: !enabled.has(key) ? Option.none() : Option.isSome(field) ? field : defaults[key],
          enumerable: true,
        })
    }
    return effective
  }
}
