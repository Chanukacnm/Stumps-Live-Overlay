# Stumps API integration

Source: [official documentation](https://api.stumpsapp.com/docs/) and its [OpenAPI file](https://api.stumpsapp.com/docs/openapi-v2.yaml), read on 2026-12-24.

**Status: not tested with a real key.** The code follows the published format, and the tests use the published examples.

## Get a key

Email **support@stumpsapp.com** from the address registered in Stumps. Send your profile ID and club ID. The documentation promises no answer time, so ask early. Also ask:

1. Does the club match list include every match of our tournament, also matches between other clubs?
2. Do overlays with sponsor logos need any permission?

No separate terms for API use were found on the Stumps site.

## Facts

| Topic | Documented |
|---|---|
| Access | Free, read-only, only GET |
| Login | `apiKey` header. The key must stay private |
| Limit | 100 requests a minute for each key. Failed requests also count |
| Updates | No webhook or push is documented, so the app polls |
| Old version | Addresses without `/v2/` stop on 1 January 2028. This app uses only v2 |

## Endpoints used

| Endpoint | Used for | How often |
|---|---|---|
| `/v2/clubs/{clubID}/matches` | Match list, status, tournament, team names | Every 60 seconds in a match, every 5 seconds between matches |
| `/v2/matches/{matchID}/live` | Score, batters, bowler, current over | Every 3 seconds in a match, every 5 seconds while a result is shown |
| `/v2/matches/{matchID}/scorecard` and `/squad` | Names, only for a match that is not in the list | Once for each match |

This is at most about 24 requests a minute, for any number of overlays.

## What the API does not give

| Missing | What the app does |
|---|---|
| Tournament list | Groups the club's latest 20 matches by tournament ID |
| Logos | The admin adds them |
| Earlier overs | Remembers balls it has seen. It never guesses a ball |
| Balls left, run rates | Calculates them from legal balls |
| How hundred-ball overs are counted in the live score | Hides balls left and run rates |

## Errors

| Answer | What the app does |
|---|---|
| 429 or 503 with `Retry-After` | Waits at least that time. **Refresh now** cannot skip a 429 wait |
| Any failure | Keeps the last score. Waits 3, 6, 12, 24, 48, then 60 seconds |
| An answer in the wrong format | Not used. The last score stays |
| New fields or codes | Ignored, as the documentation advises |

## First test with a real key

1. Add the key, choose **Stumps app**, and enter the club ID.
2. Start a short practice match in Stumps and score one over, with a wide, a four, a wicket and one undo.
3. Compare every number with the Stumps app.
4. Complete it, start a second match in the same tournament, and check the change.
