/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* One variety, opened beside the list of Seed (DESIGN.md, "Seed"; #1300).
 *
 * It is opened to ask one thing: is there enough, and if not, what is there to buy? The answer stands first, with its key. Under it are the
 * packets there are, with a place to enter one; each day it is sown; its days, its sizes and what could stand in for it; and where it grows.
 *
 * Nothing here works a figure out on its own. What is needed, on hand, on order and short is the list's own line (js/seeds.js, model); the
 * days are that line's plantings, one by one, so they add up to it. Every change goes through a step of js/seeds.js or of the planner itself.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, SL = root.LRFSeedLib, T = root.LRFThumbs, P = root.LRFParts;
  const { h, clear, add, num, day } = UI;
  const SHOWN = 4, PLACES = 6;   // days and places in sight before "All"
  // what is open on the card, for the variety in hand: all its days, a day, a planting's sowing, a lot, a packet being entered, packets being poured into one, its details, its form, its menu
  const fresh = id => ({ id, all: false, dayOpen: '', sowOpen: '', lotAt: '', entry: null, pour: null, details: false, editing: false, sizes: false, places: false, menu: false, focus: '' });
  let state = fresh(''), host = null, kit = null;

  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const longDay = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const dayAndYear = iso => { const d = E.s2d(iso); return d ? `${longDay(d)}, ${d.getFullYear()}` : iso; };
  const commas = text => String(text).replace(/ · /g, ', ');
  const today = () => E.s2d(App.today());
  function key(words, press, look, { id, ...data } = {}) {
    const el = P.key(words, press, look);
    if (id) el.id = id;
    Object.assign(el.dataset, data);
    return el;
  }
  /** One opened or shut on the card: drawn again from what it was given, as nothing in the plan has changed. */
  const turn = (change, focus) => { Object.assign(state, change); if (focus) state.focus = focus; paint(); };

  // ── how a line is counted on the card: in seeds throughout, a weight turned into seeds where the variety says how many an ounce or a pound ──
  function measure(row, v) {
    const rate = row.unit === 'g' ? SL.perGram(v) : null, crop = row.crop, grams = row.unit === 'g' && !rate;
    const word = row.unit === 'g' ? (rate ? 'seeds' : 'g') : row.unit === 'plants' ? (crop && crop.plantingMaterial === 'plant' ? 'plants' : 'plugs') : SL.UNIT_WORD[row.unit] || row.unit;
    const of = x => (row.unit === 'g' ? (rate ? Math.round(x * rate) : Math.round(x * 10) / 10) : x);
    return { word, of, txt: x => num(of(x), grams ? 1 : 0) };
  }
  const seedUnit = u => u === 'seeds' || u === 'g';
  const plugWord = crop => (crop && crop.plantingMaterial === 'plant' ? 'Plants' : 'Plugs');

  function varietyTags(v) {
    const text = `${v.name || ''} ${v.notes || ''} ${v.sku || ''}`;
    const tags = [];
    if (/\b(organic|og|certified organic)\b|\(og\)/i.test(text)) tags.push('Organic');
    if (/\buntreated\b/i.test(text)) tags.push('Untreated');
    if (/\bpelleted\b/i.test(text)) tags.push('Pelleted');
    return tags;
  }
  /** Seed older than its crop usually keeps: its age, said on the lot. */
  function lotAge(lot, crop, planYear) {
    if (!(lot && lot.life === 'usable' && lot.usable === true && seedUnit(lot.unit) && +lot.year > 1900)) return '';
    const age = planYear - (+lot.year);
    if (age < 2) return '';
    const fam = String((crop && crop.family) || '').toLowerCase(), cname = String((crop && crop.name) || '').toLowerCase();
    const shortLived = /amaryllid|allia|poaceae/.test(fam) || /onion|leek|shallot|scallion|chive|parsnip|corn/.test(cname);
    const medLived = /apiaceae|umbellif|asteraceae|amaranth|chenopod|fabaceae|legum/.test(fam) || /carrot|parsley|celery|cilantro|dill|fennel|lettuce|spinach|pea|bean|pepper|eggplant/.test(cname);
    return age < (shortLived ? 2 : medLived ? 3 : 4) ? '' : `${age} years old: test it before you rely on it`;
  }

  // ── the head ──
  const fig = (name, value, label) => h('div', { dataset: { hook: 'seed-card-fig', fig: name } }, h('b', value), h('span', label));
  function figures() {
    const { rows, n, v } = kit, live = rows.filter(r => r.plantings > 0);
    if (!live.length) {
      const r = rows[0], u = r ? measure(r, v) : { txt: num, word: 'seeds' };
      return [fig('onhand', u.txt(r ? r.onHand : 0), 'on hand'), r && r.onOrder > 0 ? fig('onorder', u.txt(r.onOrder), 'on order') : null, fig('plantings', num(n), 'plantings')];
    }
    const many = live.length > 1;
    return [live.map(r => { const u = measure(r, v), to = seedUnit(r.unit) ? 'to sow' : 'to buy'; return [fig('needed', u.txt(r.toSow), many || !seedUnit(r.unit) ? `${u.word} ${to}` : to), many && !seedUnit(r.unit) && !(r.onHand > 0) ? null : fig('onhand', u.txt(r.onHand), many ? `${u.word} on hand` : 'on hand')]; }),
      fig('plantings', num(n), n === 1 ? 'planting' : 'plantings')];
  }
  function head() {
    const { v, crop } = kit, site = v && SL.hostOf(v.url), sup = v ? kit.supplier || site : '', cropName = crop ? crop.name : 'Crop', figs = crop && `${cropName}’s figures`;
    const from = !v ? null : sup && site ? [', ', h('a', { href: v.url, target: '_blank', rel: 'noopener noreferrer', title: `Its page on ${site}`, dataset: { hook: 'seed-card-page' } }, sup)] : sup ? `, ${sup}` : v.source === 'Farm entry' ? ', entered by hand' : null;
    const items = [
      kit.less && crop ? { act: 'crop', label: figs, run: kit.toStart, hook: 'seed-card-crop' } : null,
      v && v.url ? { act: 'read', label: 'Read its page again', run: kit.openImporter, hook: 'seeds-read-again' } : null,
      v ? { act: 'photo', label: T.get(v.id) ? 'Change photo' : 'Add a photo', run: kit.pickPhoto, hook: 'seeds-photo' } : null,
      kit.swapCan ? { act: 'swap', label: 'Put another in its place', run: kit.swapOpen, hook: 'swap-open' } : null,
      v ? { act: 'edit', label: 'Edit its details', run: () => turn({ details: true, editing: true }), hook: 'seed-card-edit-menu' } : null,
      v && !kit.grown ? { act: 'remove', label: 'Remove from the library', run: kit.remove, hook: 'seeds-remove' } : null].filter(Boolean);
    const dots = key('', () => turn({ menu: !state.menu }), { icon: 'more', look: 'quiet', label: `More of ${kit.name}` }, { hook: 'seed-card-more', key: 'card-more' });
    dots.setAttribute('aria-expanded', String(state.menu));
    return h('header.np-sd-head', P.tile({ ...(v ? { varietyId: v.id } : { cropId: crop && crop.id, cls: 'faint' }), color: crop && App.state.engine.cropColor(crop), label: v ? v.name : cropName }, true),
      h('div.np-sd-tt', h('h2', { 'data-own': !!v, dataset: { hook: 'seed-card-name' } }, v ? v.name : 'No variety chosen'), h('p', cropName, from, v ? varietyTags(v).map(x => h('small', x)) : null)),
      h('div.np-sd-sums', { dataset: { hook: 'seed-card-figs' } }, figures()),
      h('div.np-sd-keys', kit.less || !crop ? null : key(figs, kit.toStart, {}, { hook: 'seed-card-crop', key: 'card-crop' }),
        items.length ? h('div.np-sd-pop', dots, state.menu ? h('div.np-pop', { role: 'group', 'aria-label': `More of ${kit.name}`, dataset: { hook: 'seed-card-menu' } }, items.map(it => h('button', { type: 'button', dataset: { act: it.act, hook: it.hook, key: `menu|${it.act}` }, onclick: () => { turn({ menu: false }); it.run(); } }, h('b', it.label)))) : null) : null,
        key('', () => kit.select(null), { icon: 'close', look: 'quiet', label: 'Close' }, { hook: 'seed-card-close', key: 'card-close' })));
  }

  // ── the answer: what to buy, or that there is enough; its one key ──
  /** Who and what plants are bought by, as far as the variety says: the grower, the lot. */
  function boughtSaid(r) {
    const grower = SL.boughtFrom(r), lot = r.variety && Number(r.variety.buyLot) > 0;
    return !grower && !lot ? 'its grower and lot are not set' : !lot ? `${grower}, lot not set` : !grower ? 'its grower is not set' : `from ${grower}`;
  }
  function whySaid(r) {
    const c = r.cover, from = kit.supplier ? ` from ${kit.supplier}` : '';
    if (!seedUnit(r.unit)) return boughtSaid(r);
    if (!c) return 'What it is sold in is not known yet';
    if (c.how === 'unsized') return `The page gives no seed count for its packet${from}`;
    return c.cost != null ? `${SL.money(c.cost)}${from}` : c.how === 'sizes' ? `No price on file${from}` : 'Its list of sizes is not on file';
  }
  /** When it is sown: "The first 16 are sown February 1." Where what there is covers the first sowings and not all, the day it runs out. */
  function firstSaid(days, short) {
    const open = days.filter(x => !x.done && x.date), d = short ? open.find(x => x.short) : open[0];
    if (!d) return '';
    if (short && d !== open[0]) return `What there is runs out ${longDay(d.date)}`;
    const [r, need] = [...d.need][0], u = measure(r, kit.v), late = d.date < today(), all = days.filter(x => !x.done).length === 1, one = u.of(need) === 1, sow = seedUnit(r.unit);
    return `${all ? 'All' : 'The first'} ${u.txt(need)} ${late ? (one ? 'was' : 'were') + (sow ? ' due' : ' due out') : sow ? (one ? 'is' : 'are') + ' sown' : one ? 'goes out' : 'go out'} ${longDay(d.date)}`;
  }
  function answer(days) {
    const { rows, v } = kit, live = rows.filter(r => r.toSow > 0);
    if (!live.length) return null;
    const short = live.filter(r => r.short > 0), look = kit.auto || state.pour || (state.entry && state.entry.ready) ? undefined : 'go';
    const block = (kind, lead, lines, press) => h('section.np-sd-answer', { dataset: { hook: 'seed-card-answer', state: kind } }, h('div', h('b', { dataset: { hook: 'seed-card-lead' } }, lead), kit.bar ? kit.bar(live.find(r => r.short > 0) || live[0]) : null, lines.filter(Boolean).map(l => h('p', { dataset: { hook: 'seed-card-why' } }, l))), press);
    if (short.length) {
      const [r, ...more] = short, u = measure(r, v), plug = text => text.replace(/ plants$/, ' ' + u.word), buy = plug(kit.buySaid(r));
      return block('short', `${u.txt(r.short)}${seedUnit(r.unit) ? '' : ' ' + u.word} short${buy ? `. ${buy}` : ''}`, [...(kit.bar ? [firstSaid(days, true), whySaid(r)] : [[firstSaid(days, true), whySaid(r)].filter(Boolean).join('. ')]),
        ...more.map(x => { const w = measure(x, v); return `Also ${w.txt(x.short)} ${w.word} short, ${seedUnit(x.unit) ? whySaid(x) : boughtSaid(x)}`; }), ...live.filter(x => !(x.short > 0)).map(x => `Enough ${measure(x, v).word}`)],
      key('See the order', kit.openOrder, { look }, { hook: 'seed-card-order', key: 'card-order' }));
    }
    const waits = r => r.onOrder > 0 && r.onHand < r.toSow, coming = live.find(waits), r = coming || live[0], u = measure(r, v), spare = r.onHand + r.onOrder - r.toSow, ordered = rows.filter(x => x.onOrder > 0);
    const lines = [[coming ? `${u.txt(r.onOrder)} ordered${r.onHand > 0 ? ` and ${u.txt(r.onHand)} on hand` : ''} for ${u.txt(r.toSow)}` : `${u.txt(r.onHand)} on hand for ${u.txt(r.toSow)}`, spare > 0 ? `${u.txt(spare)} to spare` : ''].filter(Boolean).join(', '), firstSaid(days),
      ...live.filter(x => x !== r).map(x => `Enough ${measure(x, v).word}${waits(x) ? ' once they come' : ''}`)];
    return block(coming ? 'coming' : 'covered', coming ? 'Enough once it comes' : 'There is enough', lines, ordered.length ? key('It came', () => kit.receive(ordered), { look: coming ? look : undefined }, { hook: 'seed-card-arrived', key: 'card-came' }) : null);
  }

  // ── what you have: each packet, and a place to enter one ──
  const lifeSaid = l => (l.life === 'ordered' ? 'On order' : l.life === 'usable' && l.usable === true ? 'On hand' : 'Set aside');
  const shownAs = unit => (kit.units.find(u => u.unit === unit) || { shown: unit }).shown;
  const field = (name, input, wide) => h('label.np-sd-f' + (wide ? '.wide' : ''), h('span', name), input);
  /** What is known of a packet's seed, in the words that stand on it: its year and its germination. */
  const agesOf = lot => [lot.year || '', SL.percentOf(lot) == null ? '' : `${num(SL.percentOf(lot), 1)}%`].filter(Boolean).join(', ');
  const listed = words => (words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
  /** What a packet holds, as it is said: a count that is an estimate reads as one. */
  const holds = lot => `${lot.about === true && Number(lot.quantity) > 0 ? 'About ' : ''}${kit.stockDisplay(lot.quantity, shownAs(lot.unit))}`;
  function lotRow(lot, stray) {
    const at = state.lotAt === lot.id, life = lifeSaid(lot), seed = seedUnit(lot.unit) && seedUnit(shownAs(lot.unit)), p = seed ? SL.packetOf(App.inventoryNow(), lot) : null, said = seed && (lot.packSize > 0 || lot.packLabel) && p.size > 0, full = said ? p.size * p.packs : 0, inIt = SL.pouredIn(App.inventoryNow(), lot);
    const about = [said && lot.quantity < full ? (p.packs > 1 ? `of ${p.packs} packets of ${lot.packLabel && p.grams ? commas(lot.packLabel) : num(p.size)}` : `of a packet of ${lot.packLabel && p.grams ? commas(lot.packLabel) : num(p.size)}`) : '', lot.year ? '' : 'no year', agesOf(lot), lot.supplier, inIt.length ? `${inIt.length} lots in it` : lot.lotNumber ? `lot ${lot.lotNumber}` : '', lot.storageNote].filter(Boolean).join(', ');
    const age = stray ? '' : lotAge(lot, kit.crop, App.planYear());
    return h('div.np-sd-lot', { dataset: { lot: lot.id, ...(at ? { open: '1' } : {}) } },
      h('div.np-sd-line', h('button.np-sd-press', { type: 'button', 'aria-expanded': String(at), 'aria-label': `${holds(lot)}, ${life.toLowerCase()}: change it`, dataset: { hook: 'seed-lot', key: `lot|${lot.id}` }, onclick: () => turn({ lotAt: at ? '' : lot.id }) },
        seed ? root.LRFSeedCount.packet(full > 0 ? Math.min(1, lot.quantity / full) : lot.quantity > 0 ? 1 : 0, 32) : P.icon('tray'),
        h('span.np-sd-w', h('b', holds(lot)), h('small', about), age ? h('small.np-sd-amb', { dataset: { hook: 'seed-lot-age' } }, age) : null),
        h('span', stray ? h('b.np-sd-hot', 'Not counted') : life), P.icon(at ? 'up' : 'down')),
      lot.life === 'ordered' && !stray && kit.rows.some(r => r.short > 0) ? key('It came', () => kit.receiveLot(lot), {}, { hook: 'seed-lot-came', key: `came|${lot.id}` }) : null),
      at && inIt.length ? h('div.np-sd-poured', { dataset: { hook: 'seed-lot-poured' } }, h('small', 'What was poured in'), inIt.map(l => h('div', h('b', l.lotNumber ? `Lot ${l.lotNumber}` : 'No lot number'), h('span', agesOf(l) || 'no year'))),
        h('small', inIt.length > 2 ? 'It goes by the oldest seed and the lowest germination.' : 'It goes by the older seed and the lower germination.')) : null,
      at ? lotEditor(lot, inIt.length > 0) : null,
      stray ? h('div.np-sd-odd', { dataset: { hook: 'seed-lot-stray' } }, h('p', kit.unitChoice(stray, kit.name).said), h('div.np-sd-keys', kit.unitChoice(stray, kit.name).ways.map(w => key(w.words, w.run, {}, { hook: 'seeds-fix', fix: w.fix, key: `fix|${lot.id}|${w.fix}` }))), kit.unitChoice(stray, kit.name).ways.filter(w => w.note).map(w => h('small', w.note))) : null);
  }
  /** One packet, changed where it stands: each field at once, with Undo. */
  function lotEditor(lot, poured) {
    const unit = shownAs(lot.unit), text = (name, value, patch, more = {}) => h('input', { type: 'text', value: value || '', ...more, dataset: { key: `edit|${name}` }, onkeydown: e => { if (e.key === 'Enter') e.target.blur(); }, onchange: e => kit.change(lot, { [patch]: e.target.value }, 'details', more.said) });
    const from = [lot.packLabel, lot.orderNumber ? `order ${lot.orderNumber}` : '', lot.orderDate ? `ordered ${dayAndYear(SL.orderedOn(lot))}` : lot.receivedDate ? `arrived ${dayAndYear(lot.receivedDate)}` : ''].filter(Boolean).map(commas).join(', ');
    const where = P.segment('Where it is', [['usable', 'On hand'], ['ordered', 'On order'], ['excluded', 'Set aside']], lot.life === 'review' ? 'excluded' : lot.life, to => kit.moveLot(lot, to));
    [...where.children].forEach((b, i) => Object.assign(b.dataset, { where: ['usable', 'ordered', 'excluded'][i], key: `where|${i}` }));
    const enter = e => { if (e.key === 'Enter') e.target.blur(); };
    return h('div.np-sd-edit', { dataset: { hook: 'seed-lot-edit', lot: lot.id } },
      h('div.np-sd-keys', where, key('Delete it', () => kit.dropLot(lot), { look: 'quiet' }, { hook: 'seed-lot-delete', key: 'edit|delete' })),
      field(unit === 'g' ? 'Grams' : (kit.units.find(u => u.unit === lot.unit) || { label: 'Amount' }).label, h('input', { type: 'number', min: 0, step: lot.unit === 'g' ? 'any' : 1, value: lot.quantity == null ? '' : lot.quantity, dataset: { hook: 'seed-lot-quantity', key: 'edit|quantity' }, onkeydown: enter, onchange: e => kit.change(lot, { quantity: e.target.value }, 'count', `${e.target.value || 0} counted`) })),
      field('Year', h('input', { type: 'number', min: 1900, max: 2200, step: 1, value: lot.year || '', dataset: { key: 'edit|year' }, onkeydown: enter, onchange: e => kit.change(lot, { year: e.target.value }, 'details', 'packed-for year') })),
      seedUnit(lot.unit) ? field('Germination, %', h('input', { type: 'number', min: 0, max: 100, step: 'any', value: SL.percentOf(lot) == null ? '' : SL.percentOf(lot), dataset: { hook: 'seed-lot-germination', key: 'edit|germination' }, onkeydown: enter, onchange: e => kit.change(lot, { germination: e.target.value }, 'details', 'germination') })) : null,
      poured ? null : field('Lot number', text('number', lot.lotNumber, 'lotNumber', { maxLength: 60, said: 'lot number' })), field('Supplier', text('supplier', lot.supplier, 'supplier', { maxLength: 120, said: 'supplier' }), true),
      field('Where it is kept', text('bin', lot.storageNote, 'storageNote', { maxLength: 80, said: 'storage location' })), from ? h('small', from) : null);
  }

  // ── old packets poured into one ──
  /** The packets that can be poured together: on hand with seed in them, and counted alike. Where a variety has seed by the piece and by weight, the way more of them are counted. */
  function canPour(lots) {
    const held = lots.filter(l => l.life === 'usable' && l.usable === true && seedUnit(l.unit) && seedUnit(shownAs(l.unit)) && Number(l.quantity) > 0), of = unit => held.filter(l => l.unit === unit), seeds = of('seeds'), grams = of('g');
    return grams.length > seeds.length ? grams : seeds;
  }
  function pourForm(lots) {
    const e = state.pour, on = lots.filter(l => e.on.includes(l.id)), enough = on.length > 1, grams = lots[0].unit === 'g', sum = Math.round(on.reduce((n, l) => n + Number(l.quantity), 0) * 1e6) / 1e6, as = SL.pouredAs(on);
    const names = [...new Set(on.flatMap(l => { const inIt = SL.pouredIn(App.inventoryNow(), l); return inIt.length ? inIt : [l]; }).map(l => l.lotNumber).filter(Boolean))];
    const say = h('p.np-sd-say', { role: 'status', 'aria-live': 'polite', dataset: { hook: 'seed-pour-say' } }, e.said);
    const box = h('input', { id: 'scPourAmount', type: 'text', inputmode: grams ? 'decimal' : 'numeric', autocomplete: 'off', value: e.amount == null ? (sum ? String(sum) : '') : e.amount, oninput: ev => { e.amount = ev.target.value; e.said = say.textContent = ''; }, dataset: { hook: 'seed-pour-amount', key: 'pour-amount' } });
    const pour = () => {
      if (state.pour !== e) return;   // the second half of a double press, on a form that is poured and not yet drawn away
      const n = box.value.trim() === '' ? NaN : Number(box.value.replace(/,/g, ''));
      e.said = !enough ? 'Tick two packets or more.' : !(n > 0) || (!grams && !Number.isInteger(n)) ? (grams ? 'Type the grams in the packet now, such as 18.' : 'Type how many seeds are in the packet now.') : '';
      if (e.said) { paint(); const again = host.querySelector('#scPourAmount'); if (enough && again) again.focus({ preventScroll: true }); return; }
      state.pour = null; state.lotAt = ''; state.focus = 'add-packet';
      kit.pourLots(on, n);
    };
    return h('form.np-sd-pour', { novalidate: true, autocomplete: 'off', 'aria-label': `Pour packets of ${kit.name} into one`, dataset: { hook: 'seed-pour' }, onsubmit: ev => { ev.preventDefault(); pour(); } },
      h('header', h('h3', 'Pour into one packet'), key('Cancel', () => turn({ pour: null }, 'pour'), { look: 'quiet' }, { hook: 'seed-pour-cancel', key: 'pour-cancel' })),
      h('div.np-sd-pour-pick', { role: 'group', 'aria-label': 'Packets to pour together' }, lots.map(l => h('button', { type: 'button', 'aria-pressed': String(on.includes(l)), dataset: { hook: 'seed-pour-lot', lot: l.id, key: `pour|${l.id}` },
        onclick: () => { state.pour = { on: on.includes(l) ? on.filter(x => x !== l).map(x => x.id) : [...on, l].map(x => x.id), amount: null, said: '' }; turn({}, `pour|${l.id}`); } },
      h('i', P.icon('check')), h('span', h('b', holds(l)), h('small', [agesOf(l) || 'no year', l.lotNumber ? `lot ${l.lotNumber}` : ''].filter(Boolean).join(', ')))))),
      enough ? field(grams ? 'Grams in it now' : 'Seeds in it now', box) : null,
      enough ? h('div.np-sd-pour-label', { dataset: { hook: 'seed-pour-label' } }, h('small', 'Write on the packet'), h('b', kit.name), agesOf(as) ? h('span', agesOf(as)) : null, names.length ? h('span', `${names.length > 1 ? 'Lots' : 'Lot'} ${listed(names)}`) : null) : null,
      Object.assign(key('Pour into one', null, { look: enough && !kit.auto ? 'go' : undefined }, { hook: 'seed-pour-go', key: 'pour-go' }), { type: 'submit' }), say);
  }

  const LEVEL_SAID = { 1: 'Full', 0.75: 'Three quarters full', 0.5: 'Half full', 0.25: 'A quarter full', 0: 'None' };
  /** The sizes a packet of this unit comes in: four of the supplier's own round the one that is bought, else those Count seed offers. */
  function sizesFor(u) {
    const list = kit.v ? App.packsFor(kit.v).list : [], of = p => (u.unit === 'g' ? p.grams : p.seeds), L = [...new Map(list.filter(p => of(p) > 0 && (u.unit === 'g' || Number.isInteger(of(p)))).map(p => [of(p), { size: of(p), words: u.unit === 'g' ? p.text : num(of(p)) }])).values()].sort((a, b) => a.size - b.size);
    if (L.length <= 4) {
      if (L.length || u.unit === 'g') return L;
      const own = kit.v && kit.v.seedsPerPacket > 0 ? [+kit.v.seedsPerPacket] : [];
      return own.length ? [{ size: own[0], words: num(own[0]) }] : root.LRFSeedCount.SIZES.map(size => ({ size, words: num(size) }));
    }
    const r = kit.rows.find(x => x.stockUnit === u.unit), bought = Math.max(0, ...((r && r.cover && r.cover.items) || []).map(i => of(i.pack) || 0)), at = L.findIndex(x => x.size >= bought), from = Math.max(0, Math.min((bought ? at : 0) - 2, L.length - 4));
    return L.slice(from, from + 4);
  }
  const newEntry = unit => {
    const u = kit.units.find(x => (unit ? x.unit === unit : kit.rows.some(r => r.stockUnit === x.unit && r.short > 0))) || kit.units[0], L = seedUnit(u.shown) ? sizesFor(u) : [];
    return { unit: u.unit, shown: u.shown, size: L.length === 1 ? L[0].size : null, other: '', level: null, amount: '', year: null, older: '', ready: false, said: '' };
  };
  const sizeIn = e => (e.size === 'other' ? Number(String(e.other).replace(/,/g, '')) || 0 : e.size || 0);
  /** What the entry says so far: { quantity, packSize, year }, or null while there is nothing to save. Throws in words. */
  function readEntry(e, u) {
    const size = sizeIn(e), year = e.year === 'older' ? String(e.older).trim() : e.year || '';
    if (year !== '' && !(Number.isInteger(+year) && +year >= 1900 && +year <= 2200)) throw new Error('Type the year as it stands on the packet, such as 2023.');
    if (e.amount.trim() !== '') {
      if (seedUnit(u.shown)) return { quantity: SL.readLeft(e.amount, { size, unit: u.unit, rate: SL.perGram(kit.v) }).quantity, packSize: size, year };
      const n = Number(e.amount.replace(/,/g, ''));
      if (!(Number.isInteger(n) && n > 0)) throw new Error(`Type how many ${u.label.toLowerCase()} there are.`);
      return { quantity: n, packSize: 0, year };
    }
    if (e.level == null || (e.level > 0 && !(size > 0))) return null;
    return { quantity: size ? SL.packetsHold({ size, unit: u.unit }, e.level) : 0, packSize: size, year };
  }
  function entry() {
    const e = state.entry, u = kit.units.find(x => x.unit === e.unit), seed = seedUnit(u.shown), C = root.LRFSeedCount, year = App.planYear(), sizes = seed ? sizesFor(u) : [];
    const say = h('p.np-sd-say', { role: 'status', 'aria-live': 'polite', dataset: { hook: 'seed-lot-say' } }, e.said);
    const isReady = () => { try { return !!readEntry(e, u); } catch (_) { return true; } };
    e.ready = isReady();
    const pressed = (change, at) => { Object.assign(e, change, { said: '' }); turn({}, at); };
    // typing keeps its place: the card is drawn again only when there comes to be, or stops being, something to save, and with a packet's
    // size, which every picture of what is left goes by
    const typed = name => ev => { e[name] = ev.target.value; if (name === 'amount' && e.amount.trim() !== '') e.level = null; e.said = say.textContent = ''; if (name === 'other' || isReady() !== e.ready) paint(); else if (name === 'amount') for (const b of pics ? pics.children : []) b.setAttribute('aria-pressed', 'false'); };
    const save = () => {
      if (state.entry !== e) return;   // the second half of a double press, on a form that is saved and not yet drawn away
      let a = null;
      try { a = readEntry(e, u); } catch (error) { e.said = error.message; }
      if (!a && !e.said) e.said = seed ? 'Press what is left in the packet, or type how much there is.' : `Type how many ${u.label.toLowerCase()} there are.`;
      if (a) {
        state.entry = null; state.focus = 'add-packet';
        const stopped = kit.savePacket(u, a);
        if (!stopped) return;
        state.entry = e; state.focus = null; e.said = stopped;
      }
      paint();
      const box = host.querySelector('#scLotAmount');
      if (box && !a) box.focus({ preventScroll: true });
    };
    const box = (id, name, more) => h('input', { id, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: e[name], oninput: typed(name), ...more });
    const size = sizeIn(e);
    const pics = !seed ? null : C.choices('What is left in it', SL.COUNT_LEVELS.map(f => { const holds = size ? SL.packetsHold({ size, unit: u.unit }, f) : null; return [f, [C.packet(f, 40), f ? (holds == null ? '' : num(holds, u.unit === 'g' && holds < 10 ? 1 : 0)) : 'None'], `${LEVEL_SAID[f]}${f && holds != null ? `, ${num(holds, 1)} ${u.unit === 'g' ? 'grams' : 'seeds'}` : ''}`]; }),
      e.level, f => pressed({ level: e.level === f ? null : f, amount: '' }, `left|${f}`), { pics: true });
    if (pics) for (const b of pics.children) { b.dataset.key = `left|${b.dataset.value}`; b.disabled = !size && +b.dataset.value > 0; }
    const sized = !seed ? null : C.choices('In a full packet', [...sizes.map(x => [x.size, x.words, x.words]), ['other', 'Other', 'Another size']], e.size, x => pressed({ size: e.size === x ? null : x }, x === 'other' ? 'other-size' : `size|${x}`));
    if (sized) for (const b of sized.children) b.dataset.key = `size|${b.dataset.value}`;
    const years = C.choices('Year on the packet', [year, year - 1, year - 2, 'older'].map(y => [y, y === 'older' ? 'Older' : String(y), y === 'older' ? 'Older' : String(y)]), e.year, y => pressed({ year: e.year === y ? null : y }, y === 'older' ? 'older-year' : `year|${y}`));
    for (const b of years.children) b.dataset.key = `year|${b.dataset.value}`;
    const switchTo = kit.units.length > 1 ? P.segment('What it is', kit.units.map(x => [x.unit, x.unit === 'plants' ? plugWord(kit.crop) : x.unit === 'g' ? 'Seed, by weight' : 'Seed']), u.unit, to => turn({ entry: newEntry(to) })) : null;
    if (switchTo) [...switchTo.children].forEach((b, i) => { b.dataset.key = `unit|${kit.units[i].unit}`; });
    return h('form.np-sd-entry', { novalidate: true, autocomplete: 'off', 'aria-label': `Enter a packet of ${kit.name}`, dataset: { hook: 'seed-lot-form', ...(seed ? {} : { plain: '1' }) }, onsubmit: ev => { ev.preventDefault(); save(); } }, switchTo,
      seed ? h('div', h('p', u.unit === 'g' ? 'Weight of a full packet' : 'Seeds in a full packet'), sized, e.size === 'other' ? field(u.unit === 'g' ? 'Grams in it' : 'Seeds in it', box('scLotSize', 'other', { dataset: { key: 'other-size' } })) : null, h('p', 'What is left in it'), pics) : null,
      h('div', field(seed ? 'Or type what there is' : u.label, h('span.np-sd-in-unit', box('scLotAmount', 'amount', { placeholder: seed && size && e.level ? num(SL.packetsHold({ size, unit: u.unit }, e.level), 1) : '', dataset: { hook: 'seed-lot-amount', key: 'amount' } }), h('small', u.unit === 'g' ? 'g' : seed ? 'seeds' : '')), true), h('p', 'Year'), years, e.year === 'older' ? field('The year on it', box('scLotYear', 'older', { inputmode: 'numeric', dataset: { hook: 'seed-lot-year', key: 'older-year' } })) : null,
        Object.assign(key('Save the packet', null, { look: e.ready && !kit.auto ? 'go' : undefined }, { hook: 'seed-lot-add', key: 'save-packet' }), { type: 'submit' }), say));
  }
  function packets() {
    const lots = SL.lotsFor(App.inventoryNow(), kit.stockKey), odd = new Map(kit.rows.flatMap(r => r.odd || []).map(u => [u.lot.id, u])), counted = lots.filter(l => !odd.has(l.id));
    // what was being entered as one thing (seed) is not carried over to another the variety has become since (plugs, or bulbs, which are kept in the same unit)
    if (state.entry && !kit.units.some(u => u.unit === state.entry.unit && u.shown === state.entry.shown)) state.entry = null;
    const pourable = canPour(counted);
    if (state.pour && pourable.length < 2) state.pour = null;
    if (!lots.length && !state.entry) state.entry = newEntry();
    // totals are kept by unit: seeds, grams and plants are never added together
    const sum = (life, unit) => counted.filter(l => lifeSaid(l) === life && l.unit === unit).reduce((n, l) => n + (Number(l.quantity) || 0), 0);
    const said = life => [...new Set(counted.map(l => l.unit))].filter(unit => sum(life, unit)).map((unit, i) => `${counted.some(l => l.about === true && l.unit === unit && lifeSaid(l) === life && Number(l.quantity) > 0) ? (i ? 'about ' : 'About ') : ''}${kit.stockDisplay(sum(life, unit), shownAs(unit))}`).join(' and ');
    const inv = App.inventoryNow(), count = (inv.counts || {})[SL.countId(inv, App.planYear())], none = !!count && kit.units.some(u => (count.rows || {})[`${kit.stockKey}|${u.unit}`]);
    const total = !lots.length ? (none ? 'None, as counted' : 'Nothing entered') : [said('On hand') ? `${said('On hand')} on hand` : '', said('On order') ? `${said('On order')} on order` : ''].filter(Boolean).join(', ') || (counted.length ? 'None on hand' : 'None counted');
    const more = () => key('Enter another packet', () => turn({ entry: newEntry() }, kit.bar ? '' : 'amount'), {}, { hook: 'seeds-add-lot', key: 'add-packet' });
    return h('section.np-sd-sec', { dataset: { hook: 'seed-card-lots' } }, h('header', h('h3', 'What you have'), h('span', { dataset: { hook: 'seed-card-stock' } }, total)), state.pour ? [pourForm(pourable), lots.filter(l => !pourable.includes(l)).map(l => lotRow(l, odd.get(l.id)))] : lots.map(l => lotRow(l, odd.get(l.id))),
      state.pour ? null : state.entry ? [lots.length ? h('header', h('h3', 'Another packet'), key('Cancel', () => turn({ entry: null }, 'add-packet'), { look: 'quiet' }, { hook: 'seed-lot-cancel', key: 'cancel-packet' })) : null, entry()]
        : pourable.length < 2 ? more() : h('div.np-sd-keys', more(),
          // two are what is poured nearly always; of more, which ones is for the grower to say
          key('Pour into one', () => turn({ pour: { on: pourable.length === 2 ? pourable.map(l => l.id) : [], amount: null, said: '' }, lotAt: '' }, 'pour-cancel'), {}, { hook: 'seed-pour-open', key: 'pour' })));
  }

  // ── when it is sown: a line a day, in the order things are needed ──
  /**
   * The variety's plantings by the day each is needed (a sowing by its sowing day, plugs by the day they go out), from its lines'
   * own plantings: so the days add up to the lines. Seed on hand, then on order, is counted against the days in order. A day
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
  // a numbered bed reads as it is said: "South Field 15", and "House A, bed 1" under cover
  const placeName = b => commas(App.bedLabel(b)).replace(/, (?=\d)/, (App.state.engine.gardenOf(b) || {}).type === 'field' ? ' ' : ', bed ');
  function placesOf(d) {
    const eng = App.state.engine, beds = new Map();
    for (const it of [...d.items, ...d.recorded]) if (it.r && it.r.b && App.shows(eng).bed(it.r.b)) beds.set(it.r.b.id, it.r.b);
    const list = [...beds.values()];
    if (list.length <= 1) return list.length ? placeName(list[0]) : '';
    const gardens = [...new Set(list.map(b => (eng.gardenOf(b) || {}).name || 'Garden'))];
    return gardens.length === 1 ? `${gardens[0]}, ${list.length} places` : `${list.length} places in ${gardens.length} gardens`;
  }
  /** Is seed in for a planting, all of it or the first rows? */
  const seedIn = s => !!s && (s.sown || !!s.begun);
  /**
   * Seed or plugs for the plantings given (every planting of a day, or one planting), in one step with one Undo: each written as a
   * planting's own word was always written. A planting with work recorded is left as it is. `when` names them in the answer.
   */
  async function setFrom(items, to, when) {
    const eng = App.state.engine, ops = [], sows = [];
    let plants = 0;
    for (const it of items) {
      const cur = eng.planting(it.p.id), c = cur && eng.calc(cur), s = cur && App.sowingOf(cur);
      if (!c || !kit.canChoose(cur, c) || seedIn(s) || kit.fromOf(cur) === to) continue;   // work recorded on it: left as it is
      // the crop's own word (as the planting holds its crop) needs nothing written; anything else is the planting's
      const plain = { ...cur }; delete plain.startedFrom;
      ops.push({ before: cur, after: kit.fromOf(plain) === to ? plain : { ...plain, startedFrom: to } });
      plants += Math.ceil(c.plants * (1 + (+App.state.plan.settings.buffer || 0) / 100) - 1e-9);
      if (c.sow) sows.push(c.sow);
    }
    if (!ops.length) return;
    const word = plugWord(kit.crop).toLowerCase(), first = eng.calc(ops[0].before);
    const what = to === 'plant' ? `bought in, ${num(plants)} ${word} to buy${sows.length ? `, no sowing on ${day(sows[0])}` : ''}, out ${day(first.field)}` : 'sown from seed';
    if (await App.revise(`${kit.name}, ${when(ops.length)}: ${what}`, ops)) kit.redraw();
  }
  const KIND = { seed: 'sown', plant: 'bought in', kept: 'kept as planned' };
  /** Seed or plugs, as one switch. what: its name for a reader; now: what is pressed; press(id); fixed: work is recorded, so it cannot be turned. */
  function fromSwitch(what, now, press, data, fixed) {
    const el = P.segment(what, [['seed', 'Seed'], ['plant', plugWord(kit.crop)]], now, press);
    [...el.children].forEach((b, i) => { const id = ['seed', 'plant'][i]; b.dataset.to = id; b.dataset.key = `${data.hook}|${data.day || data.planting}|${id}`; b.disabled = !!fixed && now !== id; });
    Object.assign(el.dataset, data);
    return el;
  }
  /** The day's switch: every planting of the day at once. Pressed only when its plantings agree; a line says when they do not. */
  function daySwitch(d) {
    const items = d.items.filter(it => App.shows().planting(it.p)), choose = items.filter(it => kit.canChoose(it.p, it.r) && !seedIn(App.sowingOf(it.p)));
    if (!choose.length) return null;
    const froms = choose.map(it => kit.fromOf(it.p)), now = froms.every(x => x === froms[0]) ? froms[0] : 'mixed', word = plugWord(kit.crop);
    const when = n => (!d.date ? 'no date yet' : n === 1 ? day(d.date) : `${n} plantings of ${day(d.date)}`);
    const el = fromSwitch(`${kit.name}, ${d.date ? day(d.date) : 'no date'}: every planting started from`, now, id => setFrom(items, id, when), { hook: 'day-from', from: now, day: d.key, plantings: choose.map(it => it.p.id).join(' ') });
    let note = null;
    if (now === 'kept') note = h('small', { dataset: { hook: 'day-from-kept' } }, `Kept as planned: sown here, its ${num(choose.reduce((s, it) => s + Math.ceil(it.r.plants), 0))} plants counted. Seed or ${word} sets it.`);
    // each kind named for what it is: sown, bought in, kept as planned
    else if (now === 'mixed') note = h('small', { dataset: { hook: 'day-from-mixed' } }, `Mixed: ${['seed', 'plant', 'kept'].map(k => [k, froms.filter(x => x === k).length]).filter(([, n]) => n).map(([k, n]) => `${num(n)} ${KIND[k]}`).join(', ')}. Seed or ${word} sets them all.`);
    return h('div.np-sd-line', h('span.np-sd-w', d.items.length > 1 ? 'Every planting of the day from' : 'Started from', note), kit.fromHelp(), el);
  }
  /** One planting's own switch: Seed or Plugs for that planting alone, one step, one Undo. With work recorded it shows how it stands and takes no press. */
  function plantingSwitch(it) {
    const p = App.state.engine.planting(it.p.id) || it.p, c = it.r;
    if (!kit.canChoose(p, c)) return { el: null, note: '' };
    const s = App.sowingOf(p), now = kit.fromOf(p);
    return { el: fromSwitch(`${kit.name}, ${day(c.field)}: started from`, now, id => setFrom([it], id, () => day(c.field)), { hook: 'planting-from', from: now, planting: p.id }, seedIn(s)),
      note: now === 'kept' ? `Kept as planned: sown here${c.plannedSow ? ` ${day(c.plannedSow)}` : ''}, with ${num(Math.ceil(c.plants))} plants counted on Seed. Seed counts its seed instead, and ${plugWord(kit.crop)} buys its plants.` : '' };
  }
  /** A planting: where it stands, its own switch, its sowing recorded or taken back, and the way to it on the map. alone: the only one of its day, whose switch is the day's. */
  function plantingRow(it, alone) {
    const p = it.p, c = it.r, s = App.sowingOf(p), sowing = state.sowOpen === p.id, eng = App.state.engine, sw = alone ? { el: null, note: '' } : plantingSwitch(it);
    return [h('div.np-sd-line', { dataset: { hook: 'seed-planting', planting: p.id } },
      h('span.np-sd-w', h('b', { dataset: { hook: 'seed-planting-place' } }, placeName(c.b)), h('small', `in from ${day(c.field)}, first pick ${day(c.first)}${eng.pinned(p) ? ', days of its own' : ''}`), sw.note ? h('small', { dataset: { hook: 'planting-from-kept' } }, sw.note) : null), sw.el,
      s ? key(s.sown ? (s.kind === 'sow' ? 'Sown' : 'Planted') : s.kind === 'sow' ? 'Record sowing' : 'Record planting', () => turn({ sowOpen: sowing ? '' : p.id }), { icon: s.sown ? 'tick' : undefined, on: sowing ? true : undefined }, { sowfor: p.id, key: `sow|${p.id}` }) : null,
      key('', () => { App.setView('map'); App.setDate(c.field); App.select({ type: 'planting', id: p.id }); }, { icon: 'map', look: 'quiet', label: 'Show on the map' }, { hook: 'seed-planting-map', key: `map|${p.id}` })),
    sowing ? root.LRFPanels.sowingBox(p) : null];
  }
  function dayWord(d) {
    const said = (word, hot) => h(hot ? 'b.np-sd-hot' : 'span', { dataset: { hook: 'seed-day-word' } }, word);
    if (d.done) return said('Recorded');
    const s = d.cover.find(c => c.short > 0);
    return s ? said(`${measure(s.r, kit.v).txt(s.short)} short`, d.date && kit.near(d.date)) : said(d.cover.some(c => c.order > 0) ? 'On order' : 'Enough');
  }
  function dayRow(d) {
    const open = state.dayOpen === d.key, sow = d.items.concat(d.recorded).some(it => it.r && it.r.sow && d.date && +it.r.sow === +d.date), sh = App.shows();
    const amount = d.done ? plural(d.recorded.length, 'planting') : [...d.need].map(([r, x]) => { const u = measure(r, kit.v); return `${u.txt(x)} ${u.word}`; }).join(', ');
    const all = [...d.items, ...d.recorded].filter(it => sh.planting(it.p));
    // what the day needs and is short of, by unit, to add up against the list's line ("seeds=216 plants=66")
    const byUnit = list => list.map(([r, x]) => `${r.unit}=${x}`).join(' ');
    return h('div.np-sd-day', { dataset: { hook: 'seed-day', day: d.key, done: String(d.done), plantings: all.map(it => it.p.id).join(' '), need: byUnit([...d.need]), short: byUnit((d.cover || []).map(c => [c.r, c.short])), ...(open ? { open: '1' } : {}) } },
      h('button.np-sd-press', { type: 'button', 'aria-expanded': String(open), dataset: { hook: 'seed-day-open', key: `day|${d.key}` }, onclick: () => turn({ dayOpen: open ? '' : d.key, sowOpen: '' }) },
        h('b', d.date ? longDay(d.date) : 'No date yet'), h('span.np-sd-amount', { dataset: { hook: 'seed-day-amount' } }, amount), h('span.np-sd-w', { dataset: { hook: 'seed-day-place' } }, sow || !d.date ? placesOf(d) : [placesOf(d), 'planted out'].filter(Boolean).join(', ')), dayWord(d), P.icon(open ? 'up' : 'down')),
      open ? h('div.np-sd-opened', d.done ? null : daySwitch(d), all.sort((a, b) => a.r.field - b.r.field).map(it => plantingRow(it, all.length === 1 && !d.done))) : null);
  }
  const dayListed = () => { const sh = App.shows(); return dayList(kit.rows).filter(d => sh.all || [...d.items, ...d.recorded].some(it => sh.planting(it.p))); };
  function sowings(days) {
    const eng = App.state.engine, sh = App.shows(eng), waiting = days.filter(d => !d.done), shown = state.all ? days : waiting.slice(0, SHOWN);
    // every planting is reachable here: those with no day to sow or go out (a stand in place, one marked failed and never sown, one of an
    // earlier season) stand under the days, as the plan's list gave them
    const dated = new Set(days.flatMap(d => [...d.items, ...d.recorded].map(it => it.p.id)));
    const also = App.state.plan.plantings.filter(p => (kit.v ? p.varietyId === kit.v.id : p.cropId === kit.crop.id && !p.varietyId) && !dated.has(p.id) && sh.planting(p)).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r).sort((a, b) => a.r.field - b.r.field);
    if (!days.length && !also.length) return null;
    const seed = kit.rows.some(r => seedUnit(r.unit)), more = days.length > shown.length;
    return h('section.np-sd-sec', { dataset: { hook: 'seed-card-days' } }, h('header', h('h3', seed ? 'When it is sown' : 'When it goes out'), !waiting.length ? h('span', days.length ? 'All recorded' : 'Nothing left to sow') : null), shown.map(dayRow),
      more || (state.all && days.length > SHOWN) ? key(state.all ? 'Only the next' : `All ${plural(days.length, 'day')}`, () => turn({ all: !state.all }), { look: 'quiet' }, { hook: 'seed-days-all', key: 'all-days' }) : null,
      also.length ? h('div.np-sd-also', { dataset: { hook: 'seed-also' } }, h('header', h('h3', 'Also in the plan'), h('span', num(also.length))), also.map(it => plantingRow(it))) : null);
  }

  // ── its days, its record, what it is sold in, and what could stand in for it ──
  const BASIS = { seed: ' from seed', direct: ' from direct seeding', transplant: ' from transplanting' };
  function detailsOf() {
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
      [App.nurseryWord('Days in nursery'), '', nursery],
      ['In-row spacing', v.inRow > 0 ? `${num(v.inRow, 2)} in` : '', e && e.inRow ? `${num(e.inRow, 2)} in` : ''],
      ['Rows per bed', v.rowsPerBed != null && v.rowsPerBed !== '' ? String(v.rowsPerBed) : '', crop && crop.rowsPerBed != null && crop.rowsPerBed !== '' ? String(crop.rowsPerBed) : 'as wide as the bed takes'],
      ['Germination', v.germ > 0 ? `${num(v.germ)}%` : '', e && e.germ > 0 ? `${num(e.germ)}%` : `${num(+(plan.settings && plan.settings.germ) || 85)}%`],
      ['Seeds a packet', v.seedsPerPacket > 0 ? num(v.seedsPerPacket) : '', ''],
      ['Seeds an ounce', v.seedsPerOz > 0 ? num(v.seedsPerOz) : '', v.seedsPerLb > 0 ? `${num(Math.round(v.seedsPerLb / 16))}, from a pound` : ''],
      ['Notes', g(v.notes), '']];
  }
  const line = (name, value) => h('div.np-sd-kv', h('span', name), value);
  function theDays() {
    const { v } = kit, basis = v.catalogMaturityBasis || 'unspecified', site = SL.hostOf(v.url), said = kit.daysText(v);
    let inBed = '';
    try { const list = kit.planningDays(v); inBed = list.length ? plural((list.find(x => x.env === 'field') || list[0]).days, 'day') : ''; } catch (_) { inBed = ''; }
    const count = v.catalogDtm ? h('select', { name: 'from', 'aria-label': `${v.name}: days counted from`, dataset: { key: 'card-from', ...(kit.noStart(v) ? { unsaid: '1' } : {}) }, onchange: e => kit.setStart(e.target.value) }, [['unspecified', 'as the crop'], ['seed', 'seeding'], ['direct', 'direct seeding'], ['transplant', 'transplanting']].map(([id, words]) => h('option', { value: id, selected: id === basis }, words))) : null;
    return h('section.np-sd-sec', { dataset: { hook: 'seed-card-record' } }, h('header', h('h3', 'Days')), said ? line('To first pick', h('b', said)) : null, count ? line('Counted from', count) : null, inBed ? line('In the bed', h('b', inBed)) : null,
      site ? line('Supplier’s page', h('a', { href: v.url, target: '_blank', rel: 'noopener noreferrer', dataset: { hook: 'seeds-supplier-page' } }, site)) : null,
      h('button.np-sd-press', { type: 'button', 'aria-expanded': String(state.details), dataset: { hook: 'seed-card-details-open', key: 'details' }, onclick: () => turn({ details: !state.details, editing: false }) }, h('span.np-sd-w', 'Code, germination, notes'), P.icon(state.details ? 'up' : 'down')),
      state.details ? details() : null);
  }
  function details() {
    if (state.editing) {
      // what is typed in the form is kept while the rest of the card is drawn again
      if (!state.form || state.form.of !== kit.v) state.form = { of: kit.v, nodes: kit.editForm(() => { state.form = null; turn({ editing: false }, 'edit-details'); }) };
      return h('div.np-sd-opened', state.form.nodes);
    }
    state.form = null;
    return h('div.np-sd-opened', h('dl', { dataset: { hook: 'seed-card-details' } }, detailsOf().map(([label, mine, follows]) => [h('dt', label), h('dd', { dataset: { hook: 'seed-card-detail', held: mine ? 'own' : follows ? 'follows' : 'none' } }, mine ? h('b', mine) : follows || '–')])),
      h('p', `What is not bold follows ${kit.crop ? kit.crop.name : 'the crop'} or the whole farm.`), key('Edit', () => turn({ editing: true }), {}, { hook: 'seed-card-edit', key: 'edit-details' }));
  }
  function boughtIn() {
    const b = kit.bought, v = kit.v;
    if (!b) return null;
    const lot = h('input', { type: 'text', inputmode: 'numeric', value: b.lot, placeholder: 'Not set', dataset: { hook: 'buy-lot', key: 'buy-lot' }, onkeydown: e => { if (e.key === 'Enter') e.target.blur(); }, onchange: e => { if (!b.setLot(e.target.value.trim())) e.target.value = b.lot; } });
    const from = h('input', { type: 'text', maxLength: 120, value: b.from, placeholder: b.hint, dataset: { hook: 'buy-from', key: 'buy-from' }, onkeydown: e => { if (e.key === 'Enter') e.target.blur(); }, onchange: e => b.setFrom(e.target.value.trim()) });
    return h('section.np-sd-sec', { id: 'sdBuy', dataset: { hook: 'buy-box' } }, h('header', h('h3', 'Bought in')), h('div.np-sd-two', field('Bought from', from), field(`Sold in lots of (${b.unit})`, lot)));
  }
  /** The sizes the supplier sells, and which of them covers what is short. */
  function sizes() {
    // the list the answer was worked out from, so the sizes it chose can be marked
    const { v, crop } = kit, r = kit.rows[0], c = r && r.cover, L = (c && c.sizes) || App.packsFor(v), picked = new Map(((c && c.items) || []).map(i => [i.pack, i.n])), n = L.list.length + L.unsized.length, from = kit.supplier || 'The supplier', short = r && r.short > 0;
    if (r && !seedUnit(r.unit) && !n) return null;
    const notes = [];
    if (!n) notes.push(v.seedsPerPacket > 0 ? `Its page gives a packet of ${num(v.seedsPerPacket)} and no other size.` : v.url ? 'None on file. Reading its page again brings them in.' : 'Entered by hand, so there is no list. Its packet can be typed under Seeds a packet.');
    else if (c && c.how === 'unsized') notes.push(`${from}’s page gives no seed count for its packet. Type it under Seeds a packet, and it is weighed against the other sizes.`);
    else if (short && r.unit === 'seeds' && L.list.length && L.list.every(p => !p.seeds)) notes.push('These are weights, and the page gives no seeds an ounce. Type it under Seeds an ounce, and the plan can say which is enough.');
    if (n && L.list.some(p => p.worked === 'seeds')) notes.push('Seeds in a weight are worked out from the page’s seeds an ounce or a pound, which is an average.');
    notes.push(...L.notes);
    const row = (p, words) => h('div.np-sd-kv', { dataset: { ...(p.text ? { size: p.text } : {}), ...(picked.has(p) ? { on: '1' } : {}) } }, h('span', picked.has(p) ? h('b', `${num(picked.get(p))} × `) : null, words, p.repaired ? ' †' : '', p.worked === 'seeds' ? `, about ${num(p.seeds)} seeds` : ''), h('span', p.price != null ? h('b', SL.money(p.price)) : 'no price', p.price != null && p.seeds ? h('small', `${SL.money(p.price / p.seeds * 1000)} a thousand`) : null));
    return h('section.np-sd-sec', { id: 'sdSizes' }, h('button.np-sd-press', { type: 'button', 'aria-expanded': String(state.sizes), dataset: { hook: 'seed-card-sizes', key: 'sizes' }, onclick: () => turn({ sizes: !state.sizes }) }, h('h3.np-sd-w', 'Sizes it is sold in'), n ? h('span', num(n)) : null, P.icon(state.sizes ? 'up' : 'down')),
      state.sizes ? h('div.np-sd-opened', L.list.map(p => row(p, commas(p.text))), L.unsized.map(p => row(p, 'packet, count not given')), notes.map(text => h('p', { dataset: { hook: 'seed-size-note' } }, text)), n ? h('p', 'Prices are as its page gave them when it was last read.') : null,
        n && L.list.some(p => p.repaired) ? h('p', '† A size put right from what the page prints.') : null) : null,
      kit.sowFromSeed ? h('div.np-sd-odd', h('p', `${from} sells ${v.name} as seed, but ${crop.name} is set to bought-in plants, so the plan counts plants and asks for no seed.`), key(`${crop.name} is sown from seed`, kit.sowFromSeed, {}, { fix: 'seed', hook: 'seeds-fix', key: 'fix-seed' })) : null);
  }
  /** Seed of the crop that is on hand already and could be sown in this one's place; or, for one with no planting, what it could stand in for. */
  function standIns() {
    const row = (v, words, name, press, data) => h('div.np-sd-line', { dataset: data }, P.tile({ varietyId: v.id, color: kit.crop && App.state.engine.cropColor(kit.crop), label: v.name }), h('span.np-sd-w', h('b', v.name), h('small', words)), key(name, press, {}, { key: `stand|${v.id}` }));
    const use = kit.offers, forThese = kit.standIn();
    return [use.length ? h('section.np-sd-sec', { dataset: { hook: 'shelf-offers' } }, h('header', h('h3', 'Could stand in')), use.map(x => row(x, `${num(x.have)} on hand, ${commas(x.text)}`, 'Use it', x.open, { hook: 'shelf-offer', offer: x.id }))) : null,
      forThese.length ? h('section.np-sd-sec', { dataset: { hook: 'shelf-standin' } }, h('header', h('h3', 'Could stand in for')), forThese.map(x => row(x.from, commas(x.offer.text), 'Use it there', x.open, { hook: 'shelf-standin-item', variety: x.from.id }))) : null];
  }

  // ── where it grows: a bar to a planting, a line to a bed ──
  /** Spans of days, soonest first, with those that touch or overlap made one. */
  function joined(spans) {
    const out = [];
    for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) { const last = out[out.length - 1]; if (last && a <= last[1]) last[1] = b > last[1] ? b : last[1]; else out.push([a, b]); }
    return out;
  }
  function onTheFarm() {
    const eng = App.state.engine, sh = App.shows(eng), beds = new Map();
    for (const p of App.state.plan.plantings) {
      if ((kit.v ? p.varietyId !== kit.v.id : p.cropId !== kit.crop.id || p.varietyId) || !sh.planting(p)) continue;
      const r = eng.calc(p);
      if (!r || !E.validDate(r.first) || !E.validDate(r.last)) continue;
      const id = r.b.id, at = beds.get(id) || { b: r.b, L: [] };
      at.L.push({ p, start: r.sow && r.sow < r.field ? r.sow : r.field, field: r.field, first: r.first, last: r.last });
      beds.set(id, at);
    }
    const all = [...beds.values()].sort((a, b) => Math.min(...a.L.map(x => +x.start)) - Math.min(...b.L.map(x => +x.start)));
    if (!all.length) return null;
    const days = all.flatMap(x => x.L), from0 = new Date(Math.min(...days.map(x => +x.start))), to0 = new Date(Math.max(...days.map(x => +x.last)));
    // the months of its own season, and never fewer than six, so a short crop does not fill the year
    const from = new Date(from0.getFullYear(), from0.getMonth(), 1), months = Math.max(6, (to0.getFullYear() - from.getFullYear()) * 12 + to0.getMonth() - from.getMonth() + 1), to = new Date(from.getFullYear(), from.getMonth() + months, 1);
    const at = d => Math.max(0, Math.min(100, (d - from) / (to - from) * 100)), step = months > 12 ? 2 : 1, piece = (cls, a, b) => h(`i.${cls}`, { style: { left: `${at(a).toFixed(2)}%`, width: `${Math.max(0, at(b) - at(a)).toFixed(2)}%` } });
    const shown = state.places ? all : all.slice(0, PLACES), dayOr = (a, b) => (+a === +b ? day(a) : `${day(a)} to ${day(b)}`);
    return h('section.np-sd-farm', { dataset: { hook: 'seed-card-farm' } }, h('h3', 'On the farm'), h('div.np-sd-months', Array.from({ length: Math.ceil(months / step) }, (_, i) => new Date(from.getFullYear(), from.getMonth() + i * step, 1)).map(d => h('span', { style: { left: `${at(d).toFixed(2)}%` } }, d.toLocaleDateString('en-US', { month: 'short' })))),
      shown.map(({ b, L }) => {
        const words = L.map(x => `in from ${day(x.field)}, picked ${dayOr(x.first, x.last)}`).join('; '), pick = joined(L.map(x => [x.first, E.addDays(x.last, 1)])), grow = joined(L.map(x => [x.field, E.addDays(x.last, 1)]));
        // sowings that follow one another in a place are one bar there: seedlings in trays are drawn only until the first of them goes in
        const wait = L.filter(x => x.start < x.field && x.field <= grow[0][0]).map(x => [x.start, x.field]);
        return [h('b', { title: placeName(b) }, placeName(b)), h('div.np-sd-season', { role: 'img', 'aria-label': words, title: words }, joined(wait).map(x => piece('wait', ...x)), grow.map(x => piece('grow', ...x)), pick.map(x => piece('pick', ...x)))];
      }),
      all.length > PLACES ? key(state.places ? 'Fewer places' : `${plural(all.length - PLACES, 'more place')}`, () => turn({ places: !state.places }), { look: 'quiet' }, { hook: 'seed-card-places', key: 'places' }) : null);
  }

  // ── the card ──
  /** Draw it from what it was last given, the keyboard and the scroll where they were. */
  function paint() {
    const el = host.contains(document.activeElement) ? document.activeElement : null, k = state.focus || (el && el.dataset.key) || '', caret = el && !state.focus && /^(INPUT|TEXTAREA)$/.test(el.tagName) && el.type !== 'number' ? [el.selectionStart, el.selectionEnd] : null;
    const was = host.querySelector('.np-sd-in'), top = was && was.closest('[data-card]') && was.closest('[data-card]').dataset.card === state.id ? was.scrollTop : 0, { v, swapSaid } = kit;
    const days = dayListed();
    const left = packets();   // first: an entry that is ready takes the green key from the answer
    const right = v ? [theDays(), boughtIn(), sizes(), standIns()] : null;
    add(clear(host), h('article.np-sd-card', { dataset: { hook: 'seed-card', card: state.id, ...(v ? { variety: v.id } : { crop: kit.crop && kit.crop.id }) } }, head(), h('div.np-sd-in',
      swapSaid ? h('div.np-sd-line.np-sd-swap', { role: 'status', dataset: { hook: 'swap-said' } }, h('span.np-sd-w', swapSaid.text), swapSaid.undo ? key('Undo', swapSaid.undo, {}, { hook: 'swap-undo', key: 'swap-undo' }) : null) : null,
      h('div.np-sd-cols', h('div', answer(days), left, sowings(days)), right ? h('div', right) : null), onTheFarm())));
    host.querySelector('.np-sd-in').scrollTop = top;
    const asked = !!state.focus;
    state.focus = '';
    const again = el && el.isConnected && !asked ? el : k && host.querySelector(`[data-key="${CSS.escape(k)}"]`);   // a form's own boxes are kept, and stand there again
    if (!again) return;
    again.focus({ preventScroll: true });
    if (caret && again.setSelectionRange) try { again.setSelectionRange(...caret); } catch (_) { /* a field that holds no caret */ }
  }
  /** The card of one variety, or of a crop with none chosen, drawn into `el`. `k` is what js/seeds.js hands over: its lines and the page's own steps. */
  function draw(el, k) {
    host = el;
    kit = k;
    const id = k.stockKey;
    if (state.id !== id) state = fresh(id);
    paint();
  }
  const close = () => { state.menu = false; };
  // on the click and not as the pointer goes down, and drawn a moment after it: drawing at once would take away the key that is being pressed
  const menuGone = () => { if (host && host.querySelector('.np-sd-pop > .np-pop')) paint(); };
  document.addEventListener('click', e => { if (state.menu && !(e.target.closest && e.target.closest('.np-sd-pop'))) { state.menu = false; requestAnimationFrame(menuGone); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.menu && host && host.contains(e.target)) { e.stopPropagation(); turn({ menu: false }, 'card-more'); } }, true);
  root.LRFSeedCard = { draw, dayList, close };
})(window);
