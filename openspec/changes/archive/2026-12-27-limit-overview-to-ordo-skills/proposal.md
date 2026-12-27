# Proposal

## Why

用户实际使用后发现全量清单中的其他技能妨碍查找 Ordo 自研技能，希望直接看到自己和当前项目已安装的 Ordo 技能。

## What Changes

- `ordo skills` 仅展示本机 Ordo 清单中的自研技能，排除 OpenSpec 官方、系统、插件和其他自行安装的技能。
- 保留分区、数量、名称、描述、调用方式、终端布局和只读行为。

## Capabilities

### Modified Capabilities

- `skill-overview` 收窄展示和统计范围，同步修订主规格用途。

## Impact

更新总览、帮助与 README。个人管理、项目初始化与升级、模板和安装内容保持不变。
