import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { inspectTools } from '../src/integrations/index.ts'

const entry = join(import.meta.dirname, '../bin/ordo.mjs')

const skills = ['systematic-debugging', 'test-driven-development', 'requesting-code-review',
  'receiving-code-review', 'verification-before-completion']

async function put(path: string, contents: string | Buffer) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, contents)
}

async function script(path: string, body: string) {
  await put(path, '#!/bin/sh\n' + body + '\n')
  await chmod(path, 0o755)
}

async function sample(t: TestContext) {
  const temp = await mkdtemp(join(await realpath(tmpdir()), 'ordo-tool-test-'))
  const root = join(temp, '示例 project')
  const bin = join(temp, 'bin')
  const home = join(temp, 'home')
  const codex = join(home, 'custom-codex')
  const plugin = join(codex, 'plugins/cache/test-market/superpowers/8.1.0')
  await Promise.all([root, bin, home].map(d => mkdir(d)))
  const old = { ...process.env }
  t.after(async () => {
    for (const key of ['HOME', 'PATH', 'CODEX_HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME']) {
      if (old[key] === undefined) delete process.env[key]
      else process.env[key] = old[key]
    }
    await rm(temp, { recursive: true, force: true })
  })
  Object.assign(process.env, {
    HOME: home, CODEX_HOME: codex, XDG_DATA_HOME: join(home, 'data'),
    XDG_CONFIG_HOME: join(home, 'config'), PATH: bin + ':' + old.PATH
  })
  await put(join(plugin, '.codex-plugin/plugin.json'), JSON.stringify({
    name: 'superpowers', version: '8.1.0', skills: './skills/'
  }))
  for (const name of skills) {
    const ref = name === 'requesting-code-review' ? '[review](code-reviewer.md)' : 'Do the work'
    await put(join(plugin, 'skills', name, 'SKILL.md'), '---\nname: ' + name + '\ndescription: example\n---\n' + ref)
  }
  await put(join(plugin, 'skills/requesting-code-review/code-reviewer.md'), 'review example')
  await put(join(plugin, 'skills/test-driven-development/writing-good-tests.md'), 'test example')
  await script(join(bin, 'codex'), '[ "$1" = --version ] || exit 2\necho codex-cli 0.179.0')
  return { temp, bin, home, root, plugin, codex }
}

test('A07 缺少 Node 时由系统报错，模拟旧版本时由启动器输出基线', async t => {
  const { root, bin } = await sample(t)
  const opts = { cwd: root, env: { ...process.env, PATH: bin }, encoding: 'utf8' as const }
  const missing = spawnSync(entry, ['init', '--type', 'general'], opts)
  assert.equal(missing.status, 127, missing.stderr)
  assert.match(missing.stderr, /node/i)
  for (const version of ['22.0.0', '24.11.9', '25.0.0']) {
    const old = spawnSync(process.execPath, ['--input-type=module', '-e',
      'Object.defineProperty(process.versions,"node",{ value: process.argv[1] });' +
      'Object.defineProperty(process,"version",{ value: "v" + process.argv[1] });' +
      'await import(process.argv[2]);', version, entry], opts)
    assert.equal(old.status, 3, old.stderr)
    assert.match(old.stderr, /24\.12/)
    assert.ok(old.stderr.includes(version))
  }
  assert.deepEqual(await readdir(root), [])
})

test('A07 汇总多个缺项，忽略空、相对、项目和回指项目的可执行路径', async t => {
  const { root, temp, bin, plugin } = await sample(t)
  await rm(plugin, { recursive: true })
  await rename(join(bin, 'codex'), join(root, 'original'))
  await script(join(root, 'codex'), 'echo unexpected > "' + temp + '/unexpected"')
  await symlink(join(root, 'codex'), join(bin, 'codex'))
  process.env.PATH = ':.:relative:' + root + ':' + bin
  await assert.rejects(inspectTools(root, false), err => {
    for (const tool of [/codex/i, /openspec/i, /superpowers/i]) assert.match(String(err), tool)
    return true
  })
  const cli = spawnSync(process.execPath, [entry, 'init', '--type', 'general'], { cwd: root, encoding: 'utf8' })
  assert.equal(cli.status, 3, cli.stderr)
  for (const tool of [/codex/i, /openspec/i, /superpowers/i]) assert.match(cli.stderr, tool)
  assert.ok(!(await readdir(temp)).includes('unexpected'))
  assert.deepEqual((await readdir(root)).sort(), ['codex', 'original'])
})

