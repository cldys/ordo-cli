import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  appendFileSync, chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync,
  readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { parse } from 'yaml'

const entry = resolve('bin/ordo.mjs')
const config = '.ordo/config.json'
const rules = {
  general: ['common', 'openspec', 'delivery'],
  frontend: ['common', 'openspec', 'delivery', 'frontend'],
  backend: ['common', 'openspec', 'delivery', 'backend'],
  fullstack: ['common', 'openspec', 'delivery', 'frontend', 'backend', 'fullstack'],
}
const skills = [
  'openspec', 'openspec-explore', 'openspec-propose', 'openspec-update-change',
  'openspec-apply-change', 'openspec-sync-specs', 'openspec-archive-change', 'ordo-acceptance-report',
]

function temp(t: TestContext) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ordo-projects-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

function read(root: string, path: string) {
  return readFileSync(join(root, path), 'utf8')
}

function snapshot(root: string, filesOnly = false) {
  const result = new Map<string, { mode: bigint, mtime: bigint, bytes: Buffer | null }>()
  for (const path of ['.', ...readdirSync(root, { encoding: 'utf8', recursive: true }).sort()]) {
    const file = join(root, path)
    const stat = lstatSync(file, { bigint: true })
    assert.ok(stat.isDirectory() || stat.isFile(), path)
    if (filesOnly && !stat.isFile()) continue
    result.set(path, { mode: stat.mode, mtime: stat.mtimeNs, bytes: stat.isFile() ? readFileSync(file) : null })
  }
  return result
}

function init(cwd: string, args: string[] = [], expected = 0, program = entry, path = process.env.PATH) {
  return run(cwd, ['init', ...args], expected, program, path)
}

function run(cwd: string, invocation: string[], expected = 0, program = entry, path = process.env.PATH) {
  const result = spawnSync(program, invocation, {
    cwd, env: { ...process.env, PATH: path }, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 50000,
  })
  assert.ifError(result.error)
  const output = result.stdout + result.stderr
  assert.equal(result.status, expected, [program, ...invocation].join(' ') + '\n' + output)
  return output
}

for (const [type, names] of Object.entries(rules)) {
  test(`A06/A14/A18 · ${type} generates the complete project tree in a non-Git root`, t => {
    const root = temp(t)
    init(root, ['--type', type])
    const files = [
      config, 'AGENTS.md', '.agents/skills/.openspec-target',
      'openspec/config.yaml', 'openspec/specs/.gitkeep', 'openspec/changes/archive/.gitkeep',
      ...names.map(name => `.ordo/rules/${name}.md`),
      ...skills.map(name => `.agents/skills/${name}/SKILL.md`),
      ...['answers', 'project-config', 'where-things-stand'].map(name => `.agents/skills/openspec/references/${name}.md`),
    ]
    const tree = new Set(files)
    for (const file of files) {
      for (let dir = dirname(file); dir !== '.'; dir = dirname(dir)) tree.add(dir)
      const text = read(root, file)
      assert.doesNotMatch(text, /\/Users\/|\/private\/(?:var|tmp)\/|sk-[a-zA-Z0-9]{32,}/, file)
      if (file.endsWith('.gitkeep')) assert.equal(text, '')
      else assert.ok(text.trim(), file)
    }
    assert.deepEqual(readdirSync(root, { recursive: true, encoding: 'utf8' }).sort(), [...tree].sort())
    assert.deepEqual(JSON.parse(read(root, config)), { schemaVersion: 1, projectType: type })
    assert.equal(read(root, '.agents/skills/.openspec-target').trim(), 'codex')
    const yaml = parse(read(root, 'openspec/config.yaml'))
    assert.equal(yaml.schema, 'spec-driven')
    assert.equal(yaml.skillsScope, 'project')
    assert.match(yaml.context, /zh-CN/)
    const block = read(root, 'AGENTS.md')
    assert.equal(block.match(/ordo:init:v1:start/g)?.length, 1)
    assert.equal(block.match(/ordo:init:v1:end/g)?.length, 1)
    const directions = block + '\n' + read(root, '.ordo/rules/openspec.md')
    for (const name of skills) {
      const path = `.agents/skills/${name}/SKILL.md`
      assert.ok(directions.includes(path), path)
      const frontmatter = read(root, path).split(/^---\r?$/m)[1]
      assert.equal(parse(frontmatter).name, name)
    }
    for (const name of names) {
      const path = `.ordo/rules/${name}.md`
      assert.ok(block.includes(path), path)
      assert.equal(read(root, path), read('templates', `rules/${name}.md`))
    }
  })
}

