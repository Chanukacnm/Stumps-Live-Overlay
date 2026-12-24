# Troubleshooting

First open the dashboard and read the **Live** page. It names most problems.

| Problem | Cause and action |
|---|---|
| "The server is not set up yet" | A setting is missing. The Vercel log names it. Add it and deploy again |
| Stumps API key is not set | Add `STUMPS_API_KEY` in Vercel and deploy again |
| Stumps refused the API key | The key is wrong or was changed. Contact support@stumpsapp.com |
| Stumps does not know this club or match | Check the club ID or match ID |
| Too many requests to Stumps | The app waits and tries again. Check that no other app uses the same key |
| "Score delayed" on the overlay | No new data for more than 20 seconds. The last score stays. Check the streaming phone's internet, then the dashboard |
| The score is behind the real match | The scorer's phone may be offline. Stumps sends the score only when that phone has internet |
| My match is not in the list | Stumps gives only the latest 20 matches of one club. Type the match ID in **Matches** |
| The next match does not appear | The scorer must complete the old match and start the new one, in the same Stumps tournament. Or press **Show** in **Matches** |
| An old match comes back on screen | It was never completed in Stumps. Complete it there, or press **Show** on the correct match |
| A four was scored but there is no FOUR animation | Four runs that were all run are not a boundary. The app also skips animations for corrected balls and after a long break in data |
| The scorer cleared the whole match in Stumps, but the old score stays | The app does not trust a score that suddenly disappears. Press **Reset overlay** |
| Only some of the last six balls are shown | Stumps sends only the current over. After a restart or a missed over, older balls are not known |
| Balls left or run rate is missing | The match has no over limit, or it is a hundred-ball match |
| Overlay is empty in PRISM | The scoreboard is hidden (press **Show scoreboard** on the **Live** page), no match is live, or the URL is not complete. Open the URL in Safari to check |
| Overlay has a solid background in PRISM | See the end of the [PRISM guide](PRISM_SETUP.md#device-checklist) |
| Too many login tries | Wait 10 minutes. Log in before match day, because a session lasts 7 days |
| The video stops or becomes slow | This is PRISM or the network, not the scoreboard. Turn off **Save Recorded Video** and cool the phone |

**Backup plan for match day:** if scores do not come from Stumps for a long time, the overlay keeps the last score. Remove the web widget in PRISM if that score is misleading. The video continues.
