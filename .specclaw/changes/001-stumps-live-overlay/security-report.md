# Security Report: 001-stumps-live-overlay

**Reviewed:** 2026-12-24
**Model:** Claude Sonnet 5.6 (claude-sonnet-5-6)
**Verdict:** APPROVED_WITH_NOTES

No Security rules block was provided. This review uses the threat model, `security-requirements.md`, AC-24 in `spec.md` and the specclaw-specific checks. It is a code read only. No test or scanner was run.

## Threat Model

- **Assets:** admin password and its hash, session signing secret, Stumps API key and its shared rate quota, Redis credentials and free-plan quota, admin settings and match selection, what appears on the live stream.
- **Entry points:** login, logout, admin state, config and action routes, logo upload, public overlay and logo routes, overlay, admin and login pages, environment variables, Stumps API responses, the password hashing script.
- **Trust boundaries:** anonymous internet to admin APIs; anonymous internet to public routes that reach Redis and Stumps; server to Stumps; uploaded and upstream content to the browser; the public repository.

## Summary

6 findings: 0 BLOCK, 4 WARN, 2 NOTE

## Findings

### [WARN] src/lib/rate-limit.ts:14 — Denial of service (login)
**Code:** `kv.increment("rl:login-total", LOGIN_WINDOW_MS),`
**Attack:** Every try adds to the total counter, including tries already refused by the per-address limit (lines 12 to 16). An anonymous script sends 101 login requests, with a matching `Origin` header, from one address at the start of each 10 minute window. The admin then gets 429 from any address, for as long as the script runs. A logged-out admin cannot control the stream during a match.
**Fix:** Add to the total counter only when the per-address count is within its limit. One address can then use at most 8 of the 100 tries.

### [WARN] src/app/api/logo/[id]/route.ts:7 — Denial of service (Redis quota)
**Code:** `const logo = await readLogo(serverDeps().kv, (await params).id);`
**Attack:** The logo route has no rate limit, and each well-formed random ID costs one Redis read. The public overlay route allows 300 requests a minute per address (`src/lib/rate-limit.ts:21`, `const PUBLIC_PER_MINUTE = 300;`), and each costs at least one read, also for an unknown channel ID. An anonymous loop can use up the 500K monthly commands of the free plan (about 28 hours from one address on the overlay route alone, faster on the logo route). Overlay and login then stop working.
**Fix:** Apply `allowPublic` to the logo route. Lower the public limit to near the real need (one overlay uses 20 a minute), and add a platform rate limit or CDN caching (`s-maxage`) for logos.

### [WARN] src/lib/rate-limit.ts:8 — Denial of service (shared client address)
**Code:** `export const clientAddress = (headers: Headers) => (process.env.VERCEL ? headers.get("x-real-ip") : null) ?? "shared";`
**Attack:** Only when the app is hosted outside Vercel. All visitors share one bucket. An anonymous client sends 300 requests a minute to `/api/overlay/<any 32 hex characters>`, and the real overlay gets 429, so the score on the stream stops updating. In the same way, 8 wrong passwords lock the admin out for 10 minutes.
**Fix:** State in the guide that only Vercel is supported for public use, or add a setting that names the trusted address header of the host.

### [WARN] src/lib/sync.ts:111 — SR-9 (Retry-After)
**Code:** `} catch {`
**Attack:** No attacker is needed; a busy quota is enough. `provider.meta` calls the scorecard and squad endpoints. If either answers 429, the error and its `Retry-After` are dropped, and the sync calls `live` again after 3 seconds. With the quota shared by another user of the same key, these calls continue during the wait that Stumps asked for, and failed calls also count against the limit. The next `live` 429 is handled correctly, so the effect is limited.
**Fix:** In `findMeta`, pass a `rate_limited` `ProviderError` on to `fail`, and keep swallowing other errors.

### [NOTE] src/lib/http.ts:40 — Denial of service (request size)
**Code:** `const text = await request.text();`
**Attack:** The 50,000 character limit is checked after the whole body is in memory, and login reads the body before any rate limit. On a self-hosted server, an anonymous client can post very large bodies to `/api/auth/login` and exhaust memory. A platform body limit reduces this on Vercel.
**Fix:** Use `readLimited` from `src/lib/images.ts` in `readJson`.

### [NOTE] src/lib/env.ts:38 — Auth flows (memory store)
**Code:** `if (!redis && source.NODE_ENV === "production" && e.ALLOW_MEMORY_STORE !== "true") {`
**Attack:** This is the approved, documented opt-in. If an operator still sets it on a public host, login counters and the logout counter are separate in each server instance and reset on restart. A copied cookie that was logged out can then work again until it expires (7 days), and the guessing limit is multiplied.
**Fix:** Optionally refuse `ALLOW_MEMORY_STORE=true` when `VERCEL` is set.

