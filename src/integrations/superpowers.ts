import { lstat, readdir, readFile, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { within } from './commands.ts'
import { skillName } from './skills.ts'

const required = ['systematic-debugging', 'test-driven-development', 'requesting-code-review',
  'receiving-code-review', 'verification-before-completion']

async function directories(path: string) {
  try {
    return (await readdir(path, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
}

function skillEntries(group: string) {
  if (/^\s*\[\[\s*skills\s*\.\s*config\s*\]\]/.test(group)) return [group]
  const array = /^\s*\[\s*skills\s*\]/.test(group)
    ? group.match(/^\s*config\s*=\s*\[([^\]]*)\]/m)
    : !/^\s*\[/.test(group) && group.match(/^\s*skills\s*\.\s*config\s*=\s*\[([^\]]*)\]/m)
  if (!array) return []
  return [...array[1].replace(/#.*$/gm, '').matchAll(/\{([^{}]*)\}/g)].map(match => match[1])
}

// Read explicit plugin and skill toggles only. This isn't evidence of host activation.
async function registrations(directory: string) {
  const path = join(directory, 'config.toml')
  const sources: string[] = []
  let text: string
  try {
    if (!(await lstat(directory)).isDirectory() || !(await lstat(path)).isFile()) {
      throw new Error('无法安全读取 Codex 配置 ' + path)
    }
    text = await readFile(path, 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
  function register(market: string | undefined, enabled: string) {
    if (enabled === 'false') throw new Error('配置已明确禁用 Superpowers，请核对 ' + path)
    if (market) sources.push(market)
  }
  for (const group of text.split(/(?=^[ \t]*\[)/m)) {
    // Codex normally emits a plugin table. Also recognize dotted keys and inline tables.
    const inPlugins = /^\s*\[\s*plugins\s*\]/.test(group)
    if (inPlugins || !/^\s*\[/.test(group)) {
      for (const line of group.split('\n')) {
        if (!inPlugins && !/^\s*plugins\s*\./.test(line)) continue
        const key = line.match(/^\s*(?:plugins\s*\.\s*)?['"]?superpowers(?:@([^"'\]\s]+))?['"]?\s*(.*)$/)
        const value = key?.[2].match(/^(?:\.\s*enabled\s*=\s*|=\s*\{[^#}]*?\benabled\s*=\s*)(false|true)\b/)
        if (key && value) register(key[1], value[1])
      }
    }
    const enabled = group.match(/^\s*enabled\s*=\s*(true|false)\s*(?:#.*)?$/m)?.[1]
    const plugin = group.match(/^\s*\[\s*plugins\s*\.\s*['"]?superpowers(?:@([^"'\]\s]+))?['"]?\s*\]/)
    if (plugin && enabled) register(plugin[1], enabled)
    for (const entry of skillEntries(group)) {
      if (!/(?:^|,)\s*enabled\s*=\s*false\s*(?=,|#|$)/m.test(entry)) continue
      const ref = entry.match(/(?:^|,)\s*(?:path|name)\s*=\s*["']([^"']+)["']/m)?.[1]
      if (ref && (required.includes(ref.replace(/^superpowers(?:@[^:]+)?:/, '')) ||
          ref.split('/').includes('superpowers') && required.some(name => ref.split('/').includes(name)))) {
        throw new Error('配置已明确禁用必需技能 ' + ref + '，请核对 ' + path)
      }
    }
  }
  return sources
}

async function verifySkill(base: string, name: string) {
  const dir = join(base, name)
  const read = async (file: string) => {
    const path = join(dir, file)
    const info = await lstat(path)
    if (!info.isFile() || !within(base, await realpath(path))) throw new Error('非法技能路径 ' + path)
    const text = await readFile(path, 'utf8')
    if (!text.trim()) throw new Error('文件为空 ' + path)
    return text
  }
  const skill = await read('SKILL.md')
  if (skillName(skill) !== name) throw new Error('技能名称或说明错误 ' + dir)
  const refs = new Set<string>()
  if (name === 'requesting-code-review') refs.add('code-reviewer.md')
  if (name === 'test-driven-development') refs.add('writing-good-tests.md')
  for (const [, file] of skill.matchAll(/(?:\]\(|\x60)(?:\.\/)?([\w.-]+\.md)(?:\)|\x60)/g)) refs.add(file)
  for (const file of refs) await read(file)
}

export async function superpowers(codexHome: string, root: string) {
  const active = new Set([...await registrations(codexHome), ...await registrations(join(root, '.codex'))])
  const cache = join(codexHome, 'plugins/cache')
  const sources = []
  for (const market of await directories(cache)) {
    if (active.size && !active.has(market)) continue
    const base = join(cache, market, 'superpowers')
    for (const version of await directories(base)) sources.push({ market, version, plugin: join(base, version) })
  }
  if (!sources.length) throw new Error('未找到 Superpowers 本地插件，请检查 Codex 安装来源 ' + cache)
  if (sources.length !== 1 || active.size > 1) throw new Error('Superpowers 有多个可能的来源或版本，请核实插件注册信息 ' + cache)
  const { plugin, market, version } = sources[0]
  const manifest = JSON.parse(await readFile(join(plugin, '.codex-plugin/plugin.json'), 'utf8'))
  if (manifest?.name !== 'superpowers' || manifest.version !== version ||
      typeof manifest.skills !== 'string' || !manifest.skills || isAbsolute(manifest.skills)) {
    throw new Error('请核对 Superpowers 插件清单的名称、版本与技能路径 ' + plugin)
  }
  const base = await realpath(join(plugin, manifest.skills))
  if (!within(await realpath(plugin), base) || within(root, base)) throw new Error('Superpowers 不是有效的机器级技能来源 ' + base)
  const missing: string[] = []
  for (const name of required) {
    try { await verifySkill(base, name) }
    catch (err) { missing.push(name + ' ' + String(err)) }
  }
  if (missing.length) throw new Error('请补齐 Superpowers 必需技能与附件\n' + missing.join('\n'))
  return 'Superpowers ' + version + '（' + market + '）所需 5 项本地资源齐全，宿主启用待核实'
}
