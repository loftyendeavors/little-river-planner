'use strict';
/* A bed's year (#1388, js/bedyear.js), with no browser: what stands in a bed on a day, what comes after, whether its ground is open.
 * Every answer is held to the engine and to the planner's own openings, worked out here the long way round, bed by bed and day by day:
 *   1. what stands is what the Map draws (cropsAt): each planting with its ground, how far along it is, whether it is picked, its next date.
 *      Ground booked twice gives both; a planting longer than its bed keeps its length
 *   2. ground is open where a whole bed is an opening that three of the grower's crops fit, in a field until outdoor planting ends; a bed
 *      in its turnover days, or with too little time left, is at rest; a bed with nothing all year is open from the first field date
 *   3. what comes after is the first day on which something new goes in, or the ground comes open; in a shared bed the other half counts
 *   4. the year is those same days in order, crops that share the bed at once as one step
 *   5. a week holds what goes in, is first picked or last picked in its seven days, the first of them named, the rest counted
 *   6. the fullest day has the most feet planted, then the most beds being picked
 *   7. without towers, crates or houses, on an empty farm, and on one with a crop or two, the same questions answer
 * Every subject is found on the plan given: nothing here names a crop, a bed or a date of any plan.
 * usage: node bedyear_test.cjs <app-dir> <plan.json>
 *        node bedyear_test.cjs <app-dir> <plan.json> --figures        prints the farm's counts on nine days of its year, and checks nothing
 */
const path = require('path'), fs = require('fs');
const [app, planFile, mode] = process.argv.slice(2);
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), S = req('succession.js'), FD = req('farmdates.js'), BedYear = req('bedyear.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const clone = x => JSON.parse(JSON.stringify(x));
const D = d => (d === Infinity ? 'inf' : d && !Number.isNaN(+d) ? E.d2s(d) : String(d));
const eng = E.create(plan, Lib), Y = BedYear.of(eng), YEAR = FD.read(eng).year, JAN1 = new Date(YEAR, 0, 1);
const DAYS = E.dayDiff(new Date(YEAR, 11, 31), JAN1) + 1, dayAt = i => E.addDays(JAN1, i);

if (mode === '--figures') {
  const f = Y.fullest();
  console.log(`${Y.beds.length} beds. ${f ? `Fullest day ${D(f.on)}: ${f.feet} ft planted, ${f.picking} beds being picked` : 'Nothing planted'}`);
  console.log('day         planted  open  this week  then: a crop  open  neither');
  for (const md of ['01-21', '04-20', '05-15', '07-08', '07-23', '08-20', '09-15', '10-10', '11-22']) {
    const d = E.s2d(`${YEAR}-${md}`), here = Y.beds.map(b => Y.on(b.id, d)), next = Y.beds.map(b => Y.after(b.id, d));
    const row = [here.filter(x => x.crops.length).length, here.filter(x => x.open).length, Y.beds.filter(b => Y.week(b.id, d)).length, next.filter(x => x && !x.open).length, next.filter(x => x && x.open).length, next.filter(x => !x).length];
    console.log(`${YEAR}-${md}  ${row.map(v => String(v).padStart(7)).join('')}`);
  }
  process.exit(0);
}

const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.filter(r => r.ok).length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
const before = JSON.stringify(plan);
const spaces = plan.beds.filter(b => b.active !== false && eng.gardenOf(b) && eng.gardenOf(b).active !== false);
/** The first few places where a rule does not hold: [bed, day, what was said, what should be]. */
function hunt(list, rule, step = 1) {
  const bad = [];
  for (const b of list) for (let i = 0; i < DAYS && bad.length < 4; i += step) { const no = rule(b, dayAt(i), i); if (no) bad.push([b.id, D(dayAt(i)), ...[].concat(no)]); }
  return bad;
}
const holds = (name, bad) => check(name, bad.length === 0, bad);

// 1. what stands
const ids = list => list.map(x => (x.p || x.planting).id).join();
holds('what stands in a space on a day is what the Map draws there, towers and benches too', hunt(spaces, (b, d) => {
  const a = ids(Y.on(b.id, d).crops), z = ids(eng.cropsAt(b.id, d));
  return a !== z && [a, z];
}));
holds('each planting lies on its own ground, and is picked on the days the Map says it is', hunt(Y.beds, (b, d) => Y.on(b.id, d).crops.some(x =>
  JSON.stringify(x.place) !== JSON.stringify(eng.footprint(x.p, x.r)) || x.picking !== eng.pickingOn(x.p, x.r, d)) && 'differs'));
holds('its next date is its first pick, then its last, then none', hunt(Y.beds, (b, d) => Y.on(b.id, d).crops.map(x => {
  const w = eng.pickWindows(x.p, x.r), first = w.length && w[0][0], last = w.length && w[w.length - 1][1];
  const should = !w.length || d > last ? 'none' : d < first ? 'first ' + D(first) : 'last ' + D(last), said = x.next ? `${x.next.what} ${D(x.next.on)}` : 'none';
  return said !== should && `${x.p.id}: ${said}, not ${should}`;
}).find(Boolean)));
const annual = Y.beds.flatMap(b => eng.plantingsIn(b.id)).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && !x.p.established && !eng.neverInGround(x.p, x.r) && eng.pickWindows(x.p, x.r).length && E.dayDiff(x.r.first, x.r.field) > 20);
const grown = (x, d) => { const c = Y.on(x.p.bedId, d).crops.find(q => q.p.id === x.p.id); return c && c.grown; };
const slow = annual.filter(x => {
  const first = eng.pickWindows(x.p, x.r)[0][0], n = E.dayDiff(first, x.r.field), mid = grown(x, E.addDays(x.r.field, 10));
  return grown(x, x.r.field) !== 0 || grown(x, first) !== 1 || Math.abs(mid - 10 / n) > 1e-9;
});
check('a crop is nothing grown on the day it goes in, ten days on by ten days’ share, and full grown at its first pick', annual.length > 0 && !slow.length, slow.slice(0, 3).map(x => x.p.id));
const twice = annual.find(x => eng.isSoilBed(x.r.b) && eng.conflicts(x.p).some(c => c.p && !c.rest && +c.r.field >= +x.r.field && +c.r.field <= +x.r.last && !eng.isStandingCrop(c.p, c.r)));
const other = twice && eng.conflicts(twice.p).find(c => c.p && +c.r.field >= +twice.r.field && +c.r.field <= +twice.r.last);
check('ground booked twice gives both plantings', twice && [twice.p.id, other.p.id].every(id => Y.on(twice.p.bedId, other.r.field).crops.some(x => x.p.id === id)), twice && twice.p.id);
const long = annual.find(x => eng.overflow(x.p, x.r));
check('a planting longer than its bed keeps its length', long && Y.on(long.p.bedId, long.r.field).crops.find(x => x.p.id === long.p.id).place.a1 > eng.capOf(long.r.b), long && long.p.id);

