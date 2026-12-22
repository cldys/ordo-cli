## Why

本机用户主目录的 .git 仅存工具元数据。Git 不认为它是仓库，但 init 将其下所有项目误判为嵌套仓库，导致本项目无法直接复验。

## What Changes

- 仅当用户主目录的 .git 是可安全确认的普通工具元数据目录时继续检查。
- 保持对真实仓库、工作树指针、普通上级目录标识、其他工作区和主目录自身的保护。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `project-init` 细化用户主目录下项目的工作区边界。

## Impact

只影响工作区边界检查，不修改上级文件，不执行 Git 命令。
