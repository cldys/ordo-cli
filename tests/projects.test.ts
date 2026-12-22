import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  appendFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync,
  readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { parse } from 'yaml'

const entry = resolve('bin/ordo.mjs')
const config = '.ordo/config.json'
const rules = {
  general: ['common'],
  frontend: ['common', 'frontend'],
  backend: ['common', 'backend'],
  fullstack: ['common', 'frontend', 'backend', 'fullstack'],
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
  const invocation = ['init', ...args]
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
    for (const name of skills) {
      const path = `.agents/skills/${name}/SKILL.md`
      assert.ok(block.includes(path), path)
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
    assert.deepEqual(readdirSync(join(root, '.ordo/rules')).sort(), ['common.md', type + '.md'].sort())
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

test('A15 · local template drift and edited generated files are both conflicts', t => {
  const root = temp(t)
  const copy = temp(t)
  init(root, ['--type=general'])
  for (const path of ['bin', 'src', 'templates', 'package.json']) cpSync(resolve(path), join(copy, path), { recursive: true })
  symlinkSync(resolve('node_modules'), join(copy, 'node_modules'))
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
