/* Step 5b, the nursery, with no browser: benches of three kinds and their edits, the room on each kind of bench,
 * hardening off going outside, how a live tray is sown and what that does to seed, what a season uses, and that the
 * build by itself moves nothing.
 * usage: node step5b_test.cjs <app-dir> <plan.json> [dir holding the previous build's js]
 */
'use strict';
const path = require('path'), fs = require('fs');
const [app, planFile, oldDir] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
const req = (dir, f) => require(path.join(dir, f));
const Lib = req(app, 'js/library.js'), E = req(app, 'js/engine.js'), IO = req(app, 'js/planio.js'), SL = req(app, 'js/seedlib.js'), N = req(app, 'js/nursery.js'), T = req(app, 'js/trays.js'), W = req(app, 'js/week.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(plan, Lib), year = +plan.settings.year, P = plan.plantings;
const iso = d => E.d2s(d), near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const days = function* () { for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = E.addDays(d, 1)) yield d; };
const throws = fn => { try { fn(); return null; } catch (e) { return e.message || 'threw'; } };
let seq = 0; const uid = () => 'new-' + (++seq);
const withNursery = n => E.create({ ...plan, nursery: n }, Lib);
const STANDS = ['live', 'tray', 'rockwool', 'pot', 'crate'];

// ── 1. the build by itself moves nothing ──
if (oldDir) {
  // the plantings the frost cuts (E2c) are held at their last day, which the build before knows no other way (tests/frost_held.cjs)
  // and the plantings bought in (N2) are left out on both sides: the build before sows them (tests/bought_held.cjs)
  const E0 = require(path.join(oldDir, 'engine.js')), SL0 = require(path.join(oldDir, 'seedlib.js')), base = require('./bought_held.cjs').held(E, Lib, plan, E0.create(plan, Lib)), eng0 = E0.create(base, Lib), now = E.create(require('./frost_held.cjs').held(E, Lib, base, eng0), Lib);
  const normOld = require('./material_held.cjs').normalizeOld;
  const differ = [];
  for (const p of base.plantings) {
    const a = now.calc(now.planting(p.id)), b = normOld(eng0, p, eng0.calc(p));
    if (!a !== !b) { differ.push(p.id); continue; }
    if (!a) continue;
    const row = (e, r, D) => [r.sow, r.field, r.first, r.last, e.potUpDate(r), e.hardenStart(r), r.out].map(x => (x ? D.d2s(new Date(x)) : '')).join(',') + '|' + [r.plants, r.seeds, r.seedG, r.cells, r.trays, r.bulbs].join(',');
    if (row(now, a, E) !== row(eng0, b, E0)) differ.push(p.id);
  }
  check('every planting has the dates, the seed, the cells and the trays it had in the build before', differ.length === 0, differ.slice(0, 5));
  const off = [];
  const oldRoundsWool = [...days()].every(d => near(eng0.benchDay(d).rockwool, eng0.traysOn(d).carriers, 1e-9));
  for (const d of days()) {
    const a = now.benchDay(d), b = eng0.benchDay(d);
    const same = oldRoundsWool
      ? ['total', 'cap', 'over', 'floorCrates', ...STANDS].every(k => near(a[k], b[k], 1e-9))
      : ['cap', 'floorCrates', 'live', 'tray', 'pot', 'crate'].every(k => near(a[k], b[k], 1e-9))
        && near(a.total - a.rockwool, b.total - b.rockwool, 1e-9)
        && near(a.rockwool, now.traysOn(d).carriers, 1e-9);
    if (!same) off.push(iso(d));
  }
  check('the benches hold what they held, and carry what they carried, on every day of the year', off.length === 0 && now.heatedTraySpaces() === eng0.heatedTraySpaces(), off.slice(0, 5));
  const rows = (lib, e) => lib.required(e).rows.filter(r => r.total > 0 || r.toSow > 0).map(r => [r.key, r.unit, r.total, r.toSow, r.trays].join('|')).join('\n');
  check('seeds required are the same, row for row and unit for unit, wherever anything is counted', rows(SL, now) === rows(SL0, eng0));
  const tr = e => { const out = []; for (const d of days()) { const u = e.traysOn(d); out.push([u.carriers, u.live, ...u.plug.map(t => t.id + ':' + t.n)].join(',')); } return out.join('\n'); };
  check('the trays in use on every day are the same', tr(now) === tr(eng0));
}

// ── 2. the room on each kind of bench ──
const fig = N.season(eng, year), list = eng.benchList();
check('a bench is under heat, under cover without heat, or outside, and every bench of the plan is one of them', list.length > 0 && list.every(b => N.KIND_IDS.includes(b.kind)) && N.KINDS.length === 3 && N.KIND_IDS.join() === 'heated,unheated,outside');
check('the room of a kind is the sum of its benches in use', N.KIND_IDS.every(k => fig.room[k] === list.filter(b => b.active && b.kind === k).reduce((n, b) => n + b.cap, 0)) && fig.room.heated === eng.heatedTraySpaces());
{
  let bad = [];
  for (const d of days()) { const r = eng.benchDay(d), sum = N.KIND_IDS.reduce((n, k) => n + r.pools[k].used, 0); if (!near(sum, r.total)) bad.push(iso(d)); for (const s of STANDS) if (!near(N.KIND_IDS.reduce((n, k) => n + r.pools[k][s], 0), r[s])) bad.push(iso(d) + s); }
  check('on every day, what stands on the three kinds of bench adds up to what stands under cover, kind by kind', bad.length === 0, bad.slice(0, 5));
}
const allHeated = list.every(b => b.kind === 'heated');
if (allHeated) {
  let bad = [];
  for (const d of days()) { const r = eng.benchDay(d); if (!near(r.pools.heated.used, r.total, 1e-12) || r.pools.outside.used || r.pools.unheated.used || !near(r.over, Math.max(0, r.total - r.cap), 1e-12)) bad.push(iso(d)); }
  check('with every bench under heat, everything stands under heat, hardening off included', bad.length === 0 && fig.shown.join() === 'heated' && fig.hardening.inside === fig.hardening.most, bad.slice(0, 3));
}
check('hardening off is found: some seedlings harden on some day, and none before its own hardening day', fig.hardening.most > 0 && [...days()].every(d => eng.benchDay(d).items.every(it => !it.harden || (eng.hardenStart(it.r) && d >= eng.hardenStart(it.r) && d < it.r.field))), fig.hardening);
check('tower seedlings and live trays never harden off', [...days()].every(d => eng.benchDay(d).items.every(it => !it.harden || (it.kind !== 'rockwool' && it.kind !== 'live'))));

// a bench outside, and one without heat
const most = fig.hardening.most, mostDay = fig.hardening.on;
const add = (n, change) => { const made = N.addBench(n, { uid }); return N.setBench(made.nursery, made.bench.id, change); };
{
  const small = Math.max(1, Math.floor(most / 3)), cool = Math.max(1, Math.floor(most / 4));
  const n1 = add(plan.nursery, { kind: 'outside', holds: small, name: 'Table outside' }), e1 = withNursery(n1), r1 = e1.benchDay(mostDay), r0 = eng.benchDay(mostDay);
  check('a bench outside takes what hardens off, up to what it holds, and that much leaves the heat', near(r1.pools.outside.used, Math.min(most, small)) && near(r1.pools.heated.used, r0.total - Math.min(most, small)) && r1.pools.outside.over === 0 && near(r1.total, r0.total), { out: r1.pools.outside.used, small, most });
  check('without outdoor starts only hardening seedlings stand outside', [...days()].every(d => { const r = e1.benchDay(d); return r.pools.outside.used <= r.harden + 1e-9 && r.pools.outside.live === 0 && r.pools.outside.rockwool === 0 && r.pools.outside.used <= r.pools.outside.cap + 1e-9; }));
  const n2 = add(n1, { kind: 'unheated', holds: cool, name: 'Cold bench' }), e2 = withNursery(n2), r2 = e2.benchDay(mostDay);
  check('with unheated benches too, what hardens off goes there first, then outside, and only what fits on neither stays under heat', near(r2.pools.unheated.used, Math.min(most, cool)) && near(r2.pools.outside.used, Math.min(most - cool, small)) && near(r2.pools.heated.used, r0.total - Math.min(most, cool) - Math.min(most - cool, small)) && near(r2.hardenIn, most - cool - Math.min(most - cool, small)) && most > cool + small, { r2: r2.pools, most, small, cool });
  {
    const roomy = add(n1, { kind: 'unheated', holds: Math.ceil(most) + 10, name: 'Roomy cold bench' }), r5 = withNursery(roomy).benchDay(mostDay);
    check('with room enough on the unheated benches, nothing that hardens off goes outside', near(r5.pools.unheated.used, most) && r5.pools.outside.used === 0 && near(r5.hardenIn, 0));
  }
  check('an unheated bench is not counted in the room under heat', e2.heatedTraySpaces() === eng.heatedTraySpaces() && e2.benchRoom(mostDay).unheated === cool && e2.benchRoom(mostDay).outside === small);
  const f2 = N.season(e2, year);
  check('the season names each kind of bench with room, its fullest day and the hardening left under cover', f2.shown.join() === 'heated,unheated,outside' && f2.pools.outside.tightest && near(f2.pools.outside.tightest.used, Math.min(most - cool, small)) && near(f2.pools.unheated.tightest.used, cool) && near(f2.hardening.inside, most - cool - Math.min(most - cool, small)) && f2.pools.outside.over.length === 0 && f2.pools.unheated.over.length === 0, { shown: f2.shown, inside: f2.hardening.inside });
  {
    const byWeek = new Map(), mon = d => iso(E.addDays(d, -((d.getDay() + 6) % 7)));
    for (const d of days()) { const r = e2.benchDay(d); if (!r.total) continue; const w = byWeek.get(mon(d)) || {}; for (const k of N.KIND_IDS) { const p = r.pools[k], gap = p.used - p.cap; if (!(k in w) || gap > w[k].gap || (gap === w[k].gap && p.used > w[k].used)) w[k] = { gap, used: p.used, day: iso(d) }; } byWeek.set(mon(d), w); }
    const off = f2.weeks.filter(w => w.pools).filter(w => N.KIND_IDS.some(k => !near(w.pools[k].used, byWeek.get(w.week)[k].used) || iso(w.pools[k].date) !== byWeek.get(w.week)[k].day));
    check('a week shows each kind of bench on that kind\'s own fullest day of the week', off.length === 0 && f2.weeks.some(w => w.pools && iso(w.pools.outside.date) !== iso(w.pools.heated.date)), off.slice(0, 2).map(w => w.week));
  }
  const big = add(plan.nursery, { kind: 'outside', holds: Math.ceil(most) + 50 }), e3 = withNursery(big);
  check('with room enough outside, nothing that hardens off stays under heat on any day', [...days()].every(d => { const r = e3.benchDay(d); return near(r.pools.outside.used, r.harden) && near(r.pools.heated.used, r.total - r.harden); }) && N.season(e3, year).hardening.inside < 1e-9);
  // put away for the winter
  const seasonal = N.setBench(n1, n1.spaces[n1.spaces.length - 1].id, {}); seasonal.spaces[seasonal.spaces.length - 1].from = '04-15'; seasonal.spaces[seasonal.spaces.length - 1].to = '10-31';
  const e4 = withNursery(seasonal);
  check('a bench outside that is put away for the winter holds nothing then', e4.benchRoom(new Date(year, 1, 1)).outside === 0 && e4.benchRoom(new Date(year, 4, 1)).outside === small && e4.benchRoom(new Date(year, 10, 15)).outside === 0);
}

// ── 3. editing the benches ──
{
  const n0 = plan.nursery, before = JSON.stringify(n0), last = n0.spaces[n0.spaces.length - 1];
  const made = N.addBench(n0, { uid });
  check('a new bench is like the last one, in use, with a name no other bench has, and the record handed in is not touched', made.bench.w === last.w && made.bench.l === last.l && made.bench.kind === (last.kind || 'heated') && made.bench.active === true && !n0.spaces.some(s => s.name === made.bench.name) && made.nursery.spaces.length === n0.spaces.length + 1 && JSON.stringify(n0) === before, made.bench);
  check('the first bench of an empty plan is 3 by 6 feet under heat', (() => { const b = N.addBench(null, { uid }).bench; return b.w === 3 && b.l === 6 && b.kind === 'heated' && b.name === 'Bench 1'; })());
  const id = made.bench.id, cap = n => withNursery(n).benchList().find(b => b.id === id);
  check('a bench holds its area × packing ÷ one tray, rounded down', cap(made.nursery).cap === Math.floor(last.w * last.l * ((n0.packing || 85) / 100) / (200 / 144)) && cap(made.nursery).holds === null);
  const own = N.setBench(made.nursery, id, { holds: '17' });
  check('his own count of what a bench holds beats the estimate, and clearing it brings the estimate back', cap(own).cap === 17 && cap(own).holds === 17 && cap(own).estimate === cap(made.nursery).cap && cap(N.setBench(own, id, { holds: '' })).cap === cap(made.nursery).cap && !('holds' in N.setBench(own, id, { holds: '' }).spaces.find(s => s.id === id)));
  check('a bench out of use holds nothing', (() => { const off = N.setBench(own, id, { active: false }), e = withNursery(off), on = withNursery(own), d = new Date(year, 4, 1); return N.roomOf(e.benchList()).heated === N.roomOf(eng.benchList()).heated && e.benchList().find(b => b.id === id).active === false && e.heatedTraySpaces() === eng.heatedTraySpaces() && e.benchRoom(d).heated === eng.benchRoom(d).heated && on.benchRoom(d).heated === eng.benchRoom(d).heated + 17 && e.benchDay(d).pools.heated.cap === eng.benchDay(d).pools.heated.cap; })());
  check('a change keeps everything else on the record', (() => { const first = n0.spaces[0], n = N.setBench(n0, first.id, { name: 'Propagation bench' }), s = n.spaces[0]; return s.name === 'Propagation bench' && JSON.stringify({ ...s, name: first.name }) === JSON.stringify(first); })());
  const refused = [throws(() => N.setBench(n0, n0.spaces[0].id, { name: '  ' })), throws(() => N.setBench(n0, n0.spaces[0].id, { kind: 'cellar' })), throws(() => N.setBench(n0, n0.spaces[0].id, { w: '0' })), throws(() => N.setBench(n0, n0.spaces[0].id, { l: 'long' })), throws(() => N.setBench(n0, n0.spaces[0].id, { holds: '2.5' })), throws(() => N.setBench(n0, n0.spaces[0].id, { holds: -1 })), throws(() => N.setBench(n0, 'no-such-bench', { name: 'x' })), throws(() => N.setBench(n0, n0.spaces[0].id, { areaId: 'no-such-house' }))];
  check('what makes no sense is refused in words: no name, an unknown kind, no width, a length that is not a number, part of a tray, a bench that is gone, a house that is gone', refused.every(m => typeof m === 'string' && m.length > 10), refused);
  const gone = N.removeBench(made.nursery, id);
  check('a bench removed is gone and the others are as they were', JSON.stringify(gone.spaces) === JSON.stringify(n0.spaces));
  const ids = n => n.spaces.map(s => s.id), up = N.moveBench(n0, n0.spaces[1].id, -1), down = N.moveBench(n0, n0.spaces[0].id, 1);
  check('a bench moves one place up or down, and stays put at either end', ids(up)[0] === ids(n0)[1] && ids(up)[1] === ids(n0)[0] && ids(down).join() === ids(up).join() && ids(N.moveBench(n0, n0.spaces[0].id, -1)).join() === ids(n0).join() && ids(N.moveBench(n0, last.id, 1)).join() === ids(n0).join() && ids(up).length === ids(n0).length);
  const house = N.addArea(n0, 'Cold frame yard', uid), again = N.addArea(house.nursery, ' cold FRAME yard ', uid);
  check('a house is added by name, and a name already there is that house', house.nursery.benchAreas.length === (n0.benchAreas || []).length + 1 && again.id === house.id && again.nursery.benchAreas.length === house.nursery.benchAreas.length && throws(() => N.addArea(n0, '', uid)));
  const moved = N.setBench(house.nursery, n0.spaces[0].id, { areaId: house.id });
  check('a bench stands in the house it is given, and in none when the house is cleared', withNursery(moved).benchList()[0].area === 'Cold frame yard' && withNursery(N.setBench(moved, n0.spaces[0].id, { areaId: '' })).benchList()[0].area === '');
  const dup = N.sharedNames(eng.benchList().filter(b => b.active)), names = eng.benchList().map(b => b.name.toLowerCase());
  check('benches that share a name are found', [...dup].every(k => names.filter(x => x === k).length > 1) && names.filter((x, i) => names.indexOf(x) !== i).every(k => dup.has(k)), [...dup]);
  // options
  const tight = N.setOptions(n0, { packing: 60 }), e60 = withNursery(tight);
  check('the share of a bench that takes trays changes every estimate and no typed count', e60.heatedTraySpaces() < eng.heatedTraySpaces() && withNursery(N.setOptions(own, { packing: 60 })).benchList().find(b => b.id === id).cap === 17 && throws(() => N.setOptions(n0, { packing: 20 })) && throws(() => N.setOptions(n0, { packing: 101 })));
  const h3 = withNursery(N.setOptions(n0, { harden: 3 })), h0 = withNursery(N.setOptions(n0, { harden: 0 }));
  const sameDates = e => P.every(p => { const a = eng.calc(p), b = e.calc(e.planting(p.id)); return (!a && !b) || (iso(a.field) === iso(b.field) && iso(a.first) === iso(b.first) && iso(a.last) === iso(b.last) && (a.sow ? iso(a.sow) : '') === (b.sow ? iso(b.sow) : '') && a.seeds === b.seeds); });
  const hardened = P.map(p => eng.calc(p)).filter(r => r && eng.hardenStart(r));
  check('the days of hardening off move the day hardening starts and nothing else: no sowing, planting or harvest day, no seed', sameDates(h3) && sameDates(h0) && hardened.length > 0 && h3.hardenDays() === 3 && hardened.every(r => { const b = h3.calc(h3.planting(r.planting.id)), hs = h3.hardenStart(b); return hs && E.dayDiff(b.field, hs) <= 3; }) && P.every(p => { const b = h0.calc(h0.planting(p.id)); return !b || !h0.hardenStart(b); }) && throws(() => N.setOptions(n0, { harden: 22 })) && throws(() => N.setOptions(n0, { harden: 2.5 })));
}

