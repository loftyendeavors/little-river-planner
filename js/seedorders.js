/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Orders (DESIGN.md, "Seed"; #1300): what to order, by supplier in the packets it sells, beside what is on the way.
 *
 * It stands in the place of Seed's list, on the same page (js/seedpage.js). js/seedlib.js works out the sheet and the lots; this file draws
 * them and takes the steps: another size, another amount, a supplier marked as ordered, a packet that came.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, SL = root.LRFSeedLib, P = root.LRFParts, S = root.LRFSeeds.page;
  const { h, clear, add, num, toast } = UI, { cropName, schedule, ui } = S;
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  // what the grower has chosen for the sheet and not ordered yet: another size or amount for a line, and lines that are not short
  const fresh = () => ({ sizes: new Map(), amounts: {}, typing: '', added: new Set(), adding: false });
  let ask = fresh(), m = null, page = null;

  const lineKey = (v, unit) => `v:${v.id}|${unit}`;
  const weighed = unit => unit === 'g';
  const sold = unit => unit === 'seeds' || unit === 'g';
  const holds = (pack, unit) => (weighed(unit) ? pack.grams : pack.seeds);
  /** The sizes a line can be bought in: the supplier's own, one of each; a plain set where none is on file for seed that is counted. */
  function sizesOf(v, unit) {
    if (!sold(unit)) return [];
    const own = [...new Map(App.packsFor(v).list.filter(p => holds(p, unit) > 0).sort((a, b) => (b.price || 0) - (a.price || 0)).map(p => [holds(p, unit), p])).values()].sort((a, b) => holds(a, unit) - holds(b, unit));
    return own.length || weighed(unit) || v.seedsPerPacket > 0 ? own : root.LRFSeedCount.SIZES.map(seeds => ({ seeds }));
  }
  const coverFor = (amount, unit, v) => { const pack = ask.sizes.get(lineKey(v, unit)); return pack ? SL.coverBy(amount, unit, pack) : App.coverFor(amount, unit, v); };
  const build = () => S.sheetOf(m, { amounts: ask.amounts, added: ask.added, coverFor });
  /** "1 of 50, 1 of 15": how a cover reads, a size as its count or its weight. */
  const packWords = (pack, unit) => (unit === 'seeds' && !(pack.stated === 'weight') ? num(pack.seeds) : pack.text || `${num(holds(pack, unit), 1)} g`);
  /** What a cover is made of: [how many, of what size, 'packet' or 'lot'], or none where no size is known. */
  function pairsOf(cover, unit, v) {
    if (!cover) return [];
    if (cover.how === 'sizes') return cover.items.map(i => [i.n, packWords(i.pack, unit), 'packet']);
    if (cover.how === 'packet') return [[Math.round(cover.total / v.seedsPerPacket), num(v.seedsPerPacket), 'packet']];
    return cover.how === 'lots' ? [[Math.round(cover.total / cover.lot), num(cover.lot), 'lot']] : [];
  }
  function coverWords(cover, unit, v) {
    const L = pairsOf(cover, unit, v);
    return L.length ? L.map(([n, size]) => `${num(n)} of ${size}`).join(', ') : cover ? cover.text : '';
  }

  // ── what to order ──
  const drop = key => { ask.sizes.delete(key); delete ask.amounts[key]; };
  function sizePick(l) {
    const v = l.variety, unit = l.unit, chosen = ask.sizes.get(l.key), typed = ask.amounts[l.key] != null, sizes = sizesOf(v, unit), least = App.coverFor(l.amount, unit, v), known = least && least.how !== 'unsized' && least.how !== 'weight';
    if (ask.typing === l.key) {
      const box = h('input', { type: 'text', inputmode: 'decimal', value: typed ? num(ask.amounts[l.key], 1) : '', placeholder: num(l.short || 0, 1), 'aria-label': `${v.name}: amount to cover, ${page.thingOf(l)}`, dataset: { key: `amount|${l.key}` } });
      const done = () => {
        const raw = box.value.trim().replace(/,/g, ''), n = Number(raw);
        ask.typing = '';
        if (raw === '' || !(n >= 0)) delete ask.amounts[l.key]; else ask.amounts[l.key] = n;
        if (raw === '' || !(n > 0)) ask.added.delete(v.id);
        schedule();
      };
      box.addEventListener('change', done);
      box.addEventListener('blur', () => { if (ask.typing === l.key) done(); });
      box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); box.blur(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ask.typing = ''; schedule(); } });
      requestAnimationFrame(() => { if (box.isConnected && document.activeElement !== box) { box.focus(); box.select(); } });
      return h('span.np-so-amount', box, h('small', weighed(unit) ? 'g' : page.thingOf(l)));
    }
    const one = p => { const c = SL.coverBy(l.amount, unit, p); return `${coverWords(c, unit, v)}${c.cost != null ? `, ${SL.money(c.cost)}` : ''}`; };
    const first = known ? `${coverWords(least, unit, v)}${least.cost != null && sizes.length > 1 ? `, ${SL.money(least.cost)}` : ''}` : sizes.length ? 'Choose a size' : l.text || `${num(l.amount, 1)} ${page.thingOf(l)}`;
    const others = sizes.map((p, i) => [p, i]).filter(([p]) => !known || sizes.length > 1 && !(least.how === 'sizes' && least.items.length === 1 && holds(least.items[0].pack, unit) === holds(p, unit)));
    const at = chosen ? sizes.findIndex(p => holds(p, unit) === holds(chosen, unit)) : -1;
    return h('span.np-so-pick', { dataset: !known && !chosen && sizes.length ? { unsaid: '1' } : {} }, h('span', { 'aria-hidden': 'true' }, chosen ? coverWords(l.cover, unit, v) : known ? coverWords(least, unit, v) : first), P.icon('down'),
      h('select', { 'aria-label': `${v.name}: size to buy`, dataset: { key: `size|${l.key}` }, onchange: e => {
        const to = e.target.value;
        if (to === 'amount') ask.typing = l.key;
        else if (to === 'least') ask.sizes.delete(l.key);
        else ask.sizes.set(l.key, sizes[+to]);
        schedule();
      } }, h('option', { value: 'least', selected: at < 0 }, first), others.map(([p, i]) => h('option', { value: String(i), selected: i === at }, one(p))), h('option', { value: 'amount' }, 'Another amount…')));
  }
  const dayOf = l => (l.short > 0 && page.shortFrom(l.row)) || l.row.first;   // seed on hand can cover the first sowings: the day that counts is the first it doesn't
  const byDay = (a, b) => (+dayOf(a) || Infinity) - (+dayOf(b) || Infinity) || a.variety.name.localeCompare(b.variety.name);
  /** What a line is and when it is wanted by. */
  function underLine(l) {
    const d = dayOf(l), when = d ? `${sold(l.unit) ? 'sown' : 'out'} ${page.longDay(d)}` : '';
    return l.crop && when ? [h('span', `${cropName(l.crop)}, `), h('span', when)] : l.crop ? cropName(l.crop) : when.charAt(0).toUpperCase() + when.slice(1);
  }
  const orderLine = l => h('div.np-so-r', { dataset: { line: l.key } }, page.tileOf({ v: l.variety, crop: l.crop }), h('div.np-sd-w', h('b', l.variety.name), h('small', underLine(l))),
    h('div.np-so-short', l.short > 0 ? h(page.isSoon(l.row) ? 'b.np-sd-hot' : 'b', `${page.figure(l, l.short)} short`) : h('span', 'Not short'), l.set ? h('small', `for ${page.figure(l, l.amount)}`) : null), sizePick(l), h('b.np-so-cost', l.cost != null ? SL.money(l.cost) : ''));
  function order(g) {
    if (!S.markOrdered(g)) return;
    for (const l of g.lines) { drop(l.key); ask.added.delete(l.variety.id); }
  }
  function supplierPart(g, main) {
    return h('section.np-so-group', { dataset: { supplier: g.key || '-' }, 'aria-label': g.key ? g.name : 'No supplier on file' },
      h('header', h('b', g.key ? g.name : 'No supplier on file'), h('small', [plural(g.lines.length, 'line'), g.unpriced && g.unpriced < g.lines.length ? `${num(g.unpriced)} with no price` : ''].filter(Boolean).join(', ')), h('b.np-so-cost', g.cost > 0 ? SL.money(g.cost) : ''),
        page.key('Mark as ordered', () => order(g), main ? { look: 'go' } : {}, { hook: 'order-mark', key: `mark|${g.key}` })),
      g.lines.slice().sort(byDay).map(orderLine));
  }
  function addOne(sheet) {
    if (!ask.adding) return h('button.np-so-add', { type: 'button', dataset: { hook: 'order-add', key: 'add-line' }, onclick: () => { ask.adding = true; schedule(); requestAnimationFrame(() => requestAnimationFrame(() => { const el = page.host.querySelector('[data-key="add-variety"]'); if (el) el.focus(); })); } }, P.icon('plus'), h('b', 'Add one that is not short'));
    const on = new Set(sheet.groups.flatMap(g => g.lines.map(l => l.variety.id))), rest = m.live.filter(v => !on.has(v.id) && sold(m.byV.get(v.id).unit)).sort((a, b) => cropName(m.eng.crop(a.cropId)).localeCompare(cropName(m.eng.crop(b.cropId))) || a.name.localeCompare(b.name));
    const pick = h('select', { 'aria-label': 'A variety that is not short', dataset: { key: 'add-variety' } }, h('option', { value: '' }, 'Choose a variety'), rest.map(v => h('option', { value: v.id }, `${cropName(m.eng.crop(v.cropId))}, ${v.name}`)));
    const amount = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'How many', 'aria-label': 'Amount to buy', dataset: { key: 'add-amount' } });
    return h('form.np-so-adding', { novalidate: true, autocomplete: 'off', 'aria-label': 'Add one that is not short', onsubmit: e => {
      e.preventDefault();
      const r = m.byV.get(pick.value), n = Number(amount.value.replace(/,/g, ''));
      if (!r || !(n > 0)) { toast('Choose a variety and an amount.'); return; }
      ask.added.add(pick.value); ask.amounts[r.key] = n; ask.adding = false;
      schedule();
    } }, pick, amount, Object.assign(page.key('Add', null, {}, { hook: 'order-add-save', key: 'add-save' }), { type: 'submit' }), page.key('', () => { ask.adding = false; schedule(); }, { icon: 'close', look: 'quiet', label: 'Close' }, { key: 'add-close' }));
  }
  function toOrder({ sheet, notes }) {
    const main = sheet.groups.find(g => g.lines.some(l => page.isSoon(l.row))) || sheet.groups[0];
    return h('section.np-so-card', { 'aria-label': 'To order', dataset: { hook: 'to-order' } }, h('header.np-so-top', h('h2', 'To order'), h('small', 'by supplier, least cost'), sheet.cost > 0 ? h('b.np-so-total', { dataset: { hook: 'order-total' } }, SL.money(sheet.cost), sheet.unpriced ? h('small', ` for ${num(sheet.lines - sheet.unpriced)} of ${num(sheet.lines)} lines`) : null) : null),
      h('div.np-so-scroll', { dataset: { scroll: 'order' } },
        sheet.lines + sheet.loose.length ? null : h('p.np-so-none', { dataset: { hook: 'order-none' } }, 'Nothing is short. Seed on hand and on the way covers everything still to sow.'),
        sheet.groups.map(g => supplierPart(g, g === main)),
        sheet.loose.length ? h('section.np-so-group', { dataset: { supplier: 'loose' }, 'aria-label': 'No variety chosen' }, h('header', h('b', 'No variety chosen'), h('small', 'nothing to order by name until one is picked')),
          sheet.loose.map(l => h('div.np-so-r', { dataset: { line: l.key } }, page.tileOf({ v: null, crop: l.crop }), h('div.np-sd-w', h('b', cropName(l.crop)), h('small', underLine({ ...l, crop: null }))), h('div.np-so-short', h('b', `${page.figure(l, l.amount)} short`)), h('span'), h('span')))) : null,
        addOne(sheet), h('div.np-sd-foot', notes.map(n => h('p', n)))));
  }

  // ── what is on the way ──
  const dayWords = iso => page.longDay(E.s2d(iso));
  const step = (label, change, name) => { if (App.editStock(label, change, name)) toast(label, { label: 'Undo', run: App.undo }); else schedule(); };
  const nameOf = lot => { const v = /^v:/.test(lot.key) ? m.eng.variety(lot.key.slice(2)) : null, crop = m.eng.crop(v ? v.cropId : lot.key.slice(2)); return { v, crop, name: v ? v.name : lot.name || (crop ? `${cropName(crop)}, no variety` : 'A variety no longer in the library') }; };
  function sizeSaid(lot) {
    const unit = lot.unit === 'g' ? 'g' : '';
    return lot.packSize > 0 && Math.abs(lot.packSize * (lot.packs || 1) - lot.quantity) < 0.01 ? `${num(lot.packs || 1)} of ${num(lot.packSize, 1)}${unit && ` ${unit}`}` : `${num(lot.quantity, 1)} ${lot.unit}`;
  }
  function wayLine({ lot, came, back }) {
    const { v, crop, name } = nameOf(lot), apart = came ? 1 : SL.packetsApart(lot);
    const press = () => (came ? step(`${name}: back on the way`, (lib, ctx) => SL.putBack(lib, lot.id, ctx), name) : step(`${name}: it came`, (lib, ctx) => SL.receiveLot(lib, lot.id, ctx), name));
    return h('div.np-so-r', { dataset: { lot: lot.id } }, h('button.np-so-tick', { type: 'button', 'aria-pressed': String(came), disabled: came && !back, dataset: { hook: 'order-came', key: `came|${lot.id}` }, title: came && !back ? 'Sown from or counted since it came, so it stays on hand' : null, onclick: press },
      h('i', P.icon('tick')), page.tileOf({ v, crop }), h('span.np-sd-w', h('b', name), h('small', came ? `Came ${dayWords(lot.receivedDate)}` : 'Press it when it comes'))),
    apart > 1 ? h('span.np-so-pick', h('span', { 'aria-hidden': 'true' }, sizeSaid(lot)), P.icon('down'), h('select', { 'aria-label': `${name}: how many of ${apart} packets came`, dataset: { hook: 'order-part', key: `part|${lot.id}` }, onchange: e => {
      const packs = +e.target.value;
      step(`${name}: ${num(packs)} of ${num(apart)} came`, (lib, ctx) => SL.receiveLot(lib, lot.id, ctx, { packs }), name);
    } }, h('option', { value: '', selected: true }, sizeSaid(lot)), Array.from({ length: apart }, (_, i) => h('option', { value: String(i + 1) }, i + 1 === apart ? `All ${num(apart)} came` : `${num(i + 1)} of the ${num(apart)} came`)))) : h('span.np-so-size', sizeSaid(lot)));
  }
  function onTheWay(ways, main) {
    const waiting = ways.reduce((n, g) => n + g.waiting, 0);
    return h('section.np-so-card.np-so-way', { 'aria-label': 'On the way', dataset: { hook: 'on-the-way' } }, h('header.np-so-top', h('h2', 'On the way'), h('small', waiting ? plural(ways.filter(g => g.waiting).length, 'order') : '')),
      h('div.np-so-scroll', { dataset: { scroll: 'way' } }, ways.length ? null : h('p.np-so-none', 'Nothing is on the way. What you mark as ordered waits here until it comes.'),
        ways.map((g, i) => {
          const who = g.supplier || 'No supplier named', left = g.lots.filter(x => !x.came);
          return h('section.np-so-group', { dataset: { order: g.key }, 'aria-label': `${who}, ordered ${g.date ? dayWords(g.date) : 'on a day not kept'}` }, h('header', h('b', who), h('small', [g.date ? `ordered ${dayWords(g.date)}` : '', g.number ? `order ${g.number}` : ''].filter(Boolean).join(', ')), h('span'),
            left.length ? page.key('All of it came', () => step(`${who}: all of it came`, (lib, ctx) => left.reduce((l, x) => SL.receiveLot(l, x.lot.id, ctx), lib)), main && i === ways.findIndex(x => x.waiting) ? { look: 'go' } : {}, { hook: 'order-all-came', key: `all|${g.key}` }) : h('small', 'All of it came')), g.lots.map(wayLine));
        })));
  }

  // ── the same on a phone (js/seedphone.js): a card a supplier, what can't wait before what can. A line opens the packets it can be bought in ──
  const known = cover => !!cover && ['sizes', 'packet', 'lots'].includes(cover.how);
  /** "3 packets of 100", "1 packet of 50 and 1 of 15". */
  const packsSaid = (cover, unit, v) => pairsOf(cover, unit, v).map(([n, size, what], i) => (i ? `${num(n)} of ${size}` : `${plural(n, what)} of ${size}`)).join(' and ');
  const shortSaid = l => (l.short > 0 && !l.set ? h(page.isSoon(l.row) ? 'b.np-sp-hot' : 'b.np-sp-amb', `${page.figure(l, l.short)} short`) : h('b', `${page.figure(l, l.amount)}${weighed(l.unit) ? '' : ` ${page.thingOf(l)}`}`));
  const daySaid = l => { const d = dayOf(l); return d ? `${sold(l.unit) ? (d < E.s2d(App.today()) ? 'due' : 'sown') : 'out'} ${UI.day(d)}` : ''; };
  /** Two pieces that part between them, and nowhere else, where the line is too narrow for both. */
  const saidOf = l => { const when = daySaid(l); return [h('span', shortSaid(l), when ? ', ' : ''), when ? h('span', when) : null]; };
  const unsaid = l => !known(l.cover) && sizesOf(l.variety, l.unit).length > 0;   // sold in sizes, and nothing says which covers it
  function phoneOrderLine(l) {
    const v = l.variety, L = pairsOf(l.cover, l.unit, v);
    return h('button.np-sp-line', { type: 'button', 'aria-haspopup': 'dialog', dataset: { hook: 'order-pack', line: l.key, key: `pack|${l.key}` }, onclick: () => openPacks(l) }, page.tileOf({ v, crop: l.crop }),
      h('span.np-sp-who', h('b', v.name), h('small', saidOf(l))),
      h('span.np-sp-buy', L.length ? h('b', L.map(([n, size], i) => h('span', `${num(n)} × ${size}${i < L.length - 1 ? ', ' : ''}`))) : h('b', unsaid(l) ? 'Choose a size' : l.text || `${num(l.amount, 1)} ${page.thingOf(l)}`), h('small', l.cost != null ? SL.money(l.cost) : 'No price')), P.icon('right'));
  }
  /** The packets a line can be bought in, each with what it comes to and how much is left over: one is chosen, or another amount typed. */
  let packs = null;
  function shutPacks() { if (packs) { packs.close(); packs.remove(); packs = null; } }
  function openPacks(l) {
    const v = l.variety, unit = l.unit, thing = weighed(unit) ? 'g' : page.thingOf(l), least = App.coverFor(l.amount, unit, v), chosen = ask.sizes.get(l.key), said = [];
    if (known(least)) said.push({ id: 'least', cover: least });
    for (const pack of sizesOf(v, unit)) if (!(known(least) && least.how === 'sizes' && least.items.length === 1 && holds(least.items[0].pack, unit) === holds(pack, unit))) said.push({ id: String(holds(pack, unit)), pack, cover: SL.coverBy(l.amount, unit, pack) });
    let at = chosen ? String(holds(chosen, unit)) : said.length && known(least) ? 'least' : said.length ? '' : 'amount';
    if (chosen && !said.some(x => x.id === at)) at = 'least';
    const priced = said.filter(x => x.cover.cost != null).length > 1, amount = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: l.set ? num(l.amount, 1) : '', placeholder: num(l.short || 0, 1), 'aria-label': `${v.name}: amount to buy, ${thing}`, oninput: () => paint(), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); keep.click(); } } });
    const typed = () => { const raw = amount.value.trim().replace(/,/g, ''); return raw === '' ? l.short || 0 : Number(raw); };
    const keep = page.key('', () => {
      if (at === 'amount') {
        const n = typed();
        ask.sizes.delete(l.key);
        if (n === l.short) delete ask.amounts[l.key]; else ask.amounts[l.key] = n;
      } else if (at === 'least') ask.sizes.delete(l.key);
      else ask.sizes.set(l.key, said.find(x => x.id === at).pack);
      shutPacks(); schedule();
    }, { look: 'go', big: true }, { hook: 'order-pack-keep' });
    const choice = (id, title, under, price) => h('label.np-sp-opt', h('input', { type: 'radio', name: 'npSpPack', value: id, checked: id === at, autofocus: id === at, onchange: () => { at = id; paint(); if (id === 'amount') amount.focus(); } }), h('span', h('b', title), under ? h('small', under) : null), price);
    const typing = h('span.np-sp-typed', amount, h('small', thing));
    function paint() {
      const n = typed(), one = said.find(x => x.id === at);
      typing.hidden = at !== 'amount';
      keep.disabled = at === '' || at === 'amount' && !(n > 0);
      keep.textContent = one ? `Keep ${packsSaid(one.cover, unit, v)}` : at === 'amount' && n > 0 ? `Keep ${num(n, 1)} ${thing}` : at === 'amount' ? 'Type an amount' : 'Choose a size';
    }
    const over = c => { const n = c.total - l.amount; return n > 0.05 ? `${num(n, 1)} ${thing} over` : 'Nothing over'; };
    shutPacks();
    packs = P.sheet(v.name, { note: h('small', saidOf(l)), close: shutPacks, hook: 'order-packs' },
      h('div.np-sp-opts', { role: 'radiogroup', 'aria-label': `${v.name}: packets to buy` }, said.map(x => choice(x.id, packsSaid(x.cover, unit, v), `${over(x.cover)}${x.id === 'least' && priced && x.cover.cost != null ? '. Lowest price' : ''}`, h('b', x.cover.cost != null ? SL.money(x.cover.cost) : ''))),
        h('div.np-sp-other', choice('amount', 'Another amount', '', null), typing)), keep,
      l.short > 0 ? null : page.key('Take it off the order', () => { drop(l.key); ask.added.delete(v.id); shutPacks(); schedule(); }, { look: 'quiet' }, { hook: 'order-pack-off' }));
    packs.classList.add('np-bar-card', 'np-sp-packs');
    packs.querySelector('header').prepend(page.tileOf({ v, crop: l.crop }));
    packs.addEventListener('click', e => { if (e.target === packs && e.clientY < packs.getBoundingClientRect().top) shutPacks(); });
    paint();
    document.body.append(packs);
    packs.showModal();
  }
  const FEW = 4, opened = new Set();   // lines of a supplier in sight before the rest is asked for, so its key stays in reach. What can't wait is always in sight
  function phoneSupplier(g, main) {
    const n = g.lines.length, L = g.lines.slice().sort(byDay), now = L.filter(l => l.short > 0 && page.isSoon(l.row)), wait = L.filter(l => !now.includes(l)), room = Math.max(0, FEW - now.length), all = opened.has(g.key) || wait.length <= room + 1;
    const seed = L.every(l => sold(l.unit)), from = wait.map(dayOf).find(Boolean), word = seed ? 'sown' : 'wanted', part = (name, note, lines) => [h('div.np-sp-part', h('b', name), h('small', note)), lines.map(phoneOrderLine)];
    return h('section.np-sp-card', { dataset: { supplier: g.key || '-' }, 'aria-label': g.key ? g.name : 'No supplier on file' }, h('header', h('h2', g.key ? g.name : 'No supplier on file'), g.cost > 0 ? h('b', SL.money(g.cost)) : h('small', plural(n, 'line'))),
      now.length ? part('Order now', now.some(l => dayOf(l) < E.s2d(App.today())) ? `late, or ${word} within two weeks` : `${word} within two weeks`, now) : null, wait.length ? part('Can wait', from ? `${word} ${UI.day(from)} or later` : '', all ? wait : wait.slice(0, room)) : null,
      all ? null : h('button.np-sp-more', { type: 'button', dataset: { hook: 'order-more', key: `more|${g.key}` }, onclick: () => { opened.add(g.key); schedule(); } }, `${num(wait.length - room)} more`, P.icon('down')),
      page.key(n > 1 ? `Mark all ${num(n)} as ordered` : 'Mark as ordered', () => order(g), main ? { look: 'go' } : {}, { hook: 'order-mark', key: `mark|${g.key}` }));
  }
  function phoneWayLine({ lot, came, back }) {
    const { v, crop, name } = nameOf(lot), apart = came ? 1 : SL.packetsApart(lot);
    const press = () => (came ? step(`${name}: back on the way`, (lib, ctx) => SL.putBack(lib, lot.id, ctx), name) : step(`${name}: it came`, (lib, ctx) => SL.receiveLot(lib, lot.id, ctx), name));
    return h('div.np-sp-line', { dataset: { lot: lot.id } }, h('button.np-so-tick', { type: 'button', 'aria-pressed': String(came), 'aria-label': `${name}: it came`, disabled: came && !back, dataset: { hook: 'order-came', key: `came|${lot.id}` }, onclick: press }, h('i', P.icon('tick')), page.tileOf({ v, crop }), h('span.np-sp-who', h('b', name), h('small', { dataset: came ? { kind: 'ok' } : {} }, came ? 'On hand' : crop ? cropName(crop) : ''))),
      apart > 1 ? h('span.np-so-pick', h('span', { 'aria-hidden': 'true' }, sizeSaid(lot)), P.icon('down'), h('select', { 'aria-label': `${name}: how many of ${apart} packets came`, dataset: { hook: 'order-part', key: `part|${lot.id}` }, onchange: e => {
        const packs = +e.target.value;
        step(`${name}: ${num(packs)} of ${num(apart)} came`, (lib, ctx) => SL.receiveLot(lib, lot.id, ctx, { packs }), name);
      } }, h('option', { value: '', selected: true }, sizeSaid(lot)), Array.from({ length: apart }, (_, i) => h('option', { value: String(i + 1) }, i + 1 === apart ? `All ${num(apart)} came` : `${num(i + 1)} of the ${num(apart)} came`)))) : h('span.np-so-size', sizeSaid(lot)));
  }
  function phoneOrderOf(g, main) {
    const who = g.supplier || 'No supplier named', left = g.lots.filter(x => !x.came);
    return h('section.np-sp-card', { dataset: { order: g.key }, 'aria-label': who }, h('header', h('h2', who), h('small', g.date ? `ordered ${UI.day(E.s2d(g.date))}` : '')), g.lots.map(phoneWayLine),
      left.length ? page.key('All of it came', () => step(`${who}: all of it came`, (lib, ctx) => left.reduce((l, x) => SL.receiveLot(l, x.lot.id, ctx), lib)), main ? { look: 'go' } : {}, { hook: 'order-all-came', key: `all|${g.key}` }) : null);
  }
  /** How the order leaves the phone: its own Share, which offers mail, messages and notes; copied where a browser has none. */
  async function share() {
    const text = S.orderSaid(m, build());
    if (!navigator.share) { S.copyText(text); return; }
    try { await navigator.share({ title: 'Seed to order', text }); } catch (error) { if (error.name !== 'AbortError') S.copyText(text); }
  }
  function phone(use) {
    page = use; m = use.m;
    const built = build(), { sheet, notes } = built, ways = SL.onTheWay(App.inventoryNow(), App.today()), first = new Map(sheet.groups.map(g => [g, g.lines.slice().sort(byDay)[0]])), groups = sheet.groups.slice().sort((a, b) => byDay(first.get(a), first.get(b)));
    if (ui.orderAt) { const g = groups.find(x => x.lines.some(l => l.key === ui.orderAt)); if (g) opened.add(g.key); }
    return { lines: sheet.lines + sheet.loose.length, waiting: ways.reduce((n, g) => n + g.waiting, 0),
      order: () => [sheet.lines + sheet.loose.length ? null : h('section.np-sp-card', h('p.np-sp-none', 'Nothing is short. Seed on hand and on the way covers everything still to sow.')), groups.map((g, i) => phoneSupplier(g, !i)),
        sheet.loose.length ? h('section.np-sp-card', h('header', h('h2', 'No variety chosen')), sheet.loose.map(l => h('div.np-sp-line', page.tileOf({ v: null, crop: l.crop }), h('span.np-sp-who', h('b', cropName(l.crop)), h('small', saidOf({ ...l, short: l.amount })))))) : null,
        h('section.np-sp-card', addOne(sheet)), h('div.np-sp-notes', notes.map(n => h('p', n)))],
      way: () => (ways.length ? ways.map((g, i) => phoneOrderOf(g, i === ways.findIndex(x => x.waiting))) : h('section.np-sp-card', h('p.np-sp-none', 'Nothing is on the way. What you mark as ordered waits here until it comes.'))),
      foot: () => (sheet.lines ? h('footer.np-sp-foot', h('p', h('b', SL.money(sheet.cost)), h('small', sheet.unpriced ? `${num(sheet.lines - sheet.unpriced)} of ${num(sheet.lines)} have a price` : plural(sheet.lines, 'line'))), page.key('Share the list', share, { look: 'white', big: true }, { hook: 'orders-share', key: 'orders-share' })) : null) };
  }

  /** Draw it. use: { m, host, key, tileOf, figure, thingOf, longDay, isSoon }: the plan's figures, and Seed's own words and keys. */
  function draw(use) {
    page = use; m = use.m;
    const built = build(), ways = SL.onTheWay(App.inventoryNow(), App.today()), at = Object.fromEntries([...page.host.querySelectorAll('[data-scroll]')].map(el => [el.dataset.scroll, el.scrollTop]));
    add(clear(page.host), toOrder(built), onTheWay(ways, !built.sheet.groups.length));
    for (const el of page.host.querySelectorAll('[data-scroll]')) el.scrollTop = at[el.dataset.scroll] || 0;
  }
  /** The head's keys: how the order leaves the planner. A window inside another page can neither print nor save a file. key: Seed's own maker of keys. */
  const keys = key => [S.framed ? null : key('Print', () => S.printText(S.orderSaid(m, build())), { look: 'white' }, { hook: 'orders-print', key: 'orders-print' }),
    key('Copy', () => S.copyText(S.orderSaid(m, build())), { look: 'white' }, { hook: 'orders-copy', key: 'orders-copy' }),
    S.framed ? null : key('Download', () => S.saveOrder(build().sheet), { look: 'white' }, { hook: 'orders-download', key: 'orders-download' })];
  root.LRFSeedOrders = { draw, phone, keys, leave: () => { ask = fresh(); }, sheet: () => build().sheet };
})(window);
