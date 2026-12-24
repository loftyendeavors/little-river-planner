'use strict';
// What would fill a stretch of the Forecast with nothing in it (#1281, LRFSuccession.fillGap). The rules: a crop in its season is
// offered itself; the summer of a cool-season crop is offered other crops, itself only when asked "anyway"; two at most, never on one bed;
// each on a bed really open then, sized to the crop's usual week, with what it gives as the Forecast counts it; a crop with no yield of its
// own for a place is never offered there; Successions, filled in from it, plants the same; and nothing in the plan moves.
// usage: node gap_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(appDir, 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), Rails = at('rails.js'), F = at('forecast.js'), S = at('succession.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => { of++; if (!ok) { failed.push(name); console.log('FAIL ' + name + ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 700)); } else console.log('ok   ' + name); };
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));

const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, year = +core.settings.year, today = `${year}-01-05`;
/** The farm with a yield of its own on the list for each crop in the places named: the figure its record gives there, so that no harvest moves. */
function listed(envs) {
  const plan = JSON.parse(JSON.stringify(core)), e = E.create(plan, Lib), a = plan.assumptions = plan.assumptions || {}, crops = a.crops = a.crops || {};
  for (const c of e.crops()) { const cells = e.harvestFor(c.id).cells; for (const env of envs) if (cells[env].mine == null && cells[env].value > 0) (crops[c.id] = crops[c.id] || {})[env] = { ...(crops[c.id][env] || {}), yield: cells[env].value }; }
  return E.create(plan, Lib);
}
const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const eng = listed(['field', 'tunnel', 'heated']), model = F.build(eng, { year, use: 'commercial' }), openings = S.openings(eng, { empty: true });
function fill(e, m, row, gap, more = {}) { const g = S.fillGap(e, { row, model: m, from: gap.start, to: gap.end, openings: S.openings(e, { empty: true }), use: 'commercial', today, ...more }); let x; do x = g.next(); while (!x.done); return x.value; }
const plan0 = JSON.stringify(eng.plan);
// gaps of three weeks and more: those of crops in their season, and three in a cool-season crop's summer (each takes a second or two)
const gaps = [];
for (const row of model.rows) if (row.group !== 'micro') for (const gap of F.gaps(model, [row])) if (gap.weeks >= 3) gaps.push({ row, gap });
const kinds = gaps.filter(x => S.candidates(eng, false).includes(eng.crop(x.row.cropId))).map(x => ({ ...x, cool: S.coolSummer(eng, eng.crop(x.row.cropId), x.gap.start, x.gap.end) }));
const asked = [...kinds.filter(x => !x.cool).slice(0, 6), ...kinds.filter(x => x.cool).slice(0, 3)].map(x => ({ ...x, got: fill(eng, model, x.row, x.gap) }));
const own = asked.filter(x => !x.cool), summer = asked.filter(x => x.cool), offers = asked.flatMap(x => x.got.list.map(o => ({ ...x, o })));
const tell = x => [x.row.name, E.d2s(x.gap.start), x.got.list.map(o => [o.crop.name, o.garden.name, o.bed.bed, o.ft, o.p.date, +o.units.toFixed(1), Math.round(o.worth)])];
if (process.env.VERBOSE) for (const x of asked) console.log(JSON.stringify(tell(x)));

check('the farm has gaps of both kinds to ask about, and offers for them', own.length >= 2 && summer.length >= 2 && offers.length >= 8, [own.length, summer.length, offers.length]);
check('a crop in its season is offered itself', own.every(x => !x.got.others && x.got.list.every(o => o.crop.id === x.row.cropId)) && own.some(x => x.got.list.length), own.map(tell));
check('the summer gap of a cool-season crop is offered other crops, none of them a cool-season crop', summer.every(x => x.got.others && x.got.list.every(o => o.crop.id !== x.row.cropId && eng.fieldSeasonFor(o.crop) !== 'cool')) && summer.some(x => x.got.list.length), summer.map(tell));
const anyway = summer.slice(0, 2).map(x => ({ ...x, got: fill(eng, model, x.row, x.gap, { anyway: true }) }));
check('asked “anyway”, the cool-season crop itself is offered', anyway.every(x => !x.got.others && x.got.list.every(o => o.crop.id === x.row.cropId)) && anyway.some(x => x.got.list.length), anyway.map(tell));
check('two suggestions at most, never on the same bed', asked.concat(anyway).every(x => x.got.list.length <= 2 && new Set(x.got.list.map(o => o.bed.id)).size === x.got.list.length) && asked.some(x => x.got.list.length === 2), asked.map(tell));

