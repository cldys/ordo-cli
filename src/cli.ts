import { parseArgs } from 'node:util'
import { confirm, select } from '@clack/prompts'
import { types, recommend, type ProjectType } from './profiles.ts'
import { inspect } from './init/inspect.ts'
import { prepare } from './init/index.ts'
import { message } from './init/paths.ts'
import { PlanConflict, type Action } from './init/plan.ts'

const usage = '用法  ordo init [--type general|frontend|backend|fullstack]\n      ordo init --help'
const labels = { general: '通用', frontend: '前端', backend: '后端', fullstack: '全栈' }

function parse([command, ...args]: string[]) {
  if (command !== 'init' || args.includes('--')) throw new Error('仅支持 ordo init')
  if (args.length === 1 && args[0] === '--help') return 'help'
  const { values } = parseArgs({ args, options: { type: { type: 'string', multiple: true } } })
  if (values.type === undefined) return
  const value = values.type[0] as ProjectType
  if (values.type.length !== 1 || !types.includes(value)) throw new Error('请仅提供一个有效的小写项目类型')
  return value
}

function list(actions: Action[]) {
  for (const [kind, label] of [['create', '创建'], ['merge', '合并'], ['skip', '跳过']]) {
    const paths = actions.filter(a => a.kind === kind).map(a => a.path)
    if (paths.length) console.log(`${label} ${paths.length}  ${paths.join('、')}`)
  }
}

export async function main(args: string[]): Promise<number> {
  let requested: ReturnType<typeof parse>
  try {
    requested = parse(args)
  } catch (error) {
    console.error(`参数错误  ${message(error)}\n${usage}`)
    return 2
  }
  if (requested === 'help') {
    console.log(usage + '\n在当前目录初始化 Codex 研发规则。首次非交互调用需指定 --type，已有正文仅经确认后追加。')
    return 0
  }
  const tty = process.stdin.isTTY && process.stdout.isTTY
  const cancel = new AbortController()
  const interrupt = () => cancel.abort()
  const onData = (chunk: Buffer | string) => { if (chunk.includes('\x03')) interrupt() }
  async function ask<T extends ProjectType | boolean>(prompt: () => Promise<T | symbol>): Promise<T> {
    process.stdin.on('data', onData)
    try {
      const result = await prompt()
      if (typeof result === 'symbol' || cancel.signal.aborted) throw new Error('已取消')
      return result
    } finally {
      process.stdin.off('data', onData)
      process.stdin.pause()
    }
  }
  process.on('SIGINT', interrupt)
  let pending: Action[] | undefined
  const done: string[] = []
  try {
    const base = await inspect(process.cwd())
    console.log('目标  ' + base.root)
    for (const folder of base.leftovers) console.error(`提示  保留旧暂存区 .ordo/${folder}，请单独核对`)
    if (base.savedType && requested && requested !== base.savedType) {
      throw new Error(`.ordo/config.json 已选 ${base.savedType}，无法切换为 ${requested}`)
    }
    let type = requested ?? base.savedType
    if (!type) {
      if (!tty) {
        console.error('非交互首次运行请指定 --type\n' + usage)
        return 2
      }
      const initialValue = await recommend(base.root)
      type = await ask<ProjectType>(() => select({
        message: '选择项目类型', initialValue,
        options: types.map(value => ({ value, label: labels[value] + ' ' + value })),
      }))
    }
    console.log(`类型  ${labels[type]} ${type}`)
    const p = await prepare(base, type)
    cancel.signal.throwIfAborted()
    for (const line of p.messages) console.log('本机  ' + line)
    for (const line of p.warnings) console.error('提示  ' + line)
    list(p.actions)
    const prompts = p.actions.filter(a => a.confirm)
    if (prompts.length) {
      if (!tty) throw new Error('需要终端确认合并 ' + prompts.map(a => a.path + '（' + a.confirm + '）').join('、'))
      for (const a of prompts) {
        console.log(`\n${a.path}  ${a.confirm}\n${a.bytes.subarray(a.before?.bytes.length ?? 0).toString().trimEnd()}`)
      }
      if (!await ask<boolean>(() => confirm({
        message: '确认合并以上全部内容？请暂停其他编辑', initialValue: false, active: '是', inactive: '否',
      }))) throw new Error('已取消合并')
    }
    pending = p.actions.filter(a => a.kind !== 'skip')
    await p.execute(cancel.signal, done)
    console.log(pending.length ? '结果  初始化完成，已核实 OpenSpec 根和全部项目文件' : '结果  已就绪，未改动文件')
    console.log('提示  请在项目根新开 Codex 会话。技能实际触发尚未验证。')
    return 0
  } catch (error) {
    const aborted = cancel.signal.aborted
    if (pending) {
      console.error(aborted ? '已中断' : '执行失败  ' + message(error))
      console.error('已写入  ' + (done.join('、') || '无'))
      console.error('未核实  ' + (pending.filter(a => !done.includes(a.path)).map(a => a.path).join('、') || '项目文件与 OpenSpec 根'))
      console.error('请核对现场并重新运行 ordo init，保留已有内容。')
    } else {
      if (error instanceof PlanConflict) list(error.actions)
      console.error((aborted ? '已中断' : '停止  ' + message(error)) + '\n未改动目标文件。')
    }
    return aborted ? 130 : pending ? 1 : 3
  } finally {
    process.off('SIGINT', interrupt)
  }
}
