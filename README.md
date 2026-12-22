# ordo-cli

在 macOS 的项目根运行 `ordo init`，为 Codex 配置研发规则、项目级 OpenSpec 和验收报告技能。当前仅提供 `init`，源码直接运行。

## 在本机使用

在要接入的项目根打开终端，直接运行以下命令。

```zsh
ordo init
```

本机的 `~/.local/bin/ordo` 已链接到 `~/code/custom-cli/ordo-cli/bin/ordo`。启动器优先为自身和子进程选择 Homebrew Node 24，保留终端和项目原本的 Node 版本。用 `ordo init --help` 查看用法。

| 运行方式 | 效果 |
|---|---|
| `ordo init` | 交互选择。回车接受预选，方向键改选，Esc 取消 |
| `ordo init --type general` | 通用规则，适用于命令、库、脚本或尚未选技术栈的项目 |
| `ordo init --type frontend` | 增加界面及交互规则 |
| `ordo init --type backend` | 增加服务端规则 |
| `ordo init --type fullstack` | 增加前端、后端、跨端联调规则 |

**在独立的项目根运行。** 单仓全栈只在仓库根执行一次。多个独立仓库分别初始化。类型记在 `.ordo/config.json`。重复运行会核对文件并补缺，已有文件有差异会停止。原有 `AGENTS.md` 或 OpenSpec 配置需要追加时，只询问一次，默认拒绝。写入时请暂停其他编辑。

完成后在目标项目中新开 Codex 会话。日常讨论仅需描述目标，例如“先讨论注销后保留 7 天还是 30 天”。新需求正式提案完成后，明确确认需求、架构和开工授权才会实施。交付时可要求业务验收报告。

## 环境和维护

- 需要 Node.js 24.12 以上的 24.x、可执行的 Codex CLI、支持 Codex 项目作用域的 OpenSpec CLI，以及机器上的 Superpowers 插件和设计指定的五项技能。缺失时命令会报告原因。
- 仅工具自身需要 npm 依赖。新克隆或依赖目录缺失时，在 `ordo-cli` 源码目录运行 `npm ci`。模板在 `templates/`，修改后下一次初始化直接读取。已接入项目会保留现有规则。
- `init` 不调用模型，不安装外部工具，不修改 Git、用户技能或全局入口。异常中断后先核对提示，再以原类型重跑。旧暂存区会保留并提示。
- 退出码 `0` 表示帮助或核验成功，`2` 表示参数错误，`3` 表示前置条件未满足、冲突或取消，`1` 表示执行或回读失败，`130` 表示中断。

## 验证

在源码目录运行 `npm run typecheck` 和 `npm test`。自动化测试依赖上述本机工具、Git 和 `/usr/bin/python3`，后者用于驱动真实终端。测试在独立临时项目中运行，不启动模型。真实会话按[宿主输入](tests/host/prompts.md)单独复验。

[设计](docs/init-design.md) · [决策](docs/init-decisions.md) · [验收标准](docs/init-acceptance.md) · [本机验收记录](docs/init-results.md)
