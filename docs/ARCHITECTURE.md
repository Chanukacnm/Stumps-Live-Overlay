# Architecture

```mermaid
flowchart LR
  P[PRISM web widget] -->|every 3 s| O[Overlay API]
  D[Dashboard] --> A[Admin API]
  O --> E[Sync engine]
  A --> E
  E --> K[(Redis)]
  E --> S[Stumps client]
  E --> M[Demo script]
  S --> X[Stumps API v2]
```

There is no background worker. When an overlay or dashboard asks for the score and the saved one is old, that request updates it. A lock in Redis lets only one request do this. All others get the saved score.

## One update

1. Apply admin changes, for example a new match choice.
2. Read the match list, if it is old.
3. Decide which match to show (`switching.ts`).
4. Read the live score and check its format (`stumps/schema.ts`).
5. Change it to one internal shape (`normalize.ts`).
6. Compare it with the last one and find new events (`events.ts`).
7. Save everything together.

If a step fails, only the error is saved. The score stays.

## Main files

| File | Job |
|---|---|
| `src/lib/cricket.ts` | Overs, balls and rates, in whole balls |
| `src/lib/normalize.ts` | Stumps answer to internal shape, last six balls |
| `src/lib/events.ts` | Finds events, corrections and undo |
| `src/lib/switching.ts` | Chooses the match |
| `src/lib/sync.ts` | The update, waiting times and errors |
| `src/lib/store.ts`, `kv.ts` | Redis or memory, locks |
| `src/lib/payload.ts` | The public answer, field by field |
| `src/lib/auth.ts`, `env.ts`, `http.ts`, `rate-limit.ts`, `images.ts` | Security |
| `src/lib/demo/` | Demo matches |
| `src/components/overlay/` | Scoreboard. Plain CSS for old web views |
| `src/components/admin/` | Dashboard |

## Stored data

| Key | Content | Written by |
|---|---|---|
| `config:{id}` | Settings | Admin |
| `runtime:{id}` | Score, events, errors | Update |
| `logo:{id}` | Logos | Admin |

Settings and score have different writers, so they cannot overwrite each other. The admin asks for an action by increasing a number in the settings, and the next update does it.

## Security

- The Stumps key and Redis token are used only on the server.
- The public answer has only display data. The channel ID is 128 random bits.
- Admin cookies are signed, HTTP-only and same-site. Logout and a password change end old sessions.
- Login allows 8 tries in 10 minutes for each address, and 100 in total. Outside Vercel the visitor address is not trusted, so all visitors share one limit. Add your own proxy limit there.
- Logos are checked by content. SVG is not accepted.
- In production, a missing secret stops the app with a 503 answer.
