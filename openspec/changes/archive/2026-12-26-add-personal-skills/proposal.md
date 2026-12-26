# Proposal

## Why

用户经常要求 AI 先用自己的话复述需求。把这一沟通习惯随个人环境安装一次，就能在尚未接入 Ordo 的项目和日常讨论中使用，也能避免为每个项目维护一份副本。

## What Changes

- 增加独立的 `ordo skills list/install/update/uninstall` 命令组，管理当前用户主动安装的 Ordo 通用技能。只从本机随附的清单取材，所有写操作支持 `--dry-run`。
- 在 `~/.agents/skills/ordo/<名称>/` 管理受管副本。保护同名个人技能、定制、未知来源和其他工具的资源。保持项目命令的写入边界。
- 首项个人技能为 `ordo-restate`。显式调用后结合对话复述需求，区分用户已确认的内容、推断和疑问，复述后停止。核心指令可作为独立 Prompt 使用。
- 本版不引入远程仓库、第三方包管理、后台更新、跨设备同步或第二批假设技能。

## Capabilities

### New Capabilities

- `personal-skills` 定义用户级清单、安装、升级、卸载与内容保护。
- `requirement-restatement` 定义需求复述的输入、输出和停止条件。

### Modified Capabilities

无。现有项目命令仍不改动用户级技能，生成的项目工作流也不要求安装个人技能。

## Impact

扩展启动器与 CLI 的帮助、命令分派和 README，增加个人级模板、受管版本记录及用户目录内的文件操作。运行个人命令无需当前项目升级或初始化。

## Delivery sequence

两项变更共同支持 Ordo 的个人协作体系。按以下顺序交付，每一批的检查和审查跟随该批成果。

| 顺序 | 变更 | 可独立核对的结果 |
| --- | --- | --- |
| 1 | `group-project-skills` | 能按真实技能目录识别正文、附件和同名来源，暂不改变已有输出路径 |
| 2 | `group-project-skills` | 新项目采用分组目录，已有项目可预览、升级及恢复 |
| 3 | `add-personal-skills` | `ordo-restate` 提供可单独使用的 Prompt 和显式调用策略 |
| 4 | `add-personal-skills` | 用户可独立管理个人技能，项目命令仍不写个人环境 |

第 3 批可独立准备，第 4 批复用第 1 批的识别能力和第 3 批的模板。详见[命令设计与核心 Prompt](design.md)和[个人技能实施清单](tasks.md)。
