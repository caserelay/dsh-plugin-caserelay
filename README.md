# CaseRelay for DeepSeek Harness

**English** · [Simplified Chinese](./README.zh.md)

CaseRelay is a TypeScript plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). It coordinates AI-assisted test authoring and browser execution in a DSH session. Test cases, business rules, and reports use the Markdown format shared with [CaseRelay Hub](https://github.com/caserelay/hub).

## Local development

Use Node.js 24.24.0 or later and pnpm 12.31.0. The repository includes the DSH CLI as a development dependency. [package.json](./package.json) declares the supported DSH range as `^0.4.0-rc.1`.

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
| [Host](./src/host/index.ts) | Registers the `/caserelay` command and the `caserelay_submit_drafts` and `caserelay_submit_result` tools. Validates workspace files and persists tasks and reports. |
| [Shared logic](./src/shared/) | Parses Markdown, resolves rule references, builds retest plans, and computes batch results across retests. |
| [Types](./src/types/) | Defines DSH interfaces and the data structures shared by the client and host. |

The [queue](./src/client/tasks/queue.ts) dispatches one case at a time while the panel is mounted. After the panel closes, the [sidebar](./src/client/tasks/activity.ts) can track an outstanding request. Dispatching the next case still requires the panel.

## Workspace data

| Path | Contents |
| --- | --- |
| `config/env/` | Site settings in `default.json` and a `baseURL` per environment |
| `docs/cases/`, `docs/rules/` | Markdown cases and rules linked by relative paths |
| `docs/reports/env/<environment>/` | Case reports, screenshot assets, and batch summaries |
| `.caserelay/` | Local task plans, execution receipts, and temporary screenshots |

A retest references its first run through `originalBatchId`. The plugin and Hub match results by environment, platform, and full `caseKey`. Changes to these fields or paths should include [Hub compatibility tests](./tests/unit/hub.test.ts).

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

[Technical design (in Chinese)](./docs/design.md) · [Changelog](./CHANGELOG.md) · [MIT license](./LICENSE)