// 2. open ground, the long way: every crop on the grower's list tried in every opening of a whole bed
const frost = E.monthDayDate(YEAR, FD.read(eng).dates.frostFirst), closes = E.monthDayDate(YEAR, FD.read(eng).dates.lastOutdoorField), field = b => eng.gardenOf(b).type === 'field';
const should = new Map(Y.beds.map(b => [b.id, []]));
for (const o of S.openings(eng, { empty: true })) {
  if (!o.whole || new Set(S.fits(eng, o, {}).map(t => t.crop.id)).size < 3) continue;
  should.get(o.bed.id).push({ from: o.from, to: field(o.bed) && closes < o.to ? closes : o.to });
}
holds('ground is open where a whole bed is, and three crops still go in and are picked; in a field until outdoor planting ends', hunt(Y.beds, (b, d) => {
  const o = Y.on(b.id, d).open, z = should.get(b.id).find(x => x.from <= d && d <= x.to);
  return (o ? D(o.to) : 'no') !== (z ? D(z.to) : 'no') && [o ? D(o.to) : 'no', z ? D(z.to) : 'no'];
}));
const few = S.openings(eng, { empty: true }).find(o => { const n = o.whole ? S.fits(eng, o, {}).length : 0; return o.whole && n < 3 && !eng.cropsAt(o.bed.id, o.from).length; });
check('ground too short for three crops is at rest', few && !Y.on(few.bed.id, few.from).open, few && few.id);
const bare = Y.beds.find(b => eng.isSoilBed(b) && field(b) && !eng.plantingsIn(b.id).length), start = bare && eng.fieldPlantingWindow(bare, YEAR).from;
check('a field bed with nothing all year is open from the first field date to the day outdoor planting ends, and at rest outside them', bare && start && !Y.on(bare.id, E.addDays(start, -1)).open && Y.on(bare.id, start).open
  && Y.on(bare.id, closes).open && !Y.on(bare.id, E.addDays(closes, 1)).open, bare && [bare.id, D(start), D(closes)]);
