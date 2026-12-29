# Messages on the phone

A private Worker (`lrf-messages`) that keeps the addresses of the farm's own phones and sends a message to one of them by Web Push. The rules a grower sees are in [docs/product/shell.md](../../docs/product/shell.md#messages-on-the-phone).

| File | What it is |
|---|---|
| `service.mjs` | The list of phones, and what the planner may ask |
| `push.mjs` | One message to one phone: the encryption (RFC 8291), the signature (RFC 8292), what a push service's answer means |

**Who may ask.** It has no public address. The sync service checks the grower's sign-in and passes `/messages` on through its binding `MESSAGES`. A crew helper's key and a friend's farm never reach it.

**What it can't do yet.** It sends a test, to the phone that asks. The greenhouses' emergencies, the page and the messages by day follow (#1720).

**What it does not promise.** A push service accepting a message is not the message arriving. The emergency email and the controller's own alarm stay on.

## Putting it up

It has to be up before the sync service is deployed with the binding: Cloudflare refuses a deploy that names a Worker it doesn't have.

1. Create an R2 bucket named `lrf-messages`.
2. Deploy with `wrangler.jsonc` in this folder.
3. Set the secret `MESSAGE_KEY`: a new P-256 private key as JSON (JWK). It is made and stored in one step, so that nobody sees it, and it is never written in the repository or a comment:

   ```sh
   node -e 'crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]).then(k => crypto.subtle.exportKey("jwk", k.privateKey)).then(k => console.log(JSON.stringify(k)))' | npx wrangler secret put MESSAGE_KEY -c worker/messages/wrangler.jsonc
   ```

**Never replace the key without need.** Each phone said yes to this one: with another, every phone has to turn messages on again.

Until the bucket and the key are there, `GET /messages` answers `{ configured: false }`.

Checks: `node tools/messages_worker_test.mjs` (`phone messages` in the fast checks) and its faults, `sh tests/faults.sh phonemessages`. They send nothing to anyone.