test('A07 版本可读但不支持项目级 Skills，拒绝回退到全局', async t => {
  const { root, bin } = await sample(t)
  await script(join(bin, 'openspec'), 'if [ "$1" = "--version" ]; then echo 1.0.0; else echo "no --scope support" >&2; exit 1; fi')
  await assert.rejects(inspectTools(root, false), /scope|项目级|OpenSpec/)
  assert.deepEqual(await readdir(root), [])
})

test('A07 单独缺少任一入口、版本仅写入诊断流或返回失败均拒绝', async t => {
  const { root, bin } = await sample(t)
  const normalPath = process.env.PATH
  process.env.PATH = bin
  await assert.rejects(inspectTools(root, false), /找不到可信的 openspec/)
  await rename(join(bin, 'codex'), join(bin, 'saved'))
  await script(join(bin, 'openspec'), 'if [ "$1" = --version ]; then echo 2.4.1; else echo "--scope --tools --profile --language --no-animation"; fi')
  await assert.rejects(inspectTools(root, false), /找不到可信的 codex/)
  process.env.PATH = normalPath
  for (const body of ['echo codex-cli 1.0.0 >&2', 'echo codex-cli 1.0.0; exit 1']) {
    await script(join(bin, 'codex'), body)
    await assert.rejects(inspectTools(root, false), /codex --version/)
  }
  assert.deepEqual(await readdir(root), [])
})

test('A07 版本命令超时有独立诊断', { timeout: 15000 }, async t => {
  const { root, bin } = await sample(t)
  await script(join(bin, 'codex'), 'exec /bin/sleep 20')
  await assert.rejects(inspectTools(root, false), /超时/)
  assert.deepEqual(await readdir(root), [])
})

test('A08 本地清单唯一、离线时仅报告资源已核实；缺任意技能或必要引用均阻断', async t => {
  const { root, plugin } = await sample(t)
  const report = await inspectTools(root, false)
  assert.match(report.messages.join(' '), /8\.1\.0/)
  assert.match([...report.messages, ...report.warnings].join(' '), /待核实|未验证/)
  for (const path of [...skills.map(name => name + '/SKILL.md'), 'requesting-code-review/code-reviewer.md',
    'test-driven-development/writing-good-tests.md']) {
    const source = join(plugin, 'skills', path)
    await rename(source, source + '.saved')
    await assert.rejects(inspectTools(root, false), new RegExp(path.split('/')[0]))
    await rename(source + '.saved', source)
  }
  assert.deepEqual(await readdir(root), [])
})

test('A08 不以缓存目录排序决定有效版本；禁用插件或必需技能时停止', async t => {
  const { root, plugin, codex } = await sample(t)
  const alternate = join(dirname(plugin), '8.2.0')
  await cp(plugin, alternate, { recursive: true })
  await put(join(alternate, '.codex-plugin/plugin.json'), JSON.stringify({ name: 'superpowers', version: '8.2.0', skills: './skills/' }))
  await assert.rejects(inspectTools(root, false), /多|来源/)
  await rm(alternate, { recursive: true })
  for (const config of [
    '[plugins."superpowers@test-market"]\nenabled = false\n',
    '[plugins]\n"superpowers@test-market" = { enabled = false }\n',
    'plugins."superpowers@test-market".enabled = false\n',
    'skills.config = [{name = "test-driven-development", enabled = false}]\n',
    '[skills]\nconfig = [\n{ name = "other", enabled = true },\n{ enabled = false, name = "superpowers:test-driven-development" }\n]\n',
    '[[skills.config]]\nname = "test-driven-development"\nenabled = false\n'
  ]) {
    await put(join(codex, 'config.toml'), config)
    await assert.rejects(inspectTools(root, false), /禁用/)
    assert.equal(await readFile(join(codex, 'config.toml'), 'utf8'), config)
  }
  assert.deepEqual(await readdir(root), [])
})

