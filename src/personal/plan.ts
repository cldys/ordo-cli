import { access, constants, lstat, readdir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { directory, folded, message, original, writableParent, type Root } from '../init/paths.ts'
import { discoverUserSkills } from '../integrations/codex.ts'
import { ordoGroup, personalNames, skillBase } from '../integrations/skills.ts'
import { latest, publication, snapshot, type Snapshot } from './packages.ts'

export type Command = 'list' | 'install' | 'update' | 'uninstall'
export interface Item {
  name: string
  path: string
  description: string
  state: string
  action: Exclude<Command, 'list'> | 'skip'
  note?: string
  before?: Snapshot
  files?: Map<string, Buffer>
}

export const stagePrefix = (name: string) => '.stage-' + name + '-'

async function homeRoot(): Promise<Root> {
  const home = homedir()
  if (!isAbsolute(home) || !(await lstat(home)).isDirectory()) throw new Error(`用户主目录无效 ${home}`)
  const root = await realpath(home)
  if (root === dirname(root)) throw new Error('不能在文件系统根安装个人技能')
  const { dev, ino } = await lstat(root)
  return { root, dev, ino }
}

export async function parents(base: Root) {
  const ids = new Map<string, number>()
  for (const path of ['.agents', skillBase, ordoGroup]) {
    const info = await directory(base, path)
    if (!info) break
    ids.set(path, info.ino)
  }
  if (await original(base, ordoGroup + '/SKILL.md', false)) throw new Error(`${ordoGroup} 分组本身不能是技能`)
  return ids
}

async function writable(base: Root, item: Item) {
  await writableParent(base, item.path)
  if (!item.before) return
  for (const [key, file] of item.before.files) {
    const path = join(item.path, key)
    if (!(file.mode & 0o222)) throw new Error(`${path} 为只读文件`)
    await access(join(base.root, path), constants.W_OK)
    await writableParent(base, path)
  }
}

export async function externalSources(base: Root, key: string, path: string) {
  const codexHome = process.env.CODEX_HOME || join(base.root, '.codex')
  const found = await discoverUserSkills(base.root, codexHome)
  const notices = [...found.warnings]
  for (const skill of found.skills) {
    if (folded(skill.name) === key && await realpath(skill.dir) !== join(base.root, path)) {
      notices.push(`存在同名技能 ${skill.dir}`)
    }
  }
  return notices
}

export async function plan(command: Command, name?: string) {
  const base = await homeRoot()
  const items: Item[] = []
  const problems: string[] = []
  const ids = await parents(base)
  const entries = ids.has(ordoGroup) ? await readdir(join(base.root, ordoGroup)) : []
  for (const key of personalNames) {
    if (name && name !== key) continue
    const path = join(ordoGroup, key)
    const item: Item = { name: key, path, state: '未安装', action: 'skip', description: '复述当前需求并停下，等待反馈' }
    items.push(item)
    const leftovers = entries.filter(n => folded(n).startsWith(stagePrefix(key)))
    if (leftovers.length) {
      item.state = '待恢复'
      problems.push(`请先备份并核对正式目录和暂存目录，恢复原件或移走残留后重跑  ${[path, ...leftovers.map(n => join(ordoGroup, n))].join('、')}`)
      continue
    }
    try {
      item.before = await snapshot(base, path, key)
      const notices = await externalSources(base, key, path)
      if (notices.length) {
        if (command !== 'uninstall' || !item.before) throw new Error(notices.join('，'))
        item.note = notices.join('，') + '，只移除已核实的受管副本'
      }
      if (!item.before) {
        if (command === 'install') item.action = 'install'
        else if (command === 'update' && name) throw new Error(`尚未安装，请运行 ordo skills install ${key}`)
        else if (command === 'list') item.note = 'ordo skills install ' + key
      } else {
        const current = latest(key, item.before)
        item.state = current ? '当前版' : '可升级'
        if (command === 'uninstall') item.action = 'uninstall'
        else if (command === 'update' && !current) item.action = 'update'
        else if (!current) item.note = 'ordo skills update ' + key
      }
      if (item.action !== 'skip') await writable(base, item)
      if (command !== 'uninstall') item.files = await publication(key)
    } catch (error) {
      problems.push(`${path}  ${message(error)}`)
      item.state = '冲突'
      item.action = 'skip'
    }
  }
  return { command, name, base, ids, items, problems }
}

export type Plan = Awaited<ReturnType<typeof plan>>
