/* One restaurant's harvest for a saved season. Authentication and live link
 * addresses stay out of the plan, its backups and every chef response. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const Snap = node ? require('./chefsnap.js') : root.LRFChefSnap;
  const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
  const safeKey = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(s);
  const finiteShare = n => n != null && n !== '' && Number.isFinite(+n) && +n > 0 ? +n : 0;
  const roundDown = (n, unit) => unit === 'lb' && n < 10 ? Math.floor(n * 2) / 2 : Math.floor(n);
  const names = {
    'Tomato (Cherry)': 'Cherry tomatoes', 'Tomato (Determinate)': 'Field tomatoes',
    'Tomatoes (Grape)': 'Grape tomatoes', 'Tomatoes (Indeterminate)': 'Tomatoes',
    'Bok Choy': 'Bok choy', 'Blackberry': 'Blackberries', 'Bush bean': 'Bush beans',
    'Cucumber (Vining)': 'Cucumbers', 'Onion (bulb)': 'Onions', 'Pepper': 'Peppers',
    'Potato': 'Potatoes', 'Radish': 'Radishes', 'Raspberry': 'Raspberries',
    'Seasoning Pepper': 'Seasoning peppers', 'Snap pea': 'Snap peas'
  };
  function customersFor(plan) {
    // Give no implicit 100% share to a customer. A share must be assigned.
    return (plan.customers || []).filter(c => c && c.name).map(c => ({
      ...c, share: finiteShare(c.share),
      shares: Object.fromEntries(Object.entries(c.shares || {}).map(([id, n]) => [id, finiteShare(n)]))
    }));
  }
  function restaurant(customers, account) {
    const found = customers.filter(c => c.id === account);
    if (!safeKey(account) || found.length !== 1) return null;
    const identities = new Set();
    const buyer = found[0];
    for (const c of customers) {
      const name = c.name.trim().toLowerCase();
      if (identities.has('name:' + name) || (c.id && identities.has('id:' + c.id))) return null;
      identities.add('name:' + name);
      if (c.id) identities.add('id:' + c.id);
    }
    const key = c => c.name.trim().toLowerCase();
    if (buyer.retail || /^(retail|farm stand|farmstand)\b/i.test(key(buyer))) return null;
    return buyer;
  }
  function buildSheet(plan, engine, account, model = F.kept(engine, { use: 'commercial' })) {
    if (model.use !== 'commercial') throw new Error('Only commercial harvests may be shared.');
    const customers = customersFor(plan);
    const buyer = restaurant(customers, account);
    if (!buyer) throw new Error('Check the selected restaurant.');
    // Requests are never an entitlement. Reuse Forecast for the assigned
    // share, exceptions, oversubscribed splits, customer price and list price.
    const options = { buyer, customers, demand: [], engine, prices: true, varieties: true };
    const periods = F.periods(model, 'week');
    const data = F.seasonSheet(model, options);
    const crops = [];
    const mixes = [];
    const offered = buyer.chef?.kinds;
    for (const { items } of data.sections) {
      for (const item of items) {
        const row = item.row;
        const micro = row.group === 'micro';
        if (!micro && (row.group !== 'produce' || row.unit === 'stem')) continue;
        if (Array.isArray(offered) && !offered.includes(micro ? 'micro' : 'veg')) continue;
        if (micro ? row.unit !== 'tray' : !Snap.UNITS.includes(row.unit)) continue;
        const name = Object.hasOwn(names, row.name) ? names[row.name] : row.name;
        const photo = (micro ? 'm_' : '') + slug(name);
        const unit = row.unit;
        const price = Number(item.price);
        if (!(price > 0)) continue;
        const min = micro ? 1 : unit === 'lb' ? (photo === 'basil' ? 0.5 : 1) : 2;
        const quantity = (series, col) => F.sum(series, col.i0, col.i1);
        const weekly = periods.map(col => {
          const share = F.buyerAmount(quantity(row.days, col), row.cropId, row.key, col.key, options);
          const n = roundDown(share, unit);
          return n >= min ? n : 0;
        });
        if (!weekly.some(Boolean)) continue;
        const id = row.thing ? row.cropId + '_' + row.thing : row.cropId;
        if (!safeKey(id)) throw new Error('A crop needs a stable identifier.');
        if (micro) {
          mixes.push({ id, photo, name, weekly, price });
          continue;
        }
        const varieties = [];
        for (const v of row.varieties || []) {
          if (!v.id || !v.name || !engine.variety(v.id)?.name) continue;
          const weeks = periods.flatMap((col, i) => weekly[i] && quantity(v.days, col) > 1e-9 ? [i] : []);
          if (!weeks.length) continue;
          if (!safeKey(v.id)) throw new Error('A variety needs a stable identifier.');
          const label = v.name.replace(/[®™]/g, '').replace(/\s+F1\b/g, '').trim();
          varieties.push({ id: v.id, name: label, photo: 'v_' + slug(label), weeks });
        }
        crops.push({ id, name, unit, price, min, photo, kind: 'veg', weekly, varieties });
      }
    }
    const sheet = Snap.clean({ v: 1, farm: { name: plan.settings?.farm || 'Farm' },
      restaurant: { id: buyer.id, name: buyer.name }, updated: new Date().toISOString().slice(0, 10),
      mondays: periods.map(col => col.key), kinds: ['veg','micro'], crops, trays: { mixes } });
    if (Snap.stray(sheet).length || Snap.audit(sheet).length || sheet.crops.length !== crops.length ||
        (sheet.trays?.mixes.length || 0) !== mixes.length) throw new Error('Check the restaurant forecast.');
    return sheet;
  }

  function connect(app, send, warn) {
    let timer;
    let inFlight = false;
    let retry = 0;
    let last = '';
    const page = () => {
      const origin = app.sync()?.chefOrigin?.();
      if (!origin) return '';
      try {
        const url = new URL(origin);
        return url.protocol === 'https:' && url.origin === origin ? origin : '';
      } catch (_) {
        return '';
      }
    };
    const current = () => {
      const origin = page();
      const base = origin && app.sync()?.chefBase?.();
      const service = base && app.linkService();
      if (!service) return null;
      const url = new URL(service.base);
      if (!/^\/(?:f\/[a-z0-9-]+\/?)?$/.test(url.pathname)) return null;
      return { ...service, origin, stamp: base, prefix: url.pathname.replace(/\/$/, '') };
    };
    const valid = ctx => {
      const now = current();
      return !!now && now.base === ctx.base && now.origin === ctx.origin && now.stamp === ctx.stamp && now.key === ctx.key;
    };
    async function call(ctx, method, token = '', data, inbox = false) {
      // Withdrawal depends only on the signed-in farm. Re-read the service
      // here in case the token renewed, or the dialog outlasted a save.
      if (method === 'DELETE') {
        const service = app.linkService();
        if (!service?.key || service.base !== ctx.base) throw new Error('Reconnect to the original farm.');
        ctx = service;
      } else if (!ctx || !valid(ctx)) throw new Error('Wait for Cloud sync to finish.');
      if (token && !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Invalid link.');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await send(ctx.base.replace(/\/$/, '') + (inbox ? '/chef/requests' : '/chef/links') + (token ? '/' + token : ''), {
          method, cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal,
          headers: { authorization: 'Bearer ' + ctx.key, ...(ctx.stamp ? { 'x-lrf-base': ctx.stamp } : {}), 'content-type': 'application/json' },
          body: data ? JSON.stringify(data) : undefined
        });
        if (!response.ok) throw new Error('The chef link could not be updated.');
        return await response.json();
      } finally {
        clearTimeout(timeout);
      }
    }
    const address = (ctx, token) => ctx.origin + ctx.prefix + '/r/' + token;
    const yearOf = model => String(model.year);
    async function publish() {
      const ctx = current();
      if (!ctx || inFlight || last === ctx.base + '|' + ctx.stamp) return;
      inFlight = true;
      try {
        const { links } = await call(ctx, 'GET');
        if (!valid(ctx)) return;
        const model = links.length && F.kept(app.state.engine, { use: 'commercial' });
        let failed = false;
        for (const link of links) {
          if (!valid(ctx)) return;
          if (link.base === ctx.stamp || link.year !== yearOf(model)) continue;
          try {
            if (!restaurant(customersFor(app.state.plan), link.account)) {
              // Clear an obsolete offer without permanently revoking the link
              // on a temporary lookup failure. Only the grower can withdraw it.
              await call(ctx, 'PUT', link.token, { pause: true });
              continue;
            }
            const sheet = buildSheet(app.state.plan, app.state.engine, link.account, model);
            await call(ctx, 'PUT', link.token, { sheet });
          } catch (_) {
            failed = true;
          }
        }
        if (failed) throw new Error('A restaurant update is pending.');
        last = ctx.base + '|' + ctx.stamp;
        retry = 0;
      } catch (_) {
        if (!retry) warn('Chef links are waiting for an update. Your plan is saved.');
        retry = Math.min(5, retry + 1);
      } finally {
        inFlight = false;
        if (!valid(ctx)) schedule();
        else if (retry) schedule(3000 * 2 ** retry);
      }
    }
    function schedule(delay = 450) {
      clearTimeout(timer);
      if (current()) timer = setTimeout(publish, delay);
    }
    const manage = async buyer => {
      const ctx = current();
      if (!ctx) throw new Error('Wait for Cloud sync to finish.');
      const { links } = await call(ctx, 'GET');
      if (!valid(ctx)) throw new Error('The plan changed.');
      const model = F.kept(app.state.engine, { use: 'commercial' });
      const found = links.find(x => x.account === buyer.id && x.year === yearOf(model));
      const open = token => ({ url: address(ctx, token), withdraw: () => call(ctx, 'DELETE', token) });
      if (found) return open(found.token);
      return { create: async () => {
        if (!valid(ctx)) throw new Error('The plan changed.');
        const sheet = buildSheet(app.state.plan, app.state.engine, buyer.id, model);
        if (!sheet.crops.length && !sheet.trays?.mixes.length) throw new Error('Set a share and prices first.');
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        await call(ctx, 'PUT', token, { sheet, create: true });
        return open(token);
      } };
    };
    async function inbox() {
      if (!page()) throw Object.assign(new Error('Chef links are waiting for the farm’s cloud connection. Check Cloud sync and refresh.'), { code: 'setup' });
      await publish();
      const ctx = current();
      if (!ctx) throw Object.assign(new Error('Finish saving and syncing the plan, then tap Refresh.'), { code: 'setup' });
      const { batches } = await call(ctx, 'GET', '', null, true);
      if (!valid(ctx) || !Array.isArray(batches)) throw new Error('Reload the inbox.');
      return { batches, valid: () => valid(ctx), signature: JSON.stringify(batches) };
    }
    return { publish, schedule, manage, inbox, eligible: buyer => !!page() && buyer && restaurant(customersFor(app.state.plan), buyer.id) };
  }
  if (node) module.exports = { buildSheet, connect };
  else {
    const links = connect(root.LRFApp, (...args) => root.fetch(...args), root.LRFUI.toast);
    root.LRFApp.on('sync', () => links.schedule());
    root.LRFChefLinks = links;
  }
})(typeof window === 'undefined' ? globalThis : window);
