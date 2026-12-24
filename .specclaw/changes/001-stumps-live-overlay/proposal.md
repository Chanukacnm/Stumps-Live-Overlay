# Proposal: Stumps Live Cricket Scoreboard Overlay

**Created:** 2026-12-24
**Status:** ✅ Approved

## Problem

A cricket tournament is streamed to Facebook Live from an iPhone 11 running PRISM Live Studio. Scoring is done in the Stumps app on another phone. The stream needs a live scoreboard with no laptop, no OBS and no second score entry. Many matches run one after another, scored on different phones, and the overlay URL must never change.

## Verified Findings (checked 2026-12-24)

### Stumps API: https://api.stumpsapp.com/docs/ (schema: /docs/openapi-v2.yaml)

| Topic | Finding |
|---|---|
| Cost and access | Free, read-only, GET only. |
| Permitted use | The docs list a score overlay for YouTube or Facebook live streams as an example use. |
| Authentication | `apiKey` request header. Invalid or missing key returns 401 `invalid_api_key`. |
| Getting a key | Email support@stumpsapp.com from the registered address, with profile ID and club ID. No response time is promised. |
| Endpoints (all of them) | `/v2/clubs/{clubID}/matches`, `/v2/matches/{matchID}/live`, `/v2/matches/{matchID}/scorecard`, `/v2/matches/{matchID}/squad` |
| Rate limit | 100 requests per minute per key, sliding window. Failed requests count. 429 and 503 send `Retry-After`. |
| Real-time | No webhook or push is documented. Polling is needed. |
| Live data | Runs, wickets, overs, total overs, target, extras, batters, bowler, and every ball of the current over. |
| Ball detail | Ball type (wide, no-ball, bye and others), runs, and wicket with dismissal type. |
| Match status | `scheduled`, `in_progress`, `completed`, plus result text. |
| Old API version | Unversioned routes stop on 2028-01-01. Only v2 will be used. |

### Limits in the Stumps API

| Limit | What we do |
|---|---|
| No tournament endpoint. A club match list gives at most 20 matches, newest first, no paging. | Admin saves the club ID. We group that list by `tournamentId`. Admin can also type a match ID. |
| No team, player or tournament logos. | Admin uploads logos. They are matched by `teamId`. |
| Only the current over is returned, not earlier overs. | We save balls as we see them, to show the last six. After a cold start, only the known balls are shown. |
| Live response has no bowling team name. | Take it from the other team in the match list or scorecard. Leave it blank if not certain. |
| Live response has no run rate or balls left. | We calculate them from legal balls. |
| `totalOvers` is null for Test and hundred-ball formats. | Balls left and required rate are hidden for these. |
| No separate terms page for API use was found. | Ask Stumps support to confirm when requesting the key. |

### PRISM Live Studio on iOS: https://guide.prismlive.com

| Topic | Finding |
|---|---|
| Web widget | Supported on iOS: My Studio, Widget, Web. |
| Number of overlays | Up to 4 chat and web sources in total. The free version shows at most **2 overlays** at once. We need only 1. |
| Orientation | Portrait and landscape are supported. It **cannot change after the broadcast starts**. |
| Facebook | Login-based streaming to a timeline or page. **Facebook groups are no longer supported.** |
| Facebook by custom RTMP | Needs a PC, so it does not fit the two-phone rule. Login must be used. |
| Heating | PRISM reports FPS drops from overheating on iOS 26.4 and later. It advises turning off "Save Recorded Video". |
| **Transparent page background** | **Not documented.** Must be tested on the iPhone 11. |
| Web widget resize, refresh behaviour and memory limit | Not documented. Must be tested on the iPhone 11. |

### Hosting

| Topic | Finding |
|---|---|
| Vercel Hobby | 1M function invocations and 4 CPU-hours a month. |
| Vercel Hobby terms | Only for "personal or non-commercial use". **Paid sponsor logos may break this.** |
| Upstash Redis free plan | 1 database, 500K commands a month, 250 MB. |

### Ready-made alternatives

- No ready-made overlay URL was found on the Stumps site or in its API docs.
- PRISM iOS 3.12.0 and later includes overlays.uno scoreboards, but the documented flow updates scores by hand. This breaks the "no duplicate entry" rule. It is a useful backup on match day.

