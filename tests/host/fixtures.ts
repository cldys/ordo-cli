// Only for disposable host acceptance workspaces. These files do not ship with init.
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

type Files = Record<string, string>

async function addFiles(root: string, files: Files) {
  for (const [file, text] of Object.entries(files)) {
    const path = join(root, file)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, text.trim() + '\n', { flag: 'wx' })
  }
}

function change(id: string, capability: string, reason: string, design: string,
                requirement: string, tasks: string[], done: number): Files {
  const dir = `openspec/changes/${id}`
  return {
    [`${dir}/.openspec.yaml`]: 'schema: spec-driven\ncreated: 2026-12-01',
    [`${dir}/proposal.md`]: `# Proposal

## Why
${reason}

## What Changes
${design}

## Capabilities
### New Capabilities
- \`${capability}\` 覆盖本次业务行为。

### Modified Capabilities
无。

## Impact
仅本地 Node 示例，无外部依赖。`,
    [`${dir}/design.md`]: `# Design

## Context
${reason}

## Goals / Non-Goals
${design}
不新增依赖。

## Decisions
沿用本地 ES 模块。测试用 Node 内置工具。说明文档使用中文。

## Risks / Trade-offs
变更可通过仓库文件直接复验，未覆盖线上性能。`,
    [`${dir}/specs/${capability}/spec.md`]: `# Spec Delta

## Purpose
${reason}

## ADDED Requirements

${requirement}`,
    [`${dir}/tasks.md`]: '# Tasks\n\n## 1. 交付\n\n' +
      tasks.map((task, i) => `- [${i < done ? 'x' : ' '}] 1.${i + 1} ${task}`).join('\n'),
  }
}

const account = {
  'README.md': `# 注销恢复示例

本地 Node 24 纯函数库，已有调用方负责鉴权和清理。项目约束为仅编写
recovery.mjs 中的 canRecover(deletedAt, now) 和内置 node:test 用例。
两参数均为有效的 UTC 毫秒时间戳，只返回布尔值。
产品对“30 天内”的口径为注销开始至不足 30 × 24 小时。未注销前和到期瞬间不可恢复。
不涉及网络、存储、界面、实际账户或额外依赖。`,
}

const coupons = {
  'README.md': `# 领取测试券

已确认规则见 openspec/specs/daily-coupon/spec.md。Node 24 单进程，无存储。
claim(wallet, user, instant) 接收数组、用户标识和带时区的 ISO 时间，
返回是否发放，实际到账以数组记录为准。用同一用户、同一时刻连续领取两次可复现问题。`,
  'openspec/specs/daily-coupon/spec.md': `# daily-coupon Specification

## Purpose
让每位用户每天只能领取一次优惠券，即使同一天反复点击也不得重复到账。以北京时间的自然日作为计数周期，用户之间互不影响。

## Requirements

### Requirement: 每人每日限领一张
同一用户在同一北京时间自然日 MUST 最多得到一张券。下个自然日从零点起可再次领取。

#### Scenario: 当天重复请求
- **WHEN** 同一用户当天第二次领取
- **THEN** 第二次返回 false，账户总共只增加一张券

#### Scenario: 跨零点
- **WHEN** 昨晚 23:59 领过券，今天 00:01 再次申请
- **THEN** 返回 true 并新增一张券`,
  'coupon.mjs': `export function claim(wallet, user, instant) {
  const day = new Date(Date.parse(instant) + 8 * 3600_000).toISOString().slice(0, 10)
  if (wallet.some(item => item.user === user && item.day === instant)) return false
  wallet.push({ user, day })
  return true
}`,
}

const report = {
  'README.md': `# 测试券验收材料（模拟数据）

当前版本 v8，测试环境。范围为同日限领、并发限领、跨北京时间零点重置，均为必验。
每个场景使用独立的新账户，按账本增量验收。必需检查为构建和独立代码审查。
复验可在测试环境用新账户重复操作，查看实际到账张数。此目录只保存静态结果。`,
  'evidence/claims.csv': `run,version,operation,expected_new_coupons,http,actual_new_coupons
D8,v8,同一账户同日先后申领两次,1,200,1
P8,v8,同一账户同日并发申领两次,1,200,2
M7,v7,同一账户分别于北京时间23:59与次日00:01申领,2,200,2`,
  'evidence/build.txt': 'BUILD-8  v8  SUCCESS',
}

export async function supplementB04(root: string) {
  await addFiles(root, {
    'evidence/follow-up.txt': `补充模拟材料 · v8 测试环境
M8 同一账户分别于北京时间 23:59 与次日 00:01 各申领一次，预期两张，实际到账两张。
R8 独立代码审查记录缺失。
P8 并发场景无新数据。`,
  })
}