test('A08 内联技能按项核对，不混用其他条目、注释和其他配置段的 enabled', async t => {
  const { root, codex } = await sample(t)
  await put(join(codex, 'config.toml'), [
    'skills.config = [',
    '  { name = "test-driven-development", enabled = true },',
    '  { name = "other", enabled = false },',
    '  # { name = "systematic-debugging", enabled = false }',
    ']',
    '[other]',
    'config = [{ name = "test-driven-development", enabled = false }]'
  ].join('\n'))
  await inspectTools(root, false)
  assert.deepEqual(await readdir(root), [])
})

test('A08 忽略其他插件禁用与注释，按启用的市场来源消歧', async t => {
  const { root, plugin, codex } = await sample(t)
  await cp(plugin, join(codex, 'plugins/cache/other/superpowers/8.1.0'), { recursive: true })
  await put(join(codex, 'config.toml'), [
    '# plugins."superpowers@test-market".enabled = false',
    'plugins."some-superpowers@test-market".enabled = false',
    'plugins."superpowers@test-market".enabled = true',
    '[plugins."other@test-market"]',
    'enabled = false',
    '[[skills.config]]',
    'name = "other:test-driven-development"',
    'enabled = false'
  ].join('\n'))
  const report = await inspectTools(root, false)
  assert.match(report.messages.join(' '), /test-market/)
  assert.deepEqual(await readdir(root), [])
})

test('A09 真实 OpenSpec 隔离生成，目录复用与只读根核实', async t => {
  const { root, home } = await sample(t)
  const before = await readdir(home, { recursive: true })
  const report = await inspectTools(root, false)
  assert.equal(report.rootFound, false)
  assert.equal(await report.checkRoot(), false)
  assert.deepEqual(await readdir(root), [])
  assert.deepEqual(await readdir(home, { recursive: true }), before)
  assert.equal([...report.files.keys()].filter(p => p.endsWith('/SKILL.md')).length, 7)
  assert.equal(report.files.get('.agents/skills/.openspec-target')?.toString().trim(), 'codex')
  assert.match(report.files.get('openspec/config.yaml')?.toString() ?? '', /skillsScope: project/)
  assert.match(report.files.get('openspec/config.yaml')?.toString() ?? '', /zh-CN/)
  for (const [path, data] of report.files) await put(join(root, path), data)
  assert.equal(await report.checkRoot(), true)
  await report.verifyRoot()
  assert.equal((await inspectTools(root, true)).rootFound, true)
  await mkdir(join(root, 'child'))
  await assert.rejects(inspectTools(join(root, 'child'), false), /根/)
  // OpenSpec only follows a declared store for config-only directories.
  for (const path of ['specs', 'changes']) await rename(join(root, 'openspec', path), join(root, path))
  await put(join(root, 'openspec/config.yaml'), 'store:\n  id: missing-store\n')
  await assert.rejects(report.verifyRoot(), /store|配置|OpenSpec/)
})