function git(cwd: string, ...args: string[]) {
  return execFileSync('git', ['-c', 'user.name=Ordo Test', '-c', 'user.email=ordo@example.invalid', ...args], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, TMPDIR: tmpdir(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  }).trim()
}

test('A14 · Git monorepo preserves HEAD, staged and unstaged changes, and rejects nested roots', t => {
  const root = temp(t)
  git(root, 'init', '--quiet', '--template=', '--initial-branch=main')
  for (const dir of ['web', 'api']) mkdirSync(join(root, dir))
  const client = join(root, 'web/client.js')
  writeFileSync(client, 'original')
  git(root, 'add', 'web/client.js')
  git(root, 'commit', '-qm', 'Initial sample')
  writeFileSync(client, 'staged')
  git(root, 'add', 'web/client.js')
  writeFileSync(client, 'unstaged')
  writeFileSync(join(root, 'api/server.js'), 'untracked')
  const head = git(root, 'rev-parse', 'HEAD')
  const before = snapshot(root)
  const rejection = init(join(root, 'web'), ['--type=frontend'], 3)
  assert.ok(rejection.includes(root) && rejection.includes('.git'), rejection)
  assert.deepEqual(snapshot(root), before)
  init(root, ['--type=fullstack'])
  const after = snapshot(root)
  for (const [path, state] of before) {
    if (path !== '.') assert.deepEqual(after.get(path), state, path)
  }
  assert.equal(git(root, 'rev-parse', 'HEAD'), head)
  assert.equal(git(root, 'show', ':web/client.js'), 'staged')
  assert.equal(read(root, 'web/client.js'), 'unstaged')
  assert.equal(read(root, 'api/server.js'), 'untracked')
  assert.deepEqual(readdirSync(join(root, 'web')), ['client.js'])
  assert.deepEqual(readdirSync(join(root, 'api')), ['server.js'])
  assert.equal(JSON.parse(read(root, config)).projectType, 'fullstack')
})

test('A14 · two standalone repositories select independent types', t => {
  const base = temp(t)
  for (const type of ['frontend', 'backend']) {
    const root = join(base, type)
    mkdirSync(root)
    git(root, 'init', '--quiet', '--template=')
    const before = snapshot(join(root, '.git'))
    init(root, ['--type', type])
    assert.deepEqual(snapshot(join(root, '.git')), before)
    assert.deepEqual(readdirSync(join(root, '.ordo/rules')).sort(), ['common.md', 'delivery.md', 'openspec.md', type + '.md'].sort())
  }
  assert.deepEqual(readdirSync(base).sort(), ['backend', 'frontend'])
})

test('A15/A18 · immediate retry preserves every mtime, then replaces only missing files', t => {
  const root = temp(t)
  init(root, ['--type=backend'])
  const before = snapshot(root)
  init(root)
  assert.deepEqual(snapshot(root), before)
  for (const path of ['.ordo/rules/backend.md', '.agents/skills/openspec-propose/SKILL.md',
    '.agents/skills/openspec', '.agents/skills/ordo-acceptance-report']) {
    const expected = snapshot(root, true)
    const missing = [...expected.keys()].filter(key => key === path || key.startsWith(path + '/'))
    assert.ok(missing.length)
    rmSync(join(root, path), { recursive: true })
    init(root)
    const actual = snapshot(root, true)
    for (const key of missing) {
      assert.deepEqual(actual.get(key)?.bytes, expected.get(key)?.bytes, key)
      actual.delete(key)
      expected.delete(key)
    }
    assert.deepEqual(actual, expected)
  }
})

