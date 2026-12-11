# The Workers

| File | What it is |
|---|---|
| `lrf-plan-sync.js` | Cloud sync of the plan (R2 bucket `PLAN`, secret `SYNC_KEY`). Set-up is in the main `README.md`. |
| `lrf-variety-fetch.js` | Fetches supplier pages for the seed library's reader (secret `LRF_KEY`). |
| `lrf-order-import.js` | Reads order mail from the farm's Gmail and leaves each order under `incoming/` in the plan's bucket. |
| `lrf-ecowitt-collector.js` | Polls configured Ecowitt soil gateways on a timer, fills history gaps, and serves read-only normalized soil data. |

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

What it writes: `incoming/orders/<vendor>--<order>.json` (one per order), `incoming/index.json`, `incoming/last-run.json` and `incoming/run-lock.json` (one run at a time). The sync Worker (`lrf-plan-sync.js`) reads and lists only `plan`, `snap/` and `day/`, so it never touches `incoming/`.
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
