// Test workers write CLI diagnostics directly to stdio, outside Vitest's console capture.
const discard = (...args) => {
  const callback = args.at(-1)
  if (typeof callback === 'function') process.nextTick(callback)
  return true
}

process.stdout.write = discard
process.stderr.write = discard
