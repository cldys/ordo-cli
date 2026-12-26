## ADDED Requirements

### Requirement: 本仓库沿用任务工作树规则
维护 Ordo 时，Codex MUST 沿用 `generated-workflow` 的「按需管理任务工作树」要求，仓库根 `.gitignore` 预置 `/.worktrees/`。

#### Scenario: 在 Ordo 中隔离开发任务
- **WHEN** 为 Ordo 开发任务创建并在合并后清理工作树
- **THEN** 使用本仓库已忽略的 `.worktrees/`，遵循与模板一致的路径和安全清理约束，无需重复追加忽略规则
