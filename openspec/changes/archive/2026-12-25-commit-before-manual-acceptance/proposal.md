# Proposal

## Why

开发 Ordo CLI 时，用户希望先保留可回退的本地提交，再亲自体验。先前将默认不运行的自动化测试列为必需任务，导致实现完成后无法归档和提交。

## What Changes

- 在本仓库的人工体验模式下，用户未要求的测试和体验验证不阻塞任务完成、归档或本地提交。
- 保留其他适用检查和独立审查，提交后说明未验证范围和体验入口。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `repository-workflow` 明确维护 Ordo 自身时的提交条件和体验顺序。

## Impact

仅影响本仓库专用说明和维护规格。CLI 行为、共享规则、技能和下游模板保持不变。
