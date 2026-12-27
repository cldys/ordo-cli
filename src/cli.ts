import { homedir } from 'node:os'
import { parseArgs, styleText } from 'node:util'
import { confirm, intro, log, outro, select } from '@clack/prompts'
import { checkProject } from './check.ts'
import { types, recommend, type ProjectType } from './profiles.ts'
import { inspect } from './init/inspect.ts'
import { prepare } from './init/index.ts'
import { message } from './init/paths.ts'
import { PlanConflict, type Action, type FileAction, type Operation } from './init/plan.ts'

const usage = `用法  ordo init [--type general|frontend|backend|fullstack]
      ordo update [--dry-run]
      ordo check [--help]
      ordo skills
      ordo skills --help
      ordo init --help
      ordo update --help`
const labels = { general: '通用', frontend: '前端', backend: '后端', fullstack: '全栈' }

interface Options {
  command: Operation | 'check'
  type?: ProjectType
  help?: boolean
  dryRun?: boolean
}

function parse([command, ...args]: string[]): Options {
  if (command !== 'init' && command !== 'update' && command !== 'check') {
    throw new Error('请选择 ordo init、ordo update、ordo check 或 ordo skills')
  }
  if (args.length === 1 && args[0] === '--help') return { command, help: true }
  if (command === 'check') {
    if (args.length) throw new Error('ordo check 仅支持 --help')
    return { command }
  }
  if (command === 'update') {
    if (!args.length) return { command }
    if (args.length === 1 && args[0] === '--dry-run') return { command, dryRun: true }
    throw new Error('ordo update 仅支持单独使用 --dry-run 或 --help')
  }
  if (args.includes('--')) throw new Error('ordo init 不接受路径')
  const { values } = parseArgs({ args, options: { type: { type: 'string', multiple: true } } })
  if (values.type === undefined) return { command }
  const value = values.type[0] as ProjectType
  if (values.type.length !== 1 || !types.includes(value)) throw new Error('请仅提供一个有效的小写项目类型')
  return { command, type: value }
}

function* actionGroups(actions: Action[], command: Operation) {
  for (const [kind, label] of [['create', '创建'], ['update', '更新'], ['merge', '合并'], ['move', '迁移'], ['skip', '跳过']]) {
    if (kind === 'skip' && command === 'update') continue
    const paths = actions.filter(a => a.kind === kind)
      .map(a => a.kind === 'move' ? a.from + ' → ' + a.path : a.path)
    if (paths.length) yield { label, paths }
  }
}

function list(actions: Action[], command: Operation) {
  for (const { label, paths } of actionGroups(actions, command)) {
    console.log(`${label} ${paths.length}  ${paths.join('、')}`)
  }
}

function showEnvironment({ versions, market, status, skills }: Awaited<ReturnType<typeof prepare>>['environment']) {
  const separator = process.stdout.columns < 80 ? '\n' : '  ·  '
  log.step(styleText('bold', '本机环境'))
  log.message(versions.join(separator), { spacing: 0 })
  log.message(styleText('dim', `Superpowers 来源 ${market}${separator}${status}`), { spacing: 0 })
  const home = homedir()
  for (const item of skills) {
    if (typeof item === 'string') {
      log.warn(item, { output: process.stderr })
      continue
    }
    const source = item.base.startsWith(home + '/') ? '~' + item.base.slice(home.length) : item.base
    if (item.identical) {
      log.message(styleText('dim', `${source} 下 ${item.names.length} 项同名技能内容一致`), { spacing: 0 })
    } else {
      log.warn(`${source} 下同名技能内容不同，已保留用户版本\n${item.names.join('\n')}`, { output: process.stderr })
    }
  }
}

function finishInit(actions: Action[], changes: Action[]) {
  const title = changes.length ? '初始化完成' : '已就绪，未改动文件'
  const counts = Array.from(actionGroups(actions, 'init'), ({ label, paths }) => `${label} ${paths.length} 项`)
  log.success(styleText(['bold', 'green'], title) + '  ·  ' + counts.join('  ·  '))
  if (changes.length) {
    const locations = changes.map(({ path }) => changes.length === 1 ? path : path.replace(/\/.+$/, '/'))
    log.message([...new Set(locations)].join('  ·  '), { spacing: 0 })
  }
  log.message(styleText('dim', '已核实 OpenSpec 根目录和受管文件'), { spacing: 0 })
  outro(styleText('cyan', '下一步') + '  在项目根新开 Codex 会话。' + styleText('dim', '技能实际触发尚未验证。'))
}