const turning = annual.find(x => { const next = E.addDays(x.r.last, 1); return eng.isSoilBed(x.r.b) && !eng.cropsAt(x.p.bedId, next).length && eng.occupancyThrough(x.p, x.r) >= next; });
check('a bed in its turnover days is at rest', turning && !Y.on(turning.p.bedId, E.addDays(turning.r.last, 1)).open && !Y.on(turning.p.bedId, E.addDays(turning.r.last, 1)).crops.length, turning && turning.p.id);

// 3. what comes after, found by walking on from each day: the first on which something goes in that was not there, or the ground comes open
const news = new Map(Y.beds.map(b => {
  const list = [], goes = eng.plantingsIn(b.id).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && x.p.established !== true && !eng.neverInGround(x.p, x.r));
  for (let i = 0; i < DAYS; i++) {
    const d = dayAt(i), inToday = goes.filter(x => +x.r.field === +d).map(x => x.p.id).sort().join();
    if (inToday) list.push({ i, said: `${inToday} ${D(d)}` });
    else if (should.get(b.id).some(o => +o.from === +d)) list.push({ i, said: `open ${D(d)}` });
  }
  return [b.id, list];
}));
const saidOf = n => (!n ? 'nothing' : n.open ? `open ${D(n.on)}` : `${n.crops.map(x => x.p.id).sort().join()} ${D(n.on)}`);
holds('what comes after is the first day something goes in, or the ground comes open', hunt(Y.beds, (b, d, i) => {
  const n = Y.after(b.id, d), z = news.get(b.id).find(x => x.i > i), a = n && n.on > dayAt(DAYS - 1) ? 'nothing' : saidOf(n);
  return a !== (z ? z.said : 'nothing') && [a, z ? z.said : 'nothing'];
}));
const relay = annual.find(x => eng.isSoilBed(x.r.b) && eng.plantingsIn(x.p.bedId).some(q => { const z = eng.calc(q); return z && z.field > x.r.field && z.field < x.r.last; }));
check('a crop going in beside one that still stands is what comes after', relay && Y.after(relay.p.bedId, relay.r.field) && Y.after(relay.p.bedId, relay.r.field).on < relay.r.last, relay && relay.p.id);

// 4. the year in order
holds('the year says the same as each of its days, towers too', hunt(spaces, (b, d) => {
  const steps = Y.year(b.id), here = Y.on(b.id, d), at = steps.filter(s => s.from <= d && d <= s.to);
  if (here.open) return !at.some(s => s.open && D(s.to) === D(here.open.to)) && 'open on the day, not in the year';
  if (at.some(s => s.open)) return 'open in the year, not on the day';
  if (at.length > 1 || (at.length && !here.crops.length)) return at.length > 1 ? 'two steps on one day' : 'a crop in the year on a day when nothing stands';
  return here.crops.some(x => !at.some(s => !s.open && s.crops.some(q => q.p.id === x.p.id))) && 'a crop on the day that the year leaves out';
}));
const years = Y.beds.map(b => ({ b, steps: Y.year(b.id) }));
const mixed = years.filter(({ steps }) => steps.some((s, i) => i && s.from <= steps[i - 1].to));
check('its steps are in order and never overlap: crops that share the bed at once are one step', years.some(y => y.steps.some(s => !s.open && s.crops.length > 1)) && !mixed.length, mixed.map(x => x.b.id));
const apart = years.flatMap(({ steps }) => steps.filter(s => !s.open && s.crops.length > 1)).filter(s => s.crops.some((x, i) => i && !s.crops.slice(0, i).some(q => x.r.field <= eng.shownThrough(q.p, q.r))));
check('and crops that never meet are steps of their own', !apart.length, apart.slice(0, 3).map(s => D(s.from)));

// 5. a week
const dates = b => eng.plantingsIn(b.id).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && !eng.neverInGround(x.p, x.r)).flatMap(x => {
  const w = eng.pickWindows(x.p, x.r), a = w.length && w[0][0], z = w.length && w[w.length - 1][1];
  return [...(x.p.established === true ? [] : [[+x.r.field, 'in']]), ...(a ? [[+a, 'first']] : []), ...(z && +z !== +a ? [[+z, 'last']] : [])];
});
const datesOf = new Map(Y.beds.map(b => [b.id, dates(b)]));
holds('a week holds every crop that goes in, is first picked or last picked in its seven days, the first of them said', hunt(Y.beds, (b, d) => {
  const list = datesOf.get(b.id).filter(([at]) => at >= +d && at <= +E.addDays(d, 6)).sort((x, y) => x[0] - y[0]), w = Y.week(b.id, d);
  if (!list.length || !w) return !!w !== !!list.length && [w ? w.what : 'nothing', String(list.length)];
  return (+w.on !== list[0][0] || w.more !== list.length - 1 || !list.some(([at, what]) => at === +w.on && what === w.what)) && [w.what, D(w.on), String(w.more), String(list.length)];
}));

