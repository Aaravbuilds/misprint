# Local setup and Vercel deployment

## A. Local (Windows, macOS or Linux)

1. Install Node.js **24.x** from https://nodejs.org/.
2. Extract this ZIP and open the `misprint-nextjs` folder in VS Code.
3. Open its integrated terminal. Run `npm ci`, then `npm run dev`.
4. Visit http://localhost:3000. Use different browser profiles/devices for separate players.

The app automatically creates `.data/misprint.sqlite`. This file contains local games and private statements: don't commit it. Stopping and restarting the server preserves rooms. You may remove this file while the app is stopped to erase your local test data. This local database is separate from deployed Redis data.

For an optional custom local path, copy `.env.example` to `.env.local` and set `MISPRINT_SQLITE_PATH`. Both Redis values may remain empty for local SQLite. If either Redis value is supplied, both must be valid.

## B. Persistent database for Vercel

1. Create an Upstash Redis database through https://console.upstash.com/ or the Vercel Marketplace integration.
2. Choose a region close to your intended Vercel function region.
3. Copy the database's REST URL and **write-capable** REST token.
4. Store them as `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel Project Settings → Environment Variables.
5. Add them for Production and, if desired, Preview/Development. Use separate databases for previews if you want test and live matches isolated.

No SQL migration or seeded data is required for Redis. Keys are created as rooms open and expire automatically. The app namespaces keys as `misprint:v1:`. Tokens remain on the server. Upstash plan limits/pricing apply; no paid plan has been purchased or provisioned for you.

## C. Deploy

1. Put the extracted source at the root of a GitHub repository. Include `package-lock.json`; exclude `.env.local`, `.data`, `node_modules`, `.next` and `.vercel`.
2. Import the repository in Vercel.
3. Use the **Next.js** framework preset, **Node.js 24.x**, install command `npm ci`, build command `npm run build`, and default output directory. `vercel.json` already declares the framework and build command.
4. Add the two environment variables from section B before deploying.
5. Deploy. Open the production HTTPS URL, create a room, and invite at least two other independent browser profiles/devices.
6. Complete a match, refresh mid-round, and try a rematch to verify the configured live database.

You can also install Vercel CLI from its official package and run `vercel` from this folder, then set the environment variables and deploy to production. The source is deployment-ready; it has not been deployed into your Vercel account and no Upstash credentials are bundled.

## Troubleshooting

- **Service temporarily unavailable on Vercel:** confirm both environment variables, a write-capable token, and redeploy after adding them. The app refuses filesystem storage on Vercel.
- **Second tab has the same player:** expected. Tabs share the guest cookie. Use separate profiles, normal versus incognito, or another device.
- **Room appears lost after clearing cookies:** guest cookies identify a seat. Nicknames cannot reclaim another person's session.
- **Friends Mode waiting for a writer:** let them reconnect, or the host can use Settings → Regroup in lobby. No named submission completion list is exposed.
- **Disconnected host:** active clients continue polling; control transfers after 45 seconds.
- **LAN phone can't connect:** verify the same Wi-Fi, LAN IP, port 3000, and local firewall. Do not use `localhost` on the phone to reach your computer.
- **Room code copy fails over LAN HTTP:** use the displayed code manually. Production HTTPS supports clipboard access in supported browsers.
- **Polling costs/limits:** normal clients request updates about once every 1.2 seconds. Choose a database plan appropriate to concurrent players and monitor usage before a large launch.

## Official references checked for this package

- Next.js deployment: https://nextjs.org/docs/app/getting-started/deploying
- Vercel Node runtime: https://vercel.com/docs/functions/runtimes/node-js
- Upstash REST commands and authentication: https://upstash.com/docs/redis/features/restapi
- Redis atomic scripting: https://redis.io/docs/latest/develop/programmability/eval-intro/
- Node SQLite API: https://nodejs.org/api/sqlite.html
