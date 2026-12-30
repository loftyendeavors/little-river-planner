/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout · The caller supplies a fresh, permitted view of one open plan.
   Only the planner can open a suggested destination after the grower chooses it. */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  if (node) module.exports = factory(require('./seedlib.js'));
  else root.LRFRiver = factory(root.LRFSeedLib);
})(typeof self !== 'undefined' ? self : this, function (SL) {
  'use strict';

  const clean = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const tidy = n => +n.toFixed(6);
  const valid = (q, u) => Number.isFinite(q) && q >= 0 && q <= Number.MAX_SAFE_INTEGER &&
    (u === 'g' ? tidy(q) === q : Number.isInteger(q));
  const seedUnits = ['seeds', 'g'];
  const variety = { type: 'string', description: 'Exact variety name, optionally followed by the crop name.' };
  const varietyId = { type: 'string', description: 'Exact variety record id.' };
  const tools = [
    {
      name: 'seed_stock', version: 1,
      description: 'Check seed on hand and on order separately, with the next outstanding sowing in each unit.',
      parameters: { type: 'object', properties: { variety, varietyId }, required: [], additionalProperties: false }
    },
    {
      name: 'preview_seed_count', version: 1,
      description: 'Preview a replacement count for one usable seed lot. Never use for a delivery, addition, sowing or save.',
      parameters: {
        type: 'object',
        properties: {
          variety,
          varietyId,
          quantity: { type: 'number', minimum: 0 },
          unit: { type: 'string', enum: seedUnits },
          lot: { type: 'string', description: 'The printed lot number, when known.' }
        },
        required: ['quantity', 'unit'], additionalProperties: false
      }
    }
  ];

  const destination = {
    name: 'find_destination', version: 1,
    description: 'Find pages, forms and farm records. Offer the choices to the grower. Does not open or change anything.',
    parameters: {
      type: 'object', properties: { query: { type: 'string', maxLength: 200 } },
      required: ['query'], additionalProperties: false
    }
  };

  function validate(available, name, args) {
    const tool = available.find(t => t.name === name);
    if (!tool || !args || typeof args !== 'object' || Array.isArray(args)) return false;
    const { properties, required } = tool.parameters;
    if (!required.every(k => Object.hasOwn(args, k))) return false;
    if (name !== destination.name && !Object.hasOwn(args, 'variety') && !Object.hasOwn(args, 'varietyId')) return false;
    return Object.entries(args).every(([k, v]) => {
      if (!Object.hasOwn(properties, k)) return false;
      const p = properties[k];
      if (typeof v !== p.type || (p.enum && !p.enum.includes(v))) return false;
      if (p.type === 'number') return valid(v, args.unit);
      return v.trim().length > 0 && v.length <= 200;
    });
  }

  // The next outstanding day includes overdue work. Sum all trays or beds that share it.
  // SL.required selects the season and SL.sowing deducts any seed already drawn for each job.
  function nextDay(engine, rows, unit, onHand) {
    const days = new Map();
    for (const row of rows) {
      if (row.unit !== unit) continue;
      for (const item of row.items) {
        const job = SL.sowing(engine, item.p);
        if (!job || job.sown || job.failed) continue;
        if (!(item.amount > 0) || !Number.isFinite(job.estimate)) return { unknown: true };
        if (job.estimate <= 0) continue;
        const d = item.start;
        if (!(d instanceof Date) || !Number.isFinite(+d)) return { unknown: true };
        const day = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
        days.set(day, (days.get(day) || 0) + job.estimate);
      }
    }
    if (!days.size) return null;
    const day = [...days.keys()].sort()[0];
    const need = tidy(days.get(day));
    return { day, need, short: Math.max(0, tidy(need - onHand)) };
  }

  const reqCache = new WeakMap();
  function requiredFor(engine, today) {
    let byDay = reqCache.get(engine);
    if (!byDay) {
      byDay = new Map();
      reqCache.set(engine, byDay);
    }
    let req = byDay.get(today);
    if (!req) {
      req = SL.required(engine, { today });
      byDay.set(today, req);
    }
    return req;
  }

  function read(ctx, args, preview) {
    const { engine, inventory, today } = ctx;
    if (!engine || !Array.isArray(inventory?.lots) || !SL.realDay(today)) return { status: 'unavailable' };
    const live = engine.plan.varieties.filter(v => v.active !== false && !v.deleted && typeof v.name === 'string');
    let v = null;
    if (Object.hasOwn(args, 'varietyId')) {
      const byId = live.filter(x => x.id === args.varietyId);
      if (byId.length > 1) return { status: 'unavailable' };
      if (!byId.length) return { status: 'variety', choices: [] };
      v = byId[0];
      if (Object.hasOwn(args, 'variety')) {
        const query = clean(args.variety);
        const full = clean(v.name + ' ' + (engine.crop(v.cropId)?.name || ''));
        if (clean(v.name) !== query && full !== query) return { status: 'variety', choices: [] };
      }
    } else {
      const query = clean(args.variety);
      const full = x => clean(x.name + ' ' + (engine.crop(x.cropId)?.name || ''));
      const matches = live.filter(x => clean(x.name) === query || full(x) === query);
      if (matches.length !== 1) {
        const possible = matches.length ? matches : live.filter(x => full(x).includes(query));
        return {
          status: 'variety',
          choices: possible.slice(0, 8).map(x => ({ id: x.id, name: x.name, crop: engine.crop(x.cropId)?.name, supplier: x.supplier || '' }))
        };
      }
      v = matches[0];
    }
    if (!v.id || engine.plan.varieties.filter(x => x.id === v.id).length !== 1) return { status: 'unavailable' };
    const key = 'v:' + v.id;
    const target = { varietyId: v.id, variety: v.name };
    const lots = SL.lotsFor(inventory, key).filter(l => seedUnits.includes(l.unit));
    const ids = new Set(lots.map(l => l.id));
    const byId = inventory.lots.filter(l => l && ids.has(l.id));
    if (byId.length !== ids.size || lots.some(l => !l.id || typeof l.usable !== 'boolean' ||
        !['ordered', 'excluded', 'usable'].includes(l.life) || (l.life === 'usable' && !l.usable) ||
        l.quantity == null || String(l.quantity).trim() === '' || !valid(Number(l.quantity), l.unit))) {
      return { status: 'check_lots', ...target };
    }
    const rows = requiredFor(engine, today).rows.filter(r => r.variety?.id === v.id);
    // The library stores bulbs, cloves and seed pieces in the same bucket as seeds.
    if (rows.some(r => r.unit !== 'seeds' && SL.stockUnit(r.unit) === 'seeds')) {
      return { status: 'material', ...target };
    }
    const stock = SL.stock(inventory);
    if (!preview) {
      const summary = [];
      for (const unit of seedUnits) {
        const total = stock[key + '|' + unit];
        if (!total) continue;
        const onHand = tidy(total.onHand);
        const onOrder = tidy(total.onOrder);
        summary.push({ unit, onHand, onOrder, next: nextDay(engine, rows, unit, onHand) });
      }
      return { status: 'stock', ...target, summary };
    }
    const { unit, quantity } = args;
    const usable = lots.filter(l => l.unit === unit && l.life === 'usable' && l.usable);
    const label = l => String(l.lotNumber || '').trim();
    const options = Object.hasOwn(args, 'lot') ? usable.filter(l => clean(label(l)) === clean(args.lot)) : usable;
    if (!options.length) return { status: 'missing_lot', ...target, unit };
    if (options.length !== 1) {
      const choices = options.map(label);
      if (choices.some(n => !n) || new Set(choices.map(clean)).size !== choices.length) return { status: 'check_lots', ...target };
      return { status: 'lot', ...target, choices };
    }
    const selected = options[0];
    const before = Number(selected.quantity);
    const existing = stock[key + '|' + unit];
    const delta = tidy(quantity - before);
    const onHand = tidy(existing.onHand + delta);
    if (onHand < 0 || !valid(onHand, unit)) return { status: 'check_lots', ...target };
    return {
      status: 'preview', ...target, lot: label(selected), lotId: selected.id, unit,
      before, quantity, delta, onHand, onOrder: tidy(existing.onOrder), next: nextDay(engine, rows, unit, onHand)
    };
  }

  function create(current, find) {
    const available = find ? [destination, ...tools] : tools;
    function call(name, args, version = 1) {
      if (version !== 1 || !validate(available, name, args)) return { status: 'invalid' };
      if (name === destination.name) {
        const matches = find(args.query);
        if (!matches) return { status: 'unavailable' };
        const choices = matches.slice(0, 10).map(({ id, kind, name, detail }) => ({ id, kind, name, detail }));
        return { status: 'destinations', choices, more: matches.length > choices.length };
      }
      const ctx = current();
      if (!ctx) return { status: 'unavailable' };
      return read(ctx, args, name === 'preview_seed_count');
    }
    return { tools: () => JSON.parse(JSON.stringify(available)), call };
  }

  // A deliberately small local vocabulary for Find. Voice clients can call the same tools directly.
  function parse(input) {
    const s = input.trim().replace(/^(?:hey\s+)?scout[,:]?\s+/i, '').replace(/[?.!]$/, '').trim();
    // "How many beds do I have" is not about seed, so those words are passed on; a variety asked for by "stock" is kept whole.
    const asked = /^how (?:much|many)\s+(.+?)\s+(?:do I have|have I got)(?:\s+(?:left|on hand|in stock))?$/i.exec(s) ||
      /^how (?:much|many)\s+(.+?\s+seeds?)\s+(?:is|are)\s+(?:left|on hand|in stock)$/i.exec(s);
    let m = /^(?:stock|seed stock)\s+(.+)$/i.exec(s) ||
      (asked && !/\b(?:plants?|beds?|trays?|heads?|pounds?|lbs?|jobs?|tasks?|plantings?|rows?)$/i.test(asked[1]) ? asked : null);
    if (m) {
      return { name: 'seed_stock', args: { variety: m[1].replace(/^seeds? of\s+/i, '').replace(/\s+seeds?$/i, '') } };
    }
    m = /^(?:count|I have|I counted)\s+(\d+(?:\.\d+)?)\s*(g|grams?|seeds?)\s+(?:of\s+)?(.+)$/i.exec(s);
    if (!m) return null;
    const parts = /^(.+?)(?:\s+lot\s+(.+))?$/i.exec(m[3].replace(/\s+left$/i, ''));
    if (!parts || /\blot\b/i.test(parts[1])) return null;
    const args = { variety: parts[1], quantity: Number(m[1]), unit: /^g/i.test(m[2]) ? 'g' : 'seeds' };
    if (parts[2]) args.lot = parts[2];
    return { name: 'preview_seed_count', args };
  }

  const amount = (n, u) => String(n) + (u === 'g' ? ' g' : n === 1 ? ' seed' : ' seeds');
  function coverage(row) {
    if (!row.next) return 'No pending sowing in this unit';
    if (row.next.unknown) return 'Check the next sowing in Seed library';
    const { day, need, short } = row.next;
    return day + ' needs ' + amount(need, row.unit) + ' · ' + (short ? amount(short, row.unit) + ' short' : 'covered');
  }

  function results(reply) {
    const { status, varietyId, variety, unit } = reply;
    const row = (name, detail) => ({ name, detail, varietyId });
    if (status === 'lot') {
      return reply.choices.map(lot => ({ name: 'Lot ' + lot, detail: variety + ' · choose a lot to preview', lot }));
    }
    if (status === 'variety' && reply.choices.length) {
      return reply.choices.map(v => ({
        name: v.name, detail: [v.crop, v.supplier, 'Check variety in Seed library'].filter(Boolean).join(' · '), varietyId: v.id
      }));
    }
    if (status === 'stock' && reply.summary.length) {
      return reply.summary.map(s => row(variety + ' · ' + amount(s.onHand, s.unit) + ' on hand',
        amount(s.onOrder, s.unit) + ' ordered · ' + coverage(s)));
    }
    if (status === 'preview') {
      const label = reply.lot ? ' · Lot ' + reply.lot : '';
      return [
        row(variety + label + ' · ' + amount(reply.before, unit) + ' → ' + amount(reply.quantity, unit),
          'Preview only · ' + amount(reply.onHand, unit) + ' on hand · ' + amount(reply.onOrder, unit) + ' ordered'),
        row('Next sowing', coverage(reply))
      ];
    }
    const reason = {
      stock: 'No seed stock recorded for this variety',
      variety: 'I don’t have that variety. Check the name.',
      invalid: 'Use whole seeds or a weight in grams',
      unavailable: 'Seed inventory is unavailable',
      material: 'Check the planting material in Seed library',
      missing_lot: 'No usable lot matches that count and unit',
      check_lots: 'Check the lot records in Seed library'
    };
    return [row(reason[status] || 'Check the seed count', variety || 'Open Seeds to review')];
  }

  return { create, parse, results };
});
