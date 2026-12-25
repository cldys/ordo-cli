import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { executable, trustedPath, version, within } from './commands.ts'
import { userSkills } from './codex.ts'
import { checkOptions, generate, queryRoot } from './openspec.ts'
import { superpowers } from './superpowers.ts'
import { validateWorkflow } from './validation.ts'

export async function inspectTools(target: string, existingConfig: boolean, templates = new Map<string, Buffer>()) {
  const root = await realpath(target)
  const home = homedir()
  const codexHome = resolve(process.env.CODEX_HOME || join(home, '.codex'))
  const env = {
    PATH: await trustedPath(root), NO_COLOR: '1', CI: '1', DO_NOT_TRACK: '1',
    OPENSPEC_TELEMETRY: '0', OPENSPEC_NO_UPDATE_CHECK: '1', OPENSPEC_NO_COMPLETIONS: '1'
  }
  const query = { cwd: root, env: {
    ...env, HOME: home, CODEX_HOME: codexHome, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    XDG_DATA_HOME: process.env.XDG_DATA_HOME, XDG_STATE_HOME: process.env.XDG_STATE_HOME,
    XDG_CACHE_HOME: process.env.XDG_CACHE_HOME
  } }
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

    const errors: string[] = []
    async function check<T>(name: string, inspect: () => Promise<T>) {
      try { return await inspect() }
      catch (err) { errors.push(name + ' 检查失败，' + (err instanceof Error ? err.message : String(err))) }
    }
    const [codex, openspec, powers] = await Promise.all([
      check('Codex', async () => version(ctx, await executable(root, env.PATH, 'codex'))),
      check('OpenSpec', async () => {
        const program = await executable(root, env.PATH, 'openspec')
        const release = await version(ctx, program)
        await checkOptions(ctx, program)
        return { program, release }
      }),
      check('Superpowers', () => superpowers(codexHome, root))
    ])
    if (!codex || !openspec || !powers) throw new Error(errors.join('\n'))
    const checkRoot = () => queryRoot(query, openspec.program)
    const rootFound = await checkRoot()
    const files = await check('OpenSpec', () => generate(ctx, openspec.program, existingConfig))
    if (!files) throw new Error(errors.join('\n'))
    const skills = await userSkills(home, codexHome, new Map([...templates, ...files]))
    const versions = ['Codex ' + codex, 'OpenSpec ' + openspec.release, 'Superpowers ' + powers.version]
    const status = `${powers.resources} 项本地资源齐全，宿主启用待核实`
    return {
      files, rootFound, checkRoot,
      validate: () => validateWorkflow(query, openspec.program),
      environment: { versions, market: powers.market, status, skills },
      messages: [versions[0], versions[1], `${versions[2]}（${powers.market}）所需 ${status}`],
      warnings: skills.map(item => {
        if (typeof item === 'string') return item
        return item.identical
          ? item.base + ' 同名技能内容一致 ' + item.names.join('、')
          : item.base + ' 同名技能内容不同 ' + item.names.join('、') + '，已保留用户版本'
      }),
      verifyRoot: async () => {
        if (!await checkRoot()) throw new Error('OpenSpec 未识别当前项目根 ' + root)
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
