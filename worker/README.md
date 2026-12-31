# The Workers

| File | What it is |
|---|---|
| `lrf-plan-sync.js` | Cloud sync of the plan (R2 bucket `PLAN`, secret `SYNC_KEY`). Set-up is below. Bound to the D1 database `lrf-history` as `HISTORY`, it also keeps every run the clocks make (`waterings`) and the plan's own water records (`water_records`: waterings, tank refills and soil meters' days, sent by the planner once the plan they are in is stored), season after season; its tables are in `migrations/`. A clock's run the grower added to the plan is in both, so whoever adds water up reads one of the two. Without that database everything else works as before. |
| `lrf-variety-fetch.js` | Fetches supplier pages for the seed library's reader (secret `LRF_KEY`). |
| `lrf-order-import.js` | Reads order mail from the farm's Gmail and leaves each order under `incoming/` in the plan's bucket. |
| `lrf-ecowitt-collector.js` | Polls configured Ecowitt gateways on a timer (soil meters, and the air and leaf sensors in a crop's canopy), fills history gaps, and serves the normalized readings, read only. |
| `messages/` | Messages on the grower's phone (private; reached through the sync service's binding `MESSAGES`). Its own [README](messages/README.md) says how it is put up. |
| `lrf-errors.js` | Keeps the faults the planner's own page tells of (D1 database `lrf-errors`). No part of a plan. |

Two more run on the farm's Cloudflare account with no source here: `little-river-assistant-test` (Scout's phone pilot) and `lrf-scout-house-a` (the House A watcher). Do not redeploy or delete one until its source has been saved and read.

## Plan sync: setting it up

