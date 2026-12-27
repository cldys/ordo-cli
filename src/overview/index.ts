import { lstat, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseDocument } from 'yaml'
import { absent } from '../init/paths.ts'
import { metadata, ordoGroup, personalNames, projectSkills, skillBase } from '../integrations/skills.ts'
import { settings } from './config.ts'
import { optionalText, table } from './files.ts'
import { clean, renderOverview, type SkillRow } from './render.ts'

async function row(
  dir: string, skill: NonNullable<ReturnType<typeof metadata>>, enabled: boolean | undefined, warnings: string[]
): Promise<SkillRow> {
  const { name, description } = skill
  const path = join(dir, 'agents/openai.yaml')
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

export async function overview() {
  const home = await realpath(homedir()).catch(() => homedir())
  const location = resolve(process.env.CODEX_HOME || join(home, '.codex'))
  const codexHome = await realpath(location).catch(() => location)
  const warnings: string[] = []
  const config = await settings(home, codexHome, warnings)

  async function collect(roots: string[], names: string[]) {
    const rows = new Map<string, SkillRow>()
    for (const root of roots) {
      for (const name of names) {
        const dir = join(root, name)
        try {
          // Check for an absent installation before resolving a potentially dangling link.
          const entry = await lstat(dir).catch(error => {
            if (!absent(error)) throw error
          })
          if (!entry) continue
          const realDir = await realpath(dir)
          if (rows.has(realDir)) continue
          const file = join(realDir, 'SKILL.md')
          const text = await optionalText(file)
          if (text === undefined) continue
          const skill = metadata(text)
          if (skill?.name !== name) {
            warnings.push('无法核实 Ordo 技能声明 ' + file)
            continue
          }
          rows.set(realDir, await row(realDir, skill, config.enabled(name, file), warnings))
        } catch {
          warnings.push('无法读取 Ordo 技能 ' + join(dir, 'SKILL.md'))
        }
      }
    }
    return [...rows.values()]
  }

  const user = await collect([join(home, ordoGroup)], personalNames)
  const roots = config.dirs.flatMap(dir => [join(dir, ordoGroup), join(dir, skillBase)])
  const project = await collect(roots, projectSkills)
  console.log(renderOverview(user, project))
  for (const warning of warnings) console.error('提示  ' + clean(warning))
  return warnings.length ? 3 : 0
}
