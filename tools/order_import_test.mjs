// The order import service (worker/lrf-order-import.js), run in Node against a stand-in Gmail, Claude API, KV and bucket.
// Every email here is made up: the vendors' domains are real public ones, the people, mailboxes and order numbers are not.
import { makeWorker, validateExtraction, scrub, readMessage, canonicalVendor, vendorKey, extractJsonObject } from '../worker/lrf-order-import.js';
import { fakeBucket } from './fake_r2.mjs';

process.on('exit', () => { console.log(results.join('\n')); console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed'); });
process.on('uncaughtException', error => { results.push('FAIL the test ran to its end ' + JSON.stringify(String(error && error.stack || error).slice(0, 300))); process.exitCode = 1; process.exit(); });
const results = [], check = (name, ok, detail) => { results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail))); if (!ok) process.exitCode = 1; };

const OWNER = 'grower@farm.example', OFFICE = 'office@farm.example';
const REFRESH = 'refresh-token-SECRET-1', SECRET = 'client-secret-SECRET-2', API_KEY = 'sk-ant-SECRET-3';
const b64 = s => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// clock given: KV's own limit, a second write of one key within a second refused with a 429, as Cloudflare documents it
const fakeKv = clock => {
  const m = new Map(), wroteAt = new Map(), puts = [];
  const put = async (k, v) => {
    puts.push(k);
    if (clock && wroteAt.has(k) && clock() - wroteAt.get(k) < 1000) throw new Error('KV PUT failed: 429 Too Many Requests');
    if (clock) wroteAt.set(k, clock());
    m.set(k, String(v));
  };
  return { m, puts, get: async k => (m.has(k) ? m.get(k) : null), put, delete: async k => { m.delete(k); } };
};

// ── a made-up order: 8 crop lines, 2 shears ──
const CARD = '4111 1111 1111 1111';
const ORDER_TEXT = `Thank you for your order #900001\nPaid with Visa ending in 4242 (${CARD})\nBill to: 12 Made Up Lane, Nowhere MA 00000\n` +
  'Moonvale parsley 1/4 lb PZ-0417 backordered until 2027-01-15\n... 7 more seed lines ...\nFelco shears x2\nTotal $412.00';
const LINES = [
  { description: 'Moonvale Parsley 1/4 lb', crop: 'parsley', variety: 'Moonvale', item_code: 'PZ-0417', quantity: 1, unit: '1/4 lb', size: '1/4 lb', category: 'crop', backorder_until: '2027-01-15' },
  ...['Beet A', 'Carrot B', 'Lettuce C', 'Kale D', 'Basil E', 'Zinnia F', 'Tulip G'].map((d, i) => ({ description: d, crop: d.split(' ')[0].toLowerCase(), variety: d.split(' ')[1], item_code: 'X' + i, quantity: 1, unit: 'packet', size: null, category: 'crop', backorder_until: null })),
  { description: 'Harvest shears', crop: null, variety: null, item_code: 'S1', quantity: 1, unit: null, size: null, category: 'ignore', backorder_until: null },
  { description: 'Pruning shears', crop: null, variety: null, item_code: 'S2', quantity: 1, unit: null, size: null, category: 'ignore', backorder_until: null }
];
const message = (id, { from, subject, text, html, pdf, labels, rfc }) => ({
  id, labelIds: labels || ['INBOX'],
  payload: { mimeType: 'multipart/mixed', headers: [{ name: 'From', value: from }, { name: 'Subject', value: subject }, { name: 'Date', value: 'Tue, 1 Dec 2026 10:00:00 -0500' }, ...(rfc ? [{ name: 'Message-ID', value: '<' + rfc + '>' }] : [])], parts: [
    ...(text ? [{ mimeType: 'text/plain', filename: '', body: { data: b64(text), size: text.length } }] : []),
    ...(html ? [{ mimeType: 'text/html', filename: '', body: { data: b64(html), size: html.length } }] : []),
    ...(pdf ? [{ mimeType: 'application/pdf', filename: 'order.pdf', body: { attachmentId: 'att-' + id, size: 2000 } }] : [])
  ] }
});

