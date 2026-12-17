/* Little River Farm Planner — a crop's other products, on its sheet of Crop data.
 *
 * A crop's own line is the first thing it sells. Each other product stands under "Harvest and sale" as a part of its own: where it
 * comes from, its unit, price, yield and picking. There are three kinds, and "Add another product" asks which:
 *
 *   everything from one place   every planting there is sold as this, and no longer as the crop's own line
 *   a share of each bed         a part of each bed is grown for it
 *   a share of the harvest      a part of the crop's own harvest is packed as it, so many to one or so much each
 *
 * A product counts for nothing until every figure it needs is in; until then the crop is forecast exactly as before, and the part
 * says what it waits on. It holds no figure of its own: a box reads engine.thingsOf and writes through App.setThing, which says
 * what a change does to projected revenue. Drawn by js/cropview.js, which hands over its own parts (`line`, `box`, `pick`).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, F = root.LRFForecast, D = root.LRFCropData;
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

  /** The one figure that turns a unit into another: the words for its line, the unit after it, and the figure in it. */
  function helper(t) {
    if (t.from !== 'harvest') return t.counted ? { label: `A ${one(t.counted)} weighs`, unit: t.unit, value: t.weighs } : null;
    const good = t.of === t.source;   // a figure typed while the crop was sold by another unit is not read as one for this unit
    if (t.way === 'weighs') return { label: `A ${one(t.source)} weighs`, unit: t.unit, value: good ? t.weighs : null };
    const weighed = App.state.engine.WEIGHED.includes(t.source);
    return { label: weighed ? `A ${one(t.unit)} weighs` : t.unit === 'bouquet' ? 'A bouquet takes' : `A ${one(t.unit)} holds`, unit: weighed ? t.source : many(t.source), value: good ? t.holds : null };
  }

  /** The parts of the sheet for a crop's other products, and the way to add one. `kit`: the sheet's own { line, box, pick }. */
  function parts(m, kit) {
    const { c, hc } = m, eng = App.state.engine;
    if (hc.micro || m.cover) return [];
    return [...list(eng, c).map(t => part(eng, m, t, kit)),
      h('button.btn.quiet.small.cd-more', { type: 'button', dataset: { hook: 'cd-add-product' }, onclick: () => ask(m) }, 'Add another product')];
  }
  function part(eng, m, t, { line, box, pick }) {
    const { c, hc } = m, own = t.from !== 'harvest', hp = helper(t), u = t.counted || t.unit;
    const save = (change, what) => App.setThing(c.id, t.id, change, `${c.name} · ${t.name}: ${what}`);
    const key = what => `thing|${t.id}|${what}`, say = what => `${t.name}, ${what}`;
    const name = h('input.cd-f.cd-tn', { type: 'text', value: t.name, maxLength: 40, 'aria-label': 'Name of this product', dataset: { key: key('name') },
      onchange: e => { const to = e.target.value.trim(); if (!to || to === t.name) { e.target.value = t.name; return; } save({ name: to }, `is now called ${to}`).then(done => { if (!done) e.target.value = t.name; }); } });
    const at = t.from === 'place' ? PLACE[t.place] || 'no place' : KIND[t.from];
    const figure = (label, what, value, o) => line(label, box({ key: key(what), value, mine: value, label: say(what), ph: 'to set', ...o }), o.unit);
    const fed = m.units.some(x => x.thing === t.id && x.total > 0);
    const waits = t.waits.length ? App.thingWaits(t).join(', ') : App.thingWhy(t);
    return h('section.cd-g.cd-product', { dataset: { thing: t.id, counts: String(t.counts) } },
      h('h3', name, h('button.icon-btn.cd-x', { type: 'button', 'aria-label': `Remove ${t.name}`, title: `Remove ${t.name}. What that does to projected revenue is shown first.`, onclick: () => App.removeThing(c.id, t.id) }, '×')),
      line('From', h('b.cd-t', at)),
      line('Sold by', pick({ key: key('unit'), value: t.unit, mine: true, label: say('sold by'), options: [...new Set([...App.THING_UNITS, t.unit])].map(x => [x, x]), save: v => save({ unit: v }, v === 'each' ? 'sold each' : `sold by the ${v}`) })),
      figure('Price', 'price', t.price, { money: true, save: v => save({ price: v }, v == null ? 'price emptied' : `$${fig(v)} ${t.unit === 'each' ? 'each' : 'a ' + t.unit}`) }),
      t.from === 'place' ? null : figure(t.from === 'bed' ? 'Share of the bed' : 'Share of the harvest', 'share', t.share, { unit: '%', max: 100, save: v => save({ share: v }, v == null ? 'share emptied' : `${fig(v)}%`) }),
      own ? figure(hc.basis === 'ft' ? 'Yield a foot' : 'Yield a plant', 'yield', t.yield, { unit: u === 'each' ? '' : u, save: v => save({ yield: v }, v == null ? 'yield emptied' : `yield ${fig(v)}`) }) : null,
      hp ? figure(hp.label, 'helper', hp.value, { unit: hp.unit, save: v => save({ helper: v }, v == null ? `${hp.label.toLowerCase()}: emptied` : `${hp.label.toLowerCase()} ${fig(v)}`) }) : null,
      own ? line('Picked', pick({ key: key('pattern'), value: t.pattern, mine: !!t.patternMine, label: say('picked'), options: Object.entries(PATTERN), save: v => save({ pattern: v }, `picked ${PATTERN[v].toLowerCase()}`) })) : null,
      own && t.pattern !== 'once' ? line('Picked for', box({ key: key('days'), value: t.days, mine: t.days, whole: true, min: 1, max: 400, label: say('harvest days'), ph: 'as the crop', save: v => save({ days: v }, v == null ? `picked as long as ${c.name}` : `picked for ${v} days`) }), t.days == null ? '' : 'd') : null,
      own ? line('Picked ahead by', box({ key: key('before'), value: t.before, mine: t.before, whole: true, min: 1, max: 365, label: say(`days ahead of ${c.name}`), ph: 'none', save: v => save({ before: v }, v == null ? `first picked with ${c.name}` : `first picked ${v} days before ${c.name}`) }), t.before == null ? '' : 'd') : null,
      h('p', t.counts ? (fed ? 'In the forecast.' : [h('b.cd-warn', 'Nothing gives it yet: '), m.n ? `no planting of ${c.name} both follows this page’s yield and grows it.` : `no ${c.name} is planted.`]) : [h('b.cd-warn', 'Not in the forecast yet: '), t.waits.length ? `it waits on ${waits}.` : `${waits}.`]));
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
    const kind = (value, text, off, extra) => h('label.cd-kind' + (off ? '.off' : ''), h('input', { type: 'radio', name: 'thFrom', value, disabled: !!off, onchange: () => { add.disabled = false; said.textContent = ''; } }), h('span', h('b', KIND[value]), h('small', off || text)), extra || null);
    const close = () => { dialog.close(); dialog.remove(); };
    const go = () => {
      const from = (dialog.querySelector('input[name="thFrom"]:checked') || {}).value, text = name.value.trim();
      if (!text) { tell('Name it first.'); name.focus(); return; }
      if (!from) { tell('Choose where it comes from.'); return; }
      if (text.toLowerCase() === String(c.name).toLowerCase() || have.some(t => t.name.toLowerCase() === text.toLowerCase())) { tell(`${c.name} already sells something called ${text}.`); name.focus(); return; }
      close();
      const id = App.addThing(c.id, { name: text, from, place: from === 'place' ? place.value : undefined, unit: unit.value });
      if (id) root.LRFCropView.focusNext(`thing|${id}|price`);
    };
    const dialog = h('dialog.dialog', { id: 'thAdd', oncancel: e => { e.preventDefault(); close(); } },
      h('form.cd-newp', { onsubmit: e => { e.preventDefault(); go(); } },
        h('h2', `${c.name}: another product`), h('p', 'It is not in the forecast until its figures are in.'),
        h('div.field-pair', h('label.field', h('span', 'Product'), name), h('label.field', h('span', 'Sold by'), unit)),
        h('fieldset.cd-kinds', h('legend', 'Where it comes from'),
          kind('bed', `A part of each bed of ${c.name} is grown for it.`),
          kind('harvest', `A part of what ${c.name} gives is packed as it.`),
          kind('place', 'Every planting there is sold as this.', places.length ? '' : `${c.name} needs two places to sell one apart.`, places.length ? place : null)),
        said,
        h('div.sheet-foot', h('button.btn', { type: 'button', onclick: close }, 'Cancel'), add)));
    document.body.append(dialog);
    dialog.showModal();
    name.focus();
  }

  /** What the crop's products come to, in words, for its sheet: only where it sells more than its own line. */
  const sold = m => (m.units.length < 2 ? '' : m.units.filter(u => u.total > 0).map(u => `${num(u.total)} ${u.unit === 'each' ? '' : many(u.unit)}`.trim()).join(', '));

  root.LRFThings = { parts, list, sold, SHORT, plural };
})(window);