// 6. the fullest day, every day looked at
let best = null;
for (let i = 0; i < DAYS; i++) {
  const d = dayAt(i); let feet = 0, picking = 0;
  for (const b of Y.beds) { if (eng.isSoilBed(b)) feet += eng.bedStatus(b, d).used; if (eng.cropsAt(b.id, d).some(r => eng.pickingOn(r.planting, r, d))) picking++; }
  if (!best || feet > best.feet + 1e-6 || (feet > best.feet - 1e-6 && picking > best.picking)) best = { on: d, feet, picking };
}
const full = Y.fullest();
check('the fullest day has the most feet planted, then the most beds being picked', full && D(full.on) === D(best.on) && Math.abs(full.feet - best.feet) < 1e-3 && full.picking === best.picking, [full && D(full.on), D(best.on)]);

// 7. other farms
const without = (pl, drop) => { const gone = new Set(pl.beds.filter(drop).map(b => b.id)); return { ...pl, beds: pl.beds.filter(b => !gone.has(b.id)), plantings: pl.plantings.filter(p => !gone.has(p.bedId)) }; };
const PARTS = [['towers', b => eng.isTower(b)], ['crates and pots', b => eng.isCt(b)], ['houses', b => eng.gardenOf(b).type !== 'field']];
for (const [name, drop] of [...PARTS, ['towers, crates or houses', b => PARTS.some(([, f]) => f(b))]]) {
  const e = E.create(without(clone(plan), b => drop(eng.bedOf(b.id))), Lib), y = BedYear.of(e), kept = Y.beds.filter(b => !drop(b)), f = y.fullest();
  const bad = kept.filter(b => [40, 110, 160, 204, 260, 325].some(i => ids(y.on(b.id, dayAt(i)).crops) !== ids(Y.on(b.id, dayAt(i)).crops)));
  check(`a farm without ${name} answers the same for the beds it has`, kept.length < plan.beds.length && y.beds.length === kept.length && !bad.length && f && kept.some(b => y.on(b.id, f.on).crops.length), bad.map(b => b.id));
}
const noCrop = { ...clone(plan), plantings: [], varieties: [] }, bareEng = E.create(noCrop, Lib), bareYear = BedYear.of(bareEng);
const soil = bareYear.beds.filter(b => bareEng.isSoilBed(b) && bareEng.gardenOf(b).type === 'field');
check('a farm with nothing planted and no crop of its own: every field bed is open in June, nothing follows, and no day is the fullest', soil.length > 0 && soil.every(b => bareYear.on(b.id, `${YEAR}-06-15`).open && !bareYear.after(b.id, `${YEAR}-06-15`)) && bareYear.fullest() === null);
const one = eng.isSoilBed(annual[0].r.b) ? annual[0].p : annual.find(x => eng.isSoilBed(x.r.b)).p;
const oneYear = BedYear.of(E.create({ ...noCrop, plantings: [clone(one)] }, Lib));
check('a farm with one crop still has open ground', soil.some(b => b.id !== one.bedId && oneYear.on(b.id, `${YEAR}-06-15`).open));
const empty = BedYear.of(E.create({ ...noCrop, beds: [], gardens: [] }, Lib));
check('a farm with no beds yet answers too', empty.beds.length === 0 && empty.fullest() === null && empty.work(1) === true);

// a stand: raspberries and the like go on standing after their last pick, and their ground never comes open
const stand = Y.beds.flatMap(b => eng.plantingsIn(b.id)).map(p => ({ p, r: eng.calc(p) })).find(x => x.r && eng.isStandingCrop(x.p, x.r) && eng.standsThrough(x.p, x.r) === Infinity && x.r.last < new Date(YEAR, 11, 1));
const late = stand && Y.on(stand.p.bedId, E.addDays(stand.r.last, 5));
check('a crop that stands for years goes on standing after its last pick, with nothing next', late && late.crops.some(x => x.p.id === stand.p.id && !x.picking && x.next === null && x.grown === 1) && !late.open
  && Y.year(stand.p.bedId).some(s => !s.open && s.to === Infinity), stand && stand.p.id);

