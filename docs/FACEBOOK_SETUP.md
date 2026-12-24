# Facebook Live setup

Based on the [PRISM guide](https://guide.prismlive.com/mobile/guides/streaming/configuration/setting-detailed-options-for-youtube-twitch-and-facebook), checked on 2026-12-24.

1. In PRISM, open the **LIVE** tab, tap **Ready**, then **My channels**.
2. Tap **+**, choose **Facebook**, and log in. Do this yourself. This app never asks for your Facebook password.
3. Give PRISM the permissions for the page you want to use.
4. Set the title, and choose your timeline or page.
5. First stream with the audience **Only me**, and do the [device checklist](PRISM_SETUP.md#device-checklist).
6. Tap **Go Live**.

## Limits

- **Facebook groups do not work.** PRISM [stopped group streaming](https://guide.prismlive.com/mobile/announcement/service-disruption/facebook-group-streaming-discontinued) after a Facebook change. Stream to a page, then share the video in the group.
- **Do not use Facebook by custom RTMP.** PRISM says this way [needs a computer](https://guide.prismlive.com/mobile/guides/streaming/rtmp/connecting-facebook-via-rtmp).
- Facebook has its own rules for new accounts, long videos and paid sponsors. Check them in your Facebook account.

## Portrait safe area

Facebook shows comments and buttons over the lower part of a portrait video. The scoreboard starts with 22% empty space at the bottom. This is a starting value, not a Facebook number. Change it in **Look > Space from the edge, portrait** after you see your test video on a phone.
