## Why

Ordo 已有可运行的 init，但本仓库缺少可跨会话复用的研发约定和正式规格。用户要求把规划、验证、归档和本地提交交给 Codex，减少重复确认。

## What Changes

- 接入本地 OpenSpec 和项目技能，为已有 init 记录已验证的行为基线。
- 在本仓库按任务规模规划，明确执行授权、独立审查、同步归档、原子提交和最终业务验收的界限。

## Capabilities

### New Capabilities

- `repository-workflow` 描述本仓库自主研发与交付的条件。

### Modified Capabilities

无。

## Impact

仅涉及项目指令、技能、项目配置与规格。不修改 init 生成器和用户级插件。模板推广另行处理。
