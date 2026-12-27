import { join } from 'node:path'
import { message } from '../init/paths.ts'
import { personalNames } from '../integrations/skills.ts'
import { apply } from './apply.ts'
import { plan, type Command } from './plan.ts'

const usage = `用法  ordo skills
      ordo skills list
      ordo skills install [名称] [--dry-run]
      ordo skills update [名称] [--dry-run]
      ordo skills uninstall <名称> [--dry-run]

不带参数时只读展示已安装的 Ordo 自研技能，按用户级和项目级分区，标明自动、手动或禁用。
list 仅查看 Ordo 个人技能的用途、路径和安装状态。

安装、更新和卸载只管理 ~/.agents/skills/ordo/ 下的 Ordo 个人技能，不改动项目。
install 默认补齐全部缺失项，update 默认升级所有已安装的旧版。
uninstall 必须指定一个完整名称。--dry-run 只预览计划和冲突，不写入文件。
可管理的名称  ${personalNames.join('、')}`

const labels = { install: '安装', update: '更新', uninstall: '卸载', skip: '跳过' }

function parse([command, ...args]: string[]): { command: Command; name?: string; dryRun: boolean } | undefined {
  if (command === '--help' && !args.length) return
  if (command !== 'list' && command !== 'install' && command !== 'update' && command !== 'uninstall') {
    throw new Error('请选择个人技能操作')
  }
  if (args.length === 1 && args[0] === '--help') return
  if (command === 'list' && args.length) throw new Error('ordo skills list 仅支持 --help')
  const dryRun = args.at(-1) === '--dry-run'
  if (dryRun) args.pop()
  const [name] = args
  if (args.length > 1 || (name !== undefined && !personalNames.includes(name))) {
    throw new Error('请仅指定一个有效的个人技能名称，--dry-run 只能在末尾使用一次')
  }
  if (command === 'uninstall' && !name) throw new Error('卸载必须指定技能名称')
  return { command, name, dryRun }
}

export async function runSkills(args: string[]): Promise<number> {
  let options
  try {
    options = parse(args)
  } catch (error) {
    console.error(`参数错误  ${message(error)}\n${usage}`)
    return 2
  }
  if (!options) {
    console.log(usage)
    return 0
  }
  const { command, name, dryRun } = options
  const cancel = new AbortController()
  const interrupt = () => cancel.abort()
  const done: string[] = []
  let pending: string[] | undefined
  process.on('SIGINT', interrupt)
  try {
    const p = await plan(command, name)
    cancel.signal.throwIfAborted()
    const scope = name ?? (command === 'install' ? '全部缺失项' : command === 'update' ? '全部已安装项' : '本机清单')
    console.log(`${dryRun ? '预览  ' : ''}个人技能  ${scope}`)
    for (const item of p.items) {
      const detail = command === 'list' ? item.description : labels[item.action]
      console.log(`${item.name}  ${item.state}  ${detail}\n  ${join(p.base.root, item.path)}`)
      if (item.note) console.log('  ' + item.note)
    }
    if (p.problems.length) {
      for (const problem of p.problems) console.error('问题  ' + problem)
      console.error('结果  未改动文件')
      return 3
    }
    if (command === 'list') return 0
    const changes = p.items.filter(item => item.action !== 'skip')
    if (dryRun || !changes.length) {
      console.log(`结果  待${labels[command]} ${changes.length} 项，未改动文件`)
      return 0
    }
    pending = changes.map(item => item.path)
    await apply(p, cancel.signal, done)
    cancel.signal.throwIfAborted()
    console.log(`结果  ${labels[command]}完成，仅核实本地文件状态`)
    return 0
  } catch (error) {
    const aborted = cancel.signal.aborted
    console.error(`${aborted ? '已中断' : pending ? '执行失败' : '停止'}  ${message(error)}`)
    if (pending) {
      console.error('已完成  ' + (done.join('、') || '无'))
      console.error('未核实  ' + (pending.filter(path => !done.includes(path)).join('、') || '无'))
      console.error('请保留现场，运行 ordo skills list 核对后再操作。')
    }
    return aborted ? 130 : pending ? 1 : 3
  } finally {
    process.off('SIGINT', interrupt)
  }
}
