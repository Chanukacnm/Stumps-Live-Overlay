# Review log

Five review rounds were done on 2026-12-24, before the first release. After each round, the problems were fixed and the tests were run again.

| Round | Subject | Main problems found and fixed |
|---|---|---|
| 1 | Function, with browser tests | Login page was made at build time and could stay on "not set up". Demo innings had 25 balls. Long names did not fit in one landscape theme. Winner banner could wait behind small banners |
| 2 | Performance | Next match could be found up to 15 seconds late, now about 5. Measured in desktop Chrome: 147 KB first load, 1.3 KB for each update, main thread 0.36% busy |
| 3 | Security, by a separate reviewer | One address could lock out the admin login. Logo address had no request limit. A rate limit answer was ignored in one place. Request bodies were read before the size check |
| 4 | Architecture and correctness, by a separate reviewer | Score froze between innings. A wrong match ID cleared the score. A forgotten match was shown as next. Old banners after a long outage. False target banner. Lost slider change. Late result text. Refresh could pass the request limit. Two admins could overwrite each other. Missing match start banner |
| 5 | Regression | All tests again after all fixes. No new problem |

Final result: 118 unit and integration tests and 14 browser tests pass. `npm audit` shows no known problem.

## Accepted limits

- If a scorer clears a whole match in Stumps, the old score stays until **Reset overlay** is pressed.
- Outside Vercel, all visitors share one request limit.
- Tests ran in desktop Chrome. PRISM, iPhone 11, Facebook, real Stumps data and Redis on Vercel are not tested.
