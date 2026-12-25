import { realpath } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { run, type Context } from './commands.ts'

async function validate(ctx: Context, program: string, flags: string[]) {
  const { code, stdout } = await run(ctx, program, ['validate', ...flags, '--no-interactive', '--json'], 30000)
  const data = JSON.parse(stdout)
  const totals = data?.summary?.totals
  const path = data?.root?.path
  const items = data?.items
  if (data?.root?.source !== 'nearest' || typeof path !== 'string' || !isAbsolute(path) ||
      await realpath(path) !== ctx.cwd || !Array.isArray(items)) {
    throw new Error('无法确认校验范围')
  }
  const problems: string[] = []
  const allowed = flags.includes('--archived') ? ['change'] : ['change', 'spec']
  let incomplete = data.status !== undefined && (!Array.isArray(data.status) || data.status.length !== 0)
  let failed = 0
  for (const item of items) {
    if (!allowed.includes(item?.type) || typeof item.id !== 'string' || !item.id.trim() ||
        typeof item.valid !== 'boolean' || !Array.isArray(item.issues)) {
      incomplete = true
      continue
    }
    if (!item.valid) {
      failed++
      if (!item.issues.length) problems.push(item.id + ' 校验失败')
    }
    for (const issue of item.issues) {
      if (typeof issue?.message !== 'string' || !['INFO', 'WARNING', 'ERROR'].includes(issue.level)) {
        incomplete = true
        problems.push(item.id + ' 的校验提示无法识别')
        continue
      }
      // OpenSpec can report an archive conflict at INFO and still exit successfully.
      if (!item.valid || issue.level === 'ERROR' ||
          /Archive would refuse this delta|Could not check archive merge conflicts/i.test(issue.message)) {
        problems.push([item.id, issue.path, issue.message].filter(Boolean).join('  '))
      }
    }
  }
  if (incomplete || totals?.items !== items.length || totals.failed !== failed ||
      totals.passed !== items.length - failed || (code === 0) !== (failed === 0)) {
    problems.push('报告范围、格式或状态异常，请核对 openspec validate ' + flags.join(' ') + ' --no-interactive --json')
  }
  return { count: items.length, problems }
}

export async function validateWorkflow(ctx: Context, program: string) {
  const messages: string[] = []
  const problems: string[] = []
  for (const [command, ...options] of [
    ['archive', '--yes', '--skip-specs'],
    ['validate', '--all', '--strict', '--archived', '--no-interactive', '--json'],
  ]) {
    try {
      const { code, stdout } = await run(ctx, program, [command, '--help'])
      const flags = new Set(stdout.split(/[,\s]+/))
      const missing = options.filter(option => !flags.has(option))
      if (code) problems.push(`无法读取 openspec ${command} --help`)
      else if (missing.length) problems.push(`openspec ${command} 缺少选项 ${missing.join('、')}`)
    } catch (error) {
      problems.push(`无法读取 openspec ${command} --help，${error instanceof Error ? error.message : error}`)
    }
  }
  for (const [scope, ...flags] of [['规格与活动变更', '--all', '--strict'], ['归档任务', '--archived']]) {
    const command = 'openspec validate ' + flags.join(' ') + ' --no-interactive --json'
    try {
      const result = await validate(ctx, program, flags)
      messages.push(`${scope} ${result.count} 项`)
      for (const problem of result.problems) problems.push(scope + '  ' + problem)
    } catch {
      problems.push(scope + '  无法确认结果，请核对 ' + command)
    }
  }
  return { messages, problems }
}