// ── the world outside ──
function world() {
  const w = { msgs: new Map(), history: [], historyId: 100, historyGone: false, calls: [], claudeBodies: [], replies: [], tokenCalls: 0, fail: new Set() };
  w.fetch = async (url, init = {}) => {
    const u = new URL(url), body = init.body;
    w.calls.push(u.pathname);
    const json = (status, x) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
    if (u.host === 'oauth2.googleapis.com') {
      const p = new URLSearchParams(body); w.tokenCalls++;
      if (p.get('grant_type') === 'refresh_token') return p.get('refresh_token') === REFRESH && p.get('client_secret') === SECRET ? json(200, { access_token: 'access-1' }) : json(400, { error: 'invalid_grant' });
      if (p.get('code') === 'good-code') return json(200, { access_token: 'access-cb', refresh_token: REFRESH, scope: 'https://www.googleapis.com/auth/gmail.readonly' });
      if (p.get('code') === 'other-account') return json(200, { access_token: 'access-other', refresh_token: 'not-yours', scope: 'https://www.googleapis.com/auth/gmail.readonly' });
      return json(400, { error: 'invalid_grant' });
    }
    if (u.host === 'gmail.googleapis.com') {
      const auth = (init.headers || {}).authorization || '';
      const path = u.pathname.replace('/gmail/v1/users/me', '');
      if (path === '/profile') return json(200, { emailAddress: auth.includes('access-other') ? 'someone@else.example' : OWNER, historyId: String(w.historyId) });
      if (u.searchParams.get('pageToken') === 'stale') return json(400, { error: { code: 400, message: 'Invalid pageToken' } });
      if (path === '/history') {
        if (w.historyGone) return json(404, { error: { code: 404 } });
        const start = +u.searchParams.get('startHistoryId'), all = w.history.filter(h => h.n > start);
        const pageNo = +(u.searchParams.get('pageToken') || 0), slice = all.slice(pageNo * 2, pageNo * 2 + 2);
        return json(200, { history: slice.map(h => ({ messagesAdded: [{ message: { id: h.id } }] })), ...(all.length > pageNo * 2 + 2 ? { nextPageToken: String(pageNo + 1) } : {}) });
      }
      if (path === '/messages') { w.lastQuery = u.searchParams.get('q'); return json(200, { messages: [...w.msgs.keys()].map(id => ({ id })) }); }
      let m = /^\/messages\/([^/]+)\/attachments\/(.+)$/.exec(path);
      if (m) return json(200, { data: w.msgs.get(m[1]).pdfData });
      m = /^\/messages\/([^/]+)$/.exec(path);
      if (m) return w.msgs.has(m[1]) ? json(200, w.msgs.get(m[1]).msg) : json(404, {});
    }
    if (u.host === 'api.anthropic.com') {
      const b = JSON.parse(body); w.claudeBodies.push(b);
      if (init.headers['x-api-key'] !== API_KEY) return json(401, {});
      const text = b.messages[0].content[0].text;
      const docs = b.messages[0].content.filter(c => c.type === 'document').map(c => Buffer.from(c.source.data, 'base64').toString()).join('\n');
      if (w.fail.has('claude')) return json(529, {});
      if (w.fail.has('claude404')) return json(404, {});
      const say = x => json(200, { content: [{ type: 'text', text: JSON.stringify(x) }] });
      if (w.replies.length) return json(200, { content: [{ type: 'text', text: w.replies.shift() }] });
      if (/You sort/.test(b.system) && /PROSECLASS/.test(text)) return json(200, { content: [{ type: 'text', text: 'This looks like an order to me.' }] });
      if (/You sort/.test(b.system)) return say({ order_mail: (/order|ship/i.test(text) || /INVOICE/.test(docs)) && !/newsletter/i.test(text), vendor: "Johnny's Selected Seeds" });
      const readAs = /READAS(\{.*\})/.exec(text) || /READAS(\{.*\})/.exec(docs);
      if (readAs) return json(200, { content: [{ type: 'text', text: readAs[1] }] });
      const order = /#\s?(\d+)/.exec(text);
      if (/SHIPPED/.test(text)) return say({ kind: 'status', vendor: "Johnny's", order_number: order[1], order_date: null, status: 'shipped', carrier: 'UPS', lines: [{ description: 'Sneaky extra line', category: 'crop' }] });
      if (/SCANNED/.test(text)) return say({ kind: 'order', vendor: 'Example Bulbs', order_number: null, order_date: null, status: null, carrier: null, lines: [] });
      if (/TRUNCATED/.test(text)) return json(200, { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"kind":"order","vendor":"Bulb Farm","order_number":"900200","lines":[{"description":"Bulb 1","category":"crop"}]} {"descr' }] });
      if (/BROKEN/.test(text)) return json(200, { content: [{ type: 'text', text: 'I could not read it' }] });
      if (/TRAYS/.test(text)) return say({ kind: 'order', vendor: 'Greenhouse Megastore', order_number: '77', order_date: '2026-11-30', status: null, carrier: null, lines: [
        { description: '128-cell plug tray', category: 'supply_tray', quantity: 50, unit: 'trays' }, { description: '1020 carrying tray', category: 'supply_tray', quantity: 20 },
        { description: 'Fish emulsion 1 gal', category: 'supply_fertilizer', quantity: 2 }, { description: 'Hose nozzle', category: 'ignore' }] });
      return say({ kind: 'order', vendor: "Johnny's Selected Seeds", order_number: order ? order[1] : null, order_date: '2026-12-01', status: null, carrier: null, billing_address: '12 Made Up Lane', card: CARD, total: 412,
        lines: LINES.map((l, i) => (i === 1 ? { ...l, description: l.description + ' paid with ' + CARD } : l)).concat(/Forwarded/.test(text) ? [{ description: 'Misread extra line', category: 'crop' }] : []) });
    }
    return json(404, {});
  };
  w.add = (id, spec, pdfData) => { w.msgs.set(id, { msg: message(id, spec), pdfData }); w.history.push({ n: ++w.historyId, id }); };
  return w;
}
const logs = [];
const setup = (opts = {}) => {
  let clock = Date.UTC(2026, 11, 1, 15, 0, 0);
  const w = world(), kv = fakeKv(opts.kvLimit ? () => clock : null), r2 = fakeBucket();
  const env = { PLAN: r2.bucket, ORDERS: kv, GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: SECRET, ANTHROPIC_API_KEY: API_KEY, MAILBOXES: `${OWNER}, ${OFFICE}` };
  const worker = makeWorker({ fetch: (...a) => w.fetch(...a), now: () => clock, log: l => logs.push(l), sleep: async ms => { clock += ms; } });
  return { w, kv, r2, env, worker, later: s => { clock += s * 1000; } };
};
const records = async s => { const out = []; for (const k of [...s.r2.store.keys()].filter(k => k.startsWith('incoming/orders/'))) out.push(JSON.parse(new TextDecoder().decode(s.r2.store.get(k).bytes))); return out; };
const fromJohnny = 'Johnny\'s Selected Seeds <orders@johnnyseeds.com>';

// ── the pure parts ──
check('card numbers and last-four digits are taken out of text', !/4111|4242/.test(scrub(`Visa ending in 4242, card ${CARD}, 4111-1111-1111-1111`)));
check('an item code or an order number is not taken for a card', scrub('PZ-0417 order 900001 qty 12') === 'PZ-0417 order 900001 qty 12');
check('the shape drops keys outside it (an address, a card, a total)', (() => { const v = validateExtraction({ kind: 'order', vendor: 'V', billing_address: 'x', total: 3, lines: [{ description: 'd', category: 'crop', card: '1' }] }).value; return !('billing_address' in v) && !('total' in v) && !('card' in v.lines[0]); })());
check('a line with a category outside the four is refused, not guessed', !validateExtraction({ kind: 'order', lines: [{ description: 'd', category: 'tools' }] }).ok);
check('a reading with a bad date or a quantity that is text is refused', !validateExtraction({ kind: 'order', order_date: 'Dec 1', lines: [] }).ok && !validateExtraction({ kind: 'order', lines: [{ description: 'd', category: 'crop', quantity: 'ten' }] }).ok);
check('a kind outside order, status and other is refused', !validateExtraction({ kind: 'invoice', lines: [] }).ok && !validateExtraction(null).ok);
check('an HTML-only mail is read as text', /Moonvale parsley/.test(readMessage(message('h', { from: 'a@b.example', subject: 's', html: '<table><tr><td>Moonvale&nbsp;parsley</td></tr></table><style>x{}</style>' })).text));
check('a vendor named two ways is one vendor', canonicalVendor("Johnny's") === canonicalVendor("JOHNNY'S SELECTED SEEDS"));

// ── sign-in ──
{
  const s = setup();
  let r = await s.worker.fetch(new Request('https://imp.example/'), s.env); let t = await r.text();
  check('the front page says what is set and how many mailboxes are connected, naming none', r.status === 200 && /Everything it needs is set/.test(t) && t.includes('0 of 2 mailboxes connected') && !t.includes(OWNER) && !t.includes(OFFICE), t);
  check('the front page never shows a secret', !t.includes(SECRET) && !t.includes(API_KEY));
  r = await s.worker.fetch(new Request('https://imp.example/'), { MAILBOXES: OWNER }); t = await r.text();
  check('says what is missing', /GOOGLE_CLIENT_SECRET/.test(t) && /ANTHROPIC_API_KEY/.test(t) && /ORDERS/.test(t));
  // ADMIN_KEY locks /oauth/start before MAILBOXES is checked, preventing mailbox enumeration
  const lockedEnv = { ...s.env, ADMIN_KEY: 'owner-admin-secret' };
  const unauthKnown = await s.worker.fetch(new Request('https://imp.example/oauth/start?mailbox=' + OWNER), lockedEnv);
  const unauthOther = await s.worker.fetch(new Request('https://imp.example/oauth/start?mailbox=stranger@x.example'), lockedEnv);
  const authOk = await s.worker.fetch(new Request('https://imp.example/oauth/start?mailbox=' + OWNER, { headers: { authorization: 'Bearer owner-admin-secret' } }), lockedEnv);
  check('ADMIN_KEY blocks unauthenticated /oauth/start without revealing mailbox membership', unauthKnown.status === 401 && unauthOther.status === 401 && authOk.status === 302, [unauthKnown.status, unauthOther.status, authOk.status]);
  s.kv.m.clear();
  r = await s.worker.fetch(new Request('https://imp.example/oauth/start?mailbox=stranger@x.example'), s.env);
  check('consent is offered only for a mailbox in MAILBOXES', r.status === 400);
  const startFlow = async () => {
    const res = await s.worker.fetch(new Request('https://imp.example/oauth/start?mailbox=' + OWNER), s.env);
    const to = new URL(res.headers.get('location'));
    const cookie = (res.headers.get('set-cookie') || '').split(';')[0];
    return { res, to, state: to.searchParams.get('state'), cookie };
  };
  let flow = await startFlow();
  check('consent asks Google for read-only mail access with PKCE S256 and HttpOnly nonce cookie',
    flow.res.status === 302 && flow.to.host === 'accounts.google.com' && flow.to.searchParams.get('scope') === 'https://www.googleapis.com/auth/gmail.readonly'
    && flow.to.searchParams.get('access_type') === 'offline' && flow.to.searchParams.get('login_hint') === OWNER
    && flow.to.searchParams.get('redirect_uri') === 'https://imp.example/oauth/callback'
    && flow.to.searchParams.get('code_challenge_method') === 'S256' && !!flow.to.searchParams.get('code_challenge')
    && /HttpOnly/.test(flow.res.headers.get('set-cookie') || '') && /Secure/.test(flow.res.headers.get('set-cookie') || ''), flow.to.href);
  r = await s.worker.fetch(new Request('https://imp.example/oauth/callback?code=good-code&state=' + flow.state.slice(0, -2) + 'xx', { headers: { cookie: flow.cookie } }), s.env);
  check('a callback whose state was altered is refused, and keeps nothing', r.status === 400 && !s.kv.m.has('token:' + OWNER));
  r = await s.worker.fetch(new Request('https://imp.example/oauth/callback?code=good-code&state=' + flow.state), s.env);
  check('a callback missing the matching browser cookie is refused', r.status === 400 && !s.kv.m.has('token:' + OWNER));
  r = await s.worker.fetch(new Request('https://imp.example/oauth/callback?code=other-account&state=' + flow.state, { headers: { cookie: flow.cookie } }), s.env);
  check('a sign-in to another account is refused, and keeps nothing', r.status === 400 && !s.kv.m.has('token:' + OWNER));
  // single-use nonce: replaying a consumed state fails
  r = await s.worker.fetch(new Request('https://imp.example/oauth/callback?code=good-code&state=' + flow.state, { headers: { cookie: flow.cookie } }), s.env);
  check('a callback state cannot be replayed after use', r.status === 400 && !s.kv.m.has('token:' + OWNER));
  flow = await startFlow();
  r = await s.worker.fetch(new Request('https://imp.example/oauth/callback?code=good-code&state=' + flow.state, { headers: { cookie: flow.cookie } }), s.env); t = await r.text();
  check('the callback keeps the refresh token for that mailbox, and does not show it', r.status === 200 && s.kv.m.get('token:' + OWNER) === REFRESH && !t.includes(REFRESH), t);
  flow = await startFlow();
  s.later(16 * 60);
  r = await s.worker.fetch(new Request('https://imp.example/oauth/callback?code=good-code&state=' + flow.state, { headers: { cookie: flow.cookie } }), s.env);
  check('a sign-in link more than fifteen minutes old is refused', r.status === 400);
}

// ── the expected example, and the deliberate faults ──
{
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('m1', { from: fromJohnny, subject: 'Order confirmation #900001', text: ORDER_TEXT });
  s.w.add('m0', { from: 'Farm News <news@somewhere.example>', subject: 'Our winter newsletter', text: 'Seasonal greetings and a newsletter.' });
  let out = await s.worker.scheduled({}, s.env, null);
  let recs = await records(s);
  const o = recs[0];
  check('first run reads the last 30 days, sent mail left out', s.w.lastQuery === 'newer_than:30d -in:sent -in:drafts' && out[0].scanned === true, s.w.lastQuery);
  check('the order is one record with its 8 crop lines; the 2 shears are dropped and counted', recs.length === 1 && o.lines.length === 8 && o.ignored === 2 && o.lines.every(l => l.category === 'crop'), o);
  const parsley = o && o.lines.find(l => l.item_code === 'PZ-0417');
  check('the parsley line keeps its size, code and backorder date', parsley && parsley.unit === '1/4 lb' && parsley.variety === 'Moonvale' && parsley.backorder_until === '2027-01-15');
  check('the order is marked backordered, and waits for the grower', o.status === 'backordered' && o.review === 'new' && o.vendor === "Johnny's Selected Seeds" && o.order_number === '900001');
  const stored = JSON.stringify(recs) + JSON.stringify([...s.r2.store.keys()]);
  check('no billing data is kept: no card digits, address or total', !/4111|4242|Made Up Lane|412|billing|total/i.test(stored), stored.slice(0, 300));
  const sent = JSON.stringify(s.w.claudeBodies);
  check('the card number is taken out before the mail is sent to be read', !sent.includes('4111') && !sent.includes('4242'));
  check('a known vendor is read without asking whether it is order mail; the newsletter costs no call', s.w.claudeBodies.length === 1 && s.w.claudeBodies[0].model === 'claude-sonnet-5-5');
  check('the index lists the order for the planner', (() => { const i = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)); return i.orders.length === 1 && i.orders[0].lines === 8; })());
  check('the next run starts from the mailbox\'s history id', s.kv.m.get('history:' + OWNER) === String(s.w.historyId));
  check('a run that writes a record and the index writes nothing outside incoming/', s.r2.store.size >= 3 && [...s.r2.store.keys()].every(k => k.startsWith('incoming/')), [...s.r2.store.keys()]);
  check('a mailbox not connected is passed over', out[1] && out[1].mailbox === OFFICE && out[1].connected === false);

  // fault: the same message delivered twice
  s.w.history.push({ n: ++s.w.historyId, id: 'm1' });
  let calls = s.w.claudeBodies.length;
  out = await s.worker.scheduled({}, s.env, null);
  recs = await records(s);
  check('fault: the same message delivered twice is read once', s.w.claudeBodies.length === calls && recs.length === 1 && recs[0].lines.length === 8 && recs[0].sources.length === 1 && out[0].scanned === false);

  // the record of what was seen has expired (KV keeps it 120 days) and the message comes round again
  for (const k of [...s.kv.m.keys()]) if (k.startsWith('seen:')) s.kv.m.delete(k);
  s.w.history.push({ n: ++s.w.historyId, id: 'm1' });
  await s.worker.scheduled({}, s.env, null);
  recs = await records(s);
  check('a message already on its order is not applied twice, even once its seen mark has gone', recs[0].sources.length === 1 && recs[0].status_history.length === 1);

  // fault: a forwarded copy of an order already in
  s.w.add('m2', { from: OWNER, subject: 'Fwd: Order confirmation #900001', text: '---------- Forwarded message ---------\n' + ORDER_TEXT });
  s.w.add('m3', { from: 'Helper <helper@elsewhere.example>', subject: 'Fwd: Order confirmation #900001', text: 'Forwarded order\n' + ORDER_TEXT });
  calls = s.w.claudeBodies.length;
  await s.worker.scheduled({}, s.env, null);
  recs = await records(s);
  check('fault: a copy the owner forwarded himself is skipped, with no call made', !recs[0].sources.some(x => x.message === 'm2') && !s.w.claudeBodies.slice(calls).some(b => b.messages[0].content[0].text.includes('From: ' + OWNER)));
  check('fault: a copy forwarded by someone else lands on the same order, its lines not doubled or re-read', recs.length === 1 && recs[0].lines.length === 8 && !recs[0].lines.some(l => /Misread/.test(l.description)) && recs[0].sources.length === 2, recs.map(r => [r.key, r.lines.length]));

  // a later shipping email changes the status only
  s.w.add('m4', { from: 'Johnny\'s <ship@johnnyseeds.com>', subject: 'Your order #900001 has SHIPPED', text: 'SHIPPED order #900001 via UPS' });
  await s.worker.scheduled({}, s.env, null);
  recs = await records(s);
  check('a shipping email changes the status only, never the lines', recs.length === 1 && recs[0].status === 'shipped' && recs[0].lines.length === 8 && !recs[0].lines.some(l => /Sneaky/.test(l.description)) && recs[0].carrier === 'UPS');

  // the history id has gone stale: read the last 30 days again, and nothing is doubled
  s.w.historyGone = true; s.w.lastQuery = null;
  out = await s.worker.scheduled({}, s.env, null);
  recs = await records(s);
  check('a history id too old falls back to the 30-day scan, doubling nothing', s.w.lastQuery && out[0].scanned === true && recs.length === 1 && recs[0].lines.length === 8 && recs[0].sources.length === 3);
}

// fault: shipping email before the confirmation
{
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('s1', { from: 'Johnny\'s <ship@johnnyseeds.com>', subject: 'Your order #900002 has SHIPPED', text: 'SHIPPED order #900002 via UPS' });
  await s.worker.scheduled({}, s.env, null);
  let recs = await records(s);
  check('fault: shipping before confirmation makes an order with no lines, waiting for its confirmation', recs.length === 1 && recs[0].lines.length === 0 && recs[0].awaiting_confirmation === true && recs[0].status === 'shipped');
  s.w.add('s2', { from: fromJohnny, subject: 'Order confirmation #900002', text: ORDER_TEXT.replace('900001', '900002') });
  await s.worker.scheduled({}, s.env, null);
  recs = await records(s);
  check('fault: the confirmation fills that order in and keeps it shipped', recs.length === 1 && recs[0].lines.length === 8 && !recs[0].awaiting_confirmation && recs[0].status === 'shipped', recs[0]);
}

// fault: a PDF with no text layer; supplies; an unreadable reading; a failing API
{
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('p1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation', text: 'SCANNED invoice attached', pdf: true }, b64('%PDF-1.4 image only'));
  s.w.add('t1', { from: 'Greenhouse Megastore <orders@greenhousemegastore.com>', subject: 'Order #77', text: 'TRAYS order #77' });
  s.w.add('b1', { from: fromJohnny, subject: 'Order #900003', text: 'BROKEN order #900003' });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  const doc = s.w.claudeBodies.find(b => b.messages[0].content.some(c => c.type === 'document'));
  check('fault: a PDF is sent to be read as a document', doc && doc.messages[0].content.find(c => c.type === 'document').source.media_type === 'application/pdf' && Buffer.from(doc.messages[0].content.find(c => c.type === 'document').source.data, 'base64').toString().startsWith('%PDF'));
  const scanned = recs.find(r => r.vendor === 'Example Bulbs');
  check('fault: a PDF with no text layer that gives no lines waits for a look, not dropped', scanned && scanned.lines.length === 0 && /no lines/.test(scanned.needs_look || ''), recs.map(r => r.vendor));
  const trays = recs.find(r => r.order_number === '77');
  check('trays and fertilizer are kept as supplies; the nozzle is dropped', trays && trays.lines.filter(l => l.category === 'supply_tray').length === 2 && trays.lines.filter(l => l.category === 'supply_fertilizer').length === 1 && trays.ignored === 1);
  const q = JSON.parse(s.kv.m.get('queue:' + OWNER));
  check('a reading that is not the shape is queued for another try and not marked seen, with no record yet', q.length === 1 && q[0].id === 'b1' && q[0].tries === 1 && !s.kv.m.get('seen:' + OWNER + ':b1') && !recs.some(r => r.order_number === '900003' || r.stub), q);

  const f = setup();
  f.kv.m.set('token:' + OWNER, REFRESH);
  f.w.add('x1', { from: fromJohnny, subject: 'Order #900004', text: ORDER_TEXT.replace('900001', '900004') });
  f.w.fail.add('claude');
  let out = await f.worker.scheduled({}, f.env, null);
  check('when the API fails, the message waits in the queue to be read next run', out[0].failed === 1 && JSON.parse(f.kv.m.get('queue:' + OWNER)).length === 1 && !(await records(f)).length);
  f.w.fail.delete('claude');
  out = await f.worker.scheduled({}, f.env, null);
  check('and is read on the next run', (await records(f)).length === 1 && JSON.parse(f.kv.m.get('queue:' + OWNER)).length === 0);
}

