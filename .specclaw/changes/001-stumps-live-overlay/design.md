# Design: Stumps Live Cricket Scoreboard Overlay

**Change:** 001-stumps-live-overlay
**Created:** 2026-12-24

## Technical Approach

One Next.js App Router app in TypeScript. All cricket logic is pure functions with no network or storage access, so it is easy to test. A thin sync engine joins the logic to a data provider and a key-value store.

## Architecture

```mermaid
flowchart LR
  P[PRISM web widget] -->|every 3 s| O[GET /api/overlay/id]
  D[Admin dashboard] --> A[/api/admin/*]
  O --> E[Sync engine]
  A --> E
  E --> K[(Redis or memory)]
  E --> S[StumpsProvider]
  E --> M[DemoProvider]
  S --> X[Stumps API v2]
```

### One sync tick

1. Read `config` and `runtime` in one call.
2. If the last attempt is newer than the poll interval, or backoff is active, return the saved state.
3. Take the lock (`SET NX PX`). If another request has it, return the saved state.
4. Read `runtime` again. Fetch the match list if it is older than 30 seconds.
5. Decide which match to show (`decideMatch`).
6. Fetch the live match, normalize it, detect events, save, release the lock.

A failure in steps 4 to 6 updates only the error fields. The saved score is not touched.

## File Changes Map

| File | Action | Description |
|------|--------|-------------|
| `src/lib/cricket.ts` | create | Overs, balls, run rates |
| `src/lib/types.ts` | create | Normalized state, config, runtime |
| `src/lib/config-schema.ts` | create | Zod schema and defaults for admin settings |
| `src/lib/stumps/schema.ts`, `client.ts` | create | Zod schemas from the published OpenAPI file, HTTP client |
| `src/lib/demo/` | create | Scripted demo provider |
| `src/lib/normalize.ts` | create | API response to `MatchState` |
| `src/lib/events.ts` | create | Compare two states, give new events |
| `src/lib/switching.ts` | create | `decideMatch` state machine |
| `src/lib/sync.ts` | create | Sync engine |
| `src/lib/kv.ts`, `store.ts` | create | Redis and memory stores, channel storage |
| `src/lib/env.ts`, `auth.ts`, `rate-limit.ts`, `images.ts` | create | Security parts |
| `src/app/api/**` | create | Route handlers |
| `src/app/overlay/[channelId]/` | create | Overlay page and plain CSS |
| `src/app/admin/`, `src/app/login/` | create | Dashboard |
| `tests/unit`, `tests/integration`, `tests/e2e` | create | Tests |
| `docs/` | create | Guides |

## Data Model

| Key | Value | Writer |
|---|---|---|
| `channel:default` | The one channel ID, random, created once | first admin visit |
| `config:{id}` | Settings: provider, club, tournament, selection, branding, animations | admin only |
| `runtime:{id}` | Live state: current match, phase, score, ball log, events, sync health | sync engine only |
| `lock:{id}` | Sync lock with expiry | sync engine |
| `logo:{id}` | Image type and base64 data | admin only |
| `rl:*` | Login attempt counters with expiry | login route |

`config` and `runtime` have different writers, so an admin save and a sync tick cannot overwrite each other. The admin asks for a change by increasing a number (`selection.rev`, `resetRev`) and the engine acts on it.

## API (application routes, not Stumps routes)

| Route | Access | Purpose |
|---|---|---|
| `GET /api/overlay/{channelId}` | public | Score, phase, events, branding |
| `GET /api/logo/{id}` | public | Logo image |
| `POST /api/auth/login`, `/logout` | public, rate limited | Session |
| `GET /api/admin/state` | admin | Settings, matches, sync health |
| `PATCH /api/admin/config` | admin | Save settings |
| `POST /api/admin/action` | admin | Select match, back to automatic, refresh, reset, restart demo |
| `POST /api/admin/logo` | admin | Upload logo |

## Key Decisions

1. **The overlay request drives the sync.** Vercel free plan has no always-on worker. If no overlay or dashboard is open, no score is needed.
2. **Last six balls come from a saved ball log.** The API gives only the current over. If an over was only partly seen, older balls are left out. We never guess a ball.
3. **FOUR needs proof.** `runs: 4` with no ball type can also be four all-run. The batters' `fours` count must also increase. Same for SIX.
4. **Corrections do not animate.** If the old balls are not an exact start of the new balls, the over was edited.
5. **Event IDs contain match, innings, over, position and content.** Undo and same re-entry does not animate twice.
6. **After more than 60 seconds without data, old balls do not animate.** Only the score updates.
7. **Automatic switching never leaves a match that is not completed.** If a second match starts, the dashboard shows a notice.
8. **Overlay uses plain CSS, dashboard uses Tailwind.** Tailwind 4 needs Safari 16.4. The overlay runs inside PRISM's web view, whose engine is not documented.
9. **Overlay size follows the page width.** One unit is 1% of the board width, so it is correct at 1080, 1920 or any PRISM widget size.
10. **No `color-scheme` setting on any page.** A mismatch makes an embedded page background solid.
11. **Hundred-ball and Test formats hide balls left, and hundred-ball also hides run rate.** The API does not document how overs are counted for hundred-ball in the live response.

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| PRISM web widget is not transparent | Early device test page, `/overlay/{id}` in demo mode |
| Redis free plan limit (500K commands a month) | About 6 commands per tick. One overlay uses about 7,200 an hour, so about 69 streaming hours a month |
| Two servers sync at the same time | Lock, then read again after getting the lock |
| Stumps adds new codes | Unknown codes become null, unknown fields are ignored |

## Grounding sources

- `https://api.stumpsapp.com/docs/openapi-v2.yaml`: "Between innings it is already the next innings." Used for innings break detection.
- Same file: "Ignore fields you do not recognize, and treat an unknown error.code by its HTTP status." Used in the client.
- Same file: "Overs display string, not a decimal number". Used in `cricket.ts`.
- `https://guide.prismlive.com`, Source Usage Limit Guide: the Basic version shows up to two overlays. The design needs one.
