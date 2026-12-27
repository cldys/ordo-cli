import { lstat, realpath } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { parse } from 'smol-toml'
import { absent } from '../init/paths.ts'
import { optionalText, table } from './files.ts'

interface Rule { name?: string; path?: string; enabled: boolean }

async function skillRules(input: unknown) {
  if (input === undefined) return []
  if (!Array.isArray(input)) throw new Error('无效的 skills.config')
  const rules: Rule[] = []
  for (const entry of input) {
    const { name, path, enabled } = table(entry)
    if (typeof enabled !== 'boolean') throw new Error('无效的 enabled')
    if (typeof name === 'string' && name.trim() && path === undefined) {
      rules.push({ name: name.trim(), enabled })
    } else if (typeof path === 'string' && isAbsolute(path) && name === undefined) {
      rules.push({ path: await realpath(path).catch(() => path), enabled })
    } else throw new Error('无效的技能选择器')
  }
  return rules
}

async function projectDirectories(home: string, markers: string[], warnings: string[]) {
  const cwd = process.cwd()
  if (cwd === home) return []
  const dirs = []
  for (let dir = cwd; dir !== home && dir !== dirname(dir); dir = dirname(dir)) {
    dirs.push(dir)
    for (const marker of markers) {
      try {
        await lstat(join(dir, marker))
        return dirs.reverse()
      } catch (error) {
        if (absent(error)) continue
        warnings.push('未能确认项目边界 ' + join(dir, marker))
        return dirs.reverse()
      }
    }
  }
  return [cwd]
}

export async function settings(home: string, codexHome: string, warnings: string[]) {
  let rules: Rule[] = []
  let bundled = true
  const plugins = new Map<string, boolean>()
  let known = true
  let groupsKnown = true
  let markers = ['.git', '.ordo/config.json']
  let projects: Record<string, unknown> = {}

  async function load(dir: string, user: boolean) {
    const path = join(dir, 'config.toml')
    try {
      const text = await optionalText(path)
      if (text === undefined) return
      const config = parse(text)
      const skills = table(config.skills)
      // Codex only accepts per-skill selectors from user settings or session flags.
      if (user) {
        projects = table(config.projects)
        const roots = config.project_root_markers
        if (roots !== undefined) {
          if (Array.isArray(roots) && roots.every((r): r is string =>
            typeof r === 'string' && !!r && !isAbsolute(r) && !r.split('/').includes('..'))) {
            markers = roots
          } else warnings.push('项目根标记无效，使用默认标记 ' + path)
        }
        rules = await skillRules(skills.config)
      }
      const enabled = table(skills.bundled).enabled
      if (enabled !== undefined) {
        if (typeof enabled !== 'boolean') throw new Error('无效的系统技能开关')
        bundled = enabled
      }
      for (const [id, plugin] of Object.entries(table(config.plugins))) {
        const flag = table(plugin).enabled
        if (flag !== undefined && typeof flag !== 'boolean') throw new Error('无效的插件开关')
        plugins.set(id, flag ?? plugins.get(id) ?? true)
      }
    } catch {
      warnings.push('无法核实 Codex 技能配置 ' + path)
      if (user) known = false
      groupsKnown = false
    }
  }

  await load(codexHome, true)
  const dirs = await projectDirectories(home, markers, warnings)
  function trustLevel(dir: string) {
    const project = projects[dir]
    if (project && typeof project === 'object' && 'trust_level' in project) return project.trust_level
  }
  for (const dir of dirs) {
    const path = join(dir, '.codex')
    if (path !== codexHome && (trustLevel(dir) ?? trustLevel(dirs[0])) === 'trusted') await load(path, false)
  }
  function enabled(name: string, file: string, group?: boolean) {
    if (!known || (group !== undefined && !groupsKnown)) return
    if (group === false) return false
    return rules.findLast(rule => rule.name === name || rule.path === file)?.enabled ?? true
  }
  return { dirs, plugins, bundled, enabled }
}
