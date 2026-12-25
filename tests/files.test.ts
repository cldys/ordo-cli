import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, realpath, readdir, mkdir, readFile, writeFile, symlink, link, stat, chmod, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { inspect } from '../src/init/inspect.ts'
import { plan } from '../src/init/plan.ts'
import { apply } from '../src/init/apply.ts'
import { types } from '../src/profiles.ts'
import { render } from '../src/templates.ts'

const block = '<!-- ordo:init:v1:start -->\n规则\n<!-- ordo:init:v1:end -->\n'
const candidates = new Map(Object.entries({
  'AGENTS.md':block,
  '.ordo/rules/common.md':'shared',
  '.agents/skills/ordo-acceptance-report/SKILL.md':'---\nname: ordo-acceptance-report\n---\nreport',
  'openspec/config.yaml':'schema: spec-driven\nskillsScope: project\n',
  'openspec/specs/.gitkeep':'',
  '.agents/skills/openspec/SKILL.md':'---\nname: openspec\n---\nbody',
  '.agents/skills/openspec/help.md':'help',
}).map(([k,v])=>[k, Buffer.from(v)]))
async function setup(t: TestContext) {
  const root = await realpath(await mkdtemp(join(tmpdir(),'ordo-test-')))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const path=(name:string)=>join(root,name)
  const put=async(name:string,value:string|Buffer)=>{
    await mkdir(dirname(path(name)),{recursive:true})
    await writeFile(path(name),value)
  }
  const read=(name:string)=>readFile(path(name),'utf8')
  const prepare=async()=>plan(await inspect(root),'general',candidates,false)
  return {root, path,put,read,prepare}
}
test('update recognizes every current profile as a safe baseline for the next release', async t => {
  for (const type of types) {
    const { root, read } = await setup(t)
    const files = await render(type)
    files.set('openspec/config.yaml', candidates.get('openspec/config.yaml')!)
    await apply(await plan(await inspect(root), type, files, false))
    const newer = new Map(files)
    for (const [path, bytes] of files) {
      if (path.startsWith('openspec/')) continue
      const text = path === 'AGENTS.md'
        ? bytes.toString().replace('<!-- ordo:init:v1:end -->', 'new\n<!-- ordo:init:v1:end -->')
        : bytes.toString() + 'new\n'
      newer.set(path, Buffer.from(text))
    }
    await apply(await plan(await inspect(root), type, newer, true, 'update'))
    for (const [path, bytes] of newer) assert.equal(await read(path), bytes.toString(), type + ' ' + path)
  }
})

test('update distinguishes a removed official section from an appended project rule', async t => {
  const { root, read, put } = await setup(t)
  const files = await render('general')
  files.set('openspec/config.yaml', candidates.get('openspec/config.yaml')!)
  await apply(await plan(await inspect(root), 'general', files, false))
  const path = '.ordo/rules/common.md'
  const prior = await read(path)
  const shorter = prior.slice(0, prior.lastIndexOf('\n## '))
  const extra = '\n项目专用规则\r\n'
  await put(path, prior.replaceAll('\n', '\r\n') + extra)
  files.set(path, Buffer.from(shorter))
  await apply(await plan(await inspect(root), 'general', files, true, 'update'))
  assert.equal(await read(path), shorter.replaceAll('\n', '\r\n') + extra)
})

