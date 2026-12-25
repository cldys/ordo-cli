# Proposal

## Why

已初始化项目重跑 `init` 只能补缺。升级开发规范目前需要人工比对模板，容易遗漏规则或覆盖项目定制。

## What Changes

- 提供 `ordo update`，按已保存的类型升级可确认来源的受管内容，补齐缺少的规则和技能。
- 提供 `ordo update --dry-run`，用同一计划预览待写路径和冲突。保护项目自定义内容、业务数据与 Git 状态，支持中断后重试。

## Capabilities

### New Capabilities

- `project-update` 负责已初始化项目的预览、升级和恢复，有独立的入口、准入条件与覆盖授权。

### Modified Capabilities

无。保留 `project-init` 与 `generated-workflow` 对初始化冲突的既有约定。

## Impact

涉及命令入口、受管文件规划、历史版本识别、回归测试及现有使用说明。无需迁移项目配置。
