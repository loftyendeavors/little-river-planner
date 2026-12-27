'use strict';
// What another day would give a crop (LRFSuccession.betterDays): the Timeline's "See how", and its key that ends a gap. The rules: a sowing
// moves a week or two and stays in its bed, in ground that is free then; up to three move together, one a bed; the fullest week comes down by 15% at
// least and the crop stays as much; a gap is ended without opening another; what is sown, recorded or past does not move; no new warning
// of season or frost; and nothing in the plan moves.
// usage: node moves_test.cjs <app-dir> <plan.json (backup or shipped)>          VERBOSE=1 prints every answer
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(appDir, 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), F = at('forecast.js'), S = at('succession.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => { of++; if (!ok) { failed.push(name); console.log('FAIL ' + name + ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 900)); } else console.log('ok   ' + name); };
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, d = E.d2s;
const copy = x => JSON.parse(JSON.stringify(x)), near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const rowOf = (model, cropId) => { const rows = model.rows.filter(r => r.cropId === cropId && r.total > 1e-6); return rows.find(r => !r.thing) || rows[0]; };
function better(eng, plantingId, more = {}) {
  const model = F.build(eng, { year: +eng.plan.settings.year }), steps = S.betterDays(eng, rowOf(model, eng.planting(plantingId).cropId), { plantingId, today: '2027-01-05', model, ...more });
  let x;
  do x = steps.next(); while (!x.done);
  return x.value;
}
/** The plan with the moves made, worked out afresh: the weeks the Forecast then has for the crop. */
const made = (eng, moves) => E.create({ ...eng.plan, plantings: eng.plan.plantings.map(p => (moves.find(m => m.p.id === p.id) || { q: p }).q) }, Lib);
const weeksIn = (eng, cropId, from) => { const m = F.build(eng, { year: 2027 }), row = rowOf(m, cropId); return from.map(w => F.sum(row.days, m.index(w), m.index(w) + 6)); };
const tell = v => v && { fill: v.fill && [v.fill.p.id, v.fill.days, v.fill.left, d(v.fill.r.first), d(v.fill.r.last)], spread: v.spread && [v.spread.moves.map(m => [m.p.id, m.days]), v.spread.fullest, v.spread.picked] };

// ── a farm to work by hand: five beds of 35 ft, bush beans at 1.2 lb a foot (nine tenths sold), 55 days, picked for three weeks. A bed gives 12.6 lb a week ──
{
  const garden = { id: 'g', name: 'Front Field Extension', type: 'field', active: true, order: 0, dtmFactor: 1, frost: true }, like = core.beds.find(b => E.create(copy(core), Lib).isSoilBed(b));
  const plain = { family: 'Other', method: 'DS', inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, yBasis: 'ft', yield: 1, mk: 1, seed1000: 1, tower: false, blackout: null };
  const NEXT = { ...plain, id: 'next', name: 'Next crop', baseUnit: 'lb', price: 1, dtm: 40, hw: 7 }, BEAN = { id: 'bean_bush', price: 5, dtm: 55, hw: 21, mk: 0.9, yBasis: 'ft', blackout: null };
  const make = (plantings, crop = BEAN, sell = {}) => E.create({ ...copy(core), settings: { ...core.settings, year: 2027, turnover: 7, frostLast: '05-03', frostFirst: '11-01', firstCoolField: '04-01', firstWarmField: '05-03', lastOutdoorField: '10-01' }, gardens: [garden], beds: [1, 2, 3, 4, 5].map(n => ({ ...copy(like), id: 'b' + n, gardenId: 'g', bed: String(n), l: 35, active: true })), plantings, crops: [crop, NEXT], varieties: [], customers: [], lrfNext: {}, assumptions: { v: 1, crops: { bean_bush: { field: { yield: 1.2 } } }, varieties: {}, sell } }, Lib);
  const bean = (bed, date, more = {}) => ({ id: 'p' + bed, bedId: 'b' + bed, cropId: 'bean_bush', date, ...more }), next = (bed, date) => ({ id: 'n' + bed, bedId: 'b' + bed, cropId: 'next', date });

  // four beds sown June 1, all picked July 26 to August 15: 50.4 lb a week for three weeks
  const crowd = [1, 2, 3, 4].map(n => bean(n, '2027-06-01')), eng = make(crowd), before = JSON.stringify(eng.plan), got = better(eng, 'p1'), v = got.spread;
  check('four beds sown at once: three move a week or two, and 50.4 lb a week for 3 weeks becomes 37.8 at most over 7',
    !!v && v.moves.length === 3 && new Set(v.moves.map(m => m.p.bedId)).size === 3 && v.moves.every(m => [7, 14].includes(Math.abs(m.days)) && m.q.bedId === m.p.bedId) && near(v.fullest.was, 50.4) && near(v.fullest.now, 37.8) && v.picked.was === 3 && v.picked.now === 7, tell(got));
  const after = made(eng, v.moves), real = weeksIn(after, 'bean_bush', v.weeks.map(w => w.from));
  check('the weeks shown are the ones the Forecast has once the moves are made, and the crop is as much', v.weeks.every((w, i) => near(w.now, real[i])) && near(v.weeks.reduce((n, w) => n + w.was, 0), 151.2) && near(real.reduce((n, x) => n + x, 0), 151.2), v.weeks.map((w, i) => [d(w.from), w.was, w.now, real[i]]));
  check('nothing in the plan moves by asking', JSON.stringify(eng.plan) === before);
  check('two beds a week apart are even enough: nothing is offered', !better(make([bean(1, '2027-06-01'), bean(2, '2027-06-22')]), 'p1').spread);

  check('where every move there is still leaves a week as full, nothing is offered', !better(eng, 'p1', { today: '2027-05-28' }).spread);

  // what does not move. Picked for two weeks, so that moves to one side alone still bring the fullest week down
  const SHORT = { ...BEAN, hw: 14 }, brief = make(crowd, SHORT);
  const some = better(make([bean(1, '2027-06-01', { done: { sow: '2027-06-01' } }), bean(2, '2027-06-01'), bean(3, '2027-06-01'), bean(4, '2027-06-01')]), 'p1');
  check('a sowing with work recorded stays where it is', !!some.spread && !some.spread.moves.some(m => m.p.id === 'p1'), tell(some));
  check('the page’s own word on what is still a plan is taken', !better(eng, 'p1', { free: () => false }).spread);
  const late = better(brief, 'p1', { today: '2027-05-28' });
  check('none is moved to a day gone by', !!late.spread && late.spread.moves.every(m => m.days > 0), tell(late));
  check('nor moved at all once its day has gone by', !better(brief, 'p1', { today: '2027-06-02' }).spread);
  const held = make(crowd.flatMap((p, i) => [p, next(i + 1, '2027-08-16')]), SHORT), tight = better(held, 'p1');
  check('a bed taken again after its week of rest: its beans go sooner, never into the crop after them', !!tight.spread && tight.spread.moves.every(m => m.days < 0) && made(held, tight.spread.moves).plan.plantings.every(p => made(held, tight.spread.moves).fit(p).ok), tell(tight));
  const early = better(make([1, 2, 3, 4].map(n => bean(n, '2027-05-04')), SHORT), 'p1');
  check('none is sown into the frost', !!early.spread && early.spread.moves.every(m => m.days > 0), tell(early));

  const cold = better(make([1, 2, 3, 4].map(n => bean(n, '2027-05-01')), SHORT), 'p1');
  check('one already sown into the frost goes no further into it', !!cold.spread && cold.spread.moves.every(m => d(m.r.field) >= '2027-05-03'), tell(cold));
  const hot = make(crowd, { ...SHORT, blackout: ['08-09', '09-05'] }), cool = better(hot, 'p1'), gapDays = r => r.blackoutDays || 0;   // picked from July 26: the week of August 9 is in its summer gap
  check('none is moved further into the crop’s summer gap', !!cool.spread && cool.spread.moves.every(m => gapDays(m.r) <= gapDays(m.was)), cool.spread && cool.spread.moves.map(m => [m.p.id, m.days, gapDays(m.was), gapDays(m.r)]));
  const canes = better(make([1, 2, 3, 4].map(n => bean(n, '2027-06-01', { established: true })), SHORT), 'p1');
  check('a stand already in the ground is not a sowing to move', !canes.spread && !canes.fill, tell(canes));

  // bed 3's whole crop falls in the week of August 23, and it can't move: 37.8 lb, before and after
  const fixed = [bean(1, '2027-06-01'), bean(2, '2027-06-01'), bean(3, '2027-06-29', { hw: 7, harvestMode: 'window' }), { ...next(3, '2027-05-06'), id: 'n3a' }, { ...next(3, '2027-09-06'), id: 'n3b' }, bean(4, '2027-07-06')];
  check('a full week of a sowing that can’t move counts: the others’ moves don’t bring the fullest week down, so nothing is offered', !better(make(fixed), 'p1').spread, tell(better(make(fixed), 'p1')));
  const edge = better(make(fixed.slice(0, -1)), 'p1');
  check('nor where that week is the last of the stretch, one week past every sowing that could move', !edge.spread, tell(edge));
  // beans that keep three weeks are at their fullest after the last picking: beds 3 and 4, picked August 16 to 22 and not free to move, have 25.2 lb a week into September
  const kept = [bean(1, '2027-06-01'), bean(2, '2027-06-01'), ...[3, 4].flatMap(n => [bean(n, '2027-06-22'), { ...next(n, '2027-04-29'), id: `n${n}a` }, { ...next(n, '2027-08-30'), id: `n${n}b` }])], keeps = better(make(kept, { ...BEAN, hw: 7 }, { bean_bush: { keep: 3 } }), 'p1');
  check('the weeks a crop keeps count too: a week as full after the last picking leaves nothing to offer', !keeps.spread, tell(keeps));

  // a gap: picked July 12 to August 1 and August 23 to September 12, none for the three weeks between
  const apart = [bean(1, '2027-05-18'), bean(2, '2027-06-29')], fill = better(make(apart), 'p2').fill;
  check('three weeks with none: the second sowing two weeks sooner is picked from August 9 and leaves one', !!fill && fill.days === -14 && fill.left === 1 && d(fill.r.first) === '2027-08-09' && d(fill.gap.from) === '2027-08-02' && d(fill.gap.to) === '2027-08-22', tell({ fill }));
  const week = better(make([...apart, next(2, '2027-04-29')]), 'p2').fill;
  check('with the bed free a week sooner only, a week', !!week && week.days === -7 && week.left === 2, tell({ fill: week }));
  check('five weeks with none are too many for a move of two', !better(make([bean(1, '2027-05-18'), bean(2, '2027-07-13')]), 'p2').fill);
  const chain = better(make([...apart, bean(4, '2027-07-06', { hw: 7, harvestMode: 'window' }), bean(3, '2027-08-03')]), 'p2').fill;   // two weeks with none behind it would be three
  check('a move that would open another gap behind it is not offered', !chain, tell({ fill: chain }));
  // picked the week of July 12, from August 9 (this one, whose bed is taken before) and August 16, and the week of September 20: two weeks later ends the second gap and makes the first longer
  const both = [bean(1, '2027-05-18', { hw: 7 }), next(2, '2027-04-22'), bean(2, '2027-06-15'), bean(3, '2027-06-22', { hw: 14 }), bean(4, '2027-07-27', { hw: 7 })], wide = better(make(both), 'p2').fill;
  check('a move that ends one gap and makes another longer is not offered', !wide, tell({ fill: wide }));
}

// ── the made-up farm: every offer, held to the same rules ──
{
  const eng = E.create(copy(core), Lib), year = +core.settings.year, today = `${year}-01-05`, before = JSON.stringify(eng.plan), wrong = [];
  let spreads = 0, fills = 0;
  for (const p of core.plantings) {
    const r = eng.calc(p);
    if (!r || !(r.harvestDays > 0) || !eng.isSoilBed(r.b) || !rowOf(F.build({ ...eng, plan: { ...eng.plan, plantings: [p] } }, { year }), p.cropId)) continue;
    const got = better(eng, p.id, { today });
    if (process.env.VERBOSE && (got.fill || got.spread)) console.log(JSON.stringify(tell(got)));
    if (got.fill) fills++;
    if (got.spread) spreads++;
    for (const moves of [got.spread && got.spread.moves, got.fill && [got.fill]].filter(Boolean)) {
      const next = made(eng, moves), warned = (e, id) => e.dateWarnings(e.planting(id), e.calc(e.planting(id))).length;
      if (got.spread && (!near(got.spread.fullest.was, Math.max(...got.spread.weeks.map(w => w.was))) || !near(got.spread.fullest.now, Math.max(...got.spread.weeks.map(w => w.now))))) wrong.push([p.id, 'fullest', tell(got)]);
      if (moves.length > 3 || moves.some(m => !next.fit(next.planting(m.p.id)).ok || (m.r.sow || m.r.field) < E.s2d(today) || warned(next, m.p.id) > warned(eng, m.p.id))) wrong.push([p.id, tell(got)]);
    }
  }
  check('the made-up farm: every move offered fits its bed, is still ahead and warns of nothing new', spreads > 0 && fills > 0 && !wrong.length && JSON.stringify(eng.plan) === before, { spreads, fills, wrong: wrong.slice(0, 3) });
}
state.finished = true;
process.exit(failed.length ? 1 : 0);
