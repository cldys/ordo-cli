# Proposal

## Why

在不同项目中重建同一产品时，需要一致的产品目标、参考边界和决策权限，同时让目标项目自己的 Ordo 规范决定工程实施过程。

## What Changes

- 四类项目默认安装 `ordo-rebuild` 正文和显式调用策略，已接入项目用现有检查、预览和升级流程管理两份文件。
- 用户显式指定参考路径后，技能先核对项目独立性和目标环境，再按参考产品的可观察行为独立实现。用户本次明确的要求优先。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `project-init` 的共享项目资源增加重建技能及其调用策略。
- `generated-workflow` 增加显式调用、环境检查、只读参考和自主重建的约定。

## Impact

涉及共享技能注册、模板及仓库自用副本、发布指纹和 README。沿用 `project-check` 和 `project-update` 已有的受管文件契约。CLI 入口、选项、用户级技能、生成的根指令和工程规则保持不变。
