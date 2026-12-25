# Spec Delta

## MODIFIED Requirements

### Requirement: 本仓库遵循通用文档治理规则
维护 Ordo 时，Codex MUST 遵循 `generated-workflow` 的「按用途维护文档」和「按当前证据交付与报告」要求。

#### Scenario: 维护 Ordo 使用说明
- **WHEN** Ordo 的安装方式改变，首版设计和验收记录仍描述原方案
- **THEN** 更新 README 中的现行安装说明，保留历史资料，不另建安装教程

#### Scenario: 说明模板升级结果
- **WHEN** 交付 Ordo 的规则模板变更
- **THEN** 区分实际命令结果、使用模拟材料的会话观察与独立审查，不将自动化通过当成用户已经验收
