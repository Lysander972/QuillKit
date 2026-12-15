import { Failure } from '../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import type { z } from 'zod'
import type {
  AssetWorkflowNode,
  AssetGenerationConfig,
  AssetWorkflowBinding,
} from '../config/AssetGenerationConfig.ts'
import type { GenerationRequest } from './GenerationContracts.ts'

export class WorkflowBindingFailure extends Failure<'asset-workflow', object> {
  declare private readonly nominal: never

  public constructor(message: string, details: object) {
    super('asset-workflow', message, details)
  }
}

/** @anchor asset-workflow-binding */
export class WorkflowBindings {
  private constructor() {}

  /**
   * @anchor asset-workflow-binding
   * @throws {WorkflowBindingFailure} 工作流配置或参数绑定无效。
   */
  public static select(
    config: AssetGenerationConfig,
    request: GenerationRequest,
  ): AssetWorkflowBinding {
    const selected: Option.Option<AssetWorkflowBinding> = Option.fromUndefinedOr(
      config.workflows.get(request.capability),
    )
    if (Option.isNone(selected))
      throw new WorkflowBindingFailure('未配置该能力的工作流', {
        capability: request.capability,
      })
    const binding: AssetWorkflowBinding = selected.value
    const graph: AssetWorkflowBinding['graph'] = structuredClone(binding.graph)
    const parameters: readonly (readonly [
      Option.Option<[string, string]>,
      z.output<z.ZodJSONSchema>,
    ])[] = [
      [Option.some(binding.prompt), request.prompt],
      [Option.some(binding.seed), request.seed],
      [binding.width, request.width],
      [binding.height, request.height],
      [binding.transparent, request.transparent],
    ]
    for (const [parameter, value] of parameters) {
      if (Option.isNone(parameter)) continue
      const [nodeId, inputName]: [string, string] = parameter.value
      const node: Option.Option<AssetWorkflowNode> = Option.fromUndefinedOr(graph.get(nodeId))
      if (Option.isNone(node) || typeof node.value.inputs.get(inputName) !== typeof value)
        throw new WorkflowBindingFailure('工作流的参数绑定与 API graph 不一致', {
          nodeId,
          inputName,
        })
      node.value.inputs.set(inputName, value)
    }
    for (const nodeId of binding.outputNodes) {
      if (!graph.has(nodeId))
        throw new WorkflowBindingFailure('工作流的产物节点不在 API graph 中', { nodeId })
    }
    return { ...binding, graph }
  }
}
