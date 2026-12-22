// Copyright (c) 2026 the owner of the Little River Farm Planner. All rights reserved. See LICENSE.
// The chef's page of the draft: chef/src/app.tsx from chef-link/stage-1, unchanged, with its network calls answered in this browser.
// It runs on the sample week, so its clock is set to it.
import { PHOTOS, SHEETS, TODAY, kitchenCall, load, save } from './book.js';
save(load());
const Real = Date, shift = Real.parse(TODAY + 'T14:00:00Z') - Real.now();
globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + shift])); } static now() { return Real.now() + shift; } };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const net = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (url, options = {}) => {
  const path = String(url);
  if (path === '/photos/index.json') return net(PHOTOS + path, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: options.signal });
  if (path === '/api/draft') return json(200, { sheet: SHEETS.guest, ordersEnabled: true, version: '1', notes: [], batch: null });
  if (path === '/api/draft/orders') {
    try { return json(200, kitchenCall(JSON.parse(options.body).input)); } catch (e) { return json(e.status || 400, { error: e.message }); }
  }
  return json(409, { error: 'This draft takes orders only. Season plans are sent from a real kitchen link.' });
};