// the same stand, in the ground since an earlier year, with a record for the season before, for this one and for the next
const old = stand && { ...clone(stand.p), established: true, standId: 'stand-1' }, inYear = n => ({ ...clone(old), id: `${old.id}-${n}`, date: `${YEAR + n}${old.date.slice(4)}` });
const oldYear = old && BedYear.of(E.create({ ...clone(plan), plantings: [...plan.plantings.filter(p => p.bedId !== old.bedId), inYear(-1), old, inYear(1)].map(clone) }, Lib));
const alone = old && BedYear.of(E.create({ ...clone(plan), plantings: [clone(old)] }, Lib)), eve = E.addDays(JAN1, -3), said = alone && [alone.after(old.bedId, eve), alone.week(old.bedId, eve)];
check('an established stand is there from January 1, is never said to go in or to come after, and is one crop in the year', old && ids(oldYear.on(old.bedId, JAN1).crops) === old.id
  && !hunt([eng.bedOf(old.bedId)], (b, d) => { const w = oldYear.week(b.id, d), n = oldYear.after(b.id, d); return ((w && w.what === 'in') || (n && !n.open)) && 'goes in'; }).length
  && !(said[0] && !said[0].open) && !said[1] && oldYear.year(old.bedId).length === 1 && ids(oldYear.year(old.bedId)[0].crops) === old.id, old && [ids(oldYear.on(old.bedId, JAN1).crops), oldYear.year(old.bedId).map(s => [s.open, D(s.from), s.crops && ids(s.crops)])]);

// farms of a few plantings, for what the farm given has none of: two bare field beds, and a crop of the grower's that is soon done
const bares = Y.beds.filter(b => eng.isSoilBed(b) && field(b) && !eng.plantingsIn(b.id).length);
const quick = annual.filter(x => eng.isSoilBed(x.r.b) && field(x.r.b) && !eng.isStandingCrop(x.p, x.r) && !x.r.layout).sort((a, z) => E.dayDiff(a.r.last, a.r.field) - E.dayDiff(z.r.last, z.r.field))[0];
const sowIn = (bed, date, more) => { const p = { id: `${bed.id}-${date}`, bedId: bed.id, cropId: quick.p.cropId, date, ...more }; if (quick.p.varietyId) p.varietyId = quick.p.varietyId; return p; };
const farmOf = plantings => { const e = E.create({ ...clone(plan), plantings }, Lib); return { e, y: BedYear.of(e), r: p => e.calc(p) }; };
if (bares.length < 2 || !quick) check('the plan has two bare field beds and a crop that is soon done', false);
else {
  const [one, two] = bares, spring = D(E.addDays(eng.fieldPlantingWindow(one, YEAR).to, -150)), fall = D(E.addDays(E.s2d(spring), 130)), a = sowIn(one, spring), z = sowIn(one, fall);
  const gap = farmOf([a, z]), next = gap.y.after(one.id, spring), then = next && gap.y.after(one.id, next.on);
  check('ground that comes open between two crops comes before the second, in what follows and in the year', next && next.open && next.on > gap.r(a).last && next.to < E.s2d(fall) && then && !then.open && D(then.on) === fall
    && gap.y.year(one.id).slice(0, 3).map(s => s.open).join() === 'false,true,false', [saidOf(next), saidOf(then)]);
  const day1 = sowIn(one, spring, { harvestMode: 'window', hw: 1 }), once = farmOf([day1]), w = once.y.week(one.id, once.r(day1).first);
  check('a crop picked on one day only is one job in its week', D(once.r(day1).first) === D(once.r(day1).last) && w && w.what === 'first' && w.more === 0, [w && w.what, w && w.more]);
  check('among equal days the fullest is the first being picked', D(farmOf([a]).y.fullest().on) === D(gap.r(a).first), D(farmOf([a]).y.fullest().on));
  const half = { ft: eng.capOf(one) / 2 }, left = sowIn(one, spring, half), right = sowIn(one, D(gap.r(a).last), { ...half, startFt: eng.capOf(one) / 2 }), met = farmOf([left, right]);
  check('two crops that share the bed for one day are one step', met.y.on(one.id, right.date).crops.length === 2 && met.y.year(one.id).filter(s => !s.open).length === 1, met.y.year(one.id).map(s => [s.open, D(s.from), D(s.to)]));
  const tender = eng.crops().filter(c => c.frostTender && +c.dtm > 0 && !c.micro && !eng.isPerennial(c)).sort((x, y) => x.dtm - y.dtm)[0], behindFrost = { id: 'late', bedId: one.id, cropId: tender && tender.id, date: D(E.addDays(frost, 4)) };
  const lateY = tender && farmOf([behindFrost]), none = tender && [lateY.y.after(one.id, frost), lateY.y.week(one.id, behindFrost.date), ...lateY.y.year(one.id).filter(s => !s.open)].filter(x => x && !x.open);
  check('a tender crop set out behind the first fall frost never stands, and no question says it goes in', tender && lateY.r(behindFrost).last < lateY.r(behindFrost).field && !none.length && !lateY.y.on(one.id, behindFrost.date).crops.length, tender && [tender.id, none.length]);
  const gone = D(E.addDays(E.s2d(spring), 5)), lost = farmOf([sowIn(one, spring, { failed: { on: gone, at: `${gone}T12:00:00.000Z` } }), sowIn(two, gone)]).y;
  check('a crop that failed is not counted from that day on', lost.fullest().feet <= Math.max(eng.capOf(one), eng.capOf(two)) && !lost.on(one.id, gone).crops.length && lost.on(one.id, spring).crops.length === 1, lost.fullest().feet);
  const evening = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18, 30), last = gap.y.on(one.id, evening(gap.r(a).last)), shut = gap.y.on(one.id, evening(next.to));
  check('a day with an hour on it is that day: a crop still stands on the evening of its last pick, and ground is open to the end of its last day', last.crops.length === 1 && last.crops[0].next && !!shut.open, [last.crops.length, !!shut.open]);
  // the ground between the two crops: with three crops on the grower's list that go in and are picked there it is open, with two and one that does not it is not
  const between = S.openings(gap.e, {}).find(o => o.bed.id === one.id && o.whole && +o.from === +next.on), all = S.candidates(eng, false).filter(c => c.id !== quick.p.cropId);
  const goes = all.filter(c => S.tryCrop(gap.e, between, c).ok), not = all.filter(c => !S.tryCrop(gap.e, between, c).ok), self = S.tryCrop(gap.e, between, eng.crop(quick.p.cropId)).ok ? 1 : 0;
  const listed = list => !!BedYear.of(E.create({ ...clone(plan), plantings: [a, z], varieties: [...plan.varieties.filter(v => v.id === quick.p.varietyId), ...list.map((c, i) => ({ id: 'v' + i, cropId: c.id, name: 'V' + i }))] }, Lib)).on(one.id, next.on).open;
  check('three crops that fit make open ground, two do not', goes.length > 2 && not.length > 0 && listed(goes.slice(0, 3 - self)) && !listed([...goes.slice(0, 2 - self), not[0]]), [goes.length, not.length, self]);
}

