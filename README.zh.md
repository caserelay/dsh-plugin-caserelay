# CaseRelay for DeepSeek Harness

[English](./README.md) · **简体中文**

CaseRelay 是基于 TypeScript 开发的 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）插件，在 DSH 会话中调度 AI 用例生成和浏览器测试。用例、业务规则和测试报告与 [CaseRelay Hub](https://github.com/caserelay/hub) 共用 Markdown 格式。

## 本地开发

本地开发使用 Node.js 24.24.0 和 pnpm 12.31.0。[package.json](./package.json) 将 DSH CLI 和 SDK 统一锁定为 `0.4.1-alpha.1`，后续请一并升级。宿主版本要求为 `>=0.4.0-rc.1`，不设上限。升级 DSH 时请验证插件加载和工作区文件读取。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

[开发脚本](./scripts/dev.ts) 监听 Client 和 Host 的构建变化，通过 `link:` 注册当前仓库，在独立配置下启动 DSH Web。开发目录默认为 `~/.dsh-caserelay-dev`，可通过 `CASERELAY_DEV_HOME` 修改。

开发服务优先使用 `127.0.0.1:3080`，端口被占用时自动分配空闲端口。传入 `--port 4000` 可指定首选端口，`--port 0` 始终动态分配，`--no-open` 禁止自动打开浏览器。

浏览器联调依赖 Ego Lite。DSH 宿主进程需能从 `PATH` 找到 `ego-browser` 命令，当前会话需能调用同名 Skill。本地自动化测试无需启动浏览器或连接模型。

## 技术架构

| 模块 | 职责 |
| --- | --- |
| [Client](./src/client/index.tsx) | 注册 React 面板和侧栏入口，订阅 DSH 会话事件，管理执行队列 |
| [翻译资源](./locale/) | DSH 从 `meta` 读取插件名称和描述。[客户端](./src/client/i18n/) 只注册 `ui`，跟随 DSH 的语言设置，其他语言回退到英文。 |
| [Host](./src/host/index.ts) | 注册 `/caserelay` 命令及 `caserelay_submit_drafts`、`caserelay_submit_result` 工具，校验工作区文件，保存任务和报告 |
| [共享逻辑](./src/shared/) | 解析 Markdown，处理规则引用，生成复测计划，合并历次复测结果并计算批次结论 |
| [类型定义](./src/types/) | 定义 DSH 接口及 Client 与 Host 共用的数据结构 |

[执行队列](./src/client/tasks/queue.ts) 随面板挂载，逐条派发用例。面板关闭后，[侧栏](./src/client/tasks/activity.ts)仍可跟踪已发出的请求，下一条用例需等面板重新打开后才能派发。

修改文案时同步维护[中文](./locale/zh.json)和[英文](./locale/en.json)。界面翻译键的类型由两份文件共同推导。`pnpm check` 检查两种语言的键是否一致、文案是否为空、占位符是否匹配。系统消息通过 [msg 和 MessageError](./src/shared/messages.ts) 传递翻译键和参数，面板用 `t.message` 按当前语言显示。提示词、Markdown、执行记录和外部诊断信息保持原文。

## 工作区数据

| 路径 | 内容 |
| --- | --- |
| `config/env/` | `default.json` 中的站点配置及各环境的 `baseURL` |
| `docs/cases/`、`docs/rules/` | 通过相对路径关联的 Markdown 用例和业务规则 |
| `docs/reports/env/<environment>/` | 用例报告、归档截图和批次汇总 |
| `.caserelay/` | 仅保存在本机的任务计划、执行回执和临时截图 |

[报告格式](https://github.com/caserelay/hub/blob/main/docs/guide/report-format.md)采用扁平的 YAML Frontmatter。插件为用例明细和批次汇总写入 `source: plugin`，按需保存执行编号、计划步骤、规则快照及前置条件和清理异常。读取 `source: script` 时支持脚本位置 `testLocation`、执行次数 `attempts` 和公共字段 `reportUrl`。旧文件缺少 `source` 时在读取时推断来源。

[本地校验器](./src/shared/report-fields.ts)与 [Hub 的字段定义](https://github.com/caserelay/hub/blob/main/.vitepress/shared/report-fields.ts)保持同步。插件只对校验错误做本地化，字段规则保持一致。构建插件无需检出 Hub。

复测通过 `originalBatchId` 指向首次执行。插件与 Hub 按环境、平台和完整的 `caseKey` 关联结果。修改这些字段或文件路径时，应同步补充 [Hub 兼容性测试](./tests/unit/hub.test.ts)。

[团队协作计划](./docs/design/team-collaboration.md)采用独立的私有数据仓库，每个业务项目维护一份。当前由成员手动通过 Git 同步，规划中的插件同步功能也可在未部署 Hub 时使用。

## 构建与测试

[Vite](./vite.config.ts) 将 Client 构建为 DSH 模块加载器可识别的 `dist/client.js`，将 Host 构建为 ES 模块 `dist/host.js`。Client 与 DSH 共用 React 和 UI 组件。产物测试直接读取 `dist/`，源码变更后需先重新构建。

| 命令 | 用途 |
| --- | --- |
| `pnpm check` | 依次执行 ESLint、类型检查、双端构建和全部测试 |
| `pnpm test:unit` | 直接针对源码运行[单元测试](./tests/unit/) |
| `pnpm build && pnpm test:bundle` | 重新构建并验证[插件注册和示例数据](./tests/bundle/) |
| `pnpm format` | 使用 ESLint 修复代码排版 |

## 版本发布

发布前先运行 `pnpm check`。如需在本地检查包内容，可运行 `pnpm pack --out caserelay.tgz`。

`pnpm release` 会构建插件，使用 `changelogen` 更新版本号和变更日志，**发布到 npm**，然后推送发布提交和 Git 标签。

[技术设计](./docs/design/index.md) · [更新日志](./CHANGELOG.md) · [MIT 许可证](./LICENSE)