test('A11 keeps UTF-8, original bytes, permissions, CRLF and user edits outside markers', async t=>{
  for(const original of ['原有说明','保留\r\n','用户路径 /Users/example\n']){
    const {put,path,prepare,read}=await setup(t)
    await put('AGENTS.md',original)
    await chmod(path('AGENTS.md'),0o640)
    const p=await prepare()
    assert.equal(p.actions.filter(a=>a.kind==='merge').length,1)
    await apply(p)
    const content=await read('AGENTS.md')
    assert.ok(content.startsWith(original))
    assert.ok(content.endsWith(original.includes('\r')?block.replaceAll('\n','\r\n'):block))
    assert.equal((await stat(path('AGENTS.md'))).mode & 0o777,0o640)
    await put('AGENTS.md',content+'手写补充\n')
    assert.ok((await prepare()).actions.every(a=>a.kind==='skip'))
  }
})
test('A11 rejects damaged or shadowed instructions without a write', async t=>{
  const {put,prepare,root}=await setup(t)
  for(const v of [block+block,block.split('\n')[0],block.replace('规则','已改'),Buffer.from([0xff]),'\0']){
    await put('AGENTS.md',v)
    await assert.rejects(prepare,/AGENTS/)
    assert.deepEqual(await readdir(root),['AGENTS.md'])
  }
  await put('AGENTS.md',block)
  await put('AGENTS.override.md','other')
  await assert.rejects(prepare,/override/)
})
test('A12 append scope once to existing yml, keep original bytes and refuse ambiguous YAML',async t=>{
  const {put,read,path,prepare}=await setup(t)
  const name='openspec/config.yml'
  const original='schema: spec-driven\ncontext: |\n  English\n# keep'
  for(const bad of ['skillsScope: global','store: unknown','schema: custom','schema: [','schema: a\nschema: b','schema: spec-driven\n...']){
    await put(name,bad)
    await assert.rejects(prepare)
  }
  await put(name,original)
  await put('openspec/config.yaml',original)
  await assert.rejects(prepare)
  await unlink(path('openspec/config.yaml'))
  await put('AGENTS.md','说明')
  const p=await prepare()
  assert.equal(p.actions.filter(a=>a.kind==='merge').length,2)
  await apply(p)
  assert.equal(await read(name),original+'\nskillsScope: project\n')
  assert.ok((await prepare()).actions.every(a=>a.kind==='skip'))
})
test('A13 extras, changed attachments, duplicate skill names and edited rules never overwrite',async t=>{
  for(const [name,v] of [
    ['.agents/skills/openspec/other.md','x'],['.agents/skills/openspec/help.md','y'],
    ['.agents/skills/other/SKILL.md','---\nname: openspec\n---\n'],
    ['.ordo/rules/common.md','𠮷'],
  ]){
    const {put,read,prepare}=await setup(t)
    await put(name,v)
    await assert.rejects(prepare)
    assert.equal(await read(name),v)
  }
})
test('A14 parent workspace markers block nested initialization',async t=>{
  for(const marker of ['.git','.ordo','openspec']){
    const {path}=await setup(t)
    await mkdir(path(marker))
    await mkdir(path('app'))
    await assert.rejects(inspect(path('app')),/上级/)
  }
})
test('A15 configuration validation and only replace absent files',async t=>{
  const {path,put,prepare,read}=await setup(t)
  const name='.ordo/config.json'
  for(const bad of ['{','{}','{"schemaVersion":1,"projectType":"general","projectType":"backend"}','{"schemaVersion":1,"projectType":"general","x":0}','{"schemaVersion":2,"projectType":"general"}']){
    await put(name,bad)
    await assert.rejects(prepare)
    assert.equal(await read(name),bad)
  }
  await unlink(path(name))
  await apply(await prepare())
  for(const item of ['.ordo/rules/common.md','.agents/skills/openspec/help.md']){
    await unlink(path(item))
    const p=await prepare()
    assert.deepEqual(p.actions.filter(a=>a.kind!=='skip').map(a=>a.path),[item])
    await apply(p)
  }
})
test('A16 reject alias, link, unreadable data, file/dir substitutions, changed merge',async t=>{
  for(const kind of ['alias','nested','hardlink','unreadable','file','directory','unicode','agents-link']){
    const {path,put,prepare}=await setup(t)
    await put('external','external')
    if(kind==='alias') await put('agents.md','bad')
    if(kind==='unicode') await put('ＡＧＥＮＴＳ.md','bad')
    if(kind==='hardlink') await link(path('external'),path('AGENTS.md'))
    if(kind==='unreadable'){ await put('AGENTS.md','x'); await chmod(path('AGENTS.md'),0) }
    if(kind==='file') await put('.ordo','x')
    if(kind==='directory') await mkdir(path('AGENTS.md'))
    if(kind==='agents-link') await symlink(path('external'),path('.agents'))
    if(kind==='nested'){await mkdir(path('.ordo'));await symlink(path('external'),path('.ordo/rules'))}
    await assert.rejects(prepare,kind)
  }
  const {put,prepare,read}=await setup(t)
  await put('AGENTS.md','first')
  const p=await prepare()
  await put('AGENTS.md','second')
  await assert.rejects(apply(p))
  assert.equal(await read('AGENTS.md'),'second')
})

