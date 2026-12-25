import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { executable, trustedPath, version, within, type Context } from './commands.ts'
import { userSkills } from './codex.ts'
import { checkOptions, generate, queryRoot } from './openspec.ts'
import { superpowers } from './superpowers.ts'
import { validateWorkflow } from './validation.ts'

function homes() {
  const home = homedir()
  const codexHome = resolve(process.env.CODEX_HOME || join(home, '.codex'))
  return { home, codexHome }
}

export async function compareSkills(files: Map<string, Buffer>) {
  const { home, codexHome } = homes()
  const skills = await userSkills(home, codexHome, files)
  const warnings = skills.map(item => {
    if (typeof item === 'string') return item
    return item.identical
      ? item.base + ' 同名技能内容一致 ' + item.names.join('、')
      : item.base + ' 同名技能内容不同 ' + item.names.join('、') + '，已保留用户版本'
  })
  return { skills, warnings }
}

async function isolatedProject<T>(root: string, env: NodeJS.ProcessEnv, work: (ctx: Context) => Promise<T>) {
  const temp = await realpath(tmpdir())
  const scratch = within(root, temp) ? await realpath('/tmp') : temp
  if (within(root, scratch)) throw new Error('请设置位于项目之外的 TMPDIR，用于 OpenSpec 隔离生成')
  const dir = await mkdtemp(join(scratch, 'ordo-init-'))
  try {
    const isolated = join(dir, 'home')
    const ctx = { cwd: join(dir, 'project'), env: {
      ...env, HOME: isolated, CODEX_HOME: join(isolated, '.codex'), TMPDIR: dir,
      XDG_CONFIG_HOME: join(isolated, 'config'), XDG_DATA_HOME: join(isolated, 'data'),
      XDG_CACHE_HOME: join(isolated, 'cache'), XDG_STATE_HOME: join(isolated, 'state')
    } }
    await mkdir(isolated)
    await mkdir(ctx.env.CODEX_HOME)
    await mkdir(ctx.cwd)

    return await work(ctx)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function probe(target: string, existingConfig: boolean, purpose: 'prepare' | 'check') {
  const root = await realpath(target)
  const { home, codexHome } = homes()
  const env = {
    PATH: await trustedPath(root), NO_COLOR: '1', CI: '1', DO_NOT_TRACK: '1',
    OPENSPEC_TELEMETRY: '0', OPENSPEC_NO_UPDATE_CHECK: '1', OPENSPEC_NO_COMPLETIONS: '1'
  }
  const query = { cwd: root, env: {
    ...env, HOME: home, CODEX_HOME: codexHome, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    XDG_DATA_HOME: process.env.XDG_DATA_HOME, XDG_STATE_HOME: process.env.XDG_STATE_HOME,
    XDG_CACHE_HOME: process.env.XDG_CACHE_HOME
  } }
  const problems: string[] = []
  async function attempt<T>(name: string, work: () => Promise<T>) {
    try { return await work() }
    catch (error) { problems.push(name + '，' + (error instanceof Error ? error.message : String(error))) }
  }

  const [program, powers] = await Promise.all([
    attempt('OpenSpec 检查失败', () => executable(root, env.PATH, 'openspec')),
    attempt('Superpowers 检查失败', () => superpowers(codexHome, root))
  ])
  const openspec = program ? {
    program,
    checkRoot: () => queryRoot(query, program),
    validate: () => validateWorkflow(query, program),
  } : undefined
  const messages: string[] = []
  let rootFound: boolean | undefined
  const files = await attempt('OpenSpec 官方技能版本未核实', () => isolatedProject(root, env, async ctx => {
    const [codex, release] = await Promise.all([
      attempt('Codex 检查失败', async () => version(ctx, await executable(root, env.PATH, 'codex'))),
      openspec && attempt('OpenSpec 检查失败', async () => {
        const value = await version(ctx, openspec.program)
        await checkOptions(ctx, openspec.program)
        return value
      })
    ])
    if (codex) messages.push('Codex ' + codex)
    if (release) messages.push('OpenSpec ' + release)
    if (!openspec || !release) return
    if (purpose === 'prepare') {
      if (!codex || !powers) return
      rootFound = await attempt('OpenSpec 根检查失败', openspec.checkRoot)
      if (rootFound === undefined) return
    }
    return generate(ctx, openspec.program, existingConfig)
  }))
  const versions = [...messages]
  const status = powers ? `${powers.resources} 项本地资源齐全，宿主启用待核实` : ''
  if (powers) {
    versions.push('Superpowers ' + powers.version)
    messages.push(`Superpowers ${powers.version}（${powers.market}）所需 ${status}`)
  }
  return { files, messages, problems, powers, versions, status, openspec, rootFound }
}

export async function checkTools(target: string) {
  const { files, messages, problems, openspec } = await probe(target, true, 'check')
  const validation: string[] = []
  // Validation needs a verified local root, even when isolated generation failed.
  if (openspec) {
    try {
      if (!await openspec.checkRoot()) throw new Error('OpenSpec 未识别当前项目根 ' + target)
      const report = await openspec.validate()
      validation.push(...report.messages)
      problems.push(...report.problems)
    } catch (error) { problems.push(error instanceof Error ? error.message : String(error)) }
  }
  return { files, messages, problems, validation }
}

export async function inspectTools(target: string, existingConfig: boolean, templates = new Map<string, Buffer>()) {
  const { files, messages, problems, powers, versions, status, rootFound, openspec } =
    await probe(target, existingConfig, 'prepare')
  if (!files || !powers || !openspec || rootFound === undefined || problems.length) throw new Error(problems.join('\n'))
  const { checkRoot } = openspec
  const { skills, warnings } = await compareSkills(new Map([...templates, ...files]))
  return {
    files, rootFound, checkRoot, messages, warnings,
    environment: { versions, market: powers.market, status, skills },
    verifyRoot: async () => {
      if (!await checkRoot()) throw new Error('OpenSpec 未识别当前项目根 ' + target)
    }
  }
}
