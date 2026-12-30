'use strict';
/* The sowings of one crop (js/cropsowings.js): the weeks with nothing to pick, what fills them in beds, towers and crates, that nothing is
 * booked twice, that the Forecast then counts what was said, and the changes that move or take out a sowing already planned.
 * usage: node cropsowings_test.cjs <app-dir> <plan.json (backup or shipped)> */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Shape = req('planshape.js'), F = req('forecast.js'), Towers = req('towerjob.js'), Crop = req('cropsowings.js');
const results = [], fail = [], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const is = (name, got, want) => {
  results.push(name);
  if (!same(got, want)) fail.push(`${name}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 700));
};
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const TODAY = '2027-01-05', YEAR = 2027, iso = E.d2s, day = E.s2d;
const make = plan => E.create(plan, Lib), open = (eng, today = TODAY, more = {}) => Crop.read(eng, { year: YEAR, today, ...more });
const withPlantings = (plan, change) => ({ ...plan, plantings: change(plan.plantings) });
/** The plan with a proposal or a change in it, as the planner would then keep it. */
const kept = (eng, got) => {
  const gone = new Map((got.ops || []).filter(o => o.before).map(o => [o.before.id, o.after])), added = got.sowings ? got.sowings.map(s => s.p) : got.ops.filter(o => !o.before).map(o => o.after);
  return make({ ...eng.plan, plantings: [...eng.plan.plantings.map(p => (gone.has(p.id) ? gone.get(p.id) : p)).filter(Boolean), ...added], ...(got.run ? { runs: [...(eng.plan.runs || []), got.run] } : {}) });
};
const haveOf = (eng, id) => {
  const model = F.build(eng, { year: YEAR, use: 'commercial' }), row = model.rows.filter(r => r.cropId === id).sort((a, b) => !!a.thing - !!b.thing || b.total - a.total)[0];
  return F.periods(model, 'week').map(w => (row ? F.sum(row.days, w.i0, w.i1) : 0));
};
const round = list => list.map(n => Math.round(n * 100) / 100), plus = (a, b) => round(a.map((n, k) => n + b[k]));
const twice = (eng, ids) => ids.filter(id => eng.conflicts(eng.planting(id)).length).length, idsOf = p => p.sowings.flatMap(s => s.list.map(x => x.p.id));
const inGap = (page, g) => page.weeks.map((w, k) => k).filter(k => iso(page.weeks[k].start) >= g.from && iso(page.weeks[k].end) <= g.to);
const eng = make(core), page = open(eng), garden = bedId => eng.bedOf(bedId).gardenId;

// ── the crops ──
const crops = page.crops();
is('a crop has one row, and each week has what the Forecast has', [new Set(crops.map(c => c.id)).size, ...['beet', 'kale', 'lettuce_head'].map(id => same(round(page.crop(id).have), round(haveOf(eng, id))))], [crops.length, true, true, true]);
is('a gap is three weeks or more with none, between its first picking and its last', crops.flatMap(c => c.gaps.map(g => [c, g])).filter(([c, g]) => inGap(page, g).length < 3 || inGap(page, g).some(k => c.have[k] > 0) || g.from < iso(c.first) || g.to > iso(c.last)).length, 0);
is('every week with none between them is a gap or a rest', crops.filter(c => {
  const none = page.weeks.map((w, k) => k).filter(k => page.weeks[k].start > c.first && page.weeks[k].end < c.last && !(c.have[k] > 1e-6));
  return none.some(k => !c.gaps.some(g => inGap(page, g).includes(k)) && !c.rests.some(r => page.weeks[k].start >= r.from && page.weeks[k].end <= r.to));
}).map(c => c.name), []);
{
  // nine parts of a crop's beds packed as another thing, which then comes to more than the crop's own line
  const plain = crops.find(c => c.kinds.bed && c.list.every(x => !eng.yieldOf(x.p, x.r).own)), sell = { [plain.id]: { things: { 't-b': { id: 't-b', n: 1, name: 'Small ones', from: 'bed', unit: 'lb', price: 5, yield: 90, share: 90 } } } };
  const two = open(make({ ...core, assumptions: { v: 1, crops: {}, varieties: {}, sell } })), rows = two.model.rows.filter(r => r.cropId === plain.id), own = rows.find(r => !r.thing);
  is('a crop sold as two things is one row, its own line', [rows.length, rows.some(r => r.thing && r.total > own.total), two.crops().filter(c => c.id === plain.id).map(c => [c.thing, c.unit])], [2, true, [['', own.unit]]]);
}
is('beets run out in the summer', page.crop('beet').gaps, [{ from: '2027-07-19', to: '2027-08-08' }]);
is('of a gap that has begun only what is left of it is named, and one that is over is not', [open(eng, '2027-07-28').crop('beet').gaps, open(eng, '2027-08-09').crop('beet').gaps], [[{ from: '2027-07-26', to: '2027-08-08' }], []]);
is('weeks too hot for the crop are a rest and no gap', page.crop('kohlrabi').rests.filter(r => r.hot).map(r => [iso(r.from), iso(r.to)]), [['2027-06-28', '2027-08-15']]);
{
  const sort = page.crop('kohlrabi').grown.id, hardy = open(make({ ...core, varieties: core.varieties.map(v => (v.id === sort ? { ...v, summerOK: true } : v)) })), c = hardy.crop('kohlrabi');
  is('unless the variety grown stands the summer: they are a gap then, and count as weeks to fill', [c.rests.filter(r => r.hot).length, c.gaps[0].from <= '2027-06-28', hardy.propose('kohlrabi', { kind: 'bed', from: '2027-07-05', to: '2027-08-01' }).rate > 0], [0, true, true]);
}

// ── beds ──
const gapOf = id => ({ kind: 'bed', ...page.crop(id).gaps[0] }), ask = gapOf('cabbage'), full = page.propose('cabbage', ask), put = kept(eng, page.add('cabbage', ask));
is('a gap in beds is filled: no week of it is left empty', [full.open, inGap(page, ask).every(k => full.own[k] > 0), full.sowings.length > 1], [0, true, true]);
is('and with one sowing fewer a week would be', page.propose('cabbage', { ...ask, n: full.sowings.length - 1 }).open > 0, true);
is('what it adds is what the Forecast counts once it is in the plan', round(haveOf(put, 'cabbage')), plus(page.crop('cabbage').have, full.own));
is('it comes to what its sowings give', [Math.round(full.units * 100), Math.round(full.worth)], [Math.round(full.sowings.reduce((n, s) => n + s.units, 0) * 100), Math.round(full.units * page.crop('cabbage').price)]);
is('no bed is booked twice, and every record is sound', [twice(put, idsOf(full)), Shape.why(put.plan)], [0, '']);
is('all are sown from today on, in the order they are sown', [full.sowings.every(s => iso(s.sow) >= TODAY), same(full.sowings.map(s => iso(s.sow)), full.sowings.map(s => iso(s.sow)).sort())], [true, true]);
is('it goes in as one succession, each sowing marked with it', (got => [got.run && got.run.cropId, (got.sowings || []).filter(s => got.run && s.p.run.id === got.run.id).length])(page.add('cabbage', ask)), ['cabbage', full.sowings.length]);
const places = page.places('cabbage').filter(g => g.kind === 'bed');
is('its own gardens come first', places.map(g => g.own), [...places.map(g => g.own)].sort((a, b) => b - a));
const only = places[places.length - 1].id, one = page.propose('beet', { ...gapOf('beet'), off: places.map(g => g.id).filter(id => id !== only) });
is('a garden left out is not planted, and with none left it says to choose one', [[...new Set(one.sowings.map(s => garden(s.beds[0])))], page.propose('beet', { ...gapOf('beet'), off: places.map(g => g.id) }).error], [[only], 'Choose a garden.']);
const later = open(eng, '2027-06-20').propose('cabbage', ask);
is('late in the year nothing is offered that should have been sown already', later.sowings.every(s => iso(s.sow) >= '2027-06-20') && later.open > 0, true);
// a crop whose first empty weeks no sowing can reach: spring comes too late for them
const slow = crops.find(c => c.gaps[0] && c.gaps[0].from === '2027-07-05' && c.unit === 'each' && c.kinds.bed), rest = page.propose(slow.id, gapOf(slow.id)), reach = rest.sowings[0].first;
is('where the first weeks are past helping the rest are filled with no hole, and those are named', [rest.open, rest.missed.map(iso), E.dayDiff(reach, rest.missed[0]) < 14], [inGap(page, slow.gaps[0]).filter(k => page.weeks[k].end < reach).length, ['2027-07-05'], true]);
const early = page.propose('beet', { ...gapOf('beet'), from: '2027-06-21', n: 1 }), asked = page.weeks.map((w, k) => k).filter(k => iso(page.weeks[k].start) >= '2027-06-21' && iso(page.weeks[k].end) <= '2027-08-08');
is('weeks that have some to pick already count with what they have', Math.round(early.rate * 100), Math.round(asked.reduce((n, k) => n + page.crop('beet').have[k] + early.own[k], 0) / asked.length * 100));
const less = page.propose('cabbage', { ...ask, n: full.sowings.length, out: [2] });
is('a sowing left out is gone, the others keep their days', less.sowings.map(s => [s.n, iso(s.sow)]), full.sowings.filter(s => s.n !== 2).map(s => [s.n, iso(s.sow)]));
const usual = page.propose('beet', gapOf('beet')), amount = page.propose('beet', { ...gapOf('beet'), want: usual.rate * 2 });
is('an amount a week takes as many sowings as reach it', [amount.sowings.length > usual.sowings.length, amount.rate >= usual.rate * 2 * 0.999, amount.short < 0.05], [true, true, true]);
is('an amount no garden can give says what is missing', (x => x.short > 0 && Math.abs(x.short + x.rate - 1e6) < 1e-3)(page.propose('beet', { ...gapOf('beet'), want: 1e6 })), true);
// a bed grown for the farm's own table is no place for what is sold
{
  const bed = usual.sowings[0].beds[0], home = make({ ...core, beds: core.beds.map(b => (b.id === bed ? { ...b, use: 'personal' } : b)) }), x = open(home).propose('beet', gapOf('beet'));
  is('a bed for personal use is not taken', [x.open, x.sowings.some(s => s.beds.includes(bed))], [0, false]);
}

// two beds left, and the second free six days too late for the second of two sowings: a third number of them falls on days that it can take
{
  const g = gapOf('kohlrabi'), [a, b] = page.propose('kohlrabi', g).sowings, grows = new Set(page.crop('kohlrabi').list.map(x => x.p.bedId)), two = new Set([a.beds[0], b.beds[0]]), held = eng.plan.plantings.find(p => p.cropId === 'radish' && eng.spaceKind(eng.bedOf(p.bedId)) === 'bed');
  const date = iso(E.addDays(b.plant, -6 - E.dayDiff(eng.calc(held).last, day(held.date)))), beds = core.beds.map(x => (two.has(x.id) || grows.has(x.id) || eng.spaceKind(eng.bedOf(x.id)) !== 'bed' ? x : { ...x, use: 'personal' }));
  const tight = open(make({ ...core, beds, plantings: [...core.plantings, { ...held, id: 'test-held', bedId: b.beds[0], date, run: undefined }] })), x = tight.propose('kohlrabi', g);
  is('where one sowing finds no bed another number of them is tried', [tight.propose('kohlrabi', { ...g, n: 2 }).open, x.open, x.sowings.length, x.n > x.sowings.length], [1, 0, 2, true]);
}

// ── set by hand ──
const [s1, s2] = full.sowings, n = full.sowings.length, beds1 = page.fits('cabbage', { ...ask, n }, s1.n), hand = (id, asked, moved) => page.propose(id, { ...asked, n, moved });
is('a sowing may stand in the bed it has and in others, never in one another sowing or crop holds', [beds1.has(s1.beds[0]), beds1.size > 1, [...beds1].filter(bedId => {
  const p = { ...s1.list[0].p, id: 'try', bedId }, on = make(withPlantings(core, list => [...list, ...full.sowings.filter(s => s !== s1).map(s => s.list[0].p), p]));
  return on.conflicts(on.planting('try')).length;
})], [true, true, []]);
const other = [...beds1].find(b => b !== s1.beds[0]), moved = hand('cabbage', ask, { [s1.n]: { date: iso(E.addDays(s1.plant, 3)), bedId: other } }), at = moved.sowings.find(s => s.n === s1.n);
is('put in another bed three days later, it is there, still one of the same succession, and the others stay', [at.beds[0], E.dayDiff(at.plant, s1.plant), at.why || '', at.list[0].p.run.id === moved.run.id, moved.sowings.filter(s => s.n !== s1.n).map(s => s.beds[0])], [other, 3, '', true, full.sowings.filter(s => s !== s1).map(s => s.beds[0])]);
is('and the plan then holds it with no bed booked twice', twice(kept(eng, page.add('cabbage', { ...ask, n, moved: { [s1.n]: { bedId: other } } })), idsOf(hand('cabbage', ask, { [s1.n]: { bedId: other } }))), 0);
const busy = eng.plan.beds.find(b => eng.spaceKind(b) === 'bed' && b.gardenId === garden(s1.beds[0]) && eng.holders(b, s1.plant, s1.last).length).id, no = hand('cabbage', ask, { [s1.n]: { bedId: busy } }).sowings.find(s => s.n === s1.n);
is('put where it has no room it stays where it was and says why', [no.beds[0], !!no.why], [s1.beds[0], true]);
is('nor does it go where the sowing beside it stands', (s => [s.beds[0], !!s.why])(hand('cabbage', ask, { [s1.n]: { bedId: s2.beds[0] } }).sowings.find(s => s.n === s1.n)), [s1.beds[0], true]);
is('two sowings may change places', hand('cabbage', ask, { [s1.n]: { bedId: s2.beds[0] }, [s2.n]: { bedId: other } }).sowings.filter(s => s.n === s1.n || s.n === s2.n).map(s => [s.beds[0], s.why || '']), [[s2.beds[0], ''], [other, '']]);
const sort = eng.varietiesOf('cabbage').find(v => v.id !== (s1.list[0].p.varietyId || ''));
is('another variety is taken', hand('cabbage', ask, { [s1.n]: { varietyId: sort.id } }).sowings.find(s => s.n === s1.n).list[0].p.varietyId, sort.id);

// ── before the first picking and after the last ──
const fennel = page.crop('fennel'), long = page.lasts('fennel', 'bed');
const after = page.propose('fennel', { kind: 'bed', way: 'later', n: 2, from: iso(E.addDays(fennel.last, 1)), to: iso(E.addDays(fennel.last, 2 * long)) }), before = page.propose('fennel', { kind: 'bed', way: 'earlier', n: 1, from: iso(E.addDays(fennel.first, -long)), to: iso(E.addDays(fennel.first, -1)) });
is('later goes on after the last picking, with no day between', [after.sowings.length, E.dayDiff(after.sowings[0].first, fennel.last), E.dayDiff(after.sowings[1].first, after.sowings[0].last)], [2, 1, 1]);
is('earlier is picked before the first', [before.sowings.length, before.sowings[0].first < fennel.first], [1, true]);

// ── towers and crates ──
{
  // a month without lettuce in towers, whose towers then stand open
  const gone = p => p.cropId === 'lettuce_head' && p.date >= '2027-05-20' && p.date <= '2027-07-01', bare = make(withPlantings(core, list => list.filter(p => !gone(p) && !(p.cropId === 'lettuce_head' && eng.spaceKind(eng.bedOf(p.bedId)) !== 'tower'))));
  const on = open(bare), c = on.crop('lettuce_head'), g = c.gaps[0], few = { kind: 'tower', ...g, each: 2 }, x = on.propose(c.id, few), set = kept(bare, on.add(c.id, few));
  const day0 = on.propose(c.id, { kind: 'tower', ...g });
  is('a gap in towers is filled a day of towers at a time', [!!g, x.open, x.sowings.every(s => s.count === x.each && s.beds.length === s.count)], [true, 0, true]);
  is('unasked, a sowing takes as many towers as the day nearest to the gap, and the weeks with too few open are named', [day0.each === new Set(c.kinds.tower.filter(q => q.p.date === '2027-05-19').map(q => q.p.bedId)).size, day0.open === day0.missed.length, day0.sowings.every(s => s.count === day0.each)], [true, true, true]);
  const stands = Towers.read(set, x.sowings[0].list[0].p.date).towers;
  is('no tower is booked twice, and the Forecast counts what was said', [x.sowings.flatMap(s => s.list).filter(({ p }) => set.holders(set.bedOf(p.bedId), set.occupancyFrom(p, set.calc(p)), set.occupancyThrough(p, set.calc(p)), p.id).some(h => h.date !== p.date)).length, round(haveOf(set, c.id)), Shape.why(set.plan)], [0, plus(c.have, x.own), '']);
  is('the towers are as full as those they were copied from', stands.every(t => t.parts.length > 0), true);
  const soon = open(bare, '2027-05-20').propose(c.id, few);
  is('once the first towers should have been sown, the others still are, none before today', [soon.sowings.length > 0, soon.sowings.length < x.sowings.length, soon.sowings.every(s => iso(s.sow) >= '2027-05-20')], [true, true, true]);
  const wide = on.propose(c.id, { ...few, n: 1 }), more = on.propose(c.id, { kind: 'tower', ...g, n: 1, each: 4 });
  is('as many towers at a time as asked for, and twice as many give twice as much', [wide.sowings[0].count, more.sowings[0].count, Math.round(more.units / wide.units)], [2, 4, 2]);
  const way = on.propose(c.id, { kind: 'tower', way: 'later', n: 2, from: iso(E.addDays(c.last, 1)), to: iso(E.addDays(c.last, 28)) });
  is('towers go on a week at a time after the last ones', way.sowings.map(s => s.first > c.last).concat(way.sowings.length === 2 && E.dayDiff(way.sowings[1].plant, way.sowings[0].plant) % 7 === 0), [true, true, true]);
  const lines = on.places(c.id).filter(q => q.kind === 'tower').map(q => q.id), other = lines.find(q => q !== garden(x.sowings[0].beds[0])), there = on.propose(c.id, { ...few, off: lines.filter(q => q !== other) });
  is('of the rows of towers one left out is not planted', [there.sowings.length > 0, there.sowings.flatMap(s => s.beds).filter(b => garden(b) !== other)], [true, []]);
  const taken = x.sowings[0].beds[0], home = open(make({ ...bare.plan, beds: bare.plan.beds.map(b => (b.id === taken ? { ...b, use: 'personal' } : b)) })).propose(c.id, few);
  is('nor is a tower for personal use, and another takes its place', [home.open, home.sowings.some(s => s.beds.includes(taken)), Math.round(home.units) === Math.round(x.units)], [0, false, true]);
  // the first tower of every day is marked for the farm's own table, the bed it stands in is not
  const firsts = new Set([...new Set(bare.plan.plantings.map(p => p.date))].map(d => Towers.read(bare, d).towers.find(t => t.parts.some(q => q.p.cropId === c.id))?.parts.find(q => q.p.cropId === c.id).p.id));
  const own = open(make(withPlantings(bare.plan, list => list.map(p => (firsts.has(p.id) ? { ...p, use: 'personal' } : p))))).propose(c.id, { ...few, each: 1 });
  is('a planting for personal use is not planted again to be sold', [own.sowings.length > 0, own.sowings.every(q => q.units > 0 && q.list.every(z => z.p.use !== 'personal'))], [true, true]);
  const s = on.next(c.id).find(q => q.kind === 'tower' && q.count > 1), step = on.move(s.ids, 1);
  is('a day of towers is one sowing, and moves as one', [s.count, new Set(s.list.map(q => q.p.date)).size, step.why || new Set(step.ops.map(o => o.after.date)).size], [s.beds.length, 1, step.why ? step.why : 1]);
}
{
  const c = page.crop('scallion'), g = { kind: 'containers', ...c.gaps[0] }, x = page.propose('scallion', g), set = kept(eng, page.add('scallion', g));
  is('a gap in crates is filled, and the Forecast counts it', [x.open, round(haveOf(set, 'scallion')), Shape.why(set.plan)], [0, plus(c.have, x.own), '']);
  is('the crates are planted outdoors in their own group', [...new Set(x.sowings.flatMap(s => s.beds.map(b => eng.spaceKind(eng.bedOf(b)))))], ['containers']);
  // the planting picked nearest to the gap stands in round pots instead
  const near = [...c.kinds.containers].sort((a, b) => Math.abs(E.dayDiff(a.r.first, day(g.from))) - Math.abs(E.dayDiff(b.r.first, day(g.from))))[0].p, group = core.beds.find(b => b.id === near.bedId), boxes = core.containers;
  const pots = make({ ...core, beds: [...core.beds, { ...group, id: 'round-pots', bed: `${group.bed} round`, ct: 'round-pot' }], containers: [...boxes, { ...boxes[0], id: 'round-pot', name: 'Round pot', shape: 'round', diam: 12 }], plantings: core.plantings.map(p => (p.id === near.id ? { ...p, bedId: 'round-pots' } : p)) }), y = open(pots).propose('scallion', g);
  is('beside round pots the crates are what is planted again', [y.error || '', y.sowings.length > 0, y.sowings.some(s => s.beds.includes('round-pots'))], ['', true, false]);
}

// ── what is planned already ──
const next = page.next('beet'), first = next[0], total = Math.round(page.crop('beet').total);
is('every sowing not begun is there, the first first, and they come to the whole crop', [next.length, same(next.map(s => iso(s.sow)), next.map(s => iso(s.sow)).sort()), Math.round(next.reduce((k, s) => k + s.units, 0))], [page.crop('beet').list.length, true, total]);
is('one that is past or on record is not among them', [open(eng, iso(E.addDays(first.sow, 1))).next('beet').some(s => s.ids[0] === first.ids[0]), open(make(withPlantings(core, list => list.map(p => (p.id === first.ids[0] ? { ...p, done: { sow: '2027-01-04' } } : p))))).next('beet').some(s => s.ids[0] === first.ids[0])], [false, false]);
const free = next.find(s => !page.move(s.ids, 1).why), slid = page.move(free.ids, 1), then = make(slid.next.plan);
is('a day later moves its sowing and its picking by a day, and nothing else of it', [slid.ops.length, then.calc(then.planting(free.ids[0])).field.getTime() - E.addDays(free.plant, 1).getTime(), same({ ...slid.ops[0].after, date: 0, sowOn: 0 }, { ...slid.ops[0].before, date: 0, sowOn: 0 }), twice(then, free.ids)], [1, 0, true, 0]);
{
  const own = '2027-03-01', set = open(make(withPlantings(core, list => list.map(p => (p.id === free.ids[0] ? { ...p, sowOn: own } : p))))), step = set.move(free.ids, 1);
  is('a sowing day of its own goes along', step.ops ? step.ops[0].after.sowOn : step.why, '2027-03-02');
}
is('out of its season it does not go', (x => [!!x.why, !!x.ops, !!x.held])(page.move(first.ids, -60)), [true, false, false]);
// one that is out of its season already goes toward it and never further from it
is('a sowing out of its season is moved only back toward it', [['kale', '2027-10-18'], ['bean_bush', '2027-04-26']].map(([id, on]) => [-1, 1].map(k => !!page.move(page.next(id).find(s => s.list[0].p.date === on).ids, k).ops)), [[true, false], [false, true]]);
is('crates planted on one day in one group are counted together', page.next('snapdragon').filter(s => s.kind === 'containers').map(s => [s.count, s.list.length > 1]).slice(0, 1), [[4, true]]);
const past = page.move(first.ids, -E.dayDiff(first.sow, day(TODAY)) - 1);
is('it is never set before today', [past.why, !!past.ops], ['It would have to be sown before today.', false]);
const hit = [...Array(120)].map((_, k) => page.move(first.ids, k + 1)).find(x => x.held);
is('where another planting has the bed it says whose, and does not move', [!!hit, hit && hit.held.bedId, hit && !!hit.ops], [true, first.beds[0], false]);
const begun = make(withPlantings(core, list => list.map(p => (p.id === first.ids[0] ? { ...p, done: { sow: '2027-01-04' } } : p)))), work = open(begun);
is('one with work on record is not moved or taken out', [work.move(first.ids, 1).why, work.takeOut(first.ids).why], ['Work on it is recorded already.', 'Work on it is recorded already.']);
const out = kept(eng, page.takeOut(first.ids));
is('taken out, it is gone and all the rest stays', [out.planting(first.ids[0]) || null, out.plan.plantings.length, Shape.why(out.plan)], [null, core.plantings.length - first.ids.length, '']);
is('one that is no longer in the plan is not moved', [page.move(['no-such'], 1).why, page.takeOut(['no-such']).why], ['It is not in the plan any more.', 'It is not in the plan any more.']);
// two crops in the same towers: moved with the crop, named with it, and left when only the crop is taken out
{
  const s = page.next('lettuce_head').find(q => q.kind === 'tower'), p = s.list[0].p, mate = { ...p, id: 'test-mate', cropId: 'basil', varietyId: undefined, net: undefined }, both = make(withPlantings(core, list => [...list.filter(q => q.id !== p.id), { ...p, plants: 10 }, { ...mate, plants: 5 }])), on = open(both), t = on.next('lettuce_head').find(q => q.ids.includes(p.id));
  const step = [1, -1, 2, -2, 7, -7].map(k => on.move(t.ids, k)).find(x => x.ops);
  is('what shares its towers is named and goes along, and stays when only the crop is taken out', [t.others, !!step && step.ops.some(o => o.after.id === 'test-mate'), on.takeOut(t.ids).ops.some(o => o.before.id === 'test-mate')], [['basil'], true, false]);
}

console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, check: `sowings of a crop, ${path.basename(path.dirname(planFile))}`, failed: fail }));
