# Spec Delta

## ADDED Requirements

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
