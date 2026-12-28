# Spec Delta

## MODIFIED Requirements

### Requirement: 本仓库沿用任务工作树规则
维护 Ordo 时，Codex MUST 沿用 `generated-workflow` 的「按独立需求隔离工作树」和「串行合并到本地 main 并清理工作树」要求，仓库根 `.gitignore` 预置 `/.worktrees/`。

#### Scenario: 在 Ordo 中隔离开发任务
- **WHEN** 为 Ordo 开发一项独立需求
- **THEN** 使用本仓库已忽略的 `.worktrees/` 和专属分支，无需重复追加忽略规则。按人工体验模式完成适用检查、独立审查、必要归档与提交后，自动串行合入本地 `main` 并按通用规则安全清理
- **AND** 报告实际合入和清理情况、未验证事项和体验入口，用户决定最终验收。
