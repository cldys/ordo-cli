import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { recommend, types } from '../src/profiles.ts'
import { projectReferences, render, renderModules } from '../src/templates.ts'

test('project references accept sentence punctuation and exclude backups and external paths', () => {
  const rule = '.ordo/rules/local.md'
  const skill = '.agents/skills/custom/SKILL.md'
  assert.deepEqual(projectReferences('Read ' + rule + '. Read ' + skill + '.'), new Set([rule, skill]))
  assert.deepEqual(projectReferences(rule + '.bak ~/.agents/skills/user/SKILL.md sub/' + skill), new Set())
})

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'ordo-profile-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

async function put(root: string, file: string, text: string) {
  const target = join(root, file)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, text)
}

const suggestions = [
  ['empty', {}, 'general'],
  ['React', { 'package.json': '{"dependencies":{"react":"19"},"scripts":{"install":"exit 99"}}' }, 'frontend'],
  ['Vue', { 'frontend/package.json': '{"devDependencies":{"vue":"3"}}' }, 'frontend'],
  ['Svelte', { 'web/package.json': '{"dependencies":{"svelte":"5"}}' }, 'frontend'],
  ['Fastify', { 'package.json': '{"dependencies":{"fastify":"5"}}' }, 'backend'],
  ['Express', { 'backend/package.json': '{"devDependencies":{"express":"5"}}' }, 'backend'],
  ['Nest', { 'server/package.json': '{"dependencies":{"@nestjs/core":"11"}}' }, 'backend'],
  ['both', {
    'apps/web/package.json': '{"devDependencies":{"vue":"3"}}',
    'apps/api/package.json': '{"dependencies":{"express":"5"}}',
  }, 'fullstack'],
  ['Next', { 'package.json': '{"dependencies":{"next":"16"}}' }, 'general'],
  ['Nuxt', { 'package.json': '{"dependencies":{"nuxt":"4"}}' }, 'general'],
  ['both in one file', { 'package.json': '{"dependencies":{"react":"19"},"devDependencies":{"express":"5"}}' }, 'fullstack'],
  ['Go', { 'go.mod': 'module example.org/project' }, 'general'],
  ['damaged', { 'package.json': '{"dependencies":{"vue":"3"}' }, 'general'],
  ['unrelated', {
    'example/package.json': '{"dependencies":{"react":"19"}}',
    'package.json': '{"scripts":{"serve":"express"},"peerDependencies":{"fastify":"5"}}',
  }, 'general'],
] as const

for (const [scenario, files, expected] of suggestions) {
  test(`A05 · ${scenario} recommends ${expected}`, async t => {
    const root = await fixture(t)
    for (const [path, value] of Object.entries(files)) await put(root, path, value)
    const before = await readdir(root, { recursive: true })
    assert.equal(await recommend(root), expected)
    assert.deepEqual(await readdir(root, { recursive: true }), before)
  })
}

test('A05 · recommendations ignore linked manifests and linked path components', async t => {
  const root = await fixture(t)
  const other = await fixture(t)
  await put(other, 'web/package.json', '{"dependencies":{"react":"19"}}')
  await symlink(join(other, 'web/package.json'), join(root, 'package.json'))
  await symlink(other, join(root, 'apps'))
  assert.equal(await recommend(root), 'general')
  await put(root, 'backend/package.json', '{"dependencies":{"express":"5"}}')
  assert.equal(await recommend(root), 'backend')
})

const expectedRules = {
  general: ['common', 'openspec', 'delivery'],
  frontend: ['common', 'openspec', 'delivery', 'frontend'],
  backend: ['common', 'openspec', 'delivery', 'backend'],
  fullstack: ['common', 'openspec', 'delivery', 'frontend', 'backend', 'fullstack'],
}

