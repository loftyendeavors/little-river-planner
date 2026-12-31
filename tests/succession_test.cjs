'use strict';
// Planning ahead: openings in the ground with the crops that fit them. (A series of successions went with 0.84: a run of
// successions, LRFSuccession.planRun, is held by run_test.cjs, the random runs and the frost among it.)
// The rule under test throughout: nothing these propose may land on ground that is held, or outside the season. A frost date
// is not the season's edge (#100): what the frost touches is proposed, and carries the engine's own frost note.
// usage: node succession_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2);
const E = require(path.join(appDir, 'js/engine.js')), Lib = require(path.join(appDir, 'js/library.js')), IO = require(path.join(appDir, 'js/planio.js')), Rails = require(path.join(appDir, 'js/rails.js')),
  S = require(path.join(appDir, 'js/succession.js')), F = require(path.join(appDir, 'js/forecast.js'));
const results = [], fail = [];
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined && (!ok || process.env.VERBOSE) ? ' ' + JSON.stringify(detail).slice(0, 800) : ''}`); if (!ok) fail.push(name); };
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, eng = E.create(core, Lib), year = +core.settings.year;
const near = (a, b) => Math.abs(a - b) < 1e-6, sum = (list, f) => list.reduce((n, x) => n + f(x), 0), iso = E.d2s;
let seed = 20261111; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 8) / 16777216; }, pick = list => list[Math.floor(rnd() * list.length)];
/** Add plantings to the plan and ask the guard rails and the season about every one of them. */
function verdict(base, added) {
  const plan = { ...base.plan, plantings: [...base.plan.plantings, ...added] }, after = E.create(plan, Lib);
  const refused = added.length ? Rails.refusal(base, after, added.map(p => p.id)) : null;
  const clashes = added.filter(p => { const r = after.calc(p); return !r || after.conflicts(p, r).length || after.overflow(p, r); });
  // the season, asked of the engine directly rather than of the module under test: a field day the last spring frost alone sets is the frost's
  const season = added.map(p => { const r = after.calc(p), early = after.fieldFrostOnly(p, r), w = after.warnings(p, r).find(x => ['field', 'closed', 'timing'].includes(x.k) && !(x.k === 'field' && x.t === early)), win = after.fieldPlantingWindow(r.b, r.field.getFullYear());
    return w ? w.t : win.from && r.field < win.from ? 'before the first field date' : win.to && r.field > win.to ? 'after the last field date' : null; }).filter(Boolean);
  // what a frost date does to each, by the engine: its frost warning, or that frost-only field day
  const frost = added.map(p => { const r = after.calc(p), w = after.warnings(p, r).find(x => x.k === 'frost'); return w ? w.t : after.fieldFrostOnly(p, r) || null; });
  return { ok: !refused && !clashes.length && !season.length, refused: refused && refused.kind, clashes: clashes.length, season: season.slice(0, 2), frost, after };
}
const crop = name => eng.crops().find(c => c.name === name) || eng.crops().find(c => new RegExp(name, 'i').test(c.name));
const gardenIds = c => S.gardensFor(eng, c).map(x => x.garden.id);

// ── openings ──
const open = S.openings(eng);
check('there are openings in this plan, each at least three weeks and eight feet', open.length > 20 && open.every(o => o.days >= 21 && o.length >= Math.min(8, o.cap) - 1e-6 && o.to >= o.from && E.dayDiff(o.to, o.from) + 1 === o.days), { n: open.length });
const crosses = (o, x) => x.rect && o.a0 < x.rect.a1 - 1e-6 && x.rect.a0 < o.a1 - 1e-6;
check('the ground of an opening is free on every day of it', open.every(o => !eng.holders(o.bed, o.from, o.to, null).some(x => crosses(o, x))));
check('an opening ends the day before the crop it comes before goes in', open.filter(o => o.before).length > 5 && open.filter(o => o.before).every(o => iso(E.addDays(o.to, 1)) === iso(eng.occupancyFrom(o.before.p, o.before.r))));
check('an opening that follows a crop starts once that crop and its turnover are done', open.filter(o => o.after).length > 5 && open.filter(o => o.after).every(o => eng.occupancyThrough(o.after.p, o.after.r) < o.from));
const fw = b => eng.fieldPlantingWindow(b, year);
check('open ground is not offered before the first field date, nor a house before it opens', open.every(o => { const w = fw(o.bed), g = eng.gWindow(o.garden, year); return (!w.from || o.from >= w.from) && (!g.open || o.from >= g.open) && (!g.close || o.to <= g.close); }));
const cold = S.unheatedStart(eng), heated = o => o.garden.type === 'greenhouse';
check('unheated ground is not offered before the plan’s own first planting in it; a heated house is', cold && open.filter(o => !heated(o)).every(o => o.from >= cold) && S.openings(eng, { unheatedFrom: null }).length >= open.length
  && S.openings(eng, { unheatedFrom: `${year}-03-01` }).filter(o => !heated(o)).every(o => o.from >= E.s2d(`${year}-03-01`)) && (open.filter(heated).length === 0 || open.filter(heated).some(o => o.from < cold)), { cold: cold && iso(cold), heatedOpen: open.filter(heated).length });
check('beds with nothing planned are left out unless asked for', open.every(o => o.planted) && S.openings(eng, { empty: true }).length >= open.length);
check('openings can be asked for one garden or one bed', S.openings(eng, { gardenIds: [open[0].garden.id] }).every(o => o.garden.id === open[0].garden.id) && S.openings(eng, { bedId: open[0].bed.id }).every(o => o.bed.id === open[0].bed.id) && S.openings(eng, { bedId: open[0].bed.id }).length >= 1);
check('a longer minimum leaves fewer openings', S.openings(eng, { minDays: 60 }).length < open.length && S.openings(eng, { minDays: 60 }).every(o => o.days >= 60));

// what fits
const model = F.build(eng), covered = (id, from, to) => { const rows = model.rows.filter(r => r.cropId === id); if (!rows.length) return 0; let n = 0, d = 0; for (let i = model.index(from); i <= model.index(to); i++) { d++; if (i >= 0 && i < model.days && rows.some(r => r.days[i] > 1e-9)) n++; } return d ? n / d : 0; };
let fitCount = 0, withFits = 0, badFits = [], lateChecked = 0, frostFits = 0, badOrder = [];
for (const o of open) {
  const list = S.fits(eng, o, { covered });
  if (list.length) withFits++;
  // a crop the frost cuts comes after every crop that fits whole
  if (list.some((t, i) => i && list[i - 1].frost && !t.frost)) badOrder.push({ bed: o.bed.bed, list: list.map(t => [t.crop.name, !!t.frost]) });
  for (const t of list) {
    fitCount++;
    const p = { ...t.p, id: 'fit-' + fitCount }, v = verdict(eng, [p]);
    if (t.frost) frostFits++;
    if ((t.frost || null) !== v.frost[0]) { badFits.push({ bed: o.bed.bed, crop: t.crop.name, frost: [t.frost, v.frost[0]] }); continue; }
    const within = t.r.field >= o.from && eng.occupancyThrough(p, t.r) <= o.to && t.spare >= 0 && t.r.harvestDays > 0 && t.latest >= t.r.field;
    if (!v.ok || !within) { badFits.push({ bed: o.bed.bed, crop: t.crop.name, date: t.p.date, v: { refused: v.refused, clashes: v.clashes, season: v.season }, within }); continue; }
    if (iso(t.latest) !== t.p.date && (lateChecked < 150 || t.crop.frostTender)) { lateChecked++; const late = S.tryCrop(eng, o, t.crop, { date: iso(t.latest), id: 'late-' + fitCount }); if (!late.ok || late.frost || !verdict(eng, [late.p]).ok) badFits.push({ bed: o.bed.bed, crop: t.crop.name, latest: iso(t.latest), why: late.why }); }
  }
}
check('every crop offered for an opening can be planted there: in the ground it names, in season, done before the next crop', fitCount > 100 && withFits > 10 && !badFits.length, { fitCount, withFits, lateChecked, bad: badFits.slice(0, 4) });
check('crops the first frost cuts are offered, with the engine’s frost note, after every crop that fits whole; the last day offered is clear of the frost', frostFits >= 10 && !badOrder.length && !badFits.some(x => x.frost || x.latest), { frostFits, order: badOrder.slice(0, 2) });
// "where could it go": the openings a crop fits are those of an opening's own test, each with that test's frost note
const roomOf = crop('Basil') && S.room(eng, crop('Basil').id), roomBad = roomOf ? roomOf.openings.filter(x => { const t = S.tryCrop(eng, x.opening, crop('Basil')); return !t.ok || (t.frost || null) !== x.frost; }) : [null];
check('where a crop could go lists the openings its own test passes, those the frost cuts with the note', !!roomOf && roomOf.openings.filter(x => x.frost).length >= 2 && !roomBad.length, roomOf && { n: roomOf.openings.length, frost: roomOf.openings.filter(x => x.frost).length, bad: roomBad.length });
// the frost leaves nothing: not offered on the crop's own first day, allowed on a day asked for, and said outright
const zeroEnd = o => o.to;   // the ground is free for it: only the frost is short
const zero = (() => { for (const o of open) for (const c of S.candidates(eng, true)) { if (!S.suits(eng, c, o.bed)) continue; const t = S.tryCrop(eng, o, c); if (!t.ok && t.r && t.r.frostCut && !(t.r.harvestDays > 0)) { const fit = eng.fit(t.p); if (fit.ok && fit.through <= zeroEnd(o)) return { o, c, t }; } } return null; })();
const zeroAsked = zero && S.tryCrop(eng, zero.o, zero.c, { date: zero.t.p.date, id: 'zero-asked' }), zeroV = zeroAsked && verdict(eng, [zeroAsked.p]);
check('a crop the frost leaves nothing to pick is not offered, and on a day typed for it is allowed, saying nothing is picked', !!zero && !S.fits(eng, zero.o, { covered }).some(t => t.crop.id === zero.c.id) && zero.t.why === zeroV.frost[0]
  && zeroAsked.ok && /nothing is picked/.test(zeroAsked.frost) && zeroAsked.frost === zeroV.frost[0] && zeroV.ok, zero ? { crop: zero.c.name, why: zero.t.why, asked: zeroAsked.ok, askedWhy: zeroAsked.why, frost: zeroAsked.frost } : 'no subject');
// a day typed before the last spring frost: allowed with its note; a day before the crop's own field date still stops
// (on this farm warm-season planting starts after the last frost, so the same plan is read with a last frost two weeks past that start)
const fw0 = eng.firstFieldDate(eng.crops().find(c => c.frostTender && eng.fieldSeasonFor(c) === 'warm') || {}, open.find(o => o.garden.type === 'field').bed, year), late2 = fw0 && E.d2s(E.addDays(fw0, 14)).slice(5);
const engS = late2 ? E.create({ ...core, settings: { ...core.settings, frostLast: late2 } }, Lib) : eng, openS = S.openings(engS, { empty: true });
const spring = (() => { for (const o of openS) for (const c of S.candidates(engS, false)) { if (!c.frostTender || !S.suits(engS, c, o.bed)) continue; const first = engS.firstFieldDate(c, o.bed, year), bare = engS.firstFieldDate(c, o.bed, year, {}, false); const d = bare && bare > o.from ? bare : o.from; if (first && first > d && d <= o.to) { const t = S.tryCrop(engS, o, c, { date: iso(d), id: 'spring' }); if (t.r && t.spare >= 0 && t.r.harvestDays > 0) return { o, c, t }; } } return null; })();
const springV = spring && verdict(engS, [spring.t.p]);
check('a frost-tender crop on a day typed before the last-frost planning date is allowed, with the engine’s frost note', !!spring && spring.t.ok && !!spring.t.frost && spring.t.frost === springV.frost[0] && springV.ok, spring ? { crop: spring.c.name, at: spring.t.p.date, ok: spring.t.ok, why: spring.t.why, frost: spring.t.frost } : { frostLast: late2 });
const cool = (() => { for (const o of open) for (const c of S.candidates(eng, false)) { if (!S.suits(eng, c, o.bed) || o.garden.type !== 'field') continue; const bare = eng.firstFieldDate(c, o.bed, year, {}, false); if (bare && bare > o.from) { const t = S.tryCrop(eng, o, c, { date: iso(o.from), id: 'cold' }); if (t.r) return { o, c, t }; } } return null; })();
check('a day typed before the crop’s own field date, the frost aside, still stops it, in the engine’s words', !!cool && !cool.t.ok && /field planting starts/.test(cool.t.why), cool ? { crop: cool.c.name, why: cool.t.why } : 'no subject');
const some = open.map(o => ({ o, list: S.fits(eng, o, { covered }) })).find(x => x.list.length >= 3);
check('crops the plan is not already picking then come first, and one that follows its own family comes last', some && some.list.every((t, i, all) => i === 0 || (all[i - 1].rotation ? 1 : 0) <= (t.rotation ? 1 : 0)), some && some.list.map(t => [t.crop.name, t.rotation, t.covered]));
const cand = S.candidates(eng, true), allCand = S.candidates(eng, false);
check('microgreens, perennials, cover crops and bulbs are not offered for an opening', allCand.length >= cand.length && allCand.every(c => !c.micro && !eng.isPerennial(c) && !eng.isCoverCrop(c) && c.material !== 'bulb'));
// what fits, asked with today: nothing whose trays were to be sown before today. The days asked are those on which the plan's own openings held some
const dated = [`${year}-04-15`, `${year}-08-15`].map(day => {
  const was = [], now = [], on = E.s2d(day);
  for (const o of open) { if (o.from < on) continue; for (const t of S.fits(eng, o)) was.push([o, t]); for (const t of S.fits(eng, o, { today: day })) now.push([o, t]); }
  const at = new Map(was.map(([o, t]) => [o.id + t.crop.id, t])), start = t => t.r.sow || t.r.field;
  return { day, on, was, now, at, late: was.filter(([, t]) => start(t) < on), past: now.filter(([, t]) => start(t) < on), moved: now.filter(([o, t]) => t.p.date !== at.get(o.id + t.crop.id)?.p.date) };
});
check('asked with today, no crop is offered for a day its trays were to be sown before today', dated.some(d => d.late.length > 5) && dated.every(d => !d.past.length), dated.map(d => [d.day, d.was.length, d.late.length, d.past.length]));
check('one that can still be sown keeps its day; one that can’t goes to the first day it can, sown today, in season and picked, or is left out', dated.some(d => d.moved.length) && dated.every(d => d.was.length - d.now.length <= d.late.length
  && d.moved.every(([o, t]) => iso(t.r.sow) === d.day && t.r.harvestDays > 0 && d.at.has(o.id + t.crop.id) && E.s2d(d.at.get(o.id + t.crop.id).p.date) < t.r.field && t.r.field <= o.to && verdict(eng, [{ ...t.p, id: 'sown-now' }]).ok)), dated.map(d => [d.day, d.moved.length, d.was.length - d.now.length]));
const gone = open.filter(o => o.to < E.s2d(`${year}-08-15`)), same = o => JSON.stringify(S.fits(eng, o).map(t => [t.crop.id, t.p.date])) === JSON.stringify(S.fits(eng, o, { today: `${year}-08-15` }).map(t => [t.crop.id, t.p.date]));
check('an opening that has wholly gone by keeps its crops on its own days, to write down what was done there', gone.some(o => S.fits(eng, o).length) && gone.every(same), gone.length);
const [raisedIn, raised] = dated.flatMap(d => d.late)[0] || [], dueOn = raised && raised.r.sow, byHand = raised && S.tryCrop(eng, raisedIn, raised.crop, { date: raised.p.date });
check('seed due before today is said until the plants are out; a day asked for by hand is still taken', !!raised && byHand.ok && byHand.p.date === raised.p.date && iso(S.seedGone(raised.r, iso(E.addDays(dueOn, 1)))) === iso(dueOn) && iso(S.seedGone(raised.r, iso(raised.r.field))) === iso(dueOn)
  && S.seedGone(raised.r, iso(dueOn)) === null && S.seedGone(raised.r, iso(E.addDays(raised.r.field, 1))) === null && S.seedGone({ sow: null, field: raised.r.field }, iso(raised.r.field)) === null, raised && [raised.crop.name, iso(dueOn), iso(raised.r.field)]);
// a crop too long for the opening is refused, in words
const short = open.find(o => o.before && o.days < 45), long = allCand.slice().sort((x, y) => y.dtm - x.dtm)[0];
const refusal = short && S.tryCrop(eng, short, long);
check('a crop that needs longer than the opening is turned down, and told why', short && refusal && !refusal.ok && typeof refusal.why === 'string' && refusal.why.length > 10, refusal && refusal.why);
// asked for a day and a length
const roomy = open.map(o => ({ o, t: S.fits(eng, o, { covered })[0] })).find(x => x.t && x.t.spare >= 5 && x.o.length >= 20);
if (roomy) {
  const later = S.tryCrop(eng, roomy.o, roomy.t.crop, { date: iso(E.addDays(roomy.t.r.field, 3)), ft: 12, id: 'asked' });
  check('a chosen day and a chosen length are kept, inside the opening', later.ok && later.p.date === iso(E.addDays(roomy.t.r.field, 3)) && later.p.ft === 12 && near(later.r.physicalLength, 12) && verdict(eng, [later.p]).ok && S.tryCrop(eng, roomy.o, roomy.t.crop, { date: iso(E.addDays(roomy.o.from, -3)) }).ok === false, later.why);
} else check('there is an opening with room to choose a day', false);

// the benches
const room = S.benchRoom(eng);
check('bench room is what the benches hold less the fullest day of each week', room.cap === eng.heatedTraySpaces() && room.weeks.length >= 52 && room.weeks.every(w => w.free >= 0 && near(w.free, Math.max(0, room.cap - w.most))) && room.least && room.weeks.every(w => w.free >= room.least.free));

// ── Back to back (#148): a set of beds, each planted again the day it clears (planRun with reach 'refill') ──
// The subject is found on the plan: a crop the plan grows, a field garden of three beds or more with nothing planted in it all year,
// and a stretch in which every bed of it is planted twice at least. The cases of another crop holding a bed are made on a copy in memory.
const b2b = (() => {
  for (const c of S.candidates(eng, true)) for (const g of S.gardensFor(eng, c)) {
    if (g.kind !== 'bed' || g.garden.type !== 'field' || g.spaces < 3 || g.planted || (eng.plan.beds || []).some(b => b.gardenId === g.garden.id && eng.plantingsIn(b.id).length)) continue;
    const input = { id: 'run-b2b', cropId: c.id, by: 'beds', reach: 'refill', beds: g.spaces, datesFor: 'planting', from: `${year}-04-20`, to: `${year}-09-10`, gardenIds: [g.garden.id], then: [] };
    const r = S.planRun(eng, input);
    if (!r.error && r.started.beds === g.spaces && r.lanes.every(l => l.sowings.length >= 2) && r.hold.days < 100) return { c, g, input, r };
  }
  return null;
})();
check('back to back: the plan has a crop and an empty field garden where every bed is planted twice or more', !!b2b);
if (b2b) {
  const { input, r } = b2b, from = E.s2d(input.from), to = E.s2d(input.to);
  const chained = res => res.lanes.every(l => l.sowings.every((x, i) => i === 0 || iso(x.plant) === iso(E.addDays(l.sowings[i - 1].through, 1 + (x.waited ? x.waited.days : 0)))) && l.sowings.every((x, i) => x.cycle === i + 1));
  check('back to back: each bed is planted again the day after its last planting of the run stops holding it, turnover included', chained(r) && r.sowings.every(x => !x.waited && iso(x.through) === iso(eng.occupancyThrough(x.p, x.r))), r.lanes.map(l => l.sowings.map(x => [iso(x.plant), iso(x.through)])));
  const v = verdict(eng, r.sowings.map(x => x.p)), kept = E.create({ ...eng.plan, plantings: [...eng.plan.plantings, ...r.sowings.map(x => x.p)] }, Lib);
  const moved = eng.plan.plantings.filter(p => { const a = eng.calc(p), b = kept.calc(p); return !!a !== !!b || (a && (iso(a.field) !== iso(b.field) || iso(a.first) !== iso(b.first) || iso(a.last) !== iso(b.last) || iso(eng.occupancyThrough(p, a)) !== iso(kept.occupancyThrough(p, b)))); });
  check('back to back: no two plantings share ground, the guard rails and the season take every one, and nothing already in the plan moves', v.ok && !moved.length && eng.plan.plantings.every(p => !p.run || p.run.id !== 'run-b2b'), { ok: v.ok, refused: v.refused, clashes: v.clashes, moved: moved.length });
  check('back to back: spread evenly, the first plantings are the hold of a bed divided by the beds, rounded up, and the record keeps no spacing of its own', r.even && r.every === Math.max(1, Math.ceil(r.hold.days / input.beds)) && r.spread === r.every && !('every' in r.run) && r.run.reach === 'refill' && r.run.beds === input.beds
    && r.hold.days === r.hold.grow + r.hold.pick + r.hold.turn && r.lanes.map(l => l.sowings[0]).every(x => E.dayDiff(x.plant, from) % r.every === 0) && new Set(r.lanes.map(l => iso(l.sowings[0].plant))).size === input.beds, { every: r.every, hold: r.hold, run: r.run });
  // the rounding seen where it matters: fewer beds, the hold not a whole number of times each
  const fewer = [2, 3, 4, 5].filter(n => n < input.beds).map(n => ({ n, x: S.planRun(eng, { ...input, beds: n }) }));
  check('back to back: spread evenly rounds up where the hold does not divide by the beds', fewer.some(f => f.x.hold && f.x.hold.days % f.n) && fewer.every(f => !f.x.error && f.x.every === Math.ceil(f.x.hold.days / f.n)), fewer.map(f => [f.n, f.x.error || f.x.every, f.x.hold && f.x.hold.days]));
  const own = S.planRun(eng, { ...input, every: r.every + 3 });
  check('back to back: a spacing of the grower’s own is kept in the record and used for the first plantings', !own.error && !own.even && own.run.every === r.every + 3 && own.lanes.map(l => l.sowings[0]).every(x => E.dayDiff(x.plant, from) % (r.every + 3) === 0), own.error || own.run);
  const order = r.sowings.every((x, i) => x.n === i + 1 && x.p.run.n === x.n && x.p.run.gap === r.every && x.p.run.id === 'run-b2b' && (i === 0 || r.sowings[i - 1].plant <= x.plant));
  check('back to back: the plantings are numbered in order of planting day, each carrying the run and its spacing', order);
  // the record keeps the last number laid (the run's own view says a planting taken out after the last one kept); days apart keeps none
  const { beds: _beds, ...noBeds } = input, apart = S.planRun(eng, { ...noBeds, id: 'run-apart', reach: 'spacing', every: 14 }), counted = [r, ...fewer.map(f => f.x), own];
  check('back to back: the record keeps the last number the run laid; a run by days apart keeps neither that nor a number of beds', counted.every(x => !x.error && x.sowings.length >= 2 && x.run.placedSlots === x.sowings.length && x.run.placedSlots === x.sowings[x.sowings.length - 1].n)
    && !apart.error && apart.sowings.length >= 2 && !('placedSlots' in apart.run) && !('beds' in apart.run), [counted.map(x => x.error || [x.run.placedSlots, x.sowings.length]), apart.error || apart.run]);
  check('back to back: the chain ends at the last date: nothing is planted after it, and each bed stops where its next planting would be past it', r.sowings.every(x => x.plant <= to) && r.stops.length === input.beds && r.lanes.every(l => l.stop && l.stop.end && E.addDays(l.sowings[l.sowings.length - 1].through, 1) > to), r.stops.map(x => x.why));
  // another crop in the second bed, a few days after its first planting clears: the bed waits for it and says so
  const lane = r.lanes[1], gapFrom = E.addDays(lane.sowings[0].through, 4), other = S.candidates(eng, true).map(c => ({ c, p: { id: 'b2b-other', bedId: lane.bed.id, cropId: c.id, date: iso(gapFrom) } }))
    .map(x => ({ ...x, f: eng.fit(x.p) })).find(x => x.f.ok && x.f.through !== Infinity && x.c.id !== b2b.c.id && E.addDays(x.f.through, 1) < E.s2d(b2b.input.to));
  check('back to back: the made-up case has a short crop that fits the second bed between two of its plantings', !!other);
  if (other) {
    const busy = E.create({ ...eng.plan, plantings: [...eng.plan.plantings, other.p] }, Lib), name = other.c.name.toLowerCase();
    const w = S.planRun(busy, input), l2 = w.lanes && w.lanes.find(l => l.bed.id === lane.bed.id), second = l2 && l2.sowings[1];
    check('back to back: a bed another crop holds when it clears waits for it, the first day it is clear, and says how long and for what', !w.error && second && iso(second.plant) === iso(E.addDays(other.f.through, 1)) && second.waited && second.waited.days === E.dayDiff(second.plant, E.addDays(lane.sowings[0].through, 1)) && second.waited.what === name && chained(w) && verdict(busy, w.sowings.map(x => x.p)).ok,
      second ? { plant: iso(second.plant), other: [iso(other.f.from), iso(other.f.through)], waited: second.waited } : { error: w.error, lane: l2 && l2.sowings.map(x => iso(x.plant)), stop: l2 && l2.stop, other: [other.c.name, iso(other.f.from), iso(other.f.through)] });
    const early = S.planRun(busy, { ...input, to: iso(E.addDays(other.f.through, -1)) }), l3 = early.lanes && early.lanes.find(l => l.bed.id === lane.bed.id);
    check('back to back: where what holds a bed does not clear by the last date, the bed stops, naming the crop and its day', !early.error && l3 && l3.sowings.length === 1 && l3.stop && !l3.stop.end && l3.stop.why === `Stops for ${name}, ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][other.f.from.getMonth()]} ${other.f.from.getDate()}`, l3 && l3.stop);
  }
  // fewer beds than asked had room: said once, never a line a date
  const many = S.planRun(eng, { ...input, beds: input.beds + 2 });
  check('back to back: fewer beds started than asked is said in one entry, with the beds that were started', !many.error && many.started.beds === input.beds && many.unplaced.length === 1 && many.unplaced[0].started === input.beds && many.unplaced[0].asked === input.beds + 2 && Array.isArray(many.unplaced[0].room), many.error || many.unplaced);
  // dates for planting: the weeks take in every picking of the run's own plantings, so they add up to what it gives (to half a percent)
  const oneBed = S.planRun(eng, { ...input, beds: 1, to: input.from }), adds = x => !x.error && Math.abs(x.weeks.reduce((n, w) => n + w.run, 0) - x.totals.units) <= 0.005 * x.totals.units;
  check('back to back, dates for planting: the weeks run through the last picking, and what they give adds up to the plantings’ own', adds(r) && adds(oneBed) && oneBed.weeks.length >= 2,
    [r, oneBed].map(x => x.error || [x.weeks.length, x.weeks.reduce((n, w) => n + w.run, 0), x.totals.units]));
  // the frost-tender crops of the plan in the same garden, into the fall: what the frost does to a run laid back to back
  const tender = S.candidates(eng, true).filter(c => c.frostTender).map(c => ({ c,
    pick: S.planRun(eng, { ...input, id: 'run-b2b-fall', cropId: c.id, beds: 3, datesFor: 'picking', from: `${year}-09-01`, to: `${year}-10-01` }),
    plant: S.planRun(eng, { ...input, id: 'run-b2b-fall', cropId: c.id, beds: 1, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-10-15` }) }));
  const read = tender.filter(t => !t.pick.error && t.pick.sowings.length && t.pick.sowings[0].bed.id === t.pick.lanes[0].bed.id);
  check('back to back, dates for picking: a bed is held for the days of the planting proposed, dated back from its picking day, and spread evenly is worked from those', read.some(t => t.pick.sowings.some(x => x.frost)) && read.every(t => { const x = t.pick.sowings[0]; return t.pick.hold.days === E.dayDiff(x.through, x.plant) + 1 && t.pick.every === Math.max(1, Math.ceil(t.pick.hold.days / 3)); }),
    read.map(t => [t.c.id, t.pick.hold.days, t.pick.every, iso(t.pick.sowings[0].plant), E.dayDiff(t.pick.sowings[0].through, t.pick.sowings[0].plant) + 1]));
  // the totals' count of plantings the frost touches: those the run marks, in a run the frost touches and in one it does not
  const laidRuns = [r, ...tender.flatMap(t => [t.pick, t.plant])].filter(x => !x.error && x.sowings.length), marked = x => x.sowings.filter(s => s.frost).length;
  check('back to back: the totals count the plantings the frost touches, those marked and no others', laidRuns.every(x => x.totals.frost === marked(x)) && laidRuns.some(x => marked(x) > 0) && laidRuns.some(x => marked(x) < x.sowings.length),
    laidRuns.map(x => [x.totals.frost, marked(x), x.sowings.length]).slice(0, 8));
  // fewer beds than asked: for want of dates (every date of the window took a bed and the window ran out), or for want of room
  const ranOut = tender.find(t => !t.pick.error && t.pick.started.beds < 3 && t.pick.started.passed === 0), few = S.planRun(eng, { ...input, beds: input.beds + 2 });
  check('back to back: fewer beds for want of dates is told from fewer beds for want of room, and only want of room offers another garden', !!ranOut && ranOut.pick.started.ranOut && ranOut.pick.unplaced.length === 1 && !ranOut.pick.unplaced[0].room.length
    && ranOut.pick.started.dates === Math.floor(E.dayDiff(E.s2d(`${year}-10-01`), E.s2d(`${year}-09-01`)) / ranOut.pick.every) + 1 && ranOut.pick.started.next > E.s2d(`${year}-10-01`)
    && few.started.passed > 0 && !few.started.ranOut && few.unplaced[0].passed === few.started.passed && few.unplaced[0].room.length > 0,
    { ranOut: ranOut && ranOut.pick.started, few: few.started });
  const nextCases = new Map();
  for (const { c } of tender) for (const end of ['09-15', '10-01', '10-15']) {
    const request = { ...input, cropId: c.id, beds: 3, datesFor: 'picking', from: `${year}-09-01`, to: `${year}-${end}` };
    const draft = S.planRun(eng, request);
    if (!draft.started?.ranOut) continue;
    const next = draft.started.next, extended = S.planRun(eng, { ...request, to: iso(next) });
    const sowing = extended.sowings?.find(x => x.cycle === 1 && +x.target === +next);
    if (sowing) {
      const outcome = sowing.r.harvestDays > 0 ? 'harvest' : sowing.r.frostCut ? 'frost' : 'none';
      nextCases.set(outcome, [...(nextCases.get(outcome) || []), draft.started.nextHarvest]);
    }
  }
  check('back to back: extending through the next target confirms the harvest and frost advice',
    nextCases.has('harvest') && nextCases.has('frost') && [...nextCases].every(([outcome, advice]) => advice.every(x => x === outcome)),
    [...nextCases]);
  const cut = tender.filter(t => !t.plant.error);
  check('back to back: a replanting the frost would leave nothing to pick is not placed; the bed stops, saying the frost’s day', cut.every(t => t.plant.sowings.every(x => x.cycle === 1 || x.r.harvestDays > 0)) && cut.some(t => t.plant.stops.some(x => /^Stops: frost [A-Z][a-z]{2} \d{1,2}, before a first picking$/.test(x.why))),
    cut.map(t => [t.c.id, t.plant.sowings.map(x => [x.cycle, x.r.harvestDays]), t.plant.stops.map(x => x.why)]));
  // what the solver refuses
  const refusals = [S.planRun(eng, { ...input, by: 'amount', want: 10 }), S.planRun(eng, { ...input, beds: 0 }), S.planRun(eng, { ...input, beds: 2.5 }), S.planRun(eng, { ...input, reach: 'bogus' }), S.planRun(eng, { ...input, kind: 'tower' })];
  // dates for picking, to a day the open ground's season ends before: a bed whose next planting the season would refuse is one whose
  // next planting would be first picked after the last day asked anyway, and that is the reason kept, in every bed alike (the walk on #157)
  const lateTo = `${year}-10-31`, late = S.planRun(eng, { ...input, id: 'run-b2b-late', datesFor: 'picking', from: `${year}-06-15`, to: lateTo });
  const refused = late.error ? [] : late.lanes.filter(l => { const last = l.sowings[l.sowings.length - 1], next = E.addDays(last.through, 1);
    return next <= E.s2d(lateTo) && !S.planRun(eng, { cropId: input.cropId, by: 'beds', every: 1, datesFor: 'planting', from: iso(next), to: iso(next), bedIds: [l.bed.id] }).sowings.length; });
  check('back to back, dates for picking: a bed whose next planting the season would refuse, and which would be first picked after the last day asked, ends for the last day and not for the season',
    !late.error && refused.length >= 1 && late.stops.length === input.beds && late.stops.every(x => x.end && /after the last/.test(x.why)), late.error || { refused: refused.length, stops: late.stops.map(x => [x.end || false, x.why]) });
  check('back to back: an amount a week, a count of beds that is not whole, an unknown way of laying and a tower are each refused in a sentence', refusals.every(x => typeof x.error === 'string' && /\.$/.test(x.error) && !x.sowings), refusals.map(x => x.error));
}
// a spacing run gives what it gave before this build, figure for figure (the scripts of the build before, when given)
const oldDir = process.argv[4];
if (oldDir && fs.existsSync(path.join(oldDir, 'succession.js'))) {
  const OE = require(path.join(oldDir, 'engine.js')), OS = require(path.join(oldDir, 'succession.js')), OL = require(path.join(oldDir, 'library.js')), oeng = OE.create(core, OL);
  const brief = res => res.error ? { error: res.error } : { run: res.run, every: res.every, sowings: res.sowings.map(x => [x.n, x.bed.id, iso(x.sow), iso(x.plant), iso(x.firstPick), iso(x.lastPick), x.units, x.frost, x.p.run]), unplaced: res.unplaced.map(u => [u.n, iso(u.target), u.why, (u.room || []).map(g => [g.garden.id, g.beds])]),
    weeks: res.weeks.map(w => [w.key, w.days, w.have, w.run, w.wanted, w.short]), totals: res.totals, overshoot: res.overshoot && [res.overshoot.days, iso(res.overshoot.lastPick)] };
  const asked = [];
  for (const c of S.candidates(eng, true).slice(0, 12)) for (const g of S.gardensFor(eng, c).filter(x => x.kind === 'bed').slice(0, 2)) {
    asked.push({ id: 'run-same', cropId: c.id, by: 'beds', every: 10, datesFor: 'planting', from: `${year}-05-01`, to: `${year}-08-01`, gardenIds: [g.garden.id], then: [] });
    if (!(eng.harvestFor(c.id).open || {}).yield) asked.push({ id: 'run-same', cropId: c.id, by: 'amount', want: 20, datesFor: 'picking', from: `${year}-07-01`, to: `${year}-08-15`, gardenIds: [g.garden.id], then: [] });
  }
  const differ = asked.filter(a => JSON.stringify(brief(S.planRun(eng, a))) !== JSON.stringify(brief(OS.planRun(oeng, a))));
  check('a run by days apart or by a weekly amount gives what it gave before this build, figure for figure', asked.length >= 12 && !differ.length, { asked: asked.length, differ: differ.slice(0, 3) });
}

