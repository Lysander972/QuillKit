import { z } from 'zod'
import { Option, Record as EffectRecord } from 'effect'

/** @anchor asset-config-contract */
export enum AssetCapability {
  Spine = 'spine',
  ImageGeneration = 'image-generation',
  UiTexture = 'ui-texture',
}

export interface AssetWorkflowNode {
  readonly class_type: string
  readonly inputs: Map<string, z.output<z.ZodJSONSchema>>
}

/** @anchor asset-config-contract */
export interface AssetWorkflowBinding {
  readonly workflowId: string
  readonly graph: ReadonlyMap<string, AssetWorkflowNode>
  readonly prompt: [string, string]
  readonly seed: [string, string]
  readonly outputNodes: readonly string[]
  readonly deploymentUrl: Option.Option<string>
  readonly width: Option.Option<[string, string]>
  readonly height: Option.Option<[string, string]>
  readonly transparent: Option.Option<[string, string]>
}

/** @anchor asset-config-contract */
export interface AssetGenerationConfig {
  readonly provider: 'comfy-cloud'
  readonly workflows: ReadonlyMap<AssetCapability, AssetWorkflowBinding>
}

/** @anchor asset-config-contract */
export class AssetWorkflowSettings {
  private constructor() {}

  public static readonly capabilities: readonly [AssetCapability, ...AssetCapability[]] = [
    AssetCapability.ImageGeneration,
    AssetCapability.UiTexture,
    AssetCapability.Spine,
  ]

  private static readonly stringPair: z.ZodType<[string, string]> = z.tuple([
    z.string().min(1),
    z.string().min(1),
  ])
  private static readonly optionalStringPair: z.ZodType<Option.Option<[string, string]>> =
    AssetWorkflowSettings.stringPair.optional().transform(Option.fromUndefinedOr)

  private static readonly node: z.ZodType<AssetWorkflowNode> = z.object({
    class_type: z.string().min(1),
    inputs: z
      .record(z.string(), z.json())
      .transform(
        (inputs: Record<string, z.output<z.ZodJSONSchema>>): AssetWorkflowNode['inputs'] =>
          new Map(EffectRecord.toEntries(inputs)),
      ),
  })

  private static readonly workflow: z.ZodType<AssetWorkflowBinding> = z.strictObject({
    workflowId: z.string().min(1),
    graph: z
      .record(z.string().min(1), AssetWorkflowSettings.node)
      .transform(
        (nodes: Record<string, AssetWorkflowNode>): ReadonlyMap<string, AssetWorkflowNode> =>
          new Map(EffectRecord.toEntries(nodes)),
      ),
    prompt: AssetWorkflowSettings.stringPair,
    seed: AssetWorkflowSettings.stringPair,
    width: AssetWorkflowSettings.optionalStringPair,
    height: AssetWorkflowSettings.optionalStringPair,
    transparent: AssetWorkflowSettings.optionalStringPair,
    outputNodes: z.array(z.string().min(1)).min(1),
    deploymentUrl: z
      .url()
      .refine((value: string): boolean => {
        const url: URL = new URL(value)
        const [deployment, service, provider, tld, ...rest]: readonly string[] =
          url.hostname.split('.')
        return (
          url.protocol === 'https:' &&
          url.origin === value &&
          deployment?.startsWith('dep-') === true &&
          service === 'run' &&
          provider === 'comfy' &&
          tld === 'app' &&
          rest.length === 0
        )
      }, '填写 Comfy Serverless 部署根 URL')
      .optional()
      .transform(Option.fromUndefinedOr),
  })

  public static readonly schema: z.ZodType<AssetGenerationConfig['workflows']> = z
    .partialRecord(z.enum(AssetWorkflowSettings.capabilities), AssetWorkflowSettings.workflow)
    .transform(
      (
        workflows: Partial<Record<AssetCapability, AssetWorkflowBinding>>,
      ): ReadonlyMap<AssetCapability, AssetWorkflowBinding> => {
        const entries: Map<AssetCapability, AssetWorkflowBinding> = new Map()
        const {
          'image-generation': imageGeneration,
          'ui-texture': uiTexture,
          spine: spineWorkflow,
        }: Partial<Record<AssetCapability, AssetWorkflowBinding>> = workflows
        const image: Option.Option<AssetWorkflowBinding> = Option.fromUndefinedOr(imageGeneration)
        const ui: Option.Option<AssetWorkflowBinding> = Option.fromUndefinedOr(uiTexture)
        const spine: Option.Option<AssetWorkflowBinding> = Option.fromUndefinedOr(spineWorkflow)
        if (Option.isSome(image)) entries.set(AssetCapability.ImageGeneration, image.value)
        if (Option.isSome(ui)) entries.set(AssetCapability.UiTexture, ui.value)
        if (Option.isSome(spine)) entries.set(AssetCapability.Spine, spine.value)
        return entries
      },
    )
}