// a tower cut and planted again on one day
const site = plan.plantings.find(p => eng.isTower(eng.bedOf(p.bedId)) && eng.calc(p) && !p.established && !p.failed);
const cycle = site && { ...clone(site), harvestMode: 'window', hw: 1, turnover: 0, towerCycle: { v: 1, days: 28, replantSameDay: true } }, cut = cycle && farmOf([cycle]).r(cycle).last;
const towers = cycle && farmOf([cycle, { ...clone(cycle), id: 'cycle-2', date: D(cut) }]).y, there = towers && towers.on(site.bedId, cut).crops;
check('a tower cut and planted again on one day holds the new round that day, a step of its own in the year', there && ids(there) === 'cycle-2' && towers.year(site.bedId).length === 2 && +towers.year(site.bedId)[0].to === +E.addDays(cut, -1),
  towers && [ids(there), towers.year(site.bedId).map(s => [D(s.from), D(s.to)])]);

// how it is asked
const some = Y.beds.find(b => eng.plantingsIn(b.id).length);
check('a date in words is that day', JSON.stringify(Y.on(some.id, new Date(YEAR, 6, 1))) === JSON.stringify(Y.on(some.id, `${YEAR}-07-01`)));
const other2 = E.create(clone(plan), Lib), read = BedYear.of(other2); let turns = 0;
while (!read.work(1) && turns < 5000) turns++;
check('it can be read ahead a little at a time, to the same answers', turns > 3 && turns < 5000 && read.work(1) && Y.beds.every(b => saidOf(read.after(b.id, dayAt(120))) === saidOf(Y.after(b.id, dayAt(120)))), turns);
check('one reader for an engine, a new one for a new engine', BedYear.of(eng) === Y && read !== Y);
check('nothing of the plan is changed by asking', JSON.stringify(plan) === before);
finished = true;
