/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Chef requests in Forecast. Only a confirmed kitchen plan enters the comparison.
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

  if (node) { module.exports = { compare, succession, preferences }; return; }
  const App = root.LRFApp, UI = root.LRFUI;
  const { h, num, day, add, clear } = UI;
  function open({ commercial, supply, plannable, review }) {
    const links = root.LRFChefLinks;
    const button = (text, action, primary) => h(primary ? 'button.btn.primary' : 'button.btn',
      { type: 'button', onclick: action, style: { minHeight: '44px' } }, text);
    const flex = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px' };
    const pair = (...children) => h('div', { style: flex }, children.map(c => typeof c === 'string' ? h('span', c) : c));
    const section = (...children) => h('section', { style: { padding: '16px 0', borderTop: '1px solid var(--line)',
      overflowWrap: 'anywhere', display: 'grid', gap: '8px' } }, ...children);
    const main = h('div');
    const status = h('p', { role: 'status' });
    const dialog = h('dialog.dialog.wide', { 'aria-label': 'Chef inbox' },
      pair(h('h2', 'Chef inbox'), pair(button('Refresh', () => load(true)), button('Done', () => dialog.close()))),
      h('details', h('summary', { style: { padding: '12px 0', cursor: 'pointer' } }, 'How to review demand'),
        h('p', 'What kitchens would use comes from the crop interview. It is a preference with no amounts, so it is not counted as demand.'),
        h('p', 'Each restaurant’s latest plan replaces its last one. Expand a crop to see who asked, which varieties and any extra amounts.'),
        h('p', 'The forecast includes commercial supply only. Saved orders count once. A lower request leaves the saved amount in place until you edit Buyer demand.'),
        h('p', 'Review succession opens an estimate for the shortage. Only you can save changes. For a new link, open A list to send, choose a restaurant and select the season.')),
      status, main);
    document.body.append(dialog);
    let reading = false, current, timer, waiting;
    const reset = () => { current = null; clear(main); };
    async function load(force, next) {
      if (!dialog.open) return;
      if (reading) {
        if (next) waiting = { next, snapshot: current };
        return;
      }
      reading = true;
      try {
        if (force) status.textContent = 'Checking the latest plans…';
        const snapshot = await links.inbox();
        if (!dialog.open) return;
        const engine = App.state.engine, plan = App.state.plan;
        const unchanged = current && current.engine === engine && current.valid() && current.signature === snapshot.signature;
        if (next && unchanged) { dialog.close(); next(); return; }
        if (!force && unchanged) return;
        const model = commercial();
        const { lines, notes, kitchens } = compare(snapshot.batches, plan, model, supply);
        const expanded = new Set([...main.querySelectorAll('details[open]')].map(el => el.dataset.line));
        clear(main);
        current = { ...snapshot, engine };
        const shortages = lines.filter(line => line.gap).length;
        status.textContent = (next ? 'Demand changed. Review the updated figures. ' : '') +
          (kitchens ? [model.year, kitchens + (kitchens === 1 ? ' kitchen' : ' kitchens'), shortages + (shortages === 1 ? ' shortage' : ' shortages')].join(' · ')
            : 'No requests for ' + model.year + ' yet. Sent plans will appear here.');
        const threads = snapshot.conversations.filter(c => String(c.year) === String(model.year));
        if (threads.length) {
          if (!kitchens) status.textContent = 'Planning notes are separate from live harvest requests.';
          add(main, h('h3', 'Notes and planning requests'));
          for (const thread of threads) {
            const last = thread.notes[thread.notes.length - 1];
            add(main, section(pair(h('b', thread.restaurant.name), button('Open conversation', () =>
              root.LRFChefSetup.open(thread.restaurant.id, true))),
              h('div', { style: { whiteSpace: 'pre-wrap' } }, (last.side === 'farm' ? 'You · ' : '') + last.text)));
          }
        }
        const answers = preferences(snapshot.choices, model.year);
        if (answers.length) {
          if (!kitchens) status.textContent = 'No amounts for ' + model.year + ' yet. Crop choices from the interview are below.';
          add(main, h('h3', { style: { margin: '20px 0 8px' } }, 'What kitchens would use'), answers.map(x => {
            const key = 'choices/' + x.kitchen;
            return section(h('details', { open: expanded.has(key), dataset: { line: key } },
              h('summary', { style: { cursor: 'pointer', padding: '12px 0' } }, h('b', x.kitchen), ' · ' +
                x.groups.map(g => g.crops.length + ' ' + g.label.toLowerCase()).join(' · ') + ' · ' + day(new Date(x.at))),
              x.groups.map(g => h('p', h('b', g.label + ' · '), g.crops.join(', ')))));
          }));
        }
        const filters = h('div');
        const cards = [];
        if (lines.length > 1) {
          const find = h('input', { type: 'search', placeholder: 'Find a crop or kitchen', 'aria-label': 'Find a crop or kitchen',
            style: { minWidth: '0', width: '100%', minHeight: '44px' } });
          const only = h('input', { type: 'checkbox' });
          const apply = () => {
            for (const { el, name, flag } of cards) el.hidden = (only.checked && !flag) || !name.includes(norm(find.value));
          };
          find.addEventListener('input', apply);
          only.addEventListener('change', apply);
          add(filters, find, h('label', { style: { ...flex, justifyContent: 'start', minHeight: '44px' } }, only, 'Only shortages and questions'));
          add(main, filters);
        }
        for (const line of lines) {
          const { row, week, requests, available, target, gap, attention, wanted, extra, priorGap } = line;
          const amount = n => num(n, 3) + ' ' + (F.unitWord(n, row.unit, row.group) || 'each');
          const proposal = succession(line, engine, plannable);
          const key = JSON.stringify([row.key, week.key]);
          const text = gap ? amount(gap) + ' short' : attention.length ? 'Review' : 'Covered';
          const details = h('details', { open: expanded.has(key), dataset: { line: key } },
            h('summary', { style: { cursor: 'pointer', padding: '12px 0' } },
              requests.length === 1 ? requests[0].buyer.name : requests.length + ' kitchens'),
            requests.map(x => section(pair(h('b', x.buyer.name), h('b', amount(x.total))),
              x.parts.map(part => pair(part.name || row.name, part.more != null ?
                (part.amount ? amount(part.amount) + ' planned · ' : '') + (part.more ? amount(part.more) + ' wanted' : 'Extra requested') :
                part.amount ? amount(part.amount) : 'Skip')),
              x.saved ? 'Already ordered · ' + amount(x.saved) : null)),
            extra ? 'Other commitments included · ' + amount(extra) : null,
            button('Review buyer demand', () => load(true, () => review(row, week.key, requests))));
          const meter = h('div', { style: { display: 'flex', height: '7px', background: 'var(--paper)', borderRadius: '4px', overflow: 'hidden' } },
            h('span', { style: { background: 'var(--good)', width: 100 * Math.min(target, available) / (Math.max(available, target) || 1) + '%' } }),
            gap ? h('span', { style: { flex: '1', background: 'var(--flag)' } }) : null);
          const el = h('div');
          cards.push({ el, flag: gap || attention.length || requests.some(x => x.parts.some(p => p.more != null)),
            name: norm([row.name, day(week.start), ...requests.flatMap(x => [x.buyer.name, ...x.parts.map(p => p.name)])].join(' ')) });
          add(main, el);
          add(el, section(
            pair(h('b', day(week.start) + ' – ' + day(week.end)), h('b', { style: { color: gap || attention.length ? 'var(--flag-deep)' : 'var(--good)' } }, text)),
            h('h3', row.name), meter,
            pair(amount(wanted) + ' requested', amount(available) + ' forecast'),
            extra ? amount(target) + ' including existing commitments' : null,
            priorGap ? 'Saved orders already account for ' + amount(priorGap) + ' of the shortage.' : null,
            attention.map(s => h('div', { style: { color: 'var(--warn)' } }, s)),
            details, proposal ? button('Review succession · ' + amount(gap), () => load(true, () => App.openAhead(proposal)), true)
              : gap ? (row.group === 'micro' ? App.feature('nursery') ? 'Check tray capacity in Nursery.' : 'Check tray capacity.' : 'Review the selling unit and crop in Successions.') : null));
        }
        if (notes.length) add(main, h('h3', 'Questions and suggestions'), notes.map(n => section(h('b', n.buyer), n.text)));
      } catch (err) {
        reset();
        status.textContent = err?.code === 'setup' ? err.message : 'Could not refresh requests. Check Cloud sync, then tap Refresh.';
      } finally {
        reading = false;
        if (waiting) {
          const action = waiting;
          waiting = null;
          if (action.snapshot === current) load(true, action.next);
        }
      }
    }
    dialog.addEventListener('close', () => { clearInterval(timer); dialog.remove(); }, { once: true });
    dialog.showModal();
    load(true);
    timer = setInterval(() => { if (!document.hidden && !main.contains(document.activeElement)) load(false); }, 30000);
  }
  root.LRFChefInbox = { open, compare };
})(typeof window === 'undefined' ? globalThis : window);

