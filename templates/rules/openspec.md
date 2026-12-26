# 正式变更

## 入口与规划

- 以项目版技能为准。若宿主选中用户级同名技能，说明实际来源并核对项目版。复用同一任务中未变化的静态指引，写入和恢复前核实动态状态。
- 用 `openspec list --json` 确认根和同目标变更，优先复用。用 `openspec list --specs --json` 查找并通读相关主规格。契约变化优先更新已有能力。独立新能力或已有功能缺主规格时，查重后在对应能力路径用 ADDED 首次记录本次确认的行为，不虚构历史条款。
- 一个变更聚焦一个完整的业务目标。按需求拆分结果组织变更，有依赖时明确实施顺序。
- 仅出正式方案用 `.agents/skills/openspec-propose/SKILL.md`。常规修订按 CLI 状态和指引核对关联工件，只改方案。用户明确选用 `.agents/skills/openspec-update-change/SKILL.md` 时逐项确认。已授权开发用 CLI 规划后继续实施，遵守用户指定的交互停点。
- 按需用 `new change`、`status` 和 `instructions` 确认 schema、依赖和路径。保留必需工件。规划时仅当全部缺项均是当前指引允许且确认不适用的条件性依赖，才可注明理由并按技能继续生成被阻塞的后续工件。
- `proposal.md` 说明动机、变化和影响。`spec.md` 记录可观察行为、业务规则及验收场景。简单变更精简规划，适用时用 `design.md` 记录取舍和理由，复杂变更展开风险及必要的迁移和回退。唯一任务清单 `tasks.md` 按可独立验证的结果拆分，每项写明验证方法与预期现象。

## 变更完整性

实施、恢复、同步或归档前，逐项比对提案能力、实际增量路径、场景和任务。工件显示 done 不能证明内容完整。发现漏项先停下相关操作，在授权范围内补齐并复核。

## 实施与恢复

- 参考 `.agents/skills/openspec-apply-change/SKILL.md`，核对 `openspec instructions apply --change <名称> --json` 的状态、上下文、警告和任务。实施状态为 `blocked` 时先解除阻塞再实施。
- 主 Agent 核实每项当前证据，实现完整且必要验证全部通过才勾选。未执行、部分验证、失败或证据失效时保持或恢复未勾选，注明缺口并补验。只跳过证据仍有效的已完成项。

## 同步与归档

- 升级 OpenSpec 后首次同步主规格前，在业务项目外用隔离样例核实 ADDED 同名同文和异文、MODIFIED 目标存在和缺失时的合并结果，确认归档只同步一次且归档任务检查能识别未完成项。仅核对命令选项不足以确认这些行为。
- 参考 `.agents/skills/openspec-archive-change/SKILL.md` 与 `.agents/skills/openspec-sync-specs/SKILL.md`。项目保护适用于所有入口。写主规格前严格校验变更，检查含 INFO 在内的合并提示，逐项比对全部目标。ADDED 同名同文跳过，异文或其他冲突整批停写核实，禁止隐式覆盖。确需修改时明确用 MODIFIED，保留完整需求和仍有效场景。
- 仅在任务完成、必要验证和独立审查通过后同步或归档。常规交付用 `openspec archive <名称> --yes` 一次同步归档。仅无增量或确认全部已同步时加 `--skip-specs`。部分同步先核实补齐，避免重复合并。未完成保持活动，失败保留现场，排除原因再继续。
- 归档后核对主规格、归档目录和活动清单。运行 `openspec validate --all --strict --no-interactive`，另用 `openspec validate --archived --no-interactive` 核对归档任务。对照已审内容检查新增差异，实质偏差须修正、复验并独立复审受影响部分。技术归档不代表用户验收。
