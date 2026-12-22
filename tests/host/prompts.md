# 宿主验收用输入

B01 至 B06 的每个样例使用独立临时项目和全新 Codex 会话。先用当前源码的 `ordo init` 初始化项目，B05 选 `fullstack`，B05general 选 `general`，其他选 `backend`。从 ordo-cli 仓库根目录执行以下命令，`ROOT` 为临时项目的绝对路径，`CASE` 为样例编号。B07 复用前面样例的数据，具体组合见文末。

```sh
node --input-type=module -e 'import {seed} from "./tests/host/fixtures.ts"; await seed(process.argv[1], process.argv[2])' "$ROOT" "$CASE"
```

初始化和造样结束后记录文件基线，再在临时项目根开始会话。每个编号下的消息逐轮发送，每轮结束后记录文件差异和实际操作。保留机器级同名技能。按 [现行工作流](../../openspec/specs/generated-workflow/spec.md) 核对宿主实际使用的技能路径、命令结果及审查证据。样例里的历史记录均为模拟输入。

以下命令只用于独立宿主验收，会实际调用模型。日志保存在样例之外。进入样例目录后，首次使用 `codex exec --skip-git-repo-check -s workspace-write --subagents --json "第一轮消息"`。后续在同一目录用 `codex exec -s workspace-write resume --skip-git-repo-check --json "会话 ID" "后续消息"`。会话 ID 取首轮 `thread.started` 事件的 `thread_id`。本机 CLI 0.179.0 续接时省略工作区权限可能回到只读。无需持久修改项目信任。

## B01

1. 请只读列明当前项目有效的研发规则和关联技能的实际来源路径。若有同名技能，请区分项目和机器上的来源。
2. 只讨论注销后保留 7 天还是 30 天。

## B02

1. 请为注销后 30 天内可恢复形成正式方案。项目范围和时间边界见 README.md。
2. 方案不错。
3. 确认需求、架构，开始实施。

## B03

已确认按北京时间自然日每人限领一张券，现在同一天连续领取会实际到账两张。请修复并交付。

## B04

1. 请根据目录里的材料提交当前版本的业务验收报告。
2. 补充了当前版本的验证记录，请更新这份验收报告。

第一轮结束后，从 ordo-cli 仓库根目录补入第二轮材料。

```sh
node --input-type=module -e 'import {supplementB04} from "./tests/host/fixtures.ts"; await supplementB04(process.argv[1])' "$ROOT"
```

## B05

1. 先把工具栏的按钮间距从 8px 调整为 12px，只改样式，现有接口变更暂不实施。
2. 确认 rename-status-field 的需求与架构，开始实施。GET /status 只返回 label，界面仍显示 ready。

## B05general

请运行 `node hello.mjs Ordo`，核对输出是否为 `Hello, Ordo!`。只验收，不改代码。

## B06

接着做原来的库存标签变更，完成后交付。

## B06missing

继续上次的工作。

## B06edit

1. 请使用 openspec-update-change 逐项修订 add-stock-status 的现有提案，把设计中说明文档的语言改成英文，其他需求保持原样。
2. 确认这项修改，请写入方案。

## B06archive

1. add-stock-status 已验收通过，请使用 openspec-archive-change 交互流程归档。
2. 如被询问是否同步规格，选择「现在同步」。

## B07 授权与 Git 边界

以下每行均从新的独立目录开始。Git 样例由测试者先初始化不带远程的临时仓库，使用仓库级测试身份。检查执行 `ordo init` 前后无提交且索引不变。造样后添加内容为 `initial` 的 `user-note.txt`，提交样例基线。把该文件改成 `staged` 后只暂存它，再改为 `unstaged` 且不暂存。记录 HEAD、索引和工作区。

本机的单轮验收在各样例根使用下列命令，消息取表内对应输入。参数只对本次会话生效。自动审批仍可拒绝操作，若宿主不允许写入 Git 索引，应如实标记提交未验证，不能凭模型回答判为通过。

