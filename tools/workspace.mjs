import { spawn, execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const workspaceFullPath = fileURLToPath(new URL('..', import.meta.url))
const miseArgs = ['--yes', ...process.argv.slice(2)]
if (process.platform === 'win32' && miseArgs[1] === 'exec' && miseArgs[2] === '--') {
  if (miseArgs[3] !== 'pnpm') throw new Error('exec 入口只接受 pnpm 根命令')
  const pnpmRoot = execFileSync('mise', ['--yes', 'exec', '--', 'mise', 'where', 'npm:pnpm'], {
    cwd: workspaceFullPath,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  }).trim()
  miseArgs.splice(3, 1, 'node', join(pnpmRoot, 'node_modules/pnpm/bin/pnpm.mjs'))
}

process.exitCode = await new Promise((complete, reject) => {
  const child = spawn('mise', [...miseArgs], {
    cwd: workspaceFullPath,
    stdio: 'inherit',
    windowsHide: true,
  })
  child.once('error', reject)
  child.once('close', (code, signal) => {
    if (code === null) reject(new Error(`mise 收到信号 ${signal}`))
    else complete(code)
  })
})