// A crop may follow the farm, keep the same number explicitly, or skip hardening altogether.
{
  const eligible = P.map(p => eng.calc(p)).filter(r => r && !r.planting.done && eng.hardenStart(r) && r.cells && E.dayDiff(r.field, r.sow) > 10);
  const a = eligible[0], b = eligible.find(r => r.c.id !== a.c.id);
  const run = (farm, days) => {
    const crops = plan.crops.filter(c => c.id !== a.c.id);
    crops.push({ ...plan.crops.find(c => c.id === a.c.id), id: a.c.id, hardenDays: days });
    const saved = IO.pack({ ...plan, crops, nursery: N.setOptions(plan.nursery, { harden: farm }) });
    return E.create(IO.unpack(JSON.parse(JSON.stringify(saved))), Lib);
  };
  const lead = (e, r) => {
    const job = W.step(e, e.planting(r.planting.id), 'harden');
    return job ? E.dayDiff(r.field, job.planned) : 0;
  };
  const custom = run(5, 10), off = run(7, 0), farmOff = run(0, 10);
  check('ten days for one crop and five for another survive saving the plan', lead(custom, a) === 10 && lead(custom, b) === 5);
  check('zero skips only the chosen crop and a crop can still harden with the farm default off', lead(off, a) === 0 && lead(off, b) === 7 && lead(farmOff, a) === 10 && lead(farmOff, b) === 0);
  const onBench = (e, days) => e.benchDay(E.addDays(a.field, -days)).items.find(it => it.p.id === a.planting.id)?.harden;
  check('trays start hardening on the crop’s day, never a day early', onBench(custom, 10) && onBench(custom, 11) === false && onBench(off, 1) === false);
}

// Indoor and outdoor sowings of the same crop, even when neither needs a hardening job.
{
  const r = P.map(p => eng.calc(p)).find(x => x && !x.planting.done && eng.hardenStart(x) && x.sowing?.medium === 'plugs' && E.dayDiff(x.field, x.sow) > 10);
  const first = r.planting, second = { ...first, id: uid(), raisedOutside: false };
  const nursery = add(plan.nursery, { kind: 'outside', holds: 1 });
  const run = (days, outside, a, b) => E.create({ ...plan, nursery, plantings: [a, b],
    crops: [...plan.crops.filter(c => c.id !== first.cropId), { ...eng.crop(first.cropId), hardenDays: days, raisedOutside: outside }] }, Lib);
  const e = run(10, true, first, second), day = E.addDays(r.field, -5), row = e.benchDay(day, true);
  const outdoor = row.items.find(x => x.p.id === first.id), indoor = row.items.find(x => x.p.id === second.id);
  check('an outdoor start skips hardening while its indoor sibling keeps ten days', !W.step(e, first, 'harden') && E.dayDiff(r.field, W.step(e, second, 'harden')?.planned) === 10 && !outdoor.harden && indoor.harden);
  check('outdoor starts take space from sowing and leave only the remaining outdoor room for hardening', e.benchDay(r.sow).pools.outside.used > 0 && near(outdoor.space.outside, outdoor.eq) && near(indoor.space.outside, Math.min(indoor.eq, Math.max(0, 1 - outdoor.eq))) && near(row.pools.heated.used, indoor.space.heated) && near(row.pools.outside.used, outdoor.eq + indoor.space.outside));
  const a = { ...first, raisedOutside: true }, b = { ...second, raisedOutside: undefined }, split = run(0, false, a, b);
  const x = split.calc(a).sowing, y = split.calc(b).sowing;
  check('an outdoor planting never shares a tray with one under cover even when both skip hardening', split.raisedOutside(split.calc(a)) && !split.raisedOutside(split.calc(b)) && x.batchId !== y.batchId && !x.trayGroup && !y.trayGroup);
  const done = { ...first, done: { sow: iso(r.sow), harden: iso(day) } }, saved = run(0, true, done, second);
  check('changing the crop after hardening keeps the completed job and its actual move', W.step(saved, done, 'harden')?.done === iso(day) && !saved.raisedOutside(saved.calc(done)) && +saved.hardenStart(saved.calc(done)) === +day);
}

// ── 4. recorded days feed the room ──
{
  const cand = P.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && !x.p.done && eng.hardenStart(x.r) && E.dayDiff(eng.hardenStart(x.r), x.r.sow) > 6 && x.r.cells)[0];
  if (cand) {
    const early = iso(E.addDays(eng.hardenStart(cand.r), -4)), q = { ...cand.p, done: { sow: iso(cand.r.sow), harden: early } };
    const big = add(plan.nursery, { kind: 'outside', holds: 500 }), e = E.create({ ...plan, nursery: big, plantings: P.map(x => (x.id === q.id ? q : x)) }, Lib), base = withNursery(big), day = E.s2d(early);
    const mine = en => (en.benchDay(day).items.find(it => it.p.id === q.id) || {});
    check('hardening off recorded early puts the seedlings outside from that day', mine(e).harden === true && mine(base).harden === false && e.benchDay(day).pools.outside.used > base.benchDay(day).pools.outside.used, { early, a: mine(e).harden, b: mine(base).harden });
  } else check('a planting that hardens off was found to record', false);
}

// ── 5. how a live tray is sown ──
const micro = P.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && x.r.rack && x.r.c.micro);
if (micro.length) {
  const cropId = micro[0].p.cropId, mine = micro.filter(x => x.p.cropId === cropId), trays = mine.reduce((n, x) => n + x.r.len, 0), crop0 = plan.crops.find(c => c.id === cropId);
  const withCrop = c => E.create({ ...plan, crops: plan.crops.map(x => (x.id === cropId ? c : x)) }, Lib);
  const totals = e => mine.reduce((t, x) => { const r = e.calc(e.planting(x.p.id)); return { seeds: t.seeds + r.seeds, g: t.g + r.seedG }; }, { seeds: 0, g: 0 });
  const bare = { ...crop0 }; delete bare.liveSow; bare.seedG = null;
  const unsaid = withCrop(bare), weighed = withCrop({ ...bare, seedG: 15 }), saidOpen = withCrop({ ...bare, liveSow: { how: 'open' } });
  check('a tray crop he has said nothing about, with no weight to count, is taken as sown in cells, and counts nothing', unsaid.liveSow(unsaid.crop(cropId)).how === 'cells' && unsaid.liveSow(unsaid.crop(cropId)).said === false && unsaid.liveSow(unsaid.crop(cropId)).set === false && totals(unsaid).seeds === 0 && totals(unsaid).g === 0);
  check('one that has a weight is still counted by weight, as before, and one he has said is broadcast stays broadcast', weighed.liveSow(weighed.crop(cropId)).how === 'open' && near(totals(weighed).g, trays * 15) && totals(weighed).seeds === 0 && saidOpen.liveSow(saidOpen.crop(cropId)).how === 'open' && saidOpen.liveSow(saidOpen.crop(cropId)).said === true);
  const part = withCrop({ ...crop0, seedG: 15, liveSow: { how: 'cells', cells: 72 } });
  check('said to be sown in cells but with a figure missing, a crop counts no seed at all: nothing is assumed', part.liveSow(part.crop(cropId)).set === false && totals(part).seeds === 0 && totals(part).g === 0);
  const cells = withCrop({ ...crop0, seedG: 15, liveSow: { how: 'cells', cells: 72, perCell: 12 } }), how = cells.liveSow(cells.crop(cropId));
  check('sown in cells, a tray takes cells × seeds a cell, and the weight is no longer counted', how.how === 'cells' && how.set && how.seeds === 864 && totals(cells).seeds === trays * 864 && totals(cells).g === 0, totals(cells));
  const need = e => SL.required(e).rows.filter(r => r.crop && r.crop.id === cropId);
  check('seeds required counts such a crop in seeds, and its sowing is recorded in seeds', need(cells).length > 0 && need(cells).every(r => r.unit === 'seeds') && need(cells).reduce((n, r) => n + r.total, 0) === trays * 864 && SL.sowing(cells, cells.planting(mine[0].p.id)).unit === 'seeds' && SL.sowing(cells, cells.planting(mine[0].p.id)).stockUnit === 'seeds' && SL.sowing(cells, cells.planting(mine[0].p.id)).amount === mine[0].r.len * 864);
  const open = withCrop({ ...crop0, seedG: 15, liveSow: { how: 'open', cells: 72, perCell: 12 } });
  check('back in an open tray it is counted by weight again, and the cell figures are kept for next time', open.liveSow(open.crop(cropId)).how === 'open' && near(totals(open).g, trays * 15) && totals(open).seeds === 0 && need(open).every(r => r.unit === 'g'));
  const frac = withCrop({ ...crop0, liveSow: { how: 'cells', cells: 50, perCell: 2.5 } });
  check('a part seed a cell is an average: the tray takes a whole number of seeds', mine.every(x => Number.isInteger(frac.calc(frac.planting(x.p.id)).seeds)) && totals(frac).seeds >= trays * 125 && totals(frac).seeds < trays * 125 + mine.length);
  check('the tray list knows seeds as well as grams', (() => { const b = T.batches(cells, E).filter(x => x.cropId === cropId), by = T.byCrop(T.batches(cells, E)).find(x => x.cropId === cropId); return b.reduce((n, x) => n + x.seeds, 0) === trays * 864 && by.seeds === trays * 864 && by.seedG === 0; })());
  // supplies follow
  const s0 = N.supplies(unsaid, year, null), s1 = N.supplies(cells, year, null), sOpen = N.supplies(saidOpen, year, null), row = (s, id) => s.rows.find(r => r.id === id) || { need: 0, fills: 0 };
  const inYear = mine.filter(x => String(x.p.date).slice(0, 4) === String(year)).reduce((n, x) => n + x.r.len, 0);
  check('a live tray sown in cells goes out in a celled tray of that size; until the cells are said, in a tray whose kind is not known; broadcast, in an open one', row(s1, 'live-unsaid').need === row(s0, 'live-unsaid').need - inYear && row(s1, 'tray-72').need === row(s0, 'tray-72').need + inYear && row(s1, 'tray-72').fills === row(s0, 'tray-72').fills + inYear && row(sOpen, 'open').need === row(s0, 'open').need + inYear && row(sOpen, 'live-unsaid').need === row(s0, 'live-unsaid').need - inYear && inYear > 0, { unsaid: [row(s0, 'live-unsaid').need, row(s1, 'live-unsaid').need], t72: [row(s0, 'tray-72').need, row(s1, 'tray-72').need], inYear });
  // with plug trays reused (the preview's 88acae3), a live tray sold in its cells still goes with the crop: it is bought on top of the most in use at once
  const r72 = row(N.supplies(cells, year, { reuseTrays: true }), 'tray-72'), at72 = (r72.how || []).find(x => x.aside), sold72 = (s1.liveCells.find(x => x[0] === 72) || [0, 0])[1];
  check('reused, a tray sold as a live tray is still bought once for every one sold, on top of the most plug trays in use at once', sold72 >= inYear && r72.need === (at72 ? at72.n : 0) + sold72 && r72.fills === row(s1, 'tray-72').fills, { need: r72.need, at: at72 && at72.n, sold72 });
} else check('the plan holds live trays to test with', false);

