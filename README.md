# CaseRelay for DeepSeek Harness

**English** · [简体中文](./README.zh.md)

CaseRelay is a browser testing plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). Turn Jira issues, product requirements, or developer test checklists into Markdown test cases, review the drafts, and let an AI agent run them in Ego Lite. Compare expected and actual results alongside screenshots for each step.

## Features

- **AI-assisted authoring.** Generate drafts from requirements and existing cases. Review open questions, compare changes, and save only the cases you select.
- **Case management.** Organize acceptance tests by Jira issue and regression tests by feature. Create a linked regression case from an acceptance case.
- **Business rules.** Manage a shared Markdown library. Pick defaults per case and add rules to a single run or a batch.
- **Batch execution.** Choose an environment and platform for a single case, a selection, or an entire Jira issue. Add instructions once for every case in the batch. Pause, resume, or recover an interrupted run.
- **Test reports.** Browse a case’s history across environments and platforms, review batch results, and trace each retest back to the original report. Use the arrow keys in full-size preview to compare each screenshot with its action, expected result, and actual result.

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
2. Configure a model in DSH and open **Environment → Dependency check** (环境 → 依赖检查). CaseRelay checks the current agent's `ego-browser` skill and the Ego Lite command on the DSH host. Ego Lite can start on demand.
3. Choose what to run under **Cases** (用例). Whole issues and groups include every case in the corresponding directory across all pages and filters.
   - **All cases** (全部用例) — Open one case or select several and click **Run batch** (批量执行).
   - **Acceptance** (需求验收) — Click **Run entire issue** (执行整单) next to a Jira key. Linked regression cases are optional.
   - **Regression** (稳定回归) — Click **Run entire group** (执行整组) next to a module and feature such as `tasks / remove`.
4. Choose an environment and platform, review the scope, and start the run. Leaving the batch page discards an unsubmitted batch. Track submitted runs under **Tasks** (任务). Keep the panel open until the run finishes, then open **Reports → Acceptance reports** (报告 → 验收报告).

### Browser dependencies

CaseRelay checks dependencies before running cases, retesting, or reading a Jira link. If a check fails, follow the setup instructions and check again. Editing cases, reading reports, and drafting from text or attachments alone work without a browser.

- Install [Ego Lite](https://lite.ego.app/), complete onboarding, and restart DSH. If the command is missing, run `ego-browser skill` in a terminal and check the DSH host's `PATH`.
- If the skill is missing, run `npx skills add citrolabs/ego-lite --skill ego-browser` at the project root and reopen the session. See the [official setup instructions](https://github.com/citrolabs/ego-lite#quick-start).

The dependency check runs locally. The optional browser test sends a request to the current DSH session to open TodoMVC in an isolated space and take a screenshot.

### Share results with Hub

Open the [Hub](https://github.com/caserelay/hub) project root in the plugin, or merge the directories below into Hub at the same paths. Keep environment settings in `config/env/` and local overrides on each machine.

| Directory | Contents |
| --- | --- |
| `docs/cases/` and `docs/rules/` | Markdown cases and business rules linked by relative paths |
| `docs/reports/env/<environment>/` | Case reports with original screenshots in adjacent `assets/` directories and summaries under `batches/` for multi-case runs |

Each retest points to the first run through `originalBatchId`. Hub and the plugin match the environment, platform, and full `caseKey` to reconstruct history and the overall verdict. Share the original run, retests, and attachments together. Review screenshots and rule snapshots before publishing.

Keep `.caserelay/` local. It holds tasks, extra instructions, receipts, and temporary screenshots. Legacy JSON reports remain readable in the original workspace without automatic conversion. The plugin does not commit or publish files.

### Attach a test checklist

Developers can install [cr-code-to-checklist](https://github.com/caserelay/skills) in their application repository to turn code changes into a Markdown attachment.

```bash
npx skills add caserelay/skills --skill cr-code-to-checklist
```

Enter `$cr-code-to-checklist Prepare a checklist for DEMO-1234 from my uncommitted changes` in your agent and share the resulting `DEMO-1234-test-checklist.md` with the tester. Handwritten checklists also work.

```md
# Edit a task
Jira: DEMO-1234

- Press Enter to save the new title without changing completion status.
- Press Escape to keep the original title.
- Open question: Is there a title length limit?
```

In **Cases → Generate cases** (用例 → 生成用例), choose **Add attachments** (添加附件). Select one or more UTF-8 Markdown or TXT files up to 256 KiB each. Leave the text box blank or add testing priorities. You can remove individual files before clicking **Generate drafts** (生成草稿), which uploads the attachments to the current DSH session.

Acceptance cases require a Jira key or issue URL. On an empty form, the plugin can fill in a unique key from the `Jira:` lines in the attachments. A key alone only sets the destination. For regression, select a module and feature.

With just an issue URL, the agent reads it through Ego Lite. If you also provide text or files, select **Also read the Jira issue** (同时读取 Jira 工单) to include the issue. The agent checks existing cases to avoid duplicates. Only drafts you review and save are written to the project.

### Execution scope

The default prompt covers task scope, environment checks, data isolation, evidence, cleanup, and reporting. Define actions and expected results in the case, put shared criteria in business rules, and use extra instructions for run-specific requirements.

### Task controls

In **Tasks** (任务), **Pause** (暂停) takes effect after the current case. **Stop** (终止) prevents further dispatches in this batch and interrupts the active case or removes its queued message from DSH. If the task stays at **Stopping** (终止中), return to its original session and select **Retry stop** (重试终止).

### Retesting exceptions

For a **Pending verification** (待核实) result in **Tasks**, **Recheck** (重新核对) reads the existing receipt and screenshots again. **Rerun** (重新执行) creates a separate run for just that case, keeping its environment, platform, rules and extra instructions. A paused batch stays paused until you select **Continue** (继续).

Under **Reports → Exceptions** (报告 → 异常报告), select failed or blocked cases from one original batch. Click **Batch retest** (批量复测), review the selection, add optional instructions for this run, and click **Start retest** (开始复测). Retests use the original environment and platform. Retests use the original rule snapshot by default. Clear **Reuse original rules** to load current case defaults and choose new additions. Start a new acceptance run if the case or environment configuration changed.

Each attempt keeps its own report and screenshots. In **Acceptance reports**, follow the links between attempts. The original batch passes only when the latest valid result for every runnable case is a pass. Planned skips are counted separately.

### Business rules

1. Open **Cases → Business rules** (用例 → 业务规则). Choose or create a group, enter a title and Markdown body, then save. Each group starts at `RULE-0001.md` and uses the next number after its highest file. Editing the title leaves the path intact.
2. Select default rules when creating or editing a case. The optional frontmatter field `rules: [pricing/RULE-0001, cart/RULE-0001]` stores paths relative to `docs/rules/` without `.md`. Moving a rule to another group assigns a new number and updates case references. Remove all references before deletion.
3. Add rules when running a case, a Jira issue, a regression group or a selection. Each case gets its defaults plus the additions, deduplicated by path. The job saves a snapshot for resuming and reviewing results. Run-specific additions leave case files unchanged.

Hub displays the rule library and case links. For existing projects, move each old directory rule to a numbered file and add its path to each applicable case. Run `pnpm cases:check` in Hub to check the migration.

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