## Requirements

- **SR-1** Met. Config, action, logo upload, state and logout all start with `requireAdmin` (`src/lib/admin.ts:15-19`); `isValidSession` uses `timingSafeEqual` and checks expiry (`src/lib/auth.ts:36-41`). Test: "every admin route needs a session".
- **SR-2** Met with Redis. Cookie is `httpOnly`, `sameSite: "strict"`, `secure` in production (`login/route.ts:19-21`); logout raises the session counter; the HMAC covers the password hash and uses the secret (`auth.ts:25-27`). See the memory store NOTE.
- **SR-3** Met. All changes use POST or PATCH and call `requireSameOrigin` (`http.ts:33-37`; `admin.ts:17`; `login/route.ts:12`). Missing or different host is refused. The scheme is not compared, which the strict cookie covers.
- **SR-4** Met. Atomic increment by Lua script (`kv.ts:64`), per-address and total limits checked before scrypt (`login/route.ts:16-17`), a storage error stops the login, and the address comes from `x-real-ip` on Vercel. See the two login WARN findings.
- **SR-5** Met, as changed by AC-24. `readEnv` has no default secret and requires Redis in production unless `ALLOW_MEMORY_STORE=true`; API routes answer 503. A missing Stumps key only sets `not_configured` in Stumps mode (`sync.ts:33`). No dev flag or header skips login.
- **SR-6** Met for the files read. `.gitignore:19-21` covers `.env*` except `.env.example`, and `.specclaw/.env`; `.env.example` values are empty; `config.yaml` tokens are empty; test secrets are random or plainly fake. See the scope limit below.
- **SR-7** Met. The key is used only in `stumps/client.ts`; the browser gets only `stumpsKeySet`; no `NEXT_PUBLIC_` variable was seen; client files import server modules as types only.
- **SR-8** Met. 16 random bytes (`store.ts:31`); a malformed or unknown ID gets 404 from the API with no upstream call or write. Tests: "answers 404 for unknown channels", "an unknown channel makes no call and writes nothing".
- **SR-9** Not met on one path: a 429 from the scorecard or squad call does not set the `Retry-After` wait (WARN above). The interval, expiring lock and backoff are otherwise in place (`sync.ts:78-84`, `store.ts:39-47`), and normal use stays far below 100 calls a minute.
- **SR-10** Met. `overlayPayload` lists display fields by hand (`payload.ts`); only the error code stays in the runtime and it is not sent. `bowler`, `look` and `animations` are copied whole but hold display fields only.
- **SR-11** Met. `stumpsId` allows only letters, digits, `-` and `_`; it is checked again before each request; fixed base URL and `redirect: "manual"` (`stumps/client.ts:26-35`).
- **SR-12** Met. `readLimited` stops at 300 KB, the type comes from leading bytes, at most 60 logos, random server ID (`images.ts`).
- **SR-13** Met. ID format check, `logo:` key prefix, stored detected type, `nosniff` and a sandbox policy (`images.ts:65-68`, `logo/[id]/route.ts:9-16`).
- **SR-14** Met. No `dangerouslySetInnerHTML` in the components read; CSS values come from validated colours, numbers and enums; the config patch is a strict schema (`config-schema.ts`).
- **SR-15** Met, pending the first commit. Each dependency has a clear use, `package-lock.json` exists and is not ignored. It must be included in the commit.

## Scope limit

Directory listing and text search were not available. Not read: unit tests, `tests/e2e` files other than `admin.spec.ts`, the CSS files, the rest of `src/lib/demo/script.ts`, and any file not named by an import or the task. No git history exists to scan. Run a secret search over the whole tree before the first push, because the repository is public.

## Verdict Rationale

No path was found for an anonymous user to read or change admin data, run code or take over the admin account. The four WARN findings are about availability (admin lockout, Redis quota, shared bucket on other hosts) and one missed `Retry-After` path. The two NOTE findings are optional hardening. None blocks the change, but the login lockout and the quota drain are cheap to fix and worth doing before a live match.

## Resolution (added by the builder after the review)

- WARN 1, 2 and 4, and the request body NOTE: fixed, with tests for WARN 1.
- WARN 3 and the memory store NOTE: accepted and documented in `docs/ARCHITECTURE.md` and `.env.example`. They apply only outside Vercel.
- The fixes were not reviewed again by the security reviewer.