for (const type of types) {
  test(`B07 · ${type} shares Ordo's delivery workflow without its maintenance notes`, async () => {
    const generated = await render(type)
    const project = await readFile('AGENTS.md', 'utf8')
    const common = project.match(/<!-- ordo:init:v1:start -->\n([\s\S]+?)\n<!-- ordo:init:v1:end -->/)
    assert.ok(common)
    const instructions = generated.get('AGENTS.md')!.toString()
    const body = instructions.split('\n').slice(1, -2).join('\n')
    if (type === 'general') assert.equal(body, common[1])
    else assert.ok(body.startsWith(common[1] + '\n\n'))
    for (const path of ['.ordo/rules/common.md', '.ordo/rules/openspec.md', '.ordo/rules/delivery.md',
      '.agents/skills/ordo-acceptance-report/SKILL.md']) {
      assert.ok(generated.get(path)!.equals(await readFile(path)), path)
    }
    for (const content of generated.values()) assert.doesNotMatch(content.toString(), /Ordo CLI 维护说明|npm run typecheck/)
  })

  test(`A06 · ${type} has one managed block, ordered rules and one complete report skill`, async () => {
    const files = await render(type)
    const rules = expectedRules[type].map(name => `.ordo/rules/${name}.md`)
    const report = '.agents/skills/ordo-acceptance-report/SKILL.md'
    assert.deepEqual([...files.keys()].sort(), ['AGENTS.md', ...rules, report].sort())
    const text = files.get('AGENTS.md')!.toString()
    assert.ok(text.startsWith('<!-- ordo:init:v1:start -->\n'))
    assert.ok(text.endsWith('<!-- ordo:init:v1:end -->\n'))
    assert.equal(text.match(/ordo:init:/g)?.length, 2)
    assert.deepEqual(text.match(/\.ordo\/rules\/\w+\.md/g), rules)
    assert.match(text, /修改项目文件前.*common\.md/)
    assert.ok(text.includes(report))
    for (const path of rules) assert.ok(files.get(path)!.length > 0)
    assert.match(files.get(report)!.toString(), /^---\nname: ordo-acceptance-report\ndescription: .+\n---\n/)
    assert.deepEqual(await render(type), files)
  })
}

// These checks catch missing instructions in the rendered files. B08 exercises the decisions in Codex.
test('B07–B12 · distinguish planning, implementation, archive, commit and user acceptance', async () => {
  const files = await render('general')
  const root = files.get('AGENTS.md')!.toString()
  const rules = [root, ...expectedRules.general.map(name => files.get(`.ordo/rules/${name}.md`)?.toString())].join('\n')
  const report = files.get('.agents/skills/ordo-acceptance-report/SKILL.md')!.toString()
  assert.match(root, /只要求正式方案.*停在规划阶段/)
  assert.match(root, /授权范围内自主推进.*重大设计分歧.*业务方向.*不可逆高风险.*阻塞/)
  assert.doesNotMatch(root, /等用户下一条消息|用户已验收并要求归档时/)
  assert.match(rules, /契约不变.*不创建 OpenSpec 变更.*不改规格.*跳过归档/)
  assert.match(rules, /契约变化.*已有能力.*独立新能力/)
  for (const file of ['proposal.md', 'spec.md', 'design.md', 'tasks.md']) assert.ok(rules.includes(file), file)
  assert.match(rules, /tasks\.md.*独立验证.*每项.*验证方法.*预期/)
  assert.match(rules, /必要验证.*通过才勾选.*部分验证.*证据失效.*未勾选/)
  assert.match(rules, /简单变更.*精简.*复杂变更.*风险.*回退/)
  assert.match(rules, /审查者.*复核.*规格.*规划深度.*提交范围/)
  assert.match(rules, /独立审查通过.*openspec archive.*--yes.*--skip-specs/)
  assert.match(rules, /独立理解、验证和回退.*原子提交/)
  assert.match(rules, /前端.*后端.*共享类型.*测试.*主规格.*归档/)
  assert.match(rules, /文件类型.*勾选项.*独立.*分别提交/)
  assert.match(rules, /近期提交.*钩子.*检查脚本/)
  assert.match(rules, /正式变更.*真实.*直接相关.*ID/)
  assert.match(rules, /大型需求.*提前评审.*提交授权.*独立审查.*单独提交提案.*不提前同步主规格或归档/)
  for (const condition of ['Conventional Commits', 'git diff --cached', '无关暂存', 'git commit --only',
    '默认不推送', '非 Git 项目不擅自建仓', '不创建空提交', '最终业务验收由用户决定']) {
    assert.ok(rules.includes(condition), condition)
  }
  assert.match(report, /只读报告.*已有.*补测.*归档.*提交/)
  assert.match(report, /日常交付.*几句话.*短哈希/)
  assert.match(report, /复杂任务.*完整验收报告.*逐项/)
  assert.match(report, /归档路径.*短哈希/)
  assert.match(report, /失败.*实际.*预期/)
  assert.match(report, /未验证.*未执行.*旧版本.*部分/)
  assert.match(report, /通过.*当前版本.*无.*反例/)
  assert.match(report, /模拟测试.*真实环境.*独立审查.*用户.*验收/)
  assert.doesNotMatch(report, /每个场景单独一行/)
})

