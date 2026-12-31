/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Successions, planned from a crop (#1305; drawing: docs/design/successions/from-a-crop): the crops that run out before the season ends at the left,
 * one crop's year as hills beside them, pale for what is planned and dark for what new sowings would add. Under the hills are the sowings, which
 * open to be moved, and the few things that change them. The list can be turned to the crops that are not in the plan
 * (docs/design/successions/new-crop), which open the same way. Nothing is in the plan until Add, and each change is one step that Undo takes back.
 *
 * js/cropsowings.js works out every sowing. A proposal takes a tenth of a second to a second, so a press is drawn first and worked out after it;
 * what was on screen stays until the answer is there.
 *
 * What is sown for the kitchens on the heated benches is one line of the list, and a page of its own beside it (js/benchtrays.js).
 *
 *   LRFSowingsPage.open({ cropId, bench })   the page, on a crop where one is named, or on the bench trays
 *   LRFSowingsPage.inCrop(), toList() on a phone a crop lies over the list; toList() is one step back
 *   LRFSowingsPage.list(), toOthers()  'other' while the list is the crops that are not in the plan, and that list
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, F = root.LRFForecast, P = root.LRFParts, UI = root.LRFUI, { $, h, add, clear, num, toast } = UI;
  const Bench = () => root.LRFBenchTrays;
  const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], word = n => NUM[n] || num(n);
  const WHERE = { bed: ['bed', 'beds', 'Beds'], tower: ['tower', 'towers', 'Towers'], containers: ['crate', 'crates', 'Crates'] };
  const MOST = 9, AT_A_TIME = 16;       // sowings at most, and towers planted in one of them
  const TINY = 0.05;                    // less than this in a week is written 0
  const WAIT = 120, NEXT = 40;          // ms after a press before its answer is worked out, so that only the last of several is; and between two crops of the list
  const LEAST = 140, LOW = 184, HIGH = 304;   // how tall the hills are drawn on a computer, by the room the rest leaves
  const FEW = 3;                        // sowings of the plan shown before "All Sowings"
  const iso = E.d2s, day = E.s2d, later = E.addDays, usd = UI.dollars, low = s => s.toLowerCase();
  const said = (d, o) => d.toLocaleDateString('en-US', o || { month: 'long', day: 'numeric' }), brief = d => said(d, { month: 'short', day: 'numeric' });
  const hold = text => text.replace(/([A-Z][a-z]+) (\d+)/g, '$1\u00a0$2');   // a month and its day stay on one line
  const span = (a, z, f = said) => (iso(a) === iso(z) ? f(a) : a.getMonth() === z.getMonth() ? `${f(a)} to ${z.getDate()}` : `${f(a)} to ${f(z)}`);
  const phone = () => P.onPhone(), here = () => App.state.view === 'sowings' && App.state.ready;
  const early = (list, of) => list.reduce((d, x) => (of(x) < d ? of(x) : d), of(list[0])), late = (list, of) => list.reduce((d, x) => (of(x) > d ? of(x) : d), of(list[0]));
  const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });

  // id: the crop in hand. ask: what is asked for it (js/cropsowings.js), null where nothing is planned of it. row: the sowing of a proposal that is open;
  // bench: the bench trays are in hand, and no crop; other: the list is of the crops that are not in the plan; pop: 'when', 'where' or 'ft', the choice that is open; kept: the first planting of the sowing in the plan that is open; crop: on a phone, whether a crop is open
  const ui = { id: '', other: false, bench: false, ask: null, row: null, pop: '', kept: '', all: false, more: false, crop: false, done: null, steps: [], shift: null, why: '' };
  let lens = null;   // the lengths last worked out: they stand until the answer to the last press is there
  let now = null, known = new Map(), shown = null, dues = new Map(), timer = 0, still = false;

  // ── what the page knows ──
  /** What js/cropsowings.js reads of the plan as it stands. */
  function read() {
    const eng = App.seenEngine(), today = App.today(), year = App.planYear();
    if (now && now.eng === eng && now.today === today && now.year === year) return now;
    const filled = now && ui.ask && !ui.ask.way && bare(crop(), ui.ask);
    known = new Map();
    shown = null;
    now = { eng, today, year, of: root.LRFCropSowings.read(eng, { year, today, shows: App.shows(eng) }) };
    // the plan was changed meanwhile, on the Map or on another device, and has something to pick in those weeks: the crop is looked at anew
    if (filled && !bare(crop(), ui.ask)) Object.assign(ui, { ask: begun(crop()), row: null, pop: '' });
    return now;
  }
  const crop = () => now.of.crop(ui.id), gap = c => c.gaps[0], main = c => Object.keys(c.kinds).filter(k => WHERE[k]).sort((a, b) => c.kinds[b].length - c.kinds[a].length)[0] || 'bed';
  const fresh = (c, g) => ({ kind: main(c), from: g.from, to: g.to, n: c.isNew ? 1 : 0, each: 0, ft: 0, want: 0, way: '', off: [], out: [], moved: {} });
  /** What a crop opens on: its first empty weeks, or nothing where it has none, or where nobody has looked at a new crop's figures. */
  const begun = c => (c && gap(c) && !(c.isNew && c.unsure) ? fresh(c, gap(c)) : null);
  /** Whether all the weeks asked for are weeks with none. */
  const bare = (c, { from, to }) => !!c && c.gaps.some(x => x.from <= from && to <= x.to);
  const keyOf = (id, ask) => `${id}|${JSON.stringify(ask)}`;
  /** The answer to what is asked: the one worked out for it, or the last one of this crop until then. late: it is still to come. */
  function answer() {
    if (!ui.ask) return { p: null, late: false };
    const key = keyOf(ui.id, ui.ask), p = known.get(key);
    if (p) shown = { id: ui.id, p };
    return p ? { p, late: false } : { p: shown && shown.id === ui.id ? shown.p : null, late: true };
  }
  function work(id, ask) {
    const key = keyOf(id, ask);
    if (!known.has(key)) known.set(key, now.of.propose(id, ask));
    return known.get(key);
  }
  const gapKey = c => `${gap(c).from}|${gap(c).to}`;
  /** The day the next sowing of a crop that runs out is due: a Date, null where none fits, undefined while it is not worked out. */
  const due = c => (dues.get(c.id)?.gap === gapKey(c) ? dues.get(c.id).sow : undefined);
  /** The crops that run out: by the day the next sowing is due once all of them are known, by the day they run out until then. */
  function lacks() {
    const list = now.of.crops().filter(gap), known1 = list.every(c => due(c) !== undefined);
    return list.sort((a, b) => (known1 ? (due(a) || Infinity) - (due(b) || Infinity) : 0) || gap(a).from.localeCompare(gap(b).from));
  }
  const rest = () => now.of.crops().filter(c => !gap(c)).sort((a, b) => b.sown - a.sown || a.first - b.first);
  /** What is still to be worked out while the page is up: the answer to the last press, then the days the list says, a crop at a time. */
  function seek(wait) {
    clearTimeout(timer);
    if (!here()) return;
    const asks = ui.ask && !known.has(keyOf(ui.id, ui.ask)), next = asks ? null : now.of.crops().find(c => gap(c) && (due(c) === undefined || dues.get(c.id).eng !== now.eng));
    if (!asks && !next) return;
    timer = setTimeout(() => {
      if (!here()) return;
      read();
      if (asks) {
        if (ui.ask) work(ui.id, ui.ask);
        draw();
        return;
      }
      const c = now.of.crop(next.id);
      if (c && gap(c)) {
        const { sowings } = work(c.id, fresh(c, gap(c)));
        dues.set(c.id, { gap: gapKey(c), eng: now.eng, sow: sowings.length ? early(sowings, s => s.sow) : null });
      }
      drawList();
      seek(NEXT);
    }, wait);
  }

  // ── words ──
  const much = (n, c) => F.amount(n < 10 && c.unit === 'lb' ? Number(n.toFixed(1)) : Math.round(n), c.unit, c.group);
  const each = (n, list) => `${num(n)} ${n === 1 ? list[0] : list[1]}`;
  const photo = (c, size) => h('span.np-cs-photo', root.LRFThumbs.el({ cropId: c.id, color: now.eng.cropColor(now.eng.crop(c.id)), label: c.name, size }));
  const place = id => {
    const b = now.eng.bedOf(id);
    return { garden: now.eng.gardenOf(b).name, number: b.bed };
  };
  /** In how many of the weeks a crop could be picked in these sowings are picked. */
  function reach(c, p) {
    const length = (a, z) => E.dayDiff(z, a) + 1, days = c.gaps.map(g => [day(g.from), day(g.to)]), all = Math.round(days.reduce((n, [a, z]) => n + length(a, z), 0) / 7), n = p.sowings.length, got = new Set();
    for (const s of p.sowings) for (let d = s.first; d <= s.last; d = later(d, 1)) if (days.some(([a, z]) => d >= a && d <= z)) got.add(iso(d));
    const weeks = Math.min(all, Math.round(got.size / 7));
    return `${word(n)} ${n === 1 ? 'sowing is' : 'sowings are'} picked in ${weeks >= all ? 'all' : `${num(weeks)} of`} its ${num(all)} weeks.`;
  }
  /** The same for a crop that is not in the plan: when it could be picked, and what these sowings are of that. */
  function newWords(c, p) {
    const g = ui.ask;
    if (!g) return ['Its figures aren’t checked yet.', 'Look at its days, yield and price first. The dates and amounts here come from them.'];
    const title = `Can be picked ${c.gaps.map(x => span(day(x.from), day(x.to))).join(', and ')}.`, n = p ? p.sowings.length : 0;
    if (!n) return [title, p ? p.error || 'No bed is open for it.' : 'Looking for open places.'];
    return [title, (c.hot ? 'Too hot for it between. ' : '') + (!g.want ? reach(c, p) : p.short > TINY ? `On average ${much(p.rate, c)} a week, less than the ${much(g.want, c)} you asked for.` : `These sowings give about ${much(p.rate, c)} a week.`)];
  }
  /** What stands over the hills: the answer, and one line under it. */
  function words(c, p, waits) {
    if (c.isNew) return newWords(c, p);
    const g = ui.ask;
    if (!g) {
      const left = gap(c), off = [...c.rests].sort((a, b) => b.n - a.n)[0], sum = `${word(c.sown)} ${c.sown === 1 ? 'sowing gives' : 'sowings give'} ${much(c.total, c)}${c.price ? `, about ${usd(c.worth)}` : ''}.`;
      return [left ? `Still nothing to pick ${span(day(left.from), day(left.to))}.` : c.sown === 1 ? `Picked once, ${span(c.first, c.last)}.` : off ? `Picked ${span(c.first, c.last)}, but not ${span(off.from, off.to)}.` : `Picked ${span(c.first, c.last)}, with no break.`,
        (off && off.hot ? `Too hot for it ${span(off.from, off.to)}. ` : '') + sum];
    }
    const none = `${bare(c, g) ? 'Nothing' : 'More'} to pick ${span(day(g.from), day(g.to))}.`;
    if (!p) return [g.way ? (g.way === 'earlier' ? `Before ${said(c.first)}` : `After ${said(c.last)}`) : none, 'Looking for open places.'];
    const n = p.sowings.length, one = n === 1, from = n ? said(early(p.sowings, s => s.sow)) : '', hot = c.rests.find(r => r.hot);
    if (g.way) {
      return n ? [g.way === 'earlier' ? `Pick from ${said(early(p.sowings, s => s.first))} instead of ${said(c.first)}.` : `Pick until ${said(late(p.sowings, s => s.last))} instead of ${said(c.last)}.`, `${word(n)} more ${one ? 'sowing' : 'sowings, the first'} on ${from}. ${missed(p)}`]
        : [waits ? 'Looking for open places.' : `Nothing more fits ${g.way === 'earlier' ? `before ${said(c.first)}` : `after ${said(c.last)}`}.`, 'No place is open, or the season refuses it.'];
    }
    return [none, !n ? p.error || `No ${WHERE[g.kind][0]} is open for it.`
      : `${word(n)} ${one ? 'sowing' : 'sowings'}${bare(c, g) ? ` ${one ? 'fills' : 'fill'} ${p.open ? 'part of it' : 'it'}` : ''}, ${one ? 'sown' : 'the first'} on ${from}.${g.want ? ` That is about ${much(p.rate, c)} a week.` : p.open ? ` ${missed(p)}` : hot ? ` Too hot for it ${span(hot.from, hot.to)}.` : ''}`];
  }
  function missed(p) {
    const list = [...p.missed].sort((a, b) => a - b).slice(0, 3).map(brief);
    return list.length ? `No ${WHERE[ui.ask.kind][0]} is open for picking ${list.join(', ').replace(/, ([^,]*)$/, ' or $1')}.` : '';
  }

  // ── the crops ──
  function row(c) {
    const g = gap(c), sow = g && due(c);
    return h('button.np-cs-crop', { type: 'button', 'aria-current': c.id === ui.id ? 'true' : null, dataset: { hook: 'cs-crop', crop: c.id, set: c.id }, onclick: () => choose(c.id, true) }, photo(c, 48),
      h('span', h('b', c.name), hold(g ? `none ${span(day(g.from), day(g.to), brief)}` : span(c.first, c.last, brief))), h('em', g ? (sow ? h('b', `Sow ${brief(sow)}`) : null) : c.sown > 1 && !c.rests.length ? P.icon('check') : null));
  }
  /** A crop that is not in the plan: when it is picked and the first day to sow it, but no day where nobody has looked at its figures. */
  function otherRow(c) {
    return h('button.np-cs-crop', { type: 'button', 'aria-current': c.id === ui.id ? 'true' : null, dataset: { hook: 'cs-crop', crop: c.id, set: c.id }, onclick: () => choose(c.id, true) }, photo(c, 48),
      h('span', h('b', c.name), c.unsure ? 'its figures aren’t checked yet' : hold(`pick ${span(c.first, c.last, brief)}`)), h('em', c.unsure ? null : [h('b', `Sow ${brief(c.sow)}`), c.price ? `${usd(c.oneWorth)} a bed` : null]));
  }
  function otherParts() {
    const { eng, of } = now, all = of.others(), seed = all.filter(c => c.seeds), none = all.filter(c => !c.seeds), listed = eng.plan.settings.cropTypeList || {}, mine = none.filter(c => root.LRFPanels.isMine(eng.crop(c.id), new Map(), eng.varietiesOf(c.id), listed)), others = none.filter(c => !mine.includes(c));
    const some = ui.all ? others : others.slice(0, FEW), fall = of.setInFall(), group = (name, list) => (list.length ? [h('h3', name), list.map(otherRow)] : null);
    return [h('button.np-cs-back', { type: 'button', dataset: { hook: 'cs-planned' }, onclick: toPlanned }, P.icon('left'), 'Crops In The Plan'),
      h('h2.np-cs-ans', seed.length ? `You have seed of ${low(word(seed.length))} ${seed.length === 1 ? 'crop that isn’t' : 'crops that aren’t'} in the plan.` : all.length ? 'You have no seed of a crop that isn’t in the plan.' : 'No other crop can be picked before the season ends.'),
      group('Seed On Hand', seed), group('On Your List, No Seed', mine), group('Every Other Crop', some),
      some.length === others.length && fall.length ? h('p.np-cs-fall', `${fall.join(' and ')} ${fall.length === 1 ? 'is' : 'are'} set in the fall and picked the next year. Plan from a bed for ${fall.length === 1 ? 'it' : 'them'}.`) : null,
      h('div.np-cs-ends', some.length === others.length ? null : P.key(`All ${num(all.length)} Crops`, () => {
        ui.all = true;
        draw();
      }, { look: 'pale', hook: 'cs-all' }), P.key('Add A New Crop', () => root.LRFCropView.add(''), { look: 'quiet', icon: 'plus', hook: 'cs-add-crop' }))];
  }
  function listParts() {
    if (ui.other) return otherParts();
    const run = lacks(), ok = rest(), n = run.length > 4 ? 3 : 4, chosen = ok.find(c => c.id === ui.id), few = ok.slice(0, n), some = ui.all ? ok : chosen && !few.includes(chosen) ? [chosen, ...few.slice(0, n - 1)] : few, all = some.length === ok.length, benches = Bench().row(ui.bench, () => toBench(true));
    const group = (name, list) => (list.length ? [h('h3', name), list.map(row)] : null);
    return [h('h2.np-cs-ans', run.length ? `${word(run.length)} ${run.length === 1 ? 'crop runs' : 'crops run'} out before the season ends.` : 'No crop runs out before the season ends.'),
      group('Runs Out', run), group('No Break', some.filter(c => c.sown > 1 && !c.rests.length)), group('With A Break', some.filter(c => c.sown > 1 && c.rests.length)), group('Picked Once', some.filter(c => c.sown < 2)), benches ? [h('h3', 'On The Benches'), benches] : null,
      h('div.np-cs-ends', all || !ok.length ? null : P.key(`All ${num(run.length + ok.length)} Crops`, () => {
        ui.all = true;
        draw();
      }, { look: 'pale', hook: 'cs-all' }), all || phone() ? P.key('A Crop Not In The Plan', toOthers, { look: 'pale', hook: 'cs-new' }) : null,
        phone() ? null : P.key('Other Ways To Plan', () => App.setView('succession'), { look: 'quiet', hook: 'cs-other' }))];
  }
  function drawList() {
    const host = $('sowingsWrap').querySelector('.np-cs-list');
    if (!host) return;
    const back = root.LRFTowerSheets.held(host), top = host.scrollTop;
    add(clear(host), listParts());
    host.scrollTop = top;
    back();
  }

  // ── the hills ──
  const weekAt = (date, or) => {
    const k = date ? now.of.weeks.findIndex(w => w.start <= date && w.end >= date) : -1;
    return k < 0 ? or : k;
  };
  /** Pale behind: all that is picked with these sowings in. Dark before it: these sowings. Under the hills the same as figures, by week where there is room for them, else by month. */
  function hills(c, p, title, tall) {
    const small = phone(), w = now.of.weeks, model = now.of.model, own = p ? p.own : w.map(() => 0), all = c.have.map((n, k) => n + own[k]), full = all.map((n, k) => (n > 0.001 ? k : -1)).filter(k => k >= 0), used = full.length ? full : [weekAt(c.first, 0), weekAt(c.last, 0)], mine = !!(p && p.units), sum = l => l.reduce((n, x) => n + x, 0);
    const a = Math.max(0, Math.min(used[0], weekAt(ui.ask && day(ui.ask.from), used[0])) - 1), z = Math.min(w.length - 1, Math.max(used.at(-1), weekAt(ui.ask && day(ui.ask.to), 0)) + 1), from = w[a].i0, to = w[z].i1 + 1, ks = w.map((_, k) => k).filter(k => k >= a && k <= z);
    const mid = k => (w[k].i0 + w[k].i1 + 1) / 2, top = Math.max(...all), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find(s => top / s <= (small ? 3 : 3.6)) || top, scale = [];
    for (let v = 0; v <= top; v += step) scale.push([v, v ? `${num(v)}${v + step > top && !small ? ' a week' : ''}` : '0']);
    const figure = n => (n < TINY ? '0' : n < 10 && c.unit === 'lb' ? String(Number(n.toFixed(1))) : num(Math.round(n))), byWeek = !small && ks.length <= 33;
    const months = Array.from({ length: 12 }, (_, m) => [model.index(new Date(model.year, m, 1)), model.index(new Date(model.year, m + 1, 0)) + 1, m]).filter(([x, y]) => Math.min(y, to) - Math.max(x, from) > 12), at = ([x, y]) => (Math.max(x, from) + Math.min(y, to)) / 2;
    const inMonth = (l, m) => w.reduce((n, q, k) => n + (q.start.getMonth() === m ? l[k] : 0), 0);
    const cells = (l, look, plus) => (byWeek ? ks.map(k => [mid(k), l[k]]) : months.map(q => [at(q), inMonth(l, q[2])])).map(([x, n]) => [x, plus ? (n > TINY ? `+${figure(n)}` : '') : figure(n), n < TINY ? null : look]);
    const places = byWeek ? ks.map((k, j) => [mid(k), j === 0 || w[k].start.getDate() <= 7 ? brief(w[k].start) : String(w[k].start.getDate())]) : months.map(q => [at(q), said(new Date(model.year, q[2], 1), { month: 'short' })]);
    const asked = ui.ask && !ui.ask.way ? [model.index(day(ui.ask.from)), model.index(day(ui.ask.to)) + 1] : null, over = asked && !byWeek ? months.filter(q => Math.min(q[1], asked[1]) - Math.max(q[0], asked[0]) > 6) : [];
    const peak = own.reduce((b, n, k) => (n > own[b] ? k : b), 0), points = l => ks.map(k => [mid(k), l[k]]);
    const land = P.land({ label: `${c.name}, ${F.unitWord(2, c.unit, c.group) || 'number'} a week. ${title}`, from, to, tall, high: top * (mine ? 1.42 : 1.16) || 1, scale,
      sheets: mine ? [{ points: points(all) }, { points: points(own) }] : [{ points: points(all), tone: 'pale' }],
      shade: months.filter(q => q[2] % 2).map(([x, y]) => [Math.max(x, from), Math.min(y, to)]), at: !asked ? null : byWeek ? asked : over.length ? [Math.max(from, over[0][0]), Math.min(to, over.at(-1)[1])] : null,
      pins: mine ? [{ x: mid(peak), y: own[peak], name: small ? brief(w[peak].start) : `Week of ${brief(w[peak].start)}`, figure: `+${much(own[peak], c)}`, look: 'strong', above: true }] : [], places,
      rows: [{ sheet: 0, name: 'Picked', cells: cells(all, 'strong'), total: small ? null : num(Math.round(sum(all))) }, ...(mine && !c.isNew ? [{ sheet: 1, name: 'New', cells: cells(own, null, true), total: small ? null : `+${num(Math.round(p.units))}` }] : [])] });
    if (!small) add(land.querySelector('.np-land-rows') || land, bars(c, p, from, to));
    return land;
  }
  /** Where it is picked from, under the weeks: beds of one garden planted together share a bar, towers are one bar a planting day, crates one a group and day. */
  function bars(c, p, from, to) {
    const { index } = now.of.model;
    return Object.keys(WHERE).map(kind => {
      const sets = new Map(), rows = [];
      for (const { p: q, r } of c.kinds[kind] || []) {
        const { garden, number } = place(q.bedId), key = kind === 'bed' ? `${garden}|${Math.round(r.first / 6048e5)}` : kind === 'tower' ? q.date : `${q.date}|${q.bedId}`, had = sets.get(key) || { beds: new Set(), garden, a: r.first, z: r.last, crates: [] };
        had.beds.add(number);
        had.crates.push({ p: q, r });
        sets.set(key, Object.assign(had, { a: r.first < had.a ? r.first : had.a, z: r.last > had.z ? r.last : had.z }));
      }
      const own = p && ui.ask.kind === kind ? p.sowings.map(s => ({ beds: new Set(s.beds.map(b => place(b).number)), garden: place(s.beds[0]).garden, a: s.first, z: s.last, mine: true, count: s.count })) : [];
      const list = [...own, ...[...sets.values()].map(s => ({ ...s, count: kind === 'tower' ? s.beds.size : kind === 'containers' ? Math.round(root.LRFCrateJob.together(now.eng, s.crates)) : 0 })).sort((x, y) => x.a - y.a)];
      const els = list.map(b => {
        const a = Math.max(from, index(b.a)), z = Math.min(to, Math.max(index(b.z) + 1, a + 7));
        if (!(z > a)) return null;
        let n = rows.findIndex(row1 => row1.every(([x, y]) => a >= y || z <= x));
        if (n < 0) n = rows.push([]) - 1;
        rows[n].push([a, z]);
        const no = [...b.beds].sort(natural), which = no.join(', ');
        const names = kind === 'bed' ? [`${b.garden} ${which}`, `${no.length > 1 ? 'beds' : 'bed'} ${which}`, no.length > 1 ? `${no.length} beds` : which] : kind === 'tower' ? [each(b.count, WHERE.tower), num(b.count)] : [which, each(b.count, WHERE.containers), num(b.count)];
        return h('span.np-cs-bar', { title: `${names[0]}, picked ${span(b.a, b.z)}`, dataset: { mine: String(!!b.mine), names: names.join('|') }, style: { left: `${(a - from) / (to - from) * 100}%`, width: `calc(${(z - a) / (to - from) * 100}% - 2px)`, top: `${n * 36}px` } });
      });
      return rows.length ? h('div.np-land-row.np-cs-bars', { dataset: { rule: 'true' } }, h('span', { role: 'rowheader' }, WHERE[kind][2]), h('div', { style: { height: `${rows.length * 36 - 4}px` } }, els)) : null;
    });
  }
  /** Each bar says the longest of its names that fits it. */
  function fitBars(host) {
    for (const b of host.querySelectorAll('.np-cs-bar')) for (const name of [...b.dataset.names.split('|'), '']) {
      b.textContent = name;
      if (b.scrollWidth <= b.clientWidth) break;
    }
  }

  // ── the sowings ──
  const choice = (label, hook, options, press) => h('span.np-cs-pick', h('select', { 'aria-label': label, dataset: { hook }, onchange: e => press(e.target.value) }, options), P.icon('down'));
  const option = (value, name, on) => h('option', { value, selected: on }, name);
  /** What stands under a sowing that is open: why it is where it is, what is started for it and what shares its place. */
  function noteOf(s, kind) {
    const gardens = [...new Set(s.beds.map(b => place(b).garden))], { sheets = 0, trays = [], pots = 0 } = s.starts || {};
    const starts = [sheets ? each(sheets, ['rockwool sheet', 'rockwool sheets']) : '', ...trays.map(t => `${each(t.n, ['tray', 'trays'])} of ${num(t.cells)}`), pots ? each(pots, ['pot', 'pots']) : ''].filter(Boolean).join(', ');
    const with1 = (s.others || []).map(id => low(root.LRFMapSay.cropWord(now.eng.crop(id).name)));
    return [s.why, kind === 'bed' ? '' : `${gardens.join(' and ')}.`, starts ? `Start ${starts}.` : '', with1.length ? `${with1.join(', ')} in the same ${WHERE[kind][1]}.`.replace(/^./, x => x.toUpperCase()) : '', s.frost].filter(Boolean).join(' ');
  }
  /** One sowing. look: 'new' of a proposal, 'kept' in the plan and still to begin, 'done' just added, which says it and opens nothing. */
  function sowing(c, s, look) {
    const kind = look === 'new' ? ui.ask.kind : s.kind, { garden } = place(s.beds[0]), no = [...new Set(s.beds.map(b => place(b).number))].sort(natural), open = look === 'new' ? ui.row === s.n : look === 'kept' && s.ids.includes(ui.kept);
    const name = kind !== 'bed' ? `${num(s.count)} ${s.count === 1 ? WHERE[kind][2].slice(0, -1) : WHERE[kind][2]}` : no.length > 3 ? `${garden}, ${no.length} Beds` : `${garden} ${no.join(', ')}`;
    const inside = [h('i', num(s.n)), h('span', h('b', name), `${much(s.units, c)}, ${span(s.first, s.last, brief)}`), h('em', h('b', `Sow ${brief(s.sow)}`), +s.plant === +s.sow ? 'in the ground' : `plant ${brief(s.plant)}`)];
    if (look === 'done') return h('div.np-cs-sow', h('div.np-cs-row', { dataset: { still: 'true' } }, inside));
    return h('div.np-cs-sow', h('button.np-cs-row', { type: 'button', 'aria-expanded': String(open), dataset: { hook: 'cs-row', set: look === 'new' ? `new-${s.n}` : s.ids[0] }, onclick: () => {
      if (look === 'new') ui.row = open ? null : s.n;
      else Object.assign(ui, { kept: open ? '' : s.ids[0], shift: null, why: '' });
      draw();
    } }, inside, P.icon('down')), open ? (look === 'new' ? editNew(c, s) : editKept(s)) : null);
  }
  const dayStep = (s, date, by) => P.stepper('Day', `${+s.sow === +s.plant ? 'Sow' : 'Plant'} ${brief(date)}`, '', by);
  function editNew(c, s) {
    const g = ui.ask, hand = g.moved[s.n] || {}, at = hand.date ? day(hand.date) : s.plant, bed = g.kind === 'bed', mine = s.list[0].p.varietyId || '', sorts = bed ? now.eng.varietiesOf(c.id).filter(v => v.active !== false && !v.deleted) : [];
    // the number of sowings stays what it was worked out as: with one changed by hand, another number might fill the weeks, and move the others
    const set = more => ask({ n: g.n || answer().p.n, moved: { ...g.moved, [s.n]: { ...hand, ...more } } }), fits = bed ? now.of.fits(c.id, g, s.n) : null;
    const gardens = bed ? now.of.places(c.id).filter(x => x.kind === 'bed' && !g.off.includes(x.id)) : [], note = noteOf(s, g.kind);
    return h('div.np-cs-edit', dayStep(s, at, way => set({ date: iso(later(at, way)) })),
      bed ? choice('Bed', 'cs-bed', gardens.map(x => h('optgroup', { label: x.name }, now.eng.plan.beds.filter(b => b.gardenId === x.id && fits.has(b.id)).sort((a, b) => natural(a.bed, b.bed)).map(b => option(b.id, `${x.name} ${b.bed}`, b.id === s.beds[0])))), bedId => set({ bedId })) : null,
      sorts.length > 1 ? choice('Variety', 'cs-variety', [sorts.some(v => v.id === mine) ? null : option('', 'Any Variety', true), sorts.map(v => option(v.id, v.name, v.id === mine))], varietyId => set({ varietyId })) : null,
      P.key('Leave Out', () => ask({ n: g.n || answer().p.n, out: [...g.out, s.n] }, { row: null }), { hook: 'cs-leave' }), note ? h('p', note) : null);
  }
  function editKept(s) {
    const note = [ui.why, noteOf(s, s.kind)].filter(Boolean).join(' ');
    return h('div.np-cs-edit', dayStep(s, s.plant, way => shift(s, way)), P.key('Take Out', () => takeOut(s), { hook: 'cs-out' }), note ? h('p', note) : null);
  }

  // ── what changes the sowings ──
  const tile = (id, hook, name, value) => h('button.np-cs-tile', { type: 'button', 'aria-expanded': String(ui.pop === id), dataset: { ...hook, set: id }, onclick: () => {
    ui.pop = ui.pop === id ? '' : id;
    draw();
    if (!phone()) $('sowingsWrap').querySelector('.np-cs-pop')?.scrollIntoView({ block: 'nearest' });   // on a low screen the card scrolls, and what opened may stand past its edge
  } }, h('small', name), h('b', value));
  const tick = (name, note, on, press, set) => h('button.np-cs-opt', { type: 'button', 'aria-pressed': String(on), dataset: { hook: 'cs-opt', set }, onclick: press }, h('i', P.icon('check')), name, note ? h('span', note) : null);
  /** By how much an amount a week goes up at a press: a round figure, about a sixth of what a week of these sowings gives at most. */
  function wantStep(c, p) {
    const most = Math.max(1, ...p.own), least = c.unit === 'lb' ? 1 : ['bu', 'bunch'].includes(c.unit) ? 5 : 10;
    return Math.max(least, [1, 2, 5, 10, 25, 50, 100].find(x => most / x <= 6) || 100);
  }
  /** How many sowings to try for after another choice: as few as fill the weeks, but for a crop with none yet as many as there were, unless an amount is asked. */
  const tried = (c, want = ui.ask.want) => (c.isNew && !want ? Math.max(1, ui.ask.n) : 0);
  function whenPop(c, p) {
    const g = ui.ask, first = iso(now.of.weeks[0].start), last = iso(now.of.weeks.at(-1).end), by = k => way => {
      const to = iso(later(day(g[k]), 7 * way));
      if (to >= first && to <= last && (k === 'from' ? to < g.to : to > g.from)) redo({ [k]: to, n: tried(c) });
    };
    const line = (name, value, press, limits) => h('div', h('b', name), P.stepper(name, value, '', press, limits)), want = wantStep(c, p);
    return h('div.np-cs-pop', c.gaps.length > 1 ? c.gaps.map(x => tick(span(day(x.from), day(x.to)), c.isNew ? '' : 'none', x.from === g.from && x.to === g.to, () => ask(fresh(c, x)), x.from)) : null,
      line('First Week', brief(day(g.from)), by('from')), line('Last Week', brief(later(day(g.to), -6)), by('to')), h('div', h('b', 'Amount A Week'), h('div.np-step', { role: 'group', 'aria-label': 'Amount A Week' },
        P.key('', () => redo({ want: Math.max(0, g.want - want), n: tried(c, Math.max(0, g.want - want)) }), { icon: 'minus', label: 'Less: Amount A Week', shut: !g.want }), h('output', h('b', g.want ? much(g.want, c) : 'Any')), P.key('', () => redo({ want: g.want + want, n: 0 }), { icon: 'plus', label: 'More: Amount A Week', hook: 'cs-want' }))));
  }
  /** Gardens of beds one by one, any number of them; towers and crates as one choice each. */
  function wherePop(c) {
    const g = ui.ask, all = now.of.places(c.id).filter(x => WHERE[x.kind]), list = all.filter((x, k) => x.kind === 'bed' || all.findIndex(y => y.kind === x.kind) === k);
    return h('div.np-cs-pop', list.map(x => tick(x.kind === 'bed' ? x.name : WHERE[x.kind][2], x.kind === 'bed' ? each(x.n, WHERE.bed) : '', x.kind === g.kind && !g.off.includes(x.id), () => {
      if (x.kind !== g.kind) redo({ kind: x.kind, off: x.kind === 'bed' ? all.filter(y => y.kind === 'bed' && y.id !== x.id).map(y => y.id) : [], n: 0, each: 0 });   // the garden pressed, and no other
      else if (x.kind === 'bed') redo({ off: g.off.includes(x.id) ? g.off.filter(id => id !== x.id) : [...g.off, x.id], n: tried(c) });
    }, x.kind === 'bed' ? x.id : x.kind)));
  }
  /** The bed lengths of a proposal, in feet: the longest, and whether they are all alike. */
  function capsOf(p) {
    const caps = p.sowings.map(s => now.eng.capOf(now.eng.bedOf(s.beds[0]))), cap = Math.max(0, ...caps);
    return { cap, alike: caps.every(n => n === cap) };
  }
  /** A few lengths for each sowing, drawn as the bed it stands in, with what it gives and what it leaves open, and any other by the foot. */
  function ftPop(c, p, waits) {
    if (!waits) lens = now.of.lengths(c.id, ui.ask);
    if (!lens) return null;
    const g = ui.ask, { cap, list } = lens, at = g.ft && g.ft < cap ? g.ft : cap, { alike } = capsOf(p), step = cap > 40 ? 5 : 1;
    // the number of sowings stays: another length is asked for these, and for no others
    const set = ft => ask({ ft: ft >= cap ? 0 : ft, n: g.n || p.n }), name = x => (x.ft === cap ? 'Whole Bed' : x.enough ? `Enough For ${much(g.want, c)} A Week` : x.ft === Math.round(cap / 2) ? 'Half A Bed' : 'Your Length');
    return h('div.np-cs-pop.np-cs-lens', list.map(x => h('button.np-cs-len', { type: 'button', 'aria-pressed': String(x.ft === at), dataset: { hook: 'cs-len', set: x.ft }, onclick: () => set(x.ft) }, h('span', h('b', name(x)), `${num(x.ft, 1)} feet`),
      h('span.np-cs-strip', h('i', { style: { width: `${x.ft / cap * 100}%` } })), h('span', h('b', `${much(x.each, c)} each`), x.ft < cap ? (alike ? `${num(cap - x.ft, 1)} feet left open` : 'the rest left open') : 'nothing left open'))),
    h('div', h('b', 'Another Length'), P.stepper('Length', num(at, 1), 'ft', way => set(Math.max(1, Math.min(cap, at + way * step))), { least: 1, most: cap })));
  }
  function tiles(c, p, waits) {
    const g = ui.ask, n = p.sowings.length, gardens = [...new Set(p.sowings.flatMap(s => s.beds.map(b => place(b).garden)))], where = !gardens.length ? WHERE[g.kind][2] : gardens.length > 1 ? `${gardens.length} ${g.kind === 'tower' ? 'Tower Rows' : 'Gardens'}` : gardens[0];
    const { cap, alike } = capsOf(p);
    // more were asked for than have a place: one more has none either
    const full = p.n > n + g.out.length, count = P.stepper('Sowings', n, '', way => redo({ n: Math.max(1, Math.min(MOST, n + way)) }), { least: 1, most: full ? n : MOST });
    return [g.kind === 'tower' && n ? h('div.np-cs-pair', h('div.np-cs-tile', h('small', 'Plantings'), count), h('div.np-cs-tile', h('small', 'Towers Each Time'), P.stepper('Towers Each Time', g.each || p.each, '', way => redo({ each: (g.each || p.each) + way }), { least: 1, most: AT_A_TIME })))
      : g.kind === 'bed' ? h('div.np-cs-pair', h('div.np-cs-tile', h('small', 'Sowings'), count), n ? tile('ft', { hook: 'cs-ft' }, 'Length Of Each', !g.ft || g.ft >= cap ? 'Whole bed' : alike ? `${num(g.ft)} of ${num(cap, 1)} feet` : `${num(g.ft)} feet`) : h('div.np-cs-tile', h('small', 'Length Of Each'), h('b', 'None fit')), n && ui.pop === 'ft' ? ftPop(c, p, waits) : null)
      : h('div.np-cs-tile.np-cs-how', h('span', h('small', 'Sowings'), h('b', n > 1 ? `${p.every} days apart` : n ? 'Just one' : 'None fit')), count),
    h('div.np-cs-pair', g.way ? h('div.np-cs-tile', h('small', g.way === 'earlier' ? 'Before' : 'After'), h('b', said(g.way === 'earlier' ? c.first : c.last))) : tile('when', { hook: 'cs-when' }, 'Weeks To Fill', span(day(g.from), day(g.to), brief)), tile('where', { hook: 'cs-where' }, 'Where', where),
      ui.pop === 'when' && !g.way ? whenPop(c, p) : ui.pop === 'where' ? wherePop(c) : null)];
  }

  // ── the presses ──
  function choose(id, pressed) {
    Object.assign(ui, { id, bench: false, row: null, pop: '', kept: '', more: false, done: null, shift: null, why: '', steps: [], crop: ui.crop || !!pressed });
    const c = crop();
    if (c) ui.other = !!c.isNew;
    ui.ask = begun(c);
    lens = null;
    if (!pressed) return;
    draw(0);
    const over = phone() ? $('sowingsWrap').parentElement : $('sowingsWrap').querySelector('.np-cs-one');
    over.scrollTop = 0;
    if (phone()) $('sowingsWrap').querySelector('.np-cs-back')?.focus({ preventScroll: true });
  }
  /** The list turned to the crops that are not in the plan, on the first there is seed of; on a phone the list alone. */
  function toOthers() {
    const all = now.of.others(), first = all.find(c => c.seeds) || all[0];
    Object.assign(ui, { other: true, bench: false, all: false, id: '', done: null });
    if (first) choose(first.id, !phone());
    if (phone() || !first) {
      ui.crop = false;
      draw(0);
    }
    const list = $('sowingsWrap').querySelector('.np-cs-list');
    list.scrollTop = 0;
    if (phone()) $('sowingsWrap').parentElement.scrollTop = 0;
    list.querySelector('.np-cs-back').focus({ preventScroll: true });
  }
  function toPlanned() {
    const first = lacks()[0] || rest()[0];
    Object.assign(ui, { other: false, bench: false, all: false, crop: false, id: '', done: null });
    if (first) choose(first.id);
    draw(0);
    $('sowingsWrap').parentElement.scrollTop = 0;
    $('sowingsWrap').querySelector('.np-cs-ends button')?.focus({ preventScroll: true });
  }
  function toBench(pressed) {
    Object.assign(ui, { id: '', bench: true, other: false, ask: null, row: null, pop: '', kept: '', done: null, crop: ui.crop || !!pressed });
    if (!pressed) return;
    draw(0);
    (phone() ? $('sowingsWrap').parentElement : $('sowingsWrap').querySelector('.np-cs-one')).scrollTop = 0;
    if (phone()) $('sowingsWrap').querySelector('.np-cs-back')?.focus({ preventScroll: true });
  }
  function ask(more, also) {
    ui.ask = { ...ui.ask, ...more };
    Object.assign(ui, also);
    draw();
  }
  /** Another number of sowings, other weeks or another place: what was set by hand for the sowings before goes with them. */
  const redo = more => ask({ out: [], moved: {}, ...more }, { row: null });
  /** Weeks before its first picking or after its last, two sowings long. */
  function goOn(c, way) {
    const long = now.of.lasts(c.id, main(c)) * 2, first = now.of.weeks[0].start, last = now.of.weeks.at(-1).end, a = way === 'earlier' ? later(c.first, -long) : later(c.last, 1), z = later(a, long - 1);
    ask({ ...fresh(c, { from: iso(a < first ? first : a), to: iso(z > last ? last : z) }), way, n: 2 }, { kept: '', done: null, pop: '' });
  }
  const lastStep = () => App.state.undo.at(-1), mineLast = () => ui.steps.length > 0 && ui.steps.at(-1) === lastStep();
  /** A change to the plan with the page left as it stands until it is done: a change tells every page to draw itself. */
  function quietly(change) {
    still = true;
    try {
      return change();
    } finally {
      still = false;
      read();
    }
  }
  function addAll(c, p) {
    const n = p.sowings.length, kind = ui.ask.kind, got = now.of.add(c.id, ui.ask), what = `${num(n)} ${n === 1 ? 'sowing' : 'sowings'} of ${low(root.LRFMapSay.cropWord(c.name))} added`;
    const done = { id: c.id, asked: ui.ask, n, sow: early(p.sowings, s => s.sow), rows: p.sowings.map(s => ({ ...s, kind })) };
    if (quietly(() => (got.run ? App.addRun(got, what) : App.commit(what, got.ops, { page: true })))) Object.assign(ui, { done: { ...done, step: lastStep() }, ask: null, row: null, pop: '', steps: [] });
    draw();
  }
  function undoAdd() {
    const { id, asked, step } = ui.done;
    if (quietly(() => App.undo({ quiet: true, forStep: step }))) {
      choose(id);
      if (crop()) ui.ask = asked;   // the plan is what it was, and so is what was asked
    }
    draw(0);
  }
  /**
   * A sowing of the plan a day sooner or later. Presses that follow one another are one step: the last is taken back and the whole way gone
   * again, so that one Undo brings the sowing back to where it stood.
   */
  function shift(s, way) {
    const id = ui.kept, going = ui.shift && ui.shift.id === id && mineLast() ? ui.shift : null, days = (going ? going.days : 0) + way, name = low(root.LRFMapSay.cropWord(crop().name));
    const go = n => {
      const got = n ? now.of.move(going ? going.ids : s.ids, n) : { ops: null };
      return !got.ops || App.commit(`Move a sowing of ${name} ${each(Math.abs(n), ['day', 'days'])} ${n < 0 ? 'sooner' : 'later'}`, got.ops, { page: true }) ? got : { why: 'It can’t stand there then.' };
    };
    quietly(() => {
      if (going) {
        App.undo({ quiet: true, forStep: ui.steps.pop() });
        read();
      }
      const got = go(days);
      ui.why = got.why || '';
      if (got.why && going) go(going.days);   // back to where it stood before this press
      const at = got.why ? (going ? going.days : 0) : days;
      ui.shift = at ? { id, ids: going ? going.ids : s.ids, days: at } : null;
      if (at) ui.steps.push(lastStep());
    });
    draw();
  }
  function takeOut(s) {
    const { ops, why } = now.of.takeOut(s.ids), name = low(root.LRFMapSay.cropWord(crop().name));
    if (!ops) ui.why = why;
    else if (quietly(() => App.commit(`Take out a sowing of ${name}`, ops, { page: true }))) {
      Object.assign(ui, { kept: '', shift: null, why: '', ask: null });
      ui.steps.push(lastStep());
      if (!crop() || crop().isNew) toast(`The last sowing of ${name} is taken out`, { label: 'Undo', run: App.undo });   // the crop leaves the page, and its Undo with it
    }
    draw();
  }
  function undoChange() {
    quietly(() => App.undo({ quiet: true, forStep: ui.steps.pop() }));
    Object.assign(ui, { shift: null, why: '' });
    draw();
  }

  // ── one crop ──
  /** A tower or a crate of the first sowing as it stands when it is picked: beside the rows, where the page is wide enough. */
  function stand(c, p) {
    const s = p.sowings[0], { eng } = now;
    if (!s || ui.ask.kind === 'bed' || phone()) return null;
    if (ui.ask.kind === 'tower') {
      const T = root.LRFTowerPic, { p: q, r } = s.list.find(x => x.p.cropId === c.id), total = Math.floor(eng.capOf(r.b)), n = Math.min(total, Math.round(r.plants)), leaf = T.leafOf(eng.crop(c.id), eng.variety(q.varietyId)), ports = [...(eng.portsOf(q, r.b) || Array.from({ length: n }, (_, k) => k))];
      return h('div.np-cs-stand', T.draw({ total, high: 220, plants: new Map(ports.map(k => [k, { leaf, grown: 1.16 }])), label: `A tower of ${n} ${low(c.name)}` }));
    }
    const Job = root.LRFCrateJob, Pic = root.LRFCratePic, on = App.engineAfter(s.list.map(x => ({ before: null, after: x.p }))), ids = new Set(s.list.map(x => x.p.id)), set = [...Job.byDay(on, s.beds[0]).values()].flatMap(l => Job.sets(on, l)).find(x => x.flowers.some(f => ids.has(f.p.id)));
    if (!set) return null;
    const d = Job.drawing(on, { ...set, n: 1, flowers: set.flowers.map(f => ({ ...f, n: Math.min(1, f.n || 1) })) }), [across, down] = Pic.room(d, 1);
    return h('div.np-cs-stand', Pic.draw(d, { faces: set.flowers.map(f => ({ photo: { varietyId: f.varietyId, cropId: f.cropId, color: on.cropColor(on.crop(f.cropId)), label: on.crop(f.cropId).name }, leaf: Pic.leafOf(on.crop(f.cropId)) })), px: Math.min(260 / across, 212 / down), label: `A crate of ${low(c.name)} from above` }));
  }
  /** The seed these sowings take, beside what the seed list says there is. */
  function seedLines(p) {
    const list = now.of.seedFor(p.sowings), thing = { seeds: 'seeds', plants: 'plants' };
    return list.map(x => {
      const what = thing[x.unit], who = list.length > 1 ? `${now.eng.variety(x.varietyId)?.name || 'Any variety'}: takes` : 'Takes', lacks1 = x.have < x.need;
      return h('p.np-cs-seed', { dataset: { hook: 'cs-seed', short: String(x.have > 0 && lacks1) } }, !x.have ? `${who} ${num(x.need)} ${what}. ${x.grams > 0 ? `Your list has ${num(x.grams)} grams of it, not a number of seeds` : 'None are on your list'}.` : lacks1 ? `${who} ${num(x.need)} ${what}. Your list has only ${num(x.have)}.` : `${who} ${num(x.need)} of ${num(x.have)} ${what}${x.counted || x.unit === 'plants' ? '' : ', not counted yet'}.`);
    });
  }
  /** A crop whose figures nobody has looked at: that comes before any day of it. */
  function unsure(c) {
    return { rows: h('p.np-cs-none', 'The planner fills in its own guess until you do.'),
      keys: [P.key('Plan It Anyway', () => ask(fresh(c, gap(c))), { look: 'pale', hook: 'cs-anyway' }), P.key('Check Its Figures', () => root.LRFCropView.open(c.id), { look: 'go', hook: 'cs-figures' })] };
  }
  function proposal(c, p, waits) {
    const { cap } = capsOf(p), how = ui.ask.kind === 'bed' ? [ui.ask.ft && ui.ask.ft < cap ? `${num(ui.ask.ft)} feet each` : '', p.sowings.length > 1 ? `${p.every} days apart` : ''].filter(Boolean).join(', ') : '';
    const n = p.sowings.length, g = ui.ask, cancel = () => ask({}, { ask: null, row: null, pop: '' });
    return { pic: stand(c, p), rows: n ? [h('h3.np-cs-what', 'What To Sow', how ? h('small', how) : null), p.sowings.map(s => sowing(c, s, 'new')), c.isNew ? seedLines(p) : null] : h('p.np-cs-none', p.error || 'No place is open in those weeks. Try other weeks, or another garden.'), side: tiles(c, p, waits),
      keys: [g.way ? P.key('Cancel', cancel, { look: 'pale', hook: 'cs-cancel' }) : g.kind === 'bed' ? P.key('See On The Map', () => root.LRFSuccessions.open({ cropId: c.id, from: g.from, to: g.to, ...(g.want ? { by: 'amount', want: g.want } : {}) }), { look: 'pale', hook: 'cs-map' }) : null,
        n ? P.key(`Add ${num(n)} ${n === 1 ? 'Sowing' : 'Sowings'}`, () => addAll(c, p), { look: 'go', hook: 'cs-add', shut: waits }) : null] };
  }
  function added(c) {
    const { n, sow, rows, step } = ui.done, next = ui.other ? now.of.others().find(x => x.seeds) : gap(c) ? c : lacks().find(x => x.id !== c.id);
    return { rows: [h('p.np-cs-said', { role: 'status' }, P.icon('check'), hold(`${word(n)} ${n === 1 ? 'sowing added, sown' : 'sowings added, the first'} on ${said(sow)}.`)), rows.map(s => sowing(c, s, 'done'))],
      keys: [step === lastStep() ? P.key('Undo', undoAdd, { look: 'pale', hook: 'cs-undo' }) : null, next ? P.key(`Next: ${next === c ? span(day(gap(c).from), day(gap(c).to), brief) : next.name}`, () => choose(next.id, true), { look: 'go', hook: 'cs-next' }) : null] };
  }
  /** What is planned of it and not begun, the first first. */
  function coming(c) {
    const list = now.of.next(c.id), some = ui.more ? list : list.filter((s, k) => k < FEW || s.ids.includes(ui.kept));
    return { rows: [h('h3', 'Next Sowings'), list.length ? some.map(s => sowing(c, s, 'kept')) : h('p.np-cs-none', 'None is left this season.')],
      side: some.length < list.length ? P.key('All Sowings', () => {
        ui.more = true;
        draw();
      }, { look: 'pale', hook: 'cs-more' }) : null,
      keys: [mineLast() ? P.key('Undo', undoChange, { look: 'pale', hook: 'cs-undo' }) : null, gap(c) ? P.key('Fill The Weeks', () => choose(c.id, true), { look: 'go', hook: 'cs-fill' }) : P.key('Start Earlier', () => goOn(c, 'earlier'), { look: 'pale', hook: 'cs-earlier' }),
        !gap(c) && E.dayDiff(now.of.weeks.at(-1).end, c.last) > 14 ? P.key('Go On Later', () => goOn(c, 'later'), { look: 'pale', hook: 'cs-later' }) : null] };
  }
  function drawCrop(host) {
    const c = crop(), { p, late: waits } = answer(), [title, note] = words(c, p, waits), low1 = p ? proposal(c, p, waits) : ui.ask ? { rows: null } : ui.done && ui.done.id === c.id ? added(c) : c.isNew ? unsure(c) : coming(c), small = phone();
    const keys = low1.keys && low1.keys.some(Boolean) ? h('div.np-cs-keys', low1.keys) : null, land = h('div.np-cs-hills'), under = h('div.np-cs-low', { dataset: { pic: String(!!low1.pic) } }, low1.pic, h('div', low1.rows), h('div.np-cs-side', low1.side, small ? null : keys));
    host.setAttribute('aria-busy', String(waits));
    add(clear(host), small ? h('button.np-cs-back', { type: 'button', onclick: toList }, P.icon('left'), ui.other ? 'Not In The Plan' : 'All Crops') : null,
      h('header', photo(c, 132), h('div', h('p', c.name), h('h2.np-cs-ans', hold(title)), h('p', hold(note))), p && p.units ? h('div.np-cs-fig', h('p', h('b', much(p.units, c) + (c.unit === 'each' && c.group !== 'flower' ? ` ${low(c.name.replace(/ \(.*/, '')).split(' ').pop()}` : '')), c.price ? ` ${usd(p.worth)}` : null), `${c.isNew ? '' : 'more, '}picked ${span(early(p.sowings, s => s.first), late(p.sowings, s => s.last), brief)}`) : null),
      land, under, small ? keys : null);
    if (c.isNew && !ui.ask) return;   // no hills either: they would be drawn from the same guesses
    const put = tall => {
      land.replaceChildren(hills(c, p, title, tall));
      fitBars(land);
    };
    put(small ? 160 : LOW);
    if (small) return;
    // the hills take the room the rest leaves on the card
    const free = host.clientHeight - parseFloat(getComputedStyle(host).paddingBottom) - (under.offsetTop + Math.max(...[...under.children].map(x => [...x.children].reduce((n, y) => Math.max(n, y.offsetTop + y.offsetHeight), 0) - under.offsetTop), 0));
    if (free < 0 && c.isNew) put(Math.max(LEAST, LOW + free));   // the line about its seed needs the room
    if (free > 12) put(Math.min(HIGH, LOW + free));
  }

  // ── drawing ──
  function draw(wait = WAIT) {
    if (!here() || still) return;
    read();
    const host = $('sowingsWrap'), small = phone(), crops = now.of.crops(), was = { focus: root.LRFTowerSheets.held(host), list: host.querySelector('.np-cs-list')?.scrollTop || 0, one: host.querySelector('.np-cs-one')?.scrollTop || 0, page: host.parentElement.scrollTop };
    const toMap = P.key('Plan From A Bed', () => root.LRFSowView.openPage('map'), { icon: 'map', look: 'white', hook: 'cs-bed-first' });
    const head = small ? P.phoneHead('Successions', { keys: P.key('', () => root.LRFSowView.openPage('map'), { icon: 'map', look: 'white', label: 'Plan From A Bed' }) }) : P.head('Successions', { keys: toMap });
    if (ui.bench && !Bench().any()) Object.assign(ui, { bench: false, crop: false });
    if (!crops.length && !ui.other && !ui.bench && Bench().any()) toBench();
    if (!crops.length && !ui.other && !ui.bench) {
      add(clear(host), head, h('section.np-card.np-cs-first', h('h2.np-cs-ans', 'Sow a crop again before it runs out.'), h('p', 'A succession is one crop sown several times, so there is always some to pick. Choose a crop, and the weeks it would be picked show here, with the beds that are open for it.'), P.key('Choose A Crop', toOthers, { look: 'go', hook: 'cs-new' })));
      return;
    }
    // a crop whose last planting is gone leaves the list of those in the plan, and one planted meanwhile the other list
    if (!ui.bench && (!crop() || (!ui.done && !!crop().isNew !== ui.other))) {
      const first = ui.other ? now.of.others()[0] : lacks()[0] || rest()[0];
      ui.id = '';
      if (first) choose(first.id);
      ui.crop = false;
    }
    // its figures were looked at meanwhile
    if (crop() && crop().isNew && !ui.ask) ui.ask = begun(crop());
    // what was added is told of only while it stands: taken back anywhere in the planner, it is proposed again
    if (crop() && ui.done && (ui.done.id !== ui.id || !App.state.undo.includes(ui.done.step))) Object.assign(ui, { done: null, ask: ui.ask || begun(crop()) });
    const list = !small || !ui.crop ? h('section.np-cs-list', { 'aria-label': 'Crops' }, listParts()) : null, one = (ui.bench || crop()) && (!small || ui.crop) ? h('section.np-cs-one', { 'aria-label': ui.bench ? 'Bench Trays' : crop().name }) : null;
    add(clear(host), one && small ? null : head, h('div.np-cs-two', list, one));
    if (one) (ui.bench ? Bench().draw : drawCrop)(one, toList);
    if (list) list.scrollTop = was.list;
    if (one) one.scrollTop = was.one;
    host.parentElement.scrollTop = was.page;
    was.focus();
    seek(wait);
  }
  function toList() {
    if (ui.other && !(phone() && ui.crop)) {
      toPlanned();
      return;
    }
    ui.crop = false;
    draw(0);
    $('sowingsWrap').parentElement.scrollTop = 0;
    $('sowingsWrap').querySelector(ui.bench ? '.np-cs-crop[data-set="bench"]' : `.np-cs-crop[data-crop="${CSS.escape(ui.id)}"]`)?.focus({ preventScroll: true });
  }
  function init() {
    for (const what of ['plan', 'view', 'phone', 'date']) App.on(what, () => draw());
    let soon = 0;
    root.addEventListener('resize', () => {
      clearTimeout(soon);
      soon = setTimeout(() => draw(), 120);
    });
    root.document.fonts?.ready.then(() => draw());   // a bar's name is chosen by its width in the page's own letters
  }
  function open({ cropId = '', bench = false } = {}) {
    root.LRFSowView.openPage('sowings');
    if (cropId && here() && read().of.crop(cropId)) choose(cropId, true);
    else if (bench && here() && Bench().any()) toBench(true);
  }
  root.LRFSowingsPage = { init, open, draw, inCrop: () => phone() && ui.crop, toList, list: () => (ui.other ? 'other' : ''), toOthers, now: () => ({ ui, ...answer(), crop: here() ? crop() : null }) };
})(window);