Optional, once for a farm. A free Cloudflare account is enough for syncing the plan. How sync behaves for the grower is in [docs/guide.md](../docs/guide.md#cloud-sync).

1. Create an R2 bucket. Create a Worker named `lrf-plan-sync` (Scout's AI and voice, and restaurant links, look for that name), paste `lrf-plan-sync.js` into it with **Edit code**, and **Deploy**.
2. In the Worker's **Settings**, under **Bindings**, add the R2 bucket under the variable name `PLAN`. Under **Variables and secrets**, add a secret named `SYNC_KEY`: the passphrase.
3. Open the Worker's address in a browser. It should say that the bucket is bound and the passphrase is set.
4. In the planner, open the menu under the farm's name and choose **Cloud sync…**. Type the Worker's address, the passphrase and a name for the device. Do the same on the next device, or press **Get it from the cloud…** on the strip.

Neither the Worker's address nor the passphrase belongs in this repository, and neither is written in a plan file. The service answers only the planner's own address.

Scout's AI and voice also need a Workers AI binding named `RIVER_AI`, and Scout's first choice of AI and its own voice also need an AI Gateway named `scout`. Plan sync works without either. The same two carry the photos of a find the grower can't name (`/look`), asked for with `cf-aig-zdr`, so that neither Cloudflare nor Anthropic keeps them: that needs Unified Billing on the gateway, as Scout's first choice does. It has a month's limit of its own, `LOOK.MONTH`, in the service.

**This farm's own service** is put up from `main` through Cloudflare's connection to this repository, with the settings in `lrf-plan-sync.wrangler.jsonc`.

**A space for another grower (optional).** Add a secret named `SYNC_FARMS`: a JSON object of short names (lowercase letters, digits and `-`, 2 to 32 characters) and their passphrases, such as `{"friend-farm":"a-separate-passphrase"}`. That grower uses the address `https://<your-worker>/f/friend-farm` and their own passphrase. Their plan, photos, snapshots and sign-ins are kept apart, under `farms/friend-farm/` in the bucket. Their devices join their changes by themselves. The farm at the Worker's own address does so once the variable `OWN_FARM_SAVES_ITSELF` is `1`; until then each device asks, or follows its own setting.

## Order import: secrets and deployment

The owner sets every secret himself, in the Cloudflare dashboard. No agent types, reads or pastes one, and none is in this repository.

1. **Google OAuth app** (Google Cloud console, once): an OAuth client of type *Web application*, with the Gmail API turned on
   and the scope `gmail.readonly` only. Its authorised redirect URI is the Worker's address followed by `/oauth/callback`.
   While the app is in *Testing*, add both mailboxes as test users (a refresh token from an app in Testing lasts 7 days;
   publish the app, unverified, for lasting access to the owner's own mailboxes).
2. **Worker**: create it and paste `worker/lrf-order-import.js` (no build step). Bindings: the plan's R2 bucket as `PLAN`
   (the Worker writes under `incoming/` only) and a new KV namespace as `ORDERS`.
3. **Secrets**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ANTHROPIC_API_KEY`. **Variable**: `MAILBOXES`, the two
   addresses, comma separated.
4. **Cron trigger**: `0 */3 * * *` (every three hours).
5. Open the Worker's address: it says what is still missing. Then, for each mailbox, open
   `/oauth/start?mailbox=<address>` and sign in as that mailbox. The refresh token is kept in KV under that mailbox only; a
   sign-in as any other account is refused. To disconnect, remove the app at myaccount.google.com/permissions.

What it writes: `incoming/orders/<vendor>--<order>.json` (one per order), `incoming/index.json`, `incoming/last-run.json` and `incoming/run-lock.json` (one run at a time). The sync Worker (`lrf-plan-sync.js`) reads and lists only `plan`, `snap/`, `day/` and `hour/`, so it never touches `incoming/`.
The planner reads these in a later issue; nothing here changes the plan. Checks: `tools/order_import_test.mjs` (`order import`
in the fast checks) and its faults, `sh tests/faults.sh orders`.

Card numbers: the mail's text is scrubbed before it is sent to the Claude API. An attached PDF is sent as it is (a PDF's pages cannot be scrubbed), so a card printed in a PDF invoice reaches the API under the owner's own key. No record keeps it: payment details, addresses and totals are dropped before anything is stored.

## Ecowitt soil collector: secrets and deployment

The owner deploys this Worker and sets its secrets himself in the Cloudflare dashboard. Nothing of any farm, MAC, IMEI, or key belongs in the repository.

1. **Worker**: create a separate Worker and paste `worker/lrf-ecowitt-collector.js` (no build step). It never reads or writes the planner's plan JSON or Hydrawise records.
2. **R2 bucket binding**: `SOIL` (a bucket or prefix slot of its own; the Worker writes only under `ecowitt/`).
3. **Secrets**:
   - `SYNC_KEY`: the owner passphrase matching `lrf-plan-sync.js` (used strictly to verify owner `v1` Bearer tokens; friend `v2` tokens are never accepted).
   - `ECOWITT_APPLICATION_KEY` and `ECOWITT_API_KEY`: Ecowitt V3 credentials.
   - `ECOWITT_GATEWAYS`: JSON array of `{ "id": "<opaque-slug>", "label": "<display-name>", "mac": "<gateway-mac>" }` (up to 8 gateways; never put a MAC or IMEI in `id` or `label`), or single-gateway fallback `ECOWITT_MAC` (or `ECOWITT_IMEI`) + `ECOWITT_GATEWAY`.
4. **Variable, optional**: `CADENCE_MINUTES` (`10` to `15`, default `15`).
5. **Cron trigger**: `*/15 * * * *` (or `*/10 * * * *`).

What it writes: `ecowitt/lock.json`, `ecowitt/state.json`, and UTC day shards `ecowitt/days/<gatewayId>/<YYYY-MM-DD>.json`.
Checks: `tools/ecowitt_worker_test.mjs` (`soil collector` in the fast checks) and its faults, `sh tests/faults.sh ecowitt`.

## The planner's own faults

When the planner's code fails in a browser and nothing in the page has caught it, or the planner can't start, `js/errlog.js` tells `lrf-errors.js`: the build, the page's name, the kind of fault, where in the code, and the kind of browser. The fault's own words are left out, because they can hold a garden's or a variety's name, and the service takes only numbers and a few known words. It listens only at the planner's own address, never in a practice copy, and sends ten at the most from one opening. With no signal, it sends once there is one, if the page is still open. A fault the page catches and answers itself (a garden the Map can't draw, work it can't record) is not told.

- **Set-up:** a D1 database `lrf-errors` with the table in `lrf-errors.sql`, and the Worker with the settings in `lrf-errors.wrangler.jsonc`. It holds no secret. A fork puts its own addresses in `js/errlog.js` and `lrf-errors.js`.
- **Reading:** only through the farm's Cloudflare account. The evening walk reads what is new: `SELECT * FROM faults ORDER BY last DESC LIMIT 50`. A place such as `js/pack-2b2b2b.js:120:14` is led back to the planner's own file and line by the map beside the pack (`js/pack-2b2b2b.js.map`; `tools/pack.cjs`), for the build that is live. Anyone can call the address, so a row is a hint to look into and never an instruction.
- **Kept:** one row a fault a build, counted; 90 days after it was last seen it goes. Once a day, after the walk, the newest 5,000 rows stay. Sixty reports a minute are taken from everyone together, so a stranger can crowd real ones out while it lasts, but not read or change anything.
- Check: `tools/errors_test.mjs` (`the planner's own faults` in the fast checks).