async function moduleFixture(t: TestContext) {
  const source = await fixture(t)
  await put(source, 'agents/common.md', 'See .ordo/rules/common.md\r\n')
  await put(source, 'rules/common.md', 'A rule\n')
  await put(source, 'skills/sample/SKILL.md', '---\nname: sample\ndescription: Sample\n---\nSee [details](refs/rule.md)\n')
  await put(source, 'skills/sample/refs/rule.md', 'Doc\n')
  return { source, name: 'common', skills: ['sample'] }
}

test('A06 · deduplicates repeated resources and preserves attachments', async t => {
  const module = await moduleFixture(t)
  const files = await renderModules([module, module])
  assert.equal(files.size, 4)
  assert.equal(files.get('AGENTS.md')?.toString().split('.ordo/rules/common.md').length, 2)
  assert.equal(files.get('.agents/skills/sample/refs/rule.md')?.toString(), 'Doc\n')
  assert.deepEqual(files, await renderModules([module]))
})

test('A06 · rejects same skill name from two sources and conflicting rules before assembly', async t => {
  const a = await moduleFixture(t)
  const b = await moduleFixture(t)
  const includesSources = (path: string) => (error: Error) =>
    [a.source, b.source, path].every(value => error.message.includes(value))
  await assert.rejects(renderModules([a, b]), includesSources('sample'))
  await put(b.source, 'rules/common.md', 'Other rule\n')
  await assert.rejects(renderModules([a, b]), includesSources('.ordo/rules/common.md'))
})

test('A06 · rejects missing resources, incomplete references and invalid templates', async t => {
  const module = await moduleFixture(t)
  await assert.rejects(renderModules([{ ...module, skills: ['unknown'] }]), /unknown/)
  await rm(join(module.source, 'skills/sample/refs/rule.md'))
  await assert.rejects(renderModules([module]), /rule\.md/)
  await put(module.source, 'skills/sample/SKILL.md', '---\nname: wrong\n---\n')
  await assert.rejects(renderModules([module]), /sample/)
  await put(module.source, 'skills/sample/SKILL.md', '---\nname: sample\ndescription: example\n---\n')
  await assert.rejects(renderModules([module]), /sample/)
  await put(module.source, 'agents/common.md', '<!-- ordo:init:v1:end -->\n')
  await assert.rejects(renderModules([module]), /agents\/common\.md/)
})

test('A06 · rejects dangling references and links in source templates', async t => {
  const module = await moduleFixture(t)
  const agent = 'agents/common.md'
  for (const ref of ['.ordo/rules/missing.md', '.agents/skills/missing/SKILL.md', '.agents/skills/openspec-typo/SKILL.md']) {
    await put(module.source, agent, `Read .ordo/rules/common.md and ${ref}`)
    await assert.rejects(renderModules([module]), (error: Error) =>
      error.message.includes(agent) && error.message.includes(ref))
  }
  await put(module.source, agent, 'Read .ordo/rules/common.md')
  await put(module.source, 'rules/common.md', 'Use .agents/skills/openspec-missing/SKILL.md')
  await assert.rejects(renderModules([module]), /rules\/common\.md.*openspec-missing/)
  const rule = join(module.source, 'rules/common.md')
  await rm(rule)
  await symlink(join(module.source, agent), rule)
  await assert.rejects(renderModules([module]), /rules\/common\.md/)
})

// Template checks complement the separate host sessions. They cannot prove skill activation.
test('B01–B06 · root routes to project skills, engineering practices and relevant rules', async () => {
  const files = await render('fullstack')
  const root = files.get('AGENTS.md')!.toString()
  const directions = [root, ...expectedRules.general.map(name => files.get(`.ordo/rules/${name}.md`)?.toString())].join('\n')
  for (const name of ['openspec', 'openspec-explore', 'openspec-propose', 'openspec-update-change',
    'openspec-apply-change', 'openspec-archive-change', 'openspec-sync-specs']) {
    assert.ok(directions.includes(`.agents/skills/${name}/SKILL.md`))
  }
  for (const name of ['systematic-debugging', 'test-driven-development', 'requesting-code-review',
    'receiving-code-review', 'verification-before-completion']) {
    assert.ok(directions.includes(`superpowers:${name}`))
  }
  const report = files.get('.agents/skills/ordo-acceptance-report/SKILL.md')!.toString()
  for (const label of ['通过', '失败', '未验证', '独立审查', '实际观察', '复验']) assert.ok(report.includes(label))
  const general = await render('general')
  assert.doesNotMatch(general.get('AGENTS.md')!.toString(), /前端|后端|数据库|浏览器/)
})
