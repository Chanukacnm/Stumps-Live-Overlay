# Security Requirements: 001-stumps-live-overlay

**Reviewed:** 2026-12-24
**Model:** Claude Sonnet 5.6 (claude-sonnet-5-6)

No Security rules block was provided. This review uses the threat model steps and the specclaw-specific checks only.

## Threat Model

- **Assets:** admin password and its hash, session signing secret, upstream API key and its shared rate quota, Redis credentials, admin configuration and match selection, what appears on the live stream (scores, logos, branding), hosting and Redis free-plan quotas.
- **Entry points:** login, logout, admin config PATCH, admin actions, raw-body logo upload, public `GET /api/overlay/{channelId}`, `/overlay/{channelId}` page, public `GET /api/logo/{id}`, environment variables, upstream API responses.
- **Trust boundaries:** anonymous internet to admin APIs; anonymous internet to the public overlay and logo routes, which reach Redis and the upstream API; server to the upstream API; uploaded and upstream content to browser rendering; the public GitHub repository.

## Requirements

- **SR-1** Every admin route handler (config, actions, logo upload and any admin read) verifies the session HMAC with a constant-time comparison and checks a server-side expiry before it reads or writes data, and rejects a missing, altered or expired cookie with 401 without relying only on middleware or the dashboard page (Access control).
- **SR-2** The session cookie is `HttpOnly`, `Secure` and `SameSite=Lax` or `Strict`, and a session issued before a logout or a change of the password hash or signing secret is rejected afterwards (Auth flows: logout and credential change).
- **SR-3** Every state-changing request, including login, uses a non-GET method and is rejected when its `Origin` header is missing or does not match the app's own origin (Tampering: cross-site request forgery).
- **SR-4** Login failures are counted atomically in Redis, both per client address taken from the platform-set header (not a client-supplied `X-Forwarded-For` value) and globally, the limit is checked before scrypt runs, and login is refused if the counter cannot be read (Auth flows: rate limit and guessing cap).
- **SR-5** In production the app refuses to serve when the password hash, session secret (at least 32 random bytes), API key or Redis credentials are missing or malformed, and no default password, built-in secret, dev flag or header skips authentication (Auth flows: built-in bypass).
- **SR-6** The repository contains no real API key, password, password hash, session secret, Redis credential or channel ID in code, fixtures, `.env.example`, documents or `.specclaw/` records, and `.gitignore` excludes `.env*` (except `.env.example`) and `.specclaw/.env` (Credentials: public repository).
- **SR-7** The upstream API key and Redis credentials are used only in server-side code and never appear in a `NEXT_PUBLIC_` variable, client bundle, API response, error message or log line (Information disclosure).
- **SR-8** Channel IDs carry at least 128 bits from a cryptographic random generator, and an unknown or malformed `channelId` returns 404 without any upstream call or Redis write (Spoofing and denial of service: public sync).
- **SR-9** For any volume of concurrent requests to the public overlay route, upstream calls are bounded by the freshness interval, an atomic expiring Redis lock and the `Retry-After` or backoff deadline, including after failed calls, so the calls stay below 100 per minute per key (Denial of service: shared quota).
- **SR-10** The public overlay response is built from an explicit list of display fields and contains no secret, session data, admin-only setting, raw upstream body or internal error detail (Information disclosure).
- **SR-11** Club and match IDs are validated against a strict allowlist pattern (no `/`, `\`, `.`, `%`, `?` or `#`) before use in a path, and each upstream request goes to `https://api.stumpsapp.com` without following redirects, so the API key cannot reach another host or path (Tampering: request path injection).
- **SR-12** Logo upload stops reading the body once the size limit is exceeded, accepts only content whose leading bytes match PNG, JPEG or WebP (not the client's `Content-Type` or file name), and caps total stored logos by count or bytes under a server-generated ID (Tampering and denial of service: uploads).
- **SR-13** `GET /api/logo/{id}` accepts only the server-generated ID format, reads only logo keys in Redis, and responds with the server-detected image type and `X-Content-Type-Options: nosniff` (Elevation of privilege: stored content, cross-key read).
- **SR-14** Upstream strings and admin-supplied branding (names, result text, colours, sponsor links or image references) are rendered without `dangerouslySetInnerHTML` or unvalidated interpolation into CSS, `style` text or URLs, and config PATCH accepts only schema-listed fields with validated values (Tampering: script and style injection).
- **SR-15** New dependencies are limited to those with a stated purpose and the lockfile is committed (Supply chain).
