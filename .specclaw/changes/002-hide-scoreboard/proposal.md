# Proposal: 002-hide-scoreboard

**Size:** bounded. **Date:** 2026-12-24. **Requested by:** the user, in chat.

- **Problem:** the admin cannot take the scoreboard off the video, for example during a drinks break, without opening PRISM.
- **Solution:** one setting, `visible`, and one button on the Live page. When it is off, the overlay page is empty and transparent. Scores continue to update in the background.
- **Out of scope:** hiding single parts of the scoreboard, and hiding by a timer.
- **Rules:** settings saved before this change stay visible. Animations that happen while hidden are not played later. Saving another setting does not change `visible`.