test('A15 · invalid, ambiguous and conflicting type declarations leave the entire tree untouched', t => {
  const root = temp(t)
  init(root, ['--type=backend'])
  let before = snapshot(root)
  const message = init(root, ['--type=frontend'], 3)
  assert.ok(message.includes('frontend') && message.includes('backend'), message)
  assert.deepEqual(snapshot(root), before)
  for (const json of ['{', '{}', '{"schemaVersion":1,"projectType":"backend","extra":0}',
    '{"schemaVersion":1,"projectType":"backend","projectType":"backend"}',
    '{"schemaVersion":2,"projectType":"backend"}', '{"schemaVersion":"1","projectType":"backend"}',
    '{"schemaVersion":1,"projectType":"Backend"}']) {
    writeFileSync(join(root, config), json)
    before = snapshot(root)
    assert.ok(init(root, ['--type=backend'], 3).includes(config))
    assert.deepEqual(snapshot(root), before)
  }
})

function sourceCopy(t: TestContext) {
  const copy = temp(t)
  for (const path of ['bin', 'src', 'templates', 'package.json']) cpSync(resolve(path), join(copy, path), { recursive: true })
  symlinkSync(resolve('node_modules'), join(copy, 'node_modules'))
  return copy
}

test('A15 · local template drift and edited generated files are both conflicts', t => {
  const root = temp(t)
  const copy = sourceCopy(t)
  init(root, ['--type=general'])
  appendFileSync(join(copy, 'templates/rules/common.md'), '\nTemplate revision\n')
  let before = snapshot(root)
  const target = '.ordo/rules/common.md'
  assert.ok(init(root, [], 3, join(copy, 'bin/ordo.mjs')).includes(target))
  assert.deepEqual(snapshot(root), before)
  appendFileSync(join(root, target), '\nProject edit\n')
  before = snapshot(root)
  assert.ok(init(root, [], 3).includes(target))
  assert.deepEqual(snapshot(root), before)
})

test('update accepts only --dry-run or standalone help and never bootstraps a project', t => {
  const root = temp(t)
  const before = snapshot(root)
  assert.match(run(root, [entry, 'update', '--help'], 0, process.execPath, '/usr/bin:/bin'), /ordo update.*--dry-run/)
  for (const args of [['--type', 'general'], ['--dry-run', '--dry-run'], ['--force'], ['--dry-run=true'],
    ['--help', '--dry-run'], ['.'], ['--']]) run(root, ['update', ...args], 2)
  for (const args of [['update'], ['update', '--dry-run']]) assert.match(run(root, args, 3), /ordo init/)
  assert.deepEqual(snapshot(root), before)
  mkdirSync(join(root, '.ordo'))
  writeFileSync(join(root, config), '{"schemaVersion":1,"projectType":"general"}')
  const partial = snapshot(root)
  run(root, ['update'], 3)
  assert.deepEqual(snapshot(root), partial)
})

