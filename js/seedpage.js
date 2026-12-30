/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Seed (DESIGN.md, "Seed"; #1300): every variety with what the plan still sows of it, whether there is enough, and what to buy.
 *
 * js/seeds.js works out the figures and takes every step; this file draws the page from them: its head, the list or the photos, and the
 * sheet beside the list, whose card is js/seedcard.js. A line is one thing bought: a variety's seed, the plugs of a variety that is bought in
 * as well as sown, or a crop planted with no variety chosen. Each stands by its own day, so what is needed first is at the top.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, SL = root.LRFSeedLib, T = root.LRFThumbs, P = root.LRFParts, S = root.LRFSeeds.page;
  const { $, h, clear, add, num, day, toast } = UI, { ui, select, schedule, cropName } = S;
  const PHONE = root.matchMedia('(max-width: 700px)'), LESS = root.matchMedia('(max-width: 1399px)'), WIDE = root.matchMedia('(min-width: 2400px)'), STILL = root.matchMedia('(prefers-reduced-motion: reduce)');
  const SOON = 14;   // days: an order takes a week or two to come, so a shortage this near its sowing is said in orange
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const longDay = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const figure = (r, x) => (r.unit === 'g' ? `${num(x, 1)} g` : num(x));
  const thingOf = r => (r.unit === 'g' ? 'g' : SL.UNIT_WORD[r.unit] || r.unit);
  const seedUnit = r => r.unit === 'seeds' || r.unit === 'g';

  // ── what there is to list ──
  let m = null, lines = [];
  function linesOf() {
    const out = [];
    for (const v of m.live) {
      const r = m.byV.get(v.id), crop = m.eng.crop(v.cropId);
      out.push({ key: `v:${v.id}`, v, crop, r, main: true });
      for (const a of r.alt || []) out.push({ key: a.key, v, crop, r: a });
    }
    for (const rows of m.byCrop.values()) for (const r of rows) if (r.toSow > 0 || r.onOrder > 0) out.push({ key: `n:${r.key}`, v: null, crop: r.crop, r });
    return out;
  }
  const FILTERS = [['all', 'All', () => true], ['planted', 'Planted', x => (x.main ? m.used.has(x.v.id) : x.r.plantings > 0)], ['tosow', 'To sow', x => x.r.toSow > 0], ['short', 'Short', x => x.r.short > 0],
    ['ordered', 'On order', x => x.r.onOrder > 0], ['open', 'Check', x => !!x.main && S.noStart(x.v)]];
  const passes = (x, id) => FILTERS.find(f => f[0] === id)[2](x);
  const kindOf = crop => root.LRFForecast.groupOf(crop, crop && crop.unit, (m.plan.lrfNext || {}).groups);
  const inKind = x => !ui.kind || kindOf(x.crop) === ui.kind;
  const textOf = x => (x.v ? `${x.v.name} ${cropName(x.crop)} ${x.v.supplier || x.v.source || ''} ${x.v.sku || ''}` : cropName(x.crop)).toLowerCase();
  const found = x => textOf(x).includes(ui.query.trim().toLowerCase());
  const nameOf = x => (x.v ? x.v.name : 'No variety chosen');
  /** Seed counted under Check: lots that no line can count are put right there as well. */
  const strays = () => (ui.filter === 'open' && !ui.query.trim() ? m.unlisted.length : 0);
  const countOf = id => lines.filter(x => inKind(x) && passes(x, id)).length + (id === 'open' ? m.unlisted.length : 0);

  const NONE = Symbol('none');   // what has no figure for a heading stands last, whichever way the list runs
  const SORTS = {
    first: x => (x.r.first ? +x.r.first : NONE), name: x => nameOf(x), enough: x => (x.r.toSow > 0 ? (x.r.onHand + x.r.onOrder) / x.r.toSow : NONE),
    supplier: x => supplierOf(x) || NONE, days: x => (x.v && (x.v.catalogDtm || x.v.dtm)) || NONE, plantings: x => -usesOf(x) || NONE
  };
  const supplierOf = x => (!x.v ? '' : x.main ? S.supplierShort(x.v) : SL.boughtFrom(x.r));
  const usesOf = x => (x.main ? m.used.get(x.v.id) || 0 : x.r.plantings);
  const byName = (a, b) => cropName(a.crop).localeCompare(cropName(b.crop)) || !a.v - !b.v || nameOf(a).localeCompare(nameOf(b)) || !!b.main - !!a.main;
  function sorted(list, by = ui.sort, down = ui.down) {
    const turn = down ? -1 : 1, value = SORTS[by];
    if (!value) return list.sort((a, b) => cropName(a.crop).localeCompare(cropName(b.crop)) * turn || byName(a, b));
    return list.map(x => [x, value(x)]).sort(([a, x], [b, y]) => (x === NONE || y === NONE ? (x === NONE) - (y === NONE) : (typeof x === 'string' ? x.localeCompare(y) : x - y) * turn) || byName(a, b)).map(([x]) => x);
  }
  const shown = () => sorted(lines.filter(x => inKind(x) && passes(x, ui.filter) && found(x)));

  // ── is there enough, and what to buy: said in the list and on the card in the same words ──
  const today = () => E.s2d(App.today());
  const near = d => E.dayDiff(d, today()) <= SOON;
  /** The first day there is not seed for: what is on hand and coming can cover the sowings before it. */
  function shortFrom(r) {
    if (!(r.short > 0) || !(r.onHand > 0 || r.onOrder > 0)) return r.first;
    const d = root.LRFSeedCard.dayList([r]).find(x => !x.done && x.short);
    return d && d.date;
  }
  const isSoon = r => { const d = shortFrom(r); return !!d && near(d); };
  const toDo = r => (seedUnit(r) ? 'to sow' : 'to buy');
  /** { kind, hand, order, lead, rest, brief }: the two parts of the bar, 0 to 1, and its words. kind: 'enough', 'coming', 'short', 'none', or '' where nothing is left to sow. */
  function enough(r) {
    const need = r.toSow, kept = r.onHand > 0 ? `${figure(r, r.onHand)} on hand` : r.onOrder > 0 ? `${figure(r, r.onOrder)} ordered` : '';
    if (!(need > 0)) return { kind: '', rest: kept || (r.plantings > 0 ? 'Nothing left to sow' : 'Not planted') };
    const hand = Math.min(1, r.onHand / need), order = Math.min(1 - hand, r.onOrder / need), soon = isSoon(r);
    const have = r.onOrder > 0 ? (r.onHand > 0 ? `${figure(r, r.onHand)} and ${figure(r, r.onOrder)} ordered` : `${figure(r, r.onOrder)} ordered`) : figure(r, r.onHand), rest = `${have} for ${figure(r, need)}`;
    if (!(r.short > 0)) return order > 0 ? { kind: 'coming', hand, order, lead: 'Enough once it comes,', rest, brief: 'Coming' } : { kind: 'enough', hand, order, lead: 'Enough', rest, brief: 'Enough' };
    if (r.onHand > 0 || r.onOrder > 0) return { kind: 'short', soon, hand, order, lead: `${figure(r, r.short)} short`, rest, brief: `${figure(r, r.short)} short` };
    return { kind: 'none', soon, hand: 0, order: 0, lead: 'None on hand', rest: `${figure(r, need)} ${toDo(r)}`, brief: 'None' };
  }
  function level(at) {
    const width = x => ({ style: { width: `${Math.round(x * 1000) / 10}%` } });
    return h('div.np-level.np-sd-level', { 'aria-hidden': 'true', dataset: { kind: at.kind, ...(at.soon ? { soon: '1' } : {}) } }, at.hand > 0 ? h('i', width(at.hand)) : null, at.order > 0 ? h('i.order', width(at.order)) : null);
  }
  const bareSize = text => String(text).replace(/^packet of /, '').replace(/ seeds$/, '');
  /** What covers a shortage as { n, size } pairs: "1 of 50, 1 of 15" is a packet of 50 and one of 15. */
  function sizesOf(c, r) {
    if (c.how === 'sizes') return c.items.map(i => ({ n: i.n, size: bareSize(i.pack.text) }));
    if (c.how === 'packet') return [{ n: Math.round(c.total / r.variety.seedsPerPacket), size: num(r.variety.seedsPerPacket) }];
    return c.how === 'lots' ? [{ n: Math.round(c.total / c.lot), size: num(c.lot), lot: true }] : [];
  }
  /** The Buy column. '' stands for nothing to buy. */
  function buyWords(r) {
    const c = r.cover;
    if (!(r.short > 0)) return r.toSow > r.onHand && r.onOrder > 0 ? 'Ordered' : '';
    if (!c) return seedUnit(r) ? 'Enter a packet' : `${figure(r, r.short)} ${thingOf(r)}`;
    if (c.how === 'unsized') return '1 packet, size not given';
    if (c.how === 'weight') return c.text;
    const L = sizesOf(c, r);
    return L.length === 1 ? `${plural(L[0].n, L[0].lot ? 'lot' : 'packet')} of ${L[0].size}` : L.map(x => `${num(x.n)} of ${x.size}`).join(', ');
  }
  /** The same on the card, as a sentence: "Buy a packet of 50 and one of 15". '' where nothing says what it is sold in. */
  function buySaid(r) {
    const c = r.cover;
    if (!c) return seedUnit(r) ? '' : `Buy ${figure(r, r.short)} ${thingOf(r)}`;
    if (c.how === 'unsized') return 'Buy a packet, its size not given';
    if (c.how === 'weight') return `Buy ${c.text}`;
    const said = sizesOf(c, r).map((x, i) => `${x.n === 1 ? (i ? 'one' : x.lot ? 'a lot' : 'a packet') : i ? num(x.n) : plural(x.n, x.lot ? 'lot' : 'packet')} of ${x.size}`);
    return `Buy ${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]}`;
  }

  // ── the head, and the line of choices under it ──
  /** A key with what the checks and the keyboard's place go by. */
  function key(words, press, look, { id, ...data } = {}) {
    const el = P.key(words, press, look);
    if (id) el.id = id;
    Object.assign(el.dataset, data);
    return el;
  }
  const shut = () => { ui.menu = ''; schedule(); };
  function menu(name, opener, what, rows) {
    opener.setAttribute('aria-expanded', String(ui.menu === name));
    return h('div.np-sd-pop', opener, ui.menu === name ? h('div.np-pop', { role: 'group', 'aria-label': what }, rows()) : null);
  }
  const choice = (id, name, note, press, hook) => h('button', { type: 'button', id, dataset: { key: id || hook, ...(hook ? { hook } : {}) }, onclick: () => { shut(); press(); } }, h('b', name), note ? h('small', note) : null);
  function goTo(id) {
    if (id === 'seeds') return;
    root.LRFCropView.goTo(id);
    App.setView('assume');
  }
  let notes = [];   // how the seed counts are made, for "?": written as the page is drawn, read when "?" opens
  function help() {
    const lead = () => `Press a variety to see it whole: what to buy, its packets, and each day it is sown. ↑ and ↓ move between varieties, and Enter goes into the one that is open. ${S.serviceReady() ? 'Links are read for you: paste a product page’s address.' : 'Links are read through Cloud sync once this device is connected. Where a link cannot be read, the page’s text can be copied in instead.'}`;
    return UI.help(lead, null, () => notes, { hook: 'seeds-help', card: { hook: 'seeds-help-card' }, label: 'How this page counts' });
  }
  const kinds = () => {
    const has = new Set(lines.map(x => kindOf(x.crop)));
    return has.size > 1 ? root.LRFForecast.GROUPS.filter(([g]) => has.has(g)) : [];
  };
  const kindKeys = () => kinds().map(([g, words]) => key(words, () => { ui.kind = ui.kind === g ? '' : g; schedule(); }, { look: 'white', on: ui.kind === g }, { hook: 'seeds-kind', kind: g, key: `kind|${g}` }));
  const photoKey = () => key('Photos', () => { ui.tab = ui.tab === 'gallery' ? 'list' : 'gallery'; schedule(); }, { look: 'white', on: ui.tab === 'gallery' }, { sdTab: 'gallery', key: 'photos' });
  function moreRows() {
    const ids = groups(shown()).map(g => g.id), folded = ids.length > 0 && ids.every(id => ui.closed.has(id));
    return [LESS.matches ? h('div.np-sd-keys', kindKeys(), photoKey()) : null,
      ui.sort === 'crop' && ui.tab === 'list' && ids.length > 1 ? choice('sdFold', folded ? 'Open every crop' : 'Fold every crop', '', () => { if (folded) ui.closed.clear(); else ids.forEach(id => ui.closed.add(id)); }, 'seeds-fold') : null,
      choice(null, 'Download what is needed', 'Every variety with its amounts and sizes (.csv)', S.download, 'seeds-download'),
      h('div.np-sd-about', 'How this page works', help())];
  }
  /** The head while Orders stands in the list's place: how the sheet leaves the planner, and the way back. */
  function drawOrdersHead(host, short) {
    const back = key('Seed library', () => leaveOrders(), { icon: 'left', look: 'white' }, { hook: 'orders-back', key: 'orders-back' });
    const head = P.head('Orders', { tabs: TABS(), view: 'seeds', open: id => (id === 'seeds' ? leaveOrders() : goTo(id)), keys: [...root.LRFSeedOrders.keys(key), back] });
    head.querySelector('h1').id = 'sdTitle';
    head.querySelector('nav').after(h('p.np-sd-figs', { id: 'sdFigs' }, h('span', short.length ? [h('b', num(short.length)), ' short of seed or plants'] : 'Enough seed for everything still to sow')));
    add(clear(host), head);
  }
  function leaveOrders() {
    S.shutOrders();
    schedule();
    requestAnimationFrame(() => requestAnimationFrame(() => { const el = $('sdOrder'); if (el) el.focus({ preventScroll: true }); }));
  }
  const TABS = () => P.pagesOf('assume').flatMap(t => (t[0] === 'assume' ? [t, ['one', 'Crop figures']] : [t]));
  function drawHead(host) {
    const any = lines.length > 0, short = lines.filter(x => x.r.short > 0), from = new Map(short.map(x => [x, shortFrom(x.r)])), next = [...from.values()].filter(Boolean).sort((a, b) => a - b)[0], first = next ? short.filter(x => +from.get(x) === +next) : [], n = first.length;
    if (ui.orders) { drawOrdersHead(host, short); return; }
    const adding = menu('add', key('Add', () => { ui.menu = ui.menu === 'add' ? '' : 'add'; schedule(); }, { icon: 'plus', look: 'white' }, { hook: 'seeds-add', key: 'add' }), 'What to add', () => [
      choice('sdAddLot', 'A packet', 'Of a variety you have, or a new one', () => requestAnimationFrame(() => S.showQuick(true))), choice('sdAddLink', 'A variety, from its page', 'Paste the supplier’s link', () => S.openImporter()),
      choice('sdAddHand', 'A variety, by hand', 'Name, crop and days', () => S.openVariety(null)), choice('sdAddCrop', 'A crop', 'With figures of its own', () => root.LRFCropView.add(''))]);
    const head = P.head('Crops', { tabs: TABS(), view: 'seeds', open: goTo, keys: [adding, any ? key('Orders', S.openOrder, { look: 'white' }, { id: 'sdOrder', key: 'orders' }) : null,
      any ? key('Count seed', () => root.LRFSeedCount.open(), { look: ui.sel && !ui.sel.auto ? 'white' : 'go' }, { id: 'sdCount', hook: 'count-seed', key: 'count' }) : null,
      menu('more', key('', () => { ui.menu = ui.menu === 'more' ? '' : 'more'; schedule(); }, { icon: 'more', look: 'white', label: 'More of Seed library' }, { hook: 'seeds-more', key: 'more' }), 'More of Seed library', moreRows)] });
    head.querySelector('h1').id = 'sdTitle';
    if (any) {
      const late = next && next < today(), verb = next && first.every(x => !seedUnit(x.r)) ? (late ? 'were due out' : 'go out') : late ? 'were due' : 'sown';
      head.querySelector('nav').after(h('p.np-sd-figs', { id: 'sdFigs' }, short.length ? [h('span', h('b', num(short.length)), ' short of seed or plants'), n ? h('span', ', ', h('b', num(n)), ` of them ${verb} ${longDay(next)}`) : null] : h('span', 'Enough seed for everything still to sow')));
    }
    add(clear(host), head);
  }
  function drawChoices() {
    const any = lines.length > 0 && !ui.orders;
    $('sdBar').hidden = !any;
    if (!any) return;
    const seg = P.segment('Which varieties', FILTERS.map(([id, words]) => [id, [words, h('small', num(countOf(id)))]]), ui.filter, id => { ui.filter = id; schedule(); });
    [...seg.children].forEach((b, i) => Object.assign(b.dataset, { filter: FILTERS[i][0], key: `filter|${FILTERS[i][0]}` }));
    add(clear($('sdFilters')), seg);
    add(clear($('sdKinds')), LESS.matches ? null : [kindKeys(), photoKey()]);
  }

  // ── the list ──
  // Lines are kept from one drawing to the next. One is built again only when what it shows has changed (its variety's record, what the plan
  // needs of it, its lots, its picture), so a change to one variety draws one line, and pictures are not loaded twice.
  const kept = new Map(), tally = { built: 0, kept: 0, moved: 0, builtEver: 0 };
  function settle(body, wanted) {
    let at = body.firstChild;
    for (const node of wanted) { if (node === at) at = at.nextSibling; else { body.insertBefore(node, at); tally.moved++; } }
    while (at) { const next = at.nextSibling; at.remove(); at = next; }
  }
  const pictureOf = id => { const uri = T.remoteOf(id) ? '' : T.pic(id); return uri ? uri.length + uri.slice(-12) : T.remoteOf(id); };
  const signs = x => { const r = x.r; return [x.key, x.crop && cropName(x.crop), x.crop && m.eng.cropColor(x.crop), x.v ? pictureOf(x.v.id) : T.forCrop(x.crop ? x.crop.id : '').length, usesOf(x), r.unit, r.toSow, r.onHand, r.onOrder, r.short, r.first ? +r.first : 0, r.plantings, buyWords(r), isSoon(r), (r.odd || []).length]; };
  const tileOf = x => P.tile({ ...(x.v ? { varietyId: x.v.id } : { cropId: x.crop ? x.crop.id : '', cls: 'faint' }), color: x.crop ? m.eng.cropColor(x.crop) : 'var(--np-line)', label: x.v ? x.v.name : cropName(x.crop) });
  const open = (x, keepFocus) => select(x.v ? { type: 'variety', id: x.v.id, line: x.key } : { type: 'crop', id: x.crop ? x.crop.id : '', line: x.key }, keepFocus);
  const marks = x => ({ line: x.key, ...(x.main ? { variety: x.v.id } : x.v ? { altFor: x.v.id, unit: x.r.unit, hook: 'seeds-alt-row' } : { need: x.r.key }) });
  const isOn = x => !!ui.sel && (ui.sel.line ? ui.sel.line === x.key : ui.sel.type === 'variety' ? !!x.main && x.v.id === ui.sel.id : !x.v && x.crop && x.crop.id === ui.sel.id);

  const underName = (x, grouped) => {
    const word = x.v && !x.main ? (x.r.unit === 'plants' ? 'bought in as plants' : `counted in ${thingOf(x.r)}`) : '', crop = grouped ? '' : cropName(x.crop), said = [crop, word].filter(Boolean).join(', ');
    return said.charAt(0).toUpperCase() + said.slice(1);
  };
  const strayWord = x => { const n = (x.r.odd || []).length; return n ? h('span.np-sd-hot', `${plural(n, 'lot')} not counted`) : null; };
  function daysCell(x) {
    const v = x.v, from = v && v.catalogMaturityBasis;
    if (!x.main || !S.daysText(v)) return null;
    if (ui.filter === 'open' && S.noStart(v)) {
      return [h('b', S.daysText(v)), h('select', { 'aria-label': `${v.name}: days counted from`, name: 'from', dataset: { key: `from|${v.id}` }, onchange: e => S.setStart(v, e.target.value) }, h('option', { value: 'unspecified', selected: true }, 'from: not said'),
        ['seed', 'direct', 'transplant'].map(id => h('option', { value: id }, `from ${S.BASIS_TEXT[id]}`)))];
    }
    return [h('b', S.daysText(v)), from && from !== 'unspecified' ? h('small', `from ${S.BASIS_TEXT[from]}`) : null];
  }
  const cell = (cls, ...body) => h(`div.np-sd-c.${cls}`, { role: 'cell' }, body);
  function lineOf(x, tight, grouped) {
    const r = x.r, at = enough(r), buy = buyWords(r), late = r.first && r.short > 0 && r.first < today();
    const words = tight ? h('small', at.kind === '' ? at.rest : at.kind === 'enough' || at.kind === 'coming' ? h('b', at.brief) : h(at.soon ? 'b.np-sd-hot' : 'b', at.brief)) : h('small', at.lead ? [h(at.soon ? 'b.np-sd-hot' : 'b', at.lead), ' '] : null, at.rest);
    const name = h('button.np-sd-name', { type: 'button', dataset: { key: `line|${x.key}` }, onkeydown: e => step(e, x) }, nameOf(x));
    const about = tight ? [r.first ? day(r.first) : '', r.toSow > 0 ? `${figure(r, r.toSow)} ${toDo(r)}` : ''].filter(Boolean).join(', ') || underName(x) : underName(x, grouped);
    const el = h('div.np-sd-r', { role: 'row', dataset: marks(x), onclick: e => { if (!e.target.closest('a, select, input') && !(e.target.closest('button') && !e.target.closest('.np-sd-name'))) open(x, e.target.closest('.np-sd-name') === name && e.detail === 0); } },
      h('div.np-sd-c.c-pic', { role: 'presentation' }, tileOf(x)), cell('c-name', name, h('small', about, about && strayWord(x) ? ', ' : '', strayWord(x))));
    if (!tight) {
      add(el, cell('c-first', r.first ? [day(r.first), late ? h('small.np-sd-hot', 'late') : null] : null));
    }
    add(el, cell('c-enough', at.kind ? level(at) : null, words));
    if (tight) return el;
    add(el, cell('c-buy', buy ? h(r.short > 0 ? 'b' : 'span', buy) : '–'), cell('c-sup', supplierOf(x) || (x.main && x.v.source === 'Farm entry' ? 'By hand' : '')), cell('c-days', daysCell(x)), cell('c-uses', usesOf(x) ? num(usesOf(x)) : ''),
      h('div.np-sd-c.c-go', { role: 'presentation' }, P.icon('right')));
    return el;
  }
  /** Up and down go to the line above or below and open it; Enter on the line that is open goes into its card. */
  function step(e, x) {
    if (e.key === 'Enter' && isOn(x)) {
      const first = $('sdPanel').querySelector('.np-sd-in button, .np-sd-in input, .np-sd-in select');
      if (first) { e.preventDefault(); first.focus(); }
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const rows = [...$('sdBody').querySelectorAll('.np-sd-r[data-line]')], at = rows.indexOf(e.currentTarget.closest('.np-sd-r')), next = rows[at + (e.key === 'ArrowDown' ? 1 : -1)], to = next && lines.find(y => y.key === next.dataset.line);
    if (to) open(to, true);
  }
  function groups(list) {
    const by = new Map();
    for (const x of list) { const id = x.crop ? x.crop.id : ''; if (!by.has(id)) by.set(id, { id, crop: x.crop, list: [] }); by.get(id).list.push(x); }
    return [...by.values()];
  }
  /** How a crop gets into the ground, as the grower would say it. */
  function howPlanted(c) {
    if (c.micro) return 'live trays';
    return { bulb: 'from bulbs', clove: 'from cloves', piece: 'from seed pieces', plant: 'bought-in plants' }[c.plantingMaterial || c.material] || (c.method === 'TP' ? 'transplanted' : 'direct sown');
  }
  function groupLine(g, tight) {
    const closed = ui.closed.has(g.id), seeds = g.list.reduce((n, x) => n + (x.r.unit === 'seeds' ? x.r.toSow : 0), 0), c = g.crop, n = new Set(g.list.filter(x => x.v).map(x => x.v.id)).size;
    const said = [n ? plural(n, 'variety', 'varieties') : '', g.list.some(x => !x.v) ? 'some with no variety' : '', c && !tight ? howPlanted(c) : '', seeds && !tight ? `${num(seeds)} seeds to sow` : ''].filter(Boolean).join(', ');
    return h('div.np-sd-dv', { role: 'row', dataset: { crop: g.id, hook: 'seeds-crop-head' } }, h('div', { role: 'cell' },
      h('button', { type: 'button', 'aria-expanded': String(!closed), dataset: { hook: 'seeds-crop-fold', key: `fold|${g.id}` }, onclick: () => { if (closed) ui.closed.delete(g.id); else ui.closed.add(g.id); schedule(); } }, P.icon(closed ? 'right' : 'down'), h('b', c ? c.name : 'A crop no longer in the library'), h('small', said)),
      c && !tight ? [key('Its figures', () => S.toStart(c.id), { look: 'quiet' }, { hook: 'seeds-edit-crop' }), key('Add a variety', () => S.openVariety(null, c.id), { look: 'quiet' }, { hook: 'seeds-add-variety' })] : null));
  }
  const heading = (id, words) => {
    const on = ui.sort === id;
    return h('button', { type: 'button', 'aria-pressed': String(on), dataset: { sort: id, key: `sort|${id}` }, onclick: () => { ui.down = on && !ui.down; ui.sort = id; schedule(); } }, words, on ? P.icon(ui.down ? 'up' : 'down') : null);
  };
  function headings(tight) {
    const col = (cls, ids, ...body) => h(`div.np-sd-c.${cls}`, { role: 'columnheader', 'aria-sort': ids.includes(ui.sort) ? (ui.down ? 'descending' : 'ascending') : null }, body);
    if (tight) return h('div.np-sd-r.np-sd-hd', { role: 'row' }, col('c-name', ['name'], heading('name', 'Variety')), col('c-enough', ['first'], heading('first', 'First sowing')));
    return h('div.np-sd-r.np-sd-hd', { role: 'row' }, h('div.np-sd-c.c-pic', { role: 'presentation' }), col('c-name', ['name', 'crop'], heading('name', 'Variety'), heading('crop', 'Crop')), col('c-first', ['first'], heading('first', 'First sowing')), col('c-enough', ['enough'], heading('enough', 'Is there enough?')),
      col('c-buy', [], 'Buy'), col('c-sup', ['supplier'], heading('supplier', 'Supplier')), col('c-days', ['days'], heading('days', 'Days')), col('c-uses', ['plantings'], heading('plantings', 'Plantings')), h('div.np-sd-c.c-go', { role: 'presentation' }));
  }
  function photoOf(x) {
    const at = enough(x.r);
    return h('button.np-sd-photo', { type: 'button', dataset: { ...marks(x), key: `line|${x.key}` }, onclick: () => open(x, true) }, T.el({ ...(x.v ? { varietyId: x.v.id } : { cropId: x.crop ? x.crop.id : '' }), color: x.crop ? m.eng.cropColor(x.crop) : 'var(--np-line)', label: x.v ? x.v.name : cropName(x.crop), cls: 'fill' }),
      h('b', nameOf(x)), h('small', underName(x)), at.kind ? [level(at), h('small', h(at.soon ? 'b.np-sd-hot' : 'b', at.brief), at.kind === 'none' ? `, ${at.rest}` : '')] : h('small', at.rest));
  }
  /** Nothing to list: why, in one sentence, and the one key that helps. */
  function nothing() {
    const q = ui.query.trim(), all = () => { showAll(); schedule(); };
    const [words, press, name] = !lines.length ? [App.isSample() ? 'The sample plan has no varieties. Load your own plan, or add one.' : 'No varieties yet. Each one you grow is listed here, with its seed.', () => S.openImporter(), 'Add one from its page']
      : q ? [`No variety matches “${q}”.`, all, 'Show every variety'] : ui.filter === 'short' ? ['Nothing is short: there is enough seed for everything still to sow.', all, 'Show every variety'] : ui.filter === 'ordered' ? ['Nothing is on order.', all, 'Show every variety']
        : ui.filter === 'open' ? ['Nothing to check: every variety says where its days are counted from.', all, 'Show every variety'] : ['No variety fits what is chosen above.', all, 'Show every variety'];
    return h('div.np-sd-none', h('p', words), key(name, press, { look: lines.length ? undefined : 'go' }, { hook: 'seeds-none' }));
  }
  /** The line over the list that a choice brings with it: orders that can be marked as here, or seed that no line counts. */
  function drawTop(host) {
    const n = Object.values(m.stock).filter(x => x.onOrder > 0).length;
    clear(host);
    if (ui.filter === 'ordered' && n) add(host, h('p', h('b', plural((App.inventoryNow().lots || []).filter(l => l && l.deleted !== true && SL.lifeOf(l) === 'ordered').length, 'packet')), ' on order'), key('All of it came', S.receiveAll, {}, { id: 'sdReceiveAll', key: 'came' }));
    else if (strays()) add(host, h('p', h('b.np-sd-hot', plural(strays(), 'lot')), ' that no line here can count'), key('Put right', () => select({ type: 'unlisted' }), {}, { hook: 'seeds-unlisted', key: 'unlisted' }));
    host.hidden = !host.firstChild;
  }
  function drawList(list) {
    const tight = PHONE.matches || (!!ui.sel && !WIDE.matches), photos = ui.tab === 'gallery', grouped = ui.sort === 'crop' && !photos, body = $('sdBody'), seen = new Set(), wanted = [];
    $('sdScroll').dataset.form = photos ? 'photos' : tight ? 'tight' : 'open';
    drawTop($('sdTop'));
    add(clear($('sdHeadings')), photos || !list.length ? null : headings(tight));
    tally.built = tally.kept = tally.moved = 0;
    const keep = (id, sign, v, build) => {
      const was = kept.get(id), now = JSON.stringify(sign);
      seen.add(id);
      if (was && was.sign === now && was.v === v) { tally.kept++; return was.node; }
      const node = build();
      kept.set(id, { sign: now, v, node });
      tally.built++;
      tally.builtEver++;
      return node;
    };
    const put = x => wanted.push(keep((photos ? 'p|' : '') + x.key, [tight, grouped, ui.filter === 'open', ...signs(x)], x.v, () => (photos ? photoOf(x) : lineOf(x, tight, grouped))));
    if (grouped) {
      for (const g of groups(list)) {
        wanted.push(keep(`c|${g.id}`, [tight, ui.closed.has(g.id), g.crop && g.crop.name, g.crop && howPlanted(g.crop), g.list.map(x => [x.key, x.r.toSow])], g.crop, () => groupLine(g, tight)));
        if (!ui.closed.has(g.id)) g.list.forEach(put);
      }
    } else list.forEach(put);
    if (!wanted.length && !strays()) wanted.push(nothing());
    settle(body, wanted);
    for (const id of [...kept.keys()]) if (!seen.has(id)) kept.delete(id);
    for (const x of list) {
      const was = kept.get((photos ? 'p|' : '') + x.key), on = isOn(x);
      if (!was || !seen.has((photos ? 'p|' : '') + x.key)) continue;
      was.node.toggleAttribute('data-on', on);
      if (on) (photos ? was.node : was.node.querySelector('.np-sd-name')).setAttribute('aria-current', 'true');
      else (photos ? was.node : was.node.querySelector('.np-sd-name')).removeAttribute('aria-current');
    }
    drawFoot($('sdFoot'));
  }
  /** What the counts leave out of this plan, quietly under the last line; how they are made is behind "?". */
  function drawFoot(host) {
    const need = m.need, sown = need.rows.reduce((n, r) => n + (r.plantings - r.waiting - r.established - (r.earlier || 0)), 0), bare = m.live.filter(v => !v.supplier && !v.url && !v.catalogDtm).length;
    const seeds = need.rows.reduce((n, r) => n + (r.unit === 'seeds' ? r.toSow : 0), 0), plants = lines.reduce((n, x) => n + (x.r.unit === 'plants' ? x.r.short : 0), 0);
    notes = [['This season', `${num(seeds)} seeds are still to sow${plants ? `, and ${plural(plants, 'plant')} to buy` : ''}.`],
      ['Seed counts', `Allow for ${need.settings.germ}% germination${need.settings.buffer ? ` and ${need.settings.buffer}% extra plugs on transplants` : ''}. Transplants are sown in whole rows of their tray, and plantings of one variety sown the same day are rounded together, as in Tasks.`],
      ['Lines', 'A variety sown for some plantings and bought in as plants for others has a line for each. So has a crop planted with no variety chosen.'],
      ['Is there enough?', 'What is on hand, then what is on order, against what is still to sow. Orange is a shortage within two weeks of its first sowing.'],
      ['Buy', 'What covers a shortage at least cost, in the sizes that variety’s supplier sells.']];
    // the season's edges (js/seedlib.js, required): what is dated in this year and counted with the next, and work of the year before
    // whose day passed with nothing recorded, which is counted for the plan and not as still to sow
    const out = need.outside || { later: 0, earlier: 0 }, year = out.year || App.planYear(), later = out.seasons && out.seasons.length ? out.seasons : [year + 1], one = (n, a, b) => (n === 1 ? a : b);
    const said = (dataset, text) => h('p', { dataset }, text);
    add(clear(host), ui.filter !== 'all' || ui.query.trim() || !lines.length ? null : [
      m.plan.lrfNext && m.plan.lrfNext.source === 'bundled' && m.live.length && bare === m.live.length ? said({ hook: 'seeds-figures-only' }, 'These varieties have planning figures only. Supplier, product code and page come in when you load your own plan.') : null,
      sown ? said({ hook: 'seeds-left-out' }, `${plural(sown, 'planting')} already sown or planted ${one(sown, 'is', 'are')} left out.`) : null,
      out.later ? said({ hook: 'seeds-later' }, `${plural(out.later, 'planting')} dated in ${year} ${one(out.later, 'gives its', 'give their')} first harvest in ${later.join(' or ')}. ${one(out.later, 'Its', 'Their')} seed is counted here, where ${one(out.later, 'it is', 'they are')} sown.`) : null,
      out.earlier ? said({ hook: 'seeds-earlier' }, `${plural(out.earlier, 'planting')} dated in ${(out.years && out.years.length ? out.years : [year - 1]).join(' or ')} ${one(out.earlier, 'was', 'were')} due before today, with nothing recorded. ${one(out.earlier, 'It is', 'They are')} not counted as still to sow: record ${one(out.earlier, 'it', 'them')} on Tasks.`) : null]);
  }

  // ── seed that no line can count ──
  const lotSaid = u => `${num(u.lot.quantity, u.lot.unit === 'g' && u.lot.quantity < 10 ? 1 : 0)} ${u.lot.unit === 'g' ? 'g' : u.lot.unit} ${u.life === 'ordered' ? 'ordered' : 'on hand'}`;
  function drawStrays(host) {
    const { eng } = m;
    const row = u => {
      const v = u.variety, was = v ? v.name : u.lot.name || 'A variety that is gone', crop = v && eng.crop(v.cropId), twin = u.twin, toCrop = twin && cropName(eng.crop(twin.cropId));
      let said, ways;
      if (u.why === 'unit') ({ said, ways } = S.unitChoice(u, v.name));
      else if (twin) {
        said = `Filed under a ${was} that was removed from the library. There is another ${twin.name} under ${toCrop}.`;
        ways = [{ words: `Move it to ${twin.name}, ${toCrop}`, hook: 'seeds-move-lot', run: () => S.refile(u, { key: `v:${twin.id}`, name: `${toCrop} · ${twin.name}`, reason: `Moved from a removed variety record (${v.id}).` }, `${twin.name}: ${lotSaid(u)}, moved from the removed record`) }];
      } else if (v && crop && crop.active !== false && !crop.deleted) {
        said = `${was} was removed from the library, so it has no line.`;
        ways = [{ words: `Bring ${was} back under ${cropName(crop)}`, hook: 'seeds-bring-back', run: async () => {
          const after = { ...v, active: true };
          delete after.deleted;
          if (await App.revise(`Bring ${v.name} back to the library`, [{ kind: 'variety', before: v, after }])) toast(`${v.name} is back in the library`, { label: 'Undo', run: App.undo });
        } }];
      } else {
        // Nothing is left to bring back or to move it to: the lot can only be let go. It is kept, marked as removed, in the stock's own record, and Undo puts it back.
        const done = `${was}: ${lotSaid(u)} removed from stock`;
        said = 'The variety this was bought for is no longer in the library.';
        ways = [{ words: 'Remove this lot', act: 'remove', run: () => { if (App.editStock(done, (lib, ctx) => SL.deleteLot(lib, u.lot.id, ctx), was)) toast(done, { label: 'Undo', run: App.undo }); } }];
      }
      return h('section.np-sd-stray', { dataset: { lot: u.lot.id, why: u.why } }, h('h3', was, h('small', lotSaid(u))), h('p', said), h('div.np-sd-keys', ways.map(w => key(w.words, w.run, {}, { ...(w.hook ? { hook: w.hook } : { hook: 'seeds-fix' }), ...(w.fix ? { fix: w.fix } : {}), ...(w.act ? { act: w.act } : {}) }))));
    };
    add(clear(host), h('header.np-sd-head', h('div.np-sd-tt', h('h2', plural(m.unlisted.length, 'lot'), ' to put right'), h('p', 'Seed bought or ordered, but filed where no line can count it. Until then the list asks for that seed again.')), P.key('', () => select(null), { icon: 'close', look: 'quiet', label: 'Close' })),
      h('div.np-sd-in', { id: 'sdUnlisted' }, m.unlisted.map(row)));
  }

  // ── the sheet beside the list ──
  function drawSheet() {
    const host = $('sdPanel'), was = !host.hidden, is = !!ui.sel, now = is ? JSON.stringify([ui.sel.type, ui.sel.id]) + '|' + ui.rev + '|' + WIDE.matches + LESS.matches : '';
    host.hidden = !is;
    if (now === ui.panelKey) return;
    ui.panelKey = now;
    if (!is || ui.sel.type === 'unlisted') root.LRFSeedCard.close();   // not on every drawing: a photo that arrives leaves an open menu as it is
    if (!is) { clear(host); return; }
    host.setAttribute('aria-label', ui.sel.type === 'unlisted' ? 'Seed to put right' : 'One variety');
    if (ui.sel.type === 'unlisted') drawStrays(host);
    else root.LRFSeedCard.draw(host, { ...S.cardKit(m, ui.sel), buySaid, near, less: LESS.matches, auto: !!ui.sel.auto });
    if (!was && !STILL.matches && host.animate) host.animate([{ opacity: 0, translate: '24px 0' }, { opacity: 1, translate: '0 0' }], { duration: 240, easing: 'cubic-bezier(.22,.9,.3,1)' });
  }
  /** What is picked still stands in the library: an Undo or another device can take it while it is open. A phone has no page for lots to put right. */
  function dropGone() {
    const s = ui.sel;
    if (s && ((s.type === 'variety' && !m.live.some(v => v.id === s.id)) || (s.type === 'crop' && !m.byCrop.has(s.id)) || (s.type === 'unlisted' && (!m.unlisted.length || P.onPhone())))) ui.sel = null;
  }
  /** On the widest screens something is always picked, until the grower closes it. */
  function settleChoice(list) {
    if (!ui.sel && WIDE.matches && !ui.shut && list.length) ui.sel = { type: list[0].v ? 'variety' : 'crop', id: (list[0].v || list[0].crop || {}).id || '', line: list[0].key, auto: true };
  }
  /** Draw again without taking the keyboard's place: what had it is found by its `data-key` or its id. */
  function keepingFocus(host, run) {
    const el = host.contains(document.activeElement) ? document.activeElement : null, k = el && el.dataset.key, id = el && el.id;
    run();
    if (!el || el.isConnected) return;
    const again = k ? host.querySelector(`[data-key="${CSS.escape(k)}"]`) : id ? $(id) : null;
    if (again) again.focus({ preventScroll: true });
  }
  function draw(model) {
    m = model;
    lines = linesOf();
    dropGone();
    if (P.onPhone()) {
      ui.panelKey = '';   // the card is drawn in one place at a time: beside the list it is made afresh when the full planner comes back
      root.LRFSeedPhone.draw({ m, host: $('sdPhone'), lines, shown: sorted(lines.filter(found), 'first', false), key, tileOf, figure, thingOf, longDay, isSoon, enough, level, shortFrom, card: (el, more) => root.LRFSeedCard.draw(el, { ...S.cardKit(m, ui.sel), buySaid, near, less: true, ...more }) });
      return;
    }
    if (ui.kind && !kinds().some(([g]) => g === ui.kind)) ui.kind = '';
    if ($('sdSearch').value !== ui.query) $('sdSearch').value = ui.query;   // typed on a phone, in the box it has of its own
    const wrap = $('sdWrap'), list = shown(), scroll = $('sdScroll');
    settleChoice(list);
    keepingFocus($('sdHead'), () => drawHead($('sdHead')));
    keepingFocus($('sdBar'), drawChoices);
    const orders = $('sdOrders');
    if (orders.hidden === ui.orders) { orders.hidden = !ui.orders; $('sdWork').hidden = ui.orders; wrap.toggleAttribute('data-orders', ui.orders); if (ui.orders) { $('sdQuick').hidden = true; $('sdHead').querySelector('[data-key="orders-back"]').focus({ preventScroll: true }); } else clear(orders); }
    if (ui.orders) {
      keepingFocus(orders, () => root.LRFSeedOrders.draw({ m, host: orders, key, tileOf, figure, thingOf, longDay, isSoon, shortFrom }));
      return;
    }
    wrap.toggleAttribute('data-open', !!ui.sel);
    // the list gives up its room when a card opens, and the line pressed stays under the hand
    const pressed = ui.sel && ui.sel.line && scroll.querySelector(`[data-line="${CSS.escape(ui.sel.line)}"]`), before = pressed ? pressed.getBoundingClientRect().top : null, form = scroll.dataset.form;
    drawList(list);
    drawSheet();
    const line = scroll.querySelector('[data-line][data-on]');
    if (line && before != null && form !== scroll.dataset.form) scroll.scrollTop += line.getBoundingClientRect().top - before;
    if (line && (ui.keepFocus || ui.reveal)) line.scrollIntoView({ block: 'nearest' });
    if (line && ui.keepFocus) (line.querySelector('.np-sd-name') || line).focus({ preventScroll: true });
    if (!ui.sel && ui.restore) {
      const back = lines.find(x => (ui.restore.line ? x.key === ui.restore.line : x.main && x.v.id === ui.restore.id)), el = back && scroll.querySelector(`[data-line="${CSS.escape(back.key)}"]`);
      if (el) (el.querySelector('.np-sd-name') || el).focus({ preventScroll: true });
    }
    ui.restore = null;
    ui.keepFocus = ui.reveal = false;
  }

  function showAll() {
    ui.query = $('sdSearch').value = '';
    ui.filter = 'all';
    ui.kind = '';
  }
  /**
   * Find (js/find.js) opens the list at one variety, its card beside it, or with a supplier's name in the search box and its varieties in
   * sight. Only what would hide them is changed: a choice or a search they do not pass, a folded crop.
   */
  function showFound(model, to) {
    m = model;
    lines = linesOf();
    const v = to.varietyId ? m.eng.variety(to.varietyId) : null, all = to.query != null, q = String(to.query || '').trim().toLowerCase();
    const wanted = lines.filter(x => (all ? textOf(x).includes(q) : v && x.main && x.v.id === v.id));
    if (all) ui.query = $('sdSearch').value = to.query;
    if (all && !q) ui.tab = 'list';   // the whole stock is read as a list
    else if (wanted.some(x => !found(x))) ui.query = $('sdSearch').value = '';
    if (wanted.some(x => !passes(x, ui.filter))) ui.filter = 'all';
    if (wanted.some(x => !inKind(x))) ui.kind = '';
    for (const x of wanted) if (x.crop) ui.closed.delete(x.crop.id);
    select(v ? { type: 'variety', id: v.id, line: `v:${v.id}` } : null, !!v);
    // a supplier's list from its head: the page's earlier place would leave its first lines above the fold
    if (!v) requestAnimationFrame(() => requestAnimationFrame(() => { $('sdScroll').scrollTop = 0; }));
  }
  function init() {
    add($('sdFind'), P.icon('find'), h('input', { type: 'search', id: 'sdSearch', placeholder: 'Find a variety', 'aria-label': 'Find a variety, crop, supplier or product code', autocomplete: 'off', oninput: e => { ui.query = e.target.value; schedule(); } }));
    for (const size of [PHONE, LESS, WIDE]) size.addEventListener('change', schedule);
    document.addEventListener('keydown', e => {
      if (App.state.view !== 'seeds' || document.querySelector('dialog[open]')) return;
      if (e.key === '/' && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); $('sdSearch').focus(); }
      if (e.key === 'Escape' && ui.menu && !document.querySelector('.hint')) {
        const back = ui.menu;
        shut();
        $('sdHead').querySelector(`[data-key="${back}"]`).focus({ preventScroll: true });
      }
    });
    // on the click and not as the pointer goes down: drawing between the two would take away the key that is being pressed
    document.addEventListener('click', e => { if (ui.menu && !(e.target.closest && e.target.closest('.np-sd-pop, .hint'))) shut(); }, true);
  }
  root.LRFSeedPage = { init, draw, showFound, showAll, drawn: () => ({ ...tally }) };
})(window);
