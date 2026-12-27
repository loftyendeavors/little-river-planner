/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — a crop's other products, on its card of the page Crops.
 *
 * A crop's own line is the first thing it sells. Each other product stands under "Harvest and sale" as a part of its own: where it
 * comes from, its unit, price, yield and picking. There are three kinds, and "Add another product" asks which:
 *
 *   everything from one place   every planting there is sold as this, and no longer as the crop's own line
 *   a share of each bed         a part of each bed is grown for it
 *   a share of the harvest      a part of the crop's own harvest is packed as it, so many to one or so much each
 *
 * The last kind is the same harvest sold another way, so it is a line of the "Sold by" table under the crop's name and not a part
 * here. A second unit (a bunch, and by the lb too) is one of these with no name but its unit's: "Add a unit" (#599).
 *
 * A product counts for nothing until every figure it needs is in; until then the crop is forecast exactly as before, and the part
 * says what it waits on. It holds no figure of its own: a box reads engine.thingsOf and writes through App.setThing, which says
 * what a change does to projected revenue. Drawn by js/cropview.js, which hands over its own parts (`line`, `box`, `pick`).
 */
(function (root) {
  'use strict';
  let App = root.LRFApp;   // or the plan with what waits for Save in it, while js/cropview.js draws and writes there (`on`)
  const UI = root.LRFUI, F = root.LRFForecast, D = root.LRFCropData;
  const { h, num } = UI;
  const { PLACE, SHORT } = D;
  const PATTERN = { weekly: 'Gradually', once: 'Clear', spread: 'On demand' };
  const KIND = { bed: 'A share of each bed', harvest: 'A share of the harvest', place: 'Everything from one place' };
  const fig = n => root.LRFCropCheck.fig(n);
  const plural = D.plural;
  const one = unit => unit === 'each' ? 'single one' : unit;
  const many = unit => unit === 'each' ? '' : F.unitWord(2, unit) || unit;
  const shown = (eng, t) => t.from !== 'place' || t.place !== 'tower' || App.shows(eng).towers;
  /** The other products of a crop that the page draws. */
  const list = (eng, c) => (c.micro || eng.isCoverCrop(c) ? [] : eng.thingsOf(c.id).filter(t => shown(eng, t)));

  /** The one figure that turns a unit into another: the words for its line, the unit after it, the figure in it, and the question it answers. */
  function helper(t) {
    if (t.from !== 'harvest') return t.counted ? { label: `A ${one(t.counted)} weighs`, unit: t.unit, value: t.weighs } : null;
    const good = t.of === t.source;   // a figure typed while the crop was sold by another unit is not read as one for this unit
    if (t.way === 'weighs') return { label: `A ${one(t.source)} weighs`, unit: t.unit, value: good ? t.weighs : null, ask: `What does a ${one(t.source)} weigh?` };
    const weighed = App.state.engine.WEIGHED.includes(t.source);
    const holds = t.unit === 'bouquet' ? 'take' : 'hold';
    return { label: weighed ? `A ${one(t.unit)} weighs` : `A ${one(t.unit)} ${holds}s`, unit: weighed ? t.source : many(t.source), value: good ? t.holds : null,
      ask: weighed ? `What does a ${one(t.unit)} weigh?` : `How many ${many(t.source) || 'of them'} does a ${one(t.unit)} ${holds}?` };
  }

  /** The parts of the sheet for a crop's other products, and the way to add one. `kit`: the sheet's own { line, box, pick }. */
  function parts(m, kit) {
    const { c, hc } = m, eng = App.state.engine;
    if (hc.micro || m.cover) return [];
    return [...list(eng, c).filter(t => t.from !== 'harvest').map(t => part(eng, m, t, kit)),
      m.lines.length ? null : h('p.np-cr-add', addUnit(m)),
      h('button.np-key.np-cr-more', { type: 'button', 'data-look': 'quiet', dataset: { hook: 'cd-add-product' }, onclick: () => ask(m) }, 'Add another product')];
  }

  // ───────────────────────── one harvest, sold by more than one unit ─────────────────────────
  const BASE = ['each', 'bunch', 'lb', 'pint', 'quart', 'clamshell', 'head', 'stem'];
  /** The units a crop is not sold by yet. `but`: one that stays in the list, for the menu of the line that has it. */
  function unitsLeft(m, but) {
    const taken = new Set([m.hc.unit.value, ...m.lines.filter(line => line.t && !line.name).map(line => line.unit)]);
    return [...new Set([...BASE, m.hc.unit.fallback, but].filter(Boolean))].filter(u => u === but || !taken.has(u));
  }
  /** Sell the crop by one more unit. It opens the crop, where what it waits on is asked, and goes to the new line's price. `at`: 'row' or 'sold'. */
  function sellAlso(m, unit, at) {
    let id = false;
    root.LRFCropView.leave(m.id, () => {
      root.LRFCropView.open(m.id);
      id = App.addThing(m.id, { name: D.soldName(unit), from: 'harvest', unit });
      if (id) root.LRFCropView.focusNext(`${at}|${m.id}|${id}|price`);
    });
    return !!id;
  }
  function addUnit(m) {
    return h('select.np-cr-f', { 'aria-label': `Another unit for ${m.c.name}`, title: 'Sell part of the harvest by another unit, at a price of its own', dataset: { key: `unit+|${m.id}`, hook: 'cd-add-unit' },
      onchange: e => { const to = e.target.value; if (to) root.LRFCropView.act(() => sellAlso(m, to, 'sold')); } },
      h('option', { value: '' }, 'Add a unit'), unitsLeft(m).map(u => h('option', { value: u }, u)));
  }
  /** A step on one line but the first. Its answer is on the page, with Undo, and no window asks. */
  function step(m, t, change, what, more) {
    return App.setThing(m.id, t.id, change, `${m.c.name}${D.isUnit(t) ? '' : ' ·'} ${t.name}: ${what}`, { still: true, more });
  }
  function setUnit(m, t, to) {
    if (to === 'remove') return App.removeThing(m.id, t.id);
    return step(m, t, { unit: to, ...(D.isUnit(t) ? { name: D.soldName(to) } : {}) }, `now ${to === 'each' ? 'sold each' : `sold by the ${to}`}`, 'no figure is converted: check its price');
  }
  const setShare = (m, t, n) => step(m, t, { share: n }, n == null ? 'its share emptied' : `${fig(n)}% of the harvest`);
  /** The price of a line but the first, for the table and for the list. */
  function priceBox(m, line, at, box) {
    const t = line.t;
    return box({ key: `${at}|${m.id}|${t.id}|price`, value: t.price, mine: t.price, money: true, ph: 'to set', label: `${m.c.name} ${t.name}, price`, save: n => step(m, t, { price: n }, n == null ? 'price emptied' : `$${n.toFixed(2)} ${t.unit === 'each' ? 'each' : `a ${t.unit}`}`) });
  }
  /** Its unit: changed here, or taken away. */
  function unitBox(m, line, at, pick) {
    const t = line.t, units = D.isUnit(t) ? unitsLeft(m, t.unit) : [...new Set([...App.THING_UNITS, t.unit])];
    return pick({ key: `${at}|${m.id}|${t.id}|unit`, value: t.unit, mine: true, label: `${m.c.name} ${t.name}, sold by`, options: [...units.map(u => [u, u]), null, ['remove', 'Remove']], now: to => to === 'remove', save: to => setUnit(m, t, to) });
  }
  const amount = n => num(n, n < 10 ? 1 : 0);
  const worded = (n, unit) => `${amount(n)} ${unit === 'each' ? '' : F.unitWord(n, unit) || unit}`.trim();
  const a = unit => (unit === 'each' ? 'each' : `a ${unit}`);
  /**
   * "Sold by": a line for each way the crop's harvest is sold, with its price, its share of the harvest, what there is to sell and
   * what that brings. The second price is said in the crop's own unit too, so that the two can be compared. While there are two
   * lines either share is typed and the other follows; with more, the first has what the others leave. Below it, what a line waits on.
   */
  const TITLES = { u: 'Sold by', p: 'Price', s: 'Share of the harvest', t: 'To sell', r: 'Revenue' };
  function table(m, kit) {
    if (!m.lines.length) return null;
    const { box, pick, issue, firstPrice, firstUnit } = kit, [first, ...more] = m.lines, two = more.length === 1 ? more[0].t : null, unit = first.unit;
    const cell = (cls, value, under) => h(`div${cls}`, { role: 'cell', dataset: { title: TITLES[cls.slice(-1)] } }, value, h('small', under));
    const said = line => (line.part == null ? '' : m.n ? `${amount(line.part)} of ${worded(line.pool, unit)}` : 'of the harvest');
    const dash = () => h('span.np-cr-sv', '–');
    const sells = line => cell('.np-cr-st', line.total == null ? dash() : h('span.np-cr-sv', amount(line.total)), line.total == null || line.unit === 'each' ? '' : F.unitWord(line.total, line.unit) || line.unit);
    const brings = line => cell('.np-cr-sr', line.worth == null ? dash() : h('span.np-cr-sv', `$${num(line.worth)}`), '');
    const shareBox = (line, t, o) => box({ key: `sold|${m.id}|${line.id || 'first'}|share`, value: line.share, max: 100, ph: 'to set', percent: true, label: `${m.c.name} ${line.id ? t.name : D.soldName(unit)}, percent of the harvest`, ...o });
    const top = h('div.np-cr-sl', { role: 'row', dataset: { line: 'first' } },
      cell('.np-cr-su', firstUnit, unit === 'each' ? 'Yield is counted singly' : `Yield is in ${many(unit)}`),
      cell('.np-cr-sp', firstPrice, a(unit)),
      cell('.np-cr-ss', two ? shareBox(first, two, { mine: null, save: n => (n == null ? false : setShare(m, two, 100 - n)) }) : h('span.np-cr-sv', `${fig(first.share)}%`), said(first)), sells(first), brings(first));
    const rest = more.map(line => {
      const t = line.t, hp = helper(t);
      return h('div.np-cr-sl', { role: 'row', dataset: { line: t.id, thing: t.id, counts: String(t.counts) } },
        cell('.np-cr-su', [line.name ? h('b.np-cr-sn', line.name) : null, unitBox(m, line, 'sold', pick)], t.unit === t.source && hp.value === 1 ? 'Part of the same harvest' : [`${hp.label} `, box({ key: `sold|${m.id}|${t.id}|helper`, value: hp.value, mine: hp.value, cls: '.np-cr-sh', ph: '–', label: `${t.name}: ${hp.label.toLowerCase()}, ${hp.unit}`, save: n => step(m, t, { helper: n }, n == null ? `${hp.label.toLowerCase()}: emptied` : `${hp.label.toLowerCase()} ${fig(n)} ${hp.unit}`.trim()) }), ` ${hp.unit}`]),
        cell('.np-cr-sp', priceBox(m, line, 'sold', box), line.each == null || t.unit === unit ? a(t.unit) : [`${a(t.unit)}, or `, h('b', `$${line.each.toFixed(2)} ${a(unit)}`)]),
        cell('.np-cr-ss', shareBox(line, t, { mine: line.share, save: n => setShare(m, t, n) }), t.counts ? said(line) : ''), sells(line), brings(line));
    });
    const asks = m.issues.filter(i => i.kind === 'product' && i.t).map(i => issue(m, i));
    return h('section.np-cr-sold', { dataset: { hook: 'cd-sold' } },
      h('div.np-cr-stab', { role: 'table', 'aria-label': `How ${m.c.name} is sold` },
        h('div.np-cr-sl.np-cr-shd', { role: 'row' }, Object.entries(TITLES).map(([at, text]) => h(`span.np-cr-s${at}`, { role: 'columnheader' }, text))), top, rest),
      asks.length ? h('div.np-cr-issues', asks) : null, h('p.np-cr-add', addUnit(m)));
  }
  /** What a line waits on, as a question with its answers: [words, [[bold, text, run]]]. */
  function question(m, i) {
    const t = i.t, go = what => () => root.LRFCropView.focusNext(`sold|${m.id}|${t.id}|${what}`);
    if (i.ask === 'price') return [`What is the price ${D.isUnit(t) ? t.name : `of ${t.name}`}?`, [['', 'Type it', go('price')]]];
    if (i.ask !== 'share') return [helper(t).ask, [['', 'Type it', go('helper')]]];
    const room = 100 - m.lines.filter(line => line.t && line.id !== t.id).reduce((n, line) => n + (line.share || 0), 0);
    const answers = [['A quarter', 25], ['Half', 50], ['Most', 75]].filter(([, n]) => n <= room).map(([word, n]) => [word, `${n}%`, () => root.LRFCropView.hold(`sold|${m.id}|${t.id}|share`, n)]);
    return [`How much of the harvest is sold ${D.isUnit(t) ? t.name : `as ${t.name}`}?`, [...answers, ['', answers.length ? 'Another share' : 'Type it', go('share')]]];
  }
  function part(eng, m, t, { line, box, pick }) {
    const { c, hc } = m, hp = helper(t), u = t.counted || t.unit;
    const save = (change, what) => App.setThing(c.id, t.id, change, `${c.name} · ${t.name}: ${what}`);
    const key = what => `thing|${t.id}|${what}`, say = what => `${t.name}, ${what}`;
    const name = h('input.np-cr-f.np-cr-tn', { type: 'text', value: t.name, maxLength: 40, 'aria-label': 'Name of this product', dataset: { key: key('name') },
      onchange: e => { const to = e.target.value.trim(); if (!to || to === t.name) { e.target.value = t.name; return; } save({ name: to }, `is now called ${to}`).then(done => { if (!done) e.target.value = t.name; }); } });
    const at = t.from === 'place' ? PLACE[t.place] || 'no place' : KIND[t.from];
    const figure = (label, what, value, o) => line(label, box({ key: key(what), value, mine: value, label: say(what), ph: 'to set', ...o }), o.unit);
    const fed = m.units.some(x => x.thing === t.id && x.total > 0);
    const waits = t.waits.length ? App.thingWaits(t).join(', ') : App.thingWhy(t);
    return h('section.np-cr-g.np-cr-product', { dataset: { thing: t.id, counts: String(t.counts) } },
      h('h3', name, h('button.np-cr-x', { type: 'button', 'aria-label': `Remove ${t.name}`, title: `Remove ${t.name}. What that does to projected revenue is shown first.`, onclick: () => App.removeThing(c.id, t.id) }, '×')),
      line('From', h('b.np-cr-t', at)),
      line('Sold by', pick({ key: key('unit'), value: t.unit, mine: true, label: say('sold by'), options: [...new Set([...App.THING_UNITS, t.unit])].map(x => [x, x]), save: v => save({ unit: v }, v === 'each' ? 'sold each' : `sold by the ${v}`) })),
      figure('Price', 'price', t.price, { money: true, save: v => save({ price: v }, v == null ? 'price emptied' : `$${fig(v)} ${t.unit === 'each' ? 'each' : 'a ' + t.unit}`) }),
      t.from === 'place' ? null : figure('Share of the bed', 'share', t.share, { unit: '%', max: 100, save: v => save({ share: v }, v == null ? 'share emptied' : `${fig(v)}%`) }),
      figure(hc.basis === 'ft' ? 'Yield a foot' : 'Yield a plant', 'yield', t.yield, { unit: u === 'each' ? '' : u, save: v => save({ yield: v }, v == null ? 'yield emptied' : `yield ${fig(v)}`) }),
      hp ? figure(hp.label, 'helper', hp.value, { unit: hp.unit, save: v => save({ helper: v }, v == null ? `${hp.label.toLowerCase()}: emptied` : `${hp.label.toLowerCase()} ${fig(v)}`) }) : null,
      line('Picked', pick({ key: key('pattern'), value: t.pattern, mine: !!t.patternMine, label: say('picked'), options: Object.entries(PATTERN), save: v => save({ pattern: v }, `picked ${PATTERN[v].toLowerCase()}`) })),
      t.pattern !== 'once' ? line('Picked for', box({ key: key('days'), value: t.days, mine: t.days, whole: true, min: 1, max: 400, label: say('harvest days'), ph: 'as the crop', save: v => save({ days: v }, v == null ? `picked as long as ${c.name}` : `picked for ${v} days`) }), t.days == null ? '' : 'd') : null,
      line('Picked ahead by', box({ key: key('before'), value: t.before, mine: t.before, whole: true, min: 1, max: 365, label: say(`days ahead of ${c.name}`), ph: 'none', save: v => save({ before: v }, v == null ? `first picked with ${c.name}` : `first picked ${v} days before ${c.name}`) }), t.before == null ? '' : 'd'),
      h('p', t.counts ? (fed ? 'In the forecast.' : [h('b.np-cr-warn', 'Nothing gives it yet: '), m.n ? `no planting of ${c.name} both follows this page’s yield and grows it.` : `no ${c.name} is planted.`]) : [h('b.np-cr-warn', 'Not in the forecast yet: '), t.waits.length ? `it waits on ${waits}.` : `${waits}.`]));
  }

  /** "Add another product": its name, what it is sold by, and which of the three kinds it is. Nothing is forecast from it yet. */
  function ask(m) {
    const eng = App.state.engine, { c, hc } = m, have = list(eng, c);
    // a place of its own: one the crop is planted in, that no other product has, and that leaves the crop's own line a place
    const planted = m.places.filter(p => p.n).map(p => p.env), free = planted.filter(env => !have.some(t => t.from === 'place' && t.place === env)), places = planted.length > 1 && free.length > 1 ? free : [];
    const name = h('input', { type: 'text', id: 'thName', maxLength: 40, placeholder: 'Babies, bouquets, seconds', 'aria-label': 'Name of the product' });
    const unit = h('select', { id: 'thUnit', 'aria-label': 'Sold by' }, [...new Set([...App.THING_UNITS, hc.unit.value])].map(v => h('option', { value: v, selected: v === hc.unit.value }, v)));
    const place = h('select', { id: 'thPlace', 'aria-label': 'Which place' }, places.map(env => h('option', { value: env }, PLACE[env])));
    const said = h('p.dlg-status', { id: 'thSaid', role: 'status' });
    const tell = text => { said.dataset.kind = 'bad'; said.textContent = text; };
    const add = h('button.btn.primary', { type: 'submit', id: 'thGo', disabled: true }, 'Add it');
    const kind = (value, text, off, extra) => h('label.np-cr-kind' + (off ? '.off' : ''), h('input', { type: 'radio', name: 'thFrom', value, disabled: !!off, onchange: () => { add.disabled = false; said.textContent = ''; } }), h('span', h('b', KIND[value]), h('small', off || text)), extra || null);
    const close = () => { dialog.close(); dialog.remove(); };
    const go = () => {
      const from = (dialog.querySelector('input[name="thFrom"]:checked') || {}).value, text = name.value.trim();
      if (!text) { tell('Name it first.'); name.focus(); return; }
      if (!from) { tell('Choose where it comes from.'); return; }
      if (text.toLowerCase() === String(c.name).toLowerCase() || have.some(t => t.name.toLowerCase() === text.toLowerCase())) { tell(`${c.name} already sells something called ${text}.`); name.focus(); return; }
      close();
      const id = App.addThing(c.id, { name: text, from, place: from === 'place' ? place.value : undefined, unit: unit.value });
      if (id) root.LRFCropView.focusNext(from === 'harvest' ? `sold|${c.id}|${id}|price` : `thing|${id}|price`);
    };
    const dialog = h('dialog.dialog', { id: 'thAdd', oncancel: e => { e.preventDefault(); close(); } },
      h('form.np-cr-newp', { onsubmit: e => { e.preventDefault(); go(); } },
        h('h2', `${c.name}: another product`), h('p', 'It is not in the forecast until its figures are in.'),
        h('div.field-pair', h('label.field', h('span', 'Product'), name), h('label.field', h('span', 'Sold by'), unit)),
        h('fieldset.np-cr-kinds', h('legend', 'Where it comes from'),
          kind('bed', `A part of each bed of ${c.name} is grown for it.`),
          kind('harvest', `A part of what ${c.name} gives is packed as it.`),
          kind('place', 'Every planting there is sold as this.', places.length ? '' : `${c.name} needs two places to sell one apart.`, places.length ? place : null)),
        said,
        h('div.sheet-foot', h('button.btn', { type: 'button', onclick: close }, 'Cancel'), add)));
    document.body.append(dialog);
    dialog.showModal();
    name.focus();
  }

  /** What the crop's products come to, in words, for its sheet: only where it sells more than its own line, and no table says it. */
  const sold = m => (m.units.length < 2 || m.lines.length ? '' : m.units.filter(u => u.total > 0).map(u => `${num(u.total)} ${u.unit === 'each' ? '' : many(u.unit)}`.trim()).join(', '));

  root.LRFThings = { on: app => { App = app; }, parts, table, question, addUnit, sellAlso, unitsLeft, priceBox, unitBox, list, sold, SHORT, plural };
})(window);