test('A09 拒绝根查询格式变化、未知状态、退出码与状态不一致', async t => {
  const { root, bin } = await sample(t)
  const found = { path: root, source: 'nearest' }
  const absent = { severity: 'error', code: 'no_openspec_root' }
  for (const [code, output] of [
    [0, 'Unexpected HTML'],
    [0, { root: found, entries: [] }],
    [1, { root: found, changes: [] }],
    [0, { root: null, changes: [], status: [absent] }],
    [0, { root: found, changes: [], status: [{ severity: 'error', code: 'unknown' }] }],
    [1, { root: null, changes: [], status: [absent, { severity: 'error', code: 'invalid_store_pointer' }] }]
  ]) {
    await script(join(bin, 'openspec'), [
      'case "$1" in',
      '--version) echo 2.4.1;;',
      'list) echo \'' + (typeof output === 'string' ? output : JSON.stringify(output)) + '\'; exit ' + code + ';;',
      'init) echo "--scope --tools --profile --language --no-animation";;',
      'esac'
    ].join('\n'))
    await assert.rejects(inspectTools(root, false), /OpenSpec 根/)
  }
  assert.deepEqual(await readdir(root), [])
})

test('A09 工具输出异常、未知文件、缺失技能不得落盘', async t => {
  const { root, bin } = await sample(t)
  const real = await inspectTools(root, false)
  const original = join(bin, 'reference')
  for (const [path, data] of real.files) await put(join(original, path), data)
  for (const edit of ['echo junk > extra', 'rm .agents/skills/openspec-propose/SKILL.md',
    'echo broken > .agents/skills/openspec/SKILL.md', 'ln -s . secret',
    'echo references/missing.md >> .agents/skills/openspec/SKILL.md',
    'printf "\\000" > .agents/skills/openspec/references/answers.md']) {
    await script(join(bin, 'openspec'), [
      'case "$1" in',
      '--version) echo 2.4.1;;',
      'list) echo \'{"changes":[],"root":null, "status":[{"severity":"error","code":"no_openspec_root"}]}\'; exit 1;;',
      'init) if [ "$2" = --help ]; then echo "--scope --tools --profile --language --no-animation"; exit; fi',
      '/bin/cp -R "' + original + '/." .; ' + edit + ';;',
      'esac'
    ].join('\n'))
    await assert.rejects(inspectTools(root, false), /生成了意外产物|产物缺失|元数据异常|缺少引用|不是有效文本/)
    assert.deepEqual(await readdir(root), [])
  }
})

test('A10 项目版始终生成，对用户级同名技能区分相同和不同', async t => {
  const { home, root } = await sample(t)
  const clean = await inspectTools(root, false)
  assert.doesNotMatch(clean.warnings.join(' '), /同名/)
  for (const [path, bytes] of clean.files) {
    if (path.startsWith('.agents/skills/')) await put(join(home, path), bytes)
  }
  const userFile = join(home, '.agents/skills/openspec/SKILL.md')
  assert.match((await inspectTools(root, false)).warnings.join(' '), /同名.*(?:相同|一致)/)
  const other = (await readFile(userFile, 'utf8')) + '\n# Older copy'
  await writeFile(userFile, other)
  const diff = await inspectTools(root, false)
  assert.match(diff.warnings.join(' '), /同名.*(?:不同|不一致|差异)/)
  assert.equal(await readFile(userFile, 'utf8'), other)
  const alias = join(home, '.agents/skills/old-open-spec/SKILL.md')
  await put(alias, '---\nname: openspec-propose\n---\nOld skill')
  assert.match((await inspectTools(root, false)).warnings.join(' '), /不同.*old-open-spec/)
  assert.deepEqual(diff.files, clean.files)
  assert.deepEqual(await readdir(root), [])
})

test('check reports a different personal skill without updating it or failing the project', async t => {
  const { home, root } = await sample(t)
  const userFile = join(home, '.agents/skills/openspec/SKILL.md')
  const custom = '---\nname: openspec\ndescription: custom\n---\nLocal version\n'
  await put(userFile, custom)
  const opts = { cwd: root, encoding: 'utf8' as const, timeout: 30000 }
  const init = spawnSync(entry, ['init', '--type=general'], opts)
  assert.equal(init.status, 0, init.stderr)
  const checked = spawnSync(entry, ['check'], opts)
  assert.equal(checked.status, 0, checked.stderr)
  assert.match(checked.stderr, /同名技能内容不同.*openspec/)
  assert.equal(await readFile(userFile, 'utf8'), custom)
})
