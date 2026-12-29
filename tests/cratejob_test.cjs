'use strict';
/* Crates planted on one day (js/cratejob.js): which plantings stand together, what a change of them does to the plan, how many crates and
 * plants that comes to, and where each plant is drawn.
 * usage: node cratejob_test.cjs <app-dir> <plan.json (backup or shipped)> */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Shape = req('planshape.js'), Job = req('cratejob.js');
const results = [], fail = [], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const is = (name, got, want) => {
  results.push(name);
  if (!same(got, want)) fail.push(`${name}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 700));
};

const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, first = E.create(core, Lib);
const BED = Job.groupsOf(first).find(b => /flower/i.test(b.bed)).id, DAY = '2027-06-14';
const idOf = name => core.varieties.find(v => new RegExp(name, 'i').test(first.crop(v.cropId).name) && first.plantingsIn(BED).some(p => p.varietyId === v.id));
const [SNAP, STOCK, ANEM] = ['snapdragon', '^stock', 'anemone'].map(idOf);
// the flower crates 2 inches apart, and nothing in them but what each check plants
const plan = { ...core, beds: core.beds.map(b => (b.id === BED ? { ...b, potLayout: { gapFt: Job.APART } } : b)), plantings: core.plantings.filter(p => p.bedId !== BED) };
const withOps = (eng, ops) => {
  const lists = { crop: [...(eng.plan.crops || [])], planting: [...eng.plan.plantings] };
  for (const { kind = 'planting', before, after } of ops) {
    const list = lists[kind], i = list.findIndex(x => x.id === (before || after).id);
    if (i < 0) list.push(after);
    else list.splice(i, 1, ...(after ? [after] : []));
  }
  return E.create({ ...eng.plan, crops: lists.crop, plantings: lists.planting }, Lib);
};
const setsOf = eng => Job.sets(eng, Job.byDay(eng, BED).get(DAY));
const flower = (v, more = {}) => ({ id: v.id, p: null, cropId: v.cropId, varietyId: v.id, per: 1, each: 1, ...more });
const fresh = (flowers, n, how = '') => ({ id: 'new', bed: null, mix: '', seat: undefined, done: false, n, how, flowers });
/** A set put into the plan, as the page does it: the engine after it, and the set as it then stands. */
function put(eng, was, wanted) {
  const set = Job.sound(eng, { ...wanted, bed: eng.bedOf(BED) }), bare = Job.without(eng, was, set, ops => withOps(eng, ops)), made = Job.changes(eng, bare, was, set, DAY), next = withOps(eng, made.ops);
  return { eng: next, ops: made.ops, plantings: made.plantings, most: Job.most(bare, set, made.plantings), set: setsOf(next).find(x => x.flowers.some(f => f.id === made.plantings[0].id)) };
}
const plants = x => x.set.flowers.map(f => x.eng.calc(f.p).plants), drawn = x => Job.drawing(x.eng, x.set).crates.map(c => c.plants.length);
const wrong = p => Shape.check(p).map(x => `${x.where} ${x.what}`);

const empty = E.create(plan, Lib), cap = first.capOf(first.bedOf(BED));
const alone = put(empty, null, fresh([flower(STOCK)], 6));
is('one flower, one to a square: 12 plants in every crate that stands 2 inches from the next', [plants(alone), drawn(alone)], [[72], [12, 12, 12, 12, 12, 12]]);
is('how many go in a square is said once, on the flower', [alone.eng.crop(STOCK.cropId).netPer, 'net' in alone.set.flowers[0].p, 'perC' in alone.set.flowers[0].p], [1, false, false]);
const every = put(alone.eng, alone.set, { ...alone.set, flowers: [{ ...alone.set.flowers[0], per: 0.5 }] });
is('every other square is half as many, for these crates alone', [plants(every), every.set.flowers[0].p.net, every.eng.crop(STOCK.cropId).netPer], [[36], { v: 1, per: 0.5 }, 1]);
is('and back again leaves the planting as it was', put(every.eng, every.set, { ...every.set, flowers: [{ ...every.set.flowers[0], per: 1 }] }).set.flowers[0].p, alone.set.flowers[0].p);

const three = put(alone.eng, alone.set, { ...alone.set, how: 'middle', flowers: [flower(SNAP), alone.set.flowers[0], flower(ANEM)] });
is('three flowers share six crates: half of them the tall one, a quarter each of the others', [plants(three), three.set.how, three.set.n], [[36, 18, 18], 'middle', 6]);
is('the flower that was there keeps its planting', three.set.flowers[1].id, alone.set.flowers[0].id);
is('no square is planted twice, and every one is planted', Job.drawing(three.eng, three.set).crates.map(c => [c.plants.length, new Set(c.plants.map(p => `${p.x},${p.y}`)).size]), Array(6).fill([12, 12]));
is('the tall one stands in the two inner lines of every crate', [...new Set(Job.drawing(three.eng, three.set).crates.flatMap(c => c.plants.filter(p => p.flower === 0).map(p => p.y)))].sort((a, b) => a - b), [9, 15]);
is('six crates are six, not eighteen: for the job, and for what else can go in', [Job.together(three.eng, three.set.flowers.map(f => ({ p: f.p, r: three.eng.calc(f.p) }))), three.eng.bedStatus(three.eng.bedOf(BED), E.s2d(DAY)).used], [6, 6]);
for (const how of ['lines', 'mixed']) {
  const other = put(three.eng, three.set, { ...three.set, how });
  is(`${how}: read back as it was asked, with every square planted once`, [other.set.how, other.set.flowers.map(f => f.id), drawn(other)], [how, three.set.flowers.map(f => f.id), Array(6).fill(12)]);
}
is('nothing is changed by a set asked for as it stands', put(three.eng, three.set, three.set).ops, []);
is('nor by the arrangement of flowers that stand in fewer crates than the others: their number stays', (() => {
  const odd = withOps(three.eng, [{ before: three.set.flowers[2].p, after: { ...three.set.flowers[2].p, ft: 4 } }]), set = setsOf(odd)[0], next = put(odd, set, { ...set, how: 'mixed' });
  return next.set.flowers.map(f => f.n);
})(), [6, 6, 4]);
const two = put(three.eng, three.set, { ...three.set, flowers: three.set.flowers.slice(0, 2) });
is('a flower taken out is gone from the plan, and the others take its squares', [plants(two), two.eng.plan.plantings.filter(p => p.bedId === BED).length], [[36, 36], 2]);
const one = put(two.eng, two.set, { ...two.set, flowers: [two.set.flowers[1]] });
is('the last one has its crates to itself, and says nothing of sharing', [plants(one), 'net' in one.set.flowers[0].p], [[72], false]);

const by = put(empty, null, fresh([flower(STOCK, { per: null, each: 18 })], 3));
is('crates counted by hand keep their number, and no net is drawn', [plants(by), drawn(by), Job.drawing(by.eng, by.set).crates[0].net], [[54], [18, 18, 18], null]);
const moved = put(by.eng, null, fresh([flower(SNAP), { ...by.set.flowers[0], n: 3 }], 3, 'middle'));
is('a flower with crates of its own moves in with another and is counted by the net from then on', [plants(moved), 'perC' in moved.set.flowers[1].p, moved.set.flowers[1].id], [[18, 18], false, by.set.flowers[0].id]);
is('the most crates are those the group has free', [put(by.eng, null, fresh([flower(SNAP)], 1)).most, put(by.eng, by.set, by.set).most], [cap - 3, cap]);
is('the plan it makes is a plan the planner reads', wrong(three.eng.plan).filter(x => !wrong(plan).includes(x)), []);

// a flower put off a week still stands in the crates it shares: a change of either set leaves it there
const late = three.set.flowers[2].p, apart = withOps(three.eng, [{ before: late, after: { ...late, date: '2027-06-21' } }]), used = eng => eng.lengthTogether(eng.bedOf(BED), eng.plantingsIn(BED).map(p => ({ p, len: eng.calc(p).len })));
const on = day => Job.sets(apart, Job.byDay(apart, BED).get(day))[0], lone = on('2027-06-21');
is('put off, it is a set of its own on its new day, beside the two it shares with', [lone.flowers.length, Job.beside(apart, lone).map(p => p.id).sort(), Job.beside(apart, on(DAY)).map(p => p.id)], [1, three.set.flowers.slice(0, 2).map(f => f.id).sort(), [late.id]]);
is('two to a square on it doubles its plants, in the same six crates', (() => {
  const set = Job.sound(apart, { ...lone, flowers: [{ ...lone.flowers[0], per: 2 }] }), next = withOps(apart, Job.changes(apart, Job.without(apart, lone, set, ops => withOps(apart, ops)), lone, set, '2027-06-21').ops);
  return [next.calc(next.planting(late.id)).plants, used(next), used(apart)];
})(), [36, 6, 6]);
is('on the day it left, an arrangement that takes its squares is known to part them, and the one that stands is not', ['middle', 'mixed', 'lines', ''].map(how => {
  const was = on(DAY), set = Job.sound(apart, { ...was, how }), made = Job.changes(apart, Job.without(apart, was, set, ops => withOps(apart, ops)), was, set, DAY), next = withOps(apart, made.ops), gone = Job.parted(apart, next, was, made.plantings).length;
  return [gone, used(next)];
}), [[1, 12], [1, 12], [1, 12], [0, 6]]);
is('some of the flowers recorded as planted: the set is begun and not done', (() => {
  const eng = withOps(three.eng, [{ before: late, after: { ...late, done: { field: DAY } } }]), set = setsOf(eng).find(x => x.flowers.length === 3);
  return [set.begun, set.done, three.set.begun];
})(), [true, false, false]);

// crates of the crop that no number was said for keep their plants when other crates get one
const quiet = withOps(empty, [{ before: null, after: { id: 'quiet', bedId: BED, cropId: STOCK.cropId, varietyId: STOCK.id, date: '2027-05-03', ft: 8 } }]), counted = eng => eng.calc(eng.planting('quiet')).plants, beside = put(quiet, null, fresh([flower(STOCK, { per: 2 })], 2));
is('the number then stays on the new crates alone', [counted(beside.eng), beside.eng.crop(STOCK.cropId).netPer || null, plants(beside)], [counted(quiet), null, [48]]);

const abreast = E.create({ ...three.eng.plan, beds: three.eng.plan.beds.map(b => (b.id === BED ? { ...b, potLayout: { gapFt: Job.APART, across: 2, columns: 4, aisleFt: 2 } } : b)) }, Lib);
is('two abreast under one net: the drawing has as many plants as the plan counts', drawn({ eng: abreast, set: setsOf(abreast)[0] }).reduce((a, b) => a + b, 0), setsOf(abreast)[0].flowers.reduce((n, f) => n + abreast.calc(f.p).plants, 0));

console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, check: `crate job, ${path.basename(path.dirname(planFile))}`, failed: fail }));
