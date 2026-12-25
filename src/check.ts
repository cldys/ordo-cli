import { isDeepStrictEqual } from 'node:util'
import { config, inspect, readYaml, type Inspection } from './init/inspect.ts'
import { folded, message, original, utf8 } from './init/paths.ts'
import { checkSkills } from './init/skills.ts'
import { managedBlock, updateFile } from './init/update.ts'
import { checkTools, compareSkills } from './integrations/index.ts'
import { marker, projectSkillFiles } from './integrations/openspec.ts'
import { skillIssue } from './integrations/skills.ts'
import { projectReferences, render } from './templates.ts'

async function checkReferences(base: Inspection, installed: Map<string, Buffer>, required: Set<string>,
                               problems: Set<string>) {
  for (const [path, bytes] of installed) {
    if (path !== 'AGENTS.md' && !path.startsWith('.ordo/rules/')) continue
    for (const ref of projectReferences(bytes.toString())) {
      if (installed.has(ref)) continue
      try {
        // A project extension can reference its own rule or skill.
        if (!required.has(ref)) {
          const file = await original(base, ref)
          if (file && utf8(file.bytes, ref).trim()) continue
        }
        problems.add(path + ' 引用缺失或为空 ' + ref)
      } catch (error) { problems.add(path + ' 引用异常 ' + message(error)) }
    }
  }
}

async function compareInstalledSkills(base: Inspection, installed: Map<string, Buffer>, required: Set<string>,
                                      problems: Set<string>) {
  const comparable = await checkSkills(base, required, problems).catch(error => {
    problems.add('无法核实 .agents/skills 目录，' + message(error))
    return new Set<string>()
  })
  const skipped = new Set<string>()
  for (const path of required) {
    if (!path.startsWith('.agents/skills/') || path === marker) continue
    const name = path.split('/')[2]
    if (!comparable.has(name) || !installed.has(path)) skipped.add(name)
    if (!path.endsWith('/SKILL.md') || !installed.has(path)) continue
    const issue = skillIssue(path, installed)
    if (!issue) continue
    problems.add(issue.message)
    skipped.add(name)
    // A misnamed managed skill can also shadow another installed skill.
    if (!issue.declared) continue
    const declared = folded(issue.declared)
    const other = '.agents/skills/' + declared + '/SKILL.md'
    if (declared !== name && required.has(other)) {
      skipped.add(declared)
      problems.add(path + ' 声明了 ' + other + ' 的技能名')
    }
  }
  const skills = new Map([...installed].filter(([path]) =>
    path.startsWith('.agents/skills/') && path !== marker && !skipped.has(path.split('/')[2])))
  const { warnings } = await compareSkills(skills)
  if (skipped.size) warnings.push('项目技能不完整或来源不明，未比较用户级同名技能 ' + [...skipped].join('、'))
  return warnings
}

export async function checkProject(base: Inspection) {
  const { savedType, existing, yamlPath } = base
  if (!savedType || !existing) throw new Error('当前项目尚未完成初始化，请先运行 ordo init')
  const templates = await render(savedType)
  const tools = await checkTools(base.root)
  const problems = new Set(tools.problems)
  const outdated: string[] = []
  const current = await inspect(base.root)
  if (!isDeepStrictEqual(current.saved, base.saved)) problems.add(config + ' 在检查期间发生变化')
  if (current.yamlPath !== yamlPath || !isDeepStrictEqual(current.existing, existing)) {
    problems.add(yamlPath + ' 在检查期间发生变化')
  }
  if (readYaml(existing.bytes, yamlPath).skillsScope !== 'project') {
    problems.add(yamlPath + ' 缺少项目技能作用域，请先运行 ordo init')
  }

  // The inventory stays available even if the installed OpenSpec cannot generate a reference copy.
  const required = new Set([...templates.keys(), ...projectSkillFiles])
  const installed = new Map<string, Buffer>()
  for (const path of required) {
    try {
      const file = await original(base, path)
      if (!file) {
        outdated.push(path)
        continue
      }
      const text = utf8(file.bytes, path)
      if (!text.trim()) throw new Error('文件为空 ' + path)
      if (path === marker && text.trim() !== 'codex') throw new Error(path + ' 应声明 codex')
      // Keep the actual bytes for references and personal copies even if the version is unknown.
      installed.set(path, file.bytes)
      const desired = templates.get(path) ?? tools.files?.get(path)
      if (!desired) continue
      const changed = path === 'AGENTS.md'
        ? managedBlock(text, desired.toString(), savedType) !== text
        : updateFile(path, file, desired).kind !== 'skip'
      if (changed) outdated.push(path)
    } catch (error) { problems.add('冲突  ' + message(error)) }
  }
  await checkReferences(base, installed, required, problems)

  const warnings = await compareInstalledSkills(base, installed, required, problems)
  return { messages: tools.messages, validation: tools.validation, warnings, problems, outdated }
}