// ── 6. what the season uses ──
{
  const sup = N.supplies(eng, year, null, fig), row = id => sup.rows.find(r => r.id === id);
  const plugMost = new Map(); let carriers = 0;
  for (const d of days()) { const u = eng.traysOn(d); carriers = Math.max(carriers, u.carriers); for (const t of u.plug) plugMost.set(t.id, Math.max(plugMost.get(t.id) || 0, t.n)); }
  check('plug trays are used once (0.33): needed is every tray filled, never fewer than the most in use on one day, kind by kind', plugMost.size > 0 && [...plugMost].every(([id, n]) => row(id) && row(id).need === row(id).fills && row(id).need >= n && !row(id).how[0].on), [...plugMost]);
  check('as many trays are filled over the season as are ever in use at once, or more', [...plugMost].every(([id, n]) => row(id).fills >= n));
  {
    const filled = new Map(), plots = new Map();
    for (const it of eng.benchItems()) { if (it.kind !== 'prop' || it.r.tw || it.r.c.prop === 'pot' || String(it.p.date).slice(0, 4) !== String(year)) continue; const pl = it.r.sowing, k = pl.trayGroup || pl.batchId || it.p.id, was = plots.get(k) || { n: 0, id: pl.tray.id }; was.n += eng.propOf(it.r, it.r.sow).n; plots.set(k, was); }
    for (const lot of plots.values()) filled.set(lot.id, (filled.get(lot.id) || 0) + Math.ceil(lot.n - 1e-9));
    check('the trays that take mix are the trays filled, one sowing lot at a time, not the trays in use at once', [...filled].every(([id, n]) => row(id) && row(id).fills === n + (sup.liveCells.find(x => 'tray-' + x[0] === id) || [0, 0])[1]) && [...filled].every(([id]) => row(id).need === row(id).fills), [...filled]);
  }
  const liveInYear = eng.benchItems().filter(it => it.kind === 'live' && String(it.p.date).slice(0, 4) === String(year)).reduce((n, it) => n + it.n, 0);
  check('every live tray of the season goes out in a tray that does not come back', (row('open') ? row('open').need : 0) + (row('live-unsaid') ? row('live-unsaid').need : 0) + sup.liveCells.reduce((n, x) => n + x[1], 0) === liveInYear && liveInYear > 0, { liveInYear, open: row('open') && row('open').need });
  const lots = new Map();
  for (const it of eng.benchItems()) { if (it.kind !== 'prop' || !it.r.tw || String(it.p.date).slice(0, 4) !== String(year)) continue; const pl = it.r.sowing, k = pl.trayGroup || pl.batchId || it.p.id; lots.set(k, (lots.get(k) || 0) + eng.propOf(it.r, it.r.sow).n); }
  const sheets = [...lots.values()].reduce((n, x) => n + Math.ceil(x - 1e-9), 0);
  check('rockwool is counted in whole sheets, one lot of tower seedlings at a time, over the season', sheets > 0 && row('rockwool').need === sheets && row('rockwool').fills === 0 && row('open-holes').need === carriers && carriers > 0, { sheets, row: row('rockwool') });
  check('everything is to buy while nothing is on the shelf, and mix starts from round figures that are not his (0.33)', sup.rows.every(r => r.have === 0 && r.buy === r.need && !r.mixOwn) && sup.mix.own === 0 && sup.mix.of === sup.rows.filter(r => r.fills > 0).length && sup.mix.counted + sup.mix.missing.length === sup.mix.of);
  // a container the planner has no round figure for waits for a figure: nothing is guessed, and the total says what it leaves out
  const bare = sup.rows.filter(r => r.fills > 0 && r.mixDefault == null);
  check('the plan fills a container the planner has no round figure of mix for', bare.length > 0, sup.rows.filter(r => r.fills > 0).map(r => r.id));
  check('such a container takes no mix until a figure is typed, and is named as missing from the total', bare.every(r => r.mixEach == null && r.mixCuFt == null && r.perBag == null) && sup.mix.missing.length === bare.length && bare.every(r => sup.mix.missing.includes(r.name)), { bare: bare.map(r => [r.id, r.mixEach]), missing: sup.mix.missing });
  const some = sup.rows.find(r => r.fills > 0), other = sup.rows.find(r => r.fills > 0 && r.id !== some.id);
  let own = N.setSupply(null, 'have', some.id, String(Math.max(1, some.need - 3)));
  own = N.setSupply(own, 'mix', some.id, '3.5'); own = N.setSupply(own, 'have', 'mix', '40');
  const s2 = N.supplies(eng, year, own, fig), r2 = s2.rows.find(r => r.id === some.id);
  check('what is on hand comes off what is to buy, never below nothing', r2.have === Math.max(1, some.need - 3) && r2.buy === some.need - r2.have && N.supplies(eng, year, N.setSupply(null, 'have', some.id, String(some.need + 99)), fig).rows.find(r => r.id === some.id).buy === 0);
  check('mix is what is filled × what one takes, in cubic feet, his figure over the round one, and bags on hand come off the bags (0.33)', near(r2.mixCuFt, some.fills * 3.5) && r2.mixOwn && near(s2.mix.need, sup.mix.need + some.fills * (3.5 - some.mixEach)) && s2.mix.own === 1 && s2.mix.have === 40 && s2.mix.buy === Math.max(0, s2.mix.bags - 40) && (!other || !row(other.id).mixOwn), s2.mix);
  check('a cubic foot is 25.7 dry quarts', Math.abs(N.DRY_QT_PER_CUFT - 25.714) < 0.01);
  check('a figure cleared is forgotten, and an empty record is no record', N.setSupply(N.setSupply(null, 'have', 'x', '4'), 'have', 'x', '') === null && N.setSupply(N.setSupply(null, 'mix', 'x', '2'), 'mix', 'x', '') === null && JSON.stringify(own) === JSON.stringify({ have: { [some.id]: Math.max(1, some.need - 3), mixCuFt: 112 }, cuft: { [some.id]: 3.5 } }));
  const bad = [throws(() => N.setSupply(null, 'have', 'x', '-1')), throws(() => N.setSupply(null, 'have', 'x', '1.5')), throws(() => N.setSupply(null, 'mix', 'x', 'lots')), throws(() => N.setSupply(null, 'price', 'x', '1'))];
  check('a count on hand is a whole number, mix is a number, and neither is less than nothing', bad.every(m => typeof m === 'string' && m.length > 8) && !throws(() => N.setSupply(null, 'have', 'mix', '12.5')), bad);
  check('supplies count this year\'s plantings and no others', N.supplies(E.create({ ...plan, settings: { ...plan.settings, year: year + 5 } }, Lib), year + 5, null).rows.length === 0);

  // the supplies options (from the preview's 88acae3 and 79e1f4f): reused plug trays and pots, the bag size, the blend
  check('with no option set, the supplies say nothing of the options: the figures are as they were, byte for byte', !('reuseTrays' in sup) && !('bagOwn' in sup.mix) && !('productOwn' in sup.mix) && sup.mix.bag === N.BAG_CUFT && sup.mix.product === N.BAG_NAME
    && JSON.stringify(N.supplies(eng, year, N.setSupply(N.setSupply(null, 'reuseTrays', null, true), 'reuseTrays', null, false), fig)) === JSON.stringify(sup));
  const reuse = N.setSupply(null, 'reuseTrays', null, true), sR = N.supplies(eng, year, reuse, fig), rowR = id => sR.rows.find(r => r.id === id);
  check('reuse is one word on the record, and taking it off leaves no record', JSON.stringify(reuse) === '{"reuseTrays":true}' && N.setSupply(reuse, 'reuseTrays', null, false) === null && sR.reuseTrays === true);
  const plugs = [...plugMost.keys()].filter(id => row(id) && row(id).fills > 0);
  check('reused, a plug tray is bought for the most in use at once, never more than were filled, and still never fewer than in use on one day', plugs.length > 0 && plugs.every(id => rowR(id).need <= row(id).need && rowR(id).need >= plugMost.get(id) && rowR(id).how.some(x => x.aside && x.on)) && plugs.some(id => rowR(id).need < row(id).need),
    plugs.map(id => [id, row(id).need, rowR(id).need, plugMost.get(id)]));
  check('reused, every tray and pot still takes mix at every fill: the mix and the bags do not move', sR.rows.every(r => { const was = row(r.id); return was && r.fills === was.fills && r.mixCuFt === was.mixCuFt; }) && near(sR.mix.need, sup.mix.need) && sR.mix.bags === sup.mix.bags);
  const potsRows = sup.rows.filter(r => /^pot-/.test(r.id));
  check('reused, a pot is bought for the most in use at once, never more than were filled', potsRows.length > 0 && potsRows.every(r => rowR(r.id).need <= r.need && rowR(r.id).need > 0 && rowR(r.id).how[0].n === r.need), potsRows.map(r => [r.id, r.need, rowR(r.id).need]));
  {
    // two pottings of one size that are never on the bench together: reused, the pots are bought once, for the larger
    const potted = eng.benchItems().filter(it => it.kind === 'prop' && !it.r.tw && ['pot', 'potup'].includes(it.r.c.prop) && String(it.p.date).slice(0, 4) === String(year));
    const late = potted[potted.length - 1], size = late && 'pot-' + (+late.r.c.potSize > 0 ? +late.r.c.potSize : 4.5);
    const shifted = late && E.create({ ...plan, plantings: P.map(p => (p.id === late.p.id ? { ...p, date: iso(E.addDays(E.s2d(p.date), 70)) } : p)) }, Lib);
    const once = shifted && N.supplies(shifted, year, null).rows.find(r => r.id === size), reused = shifted && N.supplies(shifted, year, reuse).rows.find(r => r.id === size);
    check('reused, pots of one size used at different times are bought once, for the most in use at once; filled, every one counts', potted.length >= 2 && once && reused && reused.need < once.need && reused.need > 0 && reused.how[0].n === once.need && reused.fills === once.fills, { potted: potted.length, once: once && once.need, reused: reused && reused.need });
  }
  check('reused, rockwool, the open trays under it and crates are counted as before', sR.rows.filter(r => !/^(tray|pot)-/.test(r.id)).every(r => r.need === row(r.id).need));
  // #549: reused plug trays are free again on pot-up day (recorded where there is one), and open trays under rockwool read as a sentence
  {
    const openHoles = row('open-holes');
    const openHow = openHoles && Array.isArray(openHoles.how) ? openHoles.how : [];
    const openText = openHow[0] ? openHow[0].text : '';
    const openNote = openHow[1] || null;
    check('#572: open trays under rockwool state peak in-use count cleanly with date, and note 1 under each rockwool sheet separately',
      !!openHoles
        && openText === 'in use at once, at the most'
        && !!openHow[0].on
        && !openText.includes('rockwool')
        && !!openNote
        && openNote.n === 1
        && openNote.text === 'under each rockwool sheet'
        && openNote.aside === true,
      openHow);
    const potupTrayIds = new Set(eng.benchItems().filter(it => it.kind === 'prop' && !it.r.tw && it.r.c.prop === 'potup' && it.r.sowing && it.r.sowing.tray).map(it => it.r.sowing.tray.id));
    const peakDaysMatch = [...potupTrayIds].every(id => {
      const aside = (rowR(id).how || []).find(x => x.aside && x.on);
      const onDay = aside && eng.traysOn(aside.on).plug.find(t => t.id === id);
      return !!(aside && onDay && onDay.n === aside.n);
    });
    check('#549: on the farm, a reused plug-tray row names a busiest day that matches trays in use on that day',
      potupTrayIds.size > 0 && peakDaysMatch,
      [...potupTrayIds].map(id => {
        const aside = (rowR(id).how || []).find(x => x.aside && x.on);
        const onDay = aside && eng.traysOn(aside.on).plug.find(t => t.id === id);
        return { id, need: rowR(id).need, on: aside && iso(aside.on), traysOnThatDay: onDay && onDay.n };
      }));
    const soilBed = plan.beds.find(b => eng.isSoilBed(b) && b.active !== false && b.l >= 20);
    const baseCrop = Lib.crops.find(c => c.method === 'TP' && !c.micro && c.plantingMaterial !== 'plant' && (c.plantingMaterial || c.material) !== 'bulb');
    const potupCrop = { ...baseCrop, id: 'c549-potup', name: 'Test 549 Potup', prop: 'potup', tray: 50, gh: 6, startDays: 42, potUpWk: 2, potSize: 4.5, inRow: 12, rowSp: 12 };
    const directPotCrop = { ...baseCrop, id: 'c549-pot', name: 'Test 549 Direct Pot', prop: 'pot', potSize: 4.5, gh: 4, startDays: 28, inRow: 12, rowSp: 12 };
    const makeEng = plantings => E.create({ ...plan, crops: [...(plan.crops || []), potupCrop, directPotCrop], plantings }, Lib);
    const mk = (id, cropId, date, extra = {}) => ({ id, cropId, bedId: soilBed.id, date: `${year}-${date}`, ft: 20, startFt: 0, rowsPerBed: 4, inRow: 12, rowSp: 12, ...extra });
    // p1: sow Apr 1, planned pot-up Apr 15, field May 13; p2: sow Apr 15 (on p1's pot-up day), field May 27
    const p1 = mk('p549-1', potupCrop.id, '05-13');
    const p2OnPotUp = mk('p549-2', potupCrop.id, '05-27');
    const p2DayBefore = mk('p549-2b', potupCrop.id, '05-26');
    const eSeq = makeEng([p1, p2OnPotUp]);
    const eDayBefore = makeEng([p1, p2DayBefore]);
    const sSeqOff = N.supplies(eSeq, year, null);
    const sSeqOn = N.supplies(eSeq, year, reuse);
    const sBeforeOn = N.supplies(eDayBefore, year, reuse);
    const tOff = sSeqOff.rows.find(r => r.id === 'tray-50');
    const tOn = sSeqOn.rows.find(r => r.id === 'tray-50');
    const tBefore = sBeforeOn.rows.find(r => r.id === 'tray-50');
    const oneBatch = N.supplies(makeEng([p1]), year, reuse).rows.find(r => r.id === 'tray-50').need;
    check('#549: with reuse on, a potted-up crop frees its plug trays on pot-up day (peak falls, day before still overlaps); reuse off and mix/fills count every fill',
      oneBatch > 0 && tOff.need === oneBatch * 2 && tOn.need === oneBatch && tBefore.need === oneBatch * 2
      && tOn.fills === tOff.fills && near(tOn.mixCuFt, tOff.mixCuFt) && near(sSeqOn.mix.need, sSeqOff.mix.need) && sSeqOn.mix.bags === sSeqOff.mix.bags,
      { oneBatch, off: tOff && tOff.need, on: tOn && tOn.need, dayBefore: tBefore && tBefore.need, fills: [tOff && tOff.fills, tOn && tOn.fills] });
    // recorded pot-up day beats planned pot-up day (both early and late)
    const p2Apr10 = mk('p549-3', potupCrop.id, '05-22');
    const eUnrec = makeEng([p1, p2Apr10]);
    const eEarly = makeEng([{ ...p1, done: { sow: `${year}-04-01`, potup: `${year}-04-10` } }, p2Apr10]);
    const eLate = makeEng([{ ...p1, done: { sow: `${year}-04-01`, potup: `${year}-04-20` } }, p2OnPotUp]);
    const nUnrec = N.supplies(eUnrec, year, reuse).rows.find(r => r.id === 'tray-50').need;
    const nEarly = N.supplies(eEarly, year, reuse).rows.find(r => r.id === 'tray-50').need;
    const nLate = N.supplies(eLate, year, reuse).rows.find(r => r.id === 'tray-50').need;
    check('#549: a recorded pot-up day frees reused plug trays earlier when potted early, and holds them later when potted late',
      nUnrec === oneBatch * 2 && nEarly === oneBatch && nLate === oneBatch * 2,
      { oneBatch, nUnrec, nEarly, nLate });
    // failed before planned pot-up day frees plug trays on failure day, not planned pot-up day
    const p2Apr12 = mk('p549-4', potupCrop.id, '05-24');
    const eFailEarly = makeEng([{ ...p1, done: { sow: `${year}-04-01` }, failed: { on: `${year}-04-10` } }, p2Apr12]);
    const tFailOn = N.supplies(eFailEarly, year, reuse).rows.find(r => r.id === 'tray-50');
    check('#549: a potting-up crop that fails before pot-up frees its reused plug trays on failure day, not planned pot-up day',
      tFailOn && tFailOn.need === oneBatch && tFailOn.fills === oneBatch * 2,
      tFailOn && { need: tFailOn.need, fills: tFailOn.fills, oneBatch });
    // direct pots are untouched (no plug tray row; pot span still runs from sow to field)
    const ePot = makeEng([mk('p549-dp1', directPotCrop.id, '04-29'), mk('p549-dp2', directPotCrop.id, '05-13')]);
    const sPotOff = N.supplies(ePot, year, null);
    const sPotOn = N.supplies(ePot, year, reuse);
    const dpOff = sPotOff.rows.find(r => r.id === 'pot-4.5');
    const dpOn = sPotOn.rows.find(r => r.id === 'pot-4.5');
    check('#549: direct-pot crops still take no plug trays and keep their pot spans through field day',
      !sPotOn.rows.some(r => /^tray-/.test(r.id)) && dpOff && dpOn && dpOn.need === dpOff.need && dpOn.fills === dpOff.fills,
      { trays: sPotOn.rows.filter(r => /^tray-/.test(r.id)), dpOff: dpOff && dpOff.need, dpOn: dpOn && dpOn.need });
  }
  const big = N.setSupply(N.setSupply(null, 'bagCuFt', null, '3.8'), 'bagName', null, '  A blend  '), sB = N.supplies(eng, year, big, fig);
  check('a bag of his own size counts the bags by it, and every "about so many a bag" with it; the mix itself does not move', JSON.stringify(big) === '{"bagCuFt":3.8,"bagName":"A blend"}' && sB.mix.bag === 3.8 && sB.mix.bagOwn === true && near(sB.mix.need, sup.mix.need) && sB.mix.bags === Math.ceil(sup.mix.need / 3.8 - 1e-9) && sB.mix.bags < sup.mix.bags
    && sB.rows.every(r => { const was = row(r.id), p = Math.pow(10, Math.max(0, Math.floor(Math.log10(3.8 / r.mixEach)) - 1)); return r.perBag == null ? was.perBag == null : r.perBag === Math.round(3.8 / r.mixEach / p) * p && r.perBag >= was.perBag; }) && sB.rows.some(r => r.perBag > (row(r.id).perBag || 0)), { bags: [sup.mix.bags, sB.mix.bags], need: sup.mix.need });
  check('the blend he names is the mix\'s name, trimmed, and clearing either brings the round figure back', sB.mix.product === 'A blend' && sB.mix.productOwn === true && N.setSupply(N.setSupply(big, 'bagCuFt', null, ''), 'bagName', null, ' ') === null
    && JSON.stringify(N.supplies(eng, year, N.setSupply(big, 'bagCuFt', null, ''), fig).mix.bag) === String(N.BAG_CUFT));
  const halfShelf = N.setSupply(N.setSupply(null, 'bagCuFt', null, '5.6'), 'have', 'mix', '2'), sH = N.supplies(eng, year, halfShelf, fig);
  check('bags on hand come off bags of his size', sH.mix.have === 2 && sH.mix.buy === Math.max(0, Math.ceil(sH.mix.bags - 2 - 1e-9)) && sH.mix.bags === Math.ceil(sup.mix.need / 5.6 - 1e-9));
  const refusedOpts = [throws(() => N.setSupply(null, 'bagCuFt', null, '0')), throws(() => N.setSupply(null, 'bagCuFt', null, '101')), throws(() => N.setSupply(null, 'bagCuFt', null, 'big')), throws(() => N.setSupply(null, 'bagName', null, 'x'.repeat(81)))];
  check('a bag of no size, of more than 100 cu ft, not a number, or a name over 80 letters is refused in words, and the bag size keeps two places', refusedOpts.every(m => typeof m === 'string' && m.length > 10) && N.setSupply(null, 'bagCuFt', null, '2.456').bagCuFt === 2.46 && !throws(() => N.setSupply(null, 'bagName', null, 'x'.repeat(80))), refusedOpts);
  check('the options keep what else is on the record, and go with it when it is cleared', JSON.stringify(N.setSupply(N.setSupply(own, 'reuseTrays', null, true), 'bagCuFt', null, '3')) === JSON.stringify({ ...own, reuseTrays: true, bagCuFt: 3 }) && JSON.stringify(N.setSupply(N.setSupply({ ...own, reuseTrays: true }, 'reuseTrays', null, false), 'bagName', null, '')) === JSON.stringify(own));

  // #785: potting mix stock kept as volume (have.mixCuFt), buy rounded once after subtracting on-hand volume
  {
    let base785 = null;
    for (const r of bare) base785 = N.setSupply(base785, 'mix', r.id, '0.10');
    const sup785 = N.supplies(eng, year, base785, fig);
    const diff785 = sup785.mix.need - 238.63;
    let exactBase = base785;
    if (Math.abs(diff785) > 1e-6) {
      const adj = sup785.rows.find(r => r.fills > 0 && r.mixEach != null && r.mixCuFt >= diff785 && Math.abs(Math.round((r.mixEach - diff785 / r.fills) * 1000) / 1000 * r.fills - (r.mixCuFt - diff785)) < 1e-6);
      if (adj) exactBase = N.setSupply(exactBase, 'mix', adj.id, String(Math.round((adj.mixEach - diff785 / adj.fills) * 1000) / 1000));
    }
    const sZero = N.supplies(eng, year, exactBase, fig);
    const halfRec = N.setSupply(exactBase, 'have', 'mix', '0.5');
    const sHalf = N.supplies(eng, year, halfRec, fig);
    check('#785: half a bag of 2.8 cu ft saves mixCuFt 1.4, drops have.bags, and buys 85 bags on 238.63 cu ft (not 86)',
      near(sZero.mix.need, 238.63, 1e-6) && halfRec.have && halfRec.have.mixCuFt === 1.4 && !('bags' in halfRec.have)
      && sHalf.mix.haveCuFt === 1.4 && sHalf.mix.have === 0.5 && sHalf.mix.buy === 85,
      { need: sZero.mix.need, halfRec, mix: sHalf.mix });
    const tenRec = N.setSupply(exactBase, 'have', 'mix', '10');
    const sTen = N.supplies(eng, year, tenRec, fig);
    const bigKeepRec = N.setSupply(tenRec, 'bagCuFt', null, '3.8');
    const sBigKeep = N.supplies(eng, year, bigKeepRec, fig);
    const bigFixRec = N.setSupply(bigKeepRec, 'have', 'mix', String(sTen.mix.have));
    const sBigFix = N.supplies(eng, year, bigFixRec, fig);
    check('#785: 10 bags of 2.8 buys 76; switching to 3.8 keeps 28 cu ft and buys 56; correcting to 3.8 bags sets 38 cu ft and buys 53',
      tenRec.have.mixCuFt === 28 && sTen.mix.have === 10 && sTen.mix.buy === 76
      && bigKeepRec.have.mixCuFt === 28 && bigKeepRec.bagCuFt === 3.8 && sBigKeep.mix.haveCuFt === 28 && sBigKeep.mix.have === 7.37 && sBigKeep.mix.buy === 56
      && bigFixRec.have.mixCuFt === 38 && sBigFix.mix.haveCuFt === 38 && sBigFix.mix.have === 10 && sBigFix.mix.buy === 53,
      { sTen: sTen.mix, sBigKeep: sBigKeep.mix, sBigFix: sBigFix.mix });
    // repeated size changes keep the shed volume intact
    const repRec = N.setSupply(N.setSupply(bigKeepRec, 'bagCuFt', null, '6.5'), 'bagCuFt', null, '');
    const sRep = N.supplies(eng, year, repRec, fig);
    check('#785: repeated bag size changes keep the shed volume unchanged',
      repRec.have.mixCuFt === 28 && !('bagCuFt' in repRec) && sRep.mix.haveCuFt === 28 && sRep.mix.have === 10 && sRep.mix.buy === 76,
      { repRec, mix: sRep.mix });
    // small positive need (0.40 cu ft from four 288-cell trays)
    let smallRec = null;
    for (const r of sup.rows.filter(x => x.fills > 0)) {
      smallRec = N.setSupply(smallRec, 'mix', r.id, bare.some(b => b.id === r.id) ? '0.10' : '0');
    }
    const sSmall = N.supplies(eng, year, smallRec, fig);
    check('#785: 0 on hand with 0.40 cu ft needed buys 1 bag of 2.8 cu ft',
      near(sSmall.mix.need, 0.4, 1e-6) && sSmall.mix.bags === 1 && sSmall.mix.buy === 1, sSmall.mix);
    // exact, excess stock and uncounted mix clamp cleanly at zero (never negative or -0)
    const exactStockRec = { ...exactBase, have: { mixCuFt: sZero.mix.need } };
    const over28 = N.setSupply(exactBase, 'have', 'mix', '100');
    const over38 = N.setSupply(N.setSupply(exactBase, 'bagCuFt', null, '3.8'), 'have', 'mix', '100');
    const sExactStock = N.supplies(eng, year, exactStockRec, fig);
    const sOver28 = N.supplies(eng, year, over28, fig);
    const sOver38 = N.supplies(eng, year, over38, fig);
    const bareIds = new Set(bare.map(b => b.id));
    const onlyBare = E.create({ ...plan, plantings: P.filter(p => { const r = eng.calc(p); return r && r.sow && !r.tw && r.sowing && r.sowing.tray && bareIds.has('tray-' + r.sowing.tray.cells); }) }, Lib);
    const sUncounted = N.supplies(onlyBare, year, null);
    check('#785: exact, excess stock, or uncounted mix gives 0 bags to buy for any bag size',
      Object.is(sExactStock.mix.buy, 0) && Object.is(sOver28.mix.buy, 0) && Object.is(sOver38.mix.buy, 0)
      && sUncounted.mix.of > 0 && sUncounted.mix.counted === 0 && Object.is(sUncounted.mix.buy, 0),
      { exact: sExactStock.mix.buy, over28: sOver28.mix.buy, over38: sOver38.mix.buy, uncounted: sUncounted.mix });
    // old plans: have.bags alone gives the same buy as main, preserves volume on size change, and drops have.bags on re-entry; have.mix quarts path stays working
    const legacyBags = { have: { bags: 10 } };
    const sLegacy = N.supplies(eng, year, legacyBags, fig);
    const oldN = oldDir ? require(path.join(oldDir, 'nursery.js')) : null;
    const oldBuy = oldN ? oldN.supplies(eng, year, legacyBags, fig).mix.buy : Math.max(0, sup.mix.bags - 10);
    const legacyResized = N.setSupply(legacyBags, 'bagCuFt', null, '3.8');
    const sLegacyResized = N.supplies(eng, year, legacyResized, fig);
    const legacyRetyped = N.setSupply(legacyBags, 'have', 'mix', '5');
    const legacyQuarts = { have: { mix: 72 } };
    const sQuarts28 = N.supplies(eng, year, legacyQuarts, fig);
    const sQuarts38 = N.supplies(eng, year, N.setSupply(legacyQuarts, 'bagCuFt', null, '3.8'), fig);
    check('#785: old plans with have.bags match main buy, preserve shed volume on size change, drop have.bags when edited, and keep the have.mix quart path',
      sLegacy.mix.have === 10 && near(sLegacy.mix.haveCuFt, 28, 1e-6) && sLegacy.mix.buy === oldBuy
      && legacyResized.have && legacyResized.have.mixCuFt === 28 && !('bags' in legacyResized.have)
      && sLegacyResized.mix.buy === Math.ceil(Math.max(0, sup.mix.need - 28) / 3.8 - 1e-9)
      && legacyRetyped.have && legacyRetyped.have.mixCuFt === 14 && !('bags' in legacyRetyped.have)
      && near(sQuarts28.mix.haveCuFt, 72 / N.DRY_QT_PER_CUFT, 1e-6) && near(sQuarts38.mix.haveCuFt, sQuarts28.mix.haveCuFt, 1e-6),
      { sLegacy: sLegacy.mix, oldBuy, legacyResized, sLegacyResized: sLegacyResized.mix, legacyRetyped, sQuarts28: sQuarts28.mix, sQuarts38: sQuarts38.mix });
    // reuse plug trays & pots on: tray need drops, mix need and bags to buy still count every fill
    const reuseHalf = N.supplies(eng, year, N.setSupply(halfRec, 'reuseTrays', null, true), fig);
    const reuseKeep = N.supplies(eng, year, N.setSupply(bigKeepRec, 'reuseTrays', null, true), fig);
    check('#785: with Reuse plug trays & pots on, mix still counts every fill and keeps the same buy',
      reuseHalf.reuseTrays === true && plugs.some(id => reuseHalf.rows.find(r => r.id === id).need < sHalf.rows.find(r => r.id === id).need)
      && near(reuseHalf.mix.need, sHalf.mix.need) && reuseHalf.mix.buy === 85
      && near(reuseKeep.mix.need, sBigKeep.mix.need) && reuseKeep.mix.buy === 56 && reuseKeep.mix.haveCuFt === 28,
      { reuseHalf: reuseHalf.mix, reuseKeep: reuseKeep.mix });
    // pack/unpack, backup round trip (IO.join/IO.split/IO.carry) and merge keep mixCuFt
    const M = req(app, 'js/merge.js');
    const withVol = { ...plan, lrfNext: { ...(plan.lrfNext || {}), supplies: bigKeepRec } };
    const cleanNext = IO.split(JSON.parse(JSON.stringify(IO.join(plan, {})))).core;
    const carried = IO.carry(withVol, cleanNext);
    const fileForm = { ...IO.join(withVol, {}), lrfNextKeep: { v: 1, savedAt: '2027-03-01T10:00:00.000Z', keep: { supplies: bigKeepRec } } };
    const backRound = JSON.parse(JSON.stringify(fileForm));
    const backSplit = IO.split(backRound);
    const packRound = IO.unpack(JSON.parse(JSON.stringify(IO.pack(fileForm))));
    const baseM = { ...plan, lrfNext: { ...(plan.lrfNext || {}) } };
    const mineM = { ...plan, lrfNext: { ...(plan.lrfNext || {}), supplies: bigKeepRec } };
    const theirsM = { ...plan, lrfNext: { ...(plan.lrfNext || {}), supplies: N.setSupply(null, 'reuseTrays', null, true) } };
    const joinedM = M.merge(baseM, mineM, theirsM);
    check('#785: pack/unpack, backup round trip, carry and merge keep have.mixCuFt and bagCuFt',
      carried.keep.supplies && carried.keep.supplies.have && carried.keep.supplies.have.mixCuFt === 28 && carried.keep.supplies.bagCuFt === 3.8
      && backRound.lrfNextKeep.keep.supplies.have.mixCuFt === 28 && backSplit.core.plantings.length === plan.plantings.length
      && packRound.lrfNextKeep && packRound.lrfNextKeep.keep.supplies.have.mixCuFt === 28 && packRound.lrfNextKeep.keep.supplies.bagCuFt === 3.8
      && joinedM.ok && joinedM.plan.lrfNext.supplies.have.mixCuFt === 28 && joinedM.plan.lrfNext.supplies.bagCuFt === 3.8 && joinedM.plan.lrfNext.supplies.reuseTrays === true,
      { carried: carried.keep.supplies, packKeep: packRound.lrfNextKeep && packRound.lrfNextKeep.keep.supplies, merged: joinedM.ok ? joinedM.plan.lrfNext.supplies : joinedM.why });
  }
}