test('update previews the same paths it upgrades and preserves project content across retries', t => {
  const root = temp(t)
  const copy = sourceCopy(t)
  const program = join(copy, 'bin/ordo.mjs')
  git(root, 'init', '--quiet', '--template=', '--initial-branch=main')
  init(root, ['--type=fullstack'])
  const rule = '.ordo/rules/common.md'
  const skill = '.agents/skills/ordo-acceptance-report/SKILL.md'
  const block = read(root, 'AGENTS.md').replaceAll('\n', '\r\n')
  const extra = '\r\n## 团队约定\n请保留  \r\n'
  const original = read(root, rule)
  git(root, 'add', rule)
  git(root, 'commit', '-qm', 'Before update')
  git(root, 'add', 'AGENTS.md')
  writeFileSync(join(root, rule), original + extra)
  writeFileSync(join(root, 'AGENTS.md'), '开头\n' + block + '结尾\r\n')
  chmodSync(join(root, 'AGENTS.md'), 0o640)
  const missing = '.ordo/rules/frontend.md'
  const missingSkill = '.agents/skills/openspec-propose/SKILL.md'
  const expectedSkill = read(root, missingSkill)
  rmSync(join(root, missing))
  rmSync(join(root, missingSkill))
  for (const path of ['.ordo/rules/team.md', '.agents/skills/team/SKILL.md', 'openspec/specs/team/spec.md',
    'openspec/changes/active/tasks.md', 'openspec/changes/archive/old/proposal.md']) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), '项目资料\n')
  }
  appendFileSync(join(root, 'openspec/config.yaml'), '\n# 本地配置\n')
  rmSync(join(root, 'openspec/specs/.gitkeep'))
  for (const path of ['agents/fullstack.md', 'rules/common.md', 'skills/ordo-acceptance-report/SKILL.md']) {
    appendFileSync(join(copy, 'templates', path), '新版规范\n')
  }
  const before = snapshot(root)
  init(root, [], 3, program)
  const preview = run(root, ['update', '--dry-run'], 0, program)
  assert.match(preview, /预览/)
  assert.deepEqual(snapshot(root), before)
  const result = run(root, ['update'], 0, program)
  const changed = ['AGENTS.md', rule, skill, missing, missingSkill]
  for (const path of changed) {
    assert.ok(preview.includes(path), path)
    assert.ok(result.includes(path), path)
  }
  assert.equal(read(root, rule), original + '新版规范\n' + extra)
  const end = '<!-- ordo:init:v1:end -->'
  assert.equal(read(root, 'AGENTS.md'), '开头\n' + block.replace(end, '新版规范\r\n' + end) + '结尾\r\n')
  assert.equal(lstatSync(join(root, 'AGENTS.md')).mode & 0o777, 0o640)
  assert.equal(read(root, skill), read(copy, 'templates/skills/ordo-acceptance-report/SKILL.md'))
  assert.equal(read(root, missing), read(copy, 'templates/rules/frontend.md'))
  assert.equal(read(root, missingSkill), expectedSkill)
  const after = snapshot(root)
  for (const [path, state] of before) {
    if (state.bytes && !changed.includes(path)) assert.deepEqual(after.get(path), state, path)
  }
  assert.ok(!after.has('openspec/specs/.gitkeep'))
  assert.equal(git(root, 'show', 'HEAD:' + rule), original.trim())
  assert.equal(git(root, 'show', ':AGENTS.md'), block.replaceAll('\r\n', '\n').trim())
  assert.match(run(root, ['update'], 0, program), /已是最新/)
  assert.deepEqual(snapshot(root), after)
})

test('update refuses to replace a file that its owner cannot write even in a writable directory', t => {
  const root = temp(t)
  const copy = sourceCopy(t)
  const program = join(copy, 'bin/ordo.mjs')
  init(root, ['--type=general'])
  const rule = '.ordo/rules/common.md'
  appendFileSync(join(copy, 'templates/rules/common.md'), '新版规范\n')
  rmSync(join(root, '.agents/skills/ordo-acceptance-report/SKILL.md'))
  // Group write permission does not grant the owner write access.
  chmodSync(join(root, rule), process.getuid?.() === 0 ? 0o444 : 0o464)
  const before = snapshot(root)
  for (const args of [['update', '--dry-run'], ['update']]) {
    const output = run(root, args, 3, program)
    assert.ok(output.includes(rule), output)
    assert.deepEqual(snapshot(root), before)
  }
})

