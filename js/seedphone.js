/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Seed on a phone (DESIGN.md, "Seed"; #1300): the same figures and steps as on a computer, one thing at a time.
 *
 * Three pages under one head: every variety by its first sowing, what to order, and what is on the way. A variety opens as a page of its own,
 * which is the computer's card (js/seedcard.js) under the phone's head. js/seedpage.js hands over the lines and the words, js/seedorders.js the
 * orders; this file only sets them out.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, S = root.LRFSeeds.page;
  const { h, clear, add, num, day } = UI, { ui, schedule, select, cropName } = S;
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const ROWS = 40;   // rows drawn before the page is scrolled: a long library opens at once
  let page = null, host = null, room = ROWS, place = {}, was = '';
  const at = () => (ui.orders ? 'order' : ui.way ? 'way' : 'list');
  const go = to => { ui.orders = to === 'order'; ui.way = to === 'way'; ui.sel = null; schedule(); };

  // ── every variety ──
  const month = d => d.toLocaleDateString('en-US', { month: 'long', ...(d.getFullYear() === App.planYear() ? {} : { year: 'numeric' }) });
  function word(x) {
    const r = x.r, e = page.enough(r), bought = r.unit === 'plants' ? ` ${page.thingOf(r)}` : '';
    if (!e.kind) return [e.rest === 'Not planted' ? '' : e.rest, ''];
    if (r.short > 0) return [`${page.figure(r, r.short)}${bought} short`, page.isSoon(r) ? 'hot' : 'short'];
    return [e.kind === 'coming' ? 'Ordered' : 'Enough', 'ok'];
  }
  function row(x) {
    const e = page.enough(x.r), [said, kind] = word(x), under = x.v ? cropName(x.crop) : 'No variety chosen';
    return h('button.np-sp-row', { type: 'button', dataset: { line: x.key, key: `line|${x.key}`, hook: 'seed-phone-row' }, onclick: () => select(x.v ? { type: 'variety', id: x.v.id, line: x.key } : { type: 'crop', id: x.crop ? x.crop.id : '', line: x.key }) },
      page.tileOf(x), h('span.np-sp-who', h('b', x.v ? x.v.name : cropName(x.crop)), h('small', under)), h('span.np-sp-say', h('b', { dataset: { kind } }, said), x.r.first ? h('small', day(x.r.first)) : null), e.kind ? page.level(e.kind === 'none' && !e.soon ? { ...e, kind: 'bare' } : e) : null);
  }
  function list(lines) {
    const out = [], shown = lines.slice(0, room);
    let head = null;
    for (const x of shown) {
      const name = x.r.first ? month(x.r.first) : 'Not sown this season';
      if (name !== head) {
        const of = lines.filter(y => (y.r.first ? month(y.r.first) : 'Not sown this season') === name), short = of.filter(y => y.r.short > 0).length;
        out.push(h('section.np-sp-card', { 'aria-label': name }, h('header', h('h2', name), h('small', short ? `${num(short)} of ${num(of.length)} short` : plural(of.length, 'variety', 'varieties')))));
        head = name;
      }
      out.at(-1).append(row(x));
    }
    if (!lines.length) out.push(h('section.np-sp-card', h('p.np-sp-none', ui.query.trim() ? `Nothing here is called “${ui.query.trim()}”.` : 'No varieties yet. Add the first with Count seed.')));
    return out;
  }
  const finder = () => {
    const box = h('input', { type: 'search', id: 'spSearch', value: ui.query, placeholder: 'Find a variety', 'aria-label': 'Find a variety, crop, supplier or product code', autocomplete: 'off', enterkeyhint: 'search', oninput: e => { ui.query = e.target.value; room = ROWS; schedule(); } });
    return h('label.np-find', P.icon('find'), box);
  };

  /** Draw the page. use: js/seedpage.js's words and figures, { m, lines, shown, enough, level, … }. */
  function draw(use) {
    page = use;
    host = use.host;
    const { m, lines } = use, sel = ui.sel, tab = at(), now = sel ? `${sel.type}|${sel.id}` : tab;
    let body = host.querySelector('.np-sp-body');
    if (body) place[was] = body.scrollTop;
    if (was !== now && !was.includes('|') && !sel) delete place[now];
    const short = lines.filter(x => x.r.short > 0), typing = document.activeElement && document.activeElement.id === 'spSearch' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    host.dataset.at = sel ? 'one' : tab;
    if (sel) {
      const v = sel.type === 'variety' ? m.eng.variety(sel.id) : null, crop = m.eng.crop(v ? v.cropId : sel.id), from = v ? S.supplierShort(v) : '';
      body = h('div.np-sp-body', { dataset: { hook: 'seed-phone-one' } });
      add(clear(host), P.phoneHead(v ? UI.own(v.name) : cropName(crop), { note: v ? [cropName(crop), from].filter(Boolean).join(', ') : 'No variety chosen', back: () => { ui.sel = null; schedule(); } }), body);
      use.card(body, { bar: r => use.level(use.enough(r)), openOrder: () => { const x = lines.find(y => y.key === sel.line) || lines.find(y => y.v && y.v.id === sel.id); ui.orderAt = x && x.r.variety ? `v:${x.r.variety.id}|${x.r.unit}` : ''; S.openOrder(); } });
    } else {
      const sheet = root.LRFSeedOrders.phone(use), next = short.map(x => use.shortFrom(x.r)).filter(Boolean).sort((a, b) => a - b)[0];
      const tabs = [['list', 'Varieties'], ['order', h('span', 'To order', sheet.lines ? h('small', num(sheet.lines)) : null)], ['way', h('span', 'On the way', sheet.waiting ? h('small', num(sheet.waiting)) : null)]];
      const note = !short.length ? 'Enough for everything still to sow' : `${num(short.length)} short${next ? `, the first ${use.isSoon(short.find(x => +use.shortFrom(x.r) === +next).r) ? 'due' : 'sown'} ${day(next)}` : ''}`;
      body = h('div.np-sp-body', { dataset: { hook: `seed-phone-${tab}` } }, tab === 'order' ? sheet.order() : tab === 'way' ? sheet.way() : list(use.shown));
      const tools = tab === 'list' ? h('div.np-sp-tools', finder(), P.key('Count seed', () => root.LRFSeedCount.open(), { look: 'go', big: true })) : tab === 'order' ? sheet.foot() : null;
      add(clear(host), P.phoneHead('Seeds', { note, back: root.LRFParts.wordOf('seeds') === 'nursery' ? null : () => root.LRFPhoneBar.open() }), P.phoneTabs('Seeds', tabs, tab, go), tools, body);
      if (tab === 'list' && use.shown.length > room) body.addEventListener('scroll', () => { if (body.scrollTop + body.clientHeight * 2 > body.scrollHeight) { room += ROWS; schedule(); } }, { passive: true, once: false });
    }
    body.scrollTop = place[now] || 0;
    was = now;
    if (ui.orderAt && tab === 'order') { const line = body.querySelector(`[data-line="${CSS.escape(ui.orderAt)}"]`); ui.orderAt = ''; if (line) line.scrollIntoView({ block: 'center' }); }
    if (typing) { const box = host.querySelector('#spSearch'); if (box) { box.focus({ preventScroll: true }); box.setSelectionRange(...typing); } }
  }
  root.LRFSeedPhone = { draw };
})(window);