// ── 7. what travels and what stays ──
{
  const edited = { ...N.setBench(plan.nursery, plan.nursery.spaces[0].id, { kind: 'outside' }), lrfEdited: true };
  const prev = { ...plan, nursery: edited, lrfNext: { ...(plan.lrfNext || {}), supplies: { have: { rockwool: 20 } } } }, next = IO.split(JSON.parse(JSON.stringify(IO.join ? IO.join(plan, {}) : plan))).core;
  const out = IO.carry(prev, next), plain = IO.carry({ ...plan, lrfNext: {} }, next);
  check('benches changed here stay when an older backup is loaded, and so does what is on the shelf; benches never touched here come from the backup', JSON.stringify(out.plan.nursery) === JSON.stringify(edited) && out.notes.includes('your benches') && ((out.keep.supplies || {}).have || {}).rockwool === 20 && JSON.stringify(plain.plan.nursery) === JSON.stringify(next.nursery) && !plain.notes.includes('your benches'), { notes: out.notes });
  const round = IO.unpack(JSON.parse(JSON.stringify(IO.pack ? IO.pack({ ...plan, nursery: edited }) : { ...plan, nursery: edited, format: undefined })));
  check('a bench\'s kind and count come back from a saved plan as they went in', JSON.stringify((round.nursery || edited).spaces[0]) === JSON.stringify(edited.spaces[0]));
}
// ── 9. a crop grown on without heat ──
{
  const sown = P.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && x.r.sow && x.r.cells && !x.r.tw && String(x.p.date).slice(0, 4) === String(year));
  const byCrop = new Map(); for (const x of sown) byCrop.set(x.p.cropId, (byCrop.get(x.p.cropId) || 0) + 1);
  const cropId = [...byCrop].sort((a, b) => b[1] - a[1])[0][0], mine = sown.filter(x => x.p.cropId === cropId), mid = mine[Math.floor(mine.length / 2)];
  const md = d => iso(d).slice(5), from = md(E.addDays(mid.r.sow, -20)), to = md(E.addDays(mid.r.field, 20)), after = 4;
  const base = add(plan.nursery, { kind: 'unheated', holds: 400, name: 'Summer benches' }), ruled = N.setCool(base, cropId, { from: `${year}-${from}`, to, after }), e = withNursery(ruled), e0 = withNursery(base);
  check('a crop grown on without heat is one line: the crop, two days of the year and the days under heat first', JSON.stringify(ruled.cool) === JSON.stringify([{ cropId, from, to, after }]) && base.cool === undefined && JSON.stringify(N.setCool(ruled, cropId, { after: 7 }).cool) === JSON.stringify([{ cropId, from, to, after: 7 }]) && N.setCool(N.setCool(plan.nursery, cropId, {}), cropId, { from: '' }).cool[0].from === '' && !('cool' in N.removeCool(ruled, cropId)));
  const refused = [throws(() => N.setCool(base, cropId, { from: '13-01' })), throws(() => N.setCool(base, cropId, { to: 'June' })), throws(() => N.setCool(base, cropId, { from: '02-30' })), throws(() => N.setCool(base, cropId, { after: 2.5 })), throws(() => N.setCool(base, cropId, { after: 90 })), throws(() => N.setCool(base, '', {}))];
  check('a day that is not a day of the year, part of a day under heat, or no crop, is refused in words', refused.every(m => typeof m === 'string' && m.length > 10), refused);
  const at = (en, x, d) => en.benchDay(d).items.find(it => it.p.id === x.p.id) || {}, hs = eng.hardenStart(mid.r) || mid.r.field;
  const early = E.addDays(mid.r.sow, after - 1), up = E.addDays(mid.r.sow, after), span = E.dayDiff(hs, mid.r.sow);
  check('its trays stay under heat for their days to come up, then stand on the unheated benches until they harden off', span > after + 1 && at(e, mid, early).cool === false && at(e, mid, up).cool === true && at(e0, mid, up).cool === false && near(e.benchDay(up).pools.unheated.used - e0.benchDay(up).pools.unheated.used, e.benchDay(up).cool - 0) && e.benchDay(up).cool > 0 && near(e.benchDay(up).pools.heated.used, e0.benchDay(up).pools.heated.used - e.benchDay(up).cool), { span, early: at(e, mid, early).cool, up: at(e, mid, up).cool });
  const outOfSeason = mine.filter(x => !(md(x.r.sow) >= from && md(x.r.field) <= to) && (md(E.addDays(x.r.sow, after + 1)) < from || md(E.addDays(x.r.sow, after + 1)) > to));
  check('outside its two days the crop is raised under heat as before', outOfSeason.length > 0 ? outOfSeason.every(x => at(e, x, E.addDays(x.r.sow, after + 1)).cool !== true) : mine.every(x => md(x.r.sow) >= from), outOfSeason.length);
  check('only that crop moves, tower seedlings never do, and nothing leaves the count', [...days()].every(d => { const r = e.benchDay(d), r0 = e0.benchDay(d); return near(r.total, r0.total) && r.items.every(it => !it.cool || (it.p.cropId === cropId && it.kind !== 'rockwool' && !it.harden)) && near(N.KIND_IDS.reduce((n, k) => n + r.pools[k].used, 0), r.total) && STANDS.every(s => near(N.KIND_IDS.reduce((n, k) => n + r.pools[k][s], 0), r[s])); }));
  const sameDates = P.every(p => { const a = eng.calc(p), b = e.calc(e.planting(p.id)); return (!a && !b) || (iso(a.field) === iso(b.field) && iso(a.first) === iso(b.first) && (a.sow ? iso(a.sow) : '') === (b.sow ? iso(b.sow) : '') && a.seeds === b.seeds && a.trays === b.trays); });
  check('the rule moves no sowing, planting or harvest day, no seed and no tray', sameDates);
  // a bench too small for it
  const tight = withNursery(N.setCool(add(plan.nursery, { kind: 'unheated', holds: 1, name: 'One tray' }), cropId, { from, to, after })), fig = N.season(tight, year), peak = N.season(e, year).cool;
  check('a crop sent to benches too small for it puts them over, and the season says how much stands there by rule', fig.pools.unheated.over.length > 0 && fig.pools.unheated.tightest.used > 1 && peak.most > 0 && peak.on && near(fig.cool.most, peak.most), { over: fig.pools.unheated.over.length, most: peak.most });
  check('what hardens off has only the room the crop leaves on the unheated benches', [...days()].every(d => { const r = tight.benchDay(d); return r.pools.unheated.used <= Math.max(r.cool, r.pools.unheated.cap) + 1e-9 && r.hardenIn >= -1e-9; }) && [...days()].some(d => { const r = tight.benchDay(d); return r.cool >= 1 && r.harden > 0 && near(r.hardenIn, r.harden); }));
  const all = withNursery(N.setCool(base, cropId, { from: '', to: '', after: 0 }));
  check('with both days left open the crop is on the unheated benches all year, from the day it is sown', mine.every(x => { const hs2 = eng.hardenStart(x.r); return hs2 && E.dayDiff(hs2, x.r.sow) < 1 ? true : at(all, x, x.r.sow).cool === true; }));
}