// each offer put into the plan: the guard rails take it, and the Forecast gives what the card says
const put = offers.concat(anyway.flatMap(x => x.got.list.map(o => ({ ...x, o })))).map(x => {
  const p = { ...x.o.p, id: 'offer' }, after = E.create({ ...eng.plan, plantings: [...eng.plan.plantings, p] }, Lib), r = after.calc(p), key = x.o.row.key;
  const sum = (m, f) => m.rows.filter(q => q.key === key).reduce((n, q) => n + f(q), 0), m = F.build(after, { year, use: 'commercial' });
  return { ...x, r, after, m, clash: Rails.refusal(eng, after, [p.id]) || after.conflicts(p, r).length || after.overflow(p, r) || S.seasonTrouble(after, p, r), units: sum(m, q => q.total) - sum(model, q => q.total), worth: sum(m, q => q.worth) - sum(model, q => q.worth) };
});
check('each goes on a bed that is open then, from a sowing day not yet gone, in its season', put.every(x => !x.clash && E.d2s(x.r.sow || x.r.field) >= today), put.filter(x => x.clash).map(x => [x.o.crop.name, x.o.bed.id, x.o.p.date, x.clash]));
check('what it gives and its dollars are what the Forecast gains with it in the plan', put.every(x => near(x.units, x.o.units) && near(x.worth, x.o.worth)), put.filter(x => !near(x.units, x.o.units) || !near(x.worth, x.o.worth)).map(x => [x.o.crop.name, x.units, x.o.units, x.worth, x.o.worth]));
check('its weeks are the weeks the Forecast gains, and some of them are weeks of the gap', put.every(x => x.o.here > 0 && x.o.weeks.every(w => { const q = x.m.rows.find(z => z.key === x.o.row.key), was = model.rows.find(z => z.key === x.o.row.key); return near(F.sum(q.days, w.i0, w.i1) - F.sum(was.days, w.i0, w.i1), w.n); })), null);

// the size: enough for the crop's usual week, and half a foot less would not be; the whole bed only where the bed gives no more than that
const sizes = put.map(x => {
  const usual = F.sendShown(S.usualWeek(S.weeksOf(model, x.o.row)), x.o.unit), whole = x.o.opening.length, full = eng.yieldOf({ ...x.o.p, ft: undefined, startFt: undefined }), week = full.units * 7 / Math.max(7, x.r.harvestDays);
  return { name: x.o.crop.name, usual, ft: x.o.ft, whole, week, gives: x.o.week, short: x.o.short };
});
check('a planting is sized to the crop’s usual week, not to the bed: shorter than the bed wherever the bed would give more', sizes.every(s => (s.short ? s.ft < s.whole && s.gives >= s.usual - 1 && s.gives <= s.usual * 1.35 + 1 : near(s.ft, s.whole))) && sizes.every(s => s.short || s.week <= s.usual * 1.1 + 1) && sizes.some(s => s.short) && sizes.some(s => !s.short), sizes);

// Successions, filled in from the offer, plants the same
const runs = put.map(x => { const f = x.o.focus, run = S.planRun(eng, { cropId: f.cropId, varietyId: f.varietyId, thing: f.thing || undefined, by: 'amount', want: f.want, margin: 0, datesFor: 'picking', from: f.from, to: f.to, reach: 'spacing', wholeBeds: true, gardenIds: [eng.bedOf(f.bedId).gardenId], bedIds: [f.bedId], today });
  const sized = f.short ? S.sizeBedOptions(eng, { bedId: f.bedId, cropId: f.cropId, varietyId: f.varietyId, thing: f.thing || undefined, date: run.sowings[0].p.date, from: E.d2s(run.weeks[0].from), to: E.d2s(run.weeks.at(-1).to), want: f.want, margin: 20, targetMode: 'additional' }).options[0].p : run.sowings[0].p;
  return { n: run.sowings.length, bed: sized.bedId === x.o.bed.id, date: sized.date === x.o.p.date, ft: (sized.ft || 0) === (x.o.p.ft || 0) }; });
check('Successions filled in from it plants one planting: the same bed, day and length', runs.every(r => r.n === 1 && r.bed && r.date && r.ft), runs);

// a place with no yield of its own
const field = listed(['field']), fm = F.build(field, { year, use: 'commercial' }), only = gaps.map(x => fm.rows.find(r => r.key === x.row.key)).filter(Boolean);
const outside = [...new Set(only)].slice(0, 5).flatMap(row => F.gaps(fm, [row]).filter(g => g.weeks >= 3).slice(0, 1).flatMap(gap => [fill(field, fm, row, gap), fill(field, fm, row, gap, { anyway: true })])).flatMap(g => g.list);
const covered = offers.filter(x => eng.envOf(x.o.bed) !== 'field').length;
check('a crop with no yield of its own for houses and tunnels is not offered there, though it was with one', covered > 0 && outside.length > 0 && outside.every(o => field.envOf(o.bed) === 'field'), [covered, outside.map(o => [o.crop.name, o.garden.name])]);
const none = listed([]), nm = F.build(none, { year, use: 'commercial' }), bare = own.slice(0, 3).map(x => fill(none, nm, nm.rows.find(r => r.key === x.row.key), x.gap));
check('with no yield of its own anywhere nothing is offered, and it says that is why', bare.every(g => !g.list.length) && bare.some((g, i) => own[i].got.list.length && g.unset), bare.map(g => g.unset));
const shut = fill(eng, model, own[0].row, own[0].gap, { openings: [] });
check('with no open bed nothing is offered, and no yield is blamed', !shut.list.length && !shut.unset);
check('nothing in the plan is changed by asking', JSON.stringify(eng.plan) === plan0);
state.finished = true;
process.exitCode = failed.length ? 1 : 0;
