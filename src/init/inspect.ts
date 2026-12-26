import { homedir } from 'node:os'
import { lstat, readdir, realpath } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { parseDocument } from 'yaml'
import { userSkillRoots } from '../integrations/codex.ts'
import { within } from '../integrations/commands.ts'
import { skillBase } from '../integrations/skills.ts'
import { types, type ProjectType } from '../profiles.ts'
import { absent, directory, folded, original, utf8, type Root } from './paths.ts'

export const config = '.ordo/config.json'

function readType(bytes: Buffer): ProjectType {
  const text = utf8(bytes, config)
  try {
    const value = JSON.parse(text)
    // JSON.parse accepts duplicate properties. Check the source keys before trusting its result.
    if (value?.schemaVersion === 1 && types.includes(value.projectType) &&
        Object.keys(value).length === 2 && !parseDocument(text, { schema: 'json' }).errors.length) {
      return value.projectType
    }
  } catch { /* One diagnostic for malformed and unsupported Ordo configuration. */ }
  throw new Error(`${config} 格式不兼容。请保留且只声明 schemaVersion 为 1 和有效的 projectType，各一次`)
}

export function readYaml(bytes: Buffer, path: string): Record<string, unknown> {
  const doc = parseDocument(utf8(bytes, path))
  if (doc.errors.length || doc.warnings.length) throw new Error(`${path} YAML 无效，请检查语法和重复字段`)
  const data = doc.toJS({ maxAliasCount: 50 })
  if (!data || data.schema !== 'spec-driven' || 'store' in data || '<<' in data ||
      ('skillsScope' in data && data.skillsScope !== 'project')) {
    throw new Error(`${path} 需要本地 spec-driven 配置和项目技能，请检查 schema、store 和 skillsScope`)
  }
  return data
}

async function boundaries(root: string) {
  const home = await realpath(homedir()).catch(() => homedir())
  if (root === dirname(root) || root === home) {
    throw new Error(`请在项目目录执行，不能在 ${root} 初始化`)
  }
  const projectSkills = join(root, skillBase)
  for (const path of userSkillRoots(home, process.env.CODEX_HOME || join(home, '.codex'))) {
    const userSkills = await realpath(path).catch(() => path)
    if (within(userSkills, root) || within(userSkills, projectSkills) || within(projectSkills, userSkills)) {
      throw new Error(`项目与用户技能目录重叠 ${userSkills}，请在独立的项目根执行`)
    }
  }
  for (let dir = dirname(root); ; dir = dirname(dir)) {
    for (const mark of ['.git', '.ordo', 'openspec']) {
      const path = join(dir, mark)
      let marker
      try { marker = await lstat(path) }
      catch (error) { if (absent(error)) continue; throw error }
      // Some local tooling stores only ~/.git/gk without creating a repository.
      // Preserve the guard for Git files, links, siblings and all other ancestors.
      if (dir === home && mark === '.git' && marker.isDirectory() &&
          folded(relative(home, root).split('/')[0]) !== '.git') {
        const entries = await readdir(path, { withFileTypes: true })
        if (entries.length === 1 && entries[0].name === 'gk' && entries[0].isDirectory()) continue
      }
      throw new Error(`发现上级工作区 ${dir}（${mark}），请在项目根执行`)
    }
    if (dir === dirname(dir)) break
  }
}

export async function inspect(cwd: string) {
  const root = await realpath(cwd)
  await boundaries(root)
  const { dev, ino } = await lstat(root)
  const base: Root = { root, dev, ino }
  const saved = await original(base, config)
  const savedType = saved && readType(saved.bytes)
  const leftovers = await directory(base, '.ordo')
    ? (await readdir(join(root, '.ordo'))).filter(n => n.startsWith('.init-')) : []
  const override = await original(base, 'AGENTS.override.md')
  if (override && utf8(override.bytes, 'AGENTS.override.md').trim()) {
    throw new Error('AGENTS.override.md 会遮蔽 AGENTS.md，请先处理根指令')
  }
  await directory(base, '.agents/skills')
  await directory(base, 'openspec/specs')
  await directory(base, 'openspec/changes/archive')
  const yaml = await original(base, 'openspec/config.yaml')
  const yml = await original(base, 'openspec/config.yml')
  if (yaml && yml) throw new Error('openspec 下 config.yaml 和 config.yml 同时存在，请先保留一份')
  const yamlPath = yml ? 'openspec/config.yml' : 'openspec/config.yaml'
  const existing = yaml ?? yml
  if (existing) readYaml(existing.bytes, yamlPath)
  return { ...base, saved, savedType, leftovers, yamlPath, existing }
}

export type Inspection = Awaited<ReturnType<typeof inspect>>
