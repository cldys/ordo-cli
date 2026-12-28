# Ordo CLI

Ordo 是用于 macOS 的本地命令行工具。你可以给 Codex 安装跨项目复用的个人技能，也可以为一个项目配置研发规则、OpenSpec 和项目技能。两种用法彼此独立。

## 从源码安装

准备好 Git、npm 和 Node.js 24.x（至少 24.12），在存放工具的目录运行以下命令。

```zsh
git clone https://github.com/cldys/ordo-cli.git
cd ordo-cli
npm ci
export PATH="$PWD/bin:$PATH"
ordo init --help
```

看到用法说明后，即可在当前终端的任意目录使用 `ordo`。要让新终端也能找到命令，按 `pwd` 的输出将上面 `export` 中的 `$PWD` 换成源码目录的绝对路径，再把这一行加入 `~/.zshrc`。请保留源码目录，Ordo 直接使用其中的模板。

## 查看技能

在任意目录运行 `ordo skills`，只查看已安装的 Ordo 自研技能。无需先运行 `ordo init`。终端按用户级和项目级显示名称、调用方式和用途，用 `ordo skills | cat` 查看完整描述。

- **用户级**　`ordo-restate`，在项目外也能查看。
- **项目级**　`ordo-acceptance-report` 和 `ordo-rebuild`，兼容升级前的平铺目录。

总览不包含 OpenSpec 官方技能、Codex 内置技能和其他第三方技能。

| 调用方式 | 含义 |
| --- | --- |
| 自动 | Codex 可根据任务选用，也可用 `$技能名` 指定 |
| 手动 | 需要用 `$技能名` 明确调用 |
| 禁用 | 本地配置已关闭该技能 |

项目区从当前目录向上查找到最近的 `.git` 或 `.ordo/config.json`，也支持用户配置中的 `project_root_markers`。没有项目标记时只查看当前目录。

总览只读本地文件。单项开关来自用户的 `config.toml`，调用策略来自技能的 `agents/openai.yaml`。结果不保证当前会话已加载或会触发技能。若有文件无法核实，命令会提示路径并返回 `3`，无法确定的调用方式显示为 `—`。

## 管理个人技能

在任意目录运行，无需初始化项目或安装 OpenSpec、Superpowers。以需求复述技能为例，先预览安装位置，确认后再安装。

```zsh
ordo skills list
ordo skills install ordo-restate --dry-run
```

确认路径后执行 `ordo skills install ordo-restate`。在 Codex 对话中输入 `$ordo-restate`，它会复述刚讨论的需求，区分已确认的要求与推断，复述后停下。

| 命令 | 作用 |
| --- | --- |
| `ordo skills list` | 仅查看 Ordo 个人技能的用途、路径和安装状态 |
| `ordo skills install [名称]` | 安装指定技能，省略名称时补齐全部缺失项 |
| `ordo skills update [名称]` | 升级指定技能，省略名称时升级全部已安装的旧版 |
| `ordo skills uninstall ordo-restate` | 仅卸载点名的 Ordo 受管副本 |

安装、升级和卸载都可以在末尾加 `--dry-run` 预览。个人技能安装在 `~/.agents/skills/ordo/`，项目命令不会改动这里的文件。

## 接入项目

项目命令还需要 Codex CLI、支持项目级 Codex 技能的 OpenSpec CLI 和已启用的 Superpowers 插件。插件需包含 `systematic-debugging`、`test-driven-development`、`requesting-code-review`、`receiving-code-review` 和 `verification-before-completion`。

切换到要接入的**独立项目根目录**。使用 Git 工作树时在主工作树根目录运行。单仓全栈项目只需初始化一次。

```zsh
ordo init
ordo check
```

- `ordo init` 交互选择项目类型，也可以用 `ordo init --type frontend` 直接指定。可选值为 `general`（通用）、`frontend`（前端）、`backend`（后端）和 `fullstack`（全栈）。
- 初始化会写入 `AGENTS.md` 受管区、`.ordo/` 下的配置与规则、OpenSpec 配置和 `.agents/skills/` 下的项目技能。需要追加到已有指令或配置时会先询问。重跑只补缺，遇到差异会停止。
- `ordo check` 只读检查工具、规则、技能和规格。返回 `0` 表示检查通过，返回 `3` 时按提示核对缺项、冲突或待升级文件。

Ordo 命令本身不启动模型、不创建仓库、不提交或合并。初始化后，先将项目规范纳入本地 `main`，再在项目根新开 Codex 会话。只要求讨论时，Codex 保持只读。

每个独立需求都从本地 `main` 创建专属分支，在 `.worktrees/` 下单独开发，写正式方案时就开始隔离。请让主工作树检出 `main` 并保持干净。需求通过检查和审查、完成本地提交后，Codex 会逐个合入本地 `main`，安全移除对应工作树并保留分支，默认不推送。

要自行提交或合并，请说明“本次不提交”或“只提交，不合并”。遇到未解决的冲突或无法安全清理时，Codex 会保留工作树并说明恢复位置。

### 使用项目技能

| 在 Codex 对话中输入 | 作用 |
| --- | --- |
| `$ordo-acceptance-report` | 根据已有证据说明哪些场景通过、失败或未验证 |
| `$ordo-rebuild ../old-project` | 在当前目标项目中重建产品。Codex 只读访问独立的参考项目。需要兼容旧 API 或数据时请明确说明 |

## 升级项目规范

更新本机 Ordo 源码并在源码目录执行 `npm ci` 后，回到目标项目的主工作树，先妥善保留在途改动。运行 `ordo update --dry-run` 预览文件变动，确认后执行 `ordo update`，再用 `ordo check` 核对结果。将更新后的项目规范纳入本地 `main` 后再新开 Codex 会话，确保新工作树带上新规则。

- **保留定制**　将项目约定写在 `AGENTS.md` 受管区外，或追加在完整的官方规则末尾。升级会保留这些内容、独立规则和技能，以及业务规格和历史记录。
- **旧版技能路径**　升级会把 `.agents/skills/` 下的 `ordo-acceptance-report/` 和 `ordo-rebuild/` 移到 `.agents/skills/ordo/` 下。调用名不变，依赖旧路径的脚本和自定义引用需要手动更新。

## 冲突与恢复

- **项目文件**　预检发现冲突时整批不写。先备份并核对提示中的文件，保留定制后再预览。写入中断时，核对已完成项，排除原因后按原类型重跑初始化或重新预览升级。需要回退时从备份一起恢复受影响的文件和引用。
- **个人技能**　同名技能或手工改动可能阻止安装或升级。用 `ordo skills list` 核对来源。若显示待恢复，先备份正式目录和暂存目录。仅在正式路径不存在时，才可从暂存目录的 `old/` 恢复完整原件。不要覆盖已有内容，核实后移走残留并重新预览。

[技能说明](templates/skills/) · [项目规则](templates/rules/) · [行为规格](openspec/specs/)
