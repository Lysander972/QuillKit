import { once } from 'node:events'
import { BroadcastChannel, threadId } from 'node:worker_threads'
import { memoryUsage } from 'node:process'

const memories = new Set()
const instantiate = WebAssembly.instantiate

export async function tsDiff({ input: { original, updated }, submittedAt }) {
  const started = performance.now()
  const channel = new BroadcastChannel(original)
  try {
    const release = once(channel, 'message')
    channel.postMessage({ task: 'diff', threadId })
    await release
    return { result: { success: [{ start: 0, end: 0, text: updated }] }, queueMs: started - submittedAt, runMs: performance.now() - started }
  } finally {
    channel.close()
  }
}

export async function canvasConversion({ input: { content }, submittedAt }) {
  const started = performance.now()
  const channel = new BroadcastChannel(content)
  try {
    const release = once(channel, 'message')
    channel.postMessage({ task: 'canvas', threadId })
    await release
    return { result: { success: { text: content, imageSlices: [] } }, queueMs: started - submittedAt, runMs: performance.now() - started }
  } finally {
    channel.close()
  }
}

export async function canvasFirstFrame(request) {
  const channel = new BroadcastChannel(request.input.fonts[0].name)
  try {
    const release = once(channel, 'message')
    const { canvasFirstFrame: render } = await import('../../../_build/frontend/development/ComputeWorker.mjs')
    WebAssembly.instantiate = async (...args) => {
      const compiled = await instantiate(...args)
      for (const value of Object.values((compiled.instance ?? compiled).exports))
        if (value instanceof WebAssembly.Memory) memories.add(value)
      return compiled
    }
    const result = await render(request).finally(() => { WebAssembly.instantiate = instantiate })
    const { heapUsed, external } = memoryUsage()
    const wasmBytes = [...memories].reduce((total, memory) => total + memory.buffer.byteLength, 0)
    channel.postMessage({ task: 'raster', threadId, heapUsed, external, wasmBytes, instances: memories.size })
    await release
    return result
  } finally {
    channel.close()
  }
}
