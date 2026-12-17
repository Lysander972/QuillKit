import childProcess, { ChildProcess } from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { basename } from 'node:path'

function rejectCommandInterpreter() {
  const error = new Error('禁止启动命令解释器，使用 Node 原生入口。')
  process.stderr.write(error.message + '\n')
  throw error
}

function assertNativeExecutable(file) {
  if (['cmd', 'cmd.exe'].includes(basename(file).toLowerCase())) rejectCommandInterpreter()
}

if (process.platform === 'win32') {
  const launch = ChildProcess.prototype.spawn
  ChildProcess.prototype.spawn = function (options) {
    assertNativeExecutable(options.file)
    return launch.call(this, { ...options, windowsHide: true, detached: false })
  }
  for (const method of ['spawnSync', 'execFileSync']) {
    const launchSync = childProcess[method]
    childProcess[method] = function (file, args, options) {
      assertNativeExecutable(file)
      const argv = Array.isArray(args) ? args : []
      const settings =
        Array.isArray(args) || args === undefined || args === null ? options : args
      if (settings?.shell) rejectCommandInterpreter()
      return launchSync(file, argv, { ...settings, windowsHide: true, detached: false })
    }
  }
  childProcess.execSync = rejectCommandInterpreter
  syncBuiltinESMExports()
}