test('update reports staging permission errors alongside file conflicts and planned additions', t => {
  const root = temp(t)
  init(root, ['--type=general'])
  const rule = '.ordo/rules/common.md'
  const skill = '.agents/skills/ordo-acceptance-report/SKILL.md'
  writeFileSync(join(root, rule), '项目改写')
  rmSync(join(root, skill))
  chmodSync(join(root, '.ordo'), 0o555)
  try {
    const before = snapshot(root)
    const output = run(root, ['update', '--dry-run'], 3)
    for (const path of [rule, skill]) assert.ok(output.includes(path), output)
    if (process.getuid?.() !== 0) assert.match(output, /EACCES.*\.ordo/)
    assert.deepEqual(snapshot(root), before)
  } finally {
    chmodSync(join(root, '.ordo'), 0o755)
  }
})

test('update blocks all writes on unknown edits, broken markers or links, including on preview', t => {
  const root = temp(t)
  init(root, ['--type=general'])
  const original = read(root, 'AGENTS.md')
  const rule = '.ordo/rules/common.md'
  const skill = '.agents/skills/ordo-acceptance-report/SKILL.md'
  rmSync(join(root, skill))
  writeFileSync(join(root, rule), '本地规则，不能覆盖')
  for (const content of [original + original, original.replace('Codex', 'CUSTOM'), '本地文件\n']) {
    writeFileSync(join(root, 'AGENTS.md'), content)
    const before = snapshot(root)
    for (const args of [['update', '--dry-run'], ['update']]) {
      const output = run(root, args, 3)
      for (const path of ['AGENTS.md', rule, skill]) assert.ok(output.includes(path), output)
      assert.deepEqual(snapshot(root), before)
    }
  }
  writeFileSync(join(root, 'AGENTS.md'), original)
  rmSync(join(root, rule))
  symlinkSync(join(root, 'AGENTS.md'), join(root, rule))
  assert.match(run(root, ['update'], 3), /链接/)
  assert.ok(!existsSync(join(root, skill)))
  assert.equal(read(root, 'AGENTS.md'), original)
})

test('A18 · an approved merge keeps a local path in user text only, and the next plan makes no writes', t => {
  const root = temp(t)
  const original = '原有说明 /Users/example/private/project\r\n'
  writeFileSync(join(root, 'AGENTS.md'), original)
  const command = ['-I', '-B', resolve('tests/host/pty.py'), JSON.stringify([['确认合并', 'y']]), entry, 'init', '--type=general']
  execFileSync('/usr/bin/python3', command, { cwd: root, timeout: 50000, stdio: ['ignore', 'pipe', 'pipe'] })
  const text = read(root, 'AGENTS.md')
  assert.ok(text.startsWith(original))
  assert.match(text.slice(original.length), /ordo:init:v1:start/)
  for (const path of snapshot(root, true).keys()) {
    const body = path === 'AGENTS.md' ? text.slice(original.length) : read(root, path)
    assert.ok(!body.includes('/Users/'), path)
  }
  const before = snapshot(root)
  init(root)
  assert.deepEqual(snapshot(root), before)
})

test('A18 · init calls the real Codex executable only for its version', t => {
  const root = temp(t)
  const bin = temp(t)
  const codex = execFileSync('/usr/bin/which', ['codex'], { encoding: 'utf8' }).trim()
  const script = `#!/bin/sh
echo "$@" >> "${bin}/calls"
[ "$#" = 1 ] && [ "$1" = --version ] || exit 99
exec "${codex}" "$@"
`
  writeFileSync(join(bin, 'codex'), script, { mode: 0o755 })
  init(root, ['--type=general'], 0, entry, bin + ':' + process.env.PATH)
  assert.equal(read(bin, 'calls'), '--version\n')
})

