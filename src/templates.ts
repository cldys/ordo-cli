import { lstat, readFile, readdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { core } from './integrations/openspec.ts'
import { ordoGroup, projectSkills, skillBase, skillName } from './integrations/skills.ts'
import { profiles, type ProjectType, type TemplateModule } from './profiles.ts'

export async function render(type: ProjectType): Promise<Map<string, Buffer>> {
  return renderModules(profiles[type])
}

// Ignore paths rooted in a home directory or another project.
export function projectReferences(text: string) {
  const paths = /(?<![\w./~-])(?:\.\/)?(\.ordo\/rules\/[\p{L}\w./-]+\.md|\.agents\/skills\/[\p{L}\w./-]+\/SKILL\.md)(?![\w/-]|\.[\p{L}\w/-])/gu
  return new Set(Array.from(text.matchAll(paths), match => match[1]))
}

async function readTemplate(path: string) {
  if (!(await lstat(dirname(path))).isDirectory() || !(await lstat(path)).isFile()) {
    throw new Error(`模板路径包含链接或特殊文件 ${path}`)
  }
  return readFile(path)
}

async function readTree(root: string, relative: string, files: Map<string, Buffer>) {
  const directory = join(root, relative)
  for (const file of (await readdir(directory)).sort()) {
    const key = join(relative, file)
    const path = join(root, key)
    const stat = await lstat(path)
    if (stat.isDirectory()) await readTree(root, key, files)
    else if (stat.isFile()) files.set(key, await readFile(path))
    else throw new Error(`模板中包含链接或特殊文件 ${path}`)
  }
}

export async function readSkill(source: string, name: string) {
  if (!(await lstat(dirname(source))).isDirectory() || !(await lstat(source)).isDirectory()) {
    throw new Error(`模板目录无效 ${source}`)
  }
  const files = new Map<string, Buffer>()
  await readTree(source, '', files)
  let declaredName
  try {
    declaredName = skillName(files.get('SKILL.md')?.toString() ?? '')
  } catch {
    throw new Error(`技能元数据无效 ${source}/SKILL.md`)
  }
  if (declaredName !== name) {
    throw new Error(`技能名称不匹配，或缺少说明和正文 ${source}/SKILL.md`)
  }
  for (const [file, bytes] of files) {
    if (!file.endsWith('.md')) continue
    for (const [, ref] of bytes.toString().matchAll(/\]\(([^\s)#]+)[^)]*\)/g)) {
      if (/^\w+:/.test(ref)) continue
      if (!files.has(join(dirname(file), ref))) throw new Error(`${source}/${file} 缺少引用 ${ref}`)
    }
  }
  return files
}

export async function renderModules(modules: readonly TemplateModule[]): Promise<Map<string, Buffer>> {
  const snippets = new Map<string, { path: string, text: string }>()
  const files = new Map<string, Buffer>()
  const sources = new Map<string, string>()
  for (const { name, source, skills } of modules) {
    const agent = join(source, 'agents', `${name}.md`)
    const rule = join(source, 'rules', `${name}.md`)
    const target = `.ordo/rules/${name}.md`
    const snippet = (await readTemplate(agent)).toString().replaceAll('\r\n', '\n').trim()
    const content = await readTemplate(rule)
    if (!snippet.includes(target) || snippet.includes('ordo:init:')) throw new Error(`入口模板无效 ${agent}，检查 ${target}`)
    if (!content.toString().trim()) throw new Error(`规则为空 ${rule}`)
    const previous = snippets.get(name)
    if (previous && previous.text !== snippet) {
      throw new Error(`AGENTS.md 片段冲突 ${previous.path} 与 ${agent}`)
    }
    if (files.has(target) && !files.get(target)!.equals(content)) {
      throw new Error(`${target} 内容冲突 ${sources.get(target)} 与 ${rule}`)
    }
    snippets.set(name, { path: agent, text: snippet })
    files.set(target, content)
    sources.set(target, rule)
    for (const skill of skills ?? []) {
      const directory = join(source, 'skills', skill)
      const skillRoot = join(projectSkills.includes(skill) ? ordoGroup : skillBase, skill)
      const previous = sources.get(skillRoot)
      if (previous === directory) continue
      if (previous) throw new Error(`同名技能 ${skill} 来源冲突 ${previous} 与 ${directory}`)
      sources.set(skillRoot, directory)
      for (const [file, bytes] of await readSkill(directory, skill)) files.set(join(skillRoot, file), bytes)
    }
  }
  // Skills can be reached through a phase rule as well as directly from AGENTS.md.
  const directions = [...snippets.values()]
  for (const [target, bytes] of files) {
    if (target.startsWith('.ordo/rules/')) directions.push({ path: sources.get(target)!, text: bytes.toString() })
  }
  for (const { path, text } of directions) {
    for (const ref of projectReferences(text)) {
      // OpenSpec is generated and validated separately.
      if (core.some(name => ref === `.agents/skills/${name}/SKILL.md`)) continue
      if (!files.has(ref)) throw new Error(`${path} 缺少引用 ${ref}`)
    }
  }
  const block = [...snippets.values()].map(({ text }) => text).join('\n\n')
  files.set('AGENTS.md', Buffer.from(`<!-- ordo:init:v1:start -->\n${block}\n<!-- ordo:init:v1:end -->\n`))
  return files
}