export async function main(args: string[]): Promise<number> {
  if (args[0] === 'skills') {
    if (args.length === 1) {
      const { overview } = await import('./overview/index.ts')
      return overview()
    }
    const { runSkills } = await import('./personal/cli.ts')
    return runSkills(args.slice(1))
  }
  let options: Options
  try {
    options = parse(args)
  } catch (error) {
    console.error(`参数错误  ${message(error)}\n${usage}`)
    return 2
  }
  const { command, type: requested, dryRun } = options
  if (options.help) {
    console.log(usage)
    console.log({
      init: '在当前目录初始化 Codex 研发规则。首次非交互调用需指定 --type，已有正文仅经确认后追加。',
      update: '按已初始化的项目类型升级研发规范。--dry-run 仅预览变更和冲突，不写项目。',
      check: '只读检查本机工具、项目规则和技能、规格与归档任务。发现差异或无法核实时返回 3。',
    }[command])
    return 0
  }
  const tty = process.stdin.isTTY && process.stdout.isTTY
  const interactiveInit = tty && command === 'init'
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
    if (dryRun) console.log('预览  仅检查升级计划，不写入项目')
    const base = await inspect(process.cwd())
    if (interactiveInit) intro(styleText('bold', '目标') + '  ' + base.root)
    else console.log('目标  ' + base.root)
    for (const folder of base.leftovers) console.error(`提示  保留旧暂存区 .ordo/${folder}，请单独核对`)
    if (base.savedType && requested && requested !== base.savedType) {
      throw new Error(`.ordo/config.json 已选 ${base.savedType}，无法切换为 ${requested}`)
    }
    let type = requested ?? base.savedType
    if (command !== 'init' && (!type || !base.existing)) {
      throw new Error('当前项目尚未完成初始化，请先运行 ordo init')
    }
    if (!type) {
      if (!tty) {
        console.error('非交互首次运行请指定 --type\n' + usage)
        return 2
      }
      const initialValue = await recommend(base.root)
      type = await ask<ProjectType>(() => select({
        message: '选择项目类型', initialValue,
        options: types.map(value => ({ value, label: labels[value], hint: `指定类型 --type ${value}` })),
      }))
    } else {
      const selected = `类型  ${labels[type]} ${type}`
      if (interactiveInit) log.step(selected)
      else console.log(selected)
    }
    if (command === 'check') {
      const report = await checkProject(base)
      cancel.signal.throwIfAborted()
      for (const line of report.messages) console.log('本机  ' + line)
      for (const line of report.warnings) console.error('提示  ' + line)
      for (const line of report.validation) console.log('校验  ' + line)
      if (report.outdated.length) {
        console.error('待升级  ' + report.outdated.join('、') + '，请先运行 ordo update --dry-run')
      }
      for (const problem of report.problems) console.error('问题  ' + problem)
      if (report.outdated.length || report.problems.size) {
        console.error('结果  检查未通过，未改动项目')
        return 3
      }
      console.log('结果  检查通过，未改动项目')
      return 0
    }
    const p = await prepare(base, type, command)
    cancel.signal.throwIfAborted()
    if (interactiveInit) {
      showEnvironment(p.environment)
    } else {
      for (const line of p.messages) console.log('本机  ' + line)
      for (const line of p.warnings) console.error('提示  ' + line)
      list(p.actions, command)
    }
    const changes = p.actions.filter(a => a.kind !== 'skip')
    if (dryRun) {
      console.log(changes.length ? `结果  待升级 ${changes.length} 项，未改动目标文件` : '结果  已是最新，未改动文件')
      return 0
    }
    const prompts = p.actions.filter((a): a is FileAction => a.kind !== 'move' && !!a.confirm)
    if (prompts.length) {
      if (!tty) throw new Error('需要终端确认合并 ' + prompts.map(a => a.path + '（' + a.confirm + '）').join('、'))
      for (const a of prompts) {
        console.log(`\n${a.path}  ${a.confirm}\n${a.bytes.subarray(a.before?.bytes.length ?? 0).toString().trimEnd()}`)
      }
      if (!await ask<boolean>(() => confirm({
        message: '确认合并以上全部内容？请暂停其他编辑', initialValue: false, active: '是', inactive: '否',
      }))) throw new Error('已取消合并')
    }
    pending = changes
    await p.execute(cancel.signal, done)
    if (interactiveInit) {
      finishInit(p.actions, changes)
      return 0
    }
    if (command === 'update') {
      console.log(pending.length ? '结果  升级完成，已核实受管文件' : '结果  已是最新，未改动文件')
    } else {
      console.log(pending.length ? '结果  初始化完成，已核实 OpenSpec 根和全部项目文件' : '结果  已就绪，未改动文件')
    }
    console.log('提示  请在项目根新开 Codex 会话。技能实际触发尚未验证。')
    return 0
  } catch (error) {
    const aborted = cancel.signal.aborted
    if (pending) {
      console.error(aborted ? '已中断' : '执行失败  ' + message(error))
      console.error('已写入  ' + (done.join('、') || '无'))
      console.error('未核实  ' + (pending.filter(a => !done.includes(a.path)).map(a => a.path).join('、') || '项目文件与 OpenSpec 根'))
      console.error(`请核对现场并重新运行 ordo ${command}，保留已有内容。`)
    } else {
      if (error instanceof PlanConflict && command !== 'check') list(error.actions, command)
      console.error((aborted ? '已中断' : '停止  ' + message(error)) + '\n未改动目标文件。')
    }
    return aborted ? 130 : pending ? 1 : 3
  } finally {
    process.off('SIGINT', interrupt)
  }
}
