# PRISM Live Studio setup (iPhone)

Checked with the [PRISM guide](https://guide.prismlive.com) on 2026-12-24. Names in the app can change.

## Add the scoreboard

1. Copy the overlay URL from the dashboard.
2. Open PRISM, choose **LIVE** and the camera.
3. Hold the phone the way you will stream. **Portrait or landscape cannot change after the stream starts.**
4. Swipe right to open **My Studio**. Tap **Widget**, then **Web**.
5. Paste the URL.
6. Resize the widget to cover the full screen. The page places the scoreboard itself.
7. Fine position: use **Look** in the dashboard, not PRISM.

Use the portrait URL for a portrait stream, and the landscape URL for a landscape stream.

## Good to know

- The free version of PRISM shows at most [two overlays](https://guide.prismlive.com/mobile/guides/widgets-and-effects/others/source-usage-limit-guide) at one time. This scoreboard is one. Sponsors are already inside it.
- PRISM [reports lower frame rates from heat](https://guide.prismlive.com/mobile/feature-update/ios-update) on iOS 26.4 and later. It advises to turn off **Save Recorded Video**.
- PRISM shows its own watermark. It can be hidden in **My page > Settings**.
- If part of the scoreboard is cut, open **More** and change **View Screen Full** to **View Screen Fit**. This shows exactly what viewers see.

## Device checklist

PRISM does not document these points, so test them on your iPhone 11 before the tournament. Use demo mode and a private test video.

- [ ] The camera picture is visible around the scoreboard. The page is transparent.
- [ ] The full scoreboard is visible to viewers, in the orientation you will use.
- [ ] Facebook buttons and comments do not cover the score, on another phone.
- [ ] The score changes by itself while live.
- [ ] Animations play once and look smooth.
- [ ] Turn on flight mode for 30 seconds. **Score delayed** appears, the score stays, and it updates after the network returns. The video itself may stop, which is normal.
- [ ] Lock the phone or change to another app, then return. The score updates again.
- [ ] Stream for one full match. Check heat, battery and frame rate.
- [ ] The demo goes from match 1 to match 2 while the stream continues.

**If the background is not transparent,** the overlay cannot be used over the full camera picture. Tell the developer, and use the overlays.uno scoreboard inside PRISM for that day. That one needs scores entered by hand.