## Proposed Solution

One Next.js (App Router, TypeScript) app on Vercel, with Upstash Redis for storage.

```
Stumps app -> Stumps API v2 -> StumpsProvider -> normalized match state (Redis)
           -> GET /api/overlay/{channelId} -> /overlay/{channelId} page -> PRISM web widget
```

**Main design decisions**

1. **The overlay request drives the sync.** The page asks our server every 3 seconds. If the saved state is old, one request takes a short Redis lock and calls Stumps. Others get the saved state. No background worker is needed. One live match uses about 22 of the 100 requests per minute, for any number of overlays.
2. **Two data providers, one interface.** `StumpsProvider` and `DemoProvider` give the same normalized state. Demo state carries `isDemo: true` and the overlay always shows a DEMO label.
3. **All cricket maths uses legal balls as whole numbers.** `"3.2"` becomes 20 balls. No decimal over maths anywhere.
4. **Events come from comparing two saved states.** Each event has a stable ID and a sequence number. A newly opened overlay starts from the latest number, so old events do not replay. If an earlier ball changes, it is treated as a correction: the score updates and no animation plays.
5. **Safe match switching.** States: LIVE, RESULT, WAITING, LIVE. It switches only inside the selected `tournamentId`, and only when exactly one other match is in progress. With two or more, it waits and asks the admin. A manual choice always wins.
6. **A failed request never changes the score.** The last good state stays with its time. A small stale mark appears after a set limit. Retry uses exponential backoff and follows `Retry-After`.
7. **Security.** The API key is only in server environment variables, never in the dashboard or database. Admin password is stored as a hash, with an HTTP-only signed cookie and login rate limiting. Channel IDs are random. Uploaded logos are PNG, JPEG or WebP only, with a size limit. The app refuses to start in production if a secret is missing.

**Change from the brief:** the dashboard will show if the API key works, but will not let the admin type it. The key is set in Vercel, which also works from a phone browser. This keeps it out of the browser fully.

## Scope

### In Scope

- Admin dashboard for phones, with preview, match selection, branding and connection status
- Portrait and landscape overlays, four themes, sponsor rotation
- Automatic and manual match switching
- Eleven animation types, with duration and on/off settings
- Demo mode with scripted events, corrections and network failure
- Unit, integration and Playwright end-to-end tests
- README, `.env.example`, and the seven guides asked for
- Five review rounds: function, architecture, security, performance, regression

### Out of Scope

- Any change to other existing products
- Writing scores back to Stumps (the API is read-only)
- Built-in video streaming
- Player photos and career statistics (not in the API)
- Buying hosting, sending the API key request, or deploying, unless asked

## Build Order

1. Project setup, normalized types, cricket maths, tests
2. Demo provider, storage, sync engine, event detection
3. Overlay page, both layouts. **Early iPhone 11 transparency test here**, before more UI work
4. Stumps provider, tested against the published schema and examples
5. Login and admin dashboard
6. Match switching
7. Animations, themes, sponsors
8. Security, performance, review rounds, documents

## Impact

- **Size:** architectural
- **Files affected:** about 90 new files, 0 existing files changed
- **Complexity:** large
- **Risk:** medium

| Risk | Effect | Action |
|---|---|---|
| PRISM does not keep the page transparent | Overlay covers the video | Test at step 3. If it fails, stop and decide again. |
| API key is late or refused | No live scores | Demo mode works. Live part stays marked "not verified". |
| Matches between other clubs do not appear in the organiser's club list | No auto discovery | Type the match ID by hand. Ask Stumps support. |
| iPhone 11 heats during long streams | Dropped frames | CSS transform animations only, one web widget. |

## What Only a Person Can Verify

- Live integration, until an API key is available
- Transparency, sizing and reconnect inside PRISM on the iPhone 11
- Facebook Live safe areas on a real stream
- Heat and battery over a full match

## Open Questions

1. ~~Where should the code be placed?~~ **Decided 2026-12-24:** https://github.com/Chanukacnm/Stumps-Live-Overlay (public)
2. Will sponsors pay? If yes, use a paid Vercel plan or another host.
3. Does the organiser's club list include every tournament match, also between other clubs? Ask Stumps support with the key request.

---

**To proceed:** Review this proposal and approve to begin planning.
