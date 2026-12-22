import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  cpSync, existsSync, globSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { stripVTControlCharacters } from 'node:util'

const entry = join(import.meta.dirname, '../bin/ordo.mjs')
const driver = join(import.meta.dirname, 'host/pty.py')
const menu = '选择项目类型'
const confirm = '确认合并'
type Step = [string, string]

function snapshot(root: string) {
  return readdirSync(root, { recursive: true, encoding: 'utf8' }).sort().map(path => {
    const file = join(root, path)
    const stat = lstatSync(file, { bigint: true })
    const data = stat.isFile() ? readFileSync(file) : stat.isSymbolicLink() ? readlinkSync(file) : null
    return [path, stat.mode, stat.mtimeNs, data]
  })
}

function setup(t: TestContext) {
  const base = mkdtempSync(join(realpathSync(tmpdir()), 'ordo-pty-'))
  const home = join(base, 'home')
  let homeFiles: ReturnType<typeof snapshot> | undefined
  t.after(() => {
    try {
      if (homeFiles) assert.deepEqual(snapshot(home), homeFiles)
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })
  const source = process.env.CODEX_HOME || join(homedir(), '.codex')
  const cache = 'plugins/cache/*/superpowers'
  const plugins = globSync(cache, { cwd: source })
  assert.ok(plugins.length, '需要本机 Superpowers 缓存')
  for (const plugin of plugins) {
    cpSync(join(source, plugin), join(home, '.codex', plugin), { recursive: true })
  }
  const env = {
    PATH: process.env.PATH, TERM: 'xterm', LANG: 'en_US.UTF-8', HOME: home, TMPDIR: base,
    CODEX_HOME: join(home, '.codex'), OPENSPEC_TELEMETRY: '0',
  }
  const cwd = join(base, '测试 目录')
  mkdirSync(cwd)
  homeFiles = snapshot(home)
  function put(file: string, text: string) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    writeFileSync(join(cwd, file), text)
  }
  function run(args: string[], steps: Step[] | null, code: number) {
    const command = steps === null ? entry : '/usr/bin/python3'
    const prefix = steps === null ? [] : ['-I', '-B', driver, JSON.stringify(steps), entry]
    const result = spawnSync(command, [...prefix, 'init', ...args], {
      cwd, env, encoding: 'utf8', timeout: 50000, stdio: ['ignore', 'pipe', 'pipe'],
    })
    assert.ifError(result.error)
    const output = stripVTControlCharacters(result.stdout + result.stderr).replaceAll('\r', '')
    assert.equal(result.status, code, JSON.stringify({ args, steps }) + '\n' + output)
    if (!steps?.some(([prompt]) => prompt === menu)) assert.ok(!output.includes(menu), output)
    return output
  }
  const read = (file: string) => readFileSync(join(cwd, file), 'utf8')
  const type = () => JSON.parse(read('.ordo/config.json')).projectType
  return { base, cwd, run, put, read, type }
}

test('A02/A04 · help, Escape and Ctrl+C at the menu leave the target untouched', t => {
  const { cwd, run } = setup(t)
  const before = snapshot(cwd)
  assert.match(run(['--help'], [], 0), /--type/)
  for (const [keys, code] of [['\x1b', 3], ['\x03', 130]] as const) {
    const output = run([], [[menu, keys]], code)
    assert.match(output, code === 130 ? /已中断/ : /已取消/)
    assert.ok(output.includes(cwd), output)
    assert.match(output, /通用[\s\S]*前端[\s\S]*后端[\s\S]*全栈/)
    assert.deepEqual(snapshot(cwd), before)
  }
})

test('A02/A04 · explicit and stored types bypass selection, conflicting type preserves all files', t => {
  const { cwd, run, type } = setup(t)
  run(['--type', 'backend'], [], 0)
  assert.equal(type(), 'backend')
  const before = snapshot(cwd)
  for (const args of [[], ['--type=backend'], ['--type=fullstack']]) {
    const conflict = args[0] === '--type=fullstack'
    const output = run(args, [], conflict ? 3 : 0)
    assert.match(output, conflict ? /backend.*fullstack/ : /已就绪.*未改动文件/)
    assert.deepEqual(snapshot(cwd), before)
  }
})

test('A03/A11 · a noninteractive project can only merge user instructions with later consent', t => {
  const { cwd, run, put, read } = setup(t)
  run(['--type', 'general'], null, 0)
  const original = '项目已有中文说明。\n'
  put('AGENTS.md', original)
  const before = snapshot(cwd)
  assert.match(run([], null, 3), /AGENTS\.md/)
  assert.deepEqual(snapshot(cwd), before)
  run([], [[confirm, 'y']], 0)
  const merged = read('AGENTS.md')
  assert.ok(merged.startsWith(original))
  put('AGENTS.md', merged + '用户补充。\n')
  const after = snapshot(cwd)
  run([], [], 0)
  assert.deepEqual(snapshot(cwd), after)
})

