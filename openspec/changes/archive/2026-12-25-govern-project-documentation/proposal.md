# Proposal

## Why

当前流程要求说明交付结果，但没有明确哪些信息值得单独写入文件。重复记录实现细节容易过期，真正需要更新的操作说明也可能被遗漏。

## What Changes

- 明确通用规则中的文档取舍、权威来源和已有文档保护，沿用各项目的组织方式。
- 区分对话讲解、验收反馈和明确要求的文档交付，保留项目规定的必要产物。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `generated-workflow` 规定四类项目的文档治理行为。
- `repository-workflow` 让 Ordo 自身遵循同一规则并保留历史资料。

## Impact

涉及通用规则、验收报告技能和宿主回归场景。初始化入口、文件清单及已有项目的冲突保护保持不变。
