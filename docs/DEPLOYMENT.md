# Deployment on Vercel

You need a computer once, for this setup. After it, phones are enough.

## 1. Check the plan

Vercel's Hobby plan is [only for personal or non-commercial use](https://vercel.com/legal/terms). If sponsors pay you, use a paid plan or another host.

## 2. Make the secrets

```
npm install
npm run hash-password
```

Keep the two printed lines. Do not put them in Git.

## 3. Create the project

1. In Vercel, choose **Add New > Project** and import this repository. No build setting needs a change.
2. In the project, open **Storage** and add **Upstash for Redis**. Connect it to the project. This adds the Redis settings.
3. Open **Settings > Environment Variables** and add `ADMIN_PASSWORD_HASH` and `SESSION_SECRET`.
4. Add `STUMPS_API_KEY` when you have it. See [API integration](API_INTEGRATION.md#get-a-key).
5. Deploy again. New settings work only after a new deployment.

Choose a Vercel function region and a Redis region that are near each other. Every score request uses both.

## 4. Check it

1. Open your site address on a phone and log in.
2. The Live page must show **Connection: Good** in demo mode.
3. Press **Restart demo** and watch the preview for one minute.
4. Log out, log in again, and check that your settings are still there. This shows that Redis works.

If the site says "The server is not set up yet", open the Vercel log. It names the missing setting.

## Free plan limits

| Service | Free amount a month | Use |
|---|---|---|
| Upstash Redis | 500,000 commands | About 7,200 an hour with one overlay, so about 69 hours of streaming |
| Vercel Hobby | 1,000,000 function calls | About 1,200 an hour for each open overlay, and 700 for the dashboard |

These use numbers are calculated from the code, not measured. Close the dashboard when you do not need it, because its preview is also an overlay.

## Change the password or a key

Run `npm run hash-password` again, replace the values in Vercel, and deploy. This logs out every session. The overlay URL stays the same, because it is stored in Redis. If you delete the Redis database, the URL and all settings are lost.
