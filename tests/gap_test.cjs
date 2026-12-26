'use strict';
// What fills the weeks a crop has none (#1374, LRFSuccession.fillGaps). The rules: a gap is three weeks or more with nothing, between two
// pickings, and weeks too hot for the crop are no part of one; each gap gets an open bed of its own, the last day to sow that still has the
// crop picked from the first day of the first empty week, and a planting sized to the crop's usual week; what earns most picks its bed first;
// a crop with no yield of its own for a place is never offered there; a crop cleared in one cut, and a product picked on days of its own, by their own days; where nothing fits, it says why; one bed is answered by what fills a gap,
// then by what earns most; and nothing in the plan moves.
// usage: node gap_test.cjs <app-dir> <plan.json (backup or shipped)>          VERBOSE=1 prints every gap and its answer
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(appDir, 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), Rails = at('rails.js'), F = at('forecast.js'), S = at('succession.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => { of++; if (!ok) { failed.push(name); console.log('FAIL ' + name + ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 900)); } else console.log('ok   ' + name); };
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));

const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, year = +core.settings.year, today = `${year}-01-05`, d = E.d2s;
const copy = x => JSON.parse(JSON.stringify(x)), near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
/** The farm with a yield of its own on the list for each crop in the places named: the figure its record gives there, so that no harvest moves. */
function listed(envs) {
  const plan = copy(core), e = E.create(plan, Lib), a = plan.assumptions = plan.assumptions || {}, crops = a.crops = a.crops || {};
  for (const c of e.crops()) { const cells = e.harvestFor(c.id).cells; for (const env of envs) if (cells[env].mine == null && cells[env].value > 0) (crops[c.id] = crops[c.id] || {})[env] = { ...(crops[c.id][env] || {}), yield: cells[env].value }; }
  return E.create(plan, Lib);
}
function fill(eng, more = {}) { const g = S.fillGaps(eng, { today, ...more }); let x; do x = g.next(); while (!x.done); return x.value; }
const tell = g => [g.row.name, d(g.from), d(g.to), g.offer ? [g.offer.garden.name, g.offer.bed.bed, g.offer.ft, 'sow', d(g.offer.sow), 'pick', d(g.offer.firstPick), d(g.offer.lastPick), +g.offer.units.toFixed(1), Math.round(g.offer.worth)].join(' ') : g.why];