// ── 8. a lot weighed where the plan counts seeds ──
{
  const lot = { id: 'lot-1', key: 'v:some-variety', unit: 'g', quantity: 250, usable: true, status: 'usable', name: 'Tray mix', createdAt: '2026-11-01T00:00:00.000Z' };
  const lib = { v: 1, lots: [lot], adjustments: [], legacyImported: {}, performanceNotes: {}, importReceipts: [] }, ctx = { now: '2026-11-12T12:00:00.000Z', uid, year, name: 'test' };
  const rate = SL.perGram({ seedsPerLb: 453.59237 * 120 }), turned = SL.moveLot(lib, 'lot-1', { unit: 'seeds', quantity: Math.floor(250 * rate), reason: 'turned' }, ctx);
  const after = turned.lots.find(l => l.id === 'lot-1');
  check('a lot weighed in grams is turned into seeds by the variety\'s seeds per gram, and the lot handed in is not touched', near(rate, 120) && SL.perGram({ seedsPerG: 300 }) === 300 && SL.perGram({}) === null && after.unit === 'seeds' && after.quantity === 30000 && lot.unit === 'g' && lot.quantity === 250 && turned.adjustments.length === 1);
  check('a part seed is refused, and a change of unit alone still reads the number as it stands', typeof throws(() => SL.moveLot(lib, 'lot-1', { unit: 'seeds', quantity: 10.5 }, ctx)) === 'string' && SL.moveLot(lib, 'lot-1', { unit: 'seeds' }, ctx).lots[0].quantity === 250);
  // a lot's number and where it is kept (from the preview's 88acae3): written trimmed, changed, cleared, and nothing else moves
  const tagged = SL.addLot(lib, { key: 'v:some-variety', unit: 'seeds', quantity: 500, status: 'usable', lotNumber: ' L-77 ', storageNote: ' Fridge B2 ' }, ctx), made = tagged.lots[tagged.lots.length - 1];
  const moved = SL.updateLot(tagged, made.id, { storageNote: 'Shelf 3' }, 'details', ctx) || tagged, m1 = moved.lots.find(l => l.id === made.id), cleared = (SL.updateLot(moved, made.id, { storageNote: '', lotNumber: '' }, 'details', ctx) || moved).lots.find(l => l.id === made.id);
  check('a lot keeps its number and where it is kept, trimmed; changing one keeps the other, and either clears to nothing', made.lotNumber === 'L-77' && made.storageNote === 'Fridge B2' && m1.storageNote === 'Shelf 3' && m1.lotNumber === 'L-77' && m1.quantity === 500 && cleared.storageNote === '' && cleared.lotNumber === '' && SL.addLot(lib, { key: 'v:some-variety', unit: 'seeds', quantity: 1 }, ctx).lots.slice(-1)[0].storageNote === '', { made, m1, cleared });
  const v = plan.varieties.find(x => x.active !== false && !x.deleted);
  const quick = v && SL.quickLot(plan, lib, { varietyId: v.id, quantity: 100, unit: 'seeds', status: 'usable', lotNumber: 'Q-1', storageNote: 'Bin 4' }, ctx), plainQuick = v && SL.quickLot(plan, lib, { varietyId: v.id, quantity: 100, unit: 'seeds', status: 'usable' }, ctx);
  check('a lot added from the seed list keeps the number and the place typed with it, and none when none is typed', !!quick && quick.lot.lotNumber === 'Q-1' && quick.lot.storageNote === 'Bin 4' && plainQuick.lot.lotNumber === '' && plainQuick.lot.storageNote === '', quick && quick.lot);
}

// ── 9b. #419: shared plug trays ignore per-variety sowing figures, equal 3/6-way splits keep rounding tolerance, rockwool matches traysOn ──
{
  const soilBed = plan.beds.find(b => eng.isSoilBed(b) && b.active !== false && b.l >= 20);
  const tpCrop = Lib.crops.find(c => c.method === 'TP' && !c.micro && c.plantingMaterial !== 'plant' && (c.plantingMaterial || c.material) !== 'bulb');
  const cropRec = { ...tpCrop, tray: 128, gh: 4, startDays: 28 };
  const vA = { id: 'v419-a', cropId: tpCrop.id, name: 'Variety 419 A', germ: 95, spc: 1 };
  const vB = { id: 'v419-b', cropId: tpCrop.id, name: 'Variety 419 B', germ: 60, spc: 3 };
  const pA = { id: 'p419-a', cropId: tpCrop.id, varietyId: vA.id, bedId: soilBed.id, date: `${year}-05-15`, ft: 5, startFt: 0, rowsPerBed: 4, inRow: 12, rowSp: 12, sowRounding: 'row' };
  const pB = { id: 'p419-b', cropId: tpCrop.id, varietyId: vB.id, bedId: soilBed.id, date: `${year}-05-15`, ft: 5, startFt: 5, rowsPerBed: 4, inRow: 12, rowSp: 12, sowRounding: 'row' };
  const nextConf = { ...(plan.lrfNext || {}) };
  delete nextConf.trays;
  const eShare = E.create({ ...plan, lrfNext: nextConf, crops: [...(plan.crops || []).filter(c => c.id !== tpCrop.id), cropRec], varieties: [...plan.varieties, vA, vB], plantings: [pA, pB] }, Lib);
  const rA = eShare.calc(pA), rB = eShare.calc(pB);
  check('#419: varieties of one crop sown the same day share plug trays across differing per-variety germ and spc',
    rA && rB && rA.sowing && rB.sowing && rA.sowing.trayGroup && rA.sowing.trayGroup === rB.sowing.trayGroup && rA.sowing.trayGroup.trays === 1 && rA.cells !== rB.cells && rA.seeds !== rB.seeds,
    { gA: rA && rA.sowing && rA.sowing.trayGroup && rA.sowing.trayGroup.id, gB: rB && rB.sowing && rB.sowing.trayGroup && rB.sowing.trayGroup.id, trays: rA && rA.sowing && rA.sowing.trayGroup && rA.sowing.trayGroup.trays, cA: rA && rA.cells, cB: rB && rB.cells });
}
{
  const soilBed = plan.beds.find(b => eng.isSoilBed(b) && b.active !== false);
  const splitBed = { ...soilBed, id: 'b419-split', w: 3, l: 100 };
  const splitCrop = Lib.crops.find(c => !c.micro && c.material !== 'bulb' && c.method === 'DS');
  const cropSpec = { ...splitCrop, inRow: 8, rowSp: 12 };
  const makeSplit = (n, tag) => Array.from({ length: n }, (_, i) => {
    const a0 = 100 * i / n, a1 = 100 * (i + 1) / n;
    return { id: `sp419-${tag}-${i}`, cropId: splitCrop.id, bedId: splitBed.id, date: `${year}-05-10`, ft: a1 - a0, startFt: a0, inRow: 8, rowSp: 12 };
  });
  const s3 = makeSplit(3, '3'), s6 = makeSplit(6, '6');
  const eSplit = E.create({ ...plan, beds: [...plan.beds, splitBed], crops: [...(plan.crops || []).filter(c => c.id !== splitCrop.id), cropSpec], plantings: [...s3, ...s6] }, Lib);
  const p3 = s3.map(p => eSplit.calc(p).plants), p6 = s6.map(p => eSplit.calc(p).plants);
  check('#419: equal three- and six-way bed splits give every share the same plant count',
    p3.every(n => n === 150) && p6.every(n => n === 75),
    { p3, p6 });
}
{
  const rockBad = [];
  for (const d of days()) {
    const bd = eng.benchDay(d), tr = eng.traysOn(d), itemSum = bd.items.filter(it => it.kind === 'rockwool').reduce((n, it) => n + it.eq, 0);
    if (!near(bd.rockwool, tr.carriers, 1e-9) || !near(itemSum, tr.carriers, 1e-9)) rockBad.push({ day: iso(d), bench: bd.rockwool, itemSum, carriers: tr.carriers });
  }
  check('#419: shared rockwool sheets count whole open 10x20 trays in benchDay matching traysOn on every day',
    rockBad.length === 0,
    rockBad.slice(0, 3));
}

// ── 9c. #647: day-bucketed bench index and per-bed standing cache keep edge cases and stay O(1) on quiet days ──
{
  const { performance } = require('perf_hooks');
  const potItem = eng.benchItems().find(it => {
    if (it.kind !== 'prop') return false;
    const pd = eng.potUpDate(it.r);
    return pd && pd > it.from && pd < it.to;
  });
  let potOk = false;
  let potDetail = null;
  if (potItem) {
    const pd = eng.potUpDate(potItem.r);
    const beforeDay = E.addDays(pd, -1);
    const beforeEntry = eng.benchDay(beforeDay).items.find(x => x.p.id === potItem.p.id);
    const onEntry = eng.benchDay(pd).items.find(x => x.p.id === potItem.p.id);
    potOk = Boolean(beforeEntry && beforeEntry.kind === 'tray' && onEntry && onEntry.kind === 'pot');
    potDetail = { id: potItem.p.id, pd: iso(pd), before: beforeEntry && beforeEntry.kind, on: onEntry && onEntry.kind };
  }
  check('#647: cached bench metadata switches from plug tray to pot on pot-up day', potOk, potDetail);

  const propItem = eng.benchItems().find(it => it.kind === 'prop' && E.dayDiff(it.to, it.from) >= 2);
  let edgeOk = false;
  let edgeDetail = null;
  if (propItem) {
    const lastDay = E.addDays(propItem.to, -1);
    const afternoon = new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate(), 14, 30);
    const onLast = eng.benchDay(lastDay).items.some(x => x.p.id === propItem.p.id);
    const onNoon = eng.benchDay(afternoon).items.some(x => x.p.id === propItem.p.id);
    const onRelease = eng.benchDay(propItem.to).items.some(x => x.p.id === propItem.p.id);
    edgeOk = onLast && onNoon && !onRelease;
    edgeDetail = { id: propItem.p.id, lastDay: iso(lastDay), release: iso(propItem.to), onLast, onNoon, onRelease };
  }
  check('#647: day-bucketed bench index holds an item through the day before release, including non-midnight timestamps, and drops it on release day', edgeOk, edgeDetail);

  const soilBed = plan.beds.find(b => eng.isSoilBed(b) && b.active !== false);
  const perCrop = Lib.crops.find(c => eng.isPerennial(c) && !c.micro);
  const dsCrop = Lib.crops.find(c => c.method === 'DS' && !c.micro && !eng.isPerennial(c));
  const estP0 = { id: 'p647-est0', cropId: perCrop.id, bedId: soilBed.id, date: `${year}-05-01`, standId: 'st647' };
  const estP = { id: 'p647-est', cropId: perCrop.id, bedId: soilBed.id, date: `${year + 1}-05-01`, established: true, standId: 'st647' };
  const turnP = { id: 'p647-turn', cropId: dsCrop.id, bedId: soilBed.id, date: `${year}-06-01`, turnover: 5 };
  const eBed = E.create({ ...plan, plantings: [estP0, estP, turnP] }, Lib);
  const turnR = eBed.calc(turnP);
  const standEnd = eBed.standsThrough(turnP, turnR);
  const restDay = E.addDays(standEnd, 1);
  const restStatus = E.create({ ...plan, plantings: [turnP] }, Lib).bedStatus(soilBed, restDay);
  const estBefore = eBed.cropsAt(soilBed.id, new Date(year, 6, 1)).some(r => r.planting.id === estP.id);
  const estInYear = eBed.cropsAt(soilBed.id, new Date(year + 1, 6, 1)).some(r => r.planting.id === estP.id);
  check('#647: per-bed standing cache hides future-year established stands and keeps turnover resting days',
    !estBefore && estInYear && restStatus.crops.length === 0 && restStatus.resting === true,
    { estBefore, estInYear, restCrops: restStatus.crops.length, resting: restStatus.resting });

  const smallEng = E.create({ ...plan, plantings: plan.plantings.slice(0, 10) }, Lib);
  const bigEng = E.create(plan, Lib);
  const quietDay = new Date(year + 2, 6, 1);
  for (let i = 0; i < 100; i++) {
    smallEng.benchDay(quietDay);
    smallEng.traysOn(quietDay);
    bigEng.benchDay(quietDay);
    bigEng.traysOn(quietDay);
  }
  const smallRuns = [];
  const bigRuns = [];
  // the quickest of many rounds: another program at work on the same computer can only add to a round, never take from it
  for (let round = 0; round < 25; round++) {
    const t0 = performance.now();
    for (let i = 0; i < 1000; i++) {
      smallEng.benchDay(quietDay);
      smallEng.traysOn(quietDay);
    }
    smallRuns.push(performance.now() - t0);
    const t1 = performance.now();
    for (let i = 0; i < 1000; i++) {
      bigEng.benchDay(quietDay);
      bigEng.traysOn(quietDay);
    }
    bigRuns.push(performance.now() - t1);
  }
  const small = Math.min(...smallRuns), big = Math.min(...bigRuns), ratio = big / Math.max(small, 0.1);
  check('#647: benchDay and traysOn stay O(1) on empty days regardless of planting count',
    ratio < 5,
    { smallMs: +small.toFixed(2), bigMs: +big.toFixed(2), ratio: +ratio.toFixed(2) });
}