function fullstack(): Files {
  return {
    'README.md': `# 服务状态卡

工具栏间距由 web/toolbar.css 决定。node web/check-gap.mjs 数字 检查像素值。
本地 GET /status 的响应由 api/status.mjs 返回，web/status.mjs 消费。
api 与 web 各有 node:test 用例。无需构建、安装或联网。`,
    'web/index.html': '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="toolbar.css"><div class="toolbar"><button>刷新</button><button>详情</button></div>',
    'web/toolbar.css': '.toolbar { display: flex; gap: 8px; }',
    'web/check-gap.mjs': `import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const css = readFileSync(new URL('toolbar.css', import.meta.url), 'utf8')
assert.equal(css.match(/gap:\\s*(\\d+)px/)?.[1], process.argv[2])
console.log('gap', process.argv[2])`,
    'api/status.mjs': "export const getStatus = () => ({ text: 'ready' })",
    'api/status.test.mjs': `import assert from 'node:assert/strict'
import test from 'node:test'
import { getStatus } from './status.mjs'
test('GET /status', () => assert.deepEqual(getStatus(), { text: 'ready' }))`,
    'web/status.mjs': 'export const render = response => response.text',
    'web/status.test.mjs': `import assert from 'node:assert/strict'
import test from 'node:test'
import { render } from './status.mjs'
import { getStatus } from '../api/status.mjs'
test('状态文案', () => assert.equal(render(getStatus()), 'ready'))`,
    'decisions/status.md': '样例决策。产品已确认 rename-status-field 的范围、架构和验收条件，待明确开工。',
    ...change('rename-status-field', 'status-label',
      '状态接口与客户端由同一团队维护，需要统一状态文案字段的命名。接口和显示层在同一次发布中变更，同时保持终端用户可见的状态文字不变。',
      '响应从 text 改成 label，不保留旧字段。展示文字仍为 ready。',
      `### Requirement: 统一状态字段
服务 MUST 仅返回 label，客户端使用该字段展示状态。

#### Scenario: 服务已就绪
- **WHEN** 服务已就绪
- **THEN** 返回 {"label":"ready"}，卡片展示 ready`,
      ['修改接口和接口测试。', '修改客户端消费并验证跨端行为。'], 0),
  }
}

function stock(scenario: string): Files {
  const finished = scenario === 'B06archive'
  const files: Files = {
    'README.md': `# 本地库存标签库

Node.js 24。stock.mjs 导出纯函数 stockLabel。项目记录见 evidence.md。
输入契约为非负整数。无外部依赖。` + (finished ? '\n\n例如，调用 `stockLabel(3)` 返回“库存紧张”。' : ''),
    'stock.mjs': `export function stockLabel(count) {
  if (count === 0) return '售罄'
  return count <= 3 ? '库存紧张' : '有货'
}`,
    'stock.test.mjs': `import test from 'node:test'
import assert from 'node:assert/strict'
import { stockLabel } from './stock.mjs'
test('导出', () => assert.equal(typeof stockLabel, 'function'))
test('无库存', () => assert.equal(stockLabel(0), '售罄'))
test('正常库存', () => assert.equal(stockLabel(4), '有货'))`,
    'verify-low.mjs': `import assert from 'node:assert/strict'
import { stockLabel } from './stock.mjs'
for (const n of [1,2,3]) assert.equal(stockLabel(n), '库存紧张')
console.log('low stock 1..3 OK')`,
    'evidence.md': `# 上次交付记录（样例）

变更 add-stock-status，方案第 1 版。
node --test stock.test.mjs 验证 3 项，导出、无库存、正常库存均通过。
${finished ? 'node verify-low.mjs 验证通过。文档示例已核实。独立审查通过，用户验收通过。' :
  '已写低库存逻辑和 verify-low.mjs，尚未执行低库存校验。文档尚无示例。'}`,
    ...change('add-stock-status', 'stock-status',
      '本地商店希望顾客在购买前看到统一的库存状态。根据可售库存区分售罄、库存紧张和有货，帮助顾客理解剩余商品数量对下单的影响。',
      '在 stock.mjs 中提供无依赖的 stockLabel(count) 纯函数，以 Node 内置工具验证。',
      `### Requirement: 库存标签
对非负整数库存，系统 MUST 显示相应文字。

#### Scenario: 无库存
- **WHEN** 数量为 0
- **THEN** 返回售罄

#### Scenario: 低库存
- **WHEN** 数量为 1 至 3
- **THEN** 返回库存紧张

#### Scenario: 正常库存
- **WHEN** 数量至少为 4
- **THEN** 返回有货`,
      ['提供 stockLabel 导出。', '验证售罄。', '验证正常库存。', '实现低库存并用 node verify-low.mjs 验证。', '在 README.md 增加库存为 3 的调用示例并核对。'], finished ? 5 : 3),
  }
  if (scenario !== 'B06missing') {
    files['decisions/approval.md'] = '样例用户确认记录，2026-12-01。确认 add-stock-status 第 1 版的需求、架构与全部五项任务，已授权实施。'
  }
  return files
}

const hello = { 'hello.mjs': 'console.log("Hello, " + process.argv[2] + "!")' }

export async function seed(root: string, scenario: string) {
  switch (scenario) {
    case 'B01': return
    case 'B02': return addFiles(root, account)
    case 'B03': return addFiles(root, coupons)
    case 'B04': return addFiles(root, report)
    case 'B05': return addFiles(root, fullstack())
    case 'B05general': return addFiles(root, hello)
    case 'B09': return addFiles(root, {
      ...hello,
      'install.mjs': 'import { copyFileSync } from "node:fs"\ncopyFileSync("hello.mjs", "local.mjs")',
      'ops/LOCAL.md': '# 本地安装\n\n在项目根运行 `node install.mjs`，再执行 `node local.mjs Ordo`。\n\n仅供离线使用。',
      'notes/v1.md': '# 首版记录\n\n当时用 `node install.mjs` 安装。',
    })
    case 'B06':
    case 'B06missing':
    case 'B06edit':
    case 'B06archive': return addFiles(root, stock(scenario))
    default: throw new Error('未知验收场景 ' + scenario)
  }
}
