/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — a variety's card on Seeds (DESIGN.md, rule 2).
 *
 * A variety is opened to ask one thing: is it covered for the season, and if not, what is there to buy? The card answers at its top:
 * the head (photograph, name, crop and supplier, "⋯", ×); a line of figures for each thing bought (seed; plugs or plants where a
 * planting is bought in), each with a meter of what is on hand and on order; one tinted block with the answer and its one
 * button; then three rows that open in place and show their figures while closed: Seed lots, Sowings and plugs, Details.
 *
 * Nothing here works a figure out on its own. What is needed, on hand, on order and short is the Seeds list's own row
 * (LRFSeedLib.required, App.stockNow, App.coverFor, as js/seeds.js puts them together); the days are that row's plantings, one by
 * one, so they add up to it. Every change goes through a step the page already has: a planting's own Seed | Bought in
 * (startedFrom, written as the planting's own switch writes it), a lot added or changed, an order marked arrived, the variety's
 * record saved by its own form. Which rows are open is kept by this browser only, never in the plan.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, SL = root.LRFSeedLib, T = root.LRFThumbs;
  const { h, clear, add, num, day } = UI;
  const KEY = 'lrf.seedCardRows', ROWS = ['lots', 'days', 'details'], SHOWN = 3;

  function readOpen() { try { const x = JSON.parse(root.localStorage.getItem(KEY) || '[]'); return Array.isArray(x) ? x.filter(n => ROWS.includes(n)) : []; } catch (_) { return []; } }
  function keepOpen() { try { root.localStorage.setItem(KEY, JSON.stringify([...state.open])); } catch (_) { /* a browser that keeps nothing: the rows open closed next time */ } }
  // what is open on the card: the rows (kept by this browser), and for the variety in hand its days, a day, a lot, a lot being added, its record being edited
  const state = { open: new Set(readOpen()), vid: '', all: false, dayOpen: '', sowOpen: '', lotAt: '', adding: null, editing: false, menu: null, focus: '', focusSel: '' };

  // ── how a row is counted on the card: in seeds throughout, a weight turned into seeds where the variety says how many an ounce or a pound ──
  function measure(row, v) {
    const rate = row.unit === 'g' ? SL.perGram(v) : null, crop = row.crop, grams = row.unit === 'g' && !rate;
    const word = row.unit === 'g' ? (rate ? 'seeds' : 'g') : row.unit === 'plants' ? (crop && crop.plantingMaterial === 'plant' ? 'plants' : 'plugs') : SL.UNIT_WORD[row.unit] || row.unit;
    const of = x => (row.unit === 'g' ? (rate ? Math.round(x * rate) : Math.round(x * 10) / 10) : x);
    return { word, of, txt: x => num(of(x), grams ? 1 : 0) };
  }
  const seedUnit = u => u === 'seeds' || u === 'g';
  const plugWord = crop => (crop && crop.plantingMaterial === 'plant' ? 'Plants' : 'Plugs');
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;

  function varietyTags(v) {
    const text = `${v.name || ''} ${v.notes || ''} ${v.sku || ''}`;
    const tags = [];
    if (/\b(organic|og|certified organic)\b|\(og\)/i.test(text)) tags.push(['OG', 'Organic seed']);
    if (/\buntreated\b/i.test(text)) tags.push(['Untreated', 'Untreated seed']);
    if (/\bpelleted\b/i.test(text)) tags.push(['Pelleted', 'Pelleted seed']);
    return tags;
  }
  function lotAgeWarn(lot, crop, planYear) {
    if (!(lot && lot.life === 'usable' && lot.usable === true && (lot.unit === 'seeds' || lot.unit === 'g') && +lot.year > 1900)) return null;
    const age = planYear - (+lot.year);
    if (age < 2) return null;
    const fam = String((crop && crop.family) || '').toLowerCase(), cname = String((crop && crop.name) || '').toLowerCase();
    const shortLived = /amaryllid|allia|poaceae/.test(fam) || /onion|leek|shallot|scallion|chive|parsnip|corn/.test(cname);
    const medLived = /apiaceae|umbellif|asteraceae|amaranth|chenopod|fabaceae|legum/.test(fam) || /carrot|parsley|celery|cilantro|dill|fennel|lettuce|spinach|pea|bean|pepper|eggplant/.test(cname);
    const limit = shortLived ? 2 : medLived ? 3 : 4;
    if (age < limit) return null;
    return { text: `${age} yr · germ?`, title: `${age}-year-old seed (typical ${limit - 1}–${limit} yr storage life for this crop): run a germ test before relying on it.` };
  }

  // ── the head ──
  function head(kit) {
    const { v, crop } = kit, site = SL.hostOf(v.url), sup = kit.supplier || site, tags = varietyTags(v);
    const where = sup && site ? h('a.link.sc-page', { href: v.url, target: '_blank', rel: 'noopener noreferrer', title: `${v.sku ? v.sku + ' · ' : ''}open its page on ${site}`, dataset: { hook: 'seed-card-page' } }, sup) : sup ? h('span', sup) : h('span', 'Entered by hand');
    return h('header.card-head.sc-head',
      T.el({ varietyId: v.id, color: crop && App.state.engine.cropColor(crop), label: v.name, size: 40 }),
      h('div.card-title',
        h('h2', { dataset: { hook: 'seed-card-name' } }, v.name, tags.length ? h('span.sc-tags', tags.map(([label, title]) => h('span.sc-tag', { title }, label))) : null),
        h('p.card-sub', crop ? crop.name : 'Crop', ' · ', where)),
      h('button.icon-btn.card-more', { type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu', title: 'More', dataset: { hook: 'seed-card-more' }, onclick: e => openMenu(kit, e.currentTarget) }, '⋯'),
      h('button.icon-btn.card-x', { type: 'button', 'aria-label': 'Close', dataset: { hook: 'seed-card-close' }, onclick: () => kit.select(null) }, '×'));
  }

  // ── the figures: a line for each thing bought, a meter under each ──
  const fig = (name, value, label) => h('div.sc-fig', { dataset: { hook: 'seed-card-fig', fig: name } }, h('b', value), h('span', label));
  function meter(r, u) {
    if (!(r.toSow > 0)) return null;
    const hand = Math.min(1, r.onHand / r.toSow), order = Math.min(1 - hand, r.onOrder / r.toSow), pct = x => `${Math.round(x * 1000) / 10}%`;
    return h('div.sc-meter', { role: 'img', dataset: { hook: 'seed-card-meter', hand: pct(hand), order: pct(order) }, 'aria-label': `${u.txt(r.onHand)} on hand and ${u.txt(r.onOrder)} on order, of ${u.txt(r.toSow)} ${u.word} needed` },
      h('i.sc-hand', { style: { width: pct(hand) } }), h('i.sc-order', { style: { width: pct(order) } }));
  }
  /** A lot no planting uses: the short varieties of its crop it could stand in for, each opening the swap sheet with this one chosen. */
  function standIn(kit) {
    const list = kit.standIn();
    if (!list.length) return null;
    return h('p.sc-standin', { dataset: { hook: 'shelf-standin' } }, 'Could stand in for ',
      list.map((x, i) => [i ? ', ' : '', h('button.sd-shelf', { type: 'button', dataset: { hook: 'shelf-standin-item', variety: x.from.id }, onclick: () => x.open() }, `${x.from.name} · ${x.offer.text}`)]));
  }
  function figures(kit) {
    const { rows, n, v } = kit, box = h('div.sc-figs', { dataset: { hook: 'seed-card-figs' } });
    if (!n || !rows.some(r => r.plantings > 0)) {
      const r = rows[0], u = r ? measure(r, v) : { txt: num, word: 'seeds' };
      box.append(h('div.sc-line', h('div.sc-figrow', fig('plantings', num(n), n === 1 ? 'planting' : 'plantings'), fig('onhand', u.txt(r ? r.onHand : 0), `${u.word} on hand`), fig('onorder', u.txt(r ? r.onOrder : 0), `${u.word} on order`))));
      return box;
    }
    rows.filter(r => r.plantings > 0).forEach((r, i) => {
      const u = measure(r, v);
      box.append(h('div.sc-line', { dataset: { unit: r.unit } },
        h('div.sc-figrow', i === 0 ? fig('plantings', num(n), n === 1 ? 'planting' : 'plantings') : h('span'), fig('needed', u.txt(r.toSow), `${u.word} needed`), fig('onhand', u.txt(r.onHand), `${u.word} on hand`)),
        meter(r, u)));
    });
    return box;
  }

  // ── the answer: what to buy, or that it is covered; its one button ──
  /** Who and what a plants row is bought by, as far as the variety says: the grower, the lot. */
  function boughtSaid(r) {
    const grower = SL.boughtFrom(r), lot = r.variety && Number(r.variety.buyLot) > 0;
    return !grower && !lot ? 'grower and lot not set' : !lot ? `${grower} · lot not set` : !grower ? 'grower not set' : grower;
  }
  function buyText(r, u) {
    const c = r.cover;
    if (!c || c.how === 'unsized') return `${u.txt(r.short)} ${u.word}`;
    return seedUnit(r.unit) ? c.text : c.text.replace(/ plants$/, ' ' + u.word);
  }
  function whyText(r, u) {
    const c = r.cover;
    if (!seedUnit(r.unit)) return boughtSaid(r);
    if (!c) return 'size not on file';
    if (c.how === 'unsized') return 'the packet’s count is not given';
    return c.cost != null ? SL.money(c.cost) : c.how === 'sizes' ? 'price not on file' : 'size list not on file';
  }
  function answer(kit) {
    const { rows, v } = kit, live = rows.filter(r => r.toSow > 0);
    if (!live.length) return null;
    const short = live.filter(r => r.short > 0);
    const block = (kind, lead, lines, button) => h('section.sc-answer', { dataset: { hook: 'seed-card-answer', state: kind } },
      h('div.sc-answer-text', h('b', { dataset: { hook: 'seed-card-lead' } }, lead), lines.map(l => h('span', { dataset: { hook: 'seed-card-why' } }, l))), button);
    if (short.length) {
      const [r, ...more] = short, u = measure(r, v);
      const lines = [`${u.txt(r.short)} short · ${whyText(r, u)}`,
        ...more.map(x => { const w = measure(x, v); return `and ${w.txt(x.short)} ${w.word} · ${seedUnit(x.unit) ? buyText(x, w) : boughtSaid(x)}`; }),
        ...live.filter(x => !(x.short > 0)).map(x => `${measure(x, v).word} covered`)];
      return block('short', `Buy ${buyText(r, u)}`, lines, h('button.btn.small', { type: 'button', dataset: { hook: 'seed-card-order' }, title: 'What is short today, by supplier, in its own sizes. The planner never places an order: mark it there once it is placed.', onclick: () => kit.openOrder() }, 'Order sheet'));
    }
    // Arrived counts every order of the variety as on hand, whichever thing it is for (seed, plugs), in one step
    const r = live[0], u = measure(r, v), spare = r.onHand + r.onOrder - r.toSow, ordered = rows.filter(x => x.onOrder > 0);
    const lines = [[r.onOrder > 0 ? `${u.txt(r.onOrder)} on order` : `${u.txt(r.onHand)} on hand`, `${u.txt(spare)} ${u.word} to spare`].join(' · '),
      ...live.slice(1).map(x => { const w = measure(x, v); return x.onOrder > 0 ? `${w.txt(x.onOrder)} ${w.word} on order, covered` : `${w.word} covered`; })];
    return block('covered', 'Covered', lines, ordered.length ? h('button.btn.small', { type: 'button', dataset: { hook: 'seed-card-arrived' }, title: 'The order has arrived: count it as on hand. Undo puts it back on order.', onclick: () => kit.receive(ordered) }, 'Arrived') : null);
  }

  // ── a row that opens in place: its name over its figures; open, what changes them ──
  function row(kit, name, title, figs, body) {
    const open = state.open.has(name);
    return h('section.sc-row' + (open ? '.open' : ''), { dataset: { hook: 'seed-card-row', row: name } },
      h('button.sc-row-head', { type: 'button', 'aria-expanded': String(open), dataset: { hook: 'seed-card-row-head' }, onclick: () => { if (open) state.open.delete(name); else state.open.add(name); keepOpen(); kit.redraw(); } },
        h('span.sc-row-text', h('span.sc-row-name', title), h('span.sc-row-figs', { dataset: { hook: 'seed-card-row-figs' } }, figs)), h('i', { 'aria-hidden': 'true' }, '›')),
      open ? h('div.sc-row-body', body()) : null);
  }
  const dot = (word, kind, title) => h('span.sc-word', { dataset: { kind }, ...(title ? { title } : {}) }, word);

  // ── Seed lots ──
  const lifeOf = l => (l.life === 'ordered' ? 'on order' : l.life === 'usable' && l.usable === true ? 'on hand' : 'set aside');
  function lotsRow(kit) {
    const { v } = kit, lots = SL.lotsFor(App.inventoryNow(), 'v:' + v.id), odd = new Map(((kit.rows[0] && kit.rows.flatMap(r => r.odd || [])) || []).map(u => [u.lot.id, u]));
    const cropUnit = kit.crop ? (kit.crop.plantingMaterial || (kit.crop.material === 'bulb' ? 'bulb' : 'seed')) : 'seed';
    const seedLabel = cropUnit === 'bulb' ? ' bulbs' : cropUnit === 'clove' ? ' cloves' : cropUnit === 'piece' ? ' seed pieces' : '';
    const lotQty = (q, unit) => num(q, unit === 'g' && Number(q) > 0 ? (Number(q) < 1 ? 2 : Number(q) < 10 ? 1 : 0) : 0);
    const word = unit => (unit === 'seeds' ? seedLabel : ' ' + (unit === 'g' ? 'g' : unit));
    const amount = l => `${lotQty(l.quantity, l.unit)}${word(l.unit)}`;
    // totals are kept by unit: seeds, grams and plants are never added together
    const counted = lots.filter(l => !odd.has(l.id)), stray = lots.filter(l => odd.has(l.id));
    const units = [...new Set(counted.map(l => l.unit))];
    const sum = (life, unit) => counted.filter(l => lifeOf(l) === life && l.unit === unit).reduce((n, l) => n + (Number(l.quantity) || 0), 0);
    const said = life => units.filter(unit => sum(life, unit)).map(unit => `${lotQty(sum(life, unit), unit)}${word(unit)}`).join(' + ');
    const base = !counted.length ? (stray.length ? 'None counted' : 'None yet') : counted.length === 1 ? `${amount(counted[0])} ${lifeOf(counted[0])}${counted[0].year ? ', ' + counted[0].year : ''}`
      : [`${counted.length} lots`, said('on hand') ? `${said('on hand')} on hand` : '', said('on order') ? `${said('on order')} on order` : ''].filter(Boolean).join(' · ');
    const figs = stray.length ? `${base} · ${stray.length === 1 ? `1 lot of ${amount(stray[0])}` : `${stray.length} lots`} not counted` : base;
    const year = App.planYear();
    return row(kit, 'lots', 'Seed lots', figs, () => {
      const out = [];
      for (const lot of lots) {
        const open = state.lotAt === lot.id, stray = odd.get(lot.id), life = lifeOf(lot);
        const ageWarn = !stray ? lotAgeWarn(lot, kit.crop, year) : null;
        const meta = [lot.year || 'No year', lot.supplier, lot.lotNumber ? `Lot ${lot.lotNumber}` : '', lot.storageNote].filter(Boolean).join(' · ');
        out.push(h('button.sc-sub.sc-lot', { type: 'button', 'aria-expanded': String(open), title: open ? 'Close' : 'Change its amount, where it is, lot #, storage bin or year, or delete it', dataset: { hook: 'seed-lot', lot: lot.id }, onclick: () => { state.lotAt = open ? '' : lot.id; kit.redraw(); } },
          h('span.sc-sub-text', meta), h('b.sc-amt', amount(lot)),
          ageWarn ? dot(ageWarn.text, 'warn', ageWarn.title) : null,
          stray ? dot('not counted', 'warn') : dot(life, life === 'on hand' ? 'good' : 'quiet')));
        if (open || stray) out.push(kit.lotEditor(lot, stray));
      }
      out.push(state.adding ? lotForm(kit) : h('button.btn.small.sc-add', { type: 'button', dataset: { hook: 'seeds-add-lot' }, onclick: () => { state.adding = { supplier: kit.supplierFull, year: String(new Date().getFullYear()), amount: '', lotNumber: '', storageNote: '', status: 'usable' }; state.focus = 'scLotAmount'; kit.redraw(); } }, 'Add a lot'));
      out.push(kit.sizes());
      return out;
    });
  }
  /** Adding a lot: supplier, year, amount, optional lot # & storage bin, on hand or on order. It appears in place; Cancel or Escape adds nothing. */
  function lotForm(kit) {
    const a = state.adding, keep = key => e => { a[key] = e.target.value; say.textContent = ''; };
    const say = h('p.sc-say', { role: 'status', 'aria-live': 'polite', dataset: { hook: 'seed-lot-say' } }), unit = kit.lotUnit;
    const amountLabel = kit.lotUnitLabel || (unit === 'g' ? 'Grams' : unit === 'plants' ? 'Plants' : 'Seeds');
    const list = h('datalist', { id: 'scVendors' }, kit.vendors().map(name => h('option', { value: name })));
    const where = h('div.seg', { role: 'group', 'aria-label': 'Where it is' }, [['usable', 'On hand'], ['ordered', 'On order']].map(([id, label]) =>
      h('button', { type: 'button', 'aria-pressed': String(a.status === id), dataset: { where: id }, onclick: () => { a.status = id; for (const b of where.children) b.setAttribute('aria-pressed', String(b.dataset.where === id)); } }, label)));
    const cancel = () => { state.adding = null; state.focusSel = '[data-row="lots"] .sc-add'; kit.redraw(); };
    const form = h('form.sc-lotform', { novalidate: true, autocomplete: 'off', dataset: { hook: 'seed-lot-form' }, 'aria-label': `Add a lot of ${kit.v.name}`,
      onsubmit: e => { e.preventDefault(); if (a.spent) return; a.spent = true; const said = kit.addLot(a); if (said) a.spent = false; if (said) { say.textContent = said; const el = document.getElementById(/year/i.test(said) ? 'scLotYear' : 'scLotAmount'); if (el) el.focus(); } else { state.adding = null; state.focusSel = '[data-row="lots"] .sc-add'; kit.redraw(); } },
      onkeydown: e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } } },
      h('label.sc-box', h('span', 'Supplier'), h('input', { id: 'scLotSupplier', type: 'text', list: 'scVendors', value: a.supplier, spellcheck: false, oninput: keep('supplier'), dataset: { hook: 'seed-lot-supplier' } }), list),
      h('label.sc-box.sc-year', h('span', 'Year'), h('input', { id: 'scLotYear', type: 'number', min: 1900, max: 2200, step: 1, value: a.year, oninput: keep('year'), dataset: { hook: 'seed-lot-year' } })),
      h('label.sc-box.sc-amount', h('span', amountLabel), h('input', { id: 'scLotAmount', type: 'number', min: 0, step: unit === 'g' ? 'any' : 1, value: a.amount, oninput: keep('amount'), dataset: { hook: 'seed-lot-amount' } })),
      h('div.sc-lot-meta',
        h('label.sc-box', h('span', 'Lot #'), h('input', { id: 'scLotNum', type: 'text', maxLength: 60, value: a.lotNumber || '', placeholder: 'Optional', oninput: keep('lotNumber') })),
        h('label.sc-box', h('span', 'Bin / storage'), h('input', { id: 'scLotBin', type: 'text', maxLength: 80, value: a.storageNote || '', placeholder: 'e.g. Fridge B2', oninput: keep('storageNote') }))),
      where,
      h('div.sc-acts', h('button.btn.small', { type: 'button', dataset: { hook: 'seed-lot-cancel' }, onclick: cancel }, 'Cancel'), h('button.btn.small.primary', { type: 'submit', dataset: { hook: 'seed-lot-add' } }, 'Add')), say);
    return form;
  }

  // ── Sowings and plugs: one row a day, in the order things are needed ──
  /**
   * The variety's plantings by the day each is needed (a sowing by its sowing day, plugs by the day they go out), from its rows'
   * own plantings: so the days add up to the rows. Seed on hand, then on order, is counted against the days in order. A day
   * whose plantings are all recorded is a day done.
   */
  function dayList(rows) {
    const map = new Map(), at = date => { const key = date ? E.d2s(date) : 'undated'; let d = map.get(key); if (!d) map.set(key, d = { key, date, items: [], recorded: [], need: new Map() }); return d; };
    for (const r of rows) {
      for (const it of r.items || []) { const d = at(it.start || null); d.items.push({ ...it, row: r }); d.need.set(r, (d.need.get(r) || 0) + it.amount); }
      for (const it of r.recorded || []) if (it.start) at(it.start).recorded.push({ ...it, row: r });
    }
    const list = [...map.values()].sort((a, b) => (a.date ? +a.date : Infinity) - (b.date ? +b.date : Infinity)), left = new Map(rows.map(r => [r, { hand: r.onHand || 0, order: r.onOrder || 0 }]));
    for (const d of list) {
      d.cover = [];
      for (const [r, need] of d.need) {
        const l = left.get(r), q = x => (r.unit === 'g' ? Math.round(x * 10) / 10 : x);
        const hand = Math.min(l.hand, need); l.hand = q(l.hand - hand);
        const order = Math.min(l.order, q(need - hand)); l.order = q(l.order - order);
        d.cover.push({ r, need, hand, order, short: Math.max(0, q(need - hand - order)) });
      }
      d.done = !d.items.length;
      d.short = d.cover.some(c => c.short > 0);
    }
    return list;
  }
  const dayDot = (word, kind) => h('span.sc-word', { dataset: { kind, hook: 'seed-day-word' } }, word);
  function dayWord(d, v) {
    if (d.done) return dayDot('recorded', 'good');
    const s = d.cover.find(c => c.short > 0);
    if (s) return dayDot(s.short >= s.need ? 'short' : `${measure(s.r, v).txt(s.short)} short`, 'warn');
    return d.cover.some(c => c.order > 0) ? dayDot('on order', 'quiet') : dayDot('on hand', 'good');
  }
  function placeOf(d) {
    const eng = App.state.engine, beds = new Map();
    for (const it of [...d.items, ...d.recorded]) if (it.r && it.r.b && App.shows(eng).bed(it.r.b)) beds.set(it.r.b.id, it.r.b);
    const list = [...beds.values()];
    if (!list.length) return '';
    if (list.length === 1) return App.bedLabel(list[0]);
    const gardens = [...new Set(list.map(b => (eng.gardenOf(b) || {}).name || 'Garden'))];
    return gardens.length === 1 ? `${gardens[0]}, ${list.length} places` : `${list.length} places in ${gardens.length} gardens`;
  }
  /**
   * Seed or plugs for the plantings given (every planting of a day, or one planting), in one step with one Undo: each written as a
   * planting's own word was always written. A planting with work recorded is left as it is. `when` names them in the answer.
   */
  async function setFrom(kit, items, to, when) {
    const eng = App.state.engine, ops = [], sows = [];
    let plants = 0;
    for (const it of items) {
      const cur = eng.planting(it.p.id), c = cur && eng.calc(cur), s = cur && App.sowingOf(cur);
      if (!c || !kit.canChoose(cur, c) || (s && s.sown) || kit.fromOf(cur) === to) continue;   // work recorded on it: left as it is
      // the crop's own word (as the planting holds its crop) needs nothing written; anything else is the planting's
      const plain = { ...cur }; delete plain.startedFrom;
      ops.push({ before: cur, after: kit.fromOf(plain) === to ? plain : { ...plain, startedFrom: to } });
      plants += Math.ceil(c.plants * (1 + (+App.state.plan.settings.buffer || 0) / 100) - 1e-9);
      if (c.sow) sows.push(c.sow);
    }
    if (!ops.length) return;
    const word = plugWord(kit.crop).toLowerCase(), first = eng.calc(ops[0].before);
    const what = to === 'plant' ? `bought in, ${num(plants)} ${word} to buy${sows.length ? `, no sowing on ${day(sows[0])}` : ''}, out ${day(first.field)}` : 'sown from seed';
    if (await App.revise(`${kit.v.name}, ${when(ops.length)}: ${what}`, ops)) kit.redraw();
  }
  const KIND = { seed: 'sown', plant: 'bought in', kept: 'kept as planned' };
  /** The day's switch: every planting of the day at once. Pressed only when its plantings agree; a line says when they do not. */
  function daySwitch(kit, d) {
    const items = d.items.filter(it => App.shows().planting(it.p));
    const choose = items.filter(it => kit.canChoose(it.p, it.r) && !(App.sowingOf(it.p) || {}).sown);
    if (!choose.length) return { el: null, note: null };
    const froms = choose.map(it => kit.fromOf(it.p)), now = froms.every(x => x === froms[0]) ? froms[0] : 'mixed', word = plugWord(kit.crop);
    const when = n => (!d.date ? 'no date yet' : n === 1 ? day(d.date) : `${n} plantings of ${day(d.date)}`);
    const el = h('div.seg.sc-from', { role: 'group', 'aria-label': `${kit.v.name}, ${d.date ? day(d.date) : 'no date'}: every planting started from`, dataset: { hook: 'day-from', from: now, day: d.key, plantings: choose.map(it => it.p.id).join(' ') } },
      [['seed', 'Seed'], ['plant', word]].map(([id, label]) => h('button', { type: 'button', 'aria-pressed': String(now === id), dataset: { to: id }, title: id === 'plant' ? `Every planting of the day bought in as ${word.toLowerCase()}: no sowing, tray or mix. They go out on their planting day.` : 'Every planting of the day sown on the farm', onclick: e => { e.stopPropagation(); setFrom(kit, items, id, when); } }, label)));
    let note = null;
    if (now === 'kept') {
      const n = choose.reduce((s, it) => s + Math.ceil(it.r.plants), 0);
      note = h('p.sc-note', { dataset: { hook: 'day-from-kept' } }, `Kept as planned: sown here, its ${num(n)} plants counted. Seed or ${word} sets it.`);
    } else if (now === 'mixed') {
      // each kind named for what it is: sown, bought in, kept as planned
      const parts = ['seed', 'plant', 'kept'].map(k => [k, froms.filter(x => x === k).length]).filter(([, n]) => n).map(([k, n]) => `${num(n)} ${KIND[k]}`);
      note = h('p.sc-note', { dataset: { hook: 'day-from-mixed' } }, `Mixed: ${parts.join(', ')}. Seed or ${word} sets them all.`);
    }
    return { el, note };
  }
  /**
   * One planting's own switch, under its row when its day is opened: Seed | Plugs for that planting alone, one step, one Undo. A
   * planting with work recorded shows how it stands and takes no press.
   */
  function plantingSwitch(kit, it) {
    const p = App.state.engine.planting(it.p.id) || it.p, c = it.r;
    if (!kit.canChoose(p, c)) return { el: null, note: null };
    const s = App.sowingOf(p), fixed = !!(s && s.sown), now = kit.fromOf(p), word = plugWord(kit.crop);
    const el = h('div.seg.sc-from', { role: 'group', 'aria-label': `${kit.v.name}, ${day(c.field)}: started from`, dataset: { hook: 'planting-from', from: now, planting: p.id } },
      [['seed', 'Seed'], ['plant', word]].map(([id, label]) => h('button', { type: 'button', 'aria-pressed': String(now === id), disabled: fixed && now !== id, dataset: { to: id },
        title: fixed ? 'Work is recorded for this planting' : id === 'plant' ? `This planting bought in as ${word.toLowerCase()}: no sowing, tray or mix` : 'This planting sown on the farm',
        onclick: e => { e.stopPropagation(); if (!fixed) setFrom(kit, [it], id, () => day(c.field)); } }, label)));
    const note = now === 'kept' ? h('p.sc-note', { dataset: { hook: 'planting-from-kept' } },
      `Kept as planned: sown here${c.plannedSow ? ` ${day(c.plannedSow)}` : ''}, with ${num(Math.ceil(c.plants))} plants counted on Seeds. Seed counts its seed instead; ${word} buys its plants.`) : null;
    return { el, note };
  }
  /** A planting in a day opened, or among those with no day: on the map, its own switch, its sowing recorded. */
  function plantingRow(kit, it) {
    const p = it.p, c = it.r, s = App.sowingOf(p), sowing = state.sowOpen === p.id, eng = App.state.engine, sw = plantingSwitch(kit, it);
    return [h('div.sd-plrow' + (sw.el ? '.from' : ''),
      h('button.sd-pl', { type: 'button', title: 'Show on the map', dataset: { hook: 'seed-planting', planting: p.id }, onclick: () => { App.setView('map'); App.setDate(c.field); App.select({ type: 'planting', id: p.id }); } },
        h('b', day(c.field)), h('span.sc-pl-place', { title: App.bedLabel(c.b), dataset: { hook: 'seed-planting-place' } }, h('em', `${{ bed: 'Bed', tower: 'Tower', bench: 'Bench' }[eng.spaceKind(c.b)] || ''} ${c.b.bed}`.trim()), ` ${(eng.gardenOf(c.b) || {}).name || ''}`), h('small', `harvest ${day(c.first)}${eng.pinned(p) ? ' · own days' : ''}`)),
      s ? h('button.sd-sowbtn' + (s.sown ? '.done' : ''), { type: 'button', 'aria-expanded': String(sowing), dataset: { sowfor: p.id }, title: s.sown ? 'See what was recorded, or take it back' : s.kind === 'sow' ? 'Record that this was sown: the seed comes off stock' : 'Record that this was planted: the plants come off stock', onclick: () => { state.sowOpen = sowing ? '' : p.id; kit.redraw(); } },
        s.sown ? (s.kind === 'sow' ? '✓ sown' : '✓ planted') : s.kind === 'sow' ? 'Sown…' : 'Planted…') : h('span.sd-sowbtn.none', 'in place'),
      sw.el, sw.note),
    sowing ? root.LRFPanels.sowingBox(p) : null];
  }
  function dayRow(kit, d) {
    const open = state.dayOpen === d.key, kind = d.items.concat(d.recorded).some(it => it.r && it.r.sow && d.date && +it.r.sow === +d.date) ? 'sow' : 'plant out';
    const amount = d.done ? plural(d.recorded.length, 'planting') : [...d.need].map(([r, x]) => { const u = measure(r, kit.v); return `${u.txt(x)} ${u.word}`; }).join(' · ');
    const sw = d.done ? { el: null, note: null } : daySwitch(kit, d);
    const sh = App.shows();
    const all = [...d.items, ...d.recorded].filter(it => sh.planting(it.p));
    const list = open ? all.slice().sort((a, b) => a.r.field - b.r.field) : [];   // #355: a hidden part's plantings are not listed
    // what the day needs and is short of, by unit, for the checks to add up against the Seeds row ("seeds=216 plants=66")
    const byUnit = list => list.map(([r, x]) => `${r.unit}=${x}`).join(' ');
    return h('div.sc-day' + (open ? '.open' : ''), { dataset: { hook: 'seed-day', day: d.key, done: String(d.done), plantings: all.map(it => it.p.id).join(' '), need: byUnit([...d.need]), short: byUnit((d.cover || []).map(c => [c.r, c.short])) } },
      h('div.sc-day-line',
        h('button.sc-day-name', { type: 'button', 'aria-expanded': String(open), title: open ? 'Close' : 'Its plantings: each on the map, and its sowing recorded', dataset: { hook: 'seed-day-open' }, onclick: () => { state.dayOpen = open ? '' : d.key; state.sowOpen = ''; kit.redraw(); } },
          h('b', d.date ? `${day(d.date)} · ${kind}` : 'No date yet'), h('span.sc-day-place', { dataset: { hook: 'seed-day-place' } }, placeOf(d)),
          h('span.sc-day-detail', h('span', { dataset: { hook: 'seed-day-amount' } }, amount), dayWord(d, kit.v))),
        sw.el),
      sw.note,
      open ? h('div.sd-pls', list.map(it => plantingRow(kit, it))) : null);
  }
  function daysRow(kit) {
    const eng = App.state.engine;
    const sh = App.shows(eng);
    const days = dayList(kit.rows).filter(d => sh.all || [...d.items, ...d.recorded].some(it => sh.planting(it.p)));
    const waiting = days.filter(d => !d.done), short = waiting.find(d => d.short);
    // every planting of the variety is reachable here: those with no day to sow or go out (a stand in place, one marked failed and
    // never sown, one of an earlier season) stand in a last group under the days, as the plan's list gave them
    const dated = new Set(days.flatMap(d => [...d.items, ...d.recorded].map(it => it.p.id)));
    const also = App.state.plan.plantings.filter(p => p.varietyId === kit.v.id && !dated.has(p.id) && sh.planting(p)).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r).sort((a, b) => a.r.field - b.r.field);
    const figs = !days.length ? (also.length ? `Nothing to sow · ${plural(also.length, 'planting')} in the plan` : 'Nothing dated') : !waiting.length ? 'All recorded' : [plural(waiting.length, 'day'), waiting[0].date ? `next ${day(waiting[0].date)}` : '', short ? (short.date ? `short from ${day(short.date)}` : 'short') : 'all covered'].filter(Boolean).join(' · ');
    const title = kit.rows.some(r => seedUnit(r.unit)) || (kit.crop && (kit.crop.plantingMaterial || 'seed') === 'seed') ? 'Sowings and plugs' : 'Planting out';
    return row(kit, 'days', title, figs, () => {
      const shown = state.all ? days : waiting.slice(0, SHOWN);
      const more = days.length > shown.length || state.all;
      return [h('div.sc-days', shown.map(d => dayRow(kit, d))),
        also.length ? h('div.sc-also', { dataset: { hook: 'seed-also' } }, h('p.sc-also-head', `Also in the plan · ${num(also.length)}`), h('div.sd-pls', also.map(it => plantingRow(kit, it)))) : null,
        h('div.sc-days-foot', more ? h('button.link', { type: 'button', dataset: { hook: 'seed-days-all' }, onclick: () => { state.all = !state.all; kit.redraw(); } }, state.all ? `Next ${Math.min(SHOWN, waiting.length)} only` : `All ${plural(days.length, 'day')}`) : h('span'), kit.fromHelp()),
        kit.buy()];
    });
  }

  // ── Details: the variety's record, its own figures in ink and those it follows in grey; Edit turns them into boxes ──
  const BASIS = { seed: ' from seed', direct: ' from direct seeding', transplant: ' from transplanting' };
  function detailsOf(kit) {
    const { v, crop } = kit, eng = App.state.engine, plan = App.state.plan;
    let e = null;
    try {
      const sh = App.shows(eng);
      const bed = (plan.beds || []).find(b => b.active !== false && sh.bed(b) && eng.envOf(b) === 'field') || (plan.beds || []).find(b => b.active !== false && sh.bed(b)) || (plan.beds || [])[0];
      e = bed && crop ? eng.effective({ id: '\u0000card', cropId: crop.id, bedId: bed.id, date: `${App.planYear()}-06-15`, varietyId: v.id }) : null;
    } catch (_) { e = null; }
    let counted = '';
    try { const list = kit.planningDays(v); counted = list.length ? `${(list.find(x => x.env === 'field') || list[0]).days} days in the bed` : ''; } catch (_) { counted = ''; }
    const printed = v.catalogDtm ? `${v.catalogDtmMax && v.catalogDtmMax !== v.catalogDtm ? `${v.catalogDtm}–${v.catalogDtmMax}` : v.catalogDtm} days${BASIS[v.catalogMaturityBasis] || ''}` : v.dtm > 0 ? `${v.dtm} days in the bed` : '';
    const g = x => (x == null || x === '' || x === 0 ? '' : x);
    const nursery = e ? (e.method === 'TP' && e.gh > 0 ? `${num(Number.isInteger(e.startDays) ? e.startDays : Math.round(e.gh * 7))} days` : e.method === 'TP' ? 'none' : 'sown in place') : '';
    return [
      ['Supplier', g(v.supplier || (v.source === 'Farm entry' ? '' : v.source)), ''],
      ['Product code', g(v.sku), ''],
      ['Days to harvest', printed, counted],
      ['Days in nursery', '', nursery],
      ['In-row spacing', v.inRow > 0 ? `${num(v.inRow, 2)} in` : '', e && e.inRow ? `${num(e.inRow, 2)} in` : ''],
      ['Rows per bed', v.rowsPerBed != null && v.rowsPerBed !== '' ? String(v.rowsPerBed) : '', crop && crop.rowsPerBed != null && crop.rowsPerBed !== '' ? String(crop.rowsPerBed) : 'as wide as the bed takes'],
      ['Germination', v.germ > 0 ? `${num(v.germ)}%` : '', e && e.germ > 0 ? `${num(e.germ)}%` : `${num(+(plan.settings && plan.settings.germ) || 85)}%`],
      ['Seeds a packet', v.seedsPerPacket > 0 ? num(v.seedsPerPacket) : '', ''],
      ['Seeds an ounce', v.seedsPerOz > 0 ? num(v.seedsPerOz) : '', v.seedsPerLb > 0 ? `${num(Math.round(v.seedsPerLb / 16))}, from a pound` : ''],
      ['Notes', g(v.notes), '']];
  }
  function detailsLine(kit) {
    const list = detailsOf(kit), days = list[2][1] || list[2][2], v = kit.v;
    const packet = v.seedsPerPacket > 0 ? `${num(v.seedsPerPacket)} a packet` : v.seedsPerOz > 0 ? `${num(v.seedsPerOz)} an ounce` : '';
    return [days, packet].filter(Boolean).join(' · ') || 'Nothing set';
  }
  function detailsRow(kit) {
    return row(kit, 'details', 'Details', detailsLine(kit), () => {
      if (state.editing) return kit.editForm(() => { state.editing = false; state.focusSel = '[data-row="details"] .sc-acts > button'; kit.redraw(); });
      const list = detailsOf(kit);
      return [h('dl.sc-dl', { dataset: { hook: 'seed-card-details' } }, list.map(([label, mine, follows]) => [h('dt', label),
        h('dd', { dataset: { hook: 'seed-card-detail', held: mine ? 'own' : follows ? 'follows' : 'none' } }, mine ? h('b', mine) : follows || '—')])),
        h('p.sc-note', `Grey figures follow ${kit.crop ? kit.crop.name.toLowerCase() : 'the crop'} or your plan. Germination and days in nursery are set on `, h('button.link', { type: 'button', onclick: () => kit.toStart() }, 'Starting and nursery'), '.'),
        h('div.sc-acts', h('button.btn.small', { type: 'button', dataset: { hook: 'seed-card-edit' }, onclick: () => { state.editing = true; kit.redraw(); } }, 'Edit'))];
    });
  }

  // ── More (⋯) ──
  function closeMenu() {
    if (!state.menu) return;
    state.menu.el.remove();
    document.removeEventListener('pointerdown', state.menu.away, true); document.removeEventListener('keydown', state.menu.key, true);
    state.menu = null;
  }
  function openMenu(kit, anchor) {
    const again = state.menu && state.menu.anchor === anchor;
    closeMenu();
    if (again) return;
    const { v } = kit, items = [
      v.url ? { act: 'read', label: 'Read its page again', run: () => kit.openImporter(), hook: 'seeds-read-again' } : null,
      { act: 'photo', label: T.get(v.id) ? 'Change photo' : 'Add a photo', run: () => kit.pickPhoto(), hook: 'seeds-photo' },
      kit.swapCan ? { act: 'swap', label: 'Put another in its place…', run: () => kit.swapOpen(), hook: 'swap-open' } : null,
      kit.swapCan && kit.shelfOffer ? { act: 'shelf', label: `${kit.shelfOffer.name} · ${kit.shelfOffer.text}`, run: () => kit.shelfOffer.open(), hook: 'shelf-offer-menu' } : null,
      { act: 'edit', label: 'Edit details', run: () => { state.open.add('details'); keepOpen(); state.editing = true; kit.redraw(); }, hook: 'seed-card-edit-menu' },
      !kit.n ? { act: 'remove', label: 'Remove from the library', run: () => kit.remove(), hook: 'seeds-remove', bad: true } : null].filter(Boolean);
    const el = h('div.card-menu.sc-menu', { role: 'menu', dataset: { hook: 'seed-card-menu' } },
      h('div.card-menu-head', h('b', v.name), h('small', kit.crop ? kit.crop.name : '')),
      items.map(it => h('button.card-menu-item' + (it.bad ? '.bad' : ''), { type: 'button', role: 'menuitem', dataset: { act: it.act, hook: it.hook }, onclick: () => { closeMenu(); it.run(); } }, h('span', it.label))));
    const away = e => { if (!el.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) closeMenu(); };
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); anchor.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const list = [...el.querySelectorAll('button')], i = list.indexOf(document.activeElement);
      list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1) + list.length) % list.length].focus();
    };
    anchor.closest('.sc').append(el);
    const r = anchor.getBoundingClientRect();
    el.style.left = Math.round(Math.max(8, Math.min(r.right - el.offsetWidth, root.innerWidth - el.offsetWidth - 8))) + 'px';
    el.style.top = Math.round(Math.min(r.bottom + 4, root.innerHeight - el.offsetHeight - 8)) + 'px';
    state.menu = { el, anchor, away, key };
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', key, true);
    const first = el.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }

  const FOCUS_CLS = ['sc-row-head', 'sc-lot', 'sc-day-name', 'sd-pl', 'sc-add', 'sc-more', 'sc-close'];
  function focusDesc(active) {
    if (!active) return null;
    if (active.id) return { id: active.id };
    const ds = active.dataset || {};
    const rowEl = active.closest('[data-row]');
    const dayEl = active.closest('[data-day]');
    const lotEl = active.closest('[data-lot]');
    const plEl = active.closest('[data-planting]');
    return {
      cls: FOCUS_CLS.find(c => active.classList.contains(c)) || '',
      to: ds.to || '',
      sowfor: ds.sowfor || '',
      row: rowEl ? rowEl.dataset.row : '',
      day: dayEl ? dayEl.dataset.day : '',
      lot: lotEl ? lotEl.dataset.lot : '',
      planting: plEl ? plEl.dataset.planting : '',
      inAnswer: !!active.closest('.sc-answer')
    };
  }
  function findFocus(card, desc) {
    if (!desc) return null;
    if (desc.id) return document.getElementById(desc.id);
    if (desc.sowfor) return card.querySelector(`[data-sowfor="${CSS.escape(desc.sowfor)}"]`);
    let scope = card;
    if (desc.row) scope = card.querySelector(`[data-row="${CSS.escape(desc.row)}"]`) || scope;
    if (desc.lot) scope = scope.querySelector(`[data-lot="${CSS.escape(desc.lot)}"]`) || scope;
    if (desc.day) scope = scope.querySelector(`[data-day="${CSS.escape(desc.day)}"]`) || scope;
    if (desc.planting && desc.cls !== 'sd-pl') scope = scope.querySelector(`[data-planting="${CSS.escape(desc.planting)}"]`) || scope;
    if (desc.to) return scope.querySelector(`[data-to="${CSS.escape(desc.to)}"]`);
    if (desc.cls) {
      const sel = desc.cls === 'sd-pl' && desc.planting ? `button.sd-pl[data-planting="${CSS.escape(desc.planting)}"]` : `.${desc.cls}`;
      return scope.querySelector(sel) || card.querySelector(sel);
    }
    if (desc.inAnswer) return card.querySelector('.sc-answer button');
    return null;
  }

  /** The card of one variety, drawn into `el`. `kit` is what js/seeds.js hands over: the variety's rows and the page's own steps. */
  function draw(el, kit, prior) {
    const same = state.vid === kit.v.id;
    if (!same) Object.assign(state, { vid: kit.v.id, all: false, dayOpen: '', sowOpen: '', lotAt: '', adding: null, editing: false, focusSel: '' });
    const active = prior || (el.contains(document.activeElement) ? document.activeElement : null);
    const keep = same && !state.focus && !state.focusSel ? focusDesc(active) : null;
    closeMenu();
    const scroll = el.scrollTop;
    const card = h('article.card.sc', { dataset: { hook: 'seed-card', variety: kit.v.id } },
      head(kit), kit.swapSaid(), standIn(kit), figures(kit), answer(kit), h('div.sc-rows', lotsRow(kit), kit.n ? daysRow(kit) : null, detailsRow(kit)));
    add(clear(el), card);
    el.scrollTop = scroll;
    if (state.focus) {
      const f = document.getElementById(state.focus);
      state.focus = '';
      if (f) { f.focus({ preventScroll: true }); const form = f.closest('form'); if (form) form.scrollIntoView({ block: 'nearest' }); }
    } else if (state.focusSel) {
      const sel = state.focusSel;
      state.focusSel = '';
      const target = card.querySelector(sel);
      if (target) target.focus({ preventScroll: true });
    } else if (keep) {
      const target = findFocus(card, keep);
      if (target) target.focus({ preventScroll: true });
    }
  }
  root.LRFSeedCard = { draw, dayList, close: closeMenu };
})(window);
