# CaseRelay for DeepSeek Harness

[English](./README.md) · **简体中文**

CaseRelay 是一款面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的 Web 自动化测试插件。从 Jira 工单、PRD 或开发人员整理的测试清单生成 Markdown 用例，审核后交给 AI Agent 通过 Ego Lite 执行，在同一面板逐步核对预期、实际结果和截图。

## 核心特性

- **AI 编写用例**　结合需求和已有用例生成草稿，标出待确认事项。对比修改后，只保存选中的用例。
- **用例管理**　按 Jira 工单组织需求验收，按业务模块维护稳定回归。可将验收用例转为关联的回归用例。
- **业务规则**　集中维护 Markdown 规则，按用例设置默认规则，也可在单次或批量执行时临时追加。
- **批量执行**　按环境和平台执行单条用例、所选用例或整张 Jira 工单。整批用例可共用一段追加提示词，支持暂停、继续和中断后恢复。
- **验收报告**　在用例详情查看最新报告和各环境、平台的执行历史，按批次查看验收结论和历次复测记录。大图预览支持用左右方向键切换步骤，对照截图查看操作、预期和实际结果。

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
2. 在 DSH 中配置模型，打开「环境 → 依赖检查」。确认当前会话能调用 `ego-browser` Skill，且 DSH 能找到 `ego-browser` 命令。Ego Lite 无需提前启动。
3. 在「用例」中选择执行范围。整单和整组均包含对应目录下的全部用例，不受筛选和分页影响。
   - **全部用例**　打开单条用例，或勾选多条后点击「批量执行」。
   - **需求验收**　点击 Jira 编号右侧的「执行整单」，可另行勾选关联回归用例。
   - **稳定回归**　点击业务模块和子功能右侧的「执行整组」，例如 `tasks / remove`。
4. 选择环境和平台，确认执行范围后开始执行。离开批量执行页会清空未提交的批次。已提交的任务可在「任务」中查看。保持面板打开，完成后在「报告 → 验收报告」查看结果。

### 浏览器依赖

执行用例、复测或读取 Jira 链接前会自动检查依赖。缺少依赖时可按弹窗指引安装并重新检查。仅用正文或附件生成用例、编辑用例和查阅报告无需浏览器。

- 安装 [Ego Lite](https://lite.ego.app/)，完成首次设置后重启 DSH。若仍找不到命令，在终端运行 `ego-browser skill`，确认 DSH 的 `PATH` 包含该命令所在目录。
- 若当前会话缺少 Skill，可在项目根目录运行 `npx skills add citrolabs/ego-lite --skill ego-browser`，再重新打开会话。详见[官方安装说明](https://github.com/citrolabs/ego-lite#quick-start)。

依赖检查在本地完成。可选的「浏览器实测」会向当前 DSH 会话发送请求，让 Agent 在独立空间访问 TodoMVC 并截图。

### 与 Hub 共享

在插件中打开 [Hub](https://github.com/caserelay/hub) 项目根目录，或将下列目录按原路径合入 Hub。环境配置放在 `config/env/`，各成员自行维护本地覆盖项。

| 目录 | 内容 |
| --- | --- |
| `docs/cases/`、`docs/rules/` | Markdown 用例和业务规则，按相对路径引用 |
| `docs/reports/env/<环境>/` | 单条明细、同目录的 `assets/` 原始截图，多条执行另有 `batches/` 汇总 |

复测明细通过 `originalBatchId` 指向首次执行。插件和 Hub 按环境、平台和完整 `caseKey` 还原历史与整单结论。分享时保留原批次、复测和附件的相对路径，提交前检查截图和规则快照。

`.caserelay/` 只留在本机，包含任务、追加提示词、回执和临时截图。旧版 JSON 报告仍可在原工作区查看，不会自动转换。插件不会自动提交或发布。

### 附上测试清单

开发人员可在业务代码仓库中安装 [cr-code-to-checklist](https://github.com/caserelay/skills)，让 Agent 从代码变更生成可上传的 `.md` 附件。

```bash
npx skills add caserelay/skills --skill cr-code-to-checklist
```

在 Agent 中输入 `$cr-code-to-checklist 为 DEMO-1234 根据当前未提交改动生成测试清单`，将生成的 `DEMO-1234-test-checklist.md` 交给测试人员。也可自行编写清单，格式不限。

```md
# 编辑待办
Jira: DEMO-1234

- 修改标题后按 Enter，显示新标题，完成状态不变。
- 修改标题后按 Escape，保留原标题。
- 待确认：标题是否有长度限制？
```

在「用例 → 生成用例」点击「添加附件」，可多选 UTF-8 编码的 Markdown 或 TXT 文件，每份最大 256 KiB。正文可留空，也可补充测试重点。点击「生成草稿」时才会将附件上传到当前 DSH 会话。提交前可逐个移除。

需求验收需要 Jira 编号或链接。若表单为空，插件可从附件的 `Jira:` 行预填唯一的工单编号。编号仅用于归档。稳定回归选择业务模块和子功能即可。

仅提供完整链接时，Agent 通过 Ego Lite 读取工单。已有正文或附件时，需勾选「同时读取 Jira 工单」才会访问链接。AI 会参考已有用例，审核并保存选中的草稿后才写入项目。

### 执行范围

默认提示词只约束任务范围、环境核对、数据隔离、取证、清理和结果回传。具体操作与预期写在用例中，共用的判断标准放在业务规则里。本轮临时要求可填写在「追加提示词」中。

### 任务控制

在「任务」中点击「暂停」，当前用例执行完后暂停。点击「终止」会停止本批次后续派发，并中断当前用例或撤回它在 DSH 中的排队消息。若一直显示「终止中」，请切回原会话，点击「重试终止」。

### 异常复测

在「任务」中展开待核实的用例。「重新核对」只读取已有回执和截图。「重新执行」会单独重跑该用例，沿用本轮环境、平台、业务规则和追加提示词。原批次保持暂停，点击「继续」才会执行剩余用例。

在「报告 → 异常报告」勾选同一原批次中失败或阻塞的用例，点击「批量复测」。核对范围，按需追加本轮提示词，再点击「开始复测」。复测沿用原环境和平台。默认沿用原批次规则快照，取消勾选后可使用当前默认规则并重新追加。用例或环境配置已变更时，请重新发起验收。

每轮复测独立保存报告和截图。在「验收报告」可跳转到原报告和历次复测。整单结论按原计划逐条取最新有效结果，全部应执行用例通过后才显示通过。计划跳过的用例单独统计。

### 业务规则

1. 在「用例 → 业务规则」选择或输入分组，填写规则标题和 Markdown 正文。各组从 `RULE-0001.md` 开始，按组内最大编号加一。修改标题保留原路径。
2. 新建或编辑用例时多选默认规则。可选字段 `rules: [pricing/RULE-0001, cart/RULE-0001]` 保存相对 `docs/rules/` 的路径，省略 `.md`。换组会重新编号并更新用例，删除前需要先解除引用。
3. 单条、整单、整组和勾选批量执行时可追加本次共用规则。每条用例按完整路径合并去重，任务保存快照供恢复和查看报告，追加规则不会写回用例。

Hub 展示同一份规则库和引用关系。旧项目请将原目录规则移入分组并编号，给各适用用例补上引用，再在 Hub 中运行 `pnpm cases:check`。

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
