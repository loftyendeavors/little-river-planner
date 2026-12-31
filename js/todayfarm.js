/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Rest of the farm on Today (#1299): what is worth a look but is not the day's work. Seed that runs short, beds standing open, what the farm
 * walk found and is still open, and the room on the benches; and what the season asks for (js/todayseason.js). Each card's figures are its own
 * page's: the order sheet's, Openings', the walk's and the Nursery's. A card with nothing to say is left out, and the page closes up. `needs` marks one that asks for something soon.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, SL = root.LRFSeedLib, P = root.LRFParts;
  const { h, s, num, day } = UI;
  const SOON = 14, AHEAD = 30;   // days: a sowing that is near, an opening worth naming ahead
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const foot = (lead, note, key) => h('footer', h('p', lead ? h('b', lead) : null, note ? h('small', note) : null), key);
  const cardOf = (hook, name, title, note, body, end) => h(`section.np-card.np-rest-card.${hook}`, { 'aria-label': name }, h('header', h('h3', title), h('span', note || name)), h('div', body), end);

  /** A figure worked out from the whole plan, kept until what it stands on changes: the page is drawn again at every press. */
  const kept = new Map();
  function once(name, stands, make) {
    const was = kept.get(name);
    if (was && was.stands.every((x, i) => x === stands[i])) return was.value;
    const value = make();
    kept.set(name, { stands, value });
    return value;
  }

  const TALL = 500;   // from this height a card has room for the longer drawing
  /** How many lines of a list stand in a card of a height, over its foot and under its title. */
  const rowsIn = high => Math.max(3, Math.min(8, Math.floor((high - 150) / 57)));

  // ── seed ──
  /** Varieties with less seed on hand and on order than is still to sow, by the order sheet's own sum, the soonest sowing first. None for a part left out. */
  function shortSeed(now) {
    const eng = root.LRFSowView.sowingEngine(), stock = App.stockNow(), today = E.s2d(now);
    if (!(App.state.plan.seedInventory || App.state.inventoryRead === 'ready') || !stock) return [];
    return SL.required(eng, { today: now, inventory: App.inventoryNow() }).rows.filter(r => r.variety && r.first && (r.unit === 'seeds' || r.unit === 'g')).map(r => {
      const has = stock[r.key] || {}, hand = has.onHand || 0, coming = has.onOrder || 0, lacks = r.toSow - hand - coming;
      return { variety: r.variety, crop: r.crop, unit: r.unit, need: r.toSow, hand, coming, short: Math.max(0, r.unit === 'g' ? Math.round(lacks * 10) / 10 : Math.ceil(lacks)), first: r.first, near: r.first <= E.addDays(today, SOON) };
    }).filter(r => r.short > 0).sort((a, b) => a.first - b.first || b.short / b.need - a.short / a.need);
  }
  const seedWords = (n, unit) => `${num(n, unit === 'g' && n < 10 ? 1 : 0)} ${unit === 'g' ? 'g' : n === 1 ? 'seed' : 'seeds'}`;
  function toSeed(r) {
    root.LRFSeeds.showFound({ varietyId: r.variety.id });
    App.setView('seeds');
  }
  function toOrder() {
    App.setView('seeds');
    root.LRFSeeds.openOrder();
  }
  function seed(now, high) {
    const rows = once('seed', [App.state.engine, App.inventoryNow(), App.state.inventoryRead, now], () => shortSeed(now)), [first] = rows;
    const most = rowsIn(high);
    if (!first) return null;
    const title = `${first.variety.name}: ${seedWords(first.short, first.unit)} short`, when = r => (r.first < E.s2d(now) ? 'due before today' : `to sow ${day(r.first)}`);
    const pic = r => P.tile({ varietyId: r.variety.id, cropId: r.crop && r.crop.id, label: r.variety.name, color: App.state.engine.cropColor(r.crop) }), bar = r => h('i', { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.round((100 * Math.min(r.need, r.hand + r.coming)) / r.need)}%` } }));
    return { id: 'seed', name: 'Seed', needs: first.near, title, note: `${UI.cropName(first.crop.name)}, ${when(first)}`, pic: pic(first), icon: 'packet', open: () => toSeed(first),
      el: cardOf('np-rest-seed', 'Seed', UI.own(first.variety.name, '', title.slice(first.variety.name.length)), null, rows.slice(0, most).map(r => h('button', { type: 'button', onclick: () => toSeed(r), dataset: { hook: 'farm-seed', variety: r.variety.id } }, pic(r), h('span', h('b', r.variety.name), h('small', when(r))), bar(r), h('small', `${num(r.hand + r.coming, r.unit === 'g' ? 1 : 0)} of ${seedWords(r.need, r.unit)}`))),
        foot(rows.length > most ? `${plural(rows.length, 'variety', 'varieties')} short` : '', first.coming ? 'Seed on order is counted in' : '', P.key('Order seed', toOrder))) };
  }

  // ── beds ──
  /** Beds whose ground is open today, and those that open within the month, by garden, the garden with the most first. Open is the Map's answer (js/bedyear.js), so both pages count the same beds. */
  function openBeds(now) {
    const eng = App.state.engine, today = E.s2d(now), year = root.LRFBedYear.of(eng), seen = App.shows(eng), by = new Map();
    for (const bed of year.beds) {
      const garden = eng.gardenOf(bed);
      if (!eng.isSoilBed(bed) || !seen.bed(bed) || !seen.garden(garden)) continue;
      const free = year.on(bed.id, today).open, then = free ? null : year.after(bed.id, today);
      if (!free && !(then?.open && then.on <= E.addDays(today, AHEAD))) continue;
      const g = by.get(garden.id) || { garden, open: [], soon: [] };
      (free ? g.open : g.soon).push({ bed, from: free ? free.from : then.on });
      by.set(garden.id, g);
    }
    return [...by.values()].sort((a, b) => b.open.length - a.open.length || b.soon.length - a.soon.length);
  }
  /** The three crops that fit the opening a bed stands in, or its next one, best first, as its own panel offers them (LRFAhead.fitsIn). */
  function fitsBed(eng, openings, bed, now) {
    const today = E.s2d(now), o = openings.filter(x => x.bed.id === bed.id && x.to >= today).sort((a, b) => a.from - b.from)[0], fits = o ? root.LRFAhead.fitsIn(eng, o).slice(0, 3) : [];
    return fits.length ? `Fits ${fits.map(f => UI.cropName(f.crop.name).toLowerCase()).join(', ')}` : root.LRFAhead.hasCrops(eng) ? 'Nothing on your crop list fits' : 'No crop on your list yet';
  }
  /** Writes what fits into each line, one bed a turn, so the page is drawn and answers a press before the plan has been searched. */
  function saidFits(now, rows) {
    const eng = App.state.engine, kept = once('fits', [eng, now], () => new Map()), todo = [];
    for (const r of rows) {
      if (kept.has(r.bed.id)) r.words.textContent = kept.get(r.bed.id);
      else todo.push(r);
    }
    const step = () => {
      const r = todo.shift();
      if (!r || !r.words.isConnected || App.state.engine !== eng) return;
      const openings = once('openings', [eng, now], () => root.LRFSuccession.openings(eng, { empty: true }));
      kept.set(r.bed.id, fitsBed(eng, openings, r.bed, now));
      r.words.textContent = kept.get(r.bed.id);
      root.setTimeout(step, 30);
    };
    if (todo.length) root.setTimeout(step, 60);
  }
  function beds(now, high) {
    const all = once('beds', [App.state.engine, now], () => openBeds(now)), open = all.flatMap(g => g.open), soon = all.flatMap(g => g.soon).sort((a, b) => a.from - b.from);
    if (!open.length && !soon.length) return null;
    const title = open.length ? `${plural(open.length, 'bed is', 'beds are')} open` : `${plural(soon.length, 'bed opens', 'beds open')} by ${day(E.addDays(E.s2d(now), AHEAD))}`, next = soon[0], nextWords = next ? `${App.bedLabel(next.bed)} opens ${day(next.from)}` : '';
    const listed = [...open, ...soon], most = rowsIn(high), toBed = r => root.LRFOpenings.open({ bedId: r.bed.id, from: E.d2s(r.from) });
    const draw = () => {
      const rows = listed.slice(0, most).map(r => ({ ...r, words: h('small', ' ') }));
      saidFits(now, rows);
      return cardOf('np-rest-beds', 'Beds', title, null, rows.map(r => h('button', { type: 'button', onclick: () => toBed(r), dataset: { hook: 'farm-bed', bed: r.bed.id } },
        h('span', h('b', App.bedLabel(r.bed)), h('small', r.from <= E.s2d(now) ? 'open now' : `from ${day(r.from)}`)), r.words)),
      foot(listed.length > most ? `${num(listed.length - most)} more` : '', '', P.key('Plan a crop', () => root.LRFOpenings.open())));
    };
    return { id: 'beds', name: 'Beds', needs: false, title, note: nextWords, icon: 'map', open: () => root.LRFOpenings.open(), get el() {
      return draw();
    } };
  }

  // ── the farm walk ──
  /** What the walk found in a garden and has not seen gone: { code, name, place, said, worse, date }, the ones getting worse first, then the newest. */
  function findsOf(gardenId, now) {
    const K = root.LRFWalkLog, book = App.state.plan.lrfNext?.waterFeed, eng = App.state.engine, names = root.LRFCore.PROBLEMS, tomorrow = E.d2s(E.addDays(E.s2d(now), 1));
    const said = { better: 'better last time', same: 'the same last time', worse: 'worse last time' };
    return K.openFinds(book, gardenId, tomorrow).filter(f => names[f.code]).map(f => {
      const bed = f.places[0] && eng.bedOf(f.places[0].bedId);
      return { code: f.code, name: names[f.code].label, place: bed ? App.bedLabel(bed) : '', said: said[f.lastAnswer] || `found ${day(E.s2d(f.date))}`, worse: f.lastAnswer === 'worse', date: f.date };
    }).sort((a, b) => b.worse - a.worse || b.date.localeCompare(a.date));
  }
  function finds(now, high) {
    const gardens = App.state.plan.gardens.filter(g => App.shows().garden(g) && root.LRFWalkLog.walks(App.state.plan.lrfNext?.waterFeed, g.id).length);
    const rows = gardens.flatMap(g => findsOf(g.id, now).map(f => ({ ...f, gardenId: g.id, place: f.place || g.name }))).sort((a, b) => b.date.localeCompare(a.date));
    if (!rows.length) return null;
    const most = rowsIn(high);
    const title = `${plural(rows.length, 'find is', 'finds are')} still open`;
    return { id: 'finds', name: 'Farm walk', needs: rows.some(f => f.worse), title, note: `${rows[0].name}, ${rows[0].place}`, icon: 'ends', open: () => root.LRFWalkView.open(rows[0].gardenId),
      el: cardOf('np-rest-finds', 'The farm walk', title, 'Farm walk', rows.slice(0, most).map(f => h('p', h('b', f.name), h('small', { 'data-look': f.worse ? 'hot' : null }, [f.place, f.said].filter(Boolean).join(', ')))),
        foot(rows.length > most ? `${num(rows.length - most)} more` : '', '', P.key('Open the walk', () => root.LRFWalkView.open(rows[0].gardenId)))) };
  }

  // ── the benches ──
  const SQUARES = 264;   // the most little trays drawn; over that each square stands for more than one
  function benches(now, high) {
    if (!App.feature('nursery')) return null;
    const fig = root.LRFBench.figures(), week = fig.weeks.find(w => w.week === root.LRFTrays.monday(now)), kind = fig.shown[0];
    if (!kind) return null;
    const pool = (week && week.pools && week.pools[kind]) || { used: 0, cap: fig.pools[kind].cap }, { used, cap } = pool;
    if (!(cap > 0) || !(used > 0)) return null;   // the benches wait for the first trays
    const free = Math.floor(cap - used + 1e-9), each = Math.max(1, Math.ceil(cap / SQUARES)), across = Math.max(12, Math.ceil(Math.sqrt((cap / each) * (high >= TALL ? 0.8 : 2.6)))), cells = Math.ceil(cap / each), full = Math.round(used / each), rows = Math.ceil(cells / across);
    const title = free >= 0 ? `Room for ${plural(free, 'more tray', 'more trays')}` : `${plural(-free, 'tray', 'trays')} over the room there is`, open = () => root.LRFTraysView.open('benches');
    return { id: 'benches', name: 'Benches', needs: free < 0, title, note: root.LRFNursery.kindName(kind), icon: 'tray', open, el: cardOf('np-rest-bench', 'Benches', title, null,
      s('svg', { viewBox: `0 0 ${across * 10} ${rows * 10}`, role: 'img', 'aria-label': `${num(used, 0)} of ${num(cap)} tray spaces taken` }, Array.from({ length: cells }, (_, i) => s('rect', { x: (i % across) * 10 + 1, y: Math.floor(i / across) * 10 + 1, width: 8, height: 8, rx: 2, 'data-look': i < full ? (free < 0 ? 'over' : 'on') : null }))),
      foot(`${num(used, 0)} of ${num(cap)} taken this week`, root.LRFNursery.kindName(kind), P.key('Open the benches', open))) };
  }

  /** Every card that has something to say, in the order of the page. high: the height one has, in points; the least it draws without. */
  function list(now, high = 0) {
    const season = new Map(root.LRFTodaySeason.list(now, high).map(c => [c.id, c]));
    return [season.get('runout'), seed(now, high), season.get('zones'), beds(now, high), finds(now, high), benches(now, high), season.get('revenue')].filter(Boolean);
  }
  const OVER = 236;   // the bars, the head, the strip and the gaps round two rows
  /** The height of a card where the cards stand in so many rows. */
  const heightIn = rows => (root.innerHeight - OVER) / rows;
  const widthOf = c => (c.wide ? 2 : 1), sum = cards => cards.reduce((n, c) => n + widthOf(c), 0);
  /** Cards in rows as alike in width as they go, so that no number of them leaves a hole; a wide one counts as two, and leads. most: how many stand in a row. */
  function rowsOf(cards, most) {
    const out = [];
    let left = [...cards].sort((a, b) => widthOf(b) - widthOf(a));
    while (left.length) {
      const want = Math.min(most, sum(left) / Math.ceil(sum(left) / most) + 0.5);
      let n = 1;
      while (n < left.length && sum(left.slice(0, n + 1)) <= want) n++;
      out.push(left.slice(0, n));
      left = left.slice(n);
    }
    return out;
  }
  const rowEl = cards => h('div', cards.map(c => {
    const el = c.el;
    el.toggleAttribute('data-wide', !!c.wide);
    return el;
  }));
  /** The page on a computer: rows of up to four, five on a large screen and three on a tablet. of(high): its cards. A third row is a scroll away. */
  function page(of) {
    const most = root.innerWidth >= 2400 ? 5 : root.innerWidth < 1400 ? 3 : 4, rows = rowsOf(of(0), most).length, cards = of(heightIn(Math.min(2, rows)));
    if (!cards.length) return h('section.np-card.np-rest-none', h('h3', 'Every card with something to show is on the day'));
    return h('div.np-rest', { dataset: { hook: 'farm-page' } }, rowsOf(cards, most).map(rowEl));
  }
  /** On a phone each is one line that opens its own page. onDay: the ids of the cards that stand over them. */
  function lines(now, onDay) {
    const cards = list(now).filter(c => !onDay.includes(c.id));
    return cards.length ? h('section.np-card.np-rest-lines', { 'aria-label': 'Rest of the farm', dataset: { hook: 'farm-lines' } }, h('header', h('h3', 'Rest of the farm')), cards.map(c => h('button', { type: 'button', onclick: c.open, dataset: { hook: 'farm-line', card: c.id } },
      c.pic || h('span.np-tile.np-sign', P.icon(c.icon)), h('span', h('b', c.title), c.note ? h('small', c.note) : null), P.icon('right')))) : null;
  }
  root.LRFTodayFarm = { page, lines, list, rowsOf, rowEl, heightIn, findsOf };
})(window);
