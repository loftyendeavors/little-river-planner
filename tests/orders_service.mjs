/* The order service's own code (worker/orders) on a book in memory, for tests/orders_check.py. One JSON line in, one out.
   No request leaves the process. QuickBooks is a stand-in: first one that is set but matches nobody, and after {books:true} one
   the grower signs in to himself, answered by a made-up Intuit. */
import readline from 'node:readline';
import { fakeBucket } from '../tools/fake_r2.mjs';
import { handle, drain } from '../worker/orders/service.mjs';
import { callback } from '../worker/orders/connection.mjs';

let env = { BOOK: fakeBucket().bucket, QBO_MAP: { realm: '100', mode: 'sandbox', customers: {}, items: {} },
  QBO_CLIENT_ID: 'test', QBO_CLIENT_SECRET: 'test', QBO_REFRESH_TOKEN: 'test' };
let sheets = {}, invoice = 1081;
const intuit = async (url, options = {}) => {
  const u = new URL(url), q = u.searchParams.get('query') || '';
  if (u.pathname.endsWith('/tokens/bearer')) return Response.json({ access_token: 'made-up', refresh_token: 'made-up', expires_in: 3600 });
  if (u.pathname.includes('/companyinfo/')) return Response.json({ CompanyInfo: { CompanyName: 'Example Farm' } });
  if (u.pathname.endsWith('/pdf')) return new Response('%PDF-1.4');
  if (/from Customer/.test(q)) return Response.json({ QueryResponse: { Customer: [{ Id: '40', DisplayName: 'Guest Kitchen', PrimaryEmailAddr: { Address: 'office@guest.example' } },
    { Id: '41', DisplayName: 'HARBOR CAFE LLC', PrimaryEmailAddr: { Address: 'books@harbor.example' } }, { Id: '42', DisplayName: 'Dune House' }] } });
  if (/from Item/.test(q)) return Response.json({ QueryResponse: { Item: [{ Id: '3', Name: 'Vegetables' }, { Id: '4', Name: 'Flowers' }, { Id: '6', Name: 'Microgreens' }] } });
  if (/from Invoice/.test(q) || !options.body) return Response.json({ QueryResponse: {} });
  const b = JSON.parse(options.body);
  return Response.json({ Invoice: { Id: String(++invoice), DocNumber: String(invoice), CustomerRef: b.CustomerRef, TotalAmt: b.Line.reduce((n, l) => n + l.Amount, 0) } });
};
for await (const text of readline.createInterface({ input: process.stdin })) {
  const { path, input, harvest, kitchen, now, setup, books, signedIn, tick } = JSON.parse(text);
  let reply;
  try {
    if (setup) {
      sheets = setup;
      reply = { ok: true };
    } else if (books) {
      env = { BOOK: env.BOOK, ...(books === 'keys' ? { QBO_CLIENT_ID: 'made-up', QBO_CLIENT_SECRET: 'made-up' } : {}) };
      reply = { ok: true };
    } else if (signedIn) {
      const { pending } = await (await env.BOOK.get('quickbooks/v1')).json();
      reply = { ok: await callback(env, { code: 'made-up', state: pending.state, realmId: '100' }, now, intuit) };
    } else if (tick) {
      await drain(env, intuit, now);
      reply = { ok: true };
    } else {
      const buyer = kitchen || input.buyer;
      reply = await handle(env, path, { input, harvest, sheet: sheets[buyer], sheets: Object.values(sheets), origin: 'https://sync.example' }, now, intuit);
    }
  } catch (e) {
    reply = { error: e.message, status: e.status || 500 };
  }
  process.stdout.write(JSON.stringify(reply) + '\n');
}
