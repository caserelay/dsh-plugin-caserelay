# CaseRelay for DeepSeek Harness

**English** · [简体中文](./README.zh.md)

CaseRelay is a browser testing plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). Turn Jira issues or product requirements into Markdown test cases, review the drafts, and let an AI agent run them in Ego Lite. Compare expected and actual results alongside screenshots for each step.

## Features

- **AI-assisted authoring.** Generate drafts from requirements and existing cases. Review open questions, compare changes, and save only the cases you select.
- **Case management.** Organize acceptance tests by Jira issue and regression tests by feature. Create a linked regression case from an acceptance case.
- **Batch execution.** Pick an environment and platform, then run a single case, a selection, or an entire Jira issue. Pause, resume, or recover an interrupted run.
- **Report playback.** Review results by batch, replay screenshots in order, and reopen a failed case for retesting.

## Installation

To try the plugin or work on the code in an isolated profile, skip to [Local development](#local-development). The commands below install CaseRelay in your regular DSH Web profile.

### From source

The current source supports DSH `^0.4.0-rc.1`. We recommend Node.js 24.24.0 and pnpm 12. Run these commands from the repository root. The project includes the DSH CLI.

```bash
pnpm install --frozen-lockfile
pnpm pack --out caserelay.tgz
pnpm exec dsh plugin --profile web add ./caserelay.tgz
pnpm exec dsh web
```

### From npm

[Version 0.2.1 on npm](https://www.npmjs.com/package/@caserelay/dsh-plugin-caserelay/v/0.2.1) declares compatibility only with DSH `0.3.0-rc.5`. If you use that version of the DSH CLI, install the published package directly.

```bash
dsh plugin --profile web add @caserelay/dsh-plugin-caserelay@0.2.1
dsh web
```

## Quick start

1. Open **CaseRelay** in the DSH sidebar and select **Try the demo** (一键体验) to load 21 [TodoMVC](https://demo.playwright.dev/todomvc/#/) test cases.
2. Configure a model in DSH, start Ego Lite locally, and make sure the agent can use `ego-browser`. Run **Environment → Connection check** (环境 → 连接检查).
3. Open a case under **Cases → Test cases** (用例 → 测试用例), select an environment and platform, and start the run. Keep the panel open until it finishes, then open **Reports → Acceptance reports** (报告 → 验收报告).

The project stores cases in `docs/cases/`, environment settings in `config/env/`, and reports and screenshots in `.caserelay/`. Check for sensitive data before sharing.

## Local development

With Node.js 24.24.0 and pnpm 12, start the development server from the repository root.

```bash
pnpm install
pnpm dev
```

The development server uses an isolated home at `~/.dsh-caserelay-dev` and supports hot reload for both Client and Host. It starts at `http://127.0.0.1:3080` and picks a free port if needed. Set `CASERELAY_DEV_HOME` to change the development home.

| Command | Purpose |
| --- | --- |
| `pnpm dev --port 4000` | Prefer a specific port. Pass `--port 0` to always request a free port. |
| `pnpm dev --no-open` | Start the server without opening a browser. |
| `pnpm test:unit` | Run unit tests. |
| `pnpm build` | Check types and build the Client and Host. |
| `pnpm check` | Run ESLint, type checking, the build, and all tests. |

[Technical design (Chinese)](docs/design.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)
