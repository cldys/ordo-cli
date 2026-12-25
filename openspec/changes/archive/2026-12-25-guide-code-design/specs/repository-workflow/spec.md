# Spec Delta

## ADDED Requirements

### Requirement: 本仓库遵循通用代码设计与审查规则
维护 Ordo 时，Codex MUST 沿用 `generated-workflow` 的「按当前需求设计代码」和「独立审查代码设计」要求。

#### Scenario: 四类项目共用同一项开发约定
- **WHEN** 修改一项对所有项目类型都适用的开发约定，现有通用规则已能承载
- **THEN** 复用通用规则并同步本仓库自用副本，保留项目专用说明，不在各专项模板中重复定义
- **AND** 独立审查者核对改动是否引入无实际需求的配置、依赖或重复维护点
