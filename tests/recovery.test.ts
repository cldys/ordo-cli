import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  appendFileSync, cpSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

function fixture(t: TestContext) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'ordo-fault-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const path = (name: string) => join(root, name)
  const put = (name: string, text: string) => writeFileSync(path(name), text)
  const read = (name: string) => readFileSync(path(name), 'utf8')
  const stages = () => readdirSync(path('.ordo')).filter(f => f.startsWith('.init-'))
  function run(kind = '', file = '', status: number | null = 0, { merge = false, update = '' } = {}) {
    const entry = update || resolve('bin/ordo.mjs')
    const args = update ? ['update'] : ['init', '--type', 'general']
    const env = { ...process.env, TERM: 'xterm', FAULT_KIND: kind, FAULT_FILE: file,
      NODE_OPTIONS: '--import=' + pathToFileURL(resolve('tests/host/fault.mjs')).href }
    const driver = [ '-I', '-B', resolve('tests/host/pty.py'), JSON.stringify([['确认合并', 'y']]), entry ]
    const result = spawnSync(merge ? '/usr/bin/python3' : entry,
      [...(merge ? driver : []), ...args], { cwd: root, encoding: 'utf8', env, timeout: 50000 })
    assert.ifError(result.error)
    const text = result.stdout + result.stderr
    assert.equal(result.status, status, text)
    if (status === null) assert.equal(result.signal, 'SIGKILL')
    if (status === 1) assert.match(text, /已写入[\s\S]*未核实/)
    return text
  }
  function tree() {
    return readdirSync(root, { recursive: true, withFileTypes: true })
      .filter(f => f.isFile() && !f.parentPath.includes('/.init-'))
      .map(f => [join(f.parentPath, f.name).slice(root.length), readFileSync(join(f.parentPath, f.name), 'utf8')]).sort()
  }
  return { run, stages, put, read, tree, path }
}

test('A17 all publication phases retry to the same tree, without a new approval for identical content', t => {
  const clean = fixture(t)
  clean.run()
  for (const file of ['.ordo/config.json', '.ordo/rules/common.md', '.agents/skills/ordo-acceptance-report/SKILL.md',
    'openspec/config.yaml', 'openspec/specs/.gitkeep', '.agents/skills/openspec/SKILL.md', 'AGENTS.md']) {
    const f = fixture(t)
    f.run('failure', file, 1)
    assert.deepEqual(f.stages(), [])
    f.run()
    assert.deepEqual(f.tree(), clean.tree(), file)
  }
})
test('A17 failed stage writes clean up the private file only', t => {
  const f = fixture(t)
  f.run('short', '', 1)
  assert.deepEqual(f.stages(), [])
  f.run()
})
test('A17 interrupt stops at a publication boundary, retry detects manual changes first', t => {
  const f = fixture(t)
  f.run('interrupt', '.ordo/rules/common.md', 130)
  assert.deepEqual(f.stages(), [])
  f.put('.ordo/rules/common.md', '手写规则')
  const before = f.tree()
  assert.match(f.run('', '', 3), /common\.md/)
  assert.deepEqual(f.tree(), before)
})
for (const kind of ['stop', 'linked']) {
  test('A17 SIGKILL ' + kind + ' preserves old staging area and allows repeatable recovery', t => {
    const f = fixture(t)
    f.run(kind, '.ordo/rules/common.md', null)
    const old = f.stages()
    assert.equal(old.length, 1)
    assert.match(f.run(), /旧暂存区/)
    assert.deepEqual(f.stages(), old)
    const clean = fixture(t)
    clean.run()
    assert.deepEqual(f.tree(), clean.tree())
  })
}
for (const kind of ['failure', 'edit']) {
  test('A16/A17 merge ' + kind + ' keeps original or concurrent edit, then appends once', t => {
    const f = fixture(t)
    f.put('AGENTS.md', '原文')
    f.run(kind, 'AGENTS.md', 1, { merge: true })
    assert.equal(f.read('AGENTS.md'), kind === 'edit' ? '外部修改' : '原文')
    assert.deepEqual(f.stages(), [])
    f.run('', '', 0, { merge: true })
    f.run()
    assert.equal(f.read('AGENTS.md').split('ordo:init:v1:start').length, 2)
  })
}

for (const kind of ['failure', 'edit', 'interrupt']) {
  test(`update · ${kind} during a replacement preserves the latest original and permits retry`, t => {
    const f = fixture(t)
    f.run()
    const original = f.read('AGENTS.md')
    const tool = fixture(t)
    for (const dir of ['bin', 'src', 'templates', 'package.json']) {
      cpSync(resolve(dir), tool.path(dir), { recursive: true })
    }
    symlinkSync(resolve('node_modules'), tool.path('node_modules'))
    appendFileSync(tool.path('templates/rules/common.md'), '\nUpdated rule\n')
    appendFileSync(tool.path('templates/agents/common.md'), '\nUpdated instructions\n')
    const update = tool.path('bin/ordo.mjs')
    const rule = '.ordo/rules/common.md'
    const interrupted = kind === 'interrupt'
    assert.match(f.run(kind, interrupted ? rule : 'AGENTS.md', interrupted ? 130 : 1, { update }), /ordo update/)
    assert.equal(f.read(rule), tool.read('templates/rules/common.md'))
    const published = statSync(f.path(rule), { bigint: true }).mtimeNs
    assert.equal(f.read('AGENTS.md'), kind === 'edit' ? '外部修改' : original)
    assert.deepEqual(f.stages(), [])
    if (kind === 'edit') f.put('AGENTS.md', '外部修改\n' + original)
    f.run('', '', 0, { update })
    assert.equal(statSync(f.path(rule), { bigint: true }).mtimeNs, published)
    assert.match(f.read('AGENTS.md'), /Updated instructions/)
    if (kind === 'edit') assert.ok(f.read('AGENTS.md').startsWith('外部修改\n'))
  })
}
