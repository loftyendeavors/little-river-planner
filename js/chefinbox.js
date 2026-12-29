/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What the kitchens' own plans add up to. Only a confirmed kitchen plan enters the comparison.
 * The farm's saved buyer orders stay untouched, including on withdrawal. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const norm = s => String(s || '').trim().toLowerCase();
  const code = r => r.cropId + (r.thing ? '_' + r.thing : '');
  const qty = n => Math.round(n * 1000000) / 1000000;
  const excess = (n, supply) => Math.max(0, qty(n - supply));
  const dateOf = key => {
    const start = E.s2d(key), end = E.addDays(start, 6);
    return { key, start, end };
  };

  function compare(batches, plan, model, supply) {
    const buyers = (plan.customers || []).filter(x => x.name && !x.retail && x.kind !== 'retail' && x.active !== false);
    const periods = new Map(F.periods(model, 'week').map(w => [w.key, w]));
    const latest = new Map(), groups = new Map(), notes = [];
    const rows = model.rows.filter(r => ['micro', 'produce', 'flower'].includes(r.group));
    for (const entry of batches) {
      if (String(entry.year) !== String(model.year)) continue;
      const id = entry.restaurant.id;
      const old = latest.get(id);
      if (!old || old.batch.at < entry.batch.at) latest.set(id, entry);
    }
    for (const [id, entry] of latest) {
      const matches = buyers.filter(b => b.id === id);
      const buyer = matches.length === 1 && matches[0];
      const note = text => notes.push({ buyer: entry.restaurant.name, text });
      if (!buyer || !entry.current || buyers.some(b => b.id !== id && norm(b.name) === norm(buyer.name))) {
        note('Refresh the restaurant link and check the saved account before using these amounts.');
        continue;
      }
      for (const item of entry.batch.items) {
        if (item.kind === 'suggest') { note(item.text); continue; }
        const exact = rows.filter(r => code(r) === item.row && r.unit === item.unit);
        const candidates = exact.length ? exact : rows.filter(r => code(r) + '__' + r.unit === item.row && r.unit === item.unit);
        const row = candidates.length === 1 && candidates[0];
        for (const date of item.dates) {
          const period = periods.get(date);
          if (!row || !period) {
            note([date, item.name || item.row, item.variantName, item.amount + ' ' + item.unit, 'Check product or date'].filter(Boolean).join(' · '));
            continue;
          }
          const key = JSON.stringify([row.key, date]);
          if (!groups.has(key)) groups.set(key, { row, week: dateOf(date), period, asks: new Map() });
          const { asks } = groups.get(key);
          if (!asks.has(id)) asks.set(id, { buyer, parts: new Map() });
          const { parts } = asks.get(id);
          if (!parts.has(item.variant)) parts.set(item.variant, {
            id: item.variant, name: item.variantName || '', amount: 0, more: null
          });
          const selection = parts.get(item.variant);
          selection[item.kind] = item.amount;
        }
      }
    }

    const lines = [];
    for (const { row, week, asks, period } of groups.values()) {
      const available = supply(model, row, week).available;
      const orders = (plan.lrfNext?.buyerDemand || []).filter(x => x.product === row.key && x.week === week.key);
      const used = new Set(), requests = [], varieties = new Map();
      let wanted = 0, selected = 0, extra = 0;
      const attention = [];
      for (const [id, { buyer, parts }] of asks) {
        let total = 0;
        for (const part of parts.values()) {
          // "Want more?" is the total for this selection, including its original amount.
          const desired = part.id ? Math.max(part.amount, part.more || 0) : part.amount;
          selected += part.amount;
          total += desired;
          if (part.more === 0) attention.push('Ask ' + buyer.name + ' how much more they need.');
          if (part.id && desired) {
            const v = varieties.get(part.id) || { id: part.id, name: part.name, wanted: 0 };
            v.wanted += desired;
            varieties.set(part.id, v);
          }
        }
        // A whole-crop question already includes every named and mixed amount.
        total = Math.max(total, parts.get('')?.more || 0);
        wanted += total;
        const same = orders.filter(x => x.buyerId === id ||
          ((!x.buyerId || x.buyerId.startsWith('name/')) && norm(x.buyer) === norm(buyer.name)));
        const saved = same.reduce((n, x) => n + x.amount, 0);
        same.forEach(x => used.add(x));
        // A smaller request alone cannot release a previous commitment.
        extra += Math.max(0, saved - total);
        requests.push({ buyer, total, saved, parts: [...parts.values()] });
      }
      for (const order of orders) if (!used.has(order)) extra += order.amount;
      const target = qty(wanted + extra), gap = excess(target, available);
      const units = n => n + ' ' + row.unit;
      for (const v of varieties.values()) {
        const active = (row.varieties || []).map(item => ({
          id: item.id, amount: F.sum(item.days, period.i0, period.i1)
        })).filter(item => item.amount > 0);
        if (v.id === '@mix') {
          if (active.length < 2) attention.push('Check the mix. Fewer than two varieties are planned.');
          continue;
        }
        const have = F.sendShown(active.find(item => item.id === v.id)?.amount || 0, row.unit);
        if (excess(v.wanted, have)) attention.push('Review ' + (v.name || v.id) + ' · ' + units(v.wanted) + ' wanted, ' + units(have) + ' forecast.');
      }
      const previous = orders.reduce((n, x) => n + x.amount, 0);
      lines.push({ row, week, requests, wanted, selected, extra, available, gap, target, attention,
        priorGap: excess(previous, available) });
    }
    lines.sort((a, b) => Number(b.gap > 0) - Number(a.gap > 0) ||
      Number(!!b.attention.length) - Number(!!a.attention.length) || a.week.key.localeCompare(b.week.key) ||
      a.row.name.localeCompare(b.row.name));
    return { lines, notes, kitchens: latest.size };
  }

  // What a kitchen would use, from its interview. A preference only: nothing here is demand or enters the comparison.
  function preferences(choices, year) {
    const word = c => c.varieties.length ? c.name + ' (♥ ' + c.varieties.map(v => v.name).join(', ') + ')' : c.name;
    const groups = [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No thanks'], ['', 'Hearted only']];
    return choices.filter(c => String(c.year) === String(year)).map(c => ({ kitchen: c.restaurant.name, at: c.at,
      groups: groups.map(([answer, label]) => ({ label, crops: c.items.filter(x => x.answer === answer).map(word) })).filter(g => g.crops.length)
    })).sort((a, b) => a.kitchen.localeCompare(b.kitchen));
  }

  function succession(line, engine, plannable) {
    const { row, week, gap } = line;
    if (!gap || !plannable(row) || row.group === 'micro') return null;
    const crop = engine.crop(row.cropId);
    if (!crop) return null;
    if (row.thing && !engine.thingsOf(row.cropId).some(t => t.counts && t.id === row.thing && t.unit === row.unit)) return null;
    // Avoid picking an arbitrary variety when the crop's ordinary unit differs.
    if (!row.thing && engine.unitOf(crop) !== row.unit) return null;
    return { mode: 'succession', by: 'amount', cropId: row.cropId, thing: row.thing || '',
      from: week.key, to: E.d2s(week.end), want: gap };
  }

  if (node) module.exports = { compare, succession, preferences };
  else root.LRFChefInbox = { compare, succession, preferences };
})(typeof window === 'undefined' ? globalThis : window);
