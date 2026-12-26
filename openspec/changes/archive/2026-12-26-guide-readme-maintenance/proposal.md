# Proposal

## Why

Ordo 的 README 反复增加内部协作细节，使用者却难以找到从源码安装和首次使用的步骤。通用规则需要说明哪些变化值得更新 README。

## What Changes

- 按使用者的任务重写 Ordo README，说明安装、个人技能、项目接入、升级与恢复。
- 在本仓库和四类项目的通用规则中明确 README 的读者、更新条件和引用原则。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `generated-workflow` 补充「按用途维护文档」中的 README 维护原则。

## Impact

本仓库沿用通用文档治理规格。新项目通过初始化获得规则，已有项目通过升级获得规则。命令行为和依赖不变，Ordo 不自动改写目标项目的 README。
