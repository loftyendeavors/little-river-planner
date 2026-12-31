/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Nursery's Live trays (#1301): what the kitchens take each week, a crop to a row, and beside it the season's weeks with the trays to
 * sow in each. A figure is changed where it stands. A change makes that kitchen's batches again as one step (js/trays.js), and a batch
 * already sown stays as recorded. What a crop's row has no room for opens in a window: a crop two kitchens take, how a tray is sown, a kitchen's name.
 * On a phone the week's sowing leads, ticked where it stands, then the weeks to come.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, T = root.LRFTrays, Bench = root.LRFBench;
  const { h, num, clear, day } = UI;
  const Desk = () => root.LRFSowView.desk, View = () => root.LRFTraysView;
  const SEASONS = [['spring', 'Spring'], ['summer', 'Summer'], ['fall', 'Fall']];
  const DATES = [['from', 'First ready', 'First ready date'], ['summer', 'Summer from', 'Summer start'], ['fall', 'Fall from', 'Fall start'], ['through', 'Last week', 'Last week']];
  const AHEAD = 8;   // weeks to come on a phone before the rest are asked for
  const clone = x => JSON.parse(JSON.stringify(x));
  const phone = () => P.onPhone(), d = iso => E.s2d(iso);
  const money = (n, whole) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: whole || Number.isInteger(+n) ? 0 : 2 });
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const dayName = date => UI.dayLong(date).replace(/, \d{4}$/, '');
  /** Seed by weight the way it is bought: grams up to a pound, pounds beyond. */
  const weight = g => (g < 453.6 ? `${num(g, 0)} g` : `${num(g / 453.592, 1)} lb`);
  const seedText = (seeds, grams) => [seeds ? num(seeds) : '', grams ? weight(grams) : ''].filter(Boolean).join(', ') || '—';
  const list = words => (words.length > 2 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words.join(' and '));

  // the kitchen asked for, or 'all', and the one on screen: a farm with one kitchen shows that one; whether a phone shows every week to come; the window that is open
  let asked = 'all', shown = 'all', allWeeks = false, box = null;

  // ── the figures, worked out once per plan state ──
  const cache = new WeakMap();
  /** This season's batches: those of its kitchens, whenever they were sown, and any other tray batch dated in it. */
  function figures() {
    const eng = App.state.engine;
    if (cache.has(eng)) return cache.get(eng);
    const year = App.planYear(), ours = new Set([...plans(), T.extraOf(App.state.plan, year)].filter(Boolean).map(p => p.id));
    const out = { year, ...sums(T.batches(eng, E).filter(b => ours.has(b.planId) || d(b.ready).getFullYear() === year || d(b.sow).getFullYear() === year)) };
    cache.set(eng, out);
    return out;
  }
  const sums = batches => ({ list: batches, weeks: T.weeks(batches), trays: batches.reduce((n, b) => n + b.trays, 0), revenue: batches.reduce((n, b) => n + b.revenue, 0), seedG: batches.reduce((n, b) => n + b.seedG, 0),
    seeds: batches.reduce((n, b) => n + b.seeds, 0), sown: batches.filter(b => b.sown).length });
  const plans = () => (App.state.plan.liveTrayPlans || []).filter(p => p.year === App.planYear() && !T.isExtra(p));
  /** A demand plan is one kitchen's: its customer's name, or the name it was given. */
  const kitchenOf = plan => ((App.state.plan.customers || []).find(c => c.id && c.id === plan.customerId) || {}).name || plan.name;
  const same = (row, x) => (row.cropId && x.cropId ? row.cropId === x.cropId : T.norm(row.name) === T.norm(x.name));
  /** What is on screen: the kitchens chosen, their batches, and a line for each crop with what each kitchen takes of it. */
  function model() {
    const all = plans(), eng = App.state.engine, fig = figures();
    shown = all.length === 1 ? all[0].id : all.some(p => p.id === asked) ? asked : 'all';
    const mine = shown === 'all' ? all : all.filter(p => p.id === shown), ids = new Set(mine.map(p => p.id));
    // a crop keeps its color whichever kitchen is on screen
    const order = [];
    const toneOf = x => {
      let i = order.findIndex(o => same(o, x));
      if (i < 0) i = order.push(x) - 1;
      return `var(--np-fruit-${i % 12 + 1})`;
    };
    for (const p of all) p.rows.forEach(toneOf);
    const crops = [];
    for (const plan of mine) for (const row of plan.rows) {
      let c = crops.find(x => same(x, row));
      if (!c) crops.push(c = { key: row.id, name: row.name, cropId: row.cropId, crop: eng.crop(row.cropId), color: toneOf(row), takes: [] });
      c.takes.push({ plan, row });
    }
    // the extra trays are no kitchen's: they count where the whole farm is on screen, and not where one kitchen of several is
    const whole = mine.length === all.length, f = shown === 'all' ? fig : sums(fig.list.filter(b => ids.has(b.planId) || (whole && b.spare)));
    for (const c of crops) c.sum = sums(f.list.filter(b => b.p.liveTray && (b.spare ? same(c, b) : c.takes.some(t => t.row.id === b.p.liveTray.rowId))));
    const record = whole && T.extraOf(App.state.plan, App.planYear());
    for (const c of crops) c.extra = record ? (record.rows.find(r => same(c, r)) || {}).spring || 0 : 0;
    const orphans = fig.list.filter(b => b.planned && !(App.state.plan.liveTrayPlans || []).some(p => p.id === b.planId)).length;
    return { all, mine, crops, fig: f, toneOf, orphans, now: T.monday(E.d2s(App.state.date)) };
  }

  // ── saving ──
  const undo = { label: 'Undo', run: App.undo };
  /** change: fields to set, or a function of the plan as it stands now (a box may be older than the plan it edits). */
  async function save(plan, change, label) {
    const current = (App.state.plan.liveTrayPlans || []).find(p => p.id === plan.id);
    if (!current) {
      render();
      return;
    }
    const next = { ...clone(current), ...(typeof change === 'function' ? change(current) : change) }, before = figures().trays, done = await App.saveTrays(label, next);
    if (!done) {
      render();
      return;
    }
    if (done.unchanged) return;
    const after = figures().trays;
    UI.toast(`${after === before ? label : `${label}: ${num(before)} → ${num(after)} trays this season`}${done.kept ? ` · ${num(done.kept)} sown batch${done.kept === 1 ? '' : 'es'} left as recorded` : ''}`, undo);
  }
  const setRow = (take, key, value, label) => save(take.plan, now => ({ rows: now.rows.map(r => (r.id === take.row.id ? { ...r, [key]: value } : r)) }), label);
  const sownText = how => (!how.set ? 'no seed figure' : how.how === 'cells' ? `${num(how.cells)} cells × ${num(how.perCell, 1)} = ${num(how.seeds)} seeds a tray` : `${num(how.grams, 1)} g of seed a tray`);
  function setSown(crop, change) {
    const done = App.setLiveSow(crop.id, change);
    if (!done) {
      render();
      return;
    }
    if (done.changed) UI.toast(`${done.name}: ${sownText(done.sow)}`, undo);
  }
  /** Where trays are wanted on Mondays, a first ready day inside a week opens on the Monday after it. */
  function setDate(plan, key, value, label) {
    const monday = key === 'from' && (App.state.plan.lrfNext || {}).trayStart === 'monday' ? T.mondayOnOrAfter(value) : value;
    save(plan, { [key]: monday }, monday === value ? label : `Opens ${dayName(d(monday))}, the Monday after ${day(d(value))}`);
  }
  async function toMonday() {
    const moved = await App.traysToMonday();
    if (moved.length) UI.toast(`Opens ${dayName(d(moved[0].to))}. Newer copies loaded here are opened on a Monday too.`, undo);
  }
  async function removeKitchen(plan) {
    const mine = figures().list.filter(b => b.planId === plan.id), sown = mine.filter(b => b.sown).length, open = mine.length - sown, name = kitchenOf(plan);
    const ok = await UI.confirm({ title: `Delete ${name}?`, body: `Its ${num(open)} unsown batch${open === 1 ? '' : 'es'} go with it${sown ? `; the ${num(sown)} already sown stay on the benches as plain plantings` : ''}. Other plantings stay as they are. You can undo this.`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    shut();
    if (await App.removeTrays(plan.id)) UI.toast(`${name} deleted`, undo);
  }

  // ── pieces ──
  /** A number changed where it stands: kept on leaving the box, put back if it makes no sense. `empty`: it may be left without one. */
  function box_(value, { min = 0, max = 10000, step = 1, label, before, after, empty, shut: off, set }) {
    const input = h('input', { type: 'number', min, max, step, value: value == null ? '' : value, 'aria-label': label, placeholder: empty ? '—' : '', disabled: !!off, inputmode: step === 1 ? 'numeric' : 'decimal' });
    const back = () => {
      input.value = value == null ? '' : value;
      size();
    }, size = () => input.style.setProperty('--np-chars', String(Math.max(2, input.value.length)));
    size();
    input.addEventListener('input', size);
    input.addEventListener('focus', () => input.select());
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        back();
      }
      if (e.key === 'Enter' || e.key === 'Escape') input.blur();
    });
    input.addEventListener('change', () => {
      const text = input.value.trim(), n = Number(text);
      if (text === '' && empty && !input.validity.badInput) {
        set('');
        return;
      }
      if (text === '' || !Number.isFinite(n) || n < min || n > max || (step === 1 && !Number.isInteger(n))) {
        UI.toast(`${label}: ${step === 1 ? 'a whole number' : 'a number'} from ${num(min)} to ${num(max)}.`);
        back();
        return;
      }
      if (n !== value) set(n);
    });
    return h('label.np-lt-box', before || null, input, after || null);
  }
  const amounts = {
    days: (take, name) => box_(take.row.days, { min: 1, max: 366, label: `${name}, days from sowing to ready`, set: v => setRow(take, 'days', v, `${name}, days to ready`) }),
    price: (take, name) => box_(take.row.price, { max: 100000, step: 0.01, label: `${name}, price per tray`, before: '$', set: v => setRow(take, 'price', v, `${name}, price per tray`) }),
    week: (take, name, key) => box_(take.row[key], { label: `${name}, ${key} trays a week`, set: v => setRow(take, key, v, `${name}, ${key} trays a week`) })
  };
  /** A date in a white key: pressing it opens the calendar of the device. */
  function dateKey(plan, [key, , label], name) {
    const value = plan[key], show = () => {
      try {
        input.showPicker();
      } catch (_) { /* typed instead */ }
    };
    const input = h('input', { type: 'date', value, 'aria-label': name ? `${name}, ${label.toLowerCase()}` : label, onclick: show });
    input.addEventListener('change', () => {
      if (input.value && input.value !== value) setDate(plan, key, input.value, label);
      else input.value = value;
    });
    return h('span.np-lt-date', h('span', { 'aria-hidden': 'true' }, day(d(value)), P.icon('down')), input);
  }
  const trayEl = color => h('i.np-lt-tray', { 'aria-hidden': 'true', style: { background: color } });
  const tileOf = (c, big) => P.tile({ varietyId: (c.takes[0].row.varietyId) || undefined, cropId: c.cropId, color: c.color, label: c.name }, big);
  const howOf = c => (c.crop ? App.state.engine.liveSow(c.crop) : { set: false });
  const howWords = c => {
    const how = howOf(c);
    return !how.set ? 'Say how' : how.how === 'cells' ? `${num(how.cells)} × ${num(how.perCell, 1)}` : `${num(how.grams, 1)} g`;
  };

  // ── the windows ──
  /** One window at a time. build() gives what it holds, and is asked again when the plan changes under it; null shuts it. */
  function open(title, { note = '', hook }, build) {
    shut();
    const body = h('div.np-lt-window'), small = h('small', note), el = P.sheet(title, { note: small, close: shut, hook }, body);
    box = { el, paint: () => {
      const had = body.contains(document.activeElement) && document.activeElement.getAttribute('aria-label'), next = build();
      if (!next) {
        shut();
        return;
      }
      clear(body).append(...next.flat().filter(Boolean));
      const again = had && [...body.querySelectorAll('[aria-label]')].find(x => x.getAttribute('aria-label') === had);
      if (again) again.focus({ preventScroll: true });
    } };
    document.body.append(el);
    box.paint();
    if (box) el.showModal();
  }
  function shut() {
    if (!box) return;
    const { el } = box;
    box = null;
    el.close();
    el.remove();
  }
  const line = (words, ...els) => h('div.np-lt-line', h('span', words), els);
  function cropWindow(key) {
    const find = () => {
      const m = model();
      return m.crops.find(c => c.key === key || c.takes.some(t => t.row.id === key));
    }, first = find();
    if (!first) return;
    open(first.name, { note: 'What each kitchen takes, and how a tray is sown', hook: 'live-crop' }, () => {
      const c = find();
      if (!c) return null;
      const own = c.crop && (App.state.plan.crops || []).some(x => x.id === c.crop.id), how = howOf(c), live = (c.crop && c.crop.liveSow && typeof c.crop.liveSow === 'object' ? c.crop.liveSow : {}), many = c.takes.length > 1;
      return [...c.takes.map(take => {
        const name = many ? `${c.name}, ${kitchenOf(take.plan)}` : c.name;
        return h('section', { dataset: { take: take.row.id } }, h('h3', { 'data-own': true }, kitchenOf(take.plan)),
          h('div.np-lt-three', SEASONS.map(([k, words]) => h('div', h('span', `${words} a week`), amounts.week(take, name, k)))),
          h('div.np-lt-three', h('div', h('span', 'Days to grow'), amounts.days(take, name)), h('div', h('span', 'A tray'), amounts.price(take, name)),
            P.key('Take out', () => save(take.plan, now => ({ rows: now.rows.filter(x => x.id !== take.row.id) }), `${c.name} taken out`), { shut: take.plan.rows.length < 2, hook: 'live-take-out', label: `Take ${c.name} out of ${kitchenOf(take.plan)}` })));
      }), c.crop ? h('section', { dataset: { how: how.how } }, h('h3', 'How a tray is sown'),
        own ? P.segment('How a tray is sown', [['cells', 'In cells'], ['open', 'Open tray']], how.how, v => setSown(c.crop, { how: v })) : h('p', 'This crop comes with the planner, so its figures stay as they are.'),
        how.how === 'cells'
          ? h('div.np-lt-three', h('div', h('span', 'Cells a tray'), box_(live.cells == null ? null : live.cells, { min: 1, max: 1000, label: `${c.name}, cells a tray`, empty: true, shut: !own, set: v => setSown(c.crop, { cells: v }) })),
            h('div', h('span', 'Seeds a cell'), box_(live.perCell == null ? null : live.perCell, { min: 0.1, max: 1000, step: 0.1, label: `${c.name}, seeds a cell`, empty: true, shut: !own, set: v => setSown(c.crop, { perCell: v }) })))
          : h('div.np-lt-three', h('div', h('span', 'Seed a tray'), box_(c.crop.seedG > 0 ? c.crop.seedG : null, { max: 2000, step: 0.1, label: `${c.name}, grams of seed per tray`, after: 'g', empty: true, shut: !own, set: v => setSown(c.crop, { grams: v }) })))) : null];
    });
  }
  const datesWindow = () => open('When the kitchens take trays', { note: 'Trays are ready on Mondays', hook: 'live-dates' }, () => {
    const m = model();
    return m.mine.map(plan => h('section', m.mine.length > 1 ? h('h3', { 'data-own': true }, kitchenOf(plan)) : null, DATES.map(x => line(x[1], dateKey(plan, x, m.mine.length > 1 ? kitchenOf(plan) : '')))));
  });
  const customers = (chosen, change) => h('select', { 'aria-label': 'Customer', onchange: change }, h('option', { value: '' }, 'No customer'), (App.state.plan.customers || []).map(c => h('option', { value: c.id, selected: c.id === chosen }, c.name || c.id)));
  const kitchenWindow = id => open('This kitchen', { hook: 'live-kitchen' }, () => {
    const plan = plans().find(p => p.id === id);
    if (!plan) return null;
    const name = h('input', { type: 'text', value: plan.name, 'aria-label': 'Plan name', onkeydown: e => e.key === 'Enter' && name.blur() });
    name.addEventListener('change', () => {
      const text = name.value.trim();
      if (!text) name.value = plan.name;
      else if (text !== plan.name) save(plan, { name: text }, 'Renamed');
    });
    const who = customers(plan.customerId, () => save(plan, { customerId: who.value }, 'Customer changed'));
    return [line('Name', name), line('Customer', who), h('footer', P.key('Delete this kitchen', () => removeKitchen(plan), { hook: 'live-delete' }))];
  });
  /** The tray crops the planner keeps, as pictures to press, and a box for a new name. pick(text) says true once it is taken. */
  function cropChoice(taken, pick) {
    const eng = App.state.engine, ownIds = new Set((App.state.plan.crops || []).map(c => c.id)), seen = new Set(), known = [];
    // where the farm and the planner both keep a crop of one name, the farm's own is used
    for (const c of eng.crops().filter(x => x.micro).sort((a, b) => ownIds.has(b.id) - ownIds.has(a.id) || a.name.localeCompare(b.name))) if (!seen.has(T.norm(c.name)) && !taken.some(r => r.cropId === c.id || T.norm(r.name) === T.norm(c.name))) {
      seen.add(T.norm(c.name));
      known.push(c);
    }
    const input = h('input', { type: 'text', placeholder: 'Another crop', 'aria-label': 'Crop to add' });
    const go = () => (input.value.trim() ? pick(input.value.trim(), known) : input.focus());
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      go();
    });
    return [known.length ? h('div.np-lt-crops', known.map(c => h('button', { type: 'button', dataset: { crop: c.id }, onclick: () => pick(c.name, known) }, P.tile({ cropId: c.id, color: eng.cropColor(c), label: T.short(c.name) }), h('b', T.short(c.name))))) : null,
      h('div.np-lt-new', input, P.key('Add', go, { hook: 'live-crop-add' }))];
  }
  const rowFor = (text, known) => {
    const match = known.find(c => T.norm(c.name) === T.norm(text)), row = { id: App.uid(), name: T.short(match ? match.name : text), days: match && match.dtm > 0 ? Math.round(match.dtm) : 21, price: match && match.baseUnit === 'tray' && match.price > 0 ? +match.price : 0, spring: 0, summer: 0, fall: 0 };
    return match ? { ...row, cropId: match.id } : row;
  };
  function addCrop() {
    let to = shown === 'all' ? plans()[0].id : shown;
    open('Add a crop', { hook: 'live-add-crop' }, () => {
      const all = plans(), plan = all.find(p => p.id === to);
      if (!plan) return null;
      return [shown === 'all' && all.length > 1 ? P.segment('For', all.map(p => [p.id, UI.own(kitchenOf(p))]), to, id => {
        to = id;
        box.paint();
      }) : null, ...cropChoice(plan.rows, async (text, known) => {
        if (plan.rows.some(r => T.norm(r.name) === T.norm(text))) {
          UI.toast(`${T.short(text)} is already there.`);
          return;
        }
        const row = rowFor(text, known);
        shut();
        await save(plan, now => ({ rows: [...now.rows, row] }), `${row.name} added`);
        cropWindow(row.id);   // it starts at nothing a week: its figures come next
      })];
    });
  }
  function addKitchen() {
    const year = App.planYear(), n = plans().length + 1, name = h('input', { type: 'text', value: `${year} live trays${n > 1 ? ` ${n}` : ''}`, 'aria-label': 'Plan name' }), who = customers('');
    open('Add a kitchen', { note: 'Its name, then the first crop it takes', hook: 'live-add-kitchen' }, () => [line('Name', name), line('Customer', who), ...cropChoice([], async (text, known) => {
      if (!name.value.trim()) {
        UI.toast('Give the kitchen a name.');
        name.focus();
        return;
      }
      const first = T.draft(year), row = rowFor(text, known), was = new Set(plans().map(p => p.id)), input = { ...first, from: T.mondayOnOrAfter(first.from), name: name.value.trim(), customerId: who.value, rows: [row] };
      shut();
      if (!await App.saveTrays('Kitchen added', input)) return;
      const made = plans().find(p => !was.has(p.id));
      if (made) asked = made.id;
      render();
      UI.toast(`${made ? kitchenOf(made) : name.value} added`, undo);
      cropWindow(row.id);
    })]);
  }

  // ── what the page says before its figures ──
  function notes(m) {
    const out = [];
    if (m.orphans) out.push(h('p.np-lt-say', `${plural(m.orphans, 'tray batch', 'tray batches')} belong to a kitchen whose record is missing. They are counted here and can’t be changed. Loading the copy again brings the record back.`));
    for (const plan of m.mine) {
      let doubled = 0;
      try {
        if (T.monday(plan.from) !== plan.from) doubled = T.schedule(plan).batches.filter(b => b.week === T.monday(plan.from)).reduce((n, b) => n + b.trays, 0);
      } catch (_) { /* dates that make no season have no first week */ }
      if (!doubled) continue;
      const next = dayName(d(T.mondayOnOrAfter(plan.from)));
      out.push(h('div.np-lt-say', { dataset: { hook: 'live-midweek' } }, h('p', `${kitchenOf(plan)} opens on ${dayName(d(plan.from))}, mid-week: ${plural(doubled, 'tray')} are ready that day and a full week again on ${next}.`), P.key(`Open on ${next}`, toMonday)));
    }
    return out;
  }
  const none = () => h('section.np-card.np-lt-none', h('h3', 'No kitchen takes live trays yet'), h('p', 'Say what a kitchen takes each week, and the sowings follow.'), P.key('Add a kitchen', addKitchen, { look: 'go', icon: 'plus', hook: 'live-start' }));

  // ── on a computer ──
  function cropTable(m) {
    const spans = plan => {
      try {
        return { spring: [plan.from, E.addDays(d(plan.summer), -1)], summer: [plan.summer, E.addDays(d(plan.fall), -1)], fall: [plan.fall, d(plan.through)] };
      } catch (_) {
        return null;
      }
    }, span = m.mine.length === 1 ? spans(m.mine[0]) : null;
    const th = (words, small, cls) => h('th' + (cls || ''), { scope: 'col' }, words, small ? [' ', h('span', small)] : null);
    const rows = m.crops.map(c => {
      const alone = c.takes.length === 1, take = c.takes[0], variety = App.state.engine.variety(take.row.varietyId), into = () => cropWindow(c.key);
      const kitchens = m.all.length > 1 ? c.takes.length === m.all.length ? (m.all.length === 2 ? 'Both kitchens' : 'Every kitchen') : list(c.takes.map(t => kitchenOf(t.plan))) : '';
      // two kitchens' figures for one crop are said together, and changed in the window that keeps them apart
      const one = key => new Set(c.takes.map(t => t.row[key])).size === 1, words = key => (['days', 'price'].includes(key) ? one(key) ? key === 'price' ? money(take.row.price) : num(take.row.days) : 'varies' : num(c.takes.reduce((n, t) => n + (t.row[key] || 0), 0)));
      const cell = (key, said, el) => h('td', { dataset: { f: key } }, alone ? el() : h('button.np-lt-open', { type: 'button', 'aria-label': `${c.name}, ${said}: ${words(key)}`, onclick: into }, words(key)));
      return h('tr', { dataset: { row: c.key } }, h('td', h('div.np-lt-name', tileOf(c), h('p', h('b', c.name), h('small', [kitchens, variety && variety.name, c.extra ? `${num(c.extra)} extra a week` : ''].filter(Boolean).join(', '))))),
        cell('days', 'days to grow', () => amounts.days(take, c.name)), cell('price', 'price a tray', () => amounts.price(take, c.name)), SEASONS.map(([k]) => cell(k, `${k} trays a week`, () => amounts.week(take, c.name, k))),
        h('td', num(c.sum.trays)), h('td', money(c.sum.revenue, true)), h('td', h('button.np-lt-open', { type: 'button', 'data-ask': !howOf(c).set, 'aria-label': `${c.name}, how a tray is sown: ${howWords(c)}`, dataset: { hook: 'live-how' }, onclick: into }, howWords(c))),
        h('td', { dataset: { f: 'seed' } }, seedText(c.sum.seeds, c.sum.seedG)), h('td', P.key('', into, { icon: 'more', label: `More of ${c.name}`, hook: 'live-more' })));
    });
    const week = key => num(m.crops.reduce((n, c) => n + c.takes.reduce((x, t) => x + (t.row[key] || 0), 0), 0)), season = ([k, words]) => {
      const el = th(words, 'a week');
      if (span) el.title = `${day(d(span[k][0].getTime ? E.d2s(span[k][0]) : span[k][0]))} to ${day(span[k][1])}`;
      return el;
    };
    const table = h('table', h('thead', h('tr', th('Crop'), th('Days'), th('A tray'), SEASONS.map(season), th('Trays'), th('Projected'), th('Cells, seeds'), th('Seed'), h('td'))), h('tbody', rows),
      h('tfoot', h('tr', h('th', { scope: 'row' }, 'All crops'), h('td'), h('td'), SEASONS.map(([k]) => h('td', week(k))), h('td', num(m.crops.reduce((n, c) => n + c.sum.trays, 0))), h('td', money(m.crops.reduce((n, c) => n + c.sum.revenue, 0), true)), h('td'), h('td', { dataset: { f: 'seed' } }, seedText(m.fig.seeds, m.fig.seedG)), h('td'))));
    return h('section.np-card.np-lt-crops-card', { 'aria-label': 'What the kitchens take' }, notes(m), table,
      h('footer', P.key('Add a crop', addCrop, { icon: 'plus', hook: 'live-crop-new' }), m.mine.length === 1 ? h('div', DATES.map(x => h('span', h('span', x[1]), dateKey(m.mine[0], x)))) : P.key('First and last weeks', datesWindow, { hook: 'live-dates-open' })),
      m.fig.sown ? h('p.np-lt-kept', { dataset: { hook: 'live-sown' } }, `${plural(m.fig.sown, 'batch is', 'batches are')} already sown and stay${m.fig.sown === 1 ? 's' : ''} as recorded.`) : null);
  }
  /** The trays to sow in a week, a crop once: { name, color, trays, sown, days, batches }. */
  function toSow(m, week) {
    const by = [];
    for (const b of m.fig.list) if (T.monday(b.sow) === week) {
      const x = { cropId: b.cropId, name: b.name };
      let c = by.find(o => same(o, x));
      if (!c) by.push(c = { ...x, color: m.toneOf(x), trays: 0, batches: [] });
      c.trays += b.trays;
      c.batches.push(b);
    }
    for (const c of by) {
      c.sown = c.batches.every(b => b.sown);
      c.days = [...new Set(c.batches.map(b => UI.DAYS[d(b.sow).getDay()]))];
    }
    return by;
  }
  /** The most live trays on the benches on a day of each week: the farm's own reading, or one kitchen's part of it. */
  function standing(m) {
    if (shown === 'all' || (m.all.length === 1 && figures().list.length === m.fig.list.length)) return new Map(Bench.figures().weeks.map(w => [w.week, (w.row && w.row.livePeak) || 0]));
    const out = new Map();
    for (const w of Bench.figures().weeks) {
      const days = Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(d(w.week), i)));
      out.set(w.week, Math.max(...days.map(k => m.fig.list.reduce((n, b) => n + (b.sow <= k && b.ready > k ? b.trays : 0), 0))));
    }
    return out;
  }
  function weeksOf(m) {
    const on = standing(m), byWeek = new Map(m.fig.weeks.map(w => [w.week, w])), most = Math.max(1, ...on.values());
    return [...new Set([...byWeek.keys(), ...on.keys()])].sort().map(week => ({ week, sow: toSow(m, week), ready: 0, revenue: 0, ...pick(byWeek.get(week)), on: on.get(week) || 0, most })).filter(w => w.sow.length || w.ready || w.on);
  }
  const pick = w => (w ? { ready: w.ready, revenue: w.revenue } : null);
  const barOf = w => h('i.np-lt-bar', { 'aria-hidden': 'true', style: { '--np-part': w.on / w.most } });
  const small = c => h('span.np-lt-sow', { dataset: { trays: String(c.trays) }, 'data-sown': c.sown, title: `${c.name}: ${c.sown ? 'sown' : 'sow'} ${plural(c.trays, 'tray')}, ${list(c.batches.map(b => `${UI.dayLong(d(b.sow))}, ready ${day(d(b.ready))}`).filter((x, i, a) => a.indexOf(x) === i))}` },
    trayEl(c.color), num(c.trays), c.days.length === 1 && c.days[0] === 'Mon' ? null : h('small', c.days.join(' ')));
  function weeksCard(m) {
    const rows = weeksOf(m).map(w => h('tr', { dataset: { week: w.week }, 'data-now': w.week === m.now },
      h('th', { scope: 'row' }, h('button', { type: 'button', title: 'This week’s jobs, trays and benches', dataset: { hook: 'live-week-open' }, onclick: () => View().openWeek(w.week) }, day(d(w.week)))),
      h('td', h('div.np-lt-sows', w.sow.map(small))), h('td', w.ready ? num(w.ready) : ''), h('td', w.revenue ? money(w.revenue, true) : ''), h('td', w.on ? h('div.np-lt-on', barOf(w), h('b', num(w.on))) : '')));
    const fullest = Bench.figures().pools.heated.tightest, over = fullest && fullest.cap && fullest.used - fullest.cap > 0.05;
    return h('section.np-card.np-lt-weeks', { 'aria-label': 'The season, week by week' }, h('div', { tabindex: '0', role: 'region', 'aria-label': 'Weeks' }, h('table', h('thead', h('tr', ['Week', 'Sow', 'Ready', 'Sales', 'On the benches'].map(x => h('th', { scope: 'col' }, x)))), h('tbody', rows))),
      fullest && fullest.used > 0 ? h('button.np-lt-full', { type: 'button', 'data-over': !!over, dataset: { hook: 'live-to-benches' }, onclick: () => View().openWeek(T.monday(E.d2s(fullest.date)), 'benches') }, h('span', 'Every tray on the heated benches, fullest ', h('b', day(fullest.date)), `: ${num(fullest.used, 0)}${fullest.cap ? ` of ${num(fullest.cap)}` : ''}`), P.icon('right')) : null);
  }

  // ── on a phone ──
  const Jobs = week => root.LRFSowView.tasks().filter(t => t.sow && t.line.kind === 'live' && T.monday(t.line.date) === week);
  let ticked = -1e9;
  function sowCard(m) {
    // one job holds a crop's sowing for every kitchen, so a crop's ring counts them all, also with one kitchen on screen
    const crops = toSow({ ...m, fig: figures() }, m.now).filter(c => m.crops.some(x => same(x, c)) || shown === 'all'), jobs = Jobs(m.now);
    const rows = crops.map(c => {
      const ids = new Set(c.batches.map(b => b.p.id)), mine = jobs.filter(t => t.line.members.some(x => ids.has(x.p.id))), open = mine.filter(t => t.state === 'open' || t.state === 'part').map(t => t.key), row = m.crops.find(x => same(x, c));
      const spare = c.batches.some(b => b.spare), by = m.all.length > 1 || spare ? [...m.all.map(p => [kitchenOf(p), c.batches.filter(b => b.planId === p.id)]), ['Extra', c.batches.filter(b => b.spare)]].map(([name, list]) => [name, list.reduce((n, b) => n + b.trays, 0)]).filter(x => x[1]) : [];
      // the list may move under the finger, so a second press within a moment is not taken
      const press = e => {
        if (e.timeStamp - ticked < 700) return;
        ticked = e.timeStamp;
        if (c.sown || !open.length) Desk().takeBack(mine.map(t => t.key));
        else Desk().record(open);
      };
      return h('li', h('button.np-lt-ring', { type: 'button', 'aria-pressed': String(c.sown), 'aria-label': `${c.name}, ${plural(c.trays, 'tray')} sown`, disabled: !mine.length, onclick: press }, P.icon('tick')),
        row ? tileOf(row) : P.tile({ cropId: c.cropId, color: c.color, label: c.name }), h('p', h('b', c.name), h('small', by.length > 1 ? by.map(x => `${x[0]} ${num(x[1])}`).join(', ') : by.length ? by[0][0] : c.days.join(', '))), h('span', trayEl(c.color), `× ${num(c.trays)}`));
    });
    return h('section.np-card.np-lt-list', { dataset: { hook: 'live-sow' } }, h('header', h('h3', `Sow ${day(d(m.now))}`), crops.length ? h('span', plural(crops.reduce((n, c) => n + c.trays, 0), 'tray')) : null), crops.length ? h('ul', rows) : h('p', 'No live trays to sow this week'));
  }
  function comingCard(m) {
    const ahead = weeksOf(m).filter(w => w.week > m.now), rows = allWeeks ? ahead : ahead.slice(0, AHEAD);
    if (!ahead.length) return null;
    return h('section.np-card.np-lt-list', h('header', h('h3', 'Coming weeks'), h('span', 'on the benches')), h('ul', rows.map(w => h('li', { dataset: { week: w.week } }, h('button', { type: 'button', onclick: () => View().openWeek(w.week, 'live') },
      h('p', h('b', day(d(w.week))), h('small', [w.sow.length ? `Sow ${num(w.sow.reduce((n, c) => n + c.trays, 0))}` : '', w.ready ? `${num(w.ready)} ready` : '', w.revenue ? money(w.revenue, true) : ''].filter(Boolean).join(', '))), w.on ? h('div.np-lt-on', barOf(w), h('b', num(w.on))) : null)))),
    ahead.length > rows.length ? P.key(`${num(ahead.length - rows.length)} more weeks`, () => {
      allWeeks = true;
      render();
    }) : null);
  }
  const takesCard = m => h('section.np-card.np-lt-list', { dataset: { hook: 'live-takes' } }, h('header', h('h3', 'What they take'), h('span', 'spring, summer, fall')), h('ul', m.crops.map(c => h('li', { dataset: { row: c.key } }, h('button', { type: 'button', onclick: () => cropWindow(c.key) },
    tileOf(c), h('p', h('b', c.name), h('small', SEASONS.map(([k]) => num(c.takes.reduce((n, t) => n + (t.row[k] || 0), 0))).join(', ') + ' a week')), P.icon('right'))))),
  h('div.np-lt-keys', P.key('Add a crop', addCrop, { icon: 'plus' }), P.key('Dates', datesWindow), shown === 'all' ? null : P.key('This kitchen', () => kitchenWindow(shown))));

  // ── the page ──
  const render = () => View().render();
  const noteOf = m => (m.all.length || m.fig.trays ? `${plural(m.fig.trays, 'tray')}, ${money(m.fig.revenue, true)} projected` : 'No kitchen yet');
  const choice = m => (m.all.length > 1 ? P.segment('Kitchen', [['all', m.all.length === 2 ? 'Both kitchens' : 'All kitchens'], ...m.all.map(p => [p.id, UI.own(kitchenOf(p))])], shown, to => {
    asked = to;
    render();
  }) : null);
  /** The head's note and keys on a computer. */
  function head() {
    const m = model();
    return { keys: [h('span.np-note', { id: 'ltNote' }, noteOf(m)), choice(m), shown !== 'all' ? P.key('', () => kitchenWindow(shown), { icon: 'more', look: 'white', label: `${kitchenOf(m.mine[0])}: name, customer, delete`, hook: 'live-kitchen-open' }) : null, m.all.length ? P.key('Add a kitchen', addKitchen, { icon: 'plus', look: 'white', hook: 'live-kitchen-new' }) : null] };
  }
  function draw(host) {
    const m = model(), small = phone(), page = h('div.np.np-lt', { 'data-phone': small });
    if (small) {
      const by = (n, icon, label) => P.key('', () => View().openWeek(E.d2s(E.addDays(d(m.now), n * 7)), 'live'), { icon, look: 'white', label });
      page.append(P.phoneHead('Nursery', { note: `${plural(m.fig.trays, 'tray')}, ${money(m.fig.revenue, true)}`, keys: h('div.np-trio', by(-1, 'left', 'The week before'), by(1, 'right', 'The next week')) }));
      if (m.all.length > 1) page.append(choice(m));
      page.append(...(m.all.length || m.fig.trays ? [...notes(m), sowCard(m), comingCard(m), m.crops.length ? takesCard(m) : null].filter(Boolean) : [none()]));
      if (m.all.length) page.append(P.key('Add a kitchen', addKitchen, { icon: 'plus', look: 'white' }));
    } else page.append(m.all.length ? cropTable(m) : none(), ...(m.fig.trays ? [weeksCard(m)] : []));
    host.append(page);
    // the weeks open on the one in hand, with the one before it in sight, and stay where they were when a figure is changed
    const weeks = page.querySelector('.np-lt-weeks > div'), now = weeks && weeks.querySelector('[data-now]');
    if (now) weeks.scrollTop = seen === m.now && at != null ? at : now.offsetTop - now.offsetHeight * 2;
    seen = m.now;
    if (weeks) weeks.addEventListener('scroll', () => (at = weeks.scrollTop), { passive: true });
    if (box) box.paint();
  }
  let seen = null, at = null;
  root.LRFLiveTrays = { draw, head, figures, forget: () => {
    shut();
    at = seen = null;
    allWeeks = false;
  } };
})(window);
