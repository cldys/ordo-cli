# Proposal

## Why

多个会话在同一工作区修改不同需求时会共用文件、构建结果和暂存区。即使提交按差异块拆开，也很难证明每个需求能独立交付。

## What Changes

- **BREAKING** 每个独立需求从首次写入起使用专属本地分支和工作树，覆盖正式方案、小修复及恢复实施。
- **BREAKING** 需求完成后由主 Agent 自动串行合并到本地 `main`。保护主工作树及其他会话，安全确认合入后自动移除该需求的工作树，保留分支。
- 同步四类项目模板和 Ordo 自用约定，说明使用前提、交付状态及中断恢复。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `generated-workflow` 统一需求隔离、跨会话串行集成和清理规则。
- `repository-workflow` Ordo 自身按相同规则交付，保留人工体验模式。

## Impact

更新协作入口、通用规则、交付反馈、发布指纹及使用说明。由后续 Codex 会话执行 Git 操作，项目命令不建仓、不提交、不合并。现有项目自行升级后生效。
