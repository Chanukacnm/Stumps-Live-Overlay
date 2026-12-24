# Tasks: Stumps Live Cricket Scoreboard Overlay

**Change:** 001-stumps-live-overlay
**Created:** 2026-12-24
**Total Tasks:** 9

## Summary

Logic first, then the overlay, then the dashboard, then checks and guides.

## Tasks

### Wave 1 — Logic

- [x] `T1` — Project setup and cricket logic (AC-1 to AC-5)
  - Files: package.json, src/lib/cricket.ts, src/lib/types.ts, src/lib/normalize.ts, src/lib/stumps/schema.ts, tests/unit/cricket.test.ts, tests/unit/normalize.test.ts
  - Estimate: medium
  - Kind: backend
- [x] `T2` — Event detection and match switching (AC-6 to AC-13)
  - Files: src/lib/events.ts, src/lib/switching.ts, tests/unit/events.test.ts, tests/unit/switching.test.ts
  - Estimate: medium
  - Kind: backend
  - Depends: T1

### Wave 2 — Sync

- [x] `T3` — Storage, Stumps client, demo provider and sync engine (AC-14 to AC-16, AC-21, AC-26, AC-27)
  - Files: src/lib/kv.ts, src/lib/store.ts, src/lib/stumps/client.ts, src/lib/demo/provider.ts, src/lib/sync.ts, src/lib/config-schema.ts, tests/integration/sync.test.ts
  - Estimate: large
  - Kind: backend
  - Depends: T1, T2
- [x] `T4` — Environment checks, login, rate limits and all API routes (AC-22 to AC-29)
  - Files: src/lib/env.ts, src/lib/auth.ts, src/lib/rate-limit.ts, src/lib/images.ts, src/lib/http.ts, src/app/api, tests/integration/api.test.ts
  - Estimate: large
  - Kind: backend
  - Depends: T3

### Wave 3 — Screens

- [x] `T5` — Overlay page, themes, animations and sponsors (AC-17 to AC-19)
  - Files: src/app/overlay, src/components/overlay
  - Estimate: large
  - Kind: frontend
  - Depends: T4
- [x] `T6` — Login and phone dashboard (AC-20)
  - Files: src/app/admin, src/app/login, src/components/admin
  - Estimate: large
  - Kind: frontend
  - Depends: T4

### Wave 4 — Checks and guides

- [x] `T7` — Browser tests (AC-7, AC-17 to AC-21)
  - Files: playwright.config.ts, tests/e2e
  - Estimate: medium
  - Kind: test
  - Depends: T5, T6
- [x] `T8` — README and guides (AC-30)
  - Files: README.md, .env.example, docs
  - Estimate: medium
  - Kind: docs
  - Depends: T7
- [x] `T9` — Five review rounds with fixes
  - Files: docs/REVIEW_LOG.md
  - Estimate: medium
  - Kind: refactor
  - Depends: T8

---

## Legend

- `[ ]` Pending
- `[~]` In Progress
- `[x]` Complete
- `[!]` Failed
- `[>]` Deferred
