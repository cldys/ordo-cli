import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { parse } from 'yaml'
import type { ProjectType } from '../profiles.ts'
import { config, inspect, readYaml, type Inspection } from './inspect.ts'
import { directory, folded, message, original, utf8, writableParent, type Original, type Root } from './paths.ts'

export interface Action {
  path: string
  kind: 'skip' | 'merge' | 'create'
  bytes: Buffer
  before?: Original
  confirm?: string
}

function append(text: string, suffix: string) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  return Buffer.from(text + (text && !text.endsWith('\n') ? eol : '') + suffix.replaceAll('\n', eol))
}

function instructions(path: string, before: Original, block: Buffer): Action {
  const text = utf8(before.bytes, path)
  const desired = utf8(block, path)
  const norm = text.replaceAll('\r\n', '\n')
  if (/ordo:init:/i.test(text)) {
    const lines = norm.split('\n')
    const start = lines.indexOf('<!-- ordo:init:v1:start -->')
    const end = lines.indexOf('<!-- ordo:init:v1:end -->')
    if (start < 0 || end < start || (norm.match(/ordo:init:/gi) ?? []).length !== 2 ||
        lines.slice(start, end + 1).join('\n') + '\n' !== desired) {
      throw new Error('AGENTS.md 的 Ordo 标记或区内内容与当前模板不一致，请先核对受管区')
    }
    return { path, before, bytes: before.bytes, kind: 'skip' }
  }
  return { path, before, bytes: append(text, desired), kind: 'merge', confirm: '追加 Ordo 受管区' }
}

function scope(path: string, before: Original): Action {
  const data = readYaml(before.bytes, path)
  if (data.skillsScope === 'project') return { path, before, bytes: before.bytes, kind: 'skip' }
  const bytes = append(utf8(before.bytes, path), 'skillsScope: project\n')
  if (!isDeepStrictEqual(readYaml(bytes, path), { ...data, skillsScope: 'project' })) {
    throw new Error(`${path} 追加作用域将改变原配置，请手动核对`)
  }
  return { path, before, bytes, kind: 'merge', confirm: '追加项目技能作用域' }
}

async function checkExtras(base: Root, parent: string, files: Map<string, Buffer>) {
  if (!await directory(base, parent)) return
  for (const item of await readdir(join(base.root, parent))) {
    const path = join(parent, item)
    if (files.has(path)) continue
    if (![...files.keys()].some(key => key.startsWith(path + '/'))) {
      throw new Error(`${path} 不在当前模板或 OpenSpec 技能清单中，请核对额外附件`)
    }
    await checkExtras(base, path, files)
  }
}

