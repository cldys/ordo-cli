# Proposal

## Why

“每个独立任务”容易被理解为每个勾选项单独提交，导致同一功能难以回退，也容易漏掉仓库特有的提交要求。

## What Changes

- 以可独立理解、验证、回退的交付结果划分提交。
- 提交前核实项目约定、检查和正式变更引用，继续隔离用户改动。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `generated-workflow` 明确跨端功能与无关修复的提交边界。
- `repository-workflow` 对本仓库交付采用相同的分组和检查规则。

## Impact

影响后续 Codex 会话和维护流程。初始化及升级仍不操作 Git 索引或历史。
