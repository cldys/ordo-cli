import { access, constants } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { ordoGroup, projectSkills, skillBase } from '../integrations/skills.ts'
import type { ProjectType } from '../profiles.ts'
import { config, inspect, readYaml, type Inspection } from './inspect.ts'
import { message, original, utf8, writableParent, type Original } from './paths.ts'
import { projectLayout, checkLegacyReferences, type SkillMove } from './migration.ts'
import { checkSkills } from './skills.ts'
import { managedBlock, updateFile } from './update.ts'

export type Operation = 'init' | 'update'

export type Action = FileAction | SkillMove

export interface FileAction {
  path: string
  kind: 'skip' | 'merge' | 'create' | 'update'
  bytes: Buffer
  before?: Original
  confirm?: string
}

function append(text: string, suffix: string) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  return Buffer.from(text + (text && !text.endsWith('\n') ? eol : '') + suffix.replaceAll('\n', eol))
}

function instructions(path: string, before: Original, block: Buffer, updateType?: ProjectType): FileAction {
  const text = utf8(before.bytes, path)
  const desired = utf8(block, path)
  if (updateType || /ordo:init:/i.test(text)) {
    const next = managedBlock(text, desired, updateType)
    return { path, before, bytes: Buffer.from(next), kind: text === next ? 'skip' : 'merge' }
  }
  return { path, before, bytes: append(text, desired), kind: 'merge', confirm: '追加 Ordo 受管区' }
}

function scope(path: string, before: Original): FileAction {
  const data = readYaml(before.bytes, path)
  if (data.skillsScope === 'project') return { path, before, bytes: before.bytes, kind: 'skip' }
  const bytes = append(utf8(before.bytes, path), 'skillsScope: project\n')
  if (!isDeepStrictEqual(readYaml(bytes, path), { ...data, skillsScope: 'project' })) {
    throw new Error(`${path} 追加作用域将改变原配置，请手动核对`)
  }
  return { path, before, bytes, kind: 'merge', confirm: '追加项目技能作用域' }
}

async function action(base: Inspection, path: string, bytes: Buffer, rootFound: boolean, operation: Operation): Promise<FileAction> {
  const before = await original(base, path)
  if (path === config && !isDeepStrictEqual(before, base.saved) ||
      path === base.yamlPath && !isDeepStrictEqual(before, base.existing)) {
    throw new Error(`${path} 在检查期间发生变化`)
  }
  if (!before) {
    const confirm = path === base.yamlPath && rootFound ? '为已有规格根新增配置' : undefined
    return { path, kind: 'create', bytes, confirm }
  }
  if (path === 'AGENTS.md') return instructions(path, before, bytes, operation === 'update' ? base.savedType : undefined)
  if (path === base.yamlPath) {
    const item = scope(path, before)
    if (operation === 'update' && item.confirm) throw new Error(`${path} 缺少项目技能作用域，请先运行 ordo init`)
    return item
  }
  if (path !== config && !before.bytes.equals(bytes)) {
    if (operation === 'update') return updateFile(path, before, bytes)
    const source = path.startsWith('.agents/skills/openspec') || path.endsWith('.openspec-target') ? 'OpenSpec 生成内容' : 'Ordo 模板'
    throw new Error(`${path} 与${source}不一致，请核对原文件，未覆盖`)
  }
  return { path, kind: 'skip', bytes: before.bytes, before }
}

