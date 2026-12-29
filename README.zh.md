# CaseRelay for DeepSeek Harness

[English](./README.md) · **简体中文**

CaseRelay 是一款面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的 Web 自动化测试插件。从 Jira 工单或 PRD 生成 Markdown 用例，审核后交给 AI Agent 通过 Ego Lite 执行，在同一面板逐步核对预期、实际结果和截图。

## 核心特性

- **AI 编写用例**　结合需求和已有用例生成草稿，标出待确认事项。对比修改后，只保存选中的用例。
- **用例管理**　按 Jira 工单组织需求验收，按业务模块维护稳定回归。可将验收用例转为关联的回归用例。
- **业务规则**　在分组标题旁编辑 Markdown 规则。跨组执行或中途恢复时，每条用例只使用所属分组在任务创建时的规则。
- **批量执行**　按环境和平台执行单条用例、所选用例或整张 Jira 工单。整批用例可共用一段追加提示词，支持暂停、继续和中断后恢复。
- **验收报告**　在用例详情查看最新报告和各环境、平台的执行历史，也可按批次查看结果、复测失败用例。大图预览支持用左右方向键切换步骤，对照截图查看操作、预期和实际结果。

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
3. 在「用例」中选择执行范围。整单和整组均包含对应目录下的全部用例，不受筛选和分页影响。
   - **全部用例**　打开单条用例，或勾选多条后点击「批量执行」。
   - **需求验收**　点击 Jira 编号右侧的「执行整单」，可另行勾选关联回归用例。
   - **稳定回归**　点击业务模块和子功能右侧的「执行整组」，例如 `tasks / remove`。
4. 选择环境和平台，确认执行范围后开始执行。离开批量执行页会清空未提交的批次。已提交的任务可在「任务」中查看。保持面板打开，完成后在「报告 → 验收报告」查看结果。

用例保存在 `docs/cases/`，环境配置保存在 `config/env/`，报告、实际观察和原始截图保存在 `.caserelay/`。分享前请核对内容。

### 业务规则

在「需求验收」或「稳定回归」列表点击分组旁的「业务规则」，填写标题和 Markdown 正文。每组可选一份规则，按目录保存到 `docs/rules/jira/JJSTD-12345.md` 或 `docs/rules/regression/tasks/remove.md`。用例详情和批量执行页可在提交前核对规则。修改仅对新任务生效。使用同一项目构建 CaseRelay Hub 即可展示规则。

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
