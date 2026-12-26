# Proposal

## Why

Ordo 的项目技能和 OpenSpec 官方技能混排，新增个人技能后更难从目录判断归属。现有命令按固定层级取名，直接搬目录会引发同名冲突、旧引用失效和重复安装。

## What Changes

- **BREAKING** 项目内的 `ordo-acceptance-report` 与 `ordo-rebuild` 从 `.agents/skills/<名称>/` 移到 `.agents/skills/ordo/<名称>/`。技能名、调用方式、重建的显式调用策略保持不变。外部直接引用旧路径的脚本需改用新路径。
- 四种项目共用新布局。保留 OpenSpec 官方目录和独立扩展，`ordo/` 只做分组。初始化不迁移旧版，检查说明差异，升级预览列出每项迁移，正式升级保留定制并支持中断重跑。
- 同步受管入口与本仓库自用副本。项目命令继续只读核对用户级同名技能，任何项目都不依赖个人安装。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `project-init` 规定分组目录、技能附件和旧布局下的初始化边界。
- `project-check` 识别新旧路径、同名来源和引用问题。
- `project-update` 支持按技能迁移、冲突保护和恢复。

## Impact

涉及模板渲染、技能识别、文件发布、升级预览、版本指纹、根指令及 README。现有项目可在升级前使用旧版 Ordo。迁移步骤见[设计](design.md)，提交分组见[任务清单](tasks.md)。后续变更 `add-personal-skills` 复用技能路径与同名识别逻辑。两项分别验收，项目升级不触发个人安装。
