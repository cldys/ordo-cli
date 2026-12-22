import { lstat, readdir, readFile, realpath } from 'node:fs/promises'
import { isUtf8 } from 'node:buffer'
import { isAbsolute, join } from 'node:path'
import { parse } from 'yaml'
import { type Context, run } from './commands.ts'
import { skillName } from './skills.ts'

export const core = ['openspec', 'openspec-explore', 'openspec-propose', 'openspec-update-change',
  'openspec-apply-change', 'openspec-sync-specs', 'openspec-archive-change']

const marker = '.agents/skills/.openspec-target'
const config = 'openspec/config.yaml'
const expected = [
  config, 'openspec/specs/.gitkeep', 'openspec/changes/archive/.gitkeep', marker,
  ...core.map(name => '.agents/skills/' + name + '/SKILL.md'),
  ...['answers', 'project-config', 'where-things-stand'].map(name => '.agents/skills/openspec/references/' + name + '.md')
]

export async function queryRoot(ctx: Context, program: string) {
  const { code, stdout } = await run(ctx, program, ['list', '--json'])
  let result
  try {
    result = JSON.parse(stdout)
  } catch {
    throw new Error('OpenSpec 根查询未返回有效 JSON，请在目标目录检查 openspec list --json')
  }
  const status = result?.status === undefined ? [] : result.status
  if (Array.isArray(status) && Array.isArray(result?.changes)) {
    if (code === 1 && result.root === null && result.changes.length === 0 && status.length === 1 &&
        status[0]?.code === 'no_openspec_root' && status[0]?.severity === 'error') return false
    const path = result.root?.path
    if (code === 0 && status.length === 0 && result.root?.source === 'nearest' &&
        typeof path === 'string' && isAbsolute(path)) {
      if (await realpath(path) === ctx.cwd) return true
      throw new Error('OpenSpec 根位于 ' + path + '，请切换到实际根目录')
    }
  }
  throw new Error('无法确认当前 OpenSpec 根，检查 openspec list --json 的状态、配置与 store 绑定')
}

export async function checkOptions(ctx: Context, program: string) {
  const { code, stdout } = await run(ctx, program, ['init', '--help'])
  const options = ['--scope', '--tools', '--profile', '--language', '--no-animation']
  if (code || !options.every(opt => stdout.split(/\s+/).includes(opt))) {
    throw new Error('OpenSpec 未提供项目级初始化选项，请检查 openspec init --help 中的 --scope 等选项')
  }
}

export async function generate(ctx: Context, program: string, existingConfig: boolean) {
  const args = ['init', '--tools', 'codex', '--scope', 'project', '--profile', 'core']
  if (!existingConfig) args.push('--language', 'zh-CN')
  args.push('--no-animation')
  const { code } = await run(ctx, program, args, 30000)
  if (code) throw new Error('OpenSpec 项目级隔离生成失败，退出码 ' + code + '，请检查本机 OpenSpec')

  const files = new Map<string, Buffer>()
  async function collect(prefix: string) {
    for (const item of await readdir(join(ctx.cwd, prefix), { withFileTypes: true })) {
      const key = join(prefix, item.name)
      if (item.isDirectory() && expected.some(path => path.startsWith(key + '/'))) {
        await collect(key)
      } else if (item.isFile() && expected.includes(key)) {
        const path = join(ctx.cwd, key)
        const info = await lstat(path)
        if (info.nlink !== 1 || info.size > 2 * 1024 * 1024) throw new Error('OpenSpec 产物异常 ' + key)
        const bytes = await readFile(path)
        if (!isUtf8(bytes) || bytes.includes(0)) throw new Error('OpenSpec 产物不是有效文本 ' + key)
        if (bytes.includes(ctx.cwd) || bytes.includes(ctx.env.HOME!)) throw new Error('OpenSpec 产物含临时路径 ' + key)
        files.set(key, bytes)
      } else throw new Error('OpenSpec 隔离生成了意外产物或链接 ' + key)
    }
  }
  await collect('')
  for (const file of expected) {
    const bytes = files.get(file)
    if (!bytes || (file.endsWith('.gitkeep') ? bytes.length > 0 : !bytes.toString().trim())) {
      throw new Error('OpenSpec 产物缺失或内容异常 ' + file)
    }
  }
  for (const name of core) {
    const path = '.agents/skills/' + name + '/SKILL.md'
    const text = files.get(path)!.toString()
    if (skillName(text) !== name) throw new Error('OpenSpec 技能元数据异常 ' + path)
    for (const [ref] of text.matchAll(/\breferences\/[\w-]+\.md\b/g)) {
      if (!files.has('.agents/skills/' + name + '/' + ref)) throw new Error(path + ' 缺少引用 ' + ref)
    }
  }
  const data = parse(files.get(config)!.toString())
  if (files.get(marker)!.toString().trim() !== 'codex' || data?.schema !== 'spec-driven' ||
      data.skillsScope !== 'project' || 'store' in data ||
      (!existingConfig && (typeof data.context !== 'string' || !data.context.includes('zh-CN')))) {
    throw new Error('OpenSpec 生成的 Codex 标记或项目级配置异常，请检查 OpenSpec 版本和作用域')
  }
  return files
}
