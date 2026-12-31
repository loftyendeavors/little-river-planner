/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Successions on the Map (#1305; drawing: docs/design/successions-map): the garden above, the harvest by week under it, and one panel beside them.
 *
 *   An open bed       what fits it, first what fills weeks of none, then what earns most; under the garden, every crop that runs short
 *   Planned           a succession filled in from there, or from a stretch of the Forecast: what it gives, week by week; each sowing with one
 *                     number on its bed, in its weeks and in the list. Pressed, a sowing opens: its day, its bed, its length
 *   Move them         the sowings the plan has already, picked more evenly, where that does as well
 *   In the plan       the successions the plan keeps (js/sukept.js)
 *
 *   const tool = LRFMapSuccession.create(desk)        desk: what js/mapacts.js lends its tools
 *   tool.start(bed), tool.plan(focus), tool.kept(id)  false: this bed or this crop has no place here
 *   tool.tool                                         what js/mapacts.js asks while it has the farm in hand
 *
 * The draft, its solver and its Add are js/successions.js; the panel's lines js/sulines.js; the weeks js/suweeks.js. Nothing is moved or added
 * before a key says so. Towers, containers and bench trays are planned on the Successions page.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, S = root.LRFSuccession, Parts = root.LRFParts, W = root.LRFSuWeeks, phone = Parts.onPhone;
  const { h, clear, day, num } = UI, iso = E.d2s, dollars = UI.dollars, plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
  const span = (a, z) => (+a === +z ? day(a) : UI.span(a, z).replace(/\s*[–-]\s*/, ' to '));
  const low = crop => UI.cropName(crop.name).toLowerCase(), SHOWN = 5;
  const spaceSaid = x => (x.r.sow && x.r.sow < x.r.field ? { lead: `Sow ${day(x.r.sow)}`, note: `plant ${day(x.r.field)}`, bed: `Plant ${day(x.r.field)}` } : { lead: `Sow ${day(x.r.field)}`, note: '', bed: `Sow ${day(x.r.field)}` });

  function create(desk) {
    const Su = root.LRFSuccessions, { D } = Su.state, Draft = Su.draft, say = () => desk.say(), eng = () => App.seenEngine();
    /** at: 'start', 'plan', 'spread' or 'kept'. bed, o, fits: the open bed and what fits it. one: the sowing that is open, by its number. no: why a change was turned down. */
    let st = null, el = null, foot = 0, front = null, drawn = '';
    const lines = root.LRFSuLines.create({ changed: () => {
      if (st) st.no = '';
      draw();
    }, later: () => draw() });
    const mark = (key, data) => {
      Object.assign(key.dataset, data);
      return key;
    };
    const tile = (cropId, varietyId, big) => {
      const crop = eng().crop(cropId);
      return Parts.tile({ varietyId: varietyId || undefined, cropId, color: eng().cropColor(crop), label: crop ? crop.name : '' }, big);
    };
    const disc = (n, look) => h('i.np-su-disc', { dataset: { look: look || '' } }, n);
    const quiet = (words, act, hook) => h('button.np-su-quiet', { type: 'button', dataset: { hook }, onclick: act }, words);
    const cross = () => Parts.key('', () => (tool.esc() || desk.back()), { icon: 'close', label: 'Close', hook: 'su-close' });

    // ── the page's other shape: the garden gives the weeks and the panel their room ──
    function stand() {
      const { own, view } = desk;
      el = { tip: h('div.np-su-tip-at'), panel: h('section.np-su-panel', { 'aria-label': 'The succession', dataset: { hook: 'su-panel' } }), weeks: h('section.np-su-weeks', { 'aria-label': 'The harvest by week', dataset: { hook: 'su-weeks' } }), phone: h('div.np-su-phone', { role: 'region', 'aria-label': 'Successions', dataset: { hook: 'su-phone' } }) };
      el.side = h('div.np-su-side', el.tip, el.panel);
      el.list = Parts.key('Successions in the plan', () => (st.at === 'kept' ? tool.esc() || desk.back() : kept.open()), { look: 'white', hook: 'su-kept' });
      el.keys = h('div.np-keys.np-su-keys', el.list);
      own.root.dataset.su = '';
      if (phone()) own.root.append(el.phone);
      else {
        own.root.append(el.weeks, el.side);
        own.keys.after(el.keys);
      }
      foot = view.foot;
      Object.assign(view, { foot: 4, below: 92 });
    }
    function leave() {
      const { own, view } = desk;
      delete own.root.dataset.su;
      for (const x of [el.weeks, el.side, el.keys, el.phone]) x.remove();
      el = null;
      drawn = '';
      Object.assign(view, { foot, below: 0 });
      view.setFront(null);   // nothing comes forward for what is put away, also while the farm is set out at its old size
      if (!phone()) view.resize();
      const now = desk.garden.now;
      if (now && !phone()) desk.garden.again();
    }
    /** The farm is taken in hand, or what is in hand goes on to something else. bed: the garden that opens. */
    function take(next, bed) {
      const had = !!st;
      st = { came: '', one: null, no: '', other: false, ...next };
      front = null;
      if (!had) {
        stand();
        desk.begin(tool, { stay: true });
        if (!phone()) desk.view.resize();
      }
      seeGarden(bed, !had);
      draw();
      if (!had && !phone()) el.panel.querySelector('button')?.focus({ preventScroll: true });
    }
    function seeGarden(bed, again) {
      const at = bed && desk.lay().bed(bed), g = at && at.opens, now = desk.garden.now;
      if (phone()) return;
      if (g && !(now && now.garden.id === g.id)) desk.garden.open(g, {});
      else if (now && again) desk.garden.again();
    }

    // ── an open bed: what fits it ──
    /** The stretch the bed is open on the Map's day, else the next one. */
    function openingOf(bed) {
      const e = eng(), b = e.bedOf(bed), at = say().dateOf[desk.day()], today = E.s2d(App.today());
      if (!b || !e.isSoilBed(b)) return null;
      const list = S.openings(e, { bedId: bed, empty: true }).filter(o => o.whole && o.to >= today);
      return list.find(o => o.from <= at && o.to >= at) || list.find(o => o.from > at) || null;
    }
    function start(bed) {
      const o = Su.roomOnMap() && desk.lay().bed(bed) && !root.LRFCardKit.readOnly() && openingOf(bed);
      if (!o) return false;
      const e = eng();
      if (!root.LRFAhead.hasCrops(e)) return false;   // no crop to try yet: the list of crops opens, where one is found by its name
      const fits = { eng: e, id: o.id, list: [], done: false, chosen: 0, all: false };
      if (o.from > say().dateOf[desk.day()]) desk.goDay(say().dayOf(o.from));
      take({ at: 'start', bed, o, fits }, bed);
      root.LRFTimelineCard.fitsOf(e, o, () => !!st && st.fits === fits, list => {
        Object.assign(fits, { list, done: true });
        draw();
      });
      return true;
    }
    const bedPicture = () => h('i.np-su-bedmark', { 'aria-hidden': 'true' });
    function head(picture, name, note, ...more) {
      return h('header.np-su-head', picture, h('p', h('b', name), note ? h('small', note) : null), ...more, cross());
    }
    function startPanel() {
      const e = eng(), { o, fits } = st, today = E.s2d(App.today()), frost = e.frostDates(App.planYear()).first, cold = o.garden.type === 'field' && E.validDate(frost) && o.to >= frost;
      const when = o.after && o.from > today ? `open from ${day(o.from)}` : o.before && !cold ? `open to ${day(o.to)}` : 'open all season', chosen = fits.list[fits.chosen];
      const gaps = fits.list.filter(q => q.kind === 'gap').length, few = fits.all ? fits.list : fits.list.slice(0, Math.max(SHOWN, Math.min(gaps, SHOWN) + 2)), names = root.LRFTimelineCard.groupName(e, o.bed), out = [];
      few.forEach((q, i) => {
        if (!i || few[i - 1].kind !== q.kind) out.push(h('h4', names[q.kind]));
        out.push(h('button.np-su-fit', { type: 'button', 'aria-pressed': String(i === fits.chosen), dataset: { hook: 'su-fit', key: 'fit' + i, crop: q.crop.id }, onclick: () => {
          fits.chosen = i;
          draw();
        } }, tile(q.crop.id, q.varietyId, true), h('span', h('b', UI.cropName(q.crop.name)), q.gap ? h('small', { dataset: { hot: '' } }, `none ${span(q.gap.from, q.gap.to)}`) : h('small', `pick ${span(q.firstPick, q.lastPick)}`)),
        q.kind === 'bare' ? null : h('span', h('b', dollars(q.worth)), h('small', F.amount(q.units, q.unit, F.groupOf(q.crop, q.unit, (e.plan.lrfNext || {}).groups))))));
      });
      const another = Parts.key('Another crop', () => desk.list(st.bed), { hook: 'su-another' });
      return [head(bedPicture(), say().where(st.bed), `${when}, ${num(o.length, 1)} ft`),
        fits.list.length ? h('div.np-su-fits', out) : h('p.np-su-said', { role: 'status' }, fits.done ? (o.before ? `Nothing on your crop list is grown and picked here by ${day(o.to)}.` : 'Nothing on your crop list fits here before the season ends.') : 'Working out what fits…'),
        chosen && chosen.summer ? h('p.np-su-said', { dataset: { hot: '' } }, UI.plainDays(chosen.summer)) : null,
        h('footer', fits.all || !fits.list.length || few.length === fits.list.length ? another : Parts.key(`All ${num(fits.list.length)} that fit`, () => {
          fits.all = true;
          draw();
        }, { hook: 'su-all' }), chosen ? Parts.key(`Plan ${low(chosen.crop)}`, () => planFit(chosen), { look: 'go', hook: 'su-plan' }) : null)];
    }
    /** What fits the bed becomes a succession: one that fills a gap gives the crop's usual week through it, another is one bed to begin with. */
    function planFit(q) {
      const { bed } = st, gap = q.kind === 'gap' && q.gap;
      Draft.begin({ cropId: q.crop.id, varietyId: q.varietyId || undefined, bedId: bed, by: gap ? 'amount' : 'beds', thing: (q.row && q.row.thing) || '', want: gap ? Number(q.week.toFixed(2)) : undefined, from: iso(gap ? gap.from : q.plant), to: iso(gap ? gap.to : q.plant) });
      if (!gap) Object.assign(D, { by: 'beds', datesFor: 'planting', from: iso(q.plant), to: iso(q.plant) });
      Object.assign(D, { first: bed, gardenHand: true });
      const made = Su.current(), one = made && !made.error && made.sowings.length === 1 && made.sowings[0];
      if (one && one.bed.id === bed && q.ft && q.ft < eng().capOf(one.bed) - 0.01) Draft.setByHand(one.n, { ft: q.ft });   // part of a long bed gives that much already
      lines.shut();
      take({ at: 'plan', came: 'start', bed }, bed);
    }
    /** Every crop with weeks of none to come: what the plan gives, the weeks without, and the last day to sow for them. */
    function shortWeeks() {
      const { rows, work } = root.LRFWeeksToFill.now(() => draw()), e = eng(), list = [...root.LRFWeeksToFill.model().rows].filter(r => rows.has(r.key)).sort(root.LRFWeeksToFill.bySowing(rows));
      if (!list.length) return [h('header', h('h3', 'No crop runs out')), h('p.np-su-said', 'Every crop you plant again and again has some to pick each week of its season.')];
      const chosen = st.fits.list[st.fits.chosen], of = chosen && list.find(r => r.cropId === chosen.crop.id), order = of ? [of, ...list.filter(r => r !== of)] : list, room = phone() ? 3 : Math.max(1, Math.floor((el.weeks.clientHeight - 72) / 72) || 3), few = order.slice(0, room);
      const read = few.map(r => ({ r, x: W.read(e, { cropId: r.cropId, unit: r.unit, thing: r.thing || '' }) })), has = read.flatMap(({ x }) => x.list.filter(w => w.all > 1e-6).map(w => w.i)), wide = phone() ? 16 : 26;
      let a = Math.min(...has), z = Math.max(...has);
      const gapAt = Math.min(...few.map((r, i) => read[i].x.at(rows.get(r.key)[0].from)).filter(i => i >= 0));
      if (z - a + 1 > wide) a = Math.max(a, Math.min(gapAt - 4, z - wide + 1));
      z = Math.min(z, a + wide - 1);
      const { list: weeks } = read[0].x;
      return [h('header', h('h3', 'You run short of'), W.months(weeks, a, z)),
        ...read.map(({ r, x }) => {
          const gaps = rows.get(r.key), blocks = gaps.map(g => ({ a: x.at(g.from), z: x.at(g.to), words: g.offer ? [h('small', 'Sow by'), h('b', day(g.offer.sow))] : h('small', work ? '' : 'no bed fits') })), lead = gaps.find(g => g.offer) || gaps[0];
          return h('button.np-su-short', { type: 'button', dataset: { hook: 'su-short', key: 'short' + r.key, crop: r.cropId }, title: lead.offer ? `Plan ${low(e.crop(r.cropId))} in ${say().where(lead.offer.bed.id)}` : 'No open bed fills it', disabled: !lead.offer, onclick: () => pressShort(r, lead) }, tile(r.cropId, lead.offer && lead.offer.varietyId, true), h('b', UI.cropName(r.name || e.crop(r.cropId).name)), W.squares(x.list, a, z, blocks));
        })];
    }
    /** A crop that runs short: it is the choice for this bed when it fits it, else it is planned in the bed that takes it. */
    function pressShort(row, gap) {
      const i = st.fits.list.findIndex(q => q.crop.id === row.cropId);
      if (i >= 0) {
        st.fits.chosen = i;
        if (i >= SHOWN) st.fits.all = true;
        draw();
      } else plan({ cropId: row.cropId, thing: row.thing || '', varietyId: gap.offer.varietyId, bedId: gap.offer.bed.id, by: 'amount', from: iso(gap.from), to: iso(gap.to), want: Number(gap.offer.week.toFixed(2)) }, true);
    }

    // ── a succession filled in ──
    /** From a door that names a crop (js/successions.js has made the draft), or from here (make). */
    function plan(focus, make) {
      if (make && !Draft.begin(focus)) return false;
      if (focus.bedId && !focus.cropId && !focus.sourceId) return start(focus.bedId);
      if (!D.cropId || D.kind !== 'bed') return false;
      if (focus.bedId && focus.cropId) Object.assign(D, { first: focus.bedId, gardenHand: true });
      if (!focus.bedId && !focus.gardenId && !focus.sourceId) roomiest();
      const made = Su.current(), first = made && !made.error && made.sowings[0], bed = first ? first.bed.id : focus.bedId || (S.spaces(eng(), eng().crop(D.cropId), [D.gardenId])[0] || {}).id;
      if (!desk.lay().bed(bed)) return false;
      if (first && !phone() && say().dayOf(first.plant) >= 0 && say().dayOf(first.plant) <= say().dateOf.length - 1) desk.goDay(say().dayOf(first.plant));
      lines.shut();
      take({ at: 'plan', came: st && st.at === 'start' ? 'start' : '', bed: st && st.at === 'start' ? st.bed : bed }, bed);
      return true;
    }
    /** A door that names no garden: where the usual one is full on these days, the one with the most open beds that has room. */
    function roomiest() {
      const e = eng(), crop = e.crop(D.cropId), finds = () => {
        const made = Su.current();
        return !!made && !made.error && made.sowings.length > 0;
      };
      if (finds()) return;
      const free = Draft.free(e, crop), gardens = Draft.gardens(e, crop).filter(g => g.kind === 'bed'), was = gardens.find(g => g.garden.id === D.gardenId);
      for (const g of gardens.filter(x => x !== was && free.get(x.garden.id) > 0).sort((a, b) => free.get(b.garden.id) - free.get(a.garden.id)).slice(0, 4)) {
        Draft.selectGarden(e, crop, g, null);
        if (finds()) return;
      }
      if (was) Draft.selectGarden(e, crop, was, null);
    }
    /** The draft as the page says it: its sowings in the order they go in, numbered so, and the weeks with them. */
    function reckon() {
      const e = eng(), crop = e.crop(D.cropId), result = Su.current(), ok = !!result && !result.error, thing = D.by === 'amount' ? D.thing : '', unit = ok && result.totals ? result.totals.unit : Draft.unit(e, crop, thing, D.varietyId);
      const sowings = (ok ? result.sowings : []).slice().sort((a, b) => a.plant - b.plant || a.n - b.n), x = W.read(e, { cropId: crop.id, unit, thing, mine: sowings }), units = sowings.reduce((n, s) => n + (s.units || 0), 0);
      const from = sowings.length ? sowings.reduce((a, s) => (s.firstPick < a ? s.firstPick : a), sowings[0].firstPick) : null, to = sowings.length ? sowings.reduce((a, s) => (s.lastPick > a ? s.lastPick : a), sowings[0].lastPick) : null;
      return { e, crop, result, ok, sowings, x, units, worth: x.own && x.own.total > 0 ? x.own.worth * units / x.own.total : 0, from, to, want: D.by === 'amount' ? +D.want || 0 : 0 };
    }
    /** The weeks the card shows, from the first picked to the last, as many as it has room for; and how its chart is set out in that room. */
    function frame(x, from, to) {
      const small = phone(), room = small ? (el.phone.clientWidth || 390) - 112 : (el.weeks.clientWidth || 1100) - 272, most = Math.floor(room / (small ? 20 : 44));
      const n = Math.max(Math.floor(room / (small ? 24 : 72)), Math.min(W.last(x, to) - x.at(from) + 3, most)), list = W.around(x, n, from, to), wide = room / list.length;
      if (small) return { list, size: { tall: 112, wide, labels: Math.ceil(56 / wide), lines: 0 } };
      const high = el.weeks.clientHeight || 340, below = high - 48 - (high < 300 ? 44 : 56);   // less the card's edges and its answer
      return { list, size: { high: below, wide, labels: wide < 60 ? 2 : 1, lines: below >= 240 ? 3 : 2 } };
    }
    const place = id => {
      const b = desk.lay().bed(id);
      return b ? { garden: b.garden.name, number: b.number, name: say().where(id) } : { garden: '', number: '', name: 'Another bed' };
    };
    const middle = (x, s) => x.at(E.addDays(s.firstPick, Math.floor(E.dayDiff(s.lastPick, s.firstPick) / 2)));
    function big(units, worth, note, x, chips) {
      return h('header', h('h2', UI.units(W.amount(units, x)), worth > 0 ? h('span', dollars(worth)) : null), h('p', note), chips);
    }
    function planWeeks(d) {
      const { crop, result, ok, x, sowings, want } = d;
      if (!ok) return [h('header', h('h2.np-su-none', result && result.given ? 'Planned already' : 'No amount yet')), h('p.np-su-said', { role: 'status' }, (result && result.error) || 'Choose a crop.'), result && result.unchecked ? Parts.key(`Set the yield of ${low(crop)}`, () => root.LRFCropView.open(crop.id), { hook: 'su-yield' }) : null];
      if (!sowings.length) return noneInTime(d);
      const one = st.one && sowings.find(s => s.n === st.one), { list, size } = frame(x, one ? one.firstPick : d.from, one ? one.lastPick : d.to), price = d.units > 0 ? d.worth / d.units : 0;
      const more = x.row && x.row.total > 1e-6 ? `more ${low(crop)}, ` : '';
      const chart = x.list.some(w => w.own > 1e-6) ? W.chart(list, x, { want, marks: sowings.map((s, i) => ({ n: i + 1, id: s.p.id, week: middle(x, s) })).filter(m => !one || m.id === one.p.id), place, size }) : h('p.np-su-said', `None of it is picked in ${App.planYear()}, the year shown here.`);
      return [one ? big(one.units, one.units * price, `from ${say().where(one.bed.id)}, picked ${span(one.firstPick, one.lastPick)}`, x, W.chips(list, { filled: false })) : big(d.units, d.worth, `${more}picked ${span(d.from, d.to)}`, x, W.chips(list)),
        chart];
    }
    /** Every day asked for would have to be sown before today, or finds no bed: when it could be, and the key that asks for that instead. */
    function noneInTime({ result }) {
      const f = result.feasibility, first = f && f.earliest, late = f && f.pastCount > 0, asked = E.dayDiff(E.s2d(D.to), E.s2d(D.from)), to = first && (D.datesFor === 'planting' ? first.plant : first.firstPick);
      if (D.drop.length && !late) return [h('header', h('h2.np-su-none', 'Nothing left in it')), h('p.np-su-said', 'Every planting has been taken out.'), Parts.key('Put them back', () => again({ drop: [] }), { hook: 'su-undrop' })];
      return [h('header', h('h2.np-su-none', late ? 'Too late for these days' : 'No bed is open')), h('p.np-su-said', { role: 'status', dataset: { hook: 'su-late' } }, late ? (first ? `Sown ${day(first.sow)} in ${say().where(first.bed.id)}, it is first picked ${day(first.firstPick)}.` : 'Nothing sown from today on is picked in these beds this season.') : 'Every bed of these gardens is taken on these days. Add a garden under Where, or ask for other days.'),
        late && first ? Parts.key(`Plan for ${day(to)} instead`, () => again({ from: iso(to), to: iso(E.addDays(to, Math.max(0, asked))), drop: [], moved: {} }), { look: 'go', hook: 'su-earliest' }) : null];
    }
    function again(change) {
      Object.assign(D, change);
      st.no = '';
      draw();
    }
    const headNote = d => (d.sowings.length === 1 && D.by === 'beds' ? '' : D.by === 'amount' ? `${F.amount(d.want, d.x.unit, d.x.group)} a week, ` : D.by === 'beds' ? `every ${plural(+D.every || 0, 'day')}, ` : 'back to back, ') + plural(d.sowings.length, 'planting');
    function planPanel(d) {
      const { e, sowings, result, ok } = d, one = st.one && sowings.some(s => s.n === st.one);
      if (!one) st.one = null;
      const gone = ok ? D.drop.length : 0, f = ok && result.feasibility, past = f && !D.alreadyStarted ? f.pastCount : 0;
      return [h('header.np-su-head', lines.crop(e, one ? headNote(d) : null), phone() ? null : cross()), one ? null : lines.tiles(e, result),
        h('div.np-su-sowings', sowings.map((s, i) => sowingRow(d, s, i + 1))),
        gone && sowings.length ? quiet(`${plural(gone, 'planting')} left out. Put ${gone === 1 ? 'it' : 'them'} back`, () => again({ drop: [] }), 'su-undrop') : null,
        past && sowings.length ? h('p.np-su-said', `${plural(past, 'earlier day')} left out: ${past === 1 ? 'it' : 'they'} would have to be sown before today.`) : null,
        sowings.length ? h('footer', phone() ? null : Parts.key('See on Timeline', onTimeline, { hook: 'su-timeline' }), root.LRFCardKit.readOnly() ? null : Parts.key(`Add ${plural(sowings.length, 'planting')}`, add, { look: 'go', hook: 'su-add' })) : null];
    }
    function sowingRow(d, s, i) {
      const open = st.one === s.n, said = spaceSaid(s);
      const row = h('button', { type: 'button', 'aria-expanded': String(open), dataset: { key: 'sowing' + s.n, hook: 'su-sowing', n: s.n, bed: s.bed.id }, onclick: () => toggle(s.n) }, disc(num(i)), h('span', h('b', say().where(s.bed.id)), h('small', `pick ${span(s.firstPick, s.lastPick)}`, s.frost ? h('em', { title: UI.plainDays(s.frost) }, ', cut short by frost') : null)),
        h('span', h('b', said.lead), said.note ? h('small', said.note) : null), Parts.icon(open ? 'up' : 'down'));
      return h('div.np-su-sowing', { dataset: { open: open ? '' : 'no' } }, row, open ? oneBody(d, s) : null);
    }
    function toggle(n) {
      Object.assign(st, { one: st.one === n ? null : n, no: '', other: false });
      lines.shut();
      const s = Su.current().sowings.find(q => q.n === n);
      if (st.one && s) seeGarden(s.bed.id);
      draw();
    }
    function byHand(n, change) {
      st.no = Draft.setByHand(n, change);
      st.other = false;
      draw();
    }
    // ── one sowing open: its day, its bed, its length, and the room before and after it ──
    function oneBody(d, s) {
      const { e, sowings } = d, r = s.r, sown = r.sow && r.sow < r.field, shift = sown ? E.dayDiff(r.field, r.sow) : 0, cap = e.capOf(s.bed), ft = r.physicalLength || cap;
      const free = Draft.spaces(e, d.crop).concat(D.then.flatMap(id => S.spaces(e, d.crop, [id]))).filter(b => e.spaceKind(b) === 'bed' && b.id !== s.bed.id && !e.holders(b, s.plant, s.through === Infinity ? E.addDays(s.plant, 365) : s.through, null).length && !sowings.some(q => q !== s && q.bed.id === b.id)), other = free[0];
      const { before, after } = roomFor(d, s), line = root.LRFSuLines.line;
      return h('div.np-su-one', line('Sow', root.LRFSuLines.dayStep('Sowing day', sown ? r.sow : r.field, 1, to => byHand(s.n, { date: iso(E.addDays(to, shift)) }), 'suMapSow'), sown ? `in the bed ${day(r.field)}` : null),
        line('Bed', Parts.segment('Bed', [['', phone() ? String(s.bed.bed) : UI.own(say().where(s.bed.id))], other ? ['free', phone() && other.gardenId === s.bed.gardenId ? String(other.bed) : UI.own(say().where(other.id))] : null, ['other', 'Other']].filter(Boolean), st.other ? 'other' : '', v => {
          if (v === 'free') byHand(s.n, { bedId: other.id });
          else {
            st.other = v === 'other';
            draw();
          }
        }), st.other ? (phone() ? 'press an open bed above' : 'press an open bed on the Map') : null),
        cap > 5 ? line('Length', Parts.stepper('Length', num(ft, 1), 'ft', way => byHand(s.n, { ft: Math.max(1, Math.min(cap, ft + way * 5)) }), { least: 1, most: cap, typed: { id: 'suMapFeet', set: v => (v > 0 ? byHand(s.n, { ft: Math.min(cap, v) }) : draw()) } }), ft < cap - 0.01 ? `of ${num(cap, 1)}` : 'the whole bed') : null,
        st.no ? h('p.np-su-said', { role: 'alert', dataset: { hot: '' } }, st.no) : null,
        before || after ? h('div.np-su-room', h('b', 'Open before and after'), h('div', before ? h('i', { style: { flexGrow: String(before.weeks) } }, plural(before.weeks, 'week')) : null, h('i', { dataset: { own: '' }, style: { flexGrow: String(Math.max(6, E.dayDiff(s.through === Infinity ? s.lastPick : s.through, s.plant) / 7)) } }, UI.cropName(d.crop.name)), after ? h('i', { style: { flexGrow: String(after.weeks) } }, plural(after.weeks, 'week')) : null),
          h('p', h('span', before && before.fit ? [h('b', before.fit.name), h('small', before.fit.worth)] : null), h('span', after && after.fit ? [h('b', after.fit.name), h('small', after.fit.worth)] : null))) : null,
        Parts.key('Take it out', () => {
          st.one = null;
          again(D.by === 'refill' ? { out: [...D.out, s.bed.id] } : { drop: [...D.drop, s.n] });
        }, { look: 'white', hook: 'su-out' }));
    }
    /** The weeks the bed stands open before this sowing and after it, with what earns most there. What fits is worked out between frames. */
    function roomFor(d, s) {
      const key = JSON.stringify([s.bed.id, iso(s.plant), s.p.varietyId, d.sowings.length]);
      if (st.room && st.room.key === key && st.room.eng === d.e) return st.room;
      const mine = st.room = { key, eng: d.e, before: null, after: null }, next = App.engineAfter(d.sowings.map(x => ({ before: null, after: x.p })));
      const list = S.openings(next, { bedId: s.bed.id, empty: true }).filter(o => o.to >= E.s2d(App.today())), side = (o, name) => {
        const from = o.from < E.s2d(App.today()) ? E.s2d(App.today()) : o.from, weeks = Math.floor((E.dayDiff(o.to, from) + 1) / 7);
        if (weeks < 1) return;
        mine[name] = { weeks, fit: null };
        root.LRFTimelineCard.fitsOf(next, o, () => !!st && st.room === mine, fits => {
          const best = fits.slice().sort((a, b) => (b.worth || 0) - (a.worth || 0))[0];
          if (!best) return;
          mine[name].fit = { name: `${UI.cropName(best.crop.name)} fit${/s$/.test(UI.cropName(best.crop.name)) ? '' : 's'}`, worth: best.worth > 0 && best.kind !== 'bare' ? dollars(best.worth) : '' };
          draw();
        });
      };
      const before = list.find(o => o.before && o.before.p.id === s.p.id), after = list.find(o => o.after && o.after.p.id === s.p.id);
      if (before) side(before, 'before');
      if (after) side(after, 'after');
      return mine;
    }
    async function add() {
      const { sowings, crop } = reckon(), id = await desk.quietly(() => Draft.add());
      if (!id || !st) return;
      UI.toast(`${UI.cropName(crop.name)}: ${plural(sowings.length, 'planting')} added`, { label: 'Undo', run: App.undo });
      kept.open(id);
    }
    /** The draft as ghosts on the Timeline. Back on the Map it stands as it was left. */
    function onTimeline() {
      Su.state.UI.shown = true;
      App.setView('timeline');
      App.emit('ghost');
      root.setTimeout(() => root.LRFTimeline.showGhosts(), 60);
    }

    // ── one piece of advice: the same crop, picked more evenly ──
    let advice = null;
    /** Sowings the plan has already that would do as well on other days (S.betterDays). Worked out once for a plan and a crop. */
    function advise(d) {
      const { e, x, crop } = d;
      if (!x.row || !d.ok || root.LRFCardKit.readOnly()) return null;
      if (advice && advice.eng === e && advice.key === x.row.key) return advice.spread ? advice : null;
      const mine = advice = { eng: e, key: x.row.key, row: x.row, spread: null }, model = root.LRFWeeksToFill.model(), K = root.LRFCardKit, most = x.list.reduce((a, w) => (w.have > a.have ? w : a), x.list[0]);
      const open = q => {
        const shut = K.closed(q, e.calc(q));
        return !shut.plant && !shut.sow;
      }, off = r => Math.abs(E.dayDiff(E.addDays(r.first, Math.floor(r.harvestDays / 2)), most.from));
      const tries = e.plan.plantings.filter(p => p.cropId === crop.id).map(p => ({ p, r: e.calc(p) })).filter(({ p, r }) => r && r.harvestDays > 0 && e.isSoilBed(r.b) && open(p)).sort((a, b) => off(a.r) - off(b.r)).slice(0, 3), next = () => {
        const one = tries.shift();
        if (!one) return;
        root.LRFTimelineCard.slowly(S.betterDays(e, x.row, { plantingId: one.p.id, today: App.today(), model, free: open }), () => !!st && advice === mine, found => {
          if (!found.spread) next();
          else {
            mine.spread = found.spread;
            draw();
          }
        });
      };
      next();
      return null;
    }
    const placeOf = moves => {
      const names = new Set(moves.map(m => (m.r.g || {}).name));
      return names.size === 1 ? [...names][0] : plural(names.size, 'garden');
    };
    /** The weeks once those sowings have moved. */
    const spreadWeeks = (d, { moves }) => W.read(d.e, { cropId: d.crop.id, unit: d.x.unit, thing: d.x.row.thing || '', mine: moves.map(m => ({ p: m.q, r: m.r })), gone: moves.map(m => ({ p: m.p, r: m.was })) });
    /** The moves alone close the weeks the draft was to fill. */
    const enough = (d, spread) => {
      const after = spreadWeeks(d, spread), filled = d.x.list.filter(w => w.filled);
      return filled.length > 0 && filled.every(w => after.list[w.i].all > 1e-6);
    };
    function tip(d) {
      const found = advise(d);
      if (!found) return null;
      const { spread } = found, n = spread.moves.length;
      return h('button.np-su-tip', { type: 'button', dataset: { hook: 'su-tip', key: 'tip' }, onclick: () => {
        lines.shut();
        Object.assign(st, { at: 'spread', one: null });
        seeGarden(spread.moves[0].p.bedId);
        draw();
      } }, crest(), h('span', h('b', enough(d, spread) ? 'You don’t need more beds' : 'Pick them more evenly'), h('small', `Move ${plural(n, 'sowing')} in ${placeOf(spread.moves)}: ${W.amount(spread.fullest.now, d.x)}, not ${W.figure(spread.fullest.was, d.x)}`)), Parts.icon('right'));
    }
    const crest = () => {
      const svg = root.document.querySelector('#pmark svg');
      return svg ? h('span.np-su-crest', { 'aria-hidden': 'true' }, svg.cloneNode(true)) : null;
    };
    const sowsOn = r => (r.sow && r.sow < r.field ? r.sow : r.field);
    function spreadPanel(d) {
      const { moves } = advice.spread, list = moves.slice().sort((a, b) => a.r.field - b.r.field);
      return [head(tile(d.crop.id, D.varietyId, true), `Move ${plural(moves.length, 'sowing')}`, `${placeOf(moves)}, ${low(d.crop)}`),
        h('div.np-su-sowings', list.map((m, i) => h('div.np-su-sowing', h('p', disc(num(i + 1)), h('span', h('b', say().where(m.q.bedId)), h('small', `pick ${span(m.r.first, m.r.last)}`)), h('span', h('b', `Sow ${day(sowsOn(m.r))}`), h('small', `was ${day(sowsOn(m.was))}`)))))),
        h('footer', Parts.key('Back to mine', () => {
          st.at = 'plan';
          draw();
        }, { hook: 'su-mine' }), Parts.key(moves.length === 1 ? 'Move it' : moves.length === 2 ? 'Move both' : `Move all ${num(moves.length)}`, move, { look: 'go', hook: 'su-move' }))];
    }
    function spreadWeeksCard(d) {
      const { spread } = advice, x = spreadWeeks(d, spread), picked = x.list.filter(w => w.all > 1e-6), least = Math.min(...picked.map(w => w.all)), most = Math.max(...picked.map(w => w.all)), from = spread.moves.reduce((a, m) => (m.r.first < a ? m.r.first : a), spread.moves[0].r.first), to = spread.moves.reduce((a, m) => (m.r.last > a ? m.r.last : a), spread.moves[0].r.last), { list, size } = frame(x, from, to);
      return [h('header', h('h2', least < most * 0.95 && least > most / 2 ? UI.units(`${W.figure(least, x)} to ${W.amount(most, x)}`) : UI.units(W.amount(most, x)), h('span', least > most / 2 ? 'a week' : 'at most a week')), h('p', `${span(picked[0].from, picked[picked.length - 1].to)}, no new beds`), W.chips(list, { filled: false })),
        W.chart(list, x, { want: d.want, place, size, was: new Map(d.x.list.map(w => [w.i, w.have])), marks: spread.moves.slice().sort((a, b) => a.r.field - b.r.field).map((m, i) => ({ n: i + 1, id: m.q.id, week: middle(x, { firstPick: m.r.first, lastPick: m.r.last }) })) })];
    }
    async function move() {
      const d = reckon(), { moves } = advice.spread, did = enough(d, advice.spread), label = `${plural(moves.length, 'sowing')} of ${low(d.crop)} moved`;
      if (!await desk.quietly(() => App.commit(label, moves.map(m => ({ before: m.p, after: m.q })), { page: true }))) return;
      UI.toast(label, { label: 'Undo', run: App.undo });
      advice = null;
      if (did) desk.back();
      else if (st) {
        st.at = 'plan';
        draw();
      }
    }

    // ── the successions the plan keeps ──
    const kept = root.LRFSuKept.create({ desk, eng, say, tile, disc, head, quiet, frame, place, middle, room: () => (el ? el.weeks.clientWidth : 0), get state() {
      return st;
    }, draw: () => draw(), take, seeGarden, start });

    // ── drawn as a whole at every change, with the keyboard and the place in the panel kept ──
    function fill(at, parts) {
      const held = [null, '.np-su-kept', '.np-su-crops'].map(q => [q, (q ? at.querySelector(q) : at)?.scrollTop || 0]);
      UI.add(clear(at), parts);
      for (const [q, top] of held) {
        const x = q ? at.querySelector(q) : at;
        if (x) x.scrollTop = top;
      }
    }
    function draw() {
      if (!st || !el || !App.state.ready) return;
      if ((st.at === 'plan' || st.at === 'spread') && !eng().crop(D.cropId)) {
        desk.back();
        return;
      }
      if (st.at === 'spread' && !(advice && advice.spread)) st.at = 'plan';
      const held = root.document.activeElement, inside = desk.own.root.contains(held), key = inside && (held.id ? `#${held.id}` : held.dataset.key ? `[data-key="${CSS.escape(held.dataset.key)}"]` : ''), d = st.at === 'plan' || st.at === 'spread' ? reckon() : null;
      const page = st.at === 'start' ? { panel: startPanel(), weeks: shortWeeks() } : st.at === 'spread' ? { panel: spreadPanel(d), weeks: spreadWeeksCard(d) } : st.at === 'plan' ? { panel: planPanel(d), weeks: planWeeks(d), tip: tip(d) } : kept.parts();
      if (phone()) small(page, d);
      else {
        fill(el.tip, page.tip || null);
        fill(el.panel, page.panel);
        fill(el.weeks, page.weeks);
        el.panel.hidden = !page.panel;
        el.panel.dataset.at = el.weeks.dataset.at = st.at;
        if (st.at === 'kept' && st.seen !== st.pick) {
          st.seen = st.pick;
          el.weeks.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
        }
        el.list.setAttribute('aria-pressed', String(st.at === 'kept'));
      }
      const back = key && !(held && held.isConnected) ? desk.own.root.querySelector(key) : null;
      if (back) {
        back.focus({ preventScroll: true });
        if (back.type === 'search') back.setSelectionRange(back.value.length, back.value.length);
      }
      const marks = marksOf(d), looks = JSON.stringify(marks.map(m => [m.bed, m.look, m.crop]));
      front = makeFront(marks);
      if (looks !== drawn) {
        drawn = looks;
        desk.again();
      }
      lay(marks);
    }

    // ── on the beds ──
    /** What is said on the beds: { bed, look, words, ns, crop, laid }. look: 'own', 'soft' (another sowing is open), 'late', 'new' (the bed that was pressed), 'was', 'done'. */
    function marksOf(d) {
      if (st.at === 'start') return [{ bed: st.bed, look: 'new', words: '', ns: [], crop: '' }];
      if (st.at === 'kept') return kept.marks();
      const list = st.at === 'spread' ? advice.spread.moves.slice().sort((a, b) => a.r.field - b.r.field).map((m, i) => ({ bed: m.q.bedId, n: i + 1, words: `Sow ${day(sowsOn(m.r))}`, laid: { p: m.q, r: m.r }, look: 'own' }))
        : d.sowings.map((s, i) => ({ bed: s.bed.id, n: i + 1, words: spaceSaid(s).bed, laid: { p: s.p, r: s.r }, look: st.one && st.one !== s.n ? 'soft' : 'own', on: st.one === s.n }));
      return gather(list, UI.cropName(d.crop.name));
    }
    /** One mark a bed: a bed that is sown twice carries both numbers. */
    function gather(list, crop) {
      const beds = new Map();
      for (const m of list) {
        const had = beds.get(m.bed);
        if (!had) beds.set(m.bed, { ...m, ns: [m.n], crop });
        else Object.assign(had, { ns: [...had.ns, m.n], words: `${had.words}, ${m.words.replace(/^\w+ /, '')}`, look: m.on || had.look === 'soft' ? m.look : had.look, on: had.on || m.on });
      }
      return [...beds.values()];
    }
    function makeFront(marks) {
      const inside = phone() || !!desk.garden.now, all = desk.lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds).map(b => b.id), own = marks.filter(m => m.laid), lit = st.at === 'start' ? all.filter(id => say().isOpen(id, desk.day())) : own.map(m => m.bed);
      return { kind: 'succession', day: desk.day(), lit: new Set(inside ? [] : lit), show: new Set(inside ? all : own.map(m => m.bed)), words: new Map(), coming: new Map(), heads: new Map(own.filter(m => m.crop).map(m => [m.bed, m.crop])), on: null, laid: own.filter(m => m.look !== 'done').map(m => ({ bed: m.bed, ...m.laid })), title: '', note: '' };
    }
    function lay(marks) {
      const now = !phone() && desk.garden.now;
      if (!now || !now.beds || now.rows) return;
      for (const i of now.beds.querySelectorAll('.np-su-bed')) i.remove();
      for (const m of marks) {
        const at = now.laid.boxes.find(([id]) => id === m.bed);
        if (!at) continue;
        const [x, y, w, high] = at[1], flat = w > high, thick = Math.min(w, high), slim = thick < 30, bed = desk.lay().bed(m.bed);
        now.beds.append(h('i.np-su-bed', { 'aria-hidden': 'true', dataset: { look: m.look, flat: flat ? '' : 'no', slim: slim ? '' : 'no', short: high < 200 ? '' : 'no', on: m.on ? '' : 'no' }, style: { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${high}px`, borderRadius: `${thick / 5}px` } },
          h('b', String(bed ? bed.bed.bed : '')), m.words && !slim && (flat ? w > 150 : high - 28 - 44 * m.ns.length > m.words.length * 8.6) ? h('em', m.words) : null, m.look === 'new' ? h('u', Parts.icon('plus')) : m.ns.map(n => h('u', n === '✓' ? Parts.icon('tick') : num(n)))));
      }
    }

    // ── on a phone: one column ── what it is over the weeks, the beds with their sowings, and the one key under them. Change opens the panel's lines alone.
    function small(page, d) {
      const at = el.phone, top = at.scrollTop, held = at.contains(root.document.activeElement), parts = [page.panel].flat(9).filter(Boolean), take = q => {
        const i = parts.findIndex(x => x.matches && x.matches(q));
        return i < 0 ? null : parts.splice(i, 1)[0];
      };
      const back = Parts.key('', () => (tool.esc() || desk.back()), { icon: 'left', look: 'white', label: 'Back', hook: 'su-back' }), foot = take('footer'), main = foot && h('div.np-su-main', [...foot.children].map(k => mark(k, { big: '' })));
      const weeks = h('section.np-su-weeks', { dataset: { at: st.at, hook: 'su-weeks' } }, page.weeks), card = (...inside) => (inside.flat().some(Boolean) ? h('section.np-su-panel', { dataset: { at: st.at, hook: 'su-panel' } }, inside) : null);
      const open = st.at === 'plan' && (st.lines || !!lines.open), lead = (...inside) => h('header.np-su-top', back, inside);
      let body;
      if (open) {
        const { list, size } = d.sowings.length ? frame(d.x, d.from, d.to) : { list: null };
        body = [lead(h('p', h('b', d.sowings.length ? W.amount(d.units, d.x) : 'None yet'), d.sowings.length ? h('small', span(d.from, d.to)) : null), list ? h('div.np-su-mini', { 'aria-hidden': 'true' }, W.chart(list, d.x, { want: d.want, size: { ...size, tall: 48, plain: true } })) : null),
          d.sowings.length ? null : weeks, card(parts.filter(x => !x.matches('.np-su-sowings, .np-su-said, .np-su-quiet'))), h('div.np-su-main', mark(Parts.key('Done', () => {
            st.lines = false;
            lines.shut();
            draw();
          }, { look: 'go', hook: 'su-done' }), { big: '' }))];
      } else if (st.at === 'plan') {
        take('header');
        const rest = parts.filter(x => !x.matches('.np-su-tiles, .np-su-body'));
        body = [lead(tile(d.crop.id, D.varietyId, true), h('p', h('b', UI.cropName(d.crop.name)), h('small', headNote(d).split(', ')[0])), Parts.key('Change', () => {
          st.lines = true;
          Object.assign(st, { one: null, other: false });
          draw();
        }, { look: 'white', hook: 'su-change' })), page.tip, weeks, card(d.sowings.length ? bedsStrip(d) : null, rest), main];
      } else {
        const head = take('header'), said = head ? [...head.children].filter(x => !x.matches('.np-key')) : [h('p', h('b', kept.title()))];
        body = [lead(said, st.at === 'start' ? Parts.key('In the plan', () => kept.open(), { look: 'white', hook: 'su-kept' }) : null), ...(st.at === 'start' ? [card(parts), main, weeks] : [weeks, card(parts), main])];
      }
      UI.add(clear(at), body);
      at.scrollTop = st.shown === st.at + open ? top : 0;
      st.shown = st.at + open;
      if (held) at.querySelector('button')?.focus({ preventScroll: true });
    }
    /** The garden's beds round the ones that are planned, as many as a phone shows. */
    function bedsStrip(d) {
      const own = marksOf(d), first = own[0] && desk.lay().bed(own[0].bed);
      if (!first) return null;
      const beds = desk.lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds).filter(b => b.bed.gardenId === first.bed.gardenId), at = beds.findIndex(b => b.id === first.id), from = Math.max(0, Math.min(beds.length - 6, at - 2));
      return h('div.np-su-strip', beds.slice(from, from + 6).map(b => {
        const m = own.find(x => x.bed === b.id), here = m ? [] : say().cropsOn(b.id, desk.day()), open = !m && say().isOpen(b.id, desk.day());
        return h('button', { type: 'button', dataset: { bed: b.id, hook: 'su-strip', look: m ? m.look : here.length ? 'crop' : open ? 'open' : 'rest' }, 'aria-label': `${say().where(b.id)}${m ? `, ${m.words}` : open ? ', open' : ''}`, onclick: () => press(b.id) }, h('b', String(b.bed.bed)), m ? h('em', m.words) : null,
          m ? m.ns.map(n => h('u', num(n))) : here.length ? root.LRFThumbs.el({ varietyId: here[0].varietyId || undefined, cropId: here[0].cropId, color: eng().cropColor(eng().crop(here[0].cropId)), label: '', size: 40 }) : open ? h('u', Parts.icon('plus')) : null);
      }));
    }

    // ── a press on a bed ──
    function press(id) {
      const g = desk.lay().bed(id);
      if (!phone() && !desk.garden.now) {
        if (g) desk.garden.open(g.opens, {});
        draw();
        return;
      }
      if (st.at === 'start') {
        if (id !== st.bed && !start(id)) desk.card(id);
      } else if (st.at === 'plan') {
        const result = Su.current(), mine = result && !result.error ? result.sowings.filter(s => s.bed.id === id) : [], bed = eng().bedOf(id);
        if (lines.open === 'where' && result && !result.error) {
          const x = lines.bedsOf(eng(), eng().crop(D.cropId), bed.gardenId, result).find(q => q.bed.id === id);
          if (x) lines.turnBed(bed, x.state);
          else UI.toast(`${say().where(id)} is taken on these days`);
        } else if (mine.length) toggle(mine[(mine.findIndex(s => s.n === st.one) + 1) % mine.length].n);
        else if (st.one) byHand(st.one, { bedId: id });
        else {
          lines.show('where');
          draw();
        }
      } else if (st.at === 'kept' && !kept.press(id)) desk.card(id);
    }

    const tool = {
      kind: 'succession',
      /** A press beside the beds leaves the garden open: what is planned stands in it. */
      holds: true,
      near: () => desk.lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds).map(b => b.id),
      front: () => front || makeFront(marksOf(st.at === 'plan' || st.at === 'spread' ? reckon() : null)),
      strip: () => null,
      fresh() {
        if (st && el && st.at !== 'kept') lay(marksOf(st.at === 'plan' || st.at === 'spread' ? reckon() : null));
      },
      press,
      pointed(id) {
        if (st.at !== 'plan') return null;
        const s = reckon().sowings.find(q => q.bed.id === id);
        return s ? { name: spaceSaid(s).lead, rest: `pick ${span(s.firstPick, s.lastPick)}` } : null;
      },
      /** The open garden has been set out anew. */
      into() {
        drawn = '';
        root.requestAnimationFrame(() => draw());
      },
      away() {
        drawn = '';
        root.requestAnimationFrame(() => draw());
      },
      rest: () => draw(),
      esc() {
        if (st.at === 'plan' && lines.shut()) draw();
        else if (st.one || st.other || st.lines) {
          Object.assign(st, st.other ? { other: false } : st.one ? { one: null, no: '' } : { lines: false });
          draw();
        } else if (st.at === 'spread') {
          st.at = 'plan';
          draw();
        } else if (st.at === 'kept') return kept.esc();
        else if (st.at === 'plan' && st.came === 'start') return start(st.bed);
        else return false;
        return true;
      },
      /** Another plan stands: the bed may be taken, the crop gone, the succession out again. */
      farm() {
        advice = null;
        drawn = '';
        front = null;
        if (st.at === 'start') {
          const o = openingOf(st.bed);
          if (!o) return false;
          const fits = st.fits = { eng: eng(), id: o.id, list: [], done: false, chosen: 0, all: st.fits.all };
          st.o = o;
          root.LRFTimelineCard.fitsOf(eng(), o, () => !!st && st.fits === fits, list => {
            Object.assign(fits, { list, done: true });
            draw();
          });
        } else if (st.at !== 'kept' && !eng().crop(D.cropId)) return false;
        root.requestAnimationFrame(() => draw());
        return true;
      },
      end() {
        const { shown } = Su.state.UI;
        st = null;
        front = null;
        leave();
        lines.shut();
        Su.state.UI.shown = false;
        if (shown) App.emit('ghost');
      }
    };
    return { start, plan, kept: id => kept.open(id), tool, going: () => !!st };
  }
  root.LRFMapSuccession = { create, span, plural };
})(window);
