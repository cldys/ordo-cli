# Proposal

## Why

现有 `ordo skills list` 用于核对 Ordo 个人发行包。用户还需要一次看清当前项目和自己安装的所有技能，了解各自的用途和调用方式。

## What Changes

- 新增只读入口 `ordo skills`，按用户、项目分区展示本地技能，包含第三方和自行安装的技能。
- 根据本地策略和配置区分自动、手动和禁用，保留同名来源并提示无法核实的内容。
- 保留个人清单与安装、更新、卸载命令的既有约定。

## Capabilities

### New Capabilities

- `skill-overview` 跨作用域浏览技能及本地调用配置。

### Modified Capabilities

无。

## Impact

涉及命令分发、技能发现、终端排版、TOML 读取依赖和使用说明。无需迁移技能、项目模板或配置。