// ── the example the owner was given, in figures a grower can work by hand ──
// One field, three beds of 35 ft, bush beans at 1.2 lb a foot (nine tenths sold), $5, 55 days, picked for three weeks. Picked through July 31
// in the two beds they stand in, and again from August 30: none for the four weeks from Monday, August 2. The third bed is open.
{
  const garden = { id: 'g', name: 'Front Field Extension', type: 'field', active: true, order: 0, dtmFactor: 1, frost: true };
  const beds = ['1', '2', '3'].map(n => ({ id: 'b' + n, gardenId: 'g', bed: n, l: 35, active: true }));
  const like = core.beds.find(b => E.create(copy(core), Lib).isSoilBed(b)), bed = b => ({ ...copy(like), ...b });
  const plain = { family: 'Other', method: 'DS', inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, yBasis: 'ft', yield: 1, mk: 1, seed1000: 1, tower: false, blackout: null };
  const NEXT = { ...plain, id: 'next', name: 'Next crop', baseUnit: 'lb', price: 1, dtm: 40, hw: 7 };
  const BEAN = { id: 'bean_bush', price: 5, dtm: 55, hw: 21, mk: 0.9, yBasis: 'ft', blackout: null };
  const make = (plantings, { crop = BEAN, crops = { bean_bush: { field: { yield: 1.2 } } }, sell = {}, type = 'field' } = {}) => E.create({ ...copy(core), settings: { ...core.settings, year: 2027, turnover: 7, frostLast: '05-03', frostFirst: '11-01', firstCoolField: '04-01', firstWarmField: '05-03', lastOutdoorField: '10-01' }, gardens: [{ ...garden, type }], beds: beds.map(bed), plantings, crops: [crop, NEXT], varieties: [], customers: [], lrfNext: {}, assumptions: { v: 1, crops, varieties: {}, sell } }, Lib);
  const bean = (id, bedId, date) => ({ id, bedId, cropId: 'bean_bush', date });
  const both = (id, date) => [bean(id + '1', 'b1', date), bean(id + '2', 'b2', date)], beans = [...both('a', '2027-05-18'), ...both('b', '2027-07-06')];
  const eng = make(beans), got = fill(eng, { today: '2027-01-05' }), g = got.gaps[0], o = g && g.offer;
  check('beans with none from August 2: 35 ft sown June 8 is picked August 2 to 22 and gives 37.8 lb, 12.6 a week, $189',
    got.gaps.length === 1 && d(g.from) === '2027-08-02' && !!o && o.ft === 35 && d(o.sow) === '2027-06-08' && d(o.firstPick) === '2027-08-02' && d(o.lastPick) === '2027-08-22' && near(o.units, 37.8) && near(o.week, 12.6) && near(o.worth, 189), got.gaps.map(tell));
  const late = fill(eng, { today: '2027-06-09' }).gaps[0];
  check('the day after that last day nothing is offered, and it says which day it was', !!late && !late.offer && /Jun 8/.test(late.why), late && late.why);
  const two = fill(make([...both('a', '2027-05-18'), ...both('b', '2027-06-22')]), { today: '2027-01-05' });
  check('two weeks with none are no gap', !two.gaps.length, two.gaps.map(tell));
  const oneLb = fill(make([...beans, { ...bean('c', 'b3', '2027-06-14'), ft: 1 }]), { today: '2027-01-05' });
  check('weeks with one foot’s picking in them are short, not none', !oneLb.gaps.length, oneLb.gaps.map(tell));
  const sown = (cropId, dates, ft) => dates.flatMap(date => ['b1', 'b2'].map(bedId => ({ id: `${date}-${bedId}`, bedId, cropId, date, ...(ft ? { ft } : {}) }))), next = date => ({ id: 'next', bedId: 'b3', cropId: 'next', date }), only = r => r.gaps[0] || {};
  /** The first empty week of a gap, as the Forecast has it once the offer is in the plan. */
  const filled = (e, g) => { const m = F.build(E.create({ ...e.plan, plantings: [...e.plan.plantings, { ...g.offer.p, id: 'offer' }] }, Lib), { year: 2027, use: 'commercial' }); return F.sum(m.rows.find(r => r.key === g.row.key).days, m.index(g.from), m.index(g.from) + 6); };

  // cleared in one cut: 50 days, standing for 14, two heads a foot. 40 heads cut on July 26 and 40 on August 30; a whole bed is 70
  const heads = { crop: { ...plain, id: 'heads', name: 'Heads', baseUnit: 'head', price: 2, dtm: 50, hw: 14 }, crops: { heads: { field: { yield: 2 } } }, sell: { heads: { pattern: 'once', keep: 0 } } }, cuts = sown('heads', ['2027-06-06', '2027-07-11'], 10);
  const taken = only(fill(make([...cuts, next('2027-08-21')], heads)));
  check('one cut: a day whose cut falls before the empty week is never offered', d(taken.from || null) === '2027-08-02' && !taken.offer && /Front Field Extension 3: Needs the ground/.test(taken.why), [d(taken.from), taken.offer ? tell(taken) : taken.why]);
  const cutEng = make(cuts, heads), cut = only(fill(cutEng));
  check('one cut: sown June 13 to be cut August 2, and 20 ft of the bed for the usual 40 heads', !!cut.offer && d(cut.offer.sow) === '2027-06-13' && cut.offer.ft === 20 && near(cut.offer.units, 40) && near(cut.offer.week, 40) && near(filled(cutEng, cut), 40), tell(cut));

  // a second product with picking days of its own: baby carrots, from 20 days before the carrots, for 10 days
  const carrots = { crop: { ...plain, id: 'roots', name: 'Roots', baseUnit: 'lb', price: 3, dtm: 60, hw: 21 }, crops: { roots: { field: { yield: 2 } } }, sell: { roots: { things: { baby: { n: 1, name: 'Baby roots', from: 'bed', share: 50, unit: 'lb', price: 6, yield: 2, before: 20, days: 10 } } } } };
  const babyEng = make(sown('roots', ['2027-06-12', '2027-07-21'], 10), carrots), baby = fill(babyEng).gaps.find(g => g.row.thing === 'baby') || {};
  check('a product picked on days of its own: baby roots sown June 23 are picked August 2 to 11, cut to their usual week', !!baby.offer && d(baby.offer.sow) === '2027-06-23' && d(baby.offer.firstPick) === '2027-08-02' && d(baby.offer.lastPick) === '2027-08-11' && baby.offer.ft < 35 && baby.offer.week >= baby.offer.units * 0.7 - 1e-6 && filled(babyEng, baby) > 0, baby.row && [tell(baby), baby.offer && baby.offer.week]);
  const housed = make(sown('roots', ['2027-06-01', '2027-07-20']), { ...carrots, type: 'greenhouse', crops: {}, sell: { roots: { things: { house: { n: 1, name: 'House roots', from: 'place', place: 'heated', unit: 'lb', price: 6, yield: 2 } } } } }), house = fill(housed).gaps.find(g => g.row.thing === 'house') || {};
  check('a product with a yield of its own for a heated house is offered there', !!house.offer, house.row && tell(house));

  // the reason: the last day is still ahead, and it is the next crop that needs the bed
  const why = only(fill(make([...beans, next('2027-08-20')]), { today: '2027-06-01' }));
  check('a day still ahead is not said to have gone by: the reason is the crop that needs the bed next', !!why.why && !why.offer && !/last day to sow was/.test(why.why) && /^Front Field Extension 3: Needs the ground until Aug 29/.test(why.why), why.why);
  const shutBefore = only(fill(make([...beans, next('2027-06-05')]), { today: '2027-06-01' }));
  check('nor where the bed is taken before that day', !!shutBefore.why && /^No bed is open on Jun 8/.test(shutBefore.why), shutBefore.why);
}