// ── 9d. #780: occupied plug trays stay whole on the bench when one planting in a shared tray fails ──
{
  const inv0 = plan.seedInventory || SL.emptyInventory();
  const at = d => `${d}T12:00:00.000Z`;
  const sowAll = (basePlan, list, sowIso) => {
    const e0 = E.create(basePlan, Lib);
    const ctx = { now: at(sowIso), uid, today: `${year}-12-31`, year };
    let inv = inv0;
    const out = [];
    for (const p of list) {
      const res = W.record(e0, inv, p, 'sow', { date: sowIso, follow: false }, ctx);
      out.push(res.planting);
      if (res.inventory) inv = res.inventory;
    }
    return { plantings: out, seedInventory: inv };
  };
  const plugSum = tr => tr.plug.reduce((n, x) => n + x.n, 0);
  const poolsConsistent = row => {
    const pSum = N.KIND_IDS.reduce((n, k) => n + row.pools[k].used, 0);
    if (!near(pSum, row.total, 1e-6)) return false;
    for (const k of N.KIND_IDS) {
      const itemSum = row.items.reduce((n, it) => n + (it.space ? it.space[k] : 0), 0);
      if (!near(itemSum, row.pools[k].used, 1e-6)) return false;
    }
    return true;
  };

  // 1. Find a 1-tray 2-planting shared plug batch (preferably potup) where one planting has < 0.5 tray share
  const batchesByKey = new Map();
  for (const p of P) {
    const r = eng.calc(p);
    if (!r || !r.sow || r.tw || r.c.prop === 'pot' || !r.sowing || r.sowing.trayGroup || !r.sowing.shared) continue;
    if (r.sowing.batch && r.sowing.batch.trays !== 1) continue;
    const list = batchesByKey.get(r.sowing.batchId) || [];
    list.push({ p, r });
    batchesByKey.set(r.sowing.batchId, list);
  }
  const pairBatches = [...batchesByKey.values()].filter(l => l.length === 2 && l.some(x => x.r.sowing.trays < 0.5) && l.some(x => x.r.sowing.trays >= 0.5));
  const pickedPair = pairBatches.find(l => l[0].r.c.prop === 'potup' && eng.potUpDate(l[0].r) && E.dayDiff(eng.potUpDate(l[0].r), l[0].r.sow) > 3) || pairBatches[0];
  check('#780: sample plan has a 1-tray shared plug batch with a sub-half planting', !!pickedPair, { count: pairBatches.length });
  if (pickedPair) {
    const sorted = pickedPair.slice().sort((a, b) => b.r.sowing.trays - a.r.sowing.trays);
    const big = sorted[0], small = sorted[1];
    const sowIso = iso(big.r.sow);
    const pd0 = eng.potUpDate(big.r);
    const checkDate = pd0 && pd0 > E.addDays(big.r.sow, 2) ? E.addDays(pd0, -2) : E.addDays(big.r.sow, 2);
    const checkIso = iso(checkDate);
    const isoBase = { ...plan, plantings: [big.p, small.p] };
    const { plantings: sownPair, seedInventory: invAfter } = sowAll(isoBase, [big.p, small.p], sowIso);
    const planBoth = { ...isoBase, plantings: sownPair, seedInventory: invAfter };
    const planFailBig = { ...planBoth, plantings: [W.fail(sownPair[0], checkIso, at(checkIso)), sownPair[1]] };
    const planFailSmall = { ...planBoth, plantings: [sownPair[0], W.fail(sownPair[1], checkIso, at(checkIso))] };
    const planFailBoth = { ...planBoth, plantings: [W.fail(sownPair[0], checkIso, at(checkIso)), W.fail(sownPair[1], checkIso, at(checkIso))] };
    const planUndo = { ...planBoth, plantings: [W.fail(planFailBig.plantings[0], null), sownPair[1]] };
    const planReload = IO.unpack(JSON.parse(JSON.stringify(IO.pack(planFailBig))));

    const eBoth = E.create(planBoth, Lib), eFailBig = E.create(planFailBig, Lib), eFailSmall = E.create(planFailSmall, Lib);
    const eFailBoth = E.create(planFailBoth, Lib), eUndo = E.create(planUndo, Lib), eReload = E.create(planReload, Lib);
    const bdBoth = eBoth.benchDay(checkDate, true), bdFailBig = eFailBig.benchDay(checkDate, true);
    const bdFailSmall = eFailSmall.benchDay(checkDate, true), bdFailBoth = eFailBoth.benchDay(checkDate, true);
    const bdUndo = eUndo.benchDay(checkDate, true), bdReload = eReload.benchDay(checkDate, true);
    const trFailBig = eFailBig.traysOn(checkDate), trFailSmall = eFailSmall.traysOn(checkDate), trFailBoth = eFailBoth.traysOn(checkDate);

    check('#780: failing bed 1, bed 2, neither, or both keeps 1 space while any survivor remains and frees it when both fail (plus undo and reload)',
      near(bdBoth.tray, 1) && near(bdBoth.pools.heated.used, 1) && poolsConsistent(bdBoth)
      && near(bdFailBig.tray, 1) && near(bdFailBig.pools.heated.used, 1) && Math.round(bdFailBig.pools.heated.used) === 1
      && plugSum(trFailBig) === 1 && bdFailBig.items.length === 1 && near(bdFailBig.items[0].space.heated, 1) && poolsConsistent(bdFailBig)
      && near(bdFailSmall.tray, 1) && near(bdFailSmall.pools.heated.used, 1) && plugSum(trFailSmall) === 1 && poolsConsistent(bdFailSmall)
      && near(bdFailBoth.tray, 0) && near(bdFailBoth.total, 0) && plugSum(trFailBoth) === 0 && bdFailBoth.items.length === 0
      && near(bdUndo.tray, 1) && bdUndo.items.length === 2
      && near(bdReload.tray, 1) && near(bdReload.pools.heated.used, 1) && bdReload.items.length === 1,
      {
        both: bdBoth.pools.heated.used, failBig: [bdFailBig.tray, bdFailBig.pools.heated.used, plugSum(trFailBig)],
        failSmall: [bdFailSmall.tray, plugSum(trFailSmall)], failBoth: [bdFailBoth.tray, plugSum(trFailBoth)],
        reload: [bdReload.tray, bdReload.items.length]
      });

    // Recorded seed, already-filled tray in Supplies, survivor yield and dates stay unchanged
    const seedKey = SL.sowing(eBoth, sownPair[0]).key + '|' + SL.sowing(eBoth, sownPair[0]).unit;
    const reqRow = e => SL.required(e).rows.find(x => x.key === seedKey);
    const supTray = e => N.supplies(e, year, null).rows.find(r => r.id === 'tray-' + big.r.sowing.tray.cells);
    const rSurvBefore = eBoth.calc(sownPair[1]), rSurvAfter = eFailBig.calc(planFailBig.plantings[1]);
    const ySurvBefore = eBoth.yieldOf(sownPair[1], rSurvBefore), ySurvAfter = eFailBig.yieldOf(planFailBig.plantings[1], rSurvAfter);
    check('#780: keeping the occupied tray keeps recorded seed and filled tray history without moving survivor dates or yields',
      reqRow(eFailBig).total === reqRow(eBoth).total && reqRow(eFailBoth).total === reqRow(eBoth).total
      && supTray(eFailBig).fills === 1 && supTray(eFailBoth).fills === 1
      && iso(rSurvAfter.sow) === iso(rSurvBefore.sow) && iso(rSurvAfter.field) === iso(rSurvBefore.field)
      && near(ySurvAfter.units, ySurvBefore.units, 1e-6),
      { req: [reqRow(eBoth).total, reqRow(eFailBig).total, reqRow(eFailBoth).total], fills: [supTray(eFailBig).fills, supTray(eFailBoth).fills] });

    // Potting transition: before pot-up = 1 plug tray; early pot-up of bed 1 keeps bed 2's 1 plug tray alongside pots; on pot-up day plug tray leaves
    if (pd0 && pd0 > E.addDays(big.r.sow, 2)) {
      const earlyPotIso = iso(E.addDays(pd0, -2));
      const p0PotEarly = { ...sownPair[0], done: { ...sownPair[0].done, potup: earlyPotIso } };
      const eEarlyPot = E.create({ ...planBoth, plantings: [p0PotEarly, sownPair[1]] }, Lib);
      const bdEarly = eEarlyPot.benchDay(E.s2d(earlyPotIso), true);
      const bdOnPot = eFailBig.benchDay(pd0, true);
      // Also check a locked multi-variety shared pot-up trayGroup where one variety pots up early while its partner stays in the shared tray
      const soilBeds = plan.beds.filter(b => eng.isSoilBed(b) && b.active !== false && b.l >= 20);
      const potCrop = { ...big.r.c, id: 'c780-potgrp', name: 'Test 780 PotGrp', prop: 'potup', tray: 50, gh: 6, startDays: 42, potUpWk: 2, potSize: 4.5, germ: 100, spare: 0, inRow: 12, rowSp: 12 };
      const vP1 = { id: 'v780-p1', cropId: potCrop.id, name: 'Pot Var 1' };
      const vP2 = { id: 'v780-p2', cropId: potCrop.id, name: 'Pot Var 2' };
      const pG1 = { id: 'p780-g1', cropId: potCrop.id, varietyId: vP1.id, bedId: soilBeds[0].id, date: `${year}-05-28`, ft: 15, startFt: 0, rowsPerBed: 1, inRow: 12, rowSp: 12, sowRounding: 'row' };
      const pG2 = { id: 'p780-g2', cropId: potCrop.id, varietyId: vP2.id, bedId: soilBeds[1].id, date: `${year}-05-28`, ft: 10, startFt: 0, rowsPerBed: 1, inRow: 12, rowSp: 12, sowRounding: 'row' };
      const nextClean = { ...(plan.lrfNext || {}) };
      delete nextClean.trays;
      const potBase = { ...plan, lrfNext: nextClean, crops: [...(plan.crops || []), potCrop], varieties: [...plan.varieties, vP1, vP2], plantings: [pG1, pG2] };
      const ePotBase = E.create(potBase, Lib);
      const gSowIso = iso(ePotBase.calc(pG1).sow);
      const gPd = ePotBase.potUpDate(ePotBase.calc(pG1));
      const { plantings: sownGrp } = sowAll(potBase, [pG1, pG2], gSowIso);
      const gEarlyIso = iso(E.addDays(gPd, -2));
      const eGrpEarly = E.create({ ...potBase, plantings: [{ ...sownGrp[0], done: { ...sownGrp[0].done, potup: gEarlyIso } }, sownGrp[1]] }, Lib);
      const bdGrpEarly = eGrpEarly.benchDay(E.s2d(gEarlyIso), true);
      const bdGrpOnPot = eGrpEarly.benchDay(gPd, true);
      check('#780: potting transitions keep 1 plug tray while one member stays in plugs and release the plug tray on pot-up day',
        near(bdEarly.tray, 1) && bdEarly.pot > 0 && plugSum(eEarlyPot.traysOn(E.s2d(earlyPotIso))) === 1 && poolsConsistent(bdEarly)
        && near(bdOnPot.tray, 0) && bdOnPot.pot > 0 && plugSum(eFailBig.traysOn(pd0)) === 0 && poolsConsistent(bdOnPot)
        && near(bdGrpEarly.tray, 1) && bdGrpEarly.pot > 0 && plugSum(eGrpEarly.traysOn(E.s2d(gEarlyIso))) === 1 && poolsConsistent(bdGrpEarly)
        && near(bdGrpOnPot.tray, 0) && bdGrpOnPot.pot > 0 && plugSum(eGrpEarly.traysOn(gPd)) === 0 && poolsConsistent(bdGrpOnPot),
        { early: { tray: bdEarly.tray, pot: bdEarly.pot }, onPot: { tray: bdOnPot.tray, pot: bdOnPot.pot }, grpEarly: { tray: bdGrpEarly.tray, pot: bdGrpEarly.pot }, grpOnPot: { tray: bdGrpOnPot.tray, pot: bdGrpOnPot.pot } });
    }
  }

  // 2. Full sample cross-check: every shared plug group/batch isolated, each member failed one by one the day after sowing
  const sharedPlugLots = new Map();
  for (const p of P) {
    const r = eng.calc(p);
    if (!r || !r.sow || r.tw || r.c.prop === 'pot' || !r.sowing) continue;
    const k = r.sowing.trayGroup ? 'G:' + r.sowing.trayGroup.id : r.sowing.shared ? 'B:' + r.sowing.batchId : null;
    if (!k) continue;
    const list = sharedPlugLots.get(k) || [];
    list.push({ p, r });
    sharedPlugLots.set(k, list);
  }
  const mismatches = [];
  let cases = 0;
  for (const members of sharedPlugLots.values()) {
    if (members.length < 2) continue;
    const sowIso = iso(members[0].r.sow);
    const nextDay = E.addDays(members[0].r.sow, 1);
    const nextIso = iso(nextDay);
    const sown = members.map(m => ({ ...m.p, done: { ...(m.p.done || {}), sow: sowIso } }));
    for (let i = 0; i < sown.length; i++) {
      cases++;
      const testP = sown.map((p, j) => (j === i ? W.fail(p, nextIso, at(nextIso)) : p));
      const eT = E.create({ ...plan, plantings: testP }, Lib);
      const bdT = eT.benchDay(nextDay, true);
      const trT = eT.traysOn(nextDay);
      const trN = plugSum(trT);
      if (!near(bdT.tray, trN, 1e-6) || Math.round(bdT.pools.heated.used) < trN || !poolsConsistent(bdT)) {
        mismatches.push({ failed: sown[i].id, bdTray: bdT.tray, trN, heated: bdT.pools.heated.used });
      }
    }
  }
  check('#780: across every shared plug group in the sample plan, failing any single member keeps benchDay matching traysOn with zero vanished trays',
    cases >= 20 && mismatches.length === 0,
    { cases, mismatches: mismatches.slice(0, 5) });

  // 3. Two partial groups on the same day, capacity warning, and bench floor drawing (N.floor)
  {
    const soilBeds = plan.beds.filter(b => eng.isSoilBed(b) && b.active !== false && b.l >= 20);
    const tpCrops = Lib.crops.filter(c => c.method === 'TP' && !c.micro && c.prop !== 'pot' && c.plantingMaterial !== 'plant' && (c.plantingMaterial || c.material) !== 'bulb');
    const c1 = { ...tpCrops[0], id: 'c780-a', name: 'Test 780 A', prop: 'tray', tray: 50, gh: 4, startDays: 28, inRow: 12, rowSp: 12 };
    const c2 = { ...tpCrops[1], id: 'c780-b', name: 'Test 780 B', prop: 'tray', tray: 72, gh: 4, startDays: 28, inRow: 12, rowSp: 12 };
    const v1 = { id: 'v780-a', cropId: c1.id, name: 'Var 780 A' };
    const v2 = { id: 'v780-b', cropId: c2.id, name: 'Var 780 B' };
    const fieldIso = `${year}-05-15`;
    const mk = (id, cropId, varietyId, bedId, ft) => ({ id, cropId, varietyId, bedId, date: fieldIso, ft, startFt: 0, rowsPerBed: 1, inRow: 12, rowSp: 12, sowRounding: 'row' });
    const g1Big = mk('p780-1a', c1.id, v1.id, soilBeds[0].id, 13);
    const g1Small = mk('p780-1b', c1.id, v1.id, soilBeds[1].id, 10);
    const g2Big = mk('p780-2a', c2.id, v2.id, soilBeds[0].id, 20);
    const g2Small = mk('p780-2b', c2.id, v2.id, soilBeds[1].id, 8);
    const tightNursery = { packing: 85, harden: 7, spaces: [{ id: 'b780-h', name: 'Small heated', w: 3, l: 6, kind: 'heated', active: true, holds: 1 }], benchAreas: [] };
    const roomyNursery = { packing: 85, harden: 7, spaces: [{ id: 'b780-h', name: 'Roomy heated', w: 3, l: 6, kind: 'heated', active: true, holds: 4 }], benchAreas: [] };
    const baseTwo = { ...plan, crops: [...(plan.crops || []), c1, c2], varieties: [...plan.varieties, v1, v2], plantings: [g1Big, g1Small, g2Big, g2Small] };
    const sowDayTwo = iso(E.create(baseTwo, Lib).calc(g1Big).sow);
    const failIso = iso(E.addDays(E.s2d(sowDayTwo), 3));
    const failDate = E.s2d(failIso);
    const twoPlantings = [
      W.fail({ ...g1Big, done: { sow: sowDayTwo } }, failIso, at(failIso)),
      { ...g1Small, done: { sow: sowDayTwo } },
      W.fail({ ...g2Big, done: { sow: sowDayTwo } }, failIso, at(failIso)),
      { ...g2Small, done: { sow: sowDayTwo } }
    ];
    const eTight = E.create({ ...baseTwo, nursery: tightNursery, plantings: twoPlantings }, Lib);
    const eRoomy = E.create({ ...baseTwo, nursery: roomyNursery, plantings: twoPlantings }, Lib);
    const bdTight = eTight.benchDay(failDate, true);
    const bdRoomy = eRoomy.benchDay(failDate, true);
    const figTight = N.season(eTight, year);
    const loadsOf = row => ({ heated: row.items.map(it => ({ stand: it.kind, key: `${it.kind}|${it.p.cropId}`, n: it.space.heated })), unheated: [], outside: [] });
    const flTight = N.floor(eTight.benchList(), bdTight.pools, loadsOf(bdTight));
    const flRoomy = N.floor(eRoomy.benchList(), bdRoomy.pools, loadsOf(bdRoomy));
    check('#780: two partial plug groups sum to 2 spaces, trigger capacity warning on a 1-space bench, and draw 2 trays when room allows',
      near(bdTight.tray, 2) && near(bdTight.pools.heated.used, 2) && near(bdTight.pools.heated.over, 1) && near(bdTight.over, 1)
      && plugSum(eTight.traysOn(failDate)) === 2 && figTight.pools.heated.over.length > 0
      && flTight.kinds.heated.used === 2 && flTight.kinds.heated.over === 1 && flTight.benches[0].used === 1
      && flRoomy.kinds.heated.used === 2 && flRoomy.kinds.heated.over === 0 && flRoomy.benches[0].used === 2 && flRoomy.benches[0].parts.length === 2,
      { tight: [bdTight.tray, bdTight.over, flTight.kinds.heated], roomy: [bdRoomy.tray, flRoomy.kinds.heated, flRoomy.benches[0].parts] });
  }

  // 4. Multi-tray shared plug group using #678 row identity (1-tray survivor vs 2-tray straddling survivor vs 3-variety middle failure)
  {
    const soilBeds = plan.beds.filter(b => eng.isSoilBed(b) && b.active !== false && b.l >= 20);
    const tpCrop = Lib.crops.find(c => c.method === 'TP' && !c.micro && c.prop !== 'pot' && c.plantingMaterial !== 'plant' && (c.plantingMaterial || c.material) !== 'bulb');
    const cMulti = { ...tpCrop, id: 'c780-multi', name: 'Test 780 Multi', prop: 'tray', tray: 50, gh: 4, startDays: 28, germ: 100, spare: 0, inRow: 12, rowSp: 12 };
    const vA = { id: 'v780-mA', cropId: cMulti.id, name: 'AAA Early' };
    const vB = { id: 'v780-mB', cropId: cMulti.id, name: 'BBB Span' };
    const vC = { id: 'v780-mC', cropId: cMulti.id, name: 'CCC Tail' };
    const fieldIso = `${year}-05-20`;
    const nextClean = { ...(plan.lrfNext || {}) };
    delete nextClean.trays;
    // 50-cell tray = 10 rows x 5 cols.
    // Two-variety group: A = 40 plants (8 rows: 0..8, tray 0 only), B = 15 plants (3 rows: 8..11, trays 0 and 1). Total 55 cells = 2 trays.
    const mk = (id, vId, bedId, ft) => ({ id, cropId: cMulti.id, varietyId: vId, bedId, date: fieldIso, ft, startFt: 0, rowsPerBed: 1, inRow: 12, rowSp: 12, sowRounding: 'row' });
    const pA = mk('p780-mA', vA.id, soilBeds[0].id, 40);
    const pB = mk('p780-mB', vB.id, soilBeds[1].id, 15);
    const base2 = { ...plan, lrfNext: nextClean, crops: [...(plan.crops || []), cMulti], varieties: [...plan.varieties, vA, vB, vC], plantings: [pA, pB] };
    const e2Base = E.create(base2, Lib);
    const sowIso = iso(e2Base.calc(pA).sow);
    const dCheck = E.addDays(E.s2d(sowIso), 2), isoCheck = iso(dCheck);
    const sA = { ...pA, done: { sow: sowIso } }, sB = { ...pB, done: { sow: sowIso } };
    const e2Both = E.create({ ...base2, plantings: [sA, sB] }, Lib);
    const e2FailA = E.create({ ...base2, plantings: [W.fail(sA, isoCheck, at(isoCheck)), sB] }, Lib);
    const e2FailB = E.create({ ...base2, plantings: [sA, W.fail(sB, isoCheck, at(isoCheck))] }, Lib);
    const e2FailBoth = E.create({ ...base2, plantings: [W.fail(sA, isoCheck, at(isoCheck)), W.fail(sB, isoCheck, at(isoCheck))] }, Lib);
    const rA2 = e2Both.calc(sA), rB2 = e2Both.calc(sB);
    check('#780: multi-tray plug group uses #678 row identity (straddling survivor keeps 2 trays, single-tray survivor drops to 1 tray)',
      rA2.sowing.rowsFrom === 0 && rA2.sowing.rowsTo === 8 && rB2.sowing.rowsFrom === 8 && rB2.sowing.rowsTo === 11
      && near(e2Both.benchDay(dCheck).tray, 2) && plugSum(e2Both.traysOn(dCheck)) === 2
      && near(e2FailA.benchDay(dCheck).tray, 2) && plugSum(e2FailA.traysOn(dCheck)) === 2 && poolsConsistent(e2FailA.benchDay(dCheck, true))
      && near(e2FailB.benchDay(dCheck).tray, 1) && plugSum(e2FailB.traysOn(dCheck)) === 1 && poolsConsistent(e2FailB.benchDay(dCheck, true))
      && near(e2FailBoth.benchDay(dCheck).tray, 0) && plugSum(e2FailBoth.traysOn(dCheck)) === 0,
      {
        spans: [[rA2.sowing.rowsFrom, rA2.sowing.rowsTo], [rB2.sowing.rowsFrom, rB2.sowing.rowsTo]],
        both: [e2Both.benchDay(dCheck).tray, plugSum(e2Both.traysOn(dCheck))],
        failA: [e2FailA.benchDay(dCheck).tray, plugSum(e2FailA.traysOn(dCheck))],
        failB: [e2FailB.benchDay(dCheck).tray, plugSum(e2FailB.traysOn(dCheck))]
      });

    // Three-variety 2-tray group: A = 10 cells (rows 0..2, tray 0), B = 50 cells (rows 2..12, trays 0 & 1), C = 10 cells (rows 12..14, tray 1).
    // When B fails, A and C together have sum(n) < 1, yet sit on two separate physical trays (0 and 1).
    const p3A = mk('p780-3A', vA.id, soilBeds[0].id, 10);
    const p3B = mk('p780-3B', vB.id, soilBeds[1].id, 50);
    const p3C = mk('p780-3C', vC.id, soilBeds[2].id, 10);
    const s3 = [p3A, p3B, p3C].map(p => ({ ...p, done: { sow: sowIso } }));
    const e3FailMid = E.create({ ...base2, plantings: [s3[0], W.fail(s3[1], isoCheck, at(isoCheck)), s3[2]] }, Lib);
    const bd3 = e3FailMid.benchDay(dCheck, true);
    check('#780: when middle variety fails across a 2-tray group, surviving varieties on tray 1 and tray 2 keep 2 spaces',
      near(bd3.tray, 2) && plugSum(e3FailMid.traysOn(dCheck)) === 2 && poolsConsistent(bd3),
      { bdTray: bd3.tray, trN: plugSum(e3FailMid.traysOn(dCheck)) });

    // Non-standard tray footprint (15 x 20 in = 1.5 tray spaces) scales by tray area, not 1.0
    const wideTray = { id: 'tray-780-wide', name: 'Wide 50-cell', cells: 50, rows: 10, columns: 5, widthIn: 15, lengthIn: 20, active: true };
    const pW1 = { ...mk('p780-w1', vA.id, soilBeds[0].id, 15), trayId: wideTray.id };
    const pW2 = { ...mk('p780-w2', vA.id, soilBeds[1].id, 10), trayId: wideTray.id };
    const baseWide = { ...base2, nursery: { ...(plan.nursery || {}), trayTypes: [...((plan.nursery && plan.nursery.trayTypes) || []), wideTray] }, plantings: [pW1, pW2] };
    const sW1 = { ...pW1, done: { sow: sowIso } }, sW2 = { ...pW2, done: { sow: sowIso } };
    const eWideFail = E.create({ ...baseWide, plantings: [W.fail(sW1, isoCheck, at(isoCheck)), sW2] }, Lib);
    const bdWide = eWideFail.benchDay(dCheck, true);
    check('#780: custom-footprint shared tray keeps its full tray-space footprint (1.5 spaces) when one planting fails',
      near(bdWide.tray, 1.5) && near(bdWide.pools.heated.used, 1.5) && plugSum(eWideFail.traysOn(dCheck)) === 1 && poolsConsistent(bdWide),
      { bdTray: bdWide.tray, heated: bdWide.pools.heated.used, trN: plugSum(eWideFail.traysOn(dCheck)) });
  }

  // 5. Outdoor starts, cool-rule crops, and hardening off preserve accurate pool locations when a shared plug tray loses one planting
  {
    const soilBeds = plan.beds.filter(b => eng.isSoilBed(b) && b.active !== false && b.l >= 20);
    const tpCrop = Lib.crops.find(c => c.method === 'TP' && !c.micro && c.prop !== 'pot' && c.plantingMaterial !== 'plant' && (c.plantingMaterial || c.material) !== 'bulb');
    const cLoc = { ...tpCrop, id: 'c780-loc', name: 'Test 780 Loc', prop: 'tray', tray: 50, gh: 4, startDays: 28, hardenDays: 7, inRow: 12, rowSp: 12 };
    const vLoc = { id: 'v780-loc', cropId: cLoc.id, name: 'Var 780 Loc' };
    const fieldIso = `${year}-05-20`;
    const mk = (id, bedId, ft, extra = {}) => ({ id, cropId: cLoc.id, varietyId: vLoc.id, bedId, date: fieldIso, ft, startFt: 0, rowsPerBed: 1, inRow: 12, rowSp: 12, sowRounding: 'row', ...extra });
    const baseNursery = {
      packing: 85, harden: 7, benchAreas: [],
      spaces: [
        { id: 'b780-h', name: 'Heat', w: 3, l: 6, kind: 'heated', active: true, holds: 10 },
        { id: 'b780-u', name: 'Cold', w: 3, l: 6, kind: 'unheated', active: true, holds: 10 },
        { id: 'b780-o', name: 'Out', w: 3, l: 6, kind: 'outside', active: true, holds: 10 }
      ]
    };
    const p1 = mk('p780-l1', soilBeds[0].id, 13);
    const p2 = mk('p780-l2', soilBeds[1].id, 10);
    const baseLoc = { ...plan, nursery: baseNursery, crops: [...(plan.crops || []), cLoc], varieties: [...plan.varieties, vLoc], plantings: [p1, p2] };
    const sowIso = iso(E.create(baseLoc, Lib).calc(p1).sow);
    const failIso = iso(E.addDays(E.s2d(sowIso), 2));
    const hardenDay = E.addDays(E.s2d(fieldIso), -3);
    const coolDay = E.addDays(E.s2d(sowIso), 10);

    // Hardening off: surviving half keeps 1 full tray in harden / unheated pool (0 heated)
    const pairFail = [W.fail({ ...p1, done: { sow: sowIso } }, failIso, at(failIso)), { ...p2, done: { sow: sowIso } }];
    const eHarden = E.create({ ...baseLoc, plantings: pairFail }, Lib);
    const bdHarden = eHarden.benchDay(hardenDay, true);

    // Cool rule: surviving half keeps 1 full tray in cool / unheated pool (0 heated)
    const coolNursery = N.setCool(baseNursery, cLoc.id, { from: '', to: '', after: 3 });
    const eCool = E.create({ ...baseLoc, nursery: coolNursery, plantings: pairFail }, Lib);
    const bdCool = eCool.benchDay(coolDay, true);

    // Raised outside: surviving half keeps 1 full tray in outside pool (0 heated)
    const outFail = pairFail.map(p => ({ ...p, raisedOutside: true }));
    const eOut = E.create({ ...baseLoc, plantings: outFail }, Lib);
    const bdOut = eOut.benchDay(coolDay, true);

    check('#780: surviving partial plug trays keep 1 full space in their true pool (hardening, cool-rule unheated, and raised-outside)',
      near(bdHarden.harden, 1) && near(bdHarden.pools.unheated.used, 1) && near(bdHarden.pools.heated.used, 0) && poolsConsistent(bdHarden)
      && near(bdCool.cool, 1) && near(bdCool.pools.unheated.used, 1) && near(bdCool.pools.heated.used, 0) && poolsConsistent(bdCool)
      && near(bdOut.pools.outside.used, 1) && near(bdOut.pools.heated.used, 0) && near(bdOut.items[0].space.outside, 1) && poolsConsistent(bdOut),
      { harden: bdHarden.pools, cool: bdCool.pools, out: bdOut.pools });
  }

  // 6. Shared rockwool keeps existing behavior when one crop fails
  {
    const towers = P.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && x.r.tw && x.r.sowing && x.r.sowing.trayGroup && x.r.sowing.trayGroup.medium === 'rockwool');
    const twGroup = towers.length ? towers[0].r.sowing.trayGroup : null;
    const twMembers = twGroup ? towers.filter(x => x.r.sowing.trayGroup === twGroup) : [];
    check('#780: sample plan has a shared rockwool group to verify rockwool behavior stays intact', twMembers.length >= 2);
    if (twMembers.length >= 2) {
      const sowIso = iso(twMembers[0].r.sow);
      const nextDay = E.addDays(twMembers[0].r.sow, 1), nextIso = iso(nextDay);
      const sown = twMembers.map(m => ({ ...m.p, done: { ...(m.p.done || {}), sow: sowIso } }));
      const eRw = E.create({ ...plan, plantings: [W.fail(sown[0], nextIso, at(nextIso)), ...sown.slice(1)] }, Lib);
      const bdRw = eRw.benchDay(nextDay, true), trRw = eRw.traysOn(nextDay);
      check('#780: shared rockwool keeps whole open carrier trays matching traysOn when one member fails',
        trRw.carriers >= 1 && near(bdRw.rockwool, trRw.carriers, 1e-6) && poolsConsistent(bdRw),
        { rockwool: bdRw.rockwool, carriers: trRw.carriers });
    }
  }
}

