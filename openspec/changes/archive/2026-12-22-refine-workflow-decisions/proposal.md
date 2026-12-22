## Why

仅按任务大小容易为修复重复建规格，也可能漏掉一行代码改变的业务约定。仓库和初始化模板需要相同的判断标准。

## What Changes

- 按契约变化决定是否写规格，按能力边界复用规格，按复杂度规划。Codex 说明判断，独立审查复核。
- 默认按可独立验收的任务原子提交。需要提前评审的大型需求可单独提交提案。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `repository-workflow` 调整 Ordo 自身的研发与提交规则。
- `generated-workflow` 让四类项目获得同样的判断和交付规则。

## Impact

涉及共享指令、通用规则、验收说明和验证样例。保留已有项目冲突保护，不改变初始化命令的 Git 行为。