// ── the made-up farm, with a yield of its own for every crop and place ──
const eng = listed(['field', 'tunnel', 'heated']), model = F.build(eng, { year, use: 'commercial' }), plan0 = JSON.stringify(eng.plan), got = fill(eng), gaps = got.gaps, offers = gaps.filter(g => g.offer);
if (process.env.VERBOSE) for (const g of gaps) console.log(JSON.stringify(tell(g)));
check('the farm has gaps to ask about, most of them with an offer, and some with none', gaps.length >= 8 && offers.length >= 6 && offers.length < gaps.length, gaps.map(tell));

// the gaps, counted again day by day: nothing on any day, three weeks at least, something before and after
const has = (row, a, z) => { for (let i = Math.max(0, model.index(a)); i <= Math.min(model.days - 1, model.index(z)); i++) if (row.days[i] > 1e-9) return true; return false; };
check('nothing of the crop is there on any day of a gap, and it is picked before it and after it', gaps.every(g => !has(g.row, g.from, g.to) && E.dayDiff(g.to, g.from) >= 20 && has(g.row, model.date(0), g.from) && has(g.row, g.to, model.date(model.days - 1))), gaps.map(tell));
const hotDays = (cropId, a, z) => { const b = eng.crop(cropId).blackout || Lib.blackout[cropId]; let n = 0; if (b) for (let x = new Date(a); x <= z; x = E.addDays(x, 1)) { const md = d(x).slice(5); if (md >= b[0] && md <= b[1]) n++; } return n; };
const summers = model.rows.filter(r => r.group !== 'micro').flatMap(row => F.gaps(model, [row]).filter(g => g.weeks >= 3 && hotDays(row.cropId, g.start, g.end) >= 7).map(g => ({ row, g })));
const weeksHot = g => { let n = 0; for (let m = F.monday(g.from); m <= g.to; m = E.addDays(m, 7)) if (hotDays(g.row.cropId, m, E.addDays(m, 6)) >= 4) n++; return n; };
check('weeks in a crop’s own summer gap are too hot, not empty', summers.length > 0 && gaps.every(g => weeksHot(g) === 0), [summers.length, gaps.filter(weeksHot).map(tell)]);

