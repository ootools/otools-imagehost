# ImageHost Unified Storage Implementation Plan

> **For agentic workers:** Execute inline with executing-plans and test-driven-development. Direct main checkout; no commits, worktrees, dependency installation or releases.

**Goal:** Put configuration and image history under the existing unified host data API.
**Architecture:** `src/dataStore.ts` owns records, strict import, CAS and revision-bound private fields. Existing pure config/history helpers remain legacy parsers/tests only; App uses the asynchronous store. Explicit DEV preview gets an in-memory DataApi.
**Tech Stack:** Vue/TypeScript, host window.otools.data, node:test.
**Spec:** docs/superpowers/specs/2026-12-01-unified-storage-design.md

## Global Constraints
- Secrets/private originals never enter public data. Sync opt-in, localOnly receipt, no production fallback writes.
- Independent repository: no imports from host/shared/vendor source; no new SDK dependency.
- Preserve source keys, synced records, tombstones, UI layout and provider behavior.

## Review Focus
- Interleaved config edits must retain original editor revision, including queued saves.
- Remote settings changes never attach old local auth to a new upload target.
- Paging/resync and partial import failures cannot silently lose records or mark success.
- History retention must not delete unseen remote additions.
- Mock mode must not touch live host storage.

### Task 1: Record store
**Files:** create src/dataStore.ts, src/dataStore.test.ts, src/mock/store.ts; modify plugin.json.
**Interfaces:** createImagehostStore(data, legacy?) exposes initialize(), saveConfig(config,confirm?), runtimeConfig(), listHistory(limit?), addHistory(entry), removeHistory(id), clearHistory(). Config methods return {config,needsLocalSetup}; load/save capture revision internally, never reread just to overwrite.
- [x] Add node:test cases for secret exclusion, external A→B→A revision invalidation, stale CAS/immutable queue inputs, paginated legacy create-only/tombstones/retry and visible retention.
- [x] Run test:src and observe the new behavioral tests fail, implement the smallest store and explicit mock adapter, run all source tests GREEN.
- [x] Declare config/image/local types and localOnly receipt in plugin.json.

### Task 2: UI integration
**Files:** modify src/App.vue and all i18n/*.json.
- [x] Replace runtime loadConfig/saveConfig/localStorage-history calls with the async store, retaining ephemeral queue previews only.
- [x] Gate initialization, queue config saves with immutable snapshots, flush/fresh-check before upload. Add concise persistent error/reload and explicit local confirmation in existing settings view.
- [x] Preserve history results if saving history fails; deletion/clear reload actual records without reporting false success.
- [x] Run `pnpm run test:src`, `pnpm test`, `pnpm run typecheck`, `pnpm run build`, and `git diff --check`; Expected: exit 0.
- [x] Perform final independent read-only scope review; fix important findings test-first and record actual evidence/limits. No commit/push.
