# Ordo CLI 维护说明

本仓库是 macOS 本地 CLI，提供 `ordo init` 和 `ordo update`。以 `openspec/specs/` 为现行规格，`docs/` 中的首版设计和验收结论保留历史背景。修改共享规则时同时核对 `templates/` 与本项目受管区、规则及自定义技能，不手改官方 OpenSpec 技能。

- 在 Node.js 24.12 以上的 24.x 上运行 `npm run typecheck` 和 `npm test`。对涉及命令行为的改动用独立临时目录验证新入口、重跑及失败分支。真实模型会话与自动化测试分开。
- 发布新模板时，在 `src/init/releases.ts` 中追加四类项目渲染结果的新指纹，保留旧记录。验证旧版升级、定制保留以及预览零写入。
- 提交前运行 `openspec validate --all --strict --no-interactive`，检查 Git 差异和相关验收证据。不要在真实业务目录造样。初始化与升级命令本身不创建仓库、不提交、不启动模型。

## 人工体验验收模式（仅限本仓库开发）

本项目的需求具有开放性和探索性，最终效果由用户实际体验后判断。本节仅适用于开发 Ordo CLI 自身，不改变 CLI 功能，也不写入模板或下游项目。上方维护说明、下方 Ordo 受管区及其引用的规则与本节冲突时，以本节为准。

- 按需求完成实现，确保代码逻辑合理，避免明显的实现错误。
- 除非用户明确要求，不主动编写或运行测试，不启动应用进行功能验证，也不使用浏览器、截图或自动化工具验证效果。
- 不自行制定主观体验的验收标准，不根据假设的用户反馈反复优化。
- 实现完成后，说明主要改动和体验入口，结束当前任务，交由用户体验验收。等待用户反馈后再开始下一轮修改。

<!-- ordo:init:v1:start -->
## Codex 协作约定

开始任务先读 `.ordo/rules/common.md`，按实际影响加载专项规则。用户决定产品方向并按效果验收。Codex 负责分析、按需规划、设计、实现、验证修复、独立审查和本地交付。

### 按用户意图选择流程

- 只问现状或讨论时保持只读。简单问题直接回答，项目探索使用 `.agents/skills/openspec-explore/SKILL.md`。
- 只要求正式方案时，查重并使用 `.agents/skills/openspec-propose/SKILL.md`。提出推荐、影响及验收场景后停在规划阶段。称赞方案不算授权实施。
- 已授权的常规提案修订，按 OpenSpec CLI 的状态和指引核对关联工件，仅更新方案。用户明确选用 `.agents/skills/openspec-update-change/SKILL.md` 时按该交互流程逐项确认。
- 明确要求开发、修复或交付时，在授权范围内自主推进到本地提交。常规技术选型、实现步骤、任务分工和代码审查由 Codex 决定。仅在重大设计分歧、影响业务方向的决策、不可逆高风险操作或确实无法自行解决的阻塞处询问用户。
- 实施前自主判断行为契约是否变化并简述理由。恢复既有行为或契约不变的维护直接开发和验证。契约变化时优先更新已有规格，独立新能力才新建规格，按复杂度规划。独立审查复核判断。
- 涉及 OpenSpec 时先读项目版 `.agents/skills/openspec/SKILL.md`。已授权实施已有变更时参考 `.agents/skills/openspec-apply-change/SKILL.md` 的状态和任务规则，按证据恢复。若宿主选中用户级同名技能，报告实际来源并核对项目版。
- 验证和独立审查通过后，仅对已完成的正式变更同步规格并归档。参考 `.agents/skills/openspec-archive-change/SKILL.md` 和 `.agents/skills/openspec-sync-specs/SKILL.md`，只同步一次。技术归档不代表用户验收。
- 按可独立理解、验证和回退的结果自动本地提交。先核对项目格式和检查脚本，遵循 Conventional Commits，保护用户已有修改，默认不推送。大型需求需要提前评审时，可按通用规则单独提交提案。

### 工程与交付

使用机器级 Superpowers。故障先用 `superpowers:systematic-debugging` 查根因，行为变化用 `superpowers:test-driven-development` 做回归。主 Agent 使用 `superpowers:requesting-code-review` 发起新上下文只读审查，用 `superpowers:receiving-code-review` 核实并处理意见。审查者不再派发。

开发交付前用 `superpowers:verification-before-completion` 实测当前版本。交付或用户索要验收报告时读取 `.agents/skills/ordo-acceptance-report/SKILL.md`。日常在对话中简述结果，复杂任务或明确要求完整报告时逐项说明。仅索要报告时只核实已有证据。跳过重复的 `brainstorming`、`writing-plans`、`executing-plans` 和 `finishing-a-development-branch` 默认流程。
<!-- ordo:init:v1:end -->
