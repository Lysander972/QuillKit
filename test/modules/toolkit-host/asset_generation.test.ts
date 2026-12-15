import assert from 'node:assert/strict'
import { buffer } from 'node:stream/consumers'
import { Option } from 'effect'
import { test } from 'vitest'
import { ComfyExecution } from '../../../src/toolkit/assets/remote/generation/ComfyExecution.ts'
import {
  WorkflowBindingFailure,
  WorkflowBindings,
} from '../../../src/toolkit/assets/remote/generation/WorkflowBindings.ts'
import type {
  GenerationJob,
  GenerationOutput,
} from '../../../src/toolkit/assets/remote/generation/GenerationContracts.ts'
import type { AssetGenerationConfig } from '../../../src/toolkit/assets/remote/config/AssetGenerationConfig.ts'
import {
  AssetCapability,
  AssetWorkflowSettings,
} from '../../../src/toolkit/assets/remote/config/AssetGenerationConfig.ts'

/** @anchor asset-native-execution */
export class AssetGenerationTest {
  private constructor() {}

  static {
    test('缺少能力对应工作流时报告具名异常和能力', (): void => {
      const config: AssetGenerationConfig = { provider: 'comfy-cloud', workflows: new Map() }
      assert.throws(
        (): void => {
          WorkflowBindings.select(config, {
            capability: AssetCapability.ImageGeneration,
            prompt: '图标',
            seed: 42,
            width: 512,
            height: 512,
            transparent: true,
          })
        },
        (cause: unknown): boolean => {
          assert.ok(cause instanceof WorkflowBindingFailure)
          assert.deepEqual(cause.details, { capability: AssetCapability.ImageGeneration })
          return true
        },
      )
    })

    test('Comfy Cloud 提交透明图标参数，按作业链接轮询并下载指定节点的图片', async (): Promise<void> => {
      const config: AssetGenerationConfig = {
        provider: 'comfy-cloud',
        workflows: AssetWorkflowSettings.schema.parse({
          'image-generation': {
            workflowId: 'test',
            graph: {
              '1': { class_type: 'CLIPTextEncode', inputs: { text: '' } },
              '2': { class_type: 'KSampler', inputs: { seed: 0 } },
              '3': { class_type: 'SaveImage', inputs: {} },
              '4': { class_type: 'ComfySwitchNode', inputs: { switch: false } },
            },
            prompt: ['1', 'text'],
            seed: ['2', 'seed'],
            transparent: ['4', 'switch'],
            outputNodes: ['3'],
          },
        }),
      }
      const apiKey: string = 'test-bearer'
      const job: object = {
        id: 'test-job',
        status: 'queued',
        urls: { self: '/api/v2/jobs/test-job', cancel: '/api/v2/jobs/test-job/cancel' },
        outputs: [],
        error: null,
      }
      const calls: string[] = []
      const generated: Uint8Array<ArrayBuffer> = new Uint8Array([42, 137, 205])
      const transport: typeof fetch = async (
        input: RequestInfo | URL,
        init: RequestInit = {},
      ): Promise<Response> => {
        const request: Request = new Request(input, init)
        calls.push(request.method + ' ' + request.url)
        if (request.url === 'https://fixture.example/image.png') {
          assert.equal(request.headers.has('authorization'), false)
          return new Response(generated)
        }
        assert.equal(request.headers.get('authorization'), 'Bearer ' + apiKey)
        if (request.url.endsWith('/cancel')) return Response.json({ ...job, status: 'canceled' })
        if (request.method === 'POST') {
          assert.equal(request.headers.has('idempotency-key'), true)
          assert.deepEqual(await request.json(), {
            workflow: {
              '1': { class_type: 'CLIPTextEncode', inputs: { text: '图标' } },
              '2': { class_type: 'KSampler', inputs: { seed: 42 } },
              '3': { class_type: 'SaveImage', inputs: {} },
              '4': { class_type: 'ComfySwitchNode', inputs: { switch: true } },
            },
          })
          return Response.json(job, { status: 201 })
        }
        return Response.json({
          ...job,
          status: 'succeeded',
          outputs: [
            { node_id: '3', name: 'image.png', url: 'https://fixture.example/image.png' },
            {
              node_id: '2',
              name: 'intermediate.png',
              url: 'https://fixture.example/intermediate.png',
            },
          ],
        })
      }
      const original: AssetGenerationConfig = structuredClone(config)
      const provider: ComfyExecution = new ComfyExecution(
        config,
        { read: (): Promise<Option.Option<string>> => Promise.resolve(Option.some(apiKey)) },
        transport,
      )
      const signal: AbortSignal = new AbortController().signal
      const submitted: GenerationJob = await provider.submit(
        {
          capability: AssetCapability.ImageGeneration,
          prompt: '图标',
          seed: 42,
          width: 512,
          height: 512,
          transparent: true,
        },
        signal,
      )
      const output: GenerationOutput = await submitted.wait(signal)
      const artifact: GenerationOutput['artifacts'][number] = Option.getOrThrow(
        Option.fromUndefinedOr(output.artifacts[0]),
      )
      assert.equal(artifact.name, 'image.png')
      assert.deepEqual(await buffer(artifact.content), Buffer.from(generated))
      assert.deepEqual(await submitted.cancel(signal), Option.some(true))
      assert.deepEqual(config, original)
      assert.deepEqual(calls, [
        'POST https://cloud.comfy.org/api/v2/jobs',
        'GET https://cloud.comfy.org/api/v2/jobs/test-job',
        'GET https://fixture.example/image.png',
        'POST https://cloud.comfy.org/api/v2/jobs/test-job/cancel',
      ])
    })
  }
}