// each offer put into the plan
const put = offers.map(g => {
  const o = g.offer, p = { ...o.p, id: 'offer' }, after = E.create({ ...eng.plan, plantings: [...eng.plan.plantings, p] }, Lib), r = after.calc(p), m = F.build(after, { year, use: 'commercial' });
  const gain = f => m.rows.filter(q => q.key === g.row.key).reduce((n, q) => n + f(q), 0) - model.rows.filter(q => q.key === g.row.key).reduce((n, q) => n + f(q), 0);
  return { g, o, r, m, clash: Rails.refusal(eng, after, [p.id]) || after.conflicts(p, r).length || after.overflow(p, r) || S.seasonTrouble(after, p, r), units: gain(q => q.total), worth: gain(q => q.worth) };
});
check('each goes on a bed that is open then, in its season, from a day not yet gone', put.every(x => !x.clash && d(x.o.sow) >= today && d(x.r.sow || x.r.field) === d(x.o.sow)), put.filter(x => x.clash).map(x => [tell(x.g), x.clash]));
check('what it gives and earns is what the Forecast gains with it in the plan', put.every(x => near(x.units, x.o.units) && near(x.worth, x.o.worth)), put.filter(x => !near(x.units, x.o.units) || !near(x.worth, x.o.worth)).map(x => [tell(x.g), x.units, x.worth]));
const firstWeek = g => [g.from, E.addDays(F.monday(g.from), 6)];
check('the first empty week is filled: picked from its first day', put.every(x => { const q = x.m.rows.find(z => z.key === x.g.row.key); return x.o.firstPick <= x.g.from && x.o.lastPick >= x.g.from && F.sum(q.days, x.m.index(x.g.from), x.m.index(firstWeek(x.g)[1])) > 0; }), put.map(x => tell(x.g)));
const dayLater = put.map(x => { const t = S.tryCrop(eng, x.o.opening, x.o.crop, { varietyId: x.o.varietyId || undefined, date: d(E.addDays(x.o.plant, 1)), inner: true }); return { g: x.g, t, stillFills: t.ok && t.r.first <= x.g.from }; });
check('and it is the last day that does: a day later it is picked too late, or does not fit the bed', dayLater.every(x => !x.stillFills) && dayLater.some(x => x.t.ok), dayLater.filter(x => x.stillFills).map(x => tell(x.g)));
check('no bed is offered twice', new Set(offers.map(g => g.offer.bed.id)).size === offers.length, offers.map(tell));
check('the best earner stands first, and has the bed it does best in', got.list.length === offers.length && got.list.every((o, i) => !i || got.list[i - 1].worth >= o.worth - 1e-6) && (() => { const g = got.list[0].gap, one = fill(eng, { bedId: got.list[0].bed.id }).gaps.find(q => q.row.key === got.list[0].row.key && +q.from === +g.from); return one && near(one.offer.worth, got.list[0].worth); })(), got.list.map(o => [o.crop.name, o.worth]));

// the size: enough for the crop's usual week and no more; the whole bed only where the bed gives no more than that
const sizes = put.map(x => { const o = x.o, usual = F.sendShown(S.usualWeek(S.weeksOf(model, x.g.row)), o.unit), full = eng.yieldOf({ ...o.p, ft: undefined, startFt: undefined }); return { name: o.crop.name, usual, ft: o.ft, whole: o.opening.length, week: full.units * 7 / Math.max(7, x.r.harvestDays), gives: o.week }; });
check('a planting is sized to the crop’s usual week, not to the bed', sizes.every(s => (s.ft < s.whole - 1e-6 ? s.gives >= s.usual - 1 && s.gives <= s.usual * 1.35 + 1 : s.week <= s.usual * 1.1 + 1)) && sizes.some(s => s.ft < s.whole - 1e-6) && sizes.some(s => near(s.ft, s.whole)), sizes);
const runs = put.map(x => { const run = S.planRun(eng, { cropId: x.o.crop.id, varietyId: x.o.varietyId || undefined, thing: x.g.row.thing, by: 'beds', every: 366, datesFor: 'picking', from: d(x.o.firstPick), to: d(x.o.firstPick), gardenIds: [x.o.garden.id], bedIds: [x.o.bed.id], today }); return { g: x.g, ok: !run.error && run.sowings.length === 1 && d(run.sowings[0].sow) === d(x.o.sow) }; });
check('Successions, asked for that bed and first picking, sows it on the same day', runs.every(r => r.ok), runs.filter(r => !r.ok).map(r => tell(r.g)));

