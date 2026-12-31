# CaseRelay for DeepSeek Harness

**English** · [Simplified Chinese](./README.zh.md)

CaseRelay is a TypeScript plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). It coordinates AI-assisted test authoring and browser execution in a DSH session. Test cases, business rules, and reports use the Markdown format shared with [CaseRelay Hub](https://github.com/caserelay/hub).

## Local development

Use Node.js 24.24.0 and pnpm 12.31.0. [package.json](./package.json) pins the local DSH CLI and SDK packages to `0.4.1-alpha.1`. Upgrade these packages together. The host requirement is `>=0.4.0-rc.1` with no upper bound. Verify plugin loading and workspace file reads when adopting a new DSH release.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The [dev script](./scripts/dev.ts) watches both Vite builds, registers the checkout with `link:`, and starts DSH Web in an isolated profile. The default development home is `~/.dsh-caserelay-dev`. Set `CASERELAY_DEV_HOME` to override it.

The server prefers `127.0.0.1:3080` and falls back to a free port if occupied. Use `--port 4000` to prefer another port, `--port 0` for automatic allocation, or `--no-open` to skip opening a browser.

Live browser tests require Ego Lite, the `ego-browser` command on the host's `PATH`, and the corresponding skill in the DSH session. The local test suite runs without a live browser or model.

## Architecture

| Module | Responsibility |
| --- | --- |
| [Client](./src/client/index.tsx) | Registers the React panel and sidebar, subscribes to DSH session events, and manages the execution queue. |
| [Translations](./locale/) | DSH reads plugin names and descriptions from `meta`. The [client](./src/client/i18n/) registers only `ui` and follows the DSH language with English fallback. |
| [Host](./src/host/index.ts) | Registers the `/caserelay` command and the `caserelay_submit_drafts` and `caserelay_submit_result` tools. Validates workspace files and persists tasks and reports. |
| [Shared logic](./src/shared/) | Parses Markdown, resolves rule references, builds retest plans, and computes batch results across retests. |
| [Types](./src/types/) | Defines DSH interfaces and the data structures shared by the client and host. |

The [queue](./src/client/tasks/queue.ts) dispatches one case at a time while the panel is mounted. After the panel closes, the [sidebar](./src/client/tasks/activity.ts) can track an outstanding request. Dispatching the next case still requires the panel.

Update [English](./locale/en.json) and [Simplified Chinese](./locale/zh.json) together. The UI key type is derived from both files. `pnpm check` checks key parity, nonempty values, and matching placeholders. Use [msg and MessageError](./src/shared/messages.ts) to carry system messages as translation keys and parameters. Render them in the panel with `t.message`. Keep prompts, Markdown, recorded results and external diagnostics in their original language.

## Workspace data

| Path | Contents |
| --- | --- |
| `config/env/` | Site settings in `default.json` and a `baseURL` per environment |
| `docs/cases/`, `docs/rules/` | Markdown cases and rules linked by relative paths |
| `docs/reports/env/<environment>/` | Case reports, screenshot assets, and batch summaries |
| `.caserelay/` | Local task plans, execution receipts, and temporary screenshots |

The [report format](https://github.com/caserelay/hub/blob/main/docs/guide/report-format.md) uses flat YAML frontmatter. The host writes `source: plugin` on case reports and batch summaries. It adds run IDs, planned steps, rule snapshots, and setup or cleanup issues when applicable. The reader also accepts `source: script` with `testLocation`, `attempts`, and the shared `reportUrl`. Older files without `source` are classified on read.

Keep [the local validator](./src/shared/report-fields.ts) in sync with [Hub's canonical copy](https://github.com/caserelay/hub/blob/main/.vitepress/shared/report-fields.ts). The plugin localizes validation errors while keeping the same field rules. No Hub checkout is required to build the plugin.

A retest references its first run through `originalBatchId`. The plugin and Hub match results by environment, platform, and full `caseKey`. Changes to these fields or paths should include [Hub compatibility tests](./tests/unit/hub.test.ts).

The [team collaboration plan](./docs/design/team-collaboration.md) uses a separate private data repository per project. The plugin will sync project data independently of any Hub deployment. Teams can use Git manually until in-app sync is available.

## Build and test

[Vite](./vite.config.ts) builds `dist/client.js` for the DSH module loader and `dist/host.js` as an ES module. The client shares React and UI primitives with DSH. Bundle tests read from `dist/`, so rebuild after source changes.

| Command | Purpose |
| --- | --- |
| `pnpm check` | Run ESLint, type checking, both builds, and all tests. |
| `pnpm test:unit` | Run [unit tests](./tests/unit/) directly against source. |
| `pnpm build && pnpm test:bundle` | Rebuild and verify [plugin registration and demo data](./tests/bundle/). |
| `pnpm format` | Apply ESLint layout fixes. |

## Release

Run `pnpm check` before releasing. To inspect the package locally, run `pnpm pack --out caserelay.tgz`.

`pnpm release` builds the plugin, updates the version and changelog with `changelogen`, **publishes to npm**, and pushes the release commit and Git tag.

[Technical design (in Chinese)](./docs/design/index.md) · [Changelog](./CHANGELOG.md) · [MIT license](./LICENSE)
