/* The order service's own code (worker/orders) on a book in memory, for tests/orders_check.py. One JSON line in, one out.
   No request leaves the process. QuickBooks is a stand-in: first one that is set but matches nobody, and after {books:true} one
   the grower signs in to, answered by a made-up Intuit. */
import readline from 'node:readline';
import { fakeBucket } from '../tools/fake_r2.mjs';
import { handle, drain } from '../worker/orders/service.mjs';
import { callback } from '../worker/orders/connection.mjs';

let env = { BOOK: fakeBucket().bucket, QBO_MAP: { realm: '100', mode: 'sandbox', customers: {}, items: {} },
  QBO_CLIENT_ID: 'test', QBO_CLIENT_SECRET: 'test', QBO_REFRESH_TOKEN: 'test' };
let sheets = {}, invoice = 1081, nextCust = 50, quiet = false, owed = 100;
const initialCustomers = () => [
  { Id: '40', SyncToken: '0', Active: true, DisplayName: 'Guest Kitchen', PrimaryEmailAddr: { Address: 'office@guest.example' },
    BillAddr: { Line1: '10 Pier Road', City: 'Wellfleet', CountrySubDivisionCode: 'MA', PostalCode: '02667' } },
  { Id: '41', SyncToken: '0', Active: true, DisplayName: 'HARBOR CAFE LLC', PrimaryEmailAddr: { Address: 'books@harbor.example' },
    BillAddr: { Line1: 'PO Box 12', City: 'Exampletown', CountrySubDivisionCode: 'MA', PostalCode: '02000' },
    ShipAddr: { Line1: '34 Harbor Road', City: 'Exampletown', CountrySubDivisionCode: 'MA', PostalCode: '02000' } },
  { Id: '42', SyncToken: '0', Active: true, DisplayName: 'Dune House' }
];
const generalItems = () => [['3', 'Vegetables', '80'], ['4', 'Flowers', '81'], ['6', 'Microgreens', '82']].map(([Id, Name, value]) => ({ Id, Name, Type: 'Service', Taxable: false, IncomeAccountRef: { value } }));
let items = generalItems(), itemRoom = Infinity;   // itemRoom: how many items it holds before it stops answering
let customers = initialCustomers(), createdByReq = new Map();
const intuit = async (url, options = {}) => {
  if (quiet) throw new Error('no answer');
  const u = new URL(url), q = u.searchParams.get('query') || '', method = options.method || 'GET';
  if (u.pathname.endsWith('/tokens/bearer')) return Response.json({ access_token: 'made-up', refresh_token: 'made-up', expires_in: 3600 });
  if (u.pathname.includes('/companyinfo/')) return Response.json({ CompanyInfo: { CompanyName: 'Example Farm' } });
  if (u.pathname.endsWith('/pdf')) return new Response('%PDF-1.4');
  if (u.pathname.endsWith('/send')) return Response.json({});
  const custRead = u.pathname.match(/\/customer\/([1-9]\d*)$/);
  if (custRead && method === 'GET') {
    const c = customers.find(x => x.Id === custRead[1]);
    return c ? Response.json({ Customer: structuredClone(c) }) : new Response('not found', { status: 400 });
  }
  if (u.pathname.endsWith('/customer') && method === 'POST') {
    const b = JSON.parse(options.body), reqId = u.searchParams.get('requestid') || '';
    if (b.Id) {
      const c = customers.find(x => x.Id === String(b.Id));
      if (!c || c.SyncToken !== String(b.SyncToken)) return new Response('stale', { status: 400 });
      if (b.PrimaryEmailAddr !== undefined) c.PrimaryEmailAddr = b.PrimaryEmailAddr;
      if (b.BillAddr !== undefined) c.BillAddr = b.BillAddr;
      c.SyncToken = String(Number(c.SyncToken) + 1);
      return Response.json({ Customer: structuredClone(c) });
    }
    if (reqId && createdByReq.has(reqId)) return Response.json({ Customer: structuredClone(createdByReq.get(reqId)) });
    if (customers.some(x => x.DisplayName.toLowerCase() === String(b.DisplayName || '').toLowerCase())) return new Response('duplicate', { status: 400 });
    const made = { Id: String(++nextCust), SyncToken: '0', Active: true, DisplayName: b.DisplayName,
      ...(b.PrimaryEmailAddr ? { PrimaryEmailAddr: b.PrimaryEmailAddr } : {}), ...(b.BillAddr ? { BillAddr: b.BillAddr } : {}) };
    customers.push(made);
    if (reqId) createdByReq.set(reqId, made);
    return Response.json({ Customer: structuredClone(made) });
  }
  if (/from Customer/.test(q)) {
    const all = /Active IN \(true,\s*false\)/i.test(q);
    let list = customers.filter(c => all || c.Active !== false);
    const nameMatch = q.match(/DisplayName\s*=\s*'((?:\\.|[^'])*)'/i);
    if (nameMatch) {
      const want = nameMatch[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\').toLowerCase();
      list = list.filter(c => c.DisplayName.toLowerCase() === want);
    }
    return Response.json({ QueryResponse: { Customer: structuredClone(list) } });
  }
  if (u.pathname.endsWith('/item') && method === 'POST') {
    if (items.length >= itemRoom) throw new Error('no answer');
    const b = JSON.parse(options.body), was = items.find(i => i.Id === b.Id);
    if (items.some(i => i !== was && i.Name.toLowerCase() === b.Name.toLowerCase())) return Response.json({ Fault: { Error: [{ code: '6240' }] } }, { status: 400 });
    const item = was ? Object.assign(was, b) : { Id: String(100 + items.length), SyncToken: '0', ...b };
    if (!was) items.push(item);
    return Response.json({ Item: item });
  }
  if (/from Item/.test(q)) return Response.json({ QueryResponse: { Item: structuredClone(items.filter(i => i.Active !== false)) } });
  if (/from Invoice where Id in/.test(q)) {
    return Response.json({ QueryResponse: { Invoice: [...q.matchAll(/'(\d+)'/g)].map(([, Id]) => ({ Id, TotalAmt: 100, Balance: owed })) } });
  }
  if (/from Invoice/.test(q) || !options.body) return Response.json({ QueryResponse: {} });
  const b = JSON.parse(options.body);
  return Response.json({ Invoice: { Id: String(++invoice), DocNumber: String(invoice), CustomerRef: b.CustomerRef, TotalAmt: b.Line.reduce((n, l) => n + l.Amount, 0) } });
};
for await (const text of readline.createInterface({ input: process.stdin })) {
  const { path, input, harvest, kitchen, now, setup, books, signedIn, tick, answers, left, room, rename, away, sellAs, listed } = JSON.parse(text);
  let reply;
  try {
    if (setup) {
      sheets = setup;
      reply = { ok: true };
    } else if (answers !== undefined) {
      quiet = !answers;
      reply = { ok: true };
    } else if (left !== undefined) {
      owed = left;
      reply = { ok: true };
    } else if (room !== undefined) {
      itemRoom = room ?? Infinity;
      reply = { ok: true };
    } else if (rename) {
      items.find(i => i.Name === rename[0]).Name = rename[1];
      reply = { ok: true };
    } else if (away) {
      items.find(i => i.Name === away).Active = false;
      reply = { ok: true };
    } else if (sellAs) {
      items.push({ Id: String(100 + items.length), SyncToken: '0', Name: sellAs, Type: 'Service', IncomeAccountRef: { value: '80' } });
      reply = { ok: true };
    } else if (listed) {
      reply = { items };
    } else if (books) {
      customers = initialCustomers();
      createdByReq = new Map();
      const creds = books === 'keys' ? { QBO_CLIENT_ID: 'made-up', QBO_CLIENT_SECRET: 'made-up' }
        : books === 'sandbox' ? { QBO_SANDBOX_ID: 'made-up', QBO_SANDBOX_SECRET: 'made-up' } : {};
      env = { BOOK: env.BOOK, ...creds };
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
