# CaseRelay for DeepSeek Harness

**English** · [简体中文](./README.zh.md)

CaseRelay is a browser testing plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). Turn Jira issues or product requirements into Markdown test cases, review the drafts, and let an AI agent run them in Ego Lite. Compare expected and actual results alongside screenshots for each step.

## Features

- **AI-assisted authoring.** Generate drafts from requirements and existing cases. Review open questions, compare changes, and save only the cases you select.
- **Case management.** Organize acceptance tests by Jira issue and regression tests by feature. Create a linked regression case from an acceptance case.
- **Business rules.** Edit a shared Markdown rule from a group header. Each case uses its own group's rule, even when you resume a mixed batch.
- **Batch execution.** Choose an environment and platform for a single case, a selection, or an entire Jira issue. Add instructions once for every case in the batch. Pause, resume, or recover an interrupted run.
- **Test reports.** Browse a case’s history across environments and platforms, review runs by batch, and retest failed cases. Use the arrow keys in full-size preview to compare each screenshot with its action, expected result, and actual result.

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
3. Choose what to run under **Cases** (用例). Whole issues and groups include every case in the corresponding directory across all pages and filters.
   - **All cases** (全部用例) — Open one case or select several and click **Run batch** (批量执行).
   - **Acceptance** (需求验收) — Click **Run entire issue** (执行整单) next to a Jira key. Linked regression cases are optional.
   - **Regression** (稳定回归) — Click **Run entire group** (执行整组) next to a module and feature such as `tasks / remove`.
4. Choose an environment and platform, review the scope, and start the run. Leaving the batch page discards an unsubmitted batch. Track submitted runs under **Tasks** (任务). Keep the panel open until the run finishes, then open **Reports → Acceptance reports** (报告 → 验收报告).

The project stores cases in `docs/cases/`, environment settings in `config/env/`, and reports, agent observations, and original screenshots in `.caserelay/`. Review the contents before sharing.

### Business rules

Each Jira issue or regression group can have one optional file, such as `docs/rules/jira/JJSTD-12345.md` or `docs/rules/regression/tasks/remove.md`. The plugin saves a frontmatter `title` and a Markdown body. Review the rule on the case or batch page before starting. Edits apply to new tasks. CaseRelay Hub displays the same files when built from the project.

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
