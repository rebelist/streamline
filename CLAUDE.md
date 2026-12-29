# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Streamline is a macOS desktop app for engineering metrics. It copies data from Jira Data Center, GitLab and PagerDuty
into a local SQLite database, computes flow and engineering metrics, and shows them in a configurable dashboard.

Electron, TypeScript and React. No server, no Docker.

Development and CI use Node 26 (`.nvmrc`). `@types/node` follows the Node built into Electron instead, because that is
what runs the app; upgrade it together with Electron.

## Commands

```bash
npm install && npx install-electron   # first-time setup
npm run dev          # app with hot reload
npm run check        # typecheck + lint + vitest
npm test             # unit and integration tests
npx vitest run tests/unit/metrics.test.ts   # one file
npm run test:e2e     # build, then Playwright drives the real app
npm run dist         # check, build and package .dmg files into dist/
```

## Architecture

Layered; dependencies point inward.

- `src/domain/`: pure logic, no I/O. `working-time.ts`, `ticket-lifecycle.ts`, `metrics/`, `sprint-report.ts`, and the
  repository interfaces in `repositories.ts`.
- `src/application/`: use cases (`sync-service`, `metrics-service`, `sprint-service`, `settings-service`) and the ports
  for API clients and secrets (`ports.ts`).
- `src/infrastructure/`: API clients, SQLite (`sqlite/migrations.ts`), Keychain-backed secret store, holidays, demo data.
- `src/main/`: `container.ts` is the composition root; `app-controller.ts` answers requests; `ipc.ts` validates them.
- `src/preload/`: exposes `window.streamline`, typed by `shared/ipc.ts`.
- `src/renderer/`: React. It reads nothing but `window.streamline`.
- `src/shared/`: request types and zod schemas.

### Adding a request

Add it to `shared/ipc.ts` (type and `REQUEST_NAMES`), add its argument schema in `main/ipc.ts`, and implement it in
`main/app-controller.ts`.

### Adding a metric

Add the id and definition to `shared/metrics.ts`, the calculation under `domain/metrics/` and its explanation in
`renderer/features/metrics/guide.ts`. Document it in `docs/manual/05-how-metrics-are-calculated.md`.

### Changing the database

Append a new migration in `infrastructure/sqlite/migrations.ts`. Never edit one that has been released.

## Rules that must hold

- Tokens never reach the renderer, logs or the database unencrypted. A stored token is only sent to the server it was
  entered for.
- The renderer stays sandboxed: no Node integration, no network access (see the CSP in `electron.vite.config.ts`).
- Sync is incremental. Do not refetch stored history, and do not sync without the user asking or choosing an interval.
- Durations use working time (except incident recovery).

## Conventions

- Strict TypeScript 7, type-aware `oxlint` (`.oxlintrc.json`), single quotes, 120-column lines.
- Conventional commits.
- Test switches (`STREAMLINE_TEST_MODE`, `STREAMLINE_USER_DATA`) work only in unpackaged builds.
- `tests/helpers/fake-services.ts` fakes all three APIs for integration and end-to-end tests.
