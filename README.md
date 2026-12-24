# Stumps Live Overlay

A live cricket scoreboard for Facebook Live. Score in the [Stumps](https://stumpsapp.com) app on one phone. Stream with PRISM Live Studio on another phone. The score appears on the video by itself.

- No laptop, no OBS and no second score entry
- One overlay URL for the whole tournament
- Goes to the next match automatically
- Portrait and landscape, four themes, team and sponsor logos, animations
- Demo mode that needs no API key

## What is checked, and what is not

| Item | Status |
|---|---|
| Cricket maths, events, match switching, failures, login, settings | Automated tests |
| Both layouts, transparent page, phone dashboard, full demo with two matches | Automated tests in desktop Chrome |
| Stumps response format | Tested with the examples in the official API document |
| **Real Stumps matches** | **Not tested.** Needs an API key |
| **PRISM on iPhone 11: transparent background, size, long use** | **Not tested.** PRISM does not document it. Use the [device checklist](docs/PRISM_SETUP.md#device-checklist) |
| **Facebook Live safe area** | **Not tested** on a real stream |
| **Redis on Vercel** | **Not tested.** Needs your accounts |

Do the device checklist before the tournament day.

## Try it on a computer

Needs Node.js 20.9 or newer.

```
npm install
npm run hash-password
```

Copy `.env.example` to `.env.local` and put in the two lines that the command printed. Then:

```
npm run dev
```

Open http://localhost:3000 and log in. The app starts in demo mode.

## Tests

| Command | What it runs |
|---|---|
| `npm run typecheck` | TypeScript |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Build and browser tests. Run `npx playwright install chromium` first, or set `E2E_CHANNEL=chrome` to use the Chrome on your computer |

## Guides

1. [Deployment](docs/DEPLOYMENT.md)
2. [Admin dashboard](docs/ADMIN_GUIDE.md)
3. [PRISM Live Studio](docs/PRISM_SETUP.md)
4. [Facebook Live](docs/FACEBOOK_SETUP.md)
5. [Troubleshooting](docs/TROUBLESHOOTING.md)
6. [Stumps API integration](docs/API_INTEGRATION.md)
7. [Architecture](docs/ARCHITECTURE.md)

This project is not made or supported by Stumps, PRISM Live Studio or Facebook.