test('A13 nested skill names and multiple independent conflicts are all reported',async t=>{
  const {put,prepare}=await setup(t)
  for(const name of ['other-a','vendor/other-b']){
    await put('.agents/skills/'+name+'/SKILL.md','---\nname: openspec\n---\n')
  }
  await put('.ordo/rules/common.md','edited')
  await assert.rejects(prepare, error=>{
    for(const part of ['other-a','other-b','common.md']) assert.ok(String(error).includes(part))
    return true
  })
})
test('A09 incompatible generated configuration is rejected before publishing',async t=>{
  const {root}=await setup(t)
  const malformed = new Map(candidates)
  malformed.set('openspec/config.yaml',Buffer.from('schema: spec-driven\nskillsScope: project\n<<: {info: keep}\n'))
  await assert.rejects(plan(await inspect(root),'general',malformed,false))
  assert.deepEqual(await readdir(root),[])
})
test('A15 an unchanged read-only tree needs no writable parent',async t=>{
  const {root,prepare}=await setup(t)
  await apply(await prepare())
  await chmod(root,0o555)
  try { assert.ok((await prepare()).actions.every(a=>a.kind==='skip')) }
  finally { await chmod(root,0o755) }
})
test('A12/A16 a specification root appearing during confirmation requires a new plan', async t=>{
  const {root,put,read}=await setup(t)
  const {prepare}=await import('../src/init/index.ts')
  await put('AGENTS.md','原文')
  const p=await prepare(await inspect(root),'general')
  await put('openspec/specs/already/spec.md','already')
  const done:string[]=[]
  await assert.rejects(p.execute(new AbortController().signal,done))
  assert.deepEqual(done,[])
  assert.equal(await read('AGENTS.md'),'原文')
  assert.deepEqual((await readdir(root)).sort(),['AGENTS.md','openspec'])
})

test('A16 unrecognized OpenSpec content appearing during confirmation stops all writes', async t => {
  const { root, put, read } = await setup(t)
  const { prepare } = await import('../src/init/index.ts')
  await put('AGENTS.md', '原文')
  const p = await prepare(await inspect(root), 'general')
  await put('openspec/legacy.md', 'keep me')
  await assert.rejects(p.execute(new AbortController().signal, []), /OpenSpec/)
  assert.equal(await read('openspec/legacy.md'), 'keep me')
  assert.equal(await read('AGENTS.md'), '原文')
  assert.deepEqual((await readdir(root)).sort(), ['AGENTS.md', 'openspec'])
})

test('A14 allow only the home .git/gk metadata directory, keep all workspace guards', async t => {
  const { root, path, put } = await setup(t)
  const previous = process.env.HOME
  process.env.HOME = root
  t.after(() => {
    if (previous === undefined) delete process.env.HOME
    else process.env.HOME = previous
  })
  const app = path('code/app')
  await mkdir(app, { recursive: true })
  await put('.git/gk/metadata', 'unchanged')
  await mkdir(path('.git/gk/nested'))
  assert.equal((await inspect(app)).root, app)
  await assert.rejects(inspect(root), /项目目录/)
  for (const protectedPath of ['.git', '.git/gk', '.git/gk/nested']) {
    await assert.rejects(inspect(path(protectedPath)), /上级/)
  }
  for (const marker of ['.git/HEAD', '.git/config', '.git/unknown', '.ordo', 'openspec', 'code/.git']) {
    await put(marker, 'guard')
    await assert.rejects(inspect(app), /上级/)
    await unlink(path(marker))
  }
  assert.equal(await readFile(path('.git/gk/metadata'), 'utf8'), 'unchanged')
  await rm(path('.git/gk'), { recursive: true })
  await symlink(app, path('.git/gk'))
  await assert.rejects(inspect(app), /上级/)
  await unlink(path('.git/gk'))
  await rm(path('.git'), { recursive: true })
  await put('.git', 'gitdir: elsewhere')
  await assert.rejects(inspect(app), /上级/)
  await unlink(path('.git'))
  await symlink(app, path('.git'))
  await assert.rejects(inspect(app), /上级/)
})
