## Codex 协作约定

每次开始先读 `.ordo/rules/common.md`，再按影响范围加载下列专项规则。人确认需求、架构并按实际效果验收。Codex 负责方案、实现、测试、独立审查和修复。

### 选择流程

用 OpenSpec 时先读项目根下的 `.agents/skills/openspec/SKILL.md`，再读下列对应文件，按项目版执行。若宿主选中了全局同名技能，明确报告实际来源并核对项目版。无法核实来源就标未验证。

- 解释与讨论保持只读。简单问题直接答，探索项目用 `.agents/skills/openspec-explore/SKILL.md`。
- 正式方案先查已有变更，新建才用 `.agents/skills/openspec-propose/SKILL.md`。呈交决策与验收摘要后停下，等用户下一条消息明确确认需求、架构并授权实施。称赞方案不算授权。
- 修订用 `.agents/skills/openspec-update-change/SKILL.md`，保留逐项确认，修订后停下。
- 受命继续时先核对授权、当前变更和证据。已确认的变更用 `.agents/skills/openspec-apply-change/SKILL.md`，先验证已写未验的部分，复用有效结果。只维护一份 OpenSpec 任务清单。
- 已获授权且预期明确的缺陷修复和局部调整可直接做。新增需求、首次架构或重大架构变更须先交人决定。
- 用户已验收并要求归档时用 `.agents/skills/openspec-archive-change/SKILL.md`，按差异和用户选择调用 `.agents/skills/openspec-sync-specs/SKILL.md`，不预先同步。

### 工程与交付

按条件使用机器级 Superpowers 插件。跳过默认的 `brainstorming`、`writing-plans`、`executing-plans` 和 `finishing-a-development-branch`，避免重复规划和确认。

- 遇到故障用 `superpowers:systematic-debugging` 查根因。可测试的行为变更用 `superpowers:test-driven-development`，先见目标失败再修复。
- 交付代码前由主 Agent 用 `superpowers:requesting-code-review` 发起新上下文只读审查。审查者不再派发。收到意见用 `superpowers:receiving-code-review` 核实并处理。
- 声明完成前用 `superpowers:verification-before-completion` 实测当前版本。交付或请求验收报告时读取并使用 `.agents/skills/ordo-acceptance-report/SKILL.md`。讨论和普通进度查询不触发报告。
