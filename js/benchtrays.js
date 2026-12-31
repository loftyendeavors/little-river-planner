/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Bench Trays, on Successions (drawing: docs/design/successions/bench-trays/round-2): what is sown for the kitchens each week, how many trays more
 * of each crop in case some fail, and the room that leaves on the heated benches, as one season under one hill.
 *
 * js/trays.js works out every figure from the plan as it would then be saved. It opens on one extra of each, offered: nothing is in the plan
 * until its key is pressed, and that is one step. js/sowingspage.js gives it its place, beside the crops.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, P = root.LRFParts, T = root.LRFTrays, { h, s, add, clear, num } = root.LRFUI;
  const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'], MOST = 9;   // extra trays of a crop a week, at most
  const day = E.s2d, said = (d, o = { month: 'long', day: 'numeric' }) => day(d).toLocaleDateString('en-US', o).replace(/ (\d+)$/, '\u00a0$1'), brief = d => said(d, { month: 'short', day: 'numeric' });
  const each = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`, weeksFrom = (a, b) => E.dayDiff(day(b), day(a)) / 7;

  // each: the extra of each crop asked for, { cropId: trays }; from: the plan's own record it was read from; open: the crop whose sowings are listed;
  // week: the week the hill is read at, null for the fullest; step: the last change made here, while Undo can take it back
  const ui = { each: {}, from: undefined, open: '', week: null, step: null, busy: false };
  let known = null, dragging = null;

  const kitchens = () => T.kitchensOf(App.state.plan, App.planYear());
  /** A farm that leaves Restaurants out reads of no kitchen here: its trays are to sell. */
  const forWhom = () => (App.feature('restaurants') ? 'for the kitchens' : 'to sell');
  const crops = () => (App.feature('nursery') ? T.wantedOf(kitchens()).filter(c => c.weeks.length) : []);
  /** The season without extras, worked out once for a plan and a day: a press then only lays trays on it. */
  function base() {
    const eng = App.state.engine, today = App.today();
    if (known && known.eng === eng && known.today === today) return known.at;
    const year = App.planYear(), at = T.standing(App.state.plan, year, { E, today, now: '', records: {}, engineOf: bare => {
      const ops = T.ops(App.state.plan, bare);
      return ops.length ? App.engineAfter(ops) : eng;
    } });
    known = { eng, today, at };
    return at;
  }
  /** What is asked for follows the plan's own record when that is changed anywhere, and is one of each while there is none. */
  function sync(list) {
    const record = T.extraOf(App.state.plan, App.planYear()), from = record ? JSON.stringify([record.id, record.rows.map(r => [r.cropId, r.spring])]) : '';
    if (from !== ui.from) {
      if (record) ui.each = Object.fromEntries(record.rows.map(r => [r.cropId, r.spring]));
      else if (ui.from === undefined || !Object.keys(ui.each).length) ui.each = {};
      ui.from = from;
    }
    for (const c of list) if (ui.each[c.cropId] == null) ui.each[c.cropId] = record ? 0 : 1;
    if (ui.step && ui.step !== App.state.undo.at(-1)) ui.step = null;
  }

  const photo = c => h('span.np-cs-photo', root.LRFThumbs.el({ cropId: c.cropId, varietyId: c.varietyId || undefined, color: App.state.engine.cropColor(App.state.engine.crop(c.cropId)), label: c.name, size: 48 }));
  /** Its line in the list of crops, or null where no kitchen takes trays. */
  function row(on, press) {
    const list = crops();
    if (!list.length) return null;
    return h('button.np-cs-crop', { type: 'button', 'aria-current': on ? 'true' : null, dataset: { hook: 'cs-bench', set: 'bench' }, onclick: press }, photo({ ...list[0], varietyId: list[0].weeks[0].varietyId }),
      h('span', h('b', 'Bench Trays'), `${each(list.length, 'crop')} ${forWhom()}`), h('em'));
  }

  // ── words ──
  const places = (n, cap) => Math.floor(cap - n + 0.05), over = (n, cap) => Math.ceil(n - cap - 0.05);
  function words(got, top) {
    const some = got.crops.filter(c => ui.each[c.cropId] > 0), n = some.length ? ui.each[some[0].cropId] : 0, alike = some.length === got.crops.length && some.every(c => ui.each[c.cropId] === n), much = NUM[n] || num(n);
    const what = !some.length ? 'No tray to spare if one fails.' : alike ? `${much} extra of each` : some.length === 1 ? `${much} extra ${some[0].name}` : 'The extra trays', many = alike || some.length === 1 ? n > 1 : true;
    const soon = got.first ? `The first extra is sown ${day(got.first).toLocaleDateString('en-US', { weekday: 'long' })}, ${said(got.first)}.` : some.length ? 'Every sowing day of the season is past, or its extra is sown.' : App.feature('restaurants') ? 'What is sown is exactly what the kitchens want.' : 'What is sown is exactly what is to sell.';
    if (got.full.length) {
      const long = got.full.length > 1 ? `from ${said(got.full[0])} to ${said(got.full.at(-1))}` : `on ${said(got.full[0])}`, plenty = `${each(over(top.most, got.cap), 'tray')} too many on ${said(top.day)}.`;
      return [plenty, `The heated benches are over full ${long}${got.crowded ? '. Take some off to add the rest.' : ', without any extra.'}`];
    }
    if (!some.length) return [what, soon];
    if (!got.cap) return [`${what} ${many ? 'are' : 'is'} ${each(got.extra, 'tray')} more.`, 'Say in the Nursery how many trays the heated benches hold, and this shows whether they fit.'];
    return [`${what} ${many ? 'fit' : 'fits'} all season.`, soon];
  }

  // ── the hill ──
  /** The weeks on screen: from a little before the first tray is sown to the week after the last is ready, and wherever the benches are fullest. */
  function shown(got, small, top) {
    const runs = got.crops.flatMap(c => c.runs), first = runs.map(r => r.from).sort()[0], last = runs.map(r => T.add(r.last, E.dayDiff(day(r.ready), day(r.from)))).sort().at(-1);
    const from = [T.add(T.monday(first), small ? -14 : -28), top.key].sort()[0], to = [T.add(T.monday(last), 7), top.key].sort().at(-1);
    return got.weeks.filter(w => T.monday(w.key) >= from && w.key <= to);
  }
  function hill(got, weeks, top) {
    const small = P.onPhone(), n = weeks.length, i = Math.max(0, weeks.findIndex(w => w.key === (ui.week || top.key))), w = weeks[i], cap = got.cap, high = Math.max(cap * 1.25, top.most * 1.18, 10), step = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find(x => high / x <= 4) || Math.ceil(high / 4);
    const months = weeks.reduce((out, x, k) => {
      const m = day(x.key).getMonth(), was = out.at(-1);
      if (was && was.m === m) was.z = k + 1;
      else out.push({ m, a: k, z: k + 1, key: x.key });
      return out;
    }, []);
    const scale = [];
    for (let v = 0; v <= (cap ? Math.min(cap * 0.94, high) : high * 0.9); v += step) scale.push([v, v && v + step > (cap ? Math.min(cap * 0.94, high) : high * 0.9) && !small ? `${num(v)} trays` : num(v)]);
    const points = of => weeks.map((x, k) => [k + 0.5, x[of]]), more = weeks.some(x => x.most > x.base + 1e-9), free = places(w.most, cap), much = cap > 0 && w.most > cap + 0.05;
    const figure = !cap ? each(Math.round(w.most), 'tray') : much ? `${num(over(w.most, cap))} too many` : `${num(free)} free`;
    const el = P.land({ label: 'Trays on the heated benches', from: 0, to: n, tall: small ? 168 : 180, high, scale, sheets: more ? [{ points: points('most') }, { points: points('base'), tone: 'pale' }] : [{ points: points('base'), tone: 'pale' }],
      shade: months.filter(q => q.m % 2).map(q => [q.a, q.z]), line: cap ? { at: cap, words: `Full, ${num(cap)}` } : undefined,
      pins: [{ x: i + 0.5, y: w.most, name: brief(w.day), figure, look: much ? 'needs' : 'strong' }], places: months.filter(q => q.z - q.a > 2).map(q => [q.a + 0.15, day(q.key).toLocaleDateString('en-US', { month: 'short' })]),
      own: got.full.length ? c => ({ over: [s('clipPath', { id: 'np-bt-over' }, s('rect', { x: 0, y: -40, width: c.wide, height: c.Y(cap) + 40 })), s('path', { class: 'np-bt-over', d: `${c.edge(points('most'))}V${c.tall + 9}H${c.X(0.5)}Z`, 'clip-path': 'url(#np-bt-over)' })] }) : null });
    const view = el.querySelector('.np-land-view');
    for (const [k, v] of Object.entries({ role: 'slider', tabindex: '0', 'aria-label': 'Room on the heated benches, week by week', 'aria-valuemin': '0', 'aria-valuemax': String(n - 1), 'aria-valuenow': String(i),
      'aria-valuetext': `${said(w.day)}: ${each(Math.round(w.most), 'tray')}${cap ? `, ${figure}` : ''}` })) view.setAttribute(k, v);
    view.dataset.hook = 'bt-hill';
    return el;
  }
  /** The hill in its place, read at a week by dragging over it or by the arrow keys; only the hill is drawn again as it is read. */
  function hillBox(got, top) {
    const weeks = shown(got, P.onPhone(), top), box = h('div.np-bt-hill', hill(got, weeks, top)), view = () => box.querySelector('.np-land-view');
    const at = k => {
      const w = weeks[Math.max(0, Math.min(weeks.length - 1, k))], held = view() === document.activeElement;
      if (w.key === (ui.week || top.key)) return;
      ui.week = w.key;
      box.replaceChildren(hill(got, weeks, top));
      if (held) view().focus({ preventScroll: true });
    }, now = () => weeks.findIndex(w => w.key === (ui.week || top.key));
    const seek = e => {
      const r = view().getBoundingClientRect();
      at(Math.floor((e.clientX - r.left) / r.width * weeks.length));
    };
    box.addEventListener('pointerdown', e => {
      if (!e.target.closest('.np-land-view')) return;
      dragging = seek;
      seek(e);
    });
    box.addEventListener('keydown', e => {
      const to = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -4, PageUp: 4, Home: -Infinity, End: Infinity }[e.key];
      if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      at(now() + to);
    });
    return { box, weeks };
  }
  root.addEventListener('pointermove', e => dragging && dragging(e));
  for (const what of ['pointerup', 'pointercancel', 'blur']) root.addEventListener(what, () => {
    dragging = null;
  });

  // ── the crops ──
  function crop(c, weeks, redraw) {
    const n = ui.each[c.cropId] || 0, open = ui.open === c.cropId, part = v => `${(100 * Math.max(0, Math.min(weeks.length, v)) / weeks.length).toFixed(2)}%`, at = d => weeksFrom(weeks[0].key, d), monday = c.runs.every(r => day(r.from).getDay() === 1);
    return h('div.np-bt-crop', { dataset: { crop: c.cropId } }, h('div.np-bt-row',
      h('button.np-bt-who', { type: 'button', 'aria-expanded': String(open), dataset: { hook: 'bt-who', set: `who-${c.cropId}` }, onclick: () => {
        ui.open = open ? '' : c.cropId;
        redraw();
      } }, photo(c), h('span', h('b', c.name), h('span', `${each(c.days, 'day')} to ready`, P.icon('down')))),
      h('div.np-bt-line', { 'aria-hidden': 'true' }, c.runs.map(r => h('span.np-bt-run', { style: { left: part(at(r.from)), width: `calc(${part(at(r.last) + 1)} - ${part(at(r.from))})`, '--np-part': r.extra / Math.max(1, r.kitchens + r.extra) } }, h('i'), h('span', h('b', num(r.kitchens + r.extra)), h('em', brief(r.from)))))),
      P.stepper(`Extra ${c.name}`, n, '', way => {
        ui.each[c.cropId] = Math.max(0, Math.min(MOST, n + way));
        ui.week = null;
        redraw();
      }, { least: 0, most: Math.max(MOST, n) })),
    open ? h('ul.np-bt-list', c.runs.map(r => h('li', h('b', r.from === r.last ? `${num(r.kitchens + r.extra)} once` : `${num(r.kitchens + r.extra)} every ${monday ? 'Monday' : 'week'}`), h('span', r.from === r.last ? brief(r.from) : `${brief(r.from)} to ${brief(r.last)}`),
      h('span', r.extra ? `${num(r.kitchens)} ${forWhom()}, ${num(r.extra)} extra` : `all ${num(r.kitchens)} ${forWhom()}`)))) : null);
  }

  // ── the page ──
  async function save(got) {
    if (ui.busy) return;
    ui.busy = true;
    const done = await App.saveExtraTrays(got.more > 0 ? `${each(got.more, 'extra tray')} added` : got.more < 0 ? `${each(-got.more, 'extra tray')} taken off` : 'Extra trays changed', { ...ui.each });
    ui.busy = false;
    if (done && !done.unchanged) ui.step = App.state.undo.at(-1);
    root.LRFSowingsPage.draw(0);
  }
  /** Taken back, the plan is as it was, and what was asked for is offered again. */
  function undo() {
    const asked = { ...ui.each };
    if (!App.undo({ quiet: true, forStep: ui.step })) return;
    if (!T.extraOf(App.state.plan, App.planYear())) ui.each = asked;
    ui.step = null;
    root.LRFSowingsPage.draw(0);
  }
  function draw(host, back) {
    const small = P.onPhone(), list = crops(), redraw = () => {
      const held = root.LRFTowerSheets.held(host), at = host.scrollTop;
      draw(host, back);
      host.scrollTop = at;
      held();
    };
    sync(list);
    const got = T.weigh(base(), ui.each), top = got.weeks.reduce((a, w) => (w.most > a.most + 1e-9 ? w : a)), [title, note] = words(got, top), { box, weeks } = hillBox(got, top), much = got.full.length > 0, kept = !got.changed && got.extra > 0;
    const amounts = P.key(App.feature('restaurants') ? 'Kitchens’ Amounts' : 'Live Trays', () => {
      if (small) root.LRFSowView.openPage('trays');   // a phone has its pages in Tasks
      root.LRFTraysView.open('live');
    }, { look: 'pale', hook: 'bt-amounts' });
    const state = kept ? h('p', { role: 'status', dataset: { hook: 'bt-state' } }, P.icon('tick'), h('span', h('b', small ? `${num(got.extra)} added` : `${each(got.extra, 'extra tray is', 'extra trays are')} in the plan`)))
      : h('p', { role: 'status', 'data-over': much, dataset: { hook: 'bt-state' } }, got.cap ? h('span', h('b', much ? `${num(over(top.most, got.cap))} too many` : `${each(places(top.most, got.cap), 'place')} free`), small ? `on ${brief(top.day)}` : `on the fullest day, ${said(top.day)}`) : null);
    const go = (name, shut) => P.key(name, () => save(got), { look: shut ? undefined : 'go', shut, hook: 'bt-go' });
    const main = kept ? (ui.step ? P.key('Undo', undo, { look: 'pale', hook: 'bt-undo' }) : null) : got.crowded && got.more >= 0 ? go('Does Not Fit', true) : got.more > 0 ? go(`Add ${each(got.more, 'Tray')}`) : got.more < 0 ? go(`Take ${each(-got.more, 'Tray')} Off`) : got.changed ? go('Save The Change') : go('Nothing To Add', true);
    const monday = got.crops.every(c => c.runs.every(r => day(r.from).getDay() === 1 && day(r.last).getDay() === 1));
    host.classList.add('np-bt');
    host.removeAttribute('aria-busy');
    add(clear(host), small ? h('button.np-cs-back', { type: 'button', onclick: back }, P.icon('left'), 'All Crops') : null,
      h('header', h('div', h('p', 'Bench Trays'), h('h2.np-cs-ans', title), h('p', note))),
      h('div.np-bt-time', h('div.np-bt-sum', h('p', h('b', num(got.total)), small ? 'trays' : 'trays this season'), h('p', h('b', num(got.extra)), 'of them extra')), box),
      h('div.np-bt-names', h('h3', monday ? 'Sown Every Monday' : 'Sown Every Week'), h('h3', 'Extra A Week')), h('div', got.crops.filter(c => c.runs.length).map(c => crop(c, weeks, redraw))),
      small ? h('div.np-bt-more', amounts) : null, h('div.np-bt-foot', state, small ? null : amounts, main));
  }
  root.LRFBenchTrays = { row, draw, any: () => crops().length > 0, now: () => ({ ui, got: T.weigh(base(), ui.each) }) };
})(window);
