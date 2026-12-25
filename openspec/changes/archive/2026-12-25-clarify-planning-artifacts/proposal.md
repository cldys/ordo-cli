# Proposal

## Why

把接口的实现细节抄进每份规划文件，仍然无法判断“开发查询接口”何时算完成。需要让规划能指导验证，并保留简单改动的简洁性。

## What Changes

- 区分动机、可观察行为、技术取舍和可验证任务，复用已有业务规格。
- 按当前任务的实际验证结果更新进度，保留 OpenSpec 要求的工件。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `generated-workflow` 规定四类项目的规划内容与勾选条件。
- `repository-workflow` 在维护 Ordo 时沿用同一约定。

## Impact

影响通用规则及其升级识别，不改变命令参数和官方 OpenSpec 技能。