for (const fault of ['missing directory', 'changed root']) {
  test(`A18 · readback reports unverified files on ${fault}`, t => {
    const root = temp(t)
    const bin = temp(t)
    const openspec = execFileSync('/usr/bin/which', ['openspec'], { encoding: 'utf8' }).trim()
    const wrongRoot = JSON.stringify({ root: { path: bin, source: 'nearest' }, changes: [], status: [] })
    const faultAction = fault === 'missing directory'
      ? '/bin/mv openspec/specs openspec/displaced || exit 2'
      : `echo '${wrongRoot}'; exit 0`
    const script = `#!/bin/sh
if [ "$1" = list ] && [ "$PWD" = "${root}" ] && [ -f AGENTS.md ]; then
  ${faultAction}
fi
exec "${openspec}" "$@"
`
    writeFileSync(join(bin, 'openspec'), script, { mode: 0o755 })
    const result = init(root, ['--type=general'], 1, entry, bin + ':' + process.env.PATH)
    assert.match(result, /未核实/)
    assert.ok(existsSync(join(root, 'AGENTS.md')))
    if (fault === 'missing directory') assert.ok(existsSync(join(root, 'openspec/displaced')))
    else assert.ok(result.includes(bin), result)
  })
}

test('phase rules upgrade together, preserving custom files and diagnosing a conflicting rule', t => {
  const root = temp(t)
  init(root, ['--type', 'general'])
  const phase = '.ordo/rules/openspec.md'
  const other = '.ordo/rules/delivery.md'
  const custom = '团队自己的规则\n'
  writeFileSync(join(root, phase), custom)
  rmSync(join(root, other), { force: true })
  const before = snapshot(root)
  assert.match(init(root, [], 3), /openspec\.md.*Ordo 模板/)
  for (const args of [['update', '--dry-run'], ['update']]) {
    assert.ok(run(root, args, 3).includes(phase))
    assert.deepEqual(snapshot(root), before)
  }
  rmSync(join(root, phase))
  const missing = snapshot(root)
  const preview = run(root, ['update', '--dry-run'])
  for (const path of [phase, other]) assert.ok(preview.includes(path), path)
  assert.deepEqual(snapshot(root), missing)
  run(root, ['update'])
  for (const path of [phase, other]) assert.equal(read(root, path), read('templates', path.replace(/^\.ordo\//, '')))
  const after = snapshot(root)
  run(root, ['update'])
  assert.deepEqual(snapshot(root), after)
})

test('check only accepts standalone help, never bootstraps a project or takes a path', t => {
  const root = temp(t)
  const before = snapshot(root)
  assert.match(run(root, [entry, 'check', '--help'], 0, process.execPath, '/usr/bin:/bin'), /只读.*规格/)
  for (const args of [['--type', 'general'], ['--dry-run'], ['--help', '.'], ['.']]) run(root, ['check', ...args], 2)
  assert.match(run(root, ['check'], 3), /ordo init/)
  assert.deepEqual(snapshot(root), before)
})

test('check verifies live project references, allowed customizations and drift without writes', t => {
  const root = temp(t)
  git(root, 'init', '--quiet', '--template=', '--initial-branch=main')
  init(root, ['--type=fullstack'])
  git(root, 'add', 'AGENTS.md')
  const local = '.ordo/rules/本地.md'
  const common = '.ordo/rules/common.md'
  appendFileSync(join(root, 'AGENTS.md'), '团队使用 ~/.agents/skills/personal/SKILL.md\n')
  appendFileSync(join(root, common), '\n[约定](./' + local + ')\n')
  writeFileSync(join(root, local), 'local\n')
  const clean = snapshot(root)
  const result = run(root, ['check'])
  assert.match(result, /fullstack/)
  assert.match(result, /规格与活动变更 0 项/)
  assert.match(result, /归档任务 0 项/)
  assert.match(result, /检查通过/)
  assert.deepEqual(snapshot(root), clean)

  writeFileSync(join(root, local), ' \n')
  const broken = snapshot(root)
  const reference = run(root, ['check'], 3)
  assert.ok(reference.includes(local) && reference.includes(common), reference)
  assert.deepEqual(snapshot(root), broken)

  const missing = '.ordo/rules/delivery.md'
  rmSync(join(root, missing))
  const incomplete = snapshot(root)
  assert.ok(run(root, ['update', '--dry-run']).includes(missing))
  const failure = run(root, ['check'], 3)
  assert.ok(failure.includes(missing) && failure.includes('ordo update --dry-run'), failure)
  assert.match(failure, /AGENTS\.md.*引用.*delivery\.md/)
  assert.deepEqual(snapshot(root), incomplete)
  writeFileSync(join(root, missing), 'custom\n')
  const conflict = snapshot(root)
  assert.match(run(root, ['check'], 3), /冲突.*delivery\.md/)
  assert.deepEqual(snapshot(root), conflict)
})

test('check catches archive conflicts even when a strict OpenSpec validation exits successfully', t => {
  const root = temp(t)
  init(root, ['--type=general'])
  const spec = 'openspec/specs/feature/spec.md'
  const delta = 'openspec/changes/conflict/specs/feature/spec.md'
  const tasks = 'openspec/changes/archive/2020-01-01-pending/tasks.md'
  for (const path of [spec, delta, tasks]) mkdirSync(dirname(join(root, path)), { recursive: true })
  const requirement = '### Requirement: Visible value\nThe system SHALL display a value.\n\n' +
    '#### Scenario: Read\n- **WHEN** requested\n- **THEN** show the value\n'
  writeFileSync(join(root, spec), '# Feature\n\n## Purpose\n\n' +
    'Describe the expected value when a caller requests this feature.\n\n## Requirements\n\n' + requirement)
  writeFileSync(join(root, delta), '## ADDED Requirements\n\n' + requirement.replace('a value', 'a different value'))
  writeFileSync(join(root, tasks), '- [x] checked\n')
  const before = snapshot(root)
  const info = run(root, ['check'], 3)
  assert.match(info, /conflict.*Archive would refuse this delta/)
  assert.match(info, /归档任务 1 项/)
  assert.deepEqual(snapshot(root), before)
  writeFileSync(join(root, delta), 'No requirements yet.\n')
  writeFileSync(join(root, tasks), '- [ ] incomplete\n')
  const failed = snapshot(root)
  const invalid = run(root, ['check'], 3)
  assert.match(invalid, /conflict.*delta/i)
  assert.match(invalid, /2020-01-01-pending.*incomplete/i)
  assert.deepEqual(snapshot(root), failed)
})

test('check reports missing workflow flags and rejects unverifiable validation output', t => {
  const root = temp(t)
  const bin = temp(t)
  init(root, ['--type', 'general'])
  const openspec = execFileSync('/usr/bin/which', ['openspec'], { encoding: 'utf8' }).trim()
  const before = snapshot(root)
  const report = {
    root: { path: root, source: 'nearest' },
    items: [{ type: 'spec', id: 'feature', valid: true, issues: [] }],
    summary: { totals: { items: 1, passed: 1, failed: 0 } },
  }
  for (const [condition, output, expected] of [
    ['validate --all', JSON.stringify({
      ...report,
      items: [{ ...report.items[0], valid: false, issues: [{ level: 'ERROR', message: 'missing scenario' }] }],
      summary: { totals: { items: 1, passed: 0, failed: 1 } },
    }), /feature.*missing scenario/],
    ['archive --help', '--yes', /--skip-specs/],
    ['validate --all', 'not JSON', /validate --all/],
    ['validate --archived', '{"items":[]}', /validate --archived/],
    ['validate --archived', JSON.stringify(report), /validate --archived/],
    ['validate --all', JSON.stringify({ ...report, status: [{ severity: 'error' }] }), /validate --all/],
    ['validate --all', JSON.stringify({ ...report, items: [
      { ...report.items[0], issues: [{ level: 'UNKNOWN', message: 'unexpected issue' }] },
    ] }), /validate --all/],
  ] as const) {
    const body = '#!/bin/sh\nif [ "$1 $2" = "' + condition + '" ]; then echo \'' + output + '\'; exit 0; fi\n'
    writeFileSync(join(bin, 'openspec'), body + 'exec "' + openspec + '" "$@"\n', { mode: 0o755 })
    assert.match(run(root, ['check'], 3, entry, bin + ':' + process.env.PATH), expected)
    assert.deepEqual(snapshot(root), before)
  }
})
