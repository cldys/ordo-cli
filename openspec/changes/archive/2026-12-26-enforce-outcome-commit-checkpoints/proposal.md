# Proposal

## Why

独立成果可以在工作区积压到最终交付才送审，此时再拆分往往已经困难。需要在开始新工作前识别并处理这些成果。

## What Changes

- 大型需求预先划分提交边界，正式变更用现有任务清单记录。
- 实施中按成果触发验证、独立审查和提交，覆盖并行与恢复场景。
- 最终审查核对提交历史，交付时说明成果对应的提交与偏差。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `generated-workflow` 规定四类项目的提交检查点及汇报方式。
- `repository-workflow` 让 Ordo 自身按同一节奏实施，保留人工体验约定。

## Impact

更新共享入口、规则、验收报告技能及自用副本，同步仓库任务指引、发布指纹与 README。保留 CLI 行为、官方技能和下游配置。
