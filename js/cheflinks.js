/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* One restaurant's harvest for a saved season. Authentication and live link
 * addresses stay out of the plan, its backups and every chef response. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const Snap = node ? require('./chefsnap.js') : root.LRFChefSnap;
  const Promised = node ? require('./promise.js') : root.LRFPromise;
  const Shape = node ? require('./planshape.js') : root.LRFPlanShape;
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
  /** A crop's name as a kitchen reads it. */
  const nameOf = name => Object.hasOwn(names, name) ? names[name] : name;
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
    if (buyer.active === false || buyer.kind === 'retail' || buyer.retail || /^(retail|farm stand|farmstand)\b/i.test(key(buyer))) return null;
    return buyer;
  }
  // Public planning rows contain labels only. Commercial harvests determine
  // what is on the plan, even for a kitchen with no assigned share yet.
  // The day on the grower's own calendar: by the clock in Greenwich an evening's sheet says tomorrow.
  const today = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const kindOf = group => group === 'produce' ? 'veg' : group;
  function catalog(plan, engine, model, mode) {
    const list = [];
    const planted = new Map();
    for (const row of model.rows) {
      if (!planted.has(row.cropId)) planted.set(row.cropId, new Set());
      for (const v of row.varieties || []) if (v.id) planted.get(row.cropId).add(v.id);
    }
    for (const c of engine.crops()) {
      if (!safeKey(c.id) || !c.name || c.deleted || c.active === false || engine.isCoverCrop?.(c)) continue;
      const ids = planted.get(c.id);
      if (mode !== 'library' && !ids) continue;
      const kind = kindOf(F.groupOf(c, engine.unitOf(c), plan.lrfNext?.groups));
      const varieties = engine.varietiesOf(c.id).filter(v => safeKey(v.id) && v.name && (mode === 'library' || ids?.has(v.id)));
      const name = nameOf(c.name);
      list.push({ id: c.id, kind, name, scheduled: !!ids, varieties: varieties.map(v => ({ id: v.id, name: v.name })),
        photo: (kind === 'micro' ? 'm_' : '') + slug(name) });
    }
    return list;
  }
  function selected(list, setup) {
    const hide = new Set(setup.hidden);
    return list.flatMap(c => {
      if (hide.has(c.id) || !setup.kinds.includes(c.kind)) return [];
      const varieties = c.varieties.filter(v => !hide.has(v.id));
      if (c.varieties.length && !varieties.length) return [];
      return [{ ...c, varieties, photo: varieties.length === c.varieties.length ? c.photo : '' }];
    });
  }
  const HERB_NAME = /\b(anise hyssop|basil|borage|chamomile|chervil|chives?|cilantro|coriander|culantro|dill|epazote|herbs?|lemon balm|lemon verbena|lemongrass|lovage|marjoram|(?:pepper|spear)?mint|oregano|parsley|rosemary|sage|savory|shiso|sorrel|stevia|tarragon|thyme)\b/i;
  function isHerb(crop, name) {
    if (crop && (crop.family === 'Lamiaceae' || crop.colorGroup === 'herbs')) return true;
    const label = [crop?.id, crop?.name, name].filter(Boolean).join(' ').replace(/[_-]+/g, ' ');
    return HERB_NAME.test(label);
  }
  /** Whether a kitchen can order it by this unit. The sync service refuses a whole sheet for one line it can't. */
  const orders = (kind, unit) => (kind === 'micro' ? unit === 'tray' : Snap.UNITS.includes(unit) && (kind === 'flower' ? ['stem', 'each', 'bunch'].includes(unit) : unit !== 'stem'));
  /** The smallest amount a week worth promising. A kitchen's page can't be read with a crop that has none. */
  const leastOf = (unit, crop, name) => (unit === 'tray' ? 1 : unit === 'stem' ? 10 : unit === 'lb' ? (isHerb(crop, name) ? 0.5 : 1) : 2);
  function parsePrice(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : 0;
    const text = String(raw || '').trim();
    const direct = Number(text);
    if (Number.isFinite(direct) && direct > 0) return direct;
    const range = /^(\d+(?:\.\d+)?)\s*[\u2013-]\s*(\d+(?:\.\d+)?)$/.exec(text);
    if (!range) return 0;
    const low = Number(range[1]);
    return Number.isFinite(low) && low > 0 ? low : 0;
  }
  function harvestPrice(h) {
    if (!h) return 0;
    if (h.micro && h.price?.mine == null && h.trayPrice?.allOwn && h.trayPrice.prices.length > 1) {
      const pos = h.trayPrice.prices.filter(v => Number.isFinite(v) && v > 0);
      if (pos.length) return pos[0];
    }
    return parsePrice(h.price?.value);
  }
  const normUnit = u => String(u || '').trim().toLowerCase();
  function resolvePrice(item, row, engine, hidden) {
    const direct = parsePrice(item.price);
    if (direct > 0) return direct;
    if (item.price !== 'priced by variety') return 0;
    const prices = [];
    for (const v of item.varieties || []) {
      if (v.id && hidden.has(v.id)) continue;
      const p = parsePrice(v.price);
      if (p > 0) prices.push(p);
    }
    if (!prices.length && typeof engine.harvestFor === 'function') {
      for (const v of row.varieties || []) {
        if (v.id && hidden.has(v.id)) continue;
        if (!(v.total > 1e-9)) continue;
        const h = v.id ? engine.harvestFor(row.cropId, v.id) : engine.harvestFor(row.cropId);
        const hUnit = h && (h.micro ? 'tray' : h.unit?.value);
        if (!h || normUnit(hUnit) !== normUnit(row.unit)) continue;
        const p = harvestPrice(h);
        if (p > 0) prices.push(p);
      }
    }
    const unique = [...new Set(prices)];
    if (!unique.length) return 0;
    if (unique.length === 1) return unique[0];
    const cropH = typeof engine.harvestFor === 'function' ? engine.harvestFor(row.cropId) : null;
    const cropUnit = cropH && (cropH.micro ? 'tray' : cropH.unit?.value);
    const cropPrice = cropH && normUnit(cropUnit) === normUnit(row.unit) ? harvestPrice(cropH) : 0;
    if (cropPrice > 0 && unique.includes(cropPrice)) return cropPrice;
    return Math.min(...unique);
  }
  function customerPrice(buyer, cropId, unit) {
    const entry = buyer?.prices && Object.hasOwn(buyer.prices, cropId) ? buyer.prices[cropId] : null;
    if (!entry || typeof entry !== 'object' || normUnit(entry.unit) !== normUnit(unit)) return 0;
    return parsePrice(entry.price);
  }
  function varietyPrice(row, v, buyer, engine, cropPrice) {
    if (row.thing || customerPrice(buyer, row.cropId, row.unit) > 0) return 0;
    if (typeof engine.harvestFor !== 'function') return 0;
    const h = engine.harvestFor(row.cropId, v.id);
    const hUnit = h && (h.micro ? 'tray' : h.unit?.value);
    if (!h || normUnit(hUnit) !== normUnit(row.unit)) return 0;
    const p = harvestPrice(h);
    if (!(p > 0)) return 0;
    const rounded = Math.round(p * 100) / 100;
    return rounded > 0 && rounded !== Math.round(cropPrice * 100) / 100 ? rounded : 0;
  }
  /** told: a list that is given, for each line of the forecast, { cropId, id } of its line on the sheet, or { cropId, why } it is left off: 'price', 'unit' or 'little'. */
  function buildSheet(plan, engine, account, model = F.kept(engine, { use: 'commercial' }), setup = null, told = null) {
    if (model.use !== 'commercial') throw new Error('Only commercial harvests may be shared.');
    const customers = customersFor(plan);
    const buyer = restaurant(customers, account);
    if (!buyer) throw new Error('Check the selected restaurant.');
    // Requests are never an entitlement. Reuse Forecast for the assigned
    // share, exceptions, oversubscribed splits, customer price and list price.
    const options = { buyer, customers, demand: [], engine, prices: true, varieties: true };
    const periods = F.periods(model, 'week');
    if (setup && setup.mode !== 'live') {
      const list = selected(catalog(plan, engine, model, setup.mode), setup);
      const sheet = Snap.clean({ farm: { name: plan.settings?.farm || 'Farm', phone: Shape.phone(plan.settings?.phone) }, restaurant: { id: buyer.id, name: buyer.name },
        updated: today(), mondays: periods.map(col => col.key), crops: [] });
      sheet.planning = { mode: setup.mode, catalog: list.map(c => ({
        name: c.name.slice(0, 100), scheduled: c.scheduled, kind: c.kind, photo: c.photo,
        varieties: c.varieties.map(v => v.name.slice(0, 120))
      })) };
      return sheet;
    }
    const data = F.seasonSheet(model, options);
    const crops = [];
    const mixes = [];
    const seenIds = new Set(), promises = Promised.list(plan, engine);
    // A promised crop whose harvest is gone stays with nothing in any week: a kitchen may have asked for weeks it was told were likely, and off
    // the sheet its ask would go without a word.
    function empty(row, line) {
      const id = Promised.idOf(engine, row);
      if (seenIds.has(id) || !safeKey(id)) return;
      seenIds.add(id);
      (line.kind === 'micro' ? mixes : crops).push({ ...line, id, weekly: periods.map(() => 0), varieties: [], empty: true });
    }
    const offered = setup?.kinds || buyer.chef?.kinds || ['veg', 'micro'];
    const hidden = new Set(setup?.hidden || []);
    const permitted = setup && new Set(selected(catalog(plan, engine, model, 'live'), setup).map(c => c.id));
    for (const { items } of data.sections) {
      for (const item of items) {
        const row = item.row;
        const micro = row.group === 'micro';
        const kind = kindOf(row.group);
        if (!offered.includes(kind) || (permitted && !permitted.has(row.cropId))) continue;
        const leave = why => told?.push({ cropId: row.cropId, why });
        if (!orders(kind, row.unit)) {
          leave('unit');
          continue;
        }
        const name = nameOf(row.name);
        const restricted = (row.varieties || []).some(v => hidden.has(v.id));
        const photo = restricted ? '' : (micro ? 'm_' : '') + slug(name);
        const unit = row.unit;
        const price = resolvePrice(item, row, engine, hidden);
        if (!(price > 0)) {
          leave('price');
          continue;
        }
        const min = leastOf(unit, engine.crop?.(row.cropId), name);
        const quantity = (series, col) => F.sum(series, col.i0, col.i1);
        const weekly = periods.map(col => {
          const supply = restricted ? row.varieties.reduce((total, v) =>
            total + (hidden.has(v.id) ? 0 : quantity(v.days, col)), 0) : quantity(row.days, col);
          const share = F.buyerAmount(supply, row.cropId, options);
          const n = roundDown(share, unit);
          return n >= min ? n : 0;
        });
        if (!weekly.some(Boolean)) {
          leave('little');
          if (Promised.ofLine(promises, Promised.idOf(engine, row))) empty(row, { name, unit, price, min, photo, kind });
          continue;
        }
        const baseId = row.thing ? row.cropId + '_' + row.thing : row.cropId;
        let id = Promised.idOf(engine, row);
        if (seenIds.has(id)) id = baseId + '__' + unit;
        if (!safeKey(id)) throw new Error('A crop needs a stable identifier.');
        seenIds.add(id);
        told?.push({ cropId: row.cropId, id });
        if (micro) {
          mixes.push({ id, photo, name, weekly, price });
          continue;
        }
        const varieties = [];
        for (const v of row.varieties || []) {
          if (hidden.has(v.id) || !v.id || !v.name || !engine.variety(v.id)?.name) continue;
          const weeks = [];
          const vWeekly = periods.map((col, i) => {
            if (!weekly[i]) return 0;
            const supply = quantity(v.days, col);
            if (!(supply > 1e-9)) return 0;
            weeks.push(i);
            const share = F.buyerAmount(supply, row.cropId, options);
            return Math.max(0, Math.min(weekly[i], roundDown(share, unit)));
          });
          if (!weeks.length) continue;
          if (!safeKey(v.id)) throw new Error('A variety needs a stable identifier.');
          const label = v.name.replace(/[®™]/g, '').replace(/\s+F1\b/g, '').trim();
          const vp = varietyPrice(row, v, buyer, engine, price);
          varieties.push({
            id: v.id, name: label, photo: 'v_' + slug(label), weeks, weekly: vWeekly,
            ...(vp > 0 ? { price: vp } : {})
          });
        }
        crops.push({ id, name, unit, price, min, photo, kind, weekly, varieties });
      }
    }
    // a promised crop with no planting left, or too little for this kitchen; not one it has no share of, nor one whose planted varieties are all hidden
    const planted = new Set(model.rows.map(r => r.cropId));
    const sold = new Map((Object.keys(promises).length ? selected(catalog(plan, engine, model, 'library'), { hidden: [...hidden], kinds: offered }) : []).map(c => [c.id, c]));
    for (const key of Object.keys(plan.settings?.promised || {})) {
      const [cropId, unit, thing] = key.split('|'), c = sold.get(cropId), h = c && engine.harvestFor?.(cropId);
      if (!c || thing || !Promised.weeksOf(plan, key) || !(F.buyerAmount(1000, cropId, options) > 0) || (permitted && planted.has(cropId) && !permitted.has(cropId))) continue;
      const kind = kindOf(F.groupOf(engine.crop(cropId), unit, plan.lrfNext?.groups));
      if (!offered.includes(kind) || !orders(kind, unit)) continue;
      const price = customerPrice(buyer, cropId, unit) || (h && normUnit(h.micro ? 'tray' : h.unit?.value) === normUnit(unit) ? harvestPrice(h) : 0);
      if (price > 0) empty({ cropId, unit, thing }, { name: c.name, unit, price, min: leastOf(unit, engine.crop?.(cropId), c.name), photo: c.photo, kind });
    }
    const sheet = Snap.clean({ v: 1, farm: { name: plan.settings?.farm || 'Farm', phone: Shape.phone(plan.settings?.phone) },
      restaurant: { id: buyer.id, name: buyer.name }, updated: today(),
      mondays: periods.map(col => col.key), kinds: offered, crops, trays: { mixes } });
    if (Snap.stray(sheet).length || Snap.audit(sheet).length || sheet.crops.length !== crops.length ||
        (sheet.trays?.mixes.length || 0) !== mixes.length) throw new Error('Check the restaurant forecast.');
    return sheet;
  }

  function connect(app, send, warn) {
    let timer;
    let inFlight = null;
    let retry = 0;
    let last = '';
    const ownerService = () => {
      if (app.friendsFarm?.()) return null;
      const service = app.linkService?.();
      if (!service?.key || !service.base) return null;
      try {
        return new URL(service.base).pathname === '/' ? service : null;
      } catch (_) {
        return null;
      }
    };
    const page = () => {
      if (!ownerService()) return '';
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
      const service = base && ownerService();
      if (!service) return null;
      return { ...service, origin, stamp: base, prefix: '' };
    };
    const valid = ctx => {
      const now = current();
      return !!now && now.base === ctx.base && now.origin === ctx.origin && now.stamp === ctx.stamp && now.key === ctx.key;
    };
    async function call(ctx, method, token = '', data, inbox = false) {
      // Withdrawal depends only on the signed-in farm. Re-read the service
      // here in case the token renewed, or the dialog outlasted a save.
      if (method === 'DELETE') {
        const service = ownerService();
        if (!service || service.base !== ctx.base) throw new Error('Reconnect to the original farm.');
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
    async function publish(strict = false) {
      for (let tries = 0; tries < 3; tries++) {
        while (inFlight) {
          await inFlight;
        }
        const ctx = current();
        if (!ctx) break;
        const key = ctx.base + '|' + ctx.stamp;
        if (last === key) return true;
        clearTimeout(timer);
        inFlight = refresh(ctx).finally(() => {
          inFlight = null;
        });
        await inFlight;
        if (last === key) return true;
        if (!valid(ctx)) continue;
        break;
      }
      const ctx = current();
      const ok = !!ctx && last === ctx.base + '|' + ctx.stamp;
      if (strict === true && !ok) throw new Error('Chef links could not be updated.');
      return ok;
    }
    // Every sheet goes with the whole list of promises: the service holds back a crop's later amounts by it, on every kitchen's page. A page of an
    // older version sends none, and then the service keeps the list it has rather than show the amounts that were held back.
    const promises = () => Promised.list(app.state.plan, app.state.engine);
    async function refresh(ctx) {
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
              await call(ctx, 'PUT', link.token, { pause: true, version: link.version });
              continue;
            }
            const sheet = buildSheet(app.state.plan, app.state.engine, link.account, model, link.setup);
            await call(ctx, 'PUT', link.token, { sheet, setup: link.setup, version: link.version, promises: promises() });
          } catch (_) {
            failed = true;
          }
        }
        if (failed) throw new Error('A restaurant update is pending.');
        last = ctx.base + '|' + ctx.stamp;
        retry = 0;
        clearTimeout(timer);
      } catch (_) {
        if (!retry) warn('The kitchens’ pages are waiting for an update. Your plan is saved.');
        retry = Math.min(5, retry + 1);
      } finally {
        if (!valid(ctx)) schedule();
        else if (retry) schedule(3000 * 2 ** retry);
      }
    }
    function schedule(delay = 450) {
      clearTimeout(timer);
      if (current()) {
        timer = setTimeout(() => {
          publish();
        }, delay);
        if (timer && typeof timer.unref === 'function') timer.unref();
      }
    }
    async function ready() {
      const service = app.linkService();
      if (!current() && page() && service) await app.sync()?.run?.('change');
      const ctx = current();
      if (!ctx || ctx.base !== service?.base) throw Object.assign(new Error('Finish Cloud sync, then try again.'), { code: 'setup' });
      return ctx;
    }
    async function manage(buyer) {
      const ctx = await ready();
      await publish();
      const { links } = await call(ctx, 'GET');
      if (!valid(ctx)) throw new Error('The plan changed.');
      const model = F.kept(app.state.engine, { use: 'commercial' });
      const found = links.find(x => x.account === buyer.id && x.year === yearOf(model));
      const open = token => ({ url: address(ctx, token), withdraw: () => call(ctx, 'DELETE', token) });
      const save = async setup => {
        const now = await ready();
        if (now.base !== ctx.base || now.origin !== ctx.origin) throw new Error('The farm changed.');
        const fresh = F.kept(app.state.engine, { use: 'commercial' });
        if (fresh.year !== model.year || (setup && fresh !== model)) throw new Error('Reopen the saved season.');
        const sheet = buildSheet(app.state.plan, app.state.engine, buyer.id, fresh, setup);
        if (!sheet.crops.length && !sheet.trays?.mixes.length && !sheet.planning?.catalog.length) throw new Error('Select a crop or check shares and prices.');
        const token = found?.token || btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
          .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        await call(now, 'PUT', token, { sheet, create: !found, version: found?.version, setup, promises: promises() });
        return open(token);
      };
      if (found) return { ...open(found.token), setup: found.setup, paused: found.paused, save,
        reply: async (note, id = crypto.randomUUID()) => {
          const saved = await call(ctx, 'PUT', found.token, { note, id, version: found.version });
          // A note advances this same link. Keep the revision for the next note or sheet update.
          if (saved.version) found.version = saved.version;
          return saved;
        } };
      return { create: () => save(null), save };
    }
    // Why links cannot be read here, in the grower's words. Only the window that saves the plan is in step with the cloud,
    // so a second window must not read as a farm without kitchens.
    const waiting = () => {
      if (!ownerService()) return 'Kitchens are waiting for the farm’s cloud connection. Check Cloud sync, then try again.';
      const elsewhere = app.windowState?.();
      if (elsewhere) return 'The planner is open in another window, so this one can’t reach your kitchens. Go to that window, or close this and choose “' +
        (elsewhere === 'window' ? 'Use this window instead' : 'Reload') + '” at the top of the page.';
      return page() ? '' : 'Kitchens are waiting for the farm’s cloud connection. Check Cloud sync, then try again.';
    };
    async function inbox() {
      if (waiting()) throw Object.assign(new Error(waiting()), { code: 'setup' });
      await ready();
      await publish(true);
      const ctx = current();
      if (!ctx || last !== ctx.base + '|' + ctx.stamp) throw new Error('Reload the inbox.');
      const { batches, conversations, choices } = await call(ctx, 'GET', '', null, true);
      if (!valid(ctx) || !Array.isArray(batches)) throw new Error('Reload the inbox.');
      return { batches, conversations: conversations || [], choices: choices || [], supportsSetup: Array.isArray(conversations), valid: () => valid(ctx), signature: JSON.stringify([batches, conversations, choices]) };
    }
    /** Which kitchens have a page, whether it is paused, and what it shows: [{ account, year, paused, setup }]. Their links stay in here. */
    async function pages() {
      const { links } = await call(current(), 'GET');
      if (!Array.isArray(links)) throw new Error('Reload the links.');
      return links.map(({ account, year, paused, setup }) => ({ account, year: String(year), paused: !!paused, setup: setup || null }));
    }
    return { publish, schedule, manage, inbox, pages, waiting, catalog, selected, buildSheet, nameOf, owner: () => !!ownerService(), available: () => !!page(), eligible: buyer => !!page() && buyer && restaurant(customersFor(app.state.plan), buyer.id) };
  }
  if (node) module.exports = { buildSheet, connect, catalog, selected, nameOf };
  else {
    const links = connect(root.LRFApp, (...args) => root.fetch(...args), root.LRFUI.toast);
    root.LRFApp.on('sync', () => links.schedule());
    root.LRFChefLinks = links;
  }
})(typeof window === 'undefined' ? globalThis : window);
