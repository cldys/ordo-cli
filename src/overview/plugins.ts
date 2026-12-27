import { readdir, realpath } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { absent } from '../init/paths.ts'
import { within } from '../integrations/commands.ts'
import { optionalText, table } from './files.ts'

async function manifest(root: string) {
  const text = await optionalText(join(root, 'plugin.json'))
  if (text !== undefined) {
    // An unrelated plugin.json must not hide a legacy manifest.
    let data: Record<string, unknown> | undefined
    try { data = table(JSON.parse(text)) } catch { /* Unrecognized schema. */ }
    if (data?.$schema === 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json') {
      if (typeof data.name !== 'string' || !data.name.trim()) throw new Error('缺少插件名')
      return { name: data.name.trim(), skills: 'skills', direct: true }
    }
  }
  for (const folder of ['.codex-plugin', '.claude-plugin', '.cursor-plugin']) {
    const text = await optionalText(join(root, folder, 'plugin.json'))
    if (text === undefined) continue
    const { name, skills } = table(JSON.parse(text))
    if (typeof name !== 'string' || !name.trim()) throw new Error('缺少插件名')
    return { name: name.trim(), skills, direct: false }
  }
}

// A linked skill can belong to a plugin outside the Codex cache.
export function namespaceLookup(warnings: string[]) {
  const names = new Map<string, string | undefined>()
  async function lookup(dir: string): Promise<string | undefined> {
    if (names.has(dir)) return names.get(dir)
    let name
    try { name = (await manifest(dir))?.name }
    catch { warnings.push('无法核实插件名称 ' + dir) }
    if (!name && dir !== dirname(dir)) name = await lookup(dirname(dir))
    names.set(dir, name)
    return name
  }
  return lookup
}

async function directories(dir: string, warnings: string[]) {
  try {
    return (await readdir(dir, { withFileTypes: true }))
      .filter(item => item.isDirectory() && !item.name.startsWith('.')).map(item => item.name)
  } catch (error) {
    if (!absent(error)) warnings.push('无法读取插件目录 ' + dir)
    return []
  }
}

function activeVersion(versions: string[]) {
  if (versions.includes('local')) return 'local'
  const semver = /^\d+\.\d+\.\d+(?:[-+].+)?$/
  return versions.filter(v => /^[\w.+-]+$/.test(v)).sort((a, b) => {
    if (!semver.test(a) || !semver.test(b)) return a < b ? -1 : a > b ? 1 : 0
    const [left] = a.split('-'), [right] = b.split('-')
    const compare = left.localeCompare(right, 'en', { numeric: true })
    if (compare) return compare
    if (a === left || b === right) return Number(a === left) - Number(b === right)
    return a.localeCompare(b, 'en', { numeric: true })
  }).at(-1)
}

export async function* installedPlugins(codexHome: string, plugins: Map<string, boolean>, warnings: string[]) {
  const cache = join(codexHome, 'plugins/cache')
  for (const market of await directories(cache, warnings)) {
    for (const id of await directories(join(cache, market), warnings)) {
      const base = join(cache, market, id)
      const enabled = plugins.get(id + '@' + market) ?? plugins.get(id)
      try {
        if (enabled === undefined) {
          const record = await optionalText(join(base, '.codex-remote-plugin-install.json'))
          if (record === undefined) continue
          const { schema_version, remote_plugin_id } = table(JSON.parse(record))
          if (schema_version !== 1 || typeof remote_plugin_id !== 'string' || !remote_plugin_id.trim()) {
            throw new Error('无效安装记录')
          }
        }
        const version = activeVersion(await directories(base, warnings))
        if (!version) throw new Error('缺少安装目录')
        const root = await realpath(join(base, version))
        const plugin = await manifest(root)
        if (!plugin) throw new Error('缺少插件清单')
        const paths = Array.isArray(plugin.skills) ? plugin.skills : [plugin.skills ?? 'skills']
        const roots = new Set<string>()
        for (const path of paths.length ? paths : ['skills']) {
          if (typeof path !== 'string' || !path || isAbsolute(path) || !within(root, join(root, path))) {
            warnings.push('插件技能路径无效 ' + root)
            continue
          }
          roots.add(join(root, path))
        }
        if (!plugin.direct) roots.add(join(root, '.codex-plugin/migrated-command-skills'))
        yield { name: plugin.name, direct: plugin.direct, enabled: enabled ?? true, root, roots }
      } catch {
        warnings.push('无法核实插件安装记录或清单 ' + base)
      }
    }
  }
}
