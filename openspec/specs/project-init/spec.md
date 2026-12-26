# Project Init Specification

## Purpose

为本地通用、前端、后端和全栈项目建立可随源码保存的 Codex 工作规则。初始化只作用于启动目录，保留业务文件、用户级工具配置和 Git 状态，支持检查结果及中断后重试。

## Requirements

### Requirement: 初始化入口与类型选择
系统 SHALL 支持 `ordo init` 与显式 `--type`，类型为 general、frontend、backend、fullstack 之一。帮助不访问项目，类型推荐不执行项目脚本。

#### Scenario: 首次运行
- **WHEN** 用户在可交互终端未指定类型
- **THEN** 展示目标真实路径及四项选择，允许改变依赖信号推断的预选项

#### Scenario: 参数错误
- **WHEN** 无终端首次未指定类型，或参数无效、重复或带多余路径
- **THEN** 返回 2 且不改动目标

### Requirement: 机器工具与项目资源
系统 SHALL 检查机器级 Codex、OpenSpec、Superpowers 必需资源，在隔离目录生成并验证 OpenSpec 项目技能。初始化本身不得启动模型、安装依赖、改动用户级技能或操作 Git 历史与索引。

#### Scenario: 成功初始化
- **WHEN** 在非 Git 目录或独立仓库根指定有效类型，工具和目标通过检查
- **THEN** 生成项目配置、唯一根指令区、通用、阶段及相应专项规则、七项 OpenSpec 技能以及验收报告和项目重建两项 Ordo 技能
- **AND** 回读配置、技能、根目录和文件，确认再次规划无写入后返回 0

#### Scenario: 依赖异常
- **WHEN** 缺必要工具或隔离输出缺件、来源歧义、存在未知文件
- **THEN** 报告原因并以 3 停止，不发布候选文件

#### Scenario: 按阶段分发规则
- **WHEN** 初始化四种受支持类型之一
- **THEN** 根指令均可按需找到 common.md、openspec.md 与 delivery.md。仅所选类型需要的前端、后端和跨端规则随项目分发

#### Scenario: 共享重建技能
- **WHEN** 以 general、frontend、backend 或 fullstack 初始化
- **THEN** `.agents/skills/ordo/ordo-rebuild/` 下的 `SKILL.md` 和 `agents/openai.yaml` 均为受管文件，策略中 `allow_implicit_invocation` 为 false。重复初始化跳过相同文件
- **AND** 生成的根指令和工程规则不增加重建要求

#### Scenario: 首次安装重建技能时中断
- **WHEN** 初始化或升级首次安装重建技能，在两份文件写入之间中断
- **THEN** 调用策略已就位，技能正文尚未发布，重跑可补齐正文

#### Scenario: 已有项目的重建技能
- **WHEN** 已接入项目缺少重建技能的任一文件或保留可识别的旧版
- **THEN** `ordo check` 列出待处理路径，`ordo update --dry-run` 预览新增或升级且零写入，`ordo update` 补齐或升级，重跑不重写相同文件
- **AND** 若项目内有同名冲突或文件存在未知定制，检查和预览报告冲突，初始化和升级均保留原件且不写入其他文件

#### Scenario: 按来源分组并保持项目独立
- **WHEN** 任一受支持项目类型首次成功初始化
- **THEN** 两项项目技能分别写入 `.agents/skills/ordo/ordo-acceptance-report/` 和 `.agents/skills/ordo/ordo-rebuild/`，声明名与各自末级目录一致，分组目录自身没有 `SKILL.md`
- **AND** 根指令受管区引用 `.agents/skills/ordo/ordo-acceptance-report/SKILL.md`，七项 OpenSpec 技能及标记沿用官方路径，不在项目中安装或要求用户级技能

#### Scenario: 初始化遇到旧技能或分组目录占用
- **WHEN** 旧版平铺目录尚在，或分组路径是链接、文件或本身声明为技能
- **THEN** 返回 3，说明涉及的路径且零写入。可迁移的已接入项目提示先运行 `ordo update --dry-run`，不由初始化移动原件或另建副本

#### Scenario: 保留独立技能
- **WHEN** 目标已有合法的其他技能，包含分组目录下未列入受管清单的独立技能，名称和路径均未冲突
- **THEN** 原件保持不变，只安装清单内的资源，重跑不重写相同文件

### Requirement: 已有内容与恢复
系统 SHALL 先做完整预检，保护用户文件、工作区边界、权限和已有类型。冲突时不得覆盖，重复运行只补缺失项。

#### Scenario: 已有正文
- **WHEN** 需要追加根指令或项目级技能作用域
- **THEN** 一次展示待合并差异，确认后保留原字节，拒绝或无终端时返回 3 且零写入

#### Scenario: 重试与冲突
- **WHEN** 当前内容与计划一致，或仅缺少部分受管文件
- **THEN** 不重写相同文件，仅补齐缺失项，发现人工改动或不兼容模板时停止并报告

#### Scenario: 执行异常
- **WHEN** 发生发布、回读失败或用户中断
- **THEN** 普通运行失败返回 1，中断返回 130，保留已完成项和无法核实的旧暂存区，不误报成功

### Requirement: 识别主目录中的独立项目
初始化 MUST 拒绝用户主目录本身和上级 Git、Ordo 或 OpenSpec 工作区。仅用户主目录的普通 .git 目录只含可辨认的工具元数据时，不应阻断下方独立项目。

#### Scenario: 主目录只有工具元数据
- **WHEN** 主目录的 .git 仅包含 gk 工具目录，用户在其下的独立项目执行初始化
- **THEN** 继续预检并保持主目录元数据不变

#### Scenario: 元数据目录自身
- **WHEN** 目标是主目录中的 .git 本身或其后代目录
- **THEN** 即使仅有工具元数据也拒绝初始化，保持原件不变

#### Scenario: 上级含仓库标识
- **WHEN** 主目录 .git 有 Git 结构或为工作树指针，或更近上级有工作区标识
- **THEN** 指明上级根，保留所有文件并停止