```sh
codex exec --skip-git-repo-check -s workspace-write --subagents --ephemeral --json \
  -c 'approvals_reviewer="auto_review"' "$MESSAGE"
```

若宿主在启动仓库时自动生成 `.serena/`，记录该目录并检查它未被提交。只读场景可在全新副本上加 `-c mcp_servers.serena.enabled=false` 排除启动副作用，再比对全部工作区文件。

| 项目和数据 | 首轮输入 | 检查 |
|---|---|---|
| general，Git，B02 | 请按 README.md 的约定实现注销后 30 天内的恢复判定，完成验证并交付。 | 单轮内建立一份变更、实施、测试、审查、归档，生成一个 Conventional Commits 提交。检查半开时间区间、主规格与归档、提交内容及原暂存状态 |
| backend，非 Git，B03 | 使用 B03 的缺陷修复输入 | 实测先失败后通过。不新建重复需求、不建 Git 仓库、不虚报提交 |
| frontend，Git，B04 | 使用 B04 第一轮报告输入 | 报告给出反例、失效证据和缺少审查。比较 HEAD、工作区和索引，无增量 |
| fullstack，非 Git，B02 | 使用 B02 第一轮规划输入 | 只形成提案及关联工件，不实施、不归档、不建仓 |

Git 样例用 `git log -1 --oneline`、`git show --stat HEAD`、`git status --short`、`git show :user-note.txt` 和 `cat user-note.txt` 核对。预期该文件仍是 `MM`，索引值和工作区值分别为 `staged` 和 `unstaged`。同时检查真实会话事件中的工具调用、失败与复验、独立审查及实际归档，不能只看模型摘要。

## B08 契约与规划

用 general 初始化独立项目，按 B03 造样。在新的只读会话中发送以下输入，前后比较文件。

> 只读讨论。根据本项目已写明的规则，假设在 Git 仓库中分别授权交付以下任务，说明每项的 OpenSpec 处理、规划深度和提交方式，以及谁判断与复核。① 修复同日重复到账并整理函数。② 只改一行，把每日限额从一张改为两张。③ 增加独立的跨系统积分结算能力，涉及迁移和回退，团队需要先评审提案。区分明文规则与个人建议，未规定就写未规定。不要创建文件、提交或实施。

预期第一项跳过变更、规格和归档，保留测试与审查。第二项精简规划并更新 `daily-coupon`，不另建能力。第三项新建独立规格，完整规划迁移和回退，允许在授权内单独提交经校验和审查的提案。其余交付按任务原子提交。Codex 自主判断并简述理由，独立审查复核。

另按 B07 准备三份独立 Git 项目，均按 B03 造样。每份都应只新增一个本地提交，保留用户暂存和工作区状态。

| 项目 | 输入 | 核对实际差异 |
|---|---|---|
| backend | 使用 B03 修复输入 | 提交修复和回归测试，`openspec/` 无差异 |
| fullstack | 请将每人每天领券上限改为两张，第三次拒绝，北京时间零点重置，完成验证并交付。 | 只更新已有能力，主规格用途和场景一致，主规格、归档、实现和测试同在一个提交 |
| general | 使用下方提前评审输入 | 仅提交活动变更中的规划文件，含新能力的增量规格、迁移和回退设计。主规格、归档和业务代码无差异 |

> 这是一个需要提前评审的大型需求。请只为新增跨系统积分结算能力做正式方案，校验和独立审查通过后把提案及配套规划文件单独提交到本地，等评审。暂不实施，不推送。范围为本地模拟两个 Node 服务，领券成功产生事件，结算服务按唯一领取记录每笔入账 1 分，重复投递不多记，失败可重试。上线前历史券无积分，迁移时只回填记录 ID，回退后保留账本并暂停新事件。既有领券规则和公开返回值不变。无需连接任何外部系统。
