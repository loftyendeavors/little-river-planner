'use strict';
/* A tower job (js/towerjob.js): what the plan has in the towers on a day, the varieties laid over them again, the changes that makes, and the
 * rockwool sheets of it.
 * usage: node towerjob_test.cjs <app-dir> <plan.json (backup or shipped)> */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Rails = req('rails.js'), Job = req('towerjob.js');
const results = [], fail = [], same = (a, b) => JSON.stringify(a) === JSON.stringify(b), sum = list => list.reduce((a, b) => a + b, 0);
const is = (name, got, want) => {
  const ok = same(got, want);
  results.push(name);
  if (!ok) fail.push(`${name}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 700));
};

const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, base = E.create(core, Lib);
const mine = new Set(Job.towersOf(base).map(t => t.id)), three = Job.towersOf(base).slice(0, 8), DAY = '2027-05-06';
const lettuce = core.varieties.filter(v => v.cropId === 'lettuce_head').slice(0, 4).map(v => v.id), [A, B, C, D] = lettuce, key = v => `lettuce_head|${v}`;
// eight towers of 44 and nothing else in any tower, so that every figure below is a tower's own
const plan = plantings => ({ ...core, beds: core.beds.map(b => (three.some(t => t.id === b.id) ? { ...b, type: '44 Site' } : mine.has(b.id) ? { ...b, active: false } : b)), plantings: [...core.plantings.filter(p => !mine.has(p.bedId)), ...plantings] });
const engine = (p = plan([])) => E.create(p, Lib);
const withOps = (eng, ops) => {
  const gone = new Map(ops.filter(o => o.before).map(o => [o.before.id, o.after])), list = eng.plan.plantings.flatMap(p => (gone.has(p.id) ? gone.get(p.id) || [] : [p]));
  return engine({ ...eng.plan, plantings: [...list, ...ops.filter(o => !o.before).map(o => o.after)] });
};
/** The grower's varieties put into the plan, as the page does it. */
function plant(eng, wants, today = [], from) {
  const job = Job.read(eng, DAY), lots = wants.map(([v, plants, more]) => ({ ...(job.lots.find(l => l.key === key(v)) || { key: key(v), cropId: 'lettuce_head', varietyId: v, scheme: 'all', at: null }), plants, ...more }));
  const bare = Job.without(eng, job, ops => withOps(eng, ops)), laid = Job.lay(job, lots, Job.freeFor(bare, DAY, lots, from)), ops = Job.changes(bare, job, laid, lots), next = withOps(eng, ops);
  const touched = new Set(ops.flatMap(o => (o.after ? [o.after.id] : [])));
  return { job, laid, ops, next, no: Rails.refusal(eng, next, touched), after: Job.read(next, DAY) };
}
const counts = job => job.towers.map(t => t.parts.map(p => [lettuce.indexOf(p.key.split('|')[1]), p.plants]));
const inPlan = eng => lettuce.map(v => sum(eng.plan.plantings.filter(p => mine.has(p.bedId) && p.varietyId === v).map(p => eng.calc(p).plants)));

const first = plant(engine(), [[A, 80], [B, 76], [C, 76], [D, 76]]);
is('four varieties, 308 plants: seven towers, whole ones first, and the plan has what the page showed', [first.laid.towers.length, first.laid.towers.filter(t => t.parts.length === 1).length, first.no, inPlan(first.next), counts(first.after), first.laid.open],
  [7, 4, null, [80, 76, 76, 76], counts(first.laid), 0]);
is('planted again as it stands, nothing changes', plant(first.next, [[A, 80], [B, 76], [C, 76], [D, 76]]).ops.length, 0);
{
  const kept = first.next.plan.plantings.map(p => (p.varietyId === A && p.date === DAY && mine.has(p.bedId) ? { ...p, note: 'mine' } : p)), noted = engine({ ...first.next.plan, plantings: kept });
  const fewer = plant(noted, [[A, 44], [B, 76], [C, 76]]);
  is('a variety taken out and one cut back: the rest is laid again, and what was written on a planting stays with it', [inPlan(fewer.next), fewer.no, fewer.next.plan.plantings.filter(p => p.varietyId === A && p.date === DAY).map(p => p.note)], [[44, 76, 76, 0], null, ['mine']]);
}
{
  const own = plant(engine(), [[A, 40, { scheme: 'two' }], [B, 30, { scheme: 'own', at: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }]]);
  is('two a section shares its last tower by whole sections, and a pattern of the grower’s own has its towers to itself', [counts(own.laid), own.no, inPlan(own.next)], [[[[0, 22]], [[1, 10]], [[1, 10]], [[1, 10]], [[0, 18]]], null, [40, 30, 0, 0]]);
  is('and it is read back as it was set', own.after.lots.map(l => [l.plants, l.scheme, l.at && l.at.length]), [[40, 'two', null], [30, 'own', 10]]);
}
{
  const partly = plant(engine(), [[A, 74]]).next;
  is('a last tower that is part filled is no pattern: another variety added leaves the count as it was', [Job.read(partly, DAY).lots.map(l => [l.plants, l.scheme]), inPlan(plant(partly, [[A, 74], [B, 44]]).next)], [[[74, 'all']], [74, 44, 0, 0]]);
  const picked = [1, 6, 9, 14, 17], mixed = plant(plant(engine(), [[A, 12, { scheme: 'own', at: picked }]]).next, [[A, 12], [B, 44]]);
  is('a pattern of the grower’s own stops at the count asked for, and stays where it was picked', [inPlan(mixed.next), mixed.after.lots[0].at, mixed.ops.every(o => !o.before)], [[12, 44, 0, 0], picked, true]);
  const went = withOps(partly, partly.plan.plantings.filter(p => p.varietyId === A && mine.has(p.bedId)).slice(0, 1).map(p => ({ before: p, after: { ...p, done: { sow: '2027-04-15', field: '2027-05-04' } } })));
  is('a tower planted two days early stays in its job', [Job.read(went, DAY).towers.length, Job.read(went, DAY).towers.filter(t => t.fixed).length, Job.byDay(went).size], [2, 1, 1]);
}
is('14 ports of one and the rest of the other, to the plug', counts(plant(engine(), [[A, 30], [B, 14]]).after), [[[0, 30], [1, 14]]]);
{
  const done = first.next.plan.plantings.map(p => (p.varietyId === B && p.date === DAY && mine.has(p.bedId) ? { ...p, done: { sow: '2027-04-15' } } : p)), sown = engine({ ...first.next.plan, plantings: done }), was = Job.read(sown, DAY).towers.filter(t => t.fixed);
  const more = plant(sown, [[A, 124], [B, 76], [C, 76], [D, 76]]);
  is('a tower with a sowing recorded stays as it is, and one more tower is taken for what is added', [was.length > 1, more.ops.every(o => !o.before || !was.some(t => t.id === o.before.bedId)), inPlan(more.next), more.no], [true, true, [124, 76, 76, 76], null]);
}
{
  const full = plant(engine(), [[A, 44 * 8 + 4]]);
  is('more plants than the towers hold: the towers are filled, and what found no room is said', [full.laid.towers.length, full.laid.short], [8, [{ key: key(A), plants: 4 }]]);
  const held = plant(engine(plan([])), [[A, 44]], [], three[2].id);
  is('it begins at the tower the grower came from', held.laid.towers.map(t => t.id), [three[2].id]);
}
{
  const rows = Job.wool(first.next, DAY, '2027-01-01'), d = rows.days[0], all = d.lots.map(l => l.rows);
  is('the sheets hold every row that is sown, 14 to a sheet', [rows.days.length, sum(d.sheets.flat().map(x => x.rows)) === sum(all), d.sheets.slice(0, -1).every(s => sum(s.map(x => x.rows)) === 14), d.sheets.length], [1, true, true, Math.ceil(sum(all) / 14)]);
  is('a sowing two days on that fits the open rows saves a sheet, and none that is sown or past', (() => {
    const later = '2027-05-08', solo = plant(engine(), [[A, 20]]).next, spare = Job.towersOf(solo)[7], made = Rails.propose(solo, { cropId: 'lettuce_head', varietyId: B }, { bedId: spare.id, date: E.s2d(later), noSwap: true }).p, two = withOps(solo, [{ before: null, after: made }]);
    const found = Job.wool(two, DAY, '2027-01-01').save, sown = withOps(two, [{ before: made, after: { ...made, done: { sow: '2027-04-17' } } }]);
    return [found && found.ids, Job.wool(sown, DAY, '2027-01-01').save, Job.wool(two, DAY, '2027-12-01').save].map(x => (x ? x.length : x));
  })(), [1, null, null]);
}
console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, check: `tower job, ${raw.format ? 'compact' : 'backup'}`, failed: fail }));
process.exit(fail.length ? 1 : 0);
