# Proposal

## Why

功能验证通过后，代码仍可能重复已有能力，或为假想需求增加维护成本。现有通用规则对这类设计取舍和独立审查缺少具体指引。

## What Changes

- 让 Codex 先理解项目设计，优先复用现有能力，围绕当前需求控制复杂度、模块耦合与重构范围，修复缺陷时优先处理根因。
- 把设计合理性、复杂度和可维护性纳入现有独立审查，要求意见指出具体代码和影响。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `generated-workflow` 在四类项目中应用一致的代码设计与审查原则。
- `repository-workflow` 在维护 Ordo 时沿用同一组原则。

## Impact

更新通用规则模板、仓库自用副本和发布指纹。已有项目通过 `ordo update` 获取规则。命令接口、依赖、审批与交付流程保持不变。
