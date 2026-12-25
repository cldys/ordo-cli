import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync, readFileSync, cpSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const entry = resolve('bin/ordo.mjs')
function temporary(t: { after(fn: () => void): void }) {
  const dir = mkdtempSync(join(tmpdir(), 'ordo 项目测试 '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
function run(cwd: string, args: string[], code = 0, exe = entry, env = process.env) {
  const result = spawnSync(exe, args, { cwd, env, encoding: 'utf8', timeout: 45000 })
  assert.ifError(result.error)
  assert.equal(result.status, code, JSON.stringify({args, ...result}))
  return result.stdout + result.stderr
}
test('A02/A03 help bypasses tool checks and invalid noninteractive invocations never write', t => {
  const cwd = temporary(t)
  const env = { ...process.env, PATH: '/usr/bin:/bin' }
  assert.match(run(cwd, [entry,'init','--help'], 0, process.execPath, env), /--type/)
  for (const args of [[], ['--type','BACKEND'],['--type','unknown'],['--type='],['--type'],
    ['--type','backend','--type','backend'],['--force'],['other'],['--help','--type','frontend']])
    run(cwd, ['init',...args], 2)
  run(cwd, ['other'], 2)
  assert.deepEqual(readdirSync(cwd), [])
})
test('A01 absolute path, local link and template changes in a disposable source copy', t => {
  const root = temporary(t)
  const copy = join(root,'源码')
  mkdirSync(copy)
  for (const path of ['bin','src','templates','package.json']) cpSync(resolve(path), join(copy,path), {recursive:true})
  symlinkSync(resolve('node_modules'),join(copy,'node_modules'))
  const link = join(root, 'ordo')
  symlinkSync(join(copy,'bin/ordo.mjs'),link)
  const first=join(root,'one'), second=join(root,'two')
  mkdirSync(first); mkdirSync(second)
  run(first, ['init','--type','backend'])
  writeFileSync(join(copy,'templates/rules/common.md'),'\nTEST-LOCAL\n',{flag:'a'})
  run(second, ['init','--type=frontend'], 0, link)
  assert.doesNotMatch(readFileSync(join(first,'.ordo/rules/common.md'),'utf8'), /TEST-LOCAL/)
  assert.match(readFileSync(join(second,'.ordo/rules/common.md'),'utf8'), /TEST-LOCAL/)
  assert.deepEqual(readdirSync(join(second,'.ordo/rules')).sort(),['common.md','delivery.md','frontend.md','openspec.md'])
})

test('A01 the local bin directory exposes ordo without replacing any installed command', t => {
  const cwd = temporary(t)
  const local = resolve('bin/ordo')
  assert.equal(run(cwd, ['init', '--help'], 0, local).includes('ordo init'), true)
  assert.deepEqual(readdirSync(cwd), [])
})

test('A01 the macOS launcher uses Homebrew Node 24 through a global symlink even with a different shell runtime', t => {
  const bin = temporary(t)
  const project = temporary(t)
  symlinkSync(resolve('bin/ordo'), join(bin, 'ordo'))
  writeFileSync(join(bin, 'node'), '#!/bin/sh\nexit 26\n', { mode: 0o755 })
  const env = { ...process.env, PATH: bin + ':' + process.env.PATH }
  const result = run(project, ['init', '--type', 'general'], 0, 'ordo', env)
  assert.match(result, /初始化完成/)
  assert.equal(JSON.parse(readFileSync(join(project, '.ordo/config.json'), 'utf8')).projectType, 'general')
  assert.equal(spawnSync('node', ['--version'], { env }).status, 26)
})

test('A11–A13/A16 independent CLI conflicts are reported together, and no candidate is published', t => {
  const root = temporary(t)
  const paths = [
    ['AGENTS.md', '<!-- ordo:init:v1:start -->'],
    ['.agents/skills/openspec/references/project-config.md', 'user-edited'],
    ['.agents/skills/openspec/notes.txt', 'user-file'],
    ['.agents/skills/vendor/old/SKILL.md', '---\nname: openspec-propose\ndescription: old\n---\n'],
    ['.ordo/rules/common.md', 'custom rules'],
  ]
  for (const [path, content] of paths) {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  const before = readdirSync(root, { recursive: true }).sort()
  const result = run(root, ['init', '--type', 'backend'], 3)
  for (const [path, content] of paths) {
    assert.ok(result.includes(path), result)
    assert.equal(readFileSync(join(root, path), 'utf8'), content)
  }
  assert.deepEqual(readdirSync(root, { recursive: true }).sort(), before)
})

test('A12 invalid or ambiguous OpenSpec configuration stops before creating any project files', t => {
  for (const data of ['schema: spec-driven\nskillsScope: global', 'schema: spec-driven\nstore: outside',
    'schema: spec-driven\nschema: spec-driven', 'schema: [', 'schema: custom']) {
    const root = temporary(t)
    const name = join(root, 'openspec/config.yml')
    mkdirSync(join(root, 'openspec'))
    writeFileSync(name, data)
    const before = readdirSync(root, { recursive: true }).sort()
    assert.match(run(root, ['init', '--type', 'frontend'], 3), /config.yml/)
    assert.deepEqual(readdirSync(root, { recursive: true }).sort(), before)
    assert.equal(readFileSync(name, 'utf8'), data)
  }
})
