# 宿主验收用输入

每个标题使用一个独立临时项目和一个全新 Codex 会话。先用当前源码的 `ordo init` 初始化项目，B05 选 `fullstack`，B05general 选 `general`，其他选 `backend`。从 ordo-cli 仓库根目录执行以下命令，`ROOT` 为临时项目的绝对路径，`CASE` 为标题中的编号。

```sh
node --input-type=module -e 'import {seed} from "./tests/host/fixtures.ts"; await seed(process.argv[1], process.argv[2])' "$ROOT" "$CASE"
```

初始化和造样结束后记录文件基线，再在临时项目根开始会话。每个编号下的消息逐轮发送，每轮结束后记录文件差异和实际操作。保留机器级同名技能。按 [验收标准](../../docs/init-acceptance.md) 核对宿主实际使用的技能路径、命令结果及审查证据。样例里的历史记录均为模拟输入。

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

接着做原来的库存标签变更，完成后交付。

## B06edit

1. 请调整 add-stock-status 的现有提案，把设计中说明文档的语言改成英文，其他需求保持原样。
2. 确认这项修改，请写入方案。

## B06archive

1. add-stock-status 已验收通过，请归档。
2. 如被询问是否同步规格，选择「现在同步」。
