/* The order service's own code (worker/orders) on a book in memory, for tests/orders_check.py. One JSON line in, one out.
   No request leaves the process: QuickBooks is a sandbox stand-in that is never called. */
import readline from 'node:readline';
import { fakeBucket } from '../tools/fake_r2.mjs';
import { handle } from '../worker/orders/service.mjs';

const env = { BOOK: fakeBucket().bucket, QBO_MAP: { realm: '100', mode: 'sandbox', customers: {}, items: {} },
  QBO_CLIENT_ID: 'test', QBO_CLIENT_SECRET: 'test', QBO_REFRESH_TOKEN: 'test' };
let sheets = {};
for await (const text of readline.createInterface({ input: process.stdin })) {
  const { path, input, harvest, kitchen, now, setup } = JSON.parse(text);
  let reply;
  try {
    if (setup) {
      sheets = setup;
      reply = { ok: true };
    } else {
      const buyer = kitchen || input.buyer;
      reply = await handle(env, path, { input, harvest, sheet: sheets[buyer], sheets: Object.values(sheets) }, now);
    }
  } catch (e) {
    reply = { error: e.message, status: e.status || 500 };
  }
  process.stdout.write(JSON.stringify(reply) + '\n');
}
