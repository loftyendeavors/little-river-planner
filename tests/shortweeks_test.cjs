'use strict';
/* Fill Short Weeks (js/shortweeks.js): the towers or crates of one day planted once more. Where they go, that nothing is booked twice, what
 * each week then has to pick, and what is started for them.
 * usage: node shortweeks_test.cjs <app-dir> <plan.json (backup or shipped)> */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Shape = req('planshape.js'), F = req('forecast.js'), Towers = req('towerjob.js'), Crates = req('cratejob.js'), Short = req('shortweeks.js');
const results = [], fail = [], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const is = (name, got, want) => {
  results.push(name);
  if (!same(got, want)) fail.push(`${name}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 700));
};
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, first = E.create(core, Lib);
const TODAY = '2027-04-10', DAY = '2027-05-03', YEAR = 2027;
// the towers with nothing planned after the middle of May, so that they stand open and lettuce runs short
const late = new Set([...Towers.byDay(first)].filter(([d]) => d > '2027-05-14').flatMap(([, list]) => list.map(x => x.p.id)));
const plan = { ...core, plantings: core.plantings.filter(p => !late.has(p.id)) }, eng = E.create(plan, Lib);
const withOps = (of, ops) => {
  const lists = { crop: [...(of.crops || [])], planting: [...of.plantings] };
  for (const { kind = 'planting', before, after } of ops) {
    const list = lists[kind], i = list.findIndex(x => x.id === (before || after).id);
    if (i < 0) list.push(after);
    else list.splice(i, 1, ...(after ? [after] : []));
  }
  return E.create({ ...of, crops: lists.crop, plantings: lists.planting }, Lib);
};
const rowOf = (e, cropId) => {
  const model = F.build(e, { year: YEAR, use: 'commercial' });
  return { model, row: model.rows.filter(r => r.cropId === cropId && !r.thing).sort((a, b) => b.total - a.total)[0] };
};
const ask = (e, job) => {
  const { model, row } = rowOf(e, job.cropId), weeks = Short.weeksOf(model, row, { today: TODAY, until: new Date(YEAR, 9, 24) });
  return { row, weeks, finder: Short.finder(e, job, { row, weeks, year: YEAR, today: TODAY, engineAfter: ops => withOps(e.plan, ops) }) };
};
const end = work => {
  let step;
  do step = work.next(); while (!step.done);
  return step.value;
};
const has = (e, cropId, weeks) => weeks.map(w => F.sum(rowOf(e, cropId).row.days, w.i0, w.i1)), round = list => list.map(n => Math.round(n * 100) / 100);
const twice = (e, list) => list.filter(({ after: p }) => p.bedId && e.isTower(e.bedOf(p.bedId)) && e.holders(e.bedOf(p.bedId), e.occupancyFrom(p, e.calc(p)), e.occupancyThrough(p, e.calc(p)), p.id).length).length;
const plantsOf = (e, list) => list.reduce((n, p) => n + e.calc(p).plants, 0);

// ── the towers of May 3 ──
const job = Short.jobOf(eng, { day: DAY }), source = Towers.read(eng, DAY).towers.flatMap(t => t.parts.map(x => x.p)), towers = ask(eng, job);
is('the job is every tower of the day', [job.kind, job.n], ['tower', Towers.read(eng, DAY).towers.length]);
const weeks = towers.weeks, thin = weeks.filter(w => w.have < 100), week = thin.find(w => towers.finder.best(w)), one = towers.finder.best(week), i = weeks.indexOf(week);
is('it takes as many towers and holds as many plants as on its own day', [one.n, one.beds.length, plantsOf(one.next, one.list.map(x => x.p))], [job.n, job.n, plantsOf(eng, source)]);
is('no tower is booked twice, and every record is sound', [twice(one.next, one.ops), Shape.why(one.next.plan)], [0, '']);
is('what it adds is what the Forecast counts once it is in the plan', round(has(one.next, job.cropId, weeks)), round(weeks.map((w, k) => w.have + one.own[k])));
is('it is sown from today on, and picked in the week it was asked for', [one.sow >= E.s2d(TODAY), one.own[i] > 0, one.first <= week.to], [true, true, true]);
is('the plugs are counted in rockwool sheets of 14 rows', Short.starts(one), { sheets: Math.ceil(Towers.sowings(one.next).flatMap(d => d.lots).filter(l => l.ids.some(id => one.list.some(x => x.p.id === id))).reduce((n, l) => n + l.rows, 0) / 14), trays: [], pots: 0, bulbs: 0 });
is('its varieties are those of the job', Short.inside(one).map(x => `${x.cropId}|${x.varietyId}`).sort(), [...new Set(source.map(p => `${p.cropId}|${p.varietyId || ''}`))].sort());
is('it grows as long as on its own day: the days the grower gave it go with it', [E.dayDiff(one.first, one.field), one.list.every(x => !x.p.done && !x.p.note)], [E.dayDiff(job.first, eng.calc(source.find(p => p.cropId === job.cropId)).field), true]);
const all = end(towers.finder.fill(100)), filled = withOps(plan, all.plantings.flatMap(x => x.ops)), after = has(filled, job.cropId, weeks);
is('all the short weeks at once: the plan then has what was said', round(after), round(all.all));
is('as many are filled as was said, and none has less than before', [thin.filter(w => after[weeks.indexOf(w)] >= 100).length, all.filled > 2, after.every((n, k) => n >= weeks[k].have - 1e-6)], [all.filled, true, true]);
is('and still no tower is booked twice', twice(filled, all.plantings.flatMap(x => x.ops)), 0);
is('a planting that should have been sown already is not offered', Short.plantOn(eng, job, one.day, { today: E.d2s(E.addDays(one.sow, 1)), after: ops => withOps(plan, ops) }), null);
const full = one.next, open = Towers.towersOf(full).length;
let packed = full, times = 1;
for (let x; (x = Short.plantOn(packed, job, one.day, { today: TODAY, after: ops => withOps(packed.plan, ops) })) && times < 40; times++) packed = x.next;
is('where fewer towers stand open than it takes there is no planting', [times <= open / job.n, times < 40], [true, true]);
is('where a week is picked comes to what it has', round([Short.fromWhere(eng, towers.row, week).reduce((n, x) => n + x.n, 0)]), round([week.have]));

// lettuce in the May 3 towers alone, on a day after they are picked: what is left of the season is short, and can still be planted for
{
  const past = '2027-08-10', alone = E.create({ ...plan, plantings: plan.plantings.filter(p => p.cropId !== job.cropId || source.includes(p)) }, Lib), { model, row } = rowOf(alone, job.cropId);
  const left = Short.weeksOf(model, row, { today: past, until: new Date(YEAR, 9, 24) }), finder = Short.finder(alone, job, { row, weeks: left, year: YEAR, today: past, engineAfter: ops => withOps(alone.plan, ops) });
  is('after the last picking every week left is short, and one of them can be filled', [left.length > 8 && left.every(w => w.have < 0.5), left[0].from <= E.s2d(past) && left[0].to >= E.s2d(past), left.some(w => finder.best(w))], [true, true, true]);
}

// ── crates ──
const bed = Crates.groupsOf(eng).find(b => /flower/i.test(b.bed)), stands = Crates.byDay(eng, bed.id), snap = [...stands].flatMap(([day, list]) => Crates.sets(eng, list).map(set => ({ day, set }))).find(x => x.day > TODAY && x.set.flowers[0].cropId === 'snapdragon');
const crate = Short.jobOf(eng, { day: snap.day, set: snap.set }), group = ask(eng, crate), short = group.weeks.filter(w => w.have < 40).find(w => group.finder.best(w)), more = group.finder.best(short);
is('a set of crates keeps its crates and its plants', [more.n, plantsOf(more.next, more.list.map(x => x.p))], [snap.set.n, plantsOf(eng, snap.set.flowers.map(f => f.p))]);
is('and adds what the Forecast then counts', round(has(more.next, crate.cropId, group.weeks)), round(group.weeks.map((w, k) => w.have + more.own[k])));
is('its plugs are counted in whole trays', Short.starts(more).trays.map(t => [t.cells > 0, Number.isInteger(t.n)]), [[true, true]]);
// the set in a group of its own that is full, beside an open group of the same crates: it goes there whole, or not at all where that group is smaller
{
  const n = snap.set.n, open = count => {
    const beds = [...plan.beds, ...[['test-full', n], ['test-beside', count]].map(([id, count]) => ({ ...bed, id, bed: id, count }))].filter(b => b.id === 'test-full' || b.id === 'test-beside' || !eng.isCt(b));
    const kept = snap.set.flowers.map(f => ({ ...f.p, bedId: 'test-full' })), long = { ...kept[0], id: 'test-long', date: `${YEAR}-08-01`, sowOn: undefined, ft: n };
    const e = E.create({ ...plan, beds, plantings: [...kept, long] }, Lib), from = Short.jobOf(e, { day: snap.day, set: Crates.sets(e, Crates.byDay(e, 'test-full').get(snap.day))[0] });
    const got = Short.plantOn(e, from, `${YEAR}-08-01`, { today: TODAY, after: ops => withOps(e.plan, ops) });
    return got && [got.beds[0], plantsOf(got.next, got.list.map(x => x.p)) === plantsOf(e, kept)];
  };
  is('a full group sends its set to one that holds all of it, never to a smaller one', [open(n), open(n - 1)], [['test-beside', true], null]);
}
// towers for personal use, of a crop that is also sold: the weeks count what is sold, so they fill none
{
  const mine = E.create({ ...plan, plantings: plan.plantings.map(p => (source.includes(p) ? { ...p, use: 'personal' } : p)) }, Lib), own = Short.jobOf(mine, { day: DAY }), { finder, weeks: all } = ask(mine, own);
  is('towers for personal use fill no week of what is sold', [own.personal, job.personal, all.length > 0, all.some(w => finder.best(w)), end(finder.fill(100)).filled], [true, false, true, false, 0]);
}
// crates sheltered until a day in spring, planted again in summer, stand outdoors, and the first planting's own note stays with it
const spring = [...stands].flatMap(([day, list]) => Crates.sets(eng, list).map(set => ({ day, set }))).find(x => x.set.flowers[0].p.shelter && x.set.flowers[0].p.out && x.set.flowers[0].p.note), hut = spring.set.flowers[0].p;
const summer = Short.plantOn(eng, Short.jobOf(eng, spring), E.d2s(E.addDays(E.s2d(hut.out), 21)), { today: '2027-01-05', after: ops => withOps(plan, ops) }).list[0].p;
is('crates sheltered in spring are not sheltered again in summer, and carry no old note', [summer.shelter || null, summer.out || null, summer.note || null, summer.dtm], [null, null, null, hut.dtm]);
// two flowers in the same crates: planted again they share crates with each other, and never with those they were copied from
const two = [...stands].flatMap(([day, list]) => Crates.sets(eng, list).map(set => ({ day, set }))).filter(x => x.day === snap.day && x.set.flowers[0].cropId !== 'snapdragon')[0];
const asked = Crates.sound(eng, { ...snap.set, how: 'lines', flowers: [...snap.set.flowers, { ...two.set.flowers[0] }] }), bare = Crates.without(eng, snap.set, asked, ops => withOps(plan, ops)), mixed = withOps(plan, Crates.changes(eng, bare, snap.set, asked, snap.day).ops);
const mixSet = Crates.sets(mixed, Crates.byDay(mixed, bed.id).get(snap.day)).find(x => x.flowers.length > 1), mixJob = Short.jobOf(mixed, { day: snap.day, set: mixSet }), third = ask(mixed, mixJob), again = third.weeks.map(w => third.finder.best(w)).find(Boolean);
const newSet = Crates.sets(again.next, Crates.byDay(again.next, again.beds[0]).get(again.day)).find(x => x.flowers.some(f => f.id === again.list[0].p.id));
is('flowers that share crates share new ones', [newSet.flowers.length, newSet.n, newSet.how, newSet.mix !== mixSet.mix], [2, mixSet.n, mixSet.how, true]);

console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, check: `short weeks, ${path.basename(path.dirname(planFile))}`, failed: fail }));