async function checkSkills(base: Root, files: Map<string, Buffer>, conflicts: Set<string>) {
  const parent = '.agents/skills'
  if (!await directory(base, parent)) return
  const names = new Set([...files.keys()].filter(p => p.startsWith(parent + '/') && p.endsWith('/SKILL.md'))
    .map(path => path.split('/')[2]))
  // Codex also discovers skills grouped under vendor directories.
  async function visit(folder: string) {
    for (const entry of await readdir(join(base.root, folder), { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.name.startsWith('.')) continue
      try {
        if (folder === parent && names.has(entry.name)) {
          await checkExtras(base, path, files)
          continue
        }
        if (entry.isSymbolicLink()) throw new Error(`技能链接 ${path} 来源无法核实`)
        if (!entry.isDirectory()) continue
        const meta = await original(base, join(path, 'SKILL.md'))
        if (!meta) {
          await visit(path)
          continue
        }
        const front = utf8(meta.bytes, path).match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
        const name = front && parse(front[1])?.name
        if (typeof name === 'string' && names.has(folded(name))) {
          throw new Error(`${path}/SKILL.md 与 ${parent}/${name}/SKILL.md 声明同名技能`)
        }
      } catch (error) { conflicts.add(message(error)) }
    }
  }
  await visit(parent)
}

async function action(base: Inspection, path: string, bytes: Buffer, rootFound: boolean): Promise<Action> {
  const before = await original(base, path)
  if (path === config && !isDeepStrictEqual(before, base.saved) ||
      path === base.yamlPath && !isDeepStrictEqual(before, base.existing)) {
    throw new Error(`${path} 在检查期间发生变化`)
  }
  if (!before) {
    const confirm = path === base.yamlPath && rootFound ? '为已有规格根新增配置' : undefined
    return { path, kind: 'create', bytes, confirm }
  }
  if (path === 'AGENTS.md') return instructions(path, before, bytes)
  if (path === base.yamlPath) return scope(path, before)
  if (path !== config && !before.bytes.equals(bytes)) {
    const source = path.includes('/openspec') || path.endsWith('.openspec-target') ? 'OpenSpec 生成内容' : 'Ordo 模板'
    throw new Error(`${path} 与${source}不一致，请核对原文件，未覆盖`)
  }
  return { path, kind: 'skip', bytes: before.bytes, before }
}

function priority(path: string) {
  if (path === config) return 0
  if (path.startsWith('.ordo/')) return 1
  if (path.startsWith('.agents/skills/ordo-')) return 2
  if (path.startsWith('openspec/config.')) return 3
  if (path.startsWith('openspec/')) return 4
  return path === 'AGENTS.md' ? 6 : 5
}

export class PlanConflict extends Error {
  actions: Action[]
  constructor(actions: Action[], conflicts: Set<string>) {
    super('冲突  ' + [...conflicts].join('\n冲突  '))
    this.actions = actions
  }
}

export async function plan(base: Inspection, type: ProjectType, candidates: Map<string, Buffer>, rootFound: boolean) {
  if (base.savedType && base.savedType !== type) throw new Error(`${config} 已选择 ${base.savedType}，无法切换为 ${type}`)
  const files = new Map(candidates)
  const generated = files.get('openspec/config.yaml')
  if (!generated || !files.has('AGENTS.md')) throw new Error('初始化模板缺少根指令或 OpenSpec 配置')
  if (readYaml(generated, 'openspec/config.yaml').skillsScope !== 'project') {
    throw new Error('OpenSpec 生成的配置缺少项目作用域')
  }
  files.delete('openspec/config.yaml')
  files.set(base.yamlPath, generated)
  files.set(config, Buffer.from(JSON.stringify({ schemaVersion: 1, projectType: type }, null, 2) + '\n'))
  const actions: Action[] = []
  const conflicts = new Set<string>()
  await checkSkills(base, files, conflicts)
  for (const [path, bytes] of [...files].sort(([a], [b]) => priority(a) - priority(b))) {
    try {
      const item = await action(base, path, bytes, rootFound)
      if (item.kind === 'merge' && item.before?.nlink !== 1) throw new Error(`${path} 存在其他硬链接，不能合并`)
      if (item.kind !== 'skip') await writableParent(base, path)
      actions.push(item)
    }
    catch (error) { conflicts.add(message(error)) }
  }
  if (actions.some(a => a.kind !== 'skip')) await writableParent(base, config)
  if (conflicts.size) throw new PlanConflict(actions, conflicts)
  return { base, type, candidates, rootFound, actions }
}

export type Plan = Awaited<ReturnType<typeof plan>>

export async function recheck(p: Plan, completed = false) {
  const base = await inspect(p.base.root)
  const next = await plan(base, p.type, p.candidates, p.rootFound)
  for (const [i, a] of next.actions.entries()) {
    const expected = p.actions[i]
    if (completed ? a.kind !== 'skip' || a.path !== expected.path || !a.bytes.equals(expected.bytes)
      : !isDeepStrictEqual(expected, a)) {
      throw new Error(`${a.path} ${completed ? '回读未通过' : '在确认后发生变化'}`)
    }
  }
}
