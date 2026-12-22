import { execFile } from 'node:child_process'
import { access, constants, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

export function within(root: string, path: string) {
  return path === root || path.startsWith(root + '/')
}

export async function trustedPath(root: string) {
  const dirs = new Set<string>()
  for (const item of (process.env.PATH ?? '').split(':')) {
    if (!isAbsolute(item) || within(root, item)) continue
    const dir = await realpath(item).catch(() => null)
    if (!dir || within(root, dir) || dir.includes(':')) continue
    // Don't reintroduce a project-local node via an executable's env shebang.
    const node = await realpath(join(dir, 'node')).catch(() => null)
    if (!node || !within(root, node)) dirs.add(dir)
  }
  return [...dirs].join(':')
}

export async function executable(root: string, path: string, command: string) {
  for (const dir of path.split(':').filter(Boolean)) {
    try {
      const entry = await realpath(join(dir, command))
      if (within(root, entry) || !(await stat(entry)).isFile()) continue
      await access(entry, constants.X_OK)
      return entry
    } catch {
      // Keep looking in the remaining trusted directories.
    }
  }
  throw new Error('找不到可信的 ' + command + ' 可执行文件，请检查本机安装和 PATH')
}

export type Context = { cwd: string, env: NodeJS.ProcessEnv }

export function run(ctx: Context, program: string, args: string[], timeout = 5000) {
  const label = program + ' ' + args.join(' ')
  return new Promise<{ code: number, stdout: string }>((resolve, reject) => {
    const child = execFile(program, args, {
      ...ctx, timeout, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024, encoding: 'utf8'
    }, (error, stdout) => {
      if (!error) resolve({ code: 0, stdout })
      else if (error.killed) reject(new Error(label + ' 超时（' + timeout / 1000 + ' 秒）'))
      else if (typeof error.code === 'number') resolve({ code: error.code, stdout })
      else reject(new Error(label + ' 执行失败，请检查入口与输出（' + (error.code ?? error.signal) + '）'))
    })
    child.stdin?.end()
  })
}

export async function version(ctx: Context, program: string) {
  const { code, stdout } = await run(ctx, program, ['--version'])
  const match = stdout.trim().match(/^(?:(?:codex(?:-cli)?|openspec)\s+)?v?(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)$/i)
  if (code !== 0 || !match) throw new Error(program + ' --version 未成功返回版本号，请检查安装')
  return match[1]
}
