# Spec Delta

## MODIFIED Requirements

### Requirement: 机器工具与项目资源
系统 SHALL 检查机器级 Codex、OpenSpec、Superpowers 必需资源，在隔离目录生成并验证 OpenSpec 项目技能。初始化本身不得启动模型、安装依赖、改动用户级技能或操作 Git 历史与索引。

#### Scenario: 成功初始化
- **WHEN** 在非 Git 目录或独立仓库根指定有效类型，工具和目标通过检查
- **THEN** 生成项目配置、唯一根指令区、通用、阶段及相应专项规则、七项 OpenSpec 技能和一项验收报告技能
- **AND** 回读配置、技能、根目录和文件，确认再次规划无写入后返回 0

#### Scenario: 依赖异常
- **WHEN** 缺必要工具或隔离输出缺件、来源歧义、存在未知文件
- **THEN** 报告原因并以 3 停止，不发布候选文件

#### Scenario: 按阶段分发规则
- **WHEN** 初始化四种受支持类型之一
- **THEN** 根指令均可按需找到 common.md、openspec.md 与 delivery.md。仅所选类型需要的前端、后端和跨端规则随项目分发
