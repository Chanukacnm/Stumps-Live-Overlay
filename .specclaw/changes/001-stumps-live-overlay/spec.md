# Spec: Stumps Live Cricket Scoreboard Overlay

**Change:** 001-stumps-live-overlay
**Created:** 2026-12-24
**Status:** 🟡 Draft

## Overview

A web app that reads live scores from the Stumps API and shows them on a transparent page. PRISM Live Studio on an iPhone 11 loads that page as a web widget. An admin controls it from a phone.

## Requirements

### Functional Requirements

- **FR-1** Read matches and live scores from Stumps API v2.
- **FR-2** Show the scoreboard at one permanent URL, in portrait and landscape.
- **FR-3** Switch matches automatically inside one tournament, with manual control.
- **FR-4** Animate score events once, and never replay old ones.
- **FR-5** Give a phone dashboard for matches, branding, sponsors, animations and connection status.
- **FR-6** Give a labelled demo mode that needs no API key.

### Non-Functional Requirements

- **NFR-1** A failed request never clears or changes the shown score.
- **NFR-2** Stay under 100 Stumps requests a minute.
- **NFR-3** Overlay animations use only `transform` and `opacity`.
- **NFR-4** Security requirements SR-1 to SR-15, with one change to SR-5 (see AC-24).

## Acceptance Criteria

**Cricket logic**
- **AC-1** `"3.2"` is 20 balls, `"4."` is 24 balls. An invalid overs text is an error, not zero.
- **AC-2** In a 4-over chase, balls left, runs needed, current rate and required rate are correct, also at 0 balls bowled and 0 balls left.
- **AC-3** A super over uses 6 balls. Test and hundred-ball formats show no balls left.
- **AC-4** The documented API examples (chase, super over, completed, scheduled) normalize correctly. Missing optional values become blank, never invented.
- **AC-5** The last six balls cross an over boundary. If an over was only partly seen, older balls are left out.

**Events**
- **AC-6** FOUR, SIX, WICKET, WIDE, NO BALL, over completed, innings break, target, match started, match completed and winner are each detected.
- **AC-7** The same state polled twice gives no second event. A new overlay does not play old events.
- **AC-8** An undone or edited ball changes the score with no animation. Entering the same ball again does not animate twice.
- **AC-9** Four runs without an increase in the batters' `fours` count is not shown as FOUR.

**Switching**
- **AC-10** After a match completes, its result shows for the configured time, then the only other live match of the same tournament is shown. The URL does not change.
- **AC-11** With two or more live matches, there is no automatic switch, and the admin is told.
- **AC-12** A match from another tournament is never selected automatically.
- **AC-13** A manual selection stays until that match completes.

**Reliability**
- **AC-14** On timeout, 401, 404, 429, 5xx or invalid JSON, the last score stays, and the error is saved for the dashboard.
- **AC-15** 429 waits for `Retry-After`. Repeated failures wait longer each time, up to 60 seconds.
- **AC-16** Many parallel overlay requests cause one Stumps call per interval.
- **AC-17** The overlay recovers by itself after a network loss, and shows a small stale mark while data is old.

**Overlay and dashboard**
- **AC-18** Portrait (1080x1920) and landscape (1920x1080) render, with a fully transparent background outside the scoreboard, and no scrollbars or controls.
- **AC-19** Four themes, colours, font, scale, opacity, position, sponsor rotation, animation time and animation on/off all change the open overlay with no reload.
- **AC-20** All dashboard functions work at 390 px width with no sideways scroll.
- **AC-21** Demo mode shows runs, boundaries, wickets, extras, a correction, innings change, completion, next match and a network loss. A DEMO label is always visible.

**Security**
- **AC-22** All admin routes return 401 without a valid session. Logout and password change end old sessions (SR-1, SR-2).
- **AC-23** State-changing requests with a missing or different `Origin` are refused. Login is limited per address and in total, before password checking (SR-3, SR-4).
- **AC-24** In production the app refuses to serve if the password hash, session secret or Redis settings are missing or invalid. If only the Stumps key is missing, demo mode works and Stumps mode reports a clear error (SR-5, changed because FR-6 needs it).
- **AC-25** No secret, club ID or error detail is in the public overlay response or browser files. No real secret is in the repository (SR-6, SR-7, SR-10).
- **AC-26** Channel IDs are random 128-bit values. Unknown IDs return 404 with no Stumps call (SR-8, SR-9).
- **AC-27** Bad club and match IDs are refused, and redirects are not followed (SR-11).
- **AC-28** Logo upload checks real file content, size and total count, and logos are served safely (SR-12, SR-13).
- **AC-29** Settings accept only listed fields with valid values, and no raw HTML is rendered (SR-14, SR-15).

**Documents**
- **AC-30** README, `.env.example` and the guides exist, and list what is not verified on a real device or with a real API key.

## Edge Cases

- Match deleted in Stumps while on screen: keep the last score and show an error in the dashboard.
- Completed match reopened by the scorer while still on screen: go back to live.
- Both batters have no strike mark after a wicket: show both without a mark.
- Team or player name is null: show a dash.
- First overlay request with nothing saved and Stumps down: show nothing, not zero.

## Dependencies

- Stumps API key, from the user. Not available today.
- Upstash Redis database, from the user, for deployment.
- iPhone 11 with PRISM, from the user, for device tests.

## Notes

AC-17 inside PRISM, AC-18 inside PRISM, and all live Stumps traffic need checks by the user. Automated tests cover the browser and the published API schema only.