function priority(path: string) {
  if (path === config) return 0
  if (path.startsWith('.ordo/')) return 1
  // An interrupted install must not expose a skill before its invocation policy.
  if (path.startsWith(ordoGroup + '/') || projectSkills.some(name => path.startsWith(skillBase + '/' + name + '/'))) {
    return path.endsWith('/agents/openai.yaml') ? 1 : 2
  }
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

export async function plan(base: Inspection, type: ProjectType, candidates: Map<string, Buffer>, rootFound: boolean,
                           operation: Operation = 'init') {
  if (operation === 'update' && (!base.savedType || !base.existing || !rootFound)) {
    throw new Error('当前项目尚未完成初始化，请先运行 ordo init')
  }
  if (base.savedType && base.savedType !== type) throw new Error(`${config} 已选择 ${base.savedType}，无法切换为 ${type}`)
  const files = new Map(candidates)
  const generated = files.get('openspec/config.yaml')
  if (!generated || !files.has('AGENTS.md')) throw new Error('初始化模板缺少根指令或 OpenSpec 配置')
  if (readYaml(generated, 'openspec/config.yaml').skillsScope !== 'project') {
    throw new Error('OpenSpec 生成的配置缺少项目作用域')
  }
  files.delete('openspec/config.yaml')
  if (operation === 'update') {
    // OpenSpec owns the whole specification tree, including its placeholder files.
    for (const path of files.keys()) if (path.startsWith('openspec/')) files.delete(path)
  }
  files.set(base.yamlPath, generated)
  files.set(config, Buffer.from(JSON.stringify({ schemaVersion: 1, projectType: type }, null, 2) + '\n'))
  const actions: Action[] = []
  const conflicts = new Set<string>()
  const { paths, moves } = await projectLayout(base, new Set(files.keys()), conflicts)
  await checkSkills(base, new Set(paths.values()), conflicts)
  for (const move of moves) {
    if (operation === 'init') {
      conflicts.add(`${move.from} 使用旧目录，请先运行 ordo update --dry-run 核对迁移至 ${move.path}`)
      continue
    }
    try {
      await writableParent(base, move.from)
      await writableParent(base, move.path)
      actions.push(move)
    } catch (error) { conflicts.add(message(error)) }
  }
  for (const [target, path] of paths) {
    const bytes = files.get(target)!
    try {
      const item = await action(base, path, bytes, rootFound, operation)
      if (path === 'AGENTS.md' || path.startsWith('.ordo/rules/')) {
        checkLegacyReferences(path, item.bytes.toString(), conflicts)
      }
      if ((target !== path || item.kind !== 'skip') && item.before) {
        // original() accepts a staged hard link left by an interrupted create only for unchanged bytes.
        if (item.kind !== 'skip' && item.before.nlink !== 1) throw new Error(`${path} 存在其他硬链接，不能变更`)
        if (operation === 'update') {
          if (!(item.before.mode & 0o222)) throw new Error(`${path} 为只读文件，不能更新`)
          await access(join(base.root, path), constants.W_OK)
        }
      }
      if (item.kind !== 'skip') await writableParent(base, path)
      actions.push(item)
    }
    catch (error) { conflicts.add(message(error)) }
  }
  if (actions.some(a => a.kind !== 'skip')) {
    try { await writableParent(base, config) }
    catch (error) { conflicts.add(message(error)) }
  }
  const order = (a: Action) => a.kind === 'move' ? 5 : priority(a.path)
  actions.sort((a, b) => order(a) - order(b))
  if (conflicts.size) throw new PlanConflict(actions, conflicts)
  return { base, type, candidates, rootFound, actions, operation, paths }
}

export type Plan = Awaited<ReturnType<typeof plan>>

export async function recheck(p: Plan, completed = false) {
  const base = await inspect(p.base.root)
  const next = await plan(base, p.type, p.candidates, p.rootFound, p.operation)
  if (!completed) {
    if (!isDeepStrictEqual(p.actions, next.actions)) throw new Error('文件计划在确认后发生变化，请重新检查')
    return
  }
  const expected = new Map<string, Buffer>()
  for (const a of p.actions) if (a.kind !== 'move') expected.set(a.path, a.bytes)
  if (expected.size !== next.actions.length) throw new Error('回读文件清单与计划不一致')
  for (const a of next.actions) {
    if (a.kind !== 'skip' || !expected.get(p.paths.get(a.path)!)?.equals(a.bytes)) {
      throw new Error(`${a.path} 回读未通过`)
    }
  }
}
