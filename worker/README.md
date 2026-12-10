# The Workers

| File | What it is |
|---|---|
| `lrf-plan-sync.js` | Cloud sync of the plan (R2 bucket `PLAN`, secret `SYNC_KEY`). Set-up is in the main `README.md`. |
| `lrf-variety-fetch.js` | Fetches supplier pages for the seed library's reader (secret `LRF_KEY`). |
| `lrf-order-import.js` | Reads order mail from the farm's Gmail and leaves each order under `incoming/` in the plan's bucket. |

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