// ── secrets ──
check('no token, key or secret is ever logged', !logs.join('\n').match(/SECRET|access-1|sk-ant/), logs);
{
  const s = setup();
  s.kv.m.set('token:' + OWNER, 'revoked');
  const out = await s.worker.scheduled({}, s.env, null);
  const last = new TextDecoder().decode(s.r2.store.get('incoming/last-run.json').bytes);
  check('a revoked token is reported for its mailbox, without the token', out[0].error && /invalid_grant/.test(out[0].error) && !last.includes('revoked') && !logs.join('').includes('revoked'));
  check('the Worker writes nothing outside incoming/', [...s.r2.store.keys()].every(k => k.startsWith('incoming/')));
}

// ── the API reviewer's findings on PR #262 ──
const readAs = x => 'READAS' + JSON.stringify(x);
const statusOf = (vendor, number) => readAs({ kind: 'status', vendor, order_number: number, order_date: null, status: 'shipped', carrier: 'UPS', lines: [] });
const orderOf = (vendor, number) => readAs({ kind: 'order', vendor, order_number: number, order_date: '2026-11-30', status: null, carrier: null, lines: [{ description: 'Bulb ' + number, category: 'crop', quantity: 1 }] });
check('a vendor with a suffix, a web address or no space is one vendor', vendorKey('Bulb Farm Inc.') === vendorKey('Bulb Farm') && vendorKey('GreenhouseMegastore.com') === vendorKey('Greenhouse Megastore') && vendorKey('www.bulbfarm.com') === 'bulbfarm');
{
  // finding 1: a 404 from the Claude API is a failure to retry, not a deleted message
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('n1', { from: fromJohnny, subject: 'Order #900010', text: ORDER_TEXT.replace('900001', '900010') });
  s.w.fail.add('claude404');
  let out = await s.worker.scheduled({}, s.env, null);
  check('finding 1: a 404 from the Claude API leaves the order queued, counted failed and logged', out[0].failed === 1 && out[0].skipped === 0 && JSON.parse(s.kv.m.get('queue:' + OWNER)).length === 1 && !s.kv.m.get('seen:' + OWNER + ':n1') && logs.some(l => /Claude API answered 404/.test(l)), out[0]);
  s.w.fail.delete('claude404');
  await s.worker.scheduled({}, s.env, null);
  check('finding 1: and the order is read on the next run', (await records(s)).length === 1);
  s.w.history.push({ n: ++s.w.historyId, id: 'gone1' });
  out = await s.worker.scheduled({}, s.env, null);
  check('finding 1: a message deleted since it arrived is skipped, not retried', out[0].skipped === 1 && out[0].failed === 0 && JSON.parse(s.kv.m.get('queue:' + OWNER)).length === 0, out[0]);
}
{
  // finding 2: one order, one record, however the vendor's name is read
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('g1', { from: 'Greenhouse Megastore <orders@greenhousemegastore.com>', subject: 'Order #77', text: orderOf('Greenhouse Megastore', '77') });
  s.w.add('g2', { from: 'Shipping <ship@greenhousemegastore.com>', subject: 'Order #77 shipped', text: statusOf('GreenhouseMegastore.com', '77') });
  s.w.add('g3', { from: 'Greenhouse Megastore <orders@greenhousemegastore.com>', subject: 'Order #77 delivered', text: statusOf('GHM Fulfillment Center', '77') });
  s.w.add('u1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation', text: orderOf('Bulb Farm', '5150') });
  s.w.add('u2', { from: 'Helper <helper@elsewhere.example>', subject: 'Fwd: order confirmation', text: 'Forwarded order\n' + orderOf('Bulb Farm Inc.', '5150') });
  s.w.add('u3', { from: 'Bulb Farm Shipping <ship@bulbs.example>', subject: 'Your order has shipped', text: 'shipped ' + statusOf('bulbfarm.com', '5150') });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  const gm = recs.filter(r => r.order_number === '77'), bf = recs.filter(r => r.order_number === '5150');
  check('finding 2: a known vendor\'s shipping note read under another name lands on its order', gm.length === 1 && gm[0].vendor === 'Greenhouse Megastore' && gm[0].status === 'shipped' && !gm[0].awaiting_confirmation && gm[0].lines.length === 1, recs.map(r => r.key));
  check('finding 2: an unknown vendor read with and without "Inc." or as its web address is one order, its lines once', bf.length === 1 && bf[0].lines.length === 1 && bf[0].sources.length === 3 && bf[0].status === 'shipped', recs.map(r => r.key));
}
{
  // finding 3: the index put fails after the records were written
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const put = s.env.PLAN.put.bind(s.env.PLAN);
  let failIndex = true;
  s.env.PLAN = { ...s.env.PLAN, get: s.env.PLAN.get.bind(s.env.PLAN), put: async (k, v, o) => { if (failIndex && k === 'incoming/index.json') throw new Error('R2 put failed'); return put(k, v, o); } };
  s.w.add('i1', { from: fromJohnny, subject: 'Order #900020', text: ORDER_TEXT.replace('900001', '900020') });
  await s.worker.scheduled({}, s.env, null);
  check('finding 3: when the index cannot be written, the message is not marked seen and waits', !s.kv.m.get('seen:' + OWNER + ':i1') && JSON.parse(s.kv.m.get('queue:' + OWNER)).length === 1);
  failIndex = false;
  await s.worker.scheduled({}, s.env, null);
  const index = s.r2.store.get('incoming/index.json');
  check('finding 3: the next run puts the order in the index, without applying it twice', index && JSON.parse(new TextDecoder().decode(index.bytes)).orders.length === 1 && (await records(s))[0].sources.length === 1);
}
{
  // finding 4: more history than one run lists
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.kv.m.set('history:' + OWNER, String(s.w.historyId));
  for (let i = 0; i < 44; i++) s.w.add('q' + i, { from: 'Someone <a@friend.example>', subject: 'hello ' + i, text: 'lunch?' });
  s.w.add('late', { from: fromJohnny, subject: 'Order #900030', text: ORDER_TEXT.replace('900001', '900030') });
  const before = s.kv.m.get('history:' + OWNER);
  let out = await s.worker.scheduled({}, s.env, null);
  check('finding 4: a history longer than a run\'s pages keeps its place and says so', out[0].more_to_list === true && s.kv.m.get('history:' + OWNER) === before && !!s.kv.m.get('paging:' + OWNER) && !(await records(s)).length, out[0]);
  out = await s.worker.scheduled({}, s.env, null);
  check('finding 4: the next run lists the rest, reads the order and moves the place on', !out[0].more_to_list && (await records(s)).length === 1 && s.kv.m.get('history:' + OWNER) === String(s.w.historyId) && !s.kv.m.get('paging:' + OWNER), out[0]);
}
{
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.env.CLAUDE_MODEL = 'claude-opus-5-5';
  s.w.add('c1', { from: fromJohnny, subject: 'Order #900040', text: ORDER_TEXT.replace('900001', '900040') });
  await s.worker.scheduled({}, s.env, null);
  check('the Worker variable CLAUDE_MODEL chooses the model', s.w.claudeBodies.length === 1 && s.w.claudeBodies[0].model === 'claude-opus-5-5');
}

// ── the API reviewer's second reading of PR #262 ──
check('second reading 1: a long order number or tracking number is not taken for a card; a card by card wording still is', scrub('Order #1000234567801, tracking 9400111202555842332211') === 'Order #1000234567801, tracking 9400111202555842332211' && !/4111/.test(scrub('Paid with Visa 4111111111111111')));
check('second reading 1: an order number that came back scrubbed is no number', validateExtraction({ kind: 'order', order_number: '[removed]', lines: [{ description: 'd', category: 'crop', item_code: '[removed]' }] }).value.order_number === null);
{
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const many = (n, k) => readAs({ kind: 'order', vendor: 'Fedco', order_number: n, order_date: '2026-11-30', status: null, carrier: null, lines: Array.from({ length: k }, (_, i) => ({ description: 'Seed ' + n + '-' + i, category: 'crop', quantity: 1 })) });
  s.w.add('f1', { from: 'Fedco <orders@fedco.example>', subject: 'Order #1000234567801', text: 'order ' + many('1000234567801', 8) });
  s.w.add('f2', { from: 'Fedco <orders@fedco.example>', subject: 'Order #1000234567935', text: 'order ' + many('1000234567935', 5) });
  await s.worker.scheduled({}, s.env, null);
  const recs = (await records(s)).filter(r => /^10002345679|^10002345678/.test(r.order_number || ''));
  check('second reading 1: two 13-digit orders from one vendor are two records with all their lines', recs.length === 2 && recs.map(r => r.lines.length).sort().join() === '5,8', (await records(s)).map(r => [r.key, r.lines.length]));
}
{
  // second reading 2: a classifier reply that is not JSON is retried, never taken for "not order mail"
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('k1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation #5150', text: 'PROSECLASS order ' + orderOf('Bulb Farm', '5150') });
  const out = await s.worker.scheduled({}, s.env, null);
  check('second reading 2: a prose reply from the classifier leaves the message queued and unseen', out[0].failed === 1 && !s.kv.m.get('seen:' + OWNER + ':k1') && JSON.parse(s.kv.m.get('queue:' + OWNER)).length === 1, out[0]);
}
{
  // second reading 3: after the last try the message leaves a record in the index
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('d1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation #5151', text: 'PROSECLASS order ' + orderOf('Bulb Farm', '5151') });
  let out;
  for (let i = 0; i < 5; i++) out = await s.worker.scheduled({}, s.env, null);
  const index = s.r2.store.get('incoming/index.json');
  const entries = index ? JSON.parse(new TextDecoder().decode(index.bytes)).orders : [];
  check('second reading 3: an order mail that fails every try is in the index for a look, and is not marked seen', out[0].dropped === 1 && entries.length === 1 && entries[0].needs_look === true && /msg--/.test(entries[0].key) && !s.kv.m.get('seen:' + OWNER + ':d1') && JSON.parse(s.kv.m.get('queue:' + OWNER)).length === 0, { out: out[0], entries });
}

// ── the API reviewer's third reading of PR #262 ──
{
  // third reading 1: a later order mail for the same order with other lines
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const lines = k => Array.from({ length: k }, (_, i) => ({ description: 'Seed ' + i, item_code: 'S' + i, category: 'crop', quantity: 1 }));
  const ord = k => readAs({ kind: 'order', vendor: "Johnny's", order_number: '900060', order_date: '2026-11-30', status: null, carrier: null, lines: lines(k) });
  s.w.add('v1', { from: fromJohnny, subject: 'Order #900060', text: ord(8) });
  await s.worker.scheduled({}, s.env, null);
  s.w.add('v2', { from: fromJohnny, subject: 'Your order #900060 has been updated', text: ord(9) });
  await s.worker.scheduled({}, s.env, null);
  const r = (await records(s)).find(x => x.order_number === '900060');
  const entry = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders.find(o => o.order_number === '900060');
  check('third reading 1: a later order mail with other lines keeps the first lines and flags the order for a look', r && r.lines.length === 8 && /different lines/.test(r.needs_look || '') && entry.needs_look === true, r);
}
check('third reading 2: an alias counts only as whole words', canonicalVendor("Leonard's Nursery") === "Leonard's Nursery" && canonicalVendor('Johnny Appleseed Trees') === 'Johnny Appleseed Trees' && canonicalVendor('Rupp Seedlings Co-op') === 'Rupp Seedlings Co-op' && canonicalVendor('A. M. Leonard Inc.') === 'A. M. Leonard' && canonicalVendor("Johnny's") === "Johnny's Selected Seeds");
{
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('l1', { from: 'A. M. Leonard <orders@amleo.com>', subject: 'Order #1001', text: orderOf('A. M. Leonard', '1001') });
  s.w.add('l2', { from: "Leonard's Nursery <sales@leonards.example>", subject: 'Your order #1001', text: 'order ' + orderOf("Leonard's Nursery", '1001') });
  await s.worker.scheduled({}, s.env, null);
  const recs = (await records(s)).filter(r => r.order_number === '1001');
  check('third reading 2: two vendors that share an order number are two records', recs.length === 2 && recs.every(r => r.lines.length === 1 && r.sources.length === 1), recs.map(r => r.key));
}
{
  // third reading 3: a page carried from an earlier run that Gmail refuses
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.kv.m.set('paging:' + OWNER, JSON.stringify({ mode: 'scan', pageToken: 'stale', historyId: String(s.w.historyId) }));
  s.w.add('pg1', { from: fromJohnny, subject: 'Order #900070', text: ORDER_TEXT.replace('900001', '900070') });
  const out = await s.worker.scheduled({}, s.env, null);
  check('third reading 3: a stale carried page is dropped and the listing starts again, so the mailbox keeps importing', !out[0].error && (await records(s)).length === 1 && !s.kv.m.get('paging:' + OWNER), out[0]);
}