function manifest(...dependencies: string[]) {
  return JSON.stringify({
    dependencies: Object.fromEntries(dependencies.map(dep => [dep, '1'])),
    scripts: { install: 'touch install-ran', test: 'touch test-ran' },
  })
}

for (const [name, contents, expected] of [
  ['empty', '', 'general'],
  ['React', manifest('react'), 'frontend'],
  ['Fastify', manifest('fastify'), 'backend'],
  ['both', manifest('react', 'fastify'), 'fullstack'],
  ['Next', manifest('next'), 'general'],
  ['Go', 'module local/example', 'general'],
  ['damaged', '{"dependencies":{"react":"19"}', 'general'],
  ['link', manifest('react'), 'general'],
  ['override', manifest('react'), 'backend'],
] as const) {
  test(`A02/A05 · ${name} selects ${expected} in a real terminal`, t => {
    const { base, cwd, run, put, type } = setup(t)
    if (name === 'link') {
      writeFileSync(join(base, 'external.json'), contents)
      symlinkSync(join(base, 'external.json'), join(cwd, 'package.json'))
    } else if (contents) put(name === 'Go' ? 'go.mod' : 'package.json', contents)
    const keys = name === 'override' ? '\x1b[B\r' : '\r'
    const output = run([], [[menu, keys]], 0)
    assert.equal(type(), expected, output)
    assert.match(output, new RegExp('类型 +[^ ]+ ' + expected))
    assert.match(output, /初始化完成/)
    assert.equal(existsSync(join(cwd, 'install-ran')), false)
    assert.equal(existsSync(join(cwd, 'test-ran')), false)
  })
}

test('A03/A04/A11/A12 · one merge preview, closed stdin, refusal, cancel, interrupt and acceptance', t => {
  const { cwd, run, put, read, type } = setup(t)
  const agents = '原有说明\r\n未换行'
  const config = 'schema: spec-driven\ncontext: |\n  English\n# keep'
  put('AGENTS.md', agents)
  put('openspec/config.yml', config)
  const args = ['--type=frontend']
  const before = snapshot(cwd)
  const closed = run(args, null, 3)
  assert.match(closed, /AGENTS\.md/)
  assert.match(closed, /openspec\/config\.yml/)
  assert.deepEqual(snapshot(cwd), before)
  for (const [keys, code] of [['n', 3], ['\r', 3], ['\x1b', 3], ['\x03', 130]] as const) {
    const output = run(args, [[confirm, keys]], code)
    assert.match(output, code === 130 ? /已中断/ : /已取消/)
    assert.deepEqual(snapshot(cwd), before)
  }
  const output = run(args, [[confirm, 'y']], 0)
  const preview = output.slice(0, output.indexOf(confirm))
  assert.match(preview, /AGENTS\.md/)
  assert.match(preview, /ordo:init:v1:start/)
  assert.match(preview, /openspec\/config\.yml/)
  assert.match(preview, /skillsScope: project/)
  assert.equal(type(), 'frontend')
  assert.ok(read('AGENTS.md').startsWith(agents))
  assert.equal(read('AGENTS.md').match(/ordo:init:v1:start/g)?.length, 1)
  assert.equal(read('openspec/config.yml'), config + '\nskillsScope: project\n')
  assert.equal(existsSync(join(cwd, 'openspec/config.yaml')), false)
  const after = snapshot(cwd)
  assert.ok(!run([], [], 0).includes(confirm))
  assert.deepEqual(snapshot(cwd), after)
})

test('A12 · adding a missing config to an existing store requires consent and preserves its records', t => {
  const { cwd, run, put, read } = setup(t)
  const files = [
    'openspec/specs/test/spec.md',
    'openspec/changes/add-test/proposal.md',
    'openspec/changes/archive/2026-01-01-old/tasks.md',
  ]
  for (const file of files) put(file, '# ' + file + '\n')
  const before = snapshot(cwd)
  run([], [[menu, '\r'], [confirm, 'n']], 3)
  assert.deepEqual(snapshot(cwd), before)
  const output = run([], [[menu, '\r'], [confirm, 'y']], 0)
  assert.match(output.slice(0, output.indexOf(confirm)), /openspec\/config\.yaml/)
  assert.match(read('openspec/config.yaml'), /skillsScope: project/)
  for (const file of files) assert.equal(read(file), '# ' + file + '\n')
})