// one bed asked about
const bedId = got.list[0].bed.id, one = fill(eng, { bedId }), fills = one.list.filter(o => o.kind === 'gap'), earns = one.list.slice(fills.length), rank = o => (o.frost ? 4 : 0) + (o.summer ? 2 : 0) + (o.rotation ? 1 : 0);
check('for one bed: what fills a gap first, by what it earns, then what earns most, all in that bed', fills.length > 1 && earns.length > 1 && one.list.every(o => o.bed.id === bedId) && fills.every((o, i) => !i || fills[i - 1].worth >= o.worth) && earns.every((o, i) => o.kind === 'earns' && (!i || rank(earns[i - 1]) < rank(o) || (rank(earns[i - 1]) === rank(o) && earns[i - 1].worth >= o.worth))), one.list.map(o => [o.kind, o.crop.name, Math.round(o.worth)]));
check('and on the same day as for the farm', fills.some(o => { const same = got.list.find(x => x.bed.id === o.bed.id && x.row.key === o.row.key && +x.gap.from === +o.gap.from); return same && d(same.sow) === d(o.sow) && near(same.worth, o.worth); }));
const full = E.create({ ...copy(eng.plan), plantings: [] }, Lib), clear = fill(full, { bedId });
check('with no gap to fill, one bed is offered what earns most', !clear.gaps.length && clear.list.length > 0 && clear.list.every(o => o.kind === 'earns'), clear.list.length);

// a gap hidden on purpose
const hide = offers[0], kept = { [S.gapKey(hide.row, hide)]: d(hide.to) }, hid = E.create({ ...eng.plan, lrfNext: { ...(eng.plan.lrfNext || {}), gapsHidden: kept } }, Lib), same = r => r.gaps.find(g => g.row.key === hide.row.key && +g.from === +hide.from);
const hidden = fill(hid), wider = fill(E.create({ ...hid.plan, lrfNext: { gapsHidden: { [S.gapKey(hide.row, hide)]: d(E.addDays(hide.to, -7)) } } }, Lib));
check('a gap hidden on purpose is offered nothing; one that has grown past the days hidden is', same(hidden).hidden && !same(hidden).offer && hidden.gaps.filter(g => g.hidden).length === 1 && !same(wider).hidden && !!same(wider).offer, [tell(same(hidden)), tell(same(wider))]);

// a place with no yield of its own, and no bed
const field = listed(['field']), outside = fill(field), away = offers.filter(g => eng.envOf(g.offer.bed) !== 'field').length + S.openings(eng, { empty: true }).filter(o => eng.envOf(o.bed) !== 'field').length;
check('a crop with no yield of its own for houses and tunnels is not offered there', away > 0 && outside.list.length > 0 && outside.list.every(o => field.envOf(o.bed) === 'field'), [away, outside.gaps.map(tell)]);
const none = fill(listed([])), bare = none.gaps.filter(g => offers.some(x => x.row.key === g.row.key && +x.from === +g.from));
check('with no yield of its own anywhere nothing is offered, and it says that is why', bare.length > 0 && !none.list.length && bare.some(g => /No yield of its own/.test(g.why)), none.gaps.map(tell));
const shut = fill(eng, { openings: [] });
check('with no open bed nothing is offered, and it says so', shut.gaps.length === gaps.length && !shut.list.length && shut.gaps.every(g => /^No bed is open|not a crop that is sown again/.test(g.why)), shut.gaps.map(tell));
check('every gap has an offer or a reason, never both', [got, one, hidden, outside, none, shut].every(r => r.gaps.every(g => !!g.offer !== !!g.why)));
check('nothing in the plan is changed by asking', JSON.stringify(eng.plan) === plan0);
state.finished = true;
process.exitCode = failed.length ? 1 : 0;