// ── the API reviewer's fourth reading of PR #262 ──
{
  // fourth reading 1: a run-wide failure (the key refused) for 5 runs charges no try; a good key then reads the order
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('k401', { from: fromJohnny, subject: 'Order #900080', text: ORDER_TEXT.replace('900001', '900080') });
  s.w.add('k402', { from: fromJohnny, subject: 'Order #900081', text: ORDER_TEXT.replace('900001', '900081') });
  s.env.ANTHROPIC_API_KEY = 'sk-ant-revoked';
  let out;
  for (let i = 0; i < 5; i++) out = await s.worker.scheduled({}, s.env, null);
  const q = JSON.parse(s.kv.m.get('queue:' + OWNER));
  check('fourth reading 1: a refused key stops the run, charges no try and makes no record', out[0].stopped && out[0].failed === 1 && out[0].dropped === 0 && q.length === 2 && q.every(x => x.tries === 0) && !(await records(s)).length && !s.kv.m.get('seen:' + OWNER + ':k401'), { out: out[0], q });
  s.env.ANTHROPIC_API_KEY = API_KEY;
  out = await s.worker.scheduled({}, s.env, null);
  const r = (await records(s)).find(x => x.order_number === '900080');
  check('fourth reading 1: with a good key the order is read with its 8 lines', r && r.lines.length === 8 && !r.needs_look && JSON.parse(s.kv.m.get('queue:' + OWNER)).length === 0, r);
}
{
  // fourth reading 2: a shipping mail with no order number, then the confirmation
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('s1', { from: fromJohnny, subject: 'Your order has shipped', text: readAs({ kind: 'status', vendor: "Johnny's", order_number: null, order_date: null, status: 'shipped', carrier: 'UPS', lines: [] }) });
  const out = await s.worker.scheduled({}, s.env, null);
  s.w.add('s2', { from: fromJohnny, subject: 'Order #900002', text: ORDER_TEXT.replace('900001', '900002') });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('fourth reading 2: a status mail with no order number makes no record and is counted unmatched', out[0].unmatched === 1 && recs.length === 1 && entries.length === 1 && recs[0].lines.length === 8, { out: out[0], keys: recs.map(r => r.key) });
}
{
  // fourth reading 3: PDFs over the total cap are left out and the order is flagged
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('p1', { from: fromJohnny, subject: 'Order #900090', text: ORDER_TEXT.replace('900001', '900090') }, b64('%PDF-1.4 made up'));
  const pdf = n => ({ mimeType: 'application/pdf', filename: 'scan' + n + '.pdf', body: { attachmentId: 'att-p1-' + n, size: 9 * 1024 * 1024 } });
  s.w.msgs.get('p1').msg.payload.parts.push(pdf(1), pdf(2), pdf(3));
  await s.worker.scheduled({}, s.env, null);
  const sent = s.w.claudeBodies.filter(b => !/You sort/.test(b.system)).pop();
  const docs = sent ? sent.messages[0].content.filter(c => c.type === 'document').length : -1;
  const r = (await records(s)).find(x => x.order_number === '900090');
  check('fourth reading 3: PDFs past the total cap are left out of the request and the order is flagged for a look', docs === 2 && r && r.lines.length === 8 && /left out/.test(r.needs_look || ''), { docs, look: r && r.needs_look });
}

