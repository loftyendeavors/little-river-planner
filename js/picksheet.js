/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * What to pick on a day, on paper (#1310), as the Harvest sheet has it (LRFHarvestPage.sheetOf): a line a crop and garden in the order the gardens
 * are walked, where it stands, how much, and a line to write what came in. Where kitchens have ordered, each has a column to tick as its crate
 * is packed, and the pages after are a slip a kitchen for its crates. Two forms: what is ordered, or all that is ready.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, T = root.LRFTrays, Paper = root.LRFPaper;
  const { h, num } = UI, { box } = Paper, Page = () => root.LRFHarvestPage;
  const COLUMNS = 4;   // kitchens that have room for a column each; more of them are named under the crop
  const FAR = 400;   // days ahead the next picking is looked for
  const same = (a, b) => a.localeCompare(b), unit = (x, n) => F.unitWord(n, x.unit, x.group);
  const has = (form, iso, told) => (form === 'ordered' ? told.days.some(d => d.day === iso) && Page().sheetOf(iso, told).ordered.length > 0 : iso >= App.today() && Page().sheetOf(iso, told).ready.length > 0);

  /** Without a time asked for: today alone, or every day of delivery. The window asks next() for what lies ahead. */
  function days(form, from = App.today(), to = from) {
    const told = Page().deliveries(), out = [];
    for (let iso = from; iso <= to; iso = T.add(iso, 1)) if (has(form, iso, told)) out.push(iso);
    return out;
  }
  function next(form, after) {
    const told = Page().deliveries(), today = App.today(), start = after < today ? today : T.add(after, 1);
    if (form === 'ordered') {
      const all = told.days.map(d => d.day).filter(iso => has(form, iso, told));
      return all.find(iso => iso > after) || all[all.length - 1];
    }
    for (let iso = start, i = 0; i < FAR; iso = T.add(iso, 1), i++) if (has(form, iso, told)) return iso;
    return has(form, today, told) ? today : undefined;
  }

  // ── the list ──
  /** The varieties of a line, and which of them are picked for the last time. */
  function kinds(x) {
    const names = new Map();
    for (const p of x.plantings) names.set(p.r.c.vname || '', [...(names.get(p.r.c.vname || '') || []), p.last]);
    return [...names].filter(([name]) => name).map(([name, last]) => (last.every(Boolean) ? `${name} (last day)` : name)).join(', ') || (x.plantings.length && x.plantings.every(p => p.last) ? 'last day' : '');
  }
  const sum = list => list.reduce((n, k) => n + k.amount, 0);
  /** What one kitchen gets of a product: it may have two orders on one day. */
  const theirs = (x, name) => x.kitchens.filter(k => k.name === name);
  const notes = list => [...new Set(list.map(k => k.note).filter(Boolean))].join(', ');
  const figure = (n, x, sure = true) => [h(sure ? 'b' : 'span', num(n, 3)), ` ${unit(x, n)}`];
  function row(x, first, kitchens, columns) {
    const said = first ? kitchens.map(name => [name, theirs(x, name)]).filter(([, list]) => list.length) : [];
    const small = [kinds(x), ...said.map(([name, list]) => (columns ? notes(list) && `${notes(list)} for ${name}` : `${name} ${[num(sum(list), 3), notes(list)].filter(Boolean).join(' ')}`))].filter(Boolean);
    const amount = x.done && !(x.need > 0) ? 'Picked' : x.ask ? figure(x.need, x) : ['about ', figure(x.need, x, false)];
    return h('p.np-pr-pick', { 'data-first': first, dataset: { hook: 'pick-row', line: x.key } },
      h('span', first ? h('b', x.name) : null, small.map(words => h('small', words))), h('span', Page().where(x), x.waits ? h('small', h('b', x.waits.paper)) : null),
      h('span.np-pr-much', amount, x.have > 0 && x.need > 0 ? h('small', `${num(x.have, 3)} picked`) : null), h('span.np-pr-came', x.done && x.have > 0 ? num(x.have, 3) : null),
      columns ? kitchens.map(name => h('span.np-pr-for', first && theirs(x, name).length ? [h('b', num(sum(theirs(x, name)), 3)), box()] : null)) : box(x.done));
  }
  const head = (kitchens, columns) => h('p.np-pr-pick.np-pr-cols', h('span', 'Crop'), h('span', 'Pick from'), h('span.np-pr-much', 'Pick'), h('span', 'Picked'), columns ? kitchens.map(name => h('span.np-pr-for', name)) : h('span', 'Done'));
  const sign = parts => h('div.np-sheet-sign', parts.map(([words, wide]) => [h('span', words), h('i', { 'data-wide': !!wide })]));

  // ── a kitchen's crates ──
  function slip(iso, name, order, lines) {
    const farm = String((App.state.plan.settings || {}).farm || '').trim(), note = [...new Set(order.map(o => o.note).filter(Boolean))].join(' ');
    const date = E.s2d(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    return h('div.np-pr-slip', { dataset: { hook: 'pick-slip', kitchen: name } }, h('div', h('b', name), note ? h('span', note) : null), h('p', [date, farm && `from ${farm}`].filter(Boolean).join(', ')),
      h('div.np-pr-crate', lines.map(x => h('p', h('b', num(sum(theirs(x, name)), 3)), h('span', unit(x, sum(theirs(x, name)))), h('span', h('b', x.name), notes(theirs(x, name)) ? ` ${notes(theirs(x, name))}` : ''), box()))),
      sign([['Packed by', 1], ['Crates'], ['Received by', 1]]));
  }

  function drawDay(paper, iso, form) {
    const got = Page().sheetOf(iso), lines = got[form], byProduct = new Map();
    for (const x of lines) byProduct.set(x.product + (x.ask ? '' : '+'), [...(byProduct.get(x.product + (x.ask ? '' : '+')) || []), x]);   // a crop is named once, with every garden it is picked in
    const kitchens = [...new Set(form === 'ordered' ? lines.flatMap(x => x.kitchens.map(k => k.name)) : [])].sort(same), columns = kitchens.length > 0 && kitchens.length <= COLUMNS, cols = columns ? `72pt 50pt ${kitchens.map(() => '50pt').join(' ')}` : '96pt 50pt 32pt';
    const laid = el => {
      el.style.setProperty('--np-pr-ends', cols);
      return el;
    };
    paper.page(iso);
    paper.body.append(laid(head(kitchens, columns)));
    const under = () => [laid(head(kitchens, columns))];
    paper.lines([...byProduct.values()].flatMap(list => list.map(x => laid(row(x, x === list[0], kitchens, columns)))), { under });
    paper.add(sign([['Picked by', 1], ['Into the cooler at'], ['Notes', 1]]));
    if (!kitchens.length) return;
    paper.page(iso);
    const each = [...byProduct.values()].map(list => list[0]);
    for (const name of kitchens) paper.add(slip(iso, name, got.of.orders.filter(o => o.name === name && ['reserved', 'final'].includes(o.state)), each.filter(x => theirs(x, name).length)));
  }
  function draw(host, form, list) {
    const paper = new Paper.Paper(host, { hook: 'pick-sheet', form, name: form === 'ordered' ? 'Pick and pack' : 'Pick' });
    for (const iso of list) drawDay(paper, iso, form);
    return paper.end();
  }
  /** Without restaurants there is only what is ready. */
  const forms = () => [...(root.LRFOrders.enabled(App) ? [['ordered', 'Ordered']] : []), ['ready', 'All ready']];
  root.LRFPickSheet = { id: 'pick', page: 'pick', name: 'Pick', get forms() {
    return forms();
  }, days, next, draw, fresh: () => Page().freshOrders(),
    none: { ordered: 'Nothing is ordered', ready: 'Nothing is ready to pick' } };
})(window);
