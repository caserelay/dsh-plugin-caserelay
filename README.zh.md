# CaseRelay for DeepSeek Harness

[English](./README.md) · **简体中文**

CaseRelay 是一款面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的 Web 自动化测试插件。从 Jira 工单或 PRD 生成 Markdown 用例，审核后交给 AI Agent 通过 Ego Lite 执行，在同一面板逐步核对预期、实际结果和截图。

## 核心特性

- **AI 编写用例**　结合需求和已有用例生成草稿，标出待确认事项。对比修改后，只保存选中的用例。
- **用例管理**　按 Jira 工单组织需求验收，按业务模块维护稳定回归。可将验收用例转为关联的回归用例。
- **批量执行**　按环境和平台执行单条用例、所选用例或整张 Jira 工单。支持暂停、继续和中断后恢复。
- **报告回放**　按批次查看结果，逐步回放截图，定位失败步骤并打开原用例复测。

## 安装方式

试用或参与开发可直接跳到[本地开发](#本地开发)。以下命令会将插件安装到常用的 DSH Web 配置。

### 从源码安装

当前源码支持 DSH `^0.4.0-rc.1`。推荐使用 Node.js 24.24.0 和 pnpm 12。在仓库根目录运行以下命令，无需全局安装 DSH CLI。

```bash
pnpm install --frozen-lockfile
pnpm pack --out caserelay.tgz
pnpm exec dsh plugin --profile web add ./caserelay.tgz
pnpm exec dsh web
```

### 从 npm 安装

[npm 上的 0.2.1](https://www.npmjs.com/package/@caserelay/dsh-plugin-caserelay/v/0.2.1) 仅声明兼容 DSH `0.3.0-rc.5`。使用该版本的 DSH CLI 时，可直接安装。

```bash
dsh plugin --profile web add @caserelay/dsh-plugin-caserelay@0.2.1
dsh web
```

## 快速体验

1. 在 DSH 侧栏打开 **CaseRelay**，点击「一键体验」，载入 [TodoMVC](https://demo.playwright.dev/todomvc/#/) 的 21 条示例用例。
2. 在 DSH 中配置模型，启动本机 Ego Lite 并确认 Agent 可使用 `ego-browser`。打开「环境 → 连接检查」验证连接。
3. 从「用例 → 测试用例」打开一条用例，选择环境和平台后执行。保持面板打开，完成后在「报告 → 验收报告」查看结果。

用例保存在 `docs/cases/`，环境配置保存在 `config/env/`，报告和截图保存在 `.caserelay/`。分享前请检查敏感信息。

## 本地开发

使用 Node.js 24.24.0 和 pnpm 12，在仓库根目录启动开发服务。

```bash
pnpm install
pnpm dev
```

开发服务使用独立目录 `~/.dsh-caserelay-dev`，支持 Client 和 Host 热更新。默认地址为 `http://127.0.0.1:3080`，端口被占用时自动切换。可通过 `CASERELAY_DEV_HOME` 更改开发目录。

| 命令 | 用途 |
| --- | --- |
| `pnpm dev --port 4000` | 优先使用指定端口，传 `--port 0` 始终动态分配 |
| `pnpm dev --no-open` | 启动服务但不自动打开浏览器 |
| `pnpm test:unit` | 运行单元测试 |
| `pnpm build` | 检查类型并构建 Client 和 Host |
| `pnpm check` | 执行 ESLint、类型检查、构建和全部测试 |

[技术设计](docs/design.md) · [更新日志](CHANGELOG.md) · [MIT 许可证](LICENSE)