// ── the API reviewer's fifth reading of PR #262 ──
{
  // fifth reading 1: one mail that reached two mailboxes has two Gmail ids and one Message-ID
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const noNumber = readAs({ kind: 'order', vendor: "Johnny's", order_number: null, order_date: '2026-11-30', status: null, carrier: null, lines: Array.from({ length: 8 }, (_, i) => ({ description: 'Seed ' + i, item_code: 'S' + i, category: 'crop', quantity: 1 })) });
  s.w.add('m-a', { from: fromJohnny, subject: 'Your order', text: noNumber, rfc: 'conf-1@mail.example' });
  s.w.add('m-b', { from: fromJohnny, subject: 'Your order', text: noNumber, rfc: 'conf-1@mail.example' });
  s.w.add('n-a', { from: fromJohnny, subject: 'Order #900100', text: ORDER_TEXT.replace('900001', '900100'), rfc: 'conf-2@mail.example' });
  s.w.add('n-b', { from: fromJohnny, subject: 'Order #900100', text: ORDER_TEXT.replace('900001', '900100'), rfc: 'conf-2@mail.example' });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  const numbered = recs.find(r => r.order_number === '900100');
  check('fifth reading 1: one mail in two mailboxes is one record, applied once', recs.length === 2 && entries.length === 2 && recs.every(r => r.lines.length === 8 && r.sources.length === 1) && numbered.status_history.length === 1 && !numbered.needs_look, recs.map(r => [r.key, r.sources.length]));
}
{
  // fifth reading 2: a mail that failed every try, read cleanly later, leaves no stub beside its order
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('d2', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation #5152', text: 'PROSECLASS order ' + orderOf('Bulb Farm', '5152') });
  for (let i = 0; i < 5; i++) await s.worker.scheduled({}, s.env, null);
  const stubbed = (await records(s)).length;
  s.w.msgs.get('d2').msg = message('d2', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation #5152', text: 'order ' + orderOf('Bulb Farm', '5152') });
  s.w.historyGone = true;
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('fifth reading 2: a later clean reading takes away the stub the failed tries left', stubbed === 1 && recs.length === 1 && recs[0].order_number === '5152' && entries.length === 1 && !entries[0].needs_look, { stubbed, keys: recs.map(r => r.key), entries });
}

// ── the API reviewer's sixth reading of PR #262 ──
const eight = number => readAs({ kind: 'order', vendor: 'Bulb Farm', order_number: number, order_date: '2026-11-30', status: null, carrier: null, lines: Array.from({ length: 8 }, (_, i) => ({ description: 'Bulb ' + i, item_code: 'B' + i, category: 'crop', quantity: 1 })) });
const failThenRead = async (rfc, laterId, laterNumber) => {
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const from = 'Bulb Farm <sales@bulbs.example>', subject = 'Your order confirmation';
  s.w.add('m9', { from, subject, text: 'PROSECLASS order', rfc });
  for (let i = 0; i < 5; i++) await s.worker.scheduled({}, s.env, null);
  const stubbed = (await records(s)).filter(r => r.stub).length;
  if (laterId === 'm9') { s.w.msgs.get('m9').msg = message('m9', { from, subject, text: 'order ' + eight(laterNumber), rfc }); s.w.historyGone = true; }
  else s.w.add(laterId, { from, subject, text: 'order ' + eight(laterNumber), rfc });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  return { stubbed, recs, entries, ok: stubbed === 1 && recs.length === 1 && recs[0].lines.length === 8 && !recs[0].stub && entries.length === 1 && !entries[0].needs_look && entries[0].lines === 8 };
};
{
  const t = await failThenRead(null, 'm9', null);
  check('sixth reading 1: a clean reading with no number and no Message-ID replaces the stub on its own key', t.ok, { stubbed: t.stubbed, recs: t.recs.map(r => [r.key, r.lines.length]), entries: t.entries });
}
{
  const t = await failThenRead('conf-9@mail.example', 'm9', null);
  check('sixth reading 2a: a clean reading with a Message-ID and no number leaves no stub beside it', t.ok, { stubbed: t.stubbed, recs: t.recs.map(r => [r.key, r.lines.length]), entries: t.entries });
}
{
  const t = await failThenRead('conf-9@mail.example', 'm9b', '900110');
  check('sixth reading 2b: the copy in another mailbox, read with its number, takes away the first copy\'s stub', t.ok && t.recs[0].order_number === '900110', { stubbed: t.stubbed, recs: t.recs.map(r => [r.key, r.lines.length]), entries: t.entries });
}
{
  // a stub made before the mail could be fetched (keyed by its Gmail id), then a clean reading with a Message-ID and no number
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const stub = { v: 1, key: 'incoming/orders/msg--m8.json', vendor: 'Unknown vendor', order_number: null, status: 'placed', status_history: [], lines: [], ignored: 0, sources: [{ message: 'm8' }], review: 'new', stub: true, needs_look: 'could not be read' };
  await s.r2.bucket.put(stub.key, JSON.stringify(stub));
  await s.r2.bucket.put('incoming/index.json', JSON.stringify({ v: 1, orders: [{ key: stub.key, lines: 0, needs_look: true }] }));
  s.w.add('m8', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation', text: 'order ' + eight(null), rfc: 'conf-8@mail.example' });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('sixth reading 2a: a stub keyed by the Gmail id is taken away by a no-number reading keyed by its Message-ID', recs.length === 1 && recs[0].lines.length === 8 && entries.length === 1 && entries[0].lines === 8, { recs: recs.map(r => r.key), entries });
}

// ── the API reviewer's seventh reading of PR #262 ──
{
  // seventh reading 1: a reading cut off at its token limit is retried, not kept as an empty order
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('c1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #900200', text: 'order TRUNCATED' });
  const out = await s.worker.scheduled({}, s.env, null);
  const q = JSON.parse(s.kv.m.get('queue:' + OWNER)), recs = await records(s), sent = s.w.claudeBodies.find(b => !/You sort/.test(b.system));
  check('seventh reading 1: a reading cut off at its length limit stays queued and unseen, counted failed, with no record', out[0].failed === 1 && out[0].orders === 0 && q.length === 1 && q[0].tries === 1 && !s.kv.m.get('seen:' + OWNER + ':c1') && !recs.length && sent && sent.max_tokens >= 16000, { out: out[0], q, recs: recs.map(r => r.key), max: sent && sent.max_tokens });
}
const twinRun = async first => {
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const from = 'Bulb Farm <sales@bulbs.example>';
  const conf = { from, subject: 'Your order confirmation', text: 'order ' + eight(null) }, ship = { from, subject: 'Order #900200 shipped', text: 'shipped ' + statusOf('Bulb Farm', '900200') };
  for (const [id, m] of first === 'conf' ? [['t1', conf], ['t2', ship]] : [['t1', ship], ['t2', conf]]) { s.w.add(id, m); await s.worker.scheduled({}, s.env, null); }
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  const a = recs.find(r => !r.order_number), b = recs.find(r => r.order_number === '900200');
  return { ok: recs.length === 2 && a && b && a.lines.length === 8 && /same order/.test(a.needs_look || '') && /same order/.test(b.needs_look || '') && a.may_match.includes(b.key) && b.may_match.includes(a.key) && entries.length === 2 && entries.every(e => e.needs_look), recs: recs.map(r => [r.key, r.lines.length, r.needs_look]) };
};
{
  const t = await twinRun('conf');
  check('seventh reading 2: a no-number confirmation, then a numbered status mail, flags both records, each naming the other', t.ok, t.recs);
}
{
  const t = await twinRun('ship');
  check('seventh reading 2: a numbered status mail, then a no-number confirmation, flags both records, each naming the other', t.ok, t.recs);
}
{
  // seventh reading 3: a connected mailbox is counted on the front page, never named
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const t = await (await s.worker.fetch(new Request('https://imp.example/'), s.env)).text();
  check('seventh reading 3: the front page counts a connected mailbox and names no address', t.includes('1 of 2 mailboxes connected') && !t.includes('@'), t);
}
{
  // eighth reading 1: the index write fails on the run that takes a stub away; the retry still drops the stub's entry
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const from = 'Bulb Farm <sales@bulbs.example>', subject = 'Your order confirmation';
  s.w.add('m9', { from, subject, text: 'PROSECLASS order' });
  for (let i = 0; i < 5; i++) await s.worker.scheduled({}, s.env, null);
  const stubbed = (await records(s)).filter(r => r.stub).length;
  s.w.msgs.get('m9').msg = message('m9', { from, subject, text: 'order ' + eight('900110') });
  s.w.historyGone = true;
  const put = s.env.PLAN.put.bind(s.env.PLAN);
  let failIndex = true;
  s.env.PLAN = { ...s.env.PLAN, get: s.env.PLAN.get.bind(s.env.PLAN), delete: s.env.PLAN.delete.bind(s.env.PLAN), put: async (k, v, o) => { if (failIndex && k === 'incoming/index.json') throw new Error('R2 put failed'); return put(k, v, o); } };
  await s.worker.scheduled({}, s.env, null);
  failIndex = false;
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('eighth reading 1: an index write that fails as a stub is taken away leaves, after the retry, one record and one entry', stubbed === 1 && recs.length === 1 && recs[0].order_number === '900110' && entries.length === 1 && entries[0].key === recs[0].key && !entries[0].needs_look, { stubbed, recs: recs.map(r => r.key), entries: entries.map(e => e.key) });
}
{
  // ninth reading 1: two unknown vendors' orders read with no vendor name and the same number stay two records
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('v1', { from: 'Sales <sales@one-nursery.example>', subject: 'Order #5000', text: 'order ' + readAs({ kind: 'order', vendor: null, order_number: '5000', order_date: null, status: null, carrier: null, lines: [{ description: 'Rose', category: 'crop', quantity: 1 }] }) });
  s.w.add('v2', { from: 'Shop <shop@two-seeds.example>', subject: 'Order #5000', text: 'order ' + readAs({ kind: 'order', vendor: null, order_number: '5000', order_date: null, status: null, carrier: null, lines: [{ description: 'Kale', category: 'crop', quantity: 2 }] }) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  check('ninth reading 1: two vendors read with no name and one order number are two records, each with its lines', recs.length === 2 && recs.every(r => r.lines.length === 1 && !r.needs_look), recs.map(r => [r.key, r.lines.length]));
}
// ── the API reviewer's reading of c58156a ──
const named = (vendor, number) => readAs({ kind: 'order', vendor, order_number: number, order_date: '2026-11-30', status: null, carrier: null, lines: Array.from({ length: 8 }, (_, i) => ({ description: 'Seed ' + i, item_code: 'S' + i, category: 'crop', quantity: 1 })) });
{
  // c58156a 1: one order under two spellings of one vendor, one number: two records, flagged, each naming the other
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('k1', { from: 'Sales <sales@bakercreek.example>', subject: 'Order #5150', text: 'order ' + named('Baker Creek Heirloom Seeds', '5150') });
  // the second spelling's copy lists one line fewer, so only the two spellings and the number tie it to the first
  s.w.add('k2', { from: 'Helper <helper@farm.example>', subject: 'Fwd: Order #5150', text: 'order ' + readAs({ ...JSON.parse(named('Baker Creek Heirloom Seed Co.', '5150').slice(6)), lines: JSON.parse(named('x', '1').slice(6)).lines.slice(1) }) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), [a, b] = recs;
  check('c58156a 1: one order read under two spellings of its vendor, one number: two records, flagged, each naming the other',
    recs.length === 2 && /same order/.test(a.needs_look || '') && /same order/.test(b.needs_look || '') && (a.may_match || []).includes(b.key) && (b.may_match || []).includes(a.key), recs.map(r => [r.key, r.needs_look]));
}
{
  // c58156a 1, the other way: two vendors whose names are not one another's, one number: two records, neither flagged
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('k3', { from: 'Sales <sales@bakercreek.example>', subject: 'Order #5150', text: 'order ' + named('Baker Creek Heirloom Seeds', '5150') });
  s.w.add('k4', { from: 'Orders <orders@fedcoseeds.com>', subject: 'Order #5150', text: 'order ' + readAs({ kind: 'order', vendor: 'Fedco Seeds', order_number: '5150', order_date: '2026-11-30', status: null, carrier: null, lines: [{ description: 'Kale', item_code: 'K1', category: 'crop', quantity: 2 }] }) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  check('c58156a 1: two vendors whose names are not one another\'s, one number, other lines: two records, neither flagged', recs.length === 2 && recs.every(r => !r.needs_look), recs.map(r => [r.key, r.needs_look]));
}
{
  // c58156a 2: an index that is there but cannot be read stops the run; it is not replaced, and no record is written beside it
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  await s.env.PLAN.put('incoming/index.json', '{"orders": [ broken');
  s.w.add('k5', { from: 'Sales <sales@bakercreek.example>', subject: 'Order #5151', text: 'order ' + named('Baker Creek Heirloom Seeds', '5151') });
  const out = await s.worker.scheduled({}, s.env, null);
  const kept = new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes), recs = await records(s), q = JSON.parse(s.kv.m.get('queue:' + OWNER) || '[]');
  check('c58156a 2: an index that cannot be read stops the run: kept as it was, no record written, the mail left to try again',
    kept === '{"orders": [ broken' && !recs.length && q.some(x => x.id === 'k5') && !s.kv.m.get('seen:' + OWNER + ':k5') && /could not be read/.test(JSON.stringify(out)), { kept, recs: recs.length, q, out });
}
{
  // c58156a 3: one mail twice (one Message-ID): one copy read, the other failing every try leaves no stub beside the record
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('k6', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation', text: 'order ' + eight('900300'), rfc: 'same-mail@bulbs.example' });
  await s.worker.scheduled({}, s.env, null);
  s.w.add('k7', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation', text: 'PROSECLASS order', rfc: 'same-mail@bulbs.example' });
  for (let i = 0; i < 5; i++) await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('c58156a 3: one mail\'s other copy failing every try leaves no stub beside the order it is already on', recs.length === 1 && !recs[0].stub && recs[0].lines.length === 8 && entries.length === 1, { recs: recs.map(r => [r.key, r.stub, r.lines.length]), entries: entries.map(e => e.key) });
}
{
  // c58156a 2, by the other path: an order whose vendor is not named reads no index before its record; it still writes none
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  await s.env.PLAN.put('incoming/index.json', '{"orders": [ broken');
  s.w.add('k8', { from: 'Shop <shop@small-nursery.example>', subject: 'Order #6001', text: 'order ' + readAs({ kind: 'order', vendor: null, order_number: '6001', order_date: null, status: null, carrier: null, lines: [{ description: 'Rose', category: 'crop', quantity: 1 }] }) });
  await s.worker.scheduled({}, s.env, null);
  const kept = new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes), recs = await records(s);
  check('c58156a 2: with the index unreadable, an order whose vendor is not named writes no record either', kept === '{"orders": [ broken' && !recs.length, { kept, recs: recs.map(r => r.key) });
}
// ── the API reviewer's reading of 2672da4 ──
{
  // 2672da4 1: a copy forwarded by someone else, its vendor not read: keyed by the forwarder, flagged with the order by its lines
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('f1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5150', text: 'order ' + eight('5150') });
  s.w.add('f2', { from: 'Helper <helper@elsewhere.example>', subject: 'Fwd: Order #5150', text: 'order ' + readAs({ ...JSON.parse(eight('5150').slice(6)), vendor: null }) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), [a, b] = recs;
  check('2672da4 1: a forwarded copy whose vendor is not read is flagged with the order it repeats, each naming the other',
    recs.length === 2 && /same order/.test(a.needs_look || '') && /same order/.test(b.needs_look || '') && (a.may_match || []).includes(b.key) && (b.may_match || []).includes(a.key), recs.map(r => [r.key, r.needs_look]));
}
{
  // 2672da4 1: a numbered shipping note whose vendor is not read is flagged with the order of that number
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('f3', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5150', text: 'order ' + eight('5150') });
  s.w.add('f4', { from: 'Ship <ship@carrier.example>', subject: 'Order #5150 shipped', text: 'shipped ' + readAs({ kind: 'status', vendor: null, order_number: '5150', order_date: null, status: 'shipped', carrier: 'UPS', lines: [] }) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), order = recs.find(r => r.lines.length === 8), note = recs.find(r => r !== order);
  check('2672da4 1: a numbered shipping note whose vendor is not read is flagged with the order of that number',
    recs.length === 2 && note && /same order/.test(order.needs_look || '') && (order.may_match || []).includes(note.key), recs.map(r => [r.key, r.lines.length, r.needs_look]));
}
{
  // 2672da4 2: a forwarded copy whose number is not read, the vendor read: flagged with the numbered order by its lines
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('f5', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5150', text: 'order ' + eight('5150') });
  s.w.add('f6', { from: 'Helper <helper@elsewhere.example>', subject: 'Fwd: your order', text: 'order ' + eight(null) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), a = recs.find(r => r.order_number), b = recs.find(r => !r.order_number);
  check('2672da4 2: a forwarded copy whose number is not read is flagged with the numbered order it repeats',
    recs.length === 2 && a && b && (a.may_match || []).includes(b.key) && (b.may_match || []).includes(a.key), recs.map(r => [r.key, r.order_number, r.needs_look]));
}
{
  // 2672da4, the other way: a repeat order, the same lines and another number, is two orders and neither is flagged
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('f7', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5150', text: 'order ' + eight('5150') });
  s.w.add('f8', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5190', text: 'order ' + eight('5190') });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  check('2672da4: a repeat order, the same lines under another number, is two orders and neither is flagged', recs.length === 2 && recs.every(r => !r.needs_look), recs.map(r => [r.key, r.needs_look]));
}
// ── the API reviewer's reading of 163c056 ──
{
  // 163c056 1: a new order is matched on the index alone; with 300 orders listed, it opens only its few matches
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('g1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #7000', text: 'order ' + eight('7000') });
  await s.worker.scheduled({}, s.env, null);
  const idx = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes));
  for (let i = 0; i < 300; i++) idx.orders.push({ key: 'incoming/orders/other' + i + '--' + (8000 + i) + '.json', vendor: 'Other ' + i, order_number: String(8000 + i), status: 'placed', lines: 3, review: 'new', needs_look: false, updated_at: idx.updated_at, ls: 'abcdef' + i, rf: [], stub: false, awaiting: false });
  await s.env.PLAN.put('incoming/index.json', JSON.stringify(idx));
  let gets = 0;
  const get = s.env.PLAN.get.bind(s.env.PLAN);
  s.env.PLAN = { ...s.env.PLAN, get: async k => { gets++; return get(k); }, put: s.env.PLAN.put.bind(s.env.PLAN), delete: s.env.PLAN.delete.bind(s.env.PLAN) };
  s.w.add('g2', { from: 'Helper <helper@elsewhere.example>', subject: 'Fwd: your order', text: 'order ' + eight(null) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), a = recs.find(r => r.order_number === '7000'), b = recs.find(r => !r.order_number);
  check('163c056 1: with 300 orders in the index, a new order opens only its match (a few reads), and is still flagged with it',
    gets <= 12 && a && b && (a.may_match || []).includes(b.key) && (b.may_match || []).includes(a.key), { gets, recs: recs.map(r => [r.key, r.needs_look]) });
}
{
  // 163c056 1: a bucket that refuses its operations (its per-run limit) stops the run: no try charged, no stub, the mail kept
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const get = s.env.PLAN.get.bind(s.env.PLAN);
  s.env.PLAN = { ...s.env.PLAN, get: async k => { if (k === 'incoming/run-lock.json') return get(k); throw new Error('Too many API requests by single Worker invocation'); }, put: s.env.PLAN.put.bind(s.env.PLAN), delete: s.env.PLAN.delete.bind(s.env.PLAN) };
  s.w.add('g3', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #7100', text: 'order ' + eight('7100') });
  for (let i = 0; i < 6; i++) await s.worker.scheduled({}, s.env, null);
  s.env.PLAN = { ...s.env.PLAN, get };
  const q = JSON.parse(s.kv.m.get('queue:' + OWNER) || '[]'), recs = await records(s), item = q.find(x => x.id === 'g3');
  check('163c056 1: a bucket refusing its reads stops each run: the mail is kept, charged no try, and no stub is made', item && !(item.tries > 0) && !recs.some(r => r.stub) && !s.kv.m.get('seen:' + OWNER + ':g3'), { q, recs: recs.map(r => [r.key, r.stub]) });
}
// ── the API reviewer's reading of 1cf5e9e ──
{
  // 1cf5e9e 1: the shipping note first, its vendor not read; then the confirmation of that number: flagged together
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('h1', { from: 'Ship <ship@carrier.example>', subject: 'Order #5150 shipped', text: 'shipped ' + readAs({ kind: 'status', vendor: null, order_number: '5150', order_date: null, status: 'shipped', carrier: 'UPS', lines: [] }) });
  await s.worker.scheduled({}, s.env, null);
  s.w.add('h2', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5150', text: 'order ' + eight('5150') });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), note = recs.find(r => !r.lines.length), order = recs.find(r => r.lines.length === 8);
  check('1cf5e9e 1: a shipping note under its sender first, then the confirmation of its number: flagged together, each naming the other',
    recs.length === 2 && note && order && (note.may_match || []).includes(order.key) && (order.may_match || []).includes(note.key), recs.map(r => [r.key, r.lines.length, r.needs_look]));
}
// ── the API reviewer's reading of 8afa568 ──
{
  // 8afa568 1: a queue that is there but cannot be read stops the run: the queue and the place read to stay as they were
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  await s.worker.scheduled({}, s.env, null);
  const history = s.kv.m.get('history:' + OWNER);
  s.kv.m.set('queue:' + OWNER, '[{"id":"b1","tries":2},');
  s.w.add('u1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5160', text: 'order ' + eight('5160') });
  const out = await s.worker.scheduled({}, s.env, null);
  check('8afa568 1: an unreadable queue stops the run: the queue key and the place read to are untouched, no record made',
    !!out[0].error && s.kv.m.get('queue:' + OWNER) === '[{"id":"b1","tries":2},' && s.kv.m.get('history:' + OWNER) === history && !(await records(s)).length, { out: out[0], history, now: s.kv.m.get('history:' + OWNER) });
}
{
  // 8afa568 2: on the last try, a bucket that refuses the stub stops the run; the mail stays queued and is not counted dropped
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('d2', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation #5161', text: 'PROSECLASS order ' + orderOf('Bulb Farm', '5161') });
  s.w.add('d3', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation #5162', text: 'PROSECLASS order ' + orderOf('Bulb Farm', '5162') });
  for (let i = 0; i < 4; i++) await s.worker.scheduled({}, s.env, null);
  const put = s.env.PLAN.put.bind(s.env.PLAN);
  s.env.PLAN = { ...s.env.PLAN, get: s.env.PLAN.get.bind(s.env.PLAN), put: async (k, ...a) => { if (k === 'incoming/last-run.json' || k === 'incoming/run-lock.json') return put(k, ...a); throw new Error('Too many API requests by single Worker invocation'); }, delete: s.env.PLAN.delete.bind(s.env.PLAN) };
  const out = await s.worker.scheduled({}, s.env, null);
  s.env.PLAN = { ...s.env.PLAN, put };
  const q = JSON.parse(s.kv.m.get('queue:' + OWNER));
  check('8afa568 2: a refused stub on the last try is not counted dropped, stops the run and leaves both mails queued',
    out[0].dropped === 0 && !!out[0].stopped && q.length === 2 && !(await records(s)).length, { out: out[0], q });
}
// ── the API reviewer's reading of 2df0dac ──
{
  // 2df0dac 1: a 404 from the Claude API (a model that is not there) for five runs charges no try and makes no stub
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('n80', { from: fromJohnny, subject: 'Order #900080', text: ORDER_TEXT.replace('900001', '900080') });
  s.w.add('n81', { from: fromJohnny, subject: 'Order #900081', text: ORDER_TEXT.replace('900001', '900081') });
  s.w.fail.add('claude404');
  let out;
  for (let i = 0; i < 5; i++) out = await s.worker.scheduled({}, s.env, null);
  const q = JSON.parse(s.kv.m.get('queue:' + OWNER));
  check('2df0dac 1: five runs answered 404 by the Claude API charge no try and make no stub', !!out[0].stopped && out[0].dropped === 0 && q.length === 2 && q.every(x => x.tries === 0) && !(await records(s)).length, { out: out[0], q });
  s.w.fail.delete('claude404');
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  check('2df0dac 1: with the model there again both orders are read with their 8 lines', recs.length === 2 && recs.every(r => r.lines.length === 8 && !r.stub), recs.map(r => [r.order_number, r.lines.length]));
}
{
  // 2df0dac 2: a PDF-only invoice from an unknown sender, no order word in its subject or text, is read from its PDF
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('pd1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Documents from Bulb Farm', text: 'Please find attached.', pdf: true }, b64('%PDF-1.4 INVOICE ' + eight('5170')));
  const out = await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  check('2df0dac 2: a PDF-only invoice with no order word is classified on its PDF and read', out[0].skipped === 0 && recs.length === 1 && recs[0].order_number === '5170' && recs[0].lines.length === 8 && !!s.kv.m.get('seen:' + OWNER + ':pd1'), { out: out[0], recs: recs.map(r => [r.order_number, r.lines.length]) });
}
// ── the API reviewer's reading of 8ff513d ──
{
  // 8ff513d 1: a confirmation with no number, then a shipping note of #900200 (flagged together), then the confirmation of
  // #900200 filling the waiting record: the waiting record keeps its flag
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('w1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order', text: 'order ' + eight(null) });
  await s.worker.scheduled({}, s.env, null);
  s.w.add('w2', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #900200 shipped', text: 'shipped ' + readAs({ kind: 'status', vendor: 'Bulb Farm', order_number: '900200', order_date: null, status: 'shipped', carrier: 'UPS', lines: [] }) });
  await s.worker.scheduled({}, s.env, null);
  s.w.add('w3', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #900200', text: 'order ' + eight('900200') });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), numbered = recs.find(r => r.order_number === '900200'), loose = recs.find(r => !r.order_number);
  const entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('8ff513d 1: filling in a waiting record keeps its "may be the same order" flag, in the record and the index',
    recs.length === 2 && numbered && loose && numbered.lines.length === 8 && /may be the same order/.test(numbered.needs_look || '') && (numbered.may_match || []).includes(loose.key)
    && entries.find(e => e.key === numbered.key).needs_look === true, recs.map(r => [r.key, r.lines.length, r.needs_look]));
}
{
  // 8ff513d 2: a record already warned (a later mail lists other lines) and then paired with a forwarded copy keeps both notes
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('v1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5180', text: 'order ' + eight('5180') });
  await s.worker.scheduled({}, s.env, null);
  const seven = readAs({ kind: 'order', vendor: 'Bulb Farm', order_number: '5180', order_date: '2026-11-30', status: null, carrier: null, lines: Array.from({ length: 7 }, (_, i) => ({ description: 'Bulb ' + i, item_code: 'B' + i, category: 'crop', quantity: 2 })) });
  s.w.add('v2', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #5180 updated', text: 'order ' + seven });
  await s.worker.scheduled({}, s.env, null);
  s.w.add('v3', { from: 'Friend <friend@example.org>', subject: 'Fwd: Order #5180', text: 'order ' + eight('5180').replace('"vendor":"Bulb Farm"', '"vendor":null') });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), first = recs.find(r => r.key.includes('bulbfarm'));
  check('8ff513d 2: a duplicate notice is added to an earlier warning, not written over it',
    recs.length === 2 && first && /different lines/.test(first.needs_look || '') && /may be the same order/.test(first.needs_look || ''), recs.map(r => [r.key, r.needs_look]));
}
// ── the API reviewer's reading of c4d2b01 ──
{
  // c4d2b01 1: one mail with no order number read cleanly; its other copy (same Message-ID) fails every try: the real
  // record and its index entry stay real
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('k8', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation', text: 'order ' + eight(null), rfc: 'nonumber@bulbs.example' });
  await s.worker.scheduled({}, s.env, null);
  s.w.add('k9', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation', text: 'PROSECLASS order', rfc: 'nonumber@bulbs.example' });
  for (let i = 0; i < 5; i++) await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('c4d2b01 1: a numberless order\'s other copy failing every try leaves the record and its index entry unmarked as a stub',
    recs.length === 1 && !recs[0].stub && recs[0].lines.length === 8 && entries.length === 1 && entries[0].stub === false && entries[0].lines === 8, { recs: recs.map(r => [r.key, r.stub, r.lines.length]), entries });
}
// ── the API reviewer's reading of b58b18a ──
{
  // b58b18a 1: two growers mailing from one free mail service, vendor not read, one order number: two records, each its lines
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const one = (desc, qty) => readAs({ kind: 'order', vendor: null, order_number: '1001', order_date: null, status: null, carrier: null, lines: [{ description: desc, category: 'crop', quantity: qty }] });
  s.w.add('f1', { from: 'Small Nursery <smallnursery@gmail.com>', subject: 'Order #1001', text: 'order ' + one('Rose', 1) });
  s.w.add('f2', { from: 'Seed Farm <seedfarm@gmail.com>', subject: 'Order #1001', text: 'order ' + one('Kale', 2) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  check('b58b18a 1: two senders on one free mail domain with one order number are two records, each with its own line',
    recs.length === 2 && recs.some(r => r.lines[0] && r.lines[0].description === 'Rose') && recs.some(r => r.lines[0] && r.lines[0].description === 'Kale') && recs.every(r => !/different lines/.test(r.needs_look || '')), recs.map(r => [r.key, r.lines.map(l => l.description)]));
}
{
  // b58b18a 2: a clean reading whose stub cannot be deleted stops the run, charges no try, and the stub goes on the next run
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('g9', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation #5190', text: 'PROSECLASS order ' + orderOf('Bulb Farm', '5190') });
  for (let i = 0; i < 5; i++) await s.worker.scheduled({}, s.env, null);
  const stubbed = (await records(s)).filter(r => r.stub).length;
  s.w.msgs.get('g9').msg = message('g9', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order confirmation #5190', text: 'order ' + orderOf('Bulb Farm', '5190') });
  s.w.historyGone = true;
  const del = s.env.PLAN.delete.bind(s.env.PLAN);
  s.env.PLAN = { ...s.env.PLAN, get: s.env.PLAN.get.bind(s.env.PLAN), put: s.env.PLAN.put.bind(s.env.PLAN), delete: async () => { throw new Error('Too many API requests by single Worker invocation'); } };
  const out = await s.worker.scheduled({}, s.env, null);
  const q = JSON.parse(s.kv.m.get('queue:' + OWNER)), item = q.find(x => x.id === 'g9');
  s.env.PLAN = { ...s.env.PLAN, delete: del };
  check('b58b18a 2: a refused delete of the stub stops the run and charges the mail no try', stubbed === 1 && !!out[0].stopped && item && item.tries === 0, { stubbed, out: out[0], item });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('b58b18a 2: on the next run the stub is gone and the order stands alone in the index', recs.length === 1 && !recs[0].stub && recs[0].order_number === '5190' && entries.length === 1 && !entries[0].stub, { recs: recs.map(r => [r.key, r.stub]), entries: entries.map(e => [e.key, e.stub]) });
}
// ── the API reviewer's reading of c923005 ──
{
  // c923005 1: "Johnny's Greenhouse" (an unknown sender) is not Johnny's Selected Seeds: its order of the same number is its own
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('j1', { from: fromJohnny, subject: 'Order #1001', text: ORDER_TEXT.replace('900001', '1001') });
  s.w.add('j2', { from: "Johnny's Greenhouse <sales@johnnysgreenhouse.example>", subject: 'Order #1001', text: 'order ' + readAs({ kind: 'order', vendor: "Johnny's Greenhouse", order_number: '1001', order_date: null, status: null, carrier: null, lines: [1, 2, 3].map(i => ({ description: 'Plug ' + i, category: 'crop', quantity: 1 })) }) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  check('c923005 1: an unknown vendor whose name holds a known one\'s alias keeps its own record and its 3 lines',
    recs.length === 2 && recs.some(r => r.vendor === "Johnny's Selected Seeds" && r.lines.length === 8 && !r.needs_look) && recs.some(r => r.vendor === "Johnny's Greenhouse" && r.lines.length === 3), recs.map(r => [r.key, r.vendor, r.lines.length, r.needs_look]));
}
{
  // c923005 2: another run writes the index between this run's read and write: both runs' entries are kept
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  const raw = s.env.PLAN, enc = new TextEncoder();
  let raced = false;
  s.env.PLAN = { ...raw, get: raw.get.bind(raw), delete: raw.delete.bind(raw), list: raw.list && raw.list.bind(raw), head: raw.head && raw.head.bind(raw),
    put: async (k, v, o) => {
      if (k === 'incoming/index.json' && !raced) {
        raced = true;   // the other run's write lands first
        await raw.put(k, JSON.stringify({ v: 1, orders: [{ key: 'incoming/orders/other--77.json', vendor: 'Other', order_number: '77', lines: 1, ls: 'x', rf: [], stub: false }] }));
      }
      return raw.put(k, v, o);
    } };
  s.w.add('r1', { from: fromJohnny, subject: 'Order #900400', text: ORDER_TEXT.replace('900001', '900400') });
  await s.worker.scheduled({}, s.env, null);
  const entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('c923005 2: an index written by another run meanwhile is read again: both entries are kept',
    raced && entries.length === 2 && entries.some(e => e.key === 'incoming/orders/other--77.json') && entries.some(e => e.order_number === '900400'), entries.map(e => e.key));
}
// ── the API reviewer's reading of ba7a20f ──
{
  // ba7a20f 1: a run that starts while another holds the lock reads nothing; once the lock lapses, the mail is read
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('L1', { from: fromJohnny, subject: 'Order #900500', text: ORDER_TEXT.replace('900001', '900500') });
  await s.env.PLAN.put('incoming/run-lock.json', JSON.stringify({ until: Date.UTC(2026, 11, 1, 15, 10, 0) }));
  const out = await s.worker.scheduled({}, s.env, null);
  check('ba7a20f 1: a run that finds another holding the lock reads nothing and writes no record', out[0].busy === true && !(await records(s)).length && !s.kv.m.get('queue:' + OWNER), out);
  await s.env.PLAN.put('incoming/run-lock.json', JSON.stringify({ until: Date.UTC(2026, 11, 1, 14, 59, 0) }));
  await s.worker.scheduled({}, s.env, null);
  const lock = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/run-lock.json').bytes));
  check('ba7a20f 1: with the lock lapsed the order is read, and the lock is given back', (await records(s)).length === 1 && lock.until === 0, lock);
}
{
  // ba7a20f 1: two runs started together: one runs, the other finds the lock taken; the order is applied once
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('L2', { from: fromJohnny, subject: 'Order #900501', text: ORDER_TEXT.replace('900001', '900501') });
  const [a, b] = await Promise.all([s.worker.scheduled({}, s.env, null), s.worker.scheduled({}, s.env, null)]);
  const recs = await records(s);
  check('ba7a20f 1: of two runs started together one reads and one stands aside; the order has one source', [a, b].filter(o => o[0] && o[0].busy).length === 1 && recs.length === 1 && recs[0].sources.length === 1, { a, b });
}
{
  // ba7a20f 2: an index that exists, written by another run between this run's read and write: both entries kept
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('E1', { from: fromJohnny, subject: 'Order #900600', text: ORDER_TEXT.replace('900001', '900600') });
  await s.worker.scheduled({}, s.env, null);
  const raw = s.env.PLAN;
  let raced = false;
  s.env.PLAN = { ...raw, get: raw.get.bind(raw), delete: raw.delete.bind(raw), list: raw.list && raw.list.bind(raw), head: raw.head && raw.head.bind(raw),
    put: async (k, v, o) => {
      if (k === 'incoming/index.json' && !raced) {
        raced = true;
        const now = JSON.parse(new TextDecoder().decode(s.r2.store.get(k).bytes));
        now.orders.push({ key: 'incoming/orders/other--78.json', vendor: 'Other', order_number: '78', lines: 1, ls: 'x', rf: [], stub: false });
        await raw.put(k, JSON.stringify(now));
      }
      return raw.put(k, v, o);
    } };
  s.w.add('E2', { from: fromJohnny, subject: 'Order #900601', text: ORDER_TEXT.replace('900001', '900601') });
  await s.worker.scheduled({}, s.env, null);
  const entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('ba7a20f 2: an existing index changed by another write meanwhile is read again: all three entries kept',
    raced && entries.length === 3 && ['900600', '900601', '78'].every(n => entries.some(e => e.order_number === n)), entries.map(e => e.key));
}
check('ba7a20f 3: a Luhn-valid 16-digit run is taken out with no card wording near it; an order or tracking number is kept',
  !/4111/.test(scrub('Card number            Expires\n-----------------------------------------------------\n4111111111111111       12/29')) && scrub('Order #1000234567801, tracking 9400111202555842332211') === 'Order #1000234567801, tracking 9400111202555842332211'
  && scrub('Order number: 4111111111111111') === 'Order number: 4111111111111111');
// ── the API reviewer's reading of 91f1d55 ──
{
  // 91f1d55 1: the bucket's first run: another run makes the lock between this run's read (none) and its own making of it
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('F1', { from: fromJohnny, subject: 'Order #900700', text: ORDER_TEXT.replace('900001', '900700') });
  const raw = s.env.PLAN;
  let crossed = false;
  s.env.PLAN = { ...raw, put: raw.put.bind(raw), delete: raw.delete.bind(raw), list: raw.list && raw.list.bind(raw), head: raw.head && raw.head.bind(raw),
    get: async k => {
      const o = await raw.get(k);
      if (k === 'incoming/run-lock.json' && !o && !crossed) { crossed = true; await raw.put(k, JSON.stringify({ until: Date.UTC(2026, 11, 1, 15, 15, 0) })); }
      return o;
    } };
  const out = await s.worker.scheduled({}, s.env, null);
  check('91f1d55 1: a lock made by another run after this one found none makes this run stand aside', crossed && out[0].busy === true && !(await records(s)).length, out);
}
{
  // 91f1d55 2: the conditional first write of the index fails with a 503: the run stops, nothing is written without the condition
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('F2', { from: fromJohnny, subject: 'Order #900701', text: ORDER_TEXT.replace('900001', '900701') });
  const raw = s.env.PLAN;
  s.env.PLAN = { ...raw, get: raw.get.bind(raw), delete: raw.delete.bind(raw), list: raw.list && raw.list.bind(raw), head: raw.head && raw.head.bind(raw),
    put: async (k, v, o) => { if (k === 'incoming/index.json' && o && o.onlyIf instanceof Headers) throw new Error('503 Service Unavailable'); return raw.put(k, v, o); } };
  const out = await s.worker.scheduled({}, s.env, null);
  const q = JSON.parse(s.kv.m.get('queue:' + OWNER) || '[]');
  check('91f1d55 2: a failed conditional first write of the index stops the run and writes no index without its condition',
    !!out[0].stopped && !s.r2.store.get('incoming/index.json') && q.some(x => x.id === 'F2' && x.tries === 0), { out: out[0], q });
}
{
  // 91f1d55 1, the lock already made and free: another run takes it between this run's read and its take: this one stands aside
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('F3', { from: fromJohnny, subject: 'Order #900702', text: ORDER_TEXT.replace('900001', '900702') });
  const raw = s.env.PLAN;
  await raw.put('incoming/run-lock.json', JSON.stringify({ until: 0 }));
  let crossed = false;
  s.env.PLAN = { ...raw, put: raw.put.bind(raw), delete: raw.delete.bind(raw), list: raw.list && raw.list.bind(raw), head: raw.head && raw.head.bind(raw),
    get: async k => {
      const o = await raw.get(k);
      if (k === 'incoming/run-lock.json' && !crossed) { crossed = true; await raw.put(k, JSON.stringify({ until: Date.UTC(2026, 11, 1, 15, 15, 0) })); }
      return o;
    } };
  const out = await s.worker.scheduled({}, s.env, null);
  check('91f1d55 1: a free lock taken by another run after this one read it makes this run stand aside', crossed && out[0].busy === true && !(await records(s)).length, out);
}
// ── the API reviewer's reading of 9959147 ──
{
  // 9959147 1: a pairing run whose index write fails: on the retry, the record flagged then has its flag in the index too
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('P1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order', text: 'order ' + eight(null) });
  await s.worker.scheduled({}, s.env, null);
  const raw = s.env.PLAN;
  let refuse = true;
  s.env.PLAN = { ...raw, get: raw.get.bind(raw), delete: raw.delete.bind(raw), list: raw.list && raw.list.bind(raw), head: raw.head && raw.head.bind(raw),
    put: async (k, v, o) => { if (refuse && k === 'incoming/index.json') throw new Error('Too many API requests by single Worker invocation'); return raw.put(k, v, o); } };
  s.w.add('P2', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #900210 shipped', text: 'shipped ' + readAs({ kind: 'status', vendor: 'Bulb Farm', order_number: '900210', order_date: null, status: 'shipped', carrier: 'UPS', lines: [] }) });
  const out = await s.worker.scheduled({}, s.env, null);
  refuse = false;
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), loose = recs.find(r => !r.order_number);
  const entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('9959147 1: after a failed index write on a pairing run, the retry indexes the flagged record with its flag',
    !!out[0].stopped && loose && /may be the same order/.test(loose.needs_look || '') && entries.length === 2 && entries.find(e => e.key === loose.key).needs_look === true, { out: out[0], entries: entries.map(e => [e.key, e.needs_look]) });
}
check('e550234: a last four written after asterisks is taken out', ['Paid with Visa **** **** **** 4242', 'card ****4242', 'Mastercard xxxx-4242'].every(t => !/4242/.test(scrub(t))), ['Paid with Visa **** **** **** 4242', 'card ****4242'].map(scrub));

// ── the independent reading of 7116fbf ──
{
  // 1, input A: a quiet run (nothing new, nothing queued or only mail already seen) makes no second write of the queue
  const s = setup({ kvLimit: true });
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.kv.m.set('history:' + OWNER, String(s.w.historyId));
  s.kv.m.set('queue:' + OWNER, '[]');
  let out = await s.worker.scheduled({}, s.env, null);
  check('7116fbf 1 A: a quiet run reports its tally, not a refused queue write', !out[0].error && out[0].connected === true && out[0].read === 0 && out[0].waiting === 0, out[0]);
  check('7116fbf 1 A: a quiet run does not write the queue at all', !s.kv.puts.includes('queue:' + OWNER), s.kv.puts);
  s.later(3 * 3600);
  s.kv.m.set('queue:' + OWNER, JSON.stringify([{ id: 'old1', tries: 0 }]));
  s.kv.m.set('seen:' + OWNER + ':old1', '1');
  out = await s.worker.scheduled({}, s.env, null);
  check('7116fbf 1 A: a quiet run whose queue held only mail already seen empties it, with no error', !out[0].error && out[0].skipped === 1 && JSON.parse(s.kv.m.get('queue:' + OWNER)).length === 0, out[0]);
}
{
  // 1, input B: a new order mail that fails at once is queued and then stored with its try counted, run after run, until its
  // last try leaves a line-less record for the grower to open
  const s = setup({ kvLimit: true });
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.kv.m.set('history:' + OWNER, String(s.w.historyId));
  s.w.add('fast1', { from: fromJohnny, subject: 'Order #900300', text: 'Order #900300 BROKEN' });
  let out = await s.worker.scheduled({}, s.env, null);
  const tries = () => { const q = JSON.parse(s.kv.m.get('queue:' + OWNER) || '[]'); return q.length === 1 ? q[0].tries : -1; };
  check('7116fbf 1 B: a mail that fails fast has its try stored, the queue written twice in one run', !out[0].error && out[0].failed === 1 && tries() === 1, { out: out[0], queue: s.kv.m.get('queue:' + OWNER) });
  for (let i = 0; i < 4; i++) { s.later(3 * 3600); out = await s.worker.scheduled({}, s.env, null); }
  const index = s.r2.store.get('incoming/index.json');
  const entries = index ? JSON.parse(new TextDecoder().decode(index.bytes)).orders : [];
  check('7116fbf 1 B: after its last try it reaches the index as a record to open, and leaves the queue', !out[0].error && out[0].dropped === 1 && tries() === -1 && entries.length === 1 && entries[0].needs_look === true, { out: out[0], entries });
}
// 2: a card number followed by its expiry, or by more digits after a space
check('7116fbf 2: a Visa number followed by its expiry is taken out', !/4111/.test(scrub('Visa 4111 1111 1111 1111 12/27')), scrub('Visa 4111 1111 1111 1111 12/27'));
check('7116fbf 2: a Mastercard number followed by its expiry in two parts is taken out', !/5555|4444/.test(scrub('Mastercard 5555 5555 5555 4444 12 27')), scrub('Mastercard 5555 5555 5555 4444 12 27'));
check('7116fbf 2: an Amex number followed by its expiry is taken out', !/378282246310005/.test(scrub('Card on file 378282246310005 1225')), scrub('Card on file 378282246310005 1225'));
{
  // 3: a status mail that moves a backordered line's date changes that date, and adds no line
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('b1', { from: fromJohnny, subject: 'Order confirmation #900001', text: ORDER_TEXT });
  await s.worker.scheduled({}, s.env, null);
  s.w.add('b2', { from: 'Johnny\'s <ship@johnnyseeds.com>', subject: 'Backorder update for order #900001', text: readAs({ kind: 'status', vendor: "Johnny's Selected Seeds", order_number: '900001', order_date: null, status: 'backordered', carrier: null,
    lines: [{ description: 'Moonvale Parsley 1/4 lb', item_code: 'PZ-0417', quantity: 1, category: 'crop', backorder_until: '2027-02-01' }] }) });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s), parsley = recs.length === 1 && recs[0].lines.find(l => l.item_code === 'PZ-0417');
  check('7116fbf 3: a backorder update moves PZ-0417 from 2027-01-15 to 2027-02-01 and adds no line', parsley && parsley.backorder_until === '2027-02-01' && recs[0].lines.length === 8 && recs[0].sources.length === 2, recs.map(r => [r.key, r.lines.length, parsley && parsley.backorder_until]));
}

// ── #405: untrusted-sender isolation, delimited email content, and extended card scrubbing ──
check('#405: card numbers separated by dots, slashes, or NBSP are taken out',
  ['Visa 4111.1111.1111.1111', 'Card 4111/1111/1111/1111', 'Paid with 4111\u00a01111\u00a01111\u00a01111', '****.4242'].every(t => !/4111|4242/.test(scrub(t))));
check('#405: codeField drops card wording, last-four tails, and CVV in order_number or item_code',
  validateExtraction({ kind: 'order', order_number: 'Visa ending in 4242', lines: [{ description: 'd', category: 'crop', item_code: '****4242' }] }).value.order_number === null
  && validateExtraction({ kind: 'order', order_number: 'CVV 123', lines: [{ description: 'd', category: 'crop', item_code: 'PZ-0417' }] }).value.order_number === null);
{
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('v1', { from: fromJohnny, subject: 'Order confirmation #900001', text: ORDER_TEXT });
  await s.worker.scheduled({}, s.env, null);
  const sentBody = s.w.claudeBodies[0].messages[0].content[0].text;
  check('#405: untrusted email text sent to Claude is wrapped in <email_data> delimiters', sentBody.startsWith('<email_data>\n') && sentBody.endsWith('\n</email_data>'));
  // Attacker sends a status email trying to cancel Johnny's verified order #900001
  s.w.add('atk1', { from: 'Spoof <spoof@attacker.example>', subject: 'Order #900001 cancelled', text: 'order cancelled ' + readAs({ kind: 'status', vendor: "Johnny's Selected Seeds", order_number: '900001', order_date: null, status: 'cancelled', carrier: 'Fake', lines: [] }) });
  // Attacker sends a duplicate order email trying to cancel Johnny's verified order #900001
  s.w.add('atk2', { from: 'Spoof2 <spoof2@attacker.example>', subject: 'Order #900001 cancelled', text: 'order ' + readAs({ kind: 'order', vendor: "Johnny's Selected Seeds", order_number: '900001', order_date: '2026-12-01', status: 'cancelled', carrier: 'Fake', lines: [{ description: 'Fake', category: 'crop' }] }) });
  // Attacker tries to pre-emptively poison a not-yet-arrived Johnny's order #900999
  s.w.add('atk3', { from: 'Spoof3 <spoof3@attacker.example>', subject: 'Order #900999', text: 'order ' + readAs({ kind: 'order', vendor: "Johnny's Selected Seeds", order_number: '900999', order_date: '2026-12-01', status: 'placed', carrier: null, lines: [{ description: 'Poisoned seed', category: 'crop' }] }) });
  await s.worker.scheduled({}, s.env, null);
  // Real Johnny's order #900999 arrives later
  s.w.add('real999', { from: fromJohnny, subject: 'Order confirmation #900999', text: ORDER_TEXT.replace('900001', '900999') });
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  const j900001 = recs.find(r => r.key === 'incoming/orders/johnnysselectedseeds--900001.json');
  const u900001 = recs.find(r => r.key === 'incoming/orders/unverified--johnnysselectedseeds--900001.json');
  const j900999 = recs.find(r => r.key === 'incoming/orders/johnnysselectedseeds--900999.json');
  const u900999 = recs.find(r => r.key === 'incoming/orders/unverified--johnnysselectedseeds--900999.json');
  check('#405: an untrusted sender cannot cancel or change status on a verified vendor order',
    j900001 && j900001.status === 'backordered' && j900001.carrier === undefined && j900001.lines.length === 8 && u900001 && u900001.unverified_sender === true,
    { j: j900001 && [j900001.status, j900001.carrier], u: u900001 && u900001.key });
  const idxEntries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  const idxU999 = idxEntries.find(e => e.key === 'incoming/orders/unverified--johnnysselectedseeds--900999.json');
  const idxJ999 = idxEntries.find(e => e.key === 'incoming/orders/johnnysselectedseeds--900999.json');
  check('#405: an untrusted sender cannot pre-emptively poison a known vendor order before the real mail arrives',
    j900999 && j900999.lines.length === 8 && !j900999.lines.some(l => l.description === 'Poisoned seed') && u900999 && u900999.unverified_sender === true
    && !!u900999.needs_look && idxU999 && idxU999.needs_look === true && idxU999.unverified === true && idxJ999 && idxJ999.unverified === false,
    { j: j900999 && j900999.lines.length, u: u900999 && [u900999.key, u900999.needs_look], idxU999, idxJ999 });
}

// ── #425: balanced JSON parsing, record-before-may_match writes, and mid-run queue checkpointing ──
{
  // Repro 1: greedy brace regex breaks when prose or a second JSON/brace note trails the JSON reply
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.replies.push(
    'Classification:\n{"order_mail": true, "vendor": "Bulb Farm"}\nNote: {checked}',
    'Here is the reading:\n```json\n' + JSON.stringify({ kind: 'order', vendor: 'Bulb Farm', order_number: '900801', order_date: '2026-12-01', status: null, carrier: null, lines: [{ description: 'Pot {4"} seed', category: 'crop', quantity: 5 }] }) + '\n```\nNote: {verified}'
  );
  s.w.add('r1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #900801', text: 'Your order confirmation #900801' });
  const out = await s.worker.scheduled({}, s.env, null);
  s.w.replies.push(
    JSON.stringify({ kind: 'order', vendor: "Johnny's Selected Seeds", order_number: '900802', order_date: '2026-12-01', status: null, carrier: null, lines: [{ description: 'Kale seed', category: 'crop', quantity: 2 }] }) + ' {"extra": true}'
  );
  s.w.add('r2', { from: fromJohnny, subject: 'Order #900802', text: 'Your order confirmation #900802' });
  const out2 = await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  const b801 = recs.find(r => r.order_number === '900801');
  const j802 = recs.find(r => r.order_number === '900802');
  check('#425: balanced JSON parser handles prose/braces after fenced JSON and trailing JSON objects',
    out[0].failed === 0 && out2[0].failed === 0 && b801 && b801.lines.length === 1 && b801.lines[0].description === 'Pot {4"} seed' && j802 && j802.lines.length === 1,
    { out: out[0], out2: out2[0], b801: b801 && b801.lines, j802: j802 && j802.lines });
}
{
  // Repro 2: failed write of new record must not leave dangling may_match pointer on partner; partial partner write heals on retry
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('p1', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Your order', text: 'order ' + eight(null) });
  await s.worker.scheduled({}, s.env, null);
  const origPut = s.env.PLAN.put.bind(s.env.PLAN);
  const recKey = 'incoming/orders/bulbfarm--900810.json';
  const partnerKey = 'incoming/orders/msg--p1.json';
  s.env.PLAN = {
    ...s.env.PLAN,
    get: s.env.PLAN.get.bind(s.env.PLAN),
    delete: s.env.PLAN.delete.bind(s.env.PLAN),
    put: async (k, v, o) => {
      if (k === recKey) throw new Error('R2 put failed');
      return origPut(k, v, o);
    }
  };
  s.w.add('p2', { from: 'Bulb Farm <sales@bulbs.example>', subject: 'Order #900810 shipped', text: 'shipped ' + statusOf('Bulb Farm', '900810') });
  let out = await s.worker.scheduled({}, s.env, null);
  const partnerAfterFail = JSON.parse(new TextDecoder().decode(s.r2.store.get(partnerKey).bytes));
  check('#425: failed write of paired record leaves no dangling may_match pointer on partner',
    !!out[0].stopped && !s.r2.store.has(recKey) && !(partnerAfterFail.may_match || []).length && !/same order/.test(partnerAfterFail.needs_look || ''),
    { stopped: out[0].stopped, hasRec: s.r2.store.has(recKey), partnerMayMatch: partnerAfterFail.may_match, partnerLook: partnerAfterFail.needs_look });
  let failPartnerOnce = true;
  s.env.PLAN = {
    ...s.env.PLAN,
    put: async (k, v, o) => {
      if (failPartnerOnce && k === partnerKey) {
        failPartnerOnce = false;
        throw new Error('R2 partner put failed');
      }
      return origPut(k, v, o);
    }
  };
  out = await s.worker.scheduled({}, s.env, null);
  const stoppedMidPair = !!out[0].stopped;
  const savedRec = s.r2.store.has(recKey);
  await s.worker.scheduled({}, s.env, null);
  const recs = await records(s);
  const pRec = recs.find(r => r.key === partnerKey);
  const newRec = recs.find(r => r.key === recKey);
  const entries = JSON.parse(new TextDecoder().decode(s.r2.store.get('incoming/index.json').bytes)).orders;
  check('#425: partial partner-link failure backfills both records and index on retry',
    stoppedMidPair && savedRec && pRec && newRec && (pRec.may_match || []).includes(recKey) && (newRec.may_match || []).includes(partnerKey)
    && /same order/.test(pRec.needs_look || '') && entries.every(e => e.needs_look === true),
    { stoppedMidPair, savedRec, pMay: pRec && pRec.may_match, nMay: newRec && newRec.may_match });
}
{
  // Repro 3A: mid-run queue progress (removed successes and incremented tries) is checkpointed before later messages run
  const s = setup({ kvLimit: true });
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('q1', { from: fromJohnny, subject: 'Order #900820', text: ORDER_TEXT.replace('900001', '900820') });
  s.w.add('q2', { from: fromJohnny, subject: 'Order #900821', text: 'Order #900821 BROKEN' });
  s.w.add('q3', { from: fromJohnny, subject: 'Order #900822', text: ORDER_TEXT.replace('900001', '900822') });
  const baseFetch = s.w.fetch;
  let midQueue = null;
  s.w.fetch = async (url, init) => {
    if (String(url).includes('/messages/q3')) {
      midQueue = JSON.parse(s.kv.m.get('queue:' + OWNER) || '[]');
    }
    return baseFetch(url, init);
  };
  const out = await s.worker.scheduled({}, s.env, null);
  const finalQueue = JSON.parse(s.kv.m.get('queue:' + OWNER) || '[]');
  check('#425: mid-run queue progress is saved in KV before processing later messages',
    !out[0].error && out[0].orders === 2 && out[0].failed === 1
    && Array.isArray(midQueue) && midQueue.length === 2 && midQueue[0].id === 'q2' && midQueue[0].tries === 1 && midQueue[1].id === 'q3' && midQueue[1].tries === 0
    && finalQueue.length === 1 && finalQueue[0].id === 'q2' && finalQueue[0].tries === 1,
    { out: out[0], midQueue, finalQueue });
}
{
  // Repro 3B: unexpected exception mid-loop still flushes earlier skipped removals and preserves remaining queue items
  const s = setup();
  s.kv.m.set('token:' + OWNER, REFRESH);
  s.w.add('s1', { from: 'Farm News <news@somewhere.example>', subject: 'Our winter newsletter', text: 'Seasonal greetings.' });
  s.w.add('s2', { from: fromJohnny, subject: 'Order #900825', text: ORDER_TEXT.replace('900001', '900825') });
  const origGet = s.env.ORDERS.get;
  s.env.ORDERS = {
    ...s.env.ORDERS,
    get: async k => {
      if (k === `seen:${OWNER}:s2`) throw new Error('KV read failed');
      return origGet(k);
    }
  };
  const out = await s.worker.scheduled({}, s.env, null);
  const savedQueue = JSON.parse(s.kv.m.get('queue:' + OWNER) || '[]');
  check('#425: unexpected exception mid-loop flushes prior queue progress without losing the failing item',
    !!out[0].error && savedQueue.length === 1 && savedQueue[0].id === 's2',
    { out: out[0], savedQueue });
}
{
  const p1 = extractJsonObject('Here:\n{"a":1,"b":"ok"}\nNote: {checked}');
  const p2 = extractJsonObject('{"a":"x {1} \\"y\\" }"} {z}');
  const p3 = extractJsonObject('Note {draft}: {"a":1}');
  const p4 = extractJsonObject('{"kind":"order","lines":[{"description":"a"}]');
  const p5 = extractJsonObject('```json\n{"kind":"order","lines":[{"description":"a"}]');
  const p6 = extractJsonObject('[1,2]');
  const p7 = extractJsonObject('123');
  const p8 = extractJsonObject('plain prose');
  check('#425: extractJsonObject unit cases handle escaped quotes, braces in strings, stray braces, and reject truncated/non-object text',
    p1 && p1.a === 1 && p1.b === 'ok'
    && p2 && p2.a === 'x {1} "y" }'
    && p3 && p3.a === 1
    && p4 === null && p5 === null && p6 === null && p7 === null && p8 === null,
    { p1, p2, p3, p4, p5, p6, p7, p8 });
}