// ── tunnel g.open, partial-bed openings behind later plantings, and fractional tryCrop rounding (#424) ──
{
  const tunnel = (core.gardens || []).find(g => g.type === 'tunnel' && g.active !== false);
  const tBed = tunnel && (core.beds || []).find(b => b.gardenId === tunnel.id && eng.isSoilBed(b) && b.active !== false);
  if (tunnel && tBed && cold && cold > E.s2d(`${year}-02-15`)) {
    const pOpen = { ...core, gardens: core.gardens.map(g => (g.id === tunnel.id ? { ...g, open: '02-15' } : g)) };
    const eOpen = E.create(pOpen, Lib);
    const opsOpen = S.openings(eOpen, { bedId: tBed.id, empty: true });
    const opsExplicit = S.openings(eOpen, { bedId: tBed.id, empty: true, unheatedFrom: `${year}-03-01` });
    const pShut = { ...core, gardens: core.gardens.map(g => (g.id === tunnel.id ? { ...g, open: '' } : g)) };
    const opsShut = S.openings(E.create(pShut, Lib), { bedId: tBed.id, empty: true });
    check('openings: an unheated tunnel with an explicit opening day opens on that day while explicit unheatedFrom and missing g.open still honor cold',
      opsOpen.length >= 1 && iso(opsOpen[0].from) === `${year}-02-15`
      && opsExplicit.length >= 1 && iso(opsExplicit[0].from) === `${year}-03-01`
      && opsShut.length >= 1 && opsShut[0].from >= cold,
      { open: opsOpen[0] && iso(opsOpen[0].from), explicit: opsExplicit[0] && iso(opsExplicit[0].from), shut: opsShut[0] && iso(opsShut[0].from), cold: iso(cold) });
  } else {
    check('openings: the farm has an unheated tunnel to check g.open against cold', false, { tunnel: !!tunnel, cold: cold && iso(cold) });
  }

  const allIds = open.map(o => o.id);
  const shortBed = (core.beds || []).find(b => eng.isSoilBed(b) && b.active !== false && eng.capOf(b) >= 40 && !(eng.gardenOf(b) || {}).open);
  const fastCrop = S.candidates(eng, true).find(c => !c.frostTender && c.dtm <= 40 && S.suits(eng, c, shortBed));
  const synthetic = (() => {
    if (!shortBed || !fastCrop) return null;
    const L = eng.capOf(shortBed);
    const pl = { ...core, plantings: [{ id: 'lat-part', bedId: shortBed.id, cropId: fastCrop.id, date: `${year}-07-01`, startFt: 0, ft: Math.floor(L / 2) }] };
    const eS = E.create(pl, Lib);
    const ops = S.openings(eS, { bedId: shortBed.id, unheatedFrom: `${year}-04-15` });
    const pre = ops.find(o => o.whole && iso(o.from) === `${year}-04-15`);
    const rem = ops.find(o => Math.abs(o.a0 - Math.floor(L / 2)) < 1e-6 && iso(o.from) === `${year}-04-15` && o.days >= 120);
    const fitRem = rem ? S.fits(eS, rem)[0] : null;
    const vRem = fitRem ? verdict(eS, [{ ...fitRem.p, id: 'fit-rem' }]) : null;
    return { ops, pre, rem, fitRem, vRem, L };
  })();
  check('openings: a later partial-bed planting leaves the free remainder open all through with unique ids and valid fits',
    new Set(allIds).size === allIds.length
    && !!synthetic && !!synthetic.pre && !!synthetic.rem && synthetic.pre.id !== synthetic.rem.id && !!synthetic.fitRem && synthetic.vRem.ok,
    { dupes: allIds.length - new Set(allIds).size, synthetic: synthetic && { n: synthetic.ops.length, pre: !!synthetic.pre, rem: synthetic.rem && [synthetic.rem.a0, synthetic.rem.a1, synthetic.rem.days], v: synthetic.vRem && synthetic.vRem.ok } });

  const splitBed = (core.beds || []).find(b => eng.isSoilBed(b) && b.active !== false && eng.capOf(b) === 50);
  const c3 = fastCrop || S.candidates(eng, true).find(c => S.suits(eng, c, splitBed));
  const third = splitBed && c3 ? (() => {
    const pl = { ...core, plantings: [{ id: 'mid-3', bedId: splitBed.id, cropId: c3.id, date: `${year}-06-01`, startFt: 16.666666667, ft: 16.666666667 }] };
    const e3 = E.create(pl, Lib);
    const op = S.openings(e3, { bedId: splitBed.id }).find(o => Math.abs(o.a0) < 1e-6 && o.a1 < 20);
    const t3 = op ? S.tryCrop(e3, op, c3) : null;
    const v3 = t3 && t3.ok ? verdict(e3, [{ ...t3.p, id: 'try-3' }]) : null;
    return { op, t3, v3 };
  })() : null;
  check('tryCrop: partial-bed openings with repeating fractional lengths floor down and fit cleanly without colliding',
    !!third && !!third.op && !!third.t3 && third.t3.ok && third.t3.p.ft <= third.op.length + 1e-6 && third.v3.ok,
    third && { op: third.op && [third.op.a0, third.op.a1, third.op.length], ft: third.t3 && third.t3.p.ft, ok: third.t3 && third.t3.ok, why: third.t3 && third.t3.why, v: third.v3 && [third.v3.ok, third.v3.clashes] });

  // #453: a crop cleared early still holds its bed for its turnover days in openings(), while turnover: 0 frees it the next day
  const turnBed = shortBed || splitBed;
  const turnCrop = fastCrop || c3;
  const earlyOpen = turnBed && turnCrop ? (() => {
    const jul1 = `${year}-07-01`;
    const jul2 = `${year}-07-02`;
    const jul6 = `${year}-07-06`;
    const jul9 = `${year}-07-09`;
    const baseP = { id: 'early-clear-453', bedId: turnBed.id, cropId: turnCrop.id, date: `${year}-05-01`, harvestEnd: jul6, turnover: 7, done: { flip: jul1 } };
    const eTurn = E.create({ ...core, plantings: [baseP] }, Lib);
    const opTurn = S.openings(eTurn, { bedId: turnBed.id }).find(o => o.after && o.after.p.id === baseP.id);
    const fitTurn = opTurn ? S.fits(eTurn, opTurn)[0] : null;
    const vTurn = fitTurn ? verdict(eTurn, [{ ...fitTurn.p, id: 'fit-after-turn' }]) : null;
    const blockedNextDay = eTurn.fit({ id: 'too-soon-453', bedId: turnBed.id, cropId: turnCrop.id, date: jul2 });
    const zeroP = { ...baseP, turnover: 0 };
    const eZero = E.create({ ...core, plantings: [zeroP] }, Lib);
    const opZero = S.openings(eZero, { bedId: turnBed.id }).find(o => o.after && o.after.p.id === zeroP.id);
    return { jul2, jul9, opTurn, fitTurn, vTurn, blockedNextDay, opZero };
  })() : null;
  check('openings: an early-cleared crop holds its bed through its turnover days before the next opening starts, while turnover 0 frees it the next day',
    !!earlyOpen
    && !!earlyOpen.opTurn
    && iso(earlyOpen.opTurn.from) === earlyOpen.jul9
    && !!earlyOpen.fitTurn
    && !!earlyOpen.vTurn
    && earlyOpen.vTurn.ok
    && earlyOpen.blockedNextDay.ok === false
    && !!earlyOpen.opZero
    && iso(earlyOpen.opZero.from) === earlyOpen.jul2,
    earlyOpen && { turnFrom: earlyOpen.opTurn && iso(earlyOpen.opTurn.from), zeroFrom: earlyOpen.opZero && iso(earlyOpen.opZero.from), blockedOk: earlyOpen.blockedNextDay.ok, vTurn: earlyOpen.vTurn && earlyOpen.vTurn.ok });
}

console.log(results.join('\n'));
console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail, openings: open.length, withFits, fits: fitCount }));
process.exit(fail.length ? 1 : 0);
