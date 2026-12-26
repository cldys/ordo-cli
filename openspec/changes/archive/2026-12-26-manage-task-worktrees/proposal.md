# Proposal

## Why

并行任务的 Git 工作树散落在项目旁，合并后还要手动辨认和清理。统一位置和清理条件可以保持目录整洁，同时保护尚未交付的工作。

## What Changes

- 按需隔离任务，在主工作树根下的 `.worktrees/` 统一存放，创建前确保项目的 Git 忽略规则生效。
- 确认任务已合并且可以安全移除时自动清理对应工作树，条件不足时保留并说明。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `generated-workflow` 统一四类项目中 Codex 管理工作树的约定。
- `repository-workflow` 在 Ordo 自身沿用同一约定并预置忽略规则。

## Impact

更新通用规则模板、自用规则、仓库根 `.gitignore`、发布指纹及 README。已有项目通过 `ordo update` 获取规则。三个 CLI 命令的写入范围和 Git 行为保持不变。