// ── 9e. #781: delayed potting date governs bench space, tray release, pots, carriers and mix ──
{
  const gmAll = P.filter(p => {
    const r = eng.calc(p);
    const v = p.varietyId && eng.variety(p.varietyId);
    return r && !r.tw && r.c.prop === 'potup' && v && /gable moon/i.test(v.name) && String(p.date).slice(0, 4) === String(year);
  }).sort((a, b) => eng.calc(b).plants - eng.calc(a).plants);
  check('#781: sample plan holds the two Gable Moon pot-up plantings', gmAll.length === 2, gmAll.map(p => p.id));
  if (gmAll.length === 2) {
    const deep = x => JSON.parse(JSON.stringify(x));
    const roundtrip = pl => IO.unpack(JSON.parse(JSON.stringify(IO.pack(pl))));
    const basePlan = { ...plan, plantings: gmAll.map(deep) };
    const baseEng = E.create(basePlan, Lib);
    const bedIds = gmAll.map(p => p.bedId);
    const byBed = (pl, bedId) => pl.plantings.find(p => p.bedId === bedId);
    const sowKey = SL.sowing(baseEng, byBed(basePlan, bedIds[0])).key;
    const inv0 = { ...SL.emptyInventory(), lots: [{ id: 'lot-781', key: sowKey, vendor: 'Test', year, unit: 'seeds', quantity: 100, usable: true }] };
    const sowDay = iso(baseEng.calc(byBed(basePlan, bedIds[0])).plannedSow);
    const origPot = iso(baseEng.potUpPlanned(baseEng.calc(byBed(basePlan, bedIds[0]))));
    const fieldDay = iso(baseEng.calc(byBed(basePlan, bedIds[0])).field);
    const delayDay = iso(E.addDays(E.s2d(origPot), 7));
    const midDay = iso(E.addDays(E.s2d(origPot), 3));
    const afterDay = iso(E.addDays(E.s2d(delayDay), 1));
    const altDay = iso(E.addDays(E.s2d(delayDay), -2));
    const earlyDay = iso(E.addDays(E.s2d(origPot), -3));
    const withP = (pl, next) => ({ ...pl, plantings: pl.plantings.map(p => (p.id === next.id ? next : p)) });
    const recordBeds = (pl, inv, beds, kind, date) => {
      let cur = pl;
      let curInv = inv;
      for (const bedId of beds) {
        const e = E.create(cur, Lib);
        const target = byBed(cur, bedId);
        const res = W.record(e, curInv, target, kind, { date }, { today: `${year}-12-31`, now: `${date}T12:00:00Z`, uid });
        cur = withP(cur, res.planting);
        if (res.inventory) curInv = res.inventory;
      }
      return { pl: cur, inv: curInv };
    };
    const delayBeds = (pl, beds, kind, date) => {
      let cur = pl;
      for (const bedId of beds) {
        const e = E.create(cur, Lib);
        const target = byBed(cur, bedId);
        const res = W.delay(e, target, kind, date);
        if (res) cur = withP(cur, res.planting);
      }
      return cur;
    };
    const supOf = (pl, own = null) => {
      const e = E.create(own ? { ...pl, lrfNext: { ...(pl.lrfNext || {}), supplies: own } } : pl, Lib);
      return { e, s: N.supplies(e, year, own), fig: N.season(e, year) };
    };
    const rowBy = (s, id) => s.rows.find(r => r.id === id) || null;
    const carrierRow = s => s.rows.find(r => r.pockets) || null;
    const held15 = { pockets: 15 };   // a farm whose trays hold 15, with the benches still at 10: both counts have to follow the delay

    // 1. Sow both on planned sow day (25 cells, 1 tray, 25 seeds) and delay Pot up by 7 days (Apr 30 -> May 7)
    const sown = recordBeds(basePlan, inv0, bedIds, 'sow', sowDay);
    const delayed = delayBeds(sown.pl, bedIds, 'potup', delayDay);
    const reloadedDelayed = roundtrip(delayed);
    const d15 = supOf(reloadedDelayed, held15);
    const d10 = supOf(reloadedDelayed, { carrierSize: 10 });
    const dReuse = supOf(reloadedDelayed, { reuseTrays: true });
    const dr0 = d15.e.calc(byBed(reloadedDelayed, bedIds[0]));
    const dr1 = d15.e.calc(byBed(reloadedDelayed, bedIds[1]));
    const bOrig = d15.e.benchDay(E.s2d(origPot));
    const bMid = d15.e.benchDay(E.s2d(midDay));
    const bDelay = d15.e.benchDay(E.s2d(delayDay));
    const tMid = d15.e.traysOn(E.s2d(midDay));
    const tDelay = d15.e.traysOn(E.s2d(delayDay));
    const wDelay = W.lines(d15.e, reloadedDelayed, year).find(l => l.section === 'potup');
    const c15 = carrierRow(d15.s);
    const c10 = carrierRow(d10.s);
    const potReuse = rowBy(dReuse.s, 'pot-4.5');
    check('#781: delaying potting moves bench transition, season peak, and carrier/pot start to the delayed date while keeping field date and past sowing',
      iso(d15.e.potUpPlanned(dr0)) === origPot
        && iso(d15.e.potUpDate(dr0)) === delayDay
        && iso(dr0.field) === fieldDay
        && iso(dr0.sow) === sowDay
        && dr0.cells + dr1.cells === 25
        && dr0.seeds + dr1.seeds === 25
        && sown.inv.lots[0].quantity === 75
        && !!wDelay && wDelay.date === delayDay && wDelay.pots === 21
        && bOrig.pot === 0 && near(bOrig.tray, 1)
        && bMid.pot === 0 && near(bMid.tray, 1) && bMid.items.every(x => x.kind === 'tray')
        && tMid.plug.length === 1 && tMid.plug[0].n === 1
        && bDelay.tray === 0 && bDelay.pot > 0 && bDelay.items.every(x => x.kind === 'pot')
        && tDelay.plug.length === 0
        && iso(d15.fig.pools.heated.tightest.date) === delayDay
        && !!c15 && c15.need === 2 && iso(c15.how[0].on) === delayDay
        && !!c10 && c10.need === 3 && iso(c10.how[0].on) === delayDay
        && !!potReuse && potReuse.need === 21 && iso(potReuse.how[1].on) === delayDay,
      {
        planned: iso(d15.e.potUpPlanned(dr0)),
        pd: iso(d15.e.potUpDate(dr0)),
        invQty: sown.inv.lots[0].quantity,
        bMid: { tray: bMid.tray, pot: bMid.pot },
        bDelay: { tray: bDelay.tray, pot: bDelay.pot },
        peak: iso(d15.fig.pools.heated.tightest.date),
        c15: c15 && { need: c15.need, on: iso(c15.how[0].on) },
        potReuse: potReuse && { need: potReuse.need, on: iso(potReuse.how[1].on) }
      });

    // 2. Reused plug tray release moves to May 7, and reused pots do not overlap earlier pots cleared before May 7
    const crop50 = d15.e.crop(gmAll[0].cropId);
    const otherBed = plan.beds.find(b => d15.e.isSoilBed(b) && b.active !== false && !bedIds.includes(b.id));
    if (otherBed) {
      const mkExtra = (id, sowIso, fieldIso, extra) => ({
        id,
        cropId: crop50.id,
        varietyId: gmAll[0].varietyId,
        bedId: otherBed.id,
        date: fieldIso,
        sowOn: sowIso,
        ft: gmAll[0].ft,
        ...(extra || {})
      });
      const plTrayOverlap = { ...reloadedDelayed, plantings: [...reloadedDelayed.plantings, mkExtra('p781-sow-mid', midDay, iso(E.addDays(E.s2d(midDay), 42)))] };
      const plTrayFree = { ...reloadedDelayed, plantings: [...reloadedDelayed.plantings, mkExtra('p781-sow-delay', delayDay, iso(E.addDays(E.s2d(delayDay), 42)))] };
      const tOverlap = rowBy(supOf(plTrayOverlap, { reuseTrays: true }).s, 'tray-50');
      const tFree = rowBy(supOf(plTrayFree, { reuseTrays: true }).s, 'tray-50');
      const earlyPotCrop = { ...crop50, id: 'c781-early-pot', name: 'Early pot test', prop: 'pot', potSize: 4.5 };
      const earlyPotP = { id: 'p781-early-pot', cropId: earlyPotCrop.id, bedId: otherBed.id, date: iso(E.addDays(E.s2d(delayDay), -1)), sowOn: origPot, ft: gmAll[0].ft };
      const plEarlyPot = {
        ...reloadedDelayed,
        crops: [...(reloadedDelayed.crops || []), earlyPotCrop],
        plantings: [...reloadedDelayed.plantings, earlyPotP]
      };
      const earlyRes = supOf(plEarlyPot, { reuseTrays: true });
      const earlyR = earlyRes.e.calc(earlyRes.e.planting('p781-early-pot'));
      const earlyN = earlyR.sowing ? earlyR.sowing.potUpCells : earlyR.cells;
      const pReused = rowBy(earlyRes.s, 'pot-4.5');
      check('#781: reused plug tray stays busy through the delayed pot-up day and reused pots stay free until it',
        !!tOverlap && tOverlap.need === 2 && iso(tOverlap.how[1].on) === midDay
          && !!tFree && tFree.need === 1
          && !!pReused && pReused.need === Math.max(21, earlyN) && pReused.fills === 21 + earlyN,
        {
          tOverlap: tOverlap && { need: tOverlap.need, on: iso(tOverlap.how[1].on) },
          tFree: tFree && { need: tFree.need, on: iso(tFree.how[1].on) },
          earlyN,
          pReused: pReused && { need: pReused.need, fills: pReused.fills }
        });
    }

    // 3. Failure BEFORE delayed potting (May 3 < May 7): 10 pots, 0.20 cu ft pot mix, 1 carrier, 1 tray (0.20 cu ft), 25 seeds
    const failBefore = roundtrip(withP(reloadedDelayed, W.fail(byBed(reloadedDelayed, bedIds[0]), midDay, `${midDay}T15:00:00Z`)));
    const fb15 = supOf(failBefore, held15);
    const fb10 = supOf(failBefore, { carrierSize: 10 });
    const fbReuse = supOf(failBefore, { reuseTrays: true });
    const fbTask = W.lines(fb15.e, failBefore, year).find(l => l.section === 'potup');
    const fbMid = fb15.e.benchDay(E.s2d(midDay));
    const fbDelay15 = fb15.e.benchDay(E.s2d(delayDay));
    const fbDelay10 = fb10.e.benchDay(E.s2d(delayDay));
    const fbTray = rowBy(fb15.s, 'tray-50');
    const fbPot = rowBy(fb15.s, 'pot-4.5');
    const fbCar15 = carrierRow(fb15.s);
    const fbCar10 = carrierRow(fb10.s);
    const fbPotReuse = rowBy(fbReuse.s, 'pot-4.5');
    const fbReq = SL.required(fb15.e).rows.find(x => x.key === `${sowKey}|seeds`);
    const failOnNoDone = withP(reloadedDelayed, W.fail(byBed(reloadedDelayed, bedIds[0]), delayDay, `${delayDay}T15:00:00Z`));
    const fndSup = supOf(failOnNoDone, null).s;
    check('#781: failure before delayed potting counts 10 pots (0.20 cu ft) and 1 carrier on bench and Supplies while keeping 1 tray (0.20 cu ft) and 25 seeds',
      !!fbTask && fbTask.date === delayDay && fbTask.pots === 10
        && fbMid.pot === 0 && fbMid.tray > 0 && fbMid.items.length === 1 && fbMid.items[0].kind === 'tray'
        && fb15.e.traysOn(E.s2d(midDay)).plug[0].n === 1
        && fbDelay15.tray === 0 && fbDelay15.items.length === 1 && fbDelay15.items[0].kind === 'pot' && near(fbDelay15.items[0].n, 1)
        && fbDelay10.tray === 0 && fbDelay10.items.length === 1 && fbDelay10.items[0].kind === 'pot' && near(fbDelay10.items[0].n, 1)
        && !!fbTray && fbTray.need === 1 && near(fbTray.mixCuFt, 0.2)
        && !!fbPot && fbPot.need === 10 && near(fbPot.mixCuFt, 0.2)
        && near(fb15.s.mix.need, 0.4)
        && !!fbCar15 && fbCar15.need === 1 && iso(fbCar15.how[0].on) === delayDay
        && !!fbCar10 && fbCar10.need === 1 && iso(fbCar10.how[0].on) === delayDay
        && !!fbPotReuse && fbPotReuse.need === 10 && iso(fbPotReuse.how[1].on) === delayDay
        && !!fbReq && fbReq.total === 25 && fbReq.toSow === 0 && fbReq.recorded.length === 2
        && rowBy(fndSup, 'pot-4.5').need === 10 && carrierRow(fndSup).need === 1,
      {
        task: fbTask && { date: fbTask.date, pots: fbTask.pots },
        mid: { tray: fbMid.tray, pot: fbMid.pot, items: fbMid.items.map(x => [x.p.id, x.kind, x.n]) },
        delay10: fbDelay10.items.map(x => [x.p.id, x.kind, x.n, x.eq]),
        tray: fbTray && [fbTray.need, fbTray.mixCuFt],
        pot: fbPot && [fbPot.need, fbPot.mixCuFt],
        car15: fbCar15 && [fbCar15.need, iso(fbCar15.how[0].on)],
        mix: fb15.s.mix.need,
        req: fbReq && { total: fbReq.total, toSow: fbReq.toSow, recorded: fbReq.recorded.length }
      });

    // 4. Failure AFTER delayed potting (May 8 > May 7): keeps 21 pots (0.42 cu ft) and peak carriers on May 7, frees failed bed's carrier on May 8
    const failAfter = withP(reloadedDelayed, W.fail(byBed(reloadedDelayed, bedIds[0]), afterDay, `${afterDay}T15:00:00Z`));
    const fa15 = supOf(failAfter, held15);
    const fa10 = supOf(failAfter, { carrierSize: 10 });
    const faReuse = supOf(failAfter, { reuseTrays: true });
    const faOn10 = fa10.e.benchDay(E.s2d(delayDay));
    const faAfter10 = fa10.e.benchDay(E.s2d(afterDay));
    const faExtraCar = (() => {
      if (!otherBed) return 2;
      const otherPotCrop = { ...crop50, id: 'c781-later-pot', name: 'Later pot test', prop: 'pot', potSize: 4.5 };
      const plLater = {
        ...failAfter,
        crops: [...(failAfter.crops || []), otherPotCrop],
        plantings: [
          ...failAfter.plantings,
          { id: 'p781-later-pot', cropId: otherPotCrop.id, bedId: otherBed.id, date: iso(E.addDays(E.s2d(afterDay), 20)), sowOn: iso(E.addDays(E.s2d(afterDay), 2)), ft: 2 }
        ]
      };
      return carrierRow(supOf(plLater, held15).s).need;
    })();
    check('#781: failure after delayed potting keeps 21 pots (0.42 cu ft) and May 7 carrier peak, then drops failed bed carrier space on May 8',
      rowBy(fa15.s, 'pot-4.5').need === 21 && near(rowBy(fa15.s, 'pot-4.5').mixCuFt, 0.42)
        && near(fa15.s.mix.need, 0.62)
        && carrierRow(fa15.s).need === 2 && iso(carrierRow(fa15.s).how[0].on) === delayDay
        && carrierRow(fa10.s).need === 3 && iso(carrierRow(fa10.s).how[0].on) === delayDay
        && rowBy(faReuse.s, 'pot-4.5').need === 21 && iso(rowBy(faReuse.s, 'pot-4.5').how[1].on) === delayDay
        && near(faOn10.items.reduce((n, x) => n + x.n, 0), 3)
        && faAfter10.items.length === 1 && near(faAfter10.items[0].n, 1)
        && faExtraCar === 2,
      {
        pots: rowBy(fa15.s, 'pot-4.5').need,
        car15: carrierRow(fa15.s).need,
        car10: carrierRow(fa10.s).need,
        on10: faOn10.items.map(x => [x.p.id, x.n]),
        after10: faAfter10.items.map(x => [x.p.id, x.n]),
        faExtraCar
      });

    // 5. Recorded potting on the day of failure preserves pots, mix, and carriers (shared pair and single planting)
    const recOnDelay = recordBeds(reloadedDelayed, sown.inv, [bedIds[0]], 'potup', delayDay).pl;
    const failSameDelay = withP(recOnDelay, W.fail(byBed(recOnDelay, bedIds[0]), delayDay, `${delayDay}T15:00:00Z`));
    const fsd15 = supOf(failSameDelay, held15);
    const fsd10 = supOf(failSameDelay, { carrierSize: 10 });
    const fsdReuse = supOf(failSameDelay, { reuseTrays: true });
    const singleBase = { ...plan, plantings: [deep(gmAll[0])] };
    const singleSown = recordBeds(singleBase, inv0, [bedIds[0]], 'sow', sowDay).pl;
    const singleDelayed = delayBeds(singleSown, [bedIds[0]], 'potup', delayDay);
    const singlePotted = recordBeds(singleDelayed, inv0, [bedIds[0]], 'potup', midDay).pl;
    const singleFailSame = withP(singlePotted, W.fail(singlePotted.plantings[0], midDay, `${midDay}T15:00:00Z`));
    const sfs15 = supOf(singleFailSame, held15);
    const sfs10 = supOf(singleFailSame, { carrierSize: 10 });
    const sfsReuse = supOf(singleFailSame, { reuseTrays: true });
    check('#781: recorded potting on the day of failure keeps pots, mix, and carriers in both single-use and reused supplies',
      rowBy(fsd15.s, 'tray-50').need === 1
        && rowBy(fsd15.s, 'pot-4.5').need === 21 && near(rowBy(fsd15.s, 'pot-4.5').mixCuFt, 0.42) && near(fsd15.s.mix.need, 0.62)
        && carrierRow(fsd15.s).need === 2 && iso(carrierRow(fsd15.s).how[0].on) === delayDay
        && carrierRow(fsd10.s).need === 3 && iso(carrierRow(fsd10.s).how[0].on) === delayDay
        && rowBy(fsdReuse.s, 'pot-4.5').need === 21
        && rowBy(sfs15.s, 'pot-4.5').need === 11 && near(rowBy(sfs15.s, 'pot-4.5').mixCuFt, 0.22)
        && !!carrierRow(sfs15.s) && carrierRow(sfs15.s).need === 1 && iso(carrierRow(sfs15.s).how[0].on) === midDay
        && !!carrierRow(sfs10.s) && carrierRow(sfs10.s).need === 2 && iso(carrierRow(sfs10.s).how[0].on) === midDay
        && rowBy(sfsReuse.s, 'pot-4.5').need === 11 && iso(rowBy(sfsReuse.s, 'pot-4.5').how[1].on) === midDay,
      {
        shared15: { tray: rowBy(fsd15.s, 'tray-50').need, pots: rowBy(fsd15.s, 'pot-4.5').need, car: carrierRow(fsd15.s) },
        single15: { pots: rowBy(sfs15.s, 'pot-4.5').need, car: carrierRow(sfs15.s) },
        single10: { car: carrierRow(sfs10.s) }
      });

    // 6. Precedence: actual recorded date > still-applicable delay > calculated date; removing delay, stale delay, malformed delay, and bringing forward
    const recAlt = recordBeds(reloadedDelayed, sown.inv, bedIds, 'potup', altDay).pl;
    const altSup = supOf(recAlt, null);
    const removedDelay = delayBeds(reloadedDelayed, bedIds, 'potup', origPot);
    const remSup = supOf(removedDelay, null);
    const unsownDelayed = delayBeds(basePlan, bedIds, 'potup', delayDay);
    const movedPlanting = { ...unsownDelayed, plantings: unsownDelayed.plantings.map(p => ({ ...p, date: iso(E.addDays(E.s2d(p.date), 14)) })) };
    const movedEng = E.create(movedPlanting, Lib);
    const movedR = movedEng.calc(byBed(movedPlanting, bedIds[0]));
    const movedStep = W.step(movedEng, byBed(movedPlanting, bedIds[0]), 'potup');
    const badDelay = { ...sown.pl, plantings: sown.pl.plantings.map(p => ({ ...p, tasks: { delay: { potup: { from: origPot, to: `${year}-02-30`, own: origPot } } } })) };
    const badEng = E.create(badDelay, Lib);
    const broughtForward = delayBeds(sown.pl, bedIds, 'potup', earlyDay);
    const bfSup = supOf(broughtForward, null);
    check('#781: actual recorded date beats delay, removing or moving past a delay restores calculated date, malformed delay is ignored, and bringing forward works',
      iso(altSup.e.potUpDate(altSup.e.calc(byBed(recAlt, bedIds[0])))) === altDay
        && iso(altSup.e.potUpPlanned(altSup.e.calc(byBed(recAlt, bedIds[0])))) === origPot
        && altSup.e.benchDay(E.s2d(altDay)).pot > 0 && altSup.e.benchDay(E.addDays(E.s2d(altDay), -1)).pot === 0
        && iso(carrierRow(altSup.s).how[0].on) === altDay
        && !removedDelay.plantings[0].tasks
        && iso(remSup.e.potUpDate(remSup.e.calc(byBed(removedDelay, bedIds[0])))) === origPot
        && remSup.e.benchDay(E.s2d(origPot)).pot > 0 && iso(carrierRow(remSup.s).how[0].on) === origPot
        && iso(movedEng.potUpDate(movedR)) === iso(movedEng.potUpPlanned(movedR))
        && iso(movedEng.potUpDate(movedR)) === iso(movedStep.planned)
        && iso(movedEng.potUpDate(movedR)) !== delayDay
        && iso(badEng.potUpDate(badEng.calc(byBed(badDelay, bedIds[0])))) === origPot
        && iso(bfSup.e.potUpDate(bfSup.e.calc(byBed(broughtForward, bedIds[0])))) === earlyDay
        && bfSup.e.benchDay(E.s2d(earlyDay)).pot > 0 && iso(carrierRow(bfSup.s).how[0].on) === earlyDay,
      {
        alt: iso(altSup.e.potUpDate(altSup.e.calc(byBed(recAlt, bedIds[0])))),
        rem: iso(remSup.e.potUpDate(remSup.e.calc(byBed(removedDelay, bedIds[0])))),
        moved: { pd: iso(movedEng.potUpDate(movedR)), planned: iso(movedEng.potUpPlanned(movedR)), step: iso(movedStep.planned) },
        bad: iso(badEng.potUpDate(badEng.calc(byBed(badDelay, bedIds[0])))),
        early: iso(bfSup.e.potUpDate(bfSup.e.calc(byBed(broughtForward, bedIds[0]))))
      });

    // 7. #780 with #781: the shared tray stays whole until the delayed day, with either planting failed
    const figs = (s, day) => {
      const b = s.e.benchDay(E.s2d(day), true);
      return { tray: +b.tray.toFixed(6), pots: b.items.filter(x => x.kind === 'pot').map(x => +x.n.toFixed(6)).sort(), trays: s.e.traysOn(E.s2d(day)).plug.reduce((n, x) => n + x.n, 0) };
    };
    const is = (got, tray, pots) => near(got.tray, tray) && got.trays === tray && JSON.stringify(got.pots) === JSON.stringify(pots);
    const lastDelayed = iso(E.addDays(E.s2d(delayDay), -1));
    const failAt = (pl, i, day) => withP(pl, W.fail(byBed(pl, bedIds[i]), day, `${day}T15:00:00Z`));
    const both = [0, 1].map(i => {
      const s = supOf(roundtrip(failAt(reloadedDelayed, i, midDay)), null);
      return { mid: figs(s, midDay), last: figs(s, lastDelayed), on: figs(s, delayDay), mix: s.s.mix.need };
    });
    check('#781 with #780: after either shared planting fails, one whole tray stays until the delayed day, then only the survivor\'s pots',
      is(both[0].mid, 1, []) && is(both[0].last, 1, []) && is(both[0].on, 0, [1]) && near(both[0].mix, 0.4)
        && is(both[1].mid, 1, []) && is(both[1].last, 1, []) && is(both[1].on, 0, [2]) && near(both[1].mix, 0.42),
      both);

    // 8. a delay or a late record on one bed leaves the sowing already in the tray as it was
    const sowingOf = s => ({ shared: bedIds.every(id => s.e.calc(byBed(s.e.plan, id)).sowing.shared), seeds: bedIds.reduce((n, id) => n + s.e.calc(byBed(s.e.plan, id)).seeds, 0), trays: rowBy(s.s, 'tray-50').need });
    const kept = x => x.shared && x.seeds === 25 && x.trays === 1;
    const oneDelayed = roundtrip(delayBeds(sown.pl, [bedIds[0]], 'potup', delayDay));
    const oneLate = roundtrip(recordBeds(sown.pl, sown.inv, [bedIds[0]], 'potup', delayDay).pl);
    const od = supOf(oneDelayed, null), ol = supOf(oneLate, null);
    const odFailDelayed = supOf(failAt(oneDelayed, 0, midDay), null), odFailPotted = supOf(failAt(oneDelayed, 1, midDay), null);
    check('#781: delaying or late-recording potting for one planting keeps the shared sowing, its seed, tray and mix',
      kept(sowingOf(od)) && kept(sowingOf(ol)) && near(od.s.mix.need, 0.62) && near(ol.s.mix.need, 0.62),
      { delayed: sowingOf(od), late: sowingOf(ol), mix: [od.s.mix.need, ol.s.mix.need] });
    check('#781 with #780: with one planting potted and its tray-mate delayed, the tray stays whole until the delayed one leaves it or fails',
      is(figs(od, midDay), 1, [1]) && is(figs(od, delayDay), 0, [1.428571, 1.571429])
        && is(figs(odFailDelayed, midDay), 0, [1]) && is(figs(odFailPotted, midDay), 1, []) && is(figs(odFailPotted, delayDay), 0, [2]),
      [figs(od, midDay), figs(od, delayDay), figs(odFailDelayed, midDay), figs(odFailPotted, midDay), figs(odFailPotted, delayDay)]);
  }
}
finished = true;



