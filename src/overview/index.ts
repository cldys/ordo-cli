import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseDocument } from 'yaml'
import { discoverSkills, userSkillRoots, type DiscoveredSkill } from '../integrations/codex.ts'
import { settings } from './config.ts'
import { optionalText, table } from './files.ts'
import { installedPlugins, namespaceLookup } from './plugins.ts'
import { clean, renderOverview, type SkillRow } from './render.ts'

async function row(skill: DiscoveredSkill, name: string, enabled: boolean | undefined, warnings: string[]): Promise<SkillRow> {
  const { dir, realDir, description } = skill
  const path = join(realDir, 'agents/openai.yaml')
  let summary = skill.summary
  let mode: SkillRow['mode']
  if (!description) warnings.push('技能缺少描述 ' + join(dir, 'SKILL.md'))
  try {
    const text = await optionalText(path)
    let implicit = true
    if (text !== undefined) {
      const doc = parseDocument(text)
      if (doc.errors.length || doc.warnings.length) throw new Error('无效 YAML')
      const meta = table(doc.toJS())
      const flag = table(meta.policy).allow_implicit_invocation
      if (flag !== undefined && typeof flag !== 'boolean') throw new Error('无效的调用策略')
      implicit = flag !== false
      const brief = table(meta.interface).short_description
      if (typeof brief === 'string' && brief.trim()) summary = brief.trim()
    }
    if (enabled) mode = implicit ? '自动' : '手动'
  } catch {
    warnings.push('无法核实技能调用策略 ' + path)
  }
  if (enabled === false) mode = '禁用'
  return { dir, name, mode, description: process.stdout.isTTY && summary ? summary : description || summary }
}

interface SkillGroup { enabled: boolean; root: string; direct: boolean; name?: string }

export async function overview() {
  const home = await realpath(homedir()).catch(() => homedir())
  const location = resolve(process.env.CODEX_HOME || join(home, '.codex'))
  const codexHome = await realpath(location).catch(() => location)
  const warnings: string[] = []
  const config = await settings(home, codexHome, warnings)
  const namespace = namespaceLookup(warnings)
  const user = new Map<string, SkillRow>()
  const project = new Map<string, SkillRow>()

  async function collect(target: Map<string, SkillRow>, roots: Iterable<string>, group?: SkillGroup) {
    const found = await discoverSkills(roots, target === user ? '用户' : '项目', group)
    warnings.push(...found.warnings)
    for (const skill of found.skills) {
      if (target.has(skill.realDir)) continue
      const prefix = group ? group.name : await namespace(skill.realDir)
      const name = (prefix ? prefix + ':' : '') + skill.name.trim().replace(/\s+/g, ' ')
      const enabled = config.enabled(name, join(skill.realDir, 'SKILL.md'), group?.enabled)
      target.set(skill.realDir, await row(skill, name, enabled, warnings))
    }
  }

  const system = join(codexHome, 'skills/.system')
  await collect(user, [system], { enabled: config.bundled, root: await realpath(system).catch(() => system), direct: true })
  for await (const plugin of installedPlugins(codexHome, config.plugins, warnings)) {
    await collect(user, plugin.roots, plugin)
  }
  const personal = userSkillRoots(home, codexHome)
  await collect(user, personal)
  const local = new Set<string>()
  for (const dir of config.dirs) {
    for (const path of userSkillRoots(dir, join(dir, '.codex'))) {
      if (!personal.has(path)) local.add(path)
    }
  }
  await collect(project, local)

  console.log(renderOverview([...user.values()], [...project.values()]))
  for (const warning of warnings) console.error('提示  ' + clean(warning))
  return warnings.length ? 3 : 0
}
