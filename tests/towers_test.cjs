'use strict';
/* Towers and crates: which ports of a tower a planting holds and how varieties share towers (js/towers.js), how many plants a
 * crate holds under its net (js/net.js), and what the planner makes of both: plants and seed, what stands in the way of what,
 * the crates counted once where several flowers share them, a copy, and two devices' plans joined.
 * usage: node towers_test.cjs <app-dir> <plan.json (backup or shipped)> */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const T = req('towers.js'), N = req('net.js'), E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Rails = req('rails.js'), Merge = req('merge.js'), Nursery = req('nursery.js'), Week = req('week.js'), Succession = req('succession.js');
const results = [], fail = [];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), sum = list => list.reduce((a, b) => a + b, 0);
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined && (!ok || process.env.VERBOSE) ? ' ' + JSON.stringify(detail).slice(0, 700) : ''}`); if (!ok) fail.push(name); };
const is = (name, got, want) => check(name, same(got, want), { got, want });

// ── a tower by its sections and ports ──
is('44 ports are 11 sections of 4, and an old "42 Site" is still 42 ports', [T.kindOf(44), T.kindOf(42)].map(k => [k.sections, k.per, k.total]), [[11, 4, 44], [11, 4, 42]]);
is('every port, two a section, and two a section from the second up', ['all', 'two', 'twoUp'].map(scheme => T.countOf({ v: 1, scheme }, 44)), [44, 22, 20]);
{
  const two = T.portsIn({ v: 1, scheme: 'two' }, 44), bySection = [...Array(11)].map((_, s) => two.filter(n => Math.floor(n / 4) === s));
  check('two a section stand opposite, and none right over the one below', bySection.every(([a, b]) => b - a === 2) && [0, 2, 4, 6, 8].every(s => bySection[s][0] % 4 !== (bySection[s + 2] || [9])[0] % 4), bySection);
  check('the lowest section is the one left empty', !T.portsIn({ v: 1, scheme: 'twoUp' }, 44).some(n => n >= 40));
}
is('the ports the grower picks, and none the tower has not got', T.portsIn({ v: 1, scheme: 'own', at: [43, 2, 2, 44, -1] }, 44), [2, 43]);
check('a record that can’t be read holds the whole tower', [null, {}, { v: 2, scheme: 'two' }, { v: 1, scheme: 'half' }, { v: 1, scheme: 'own', at: [] }].every(rec => T.portsIn(rec, 44) === null && T.meet(rec, { v: 1, scheme: 'own', at: [0] }, 44)));

// ── varieties over towers ──
const seven = [...Array(7)].map((_, i) => ({ id: `t${i}`, total: 44 }));
const given = out => { const n = {}; for (const t of out.towers) for (const p of t.parts) n[p.id] = (n[p.id] || 0) + p.plants; return n; };
const clean = out => out.towers.every(t => { const held = t.parts.flatMap(p => T.portsIn(p.ports, t.total)); return new Set(held).size === held.length && t.parts.every(p => T.countOf(p.ports, t.total) === p.plants); });
{
  const four = T.split(seven, ['a', 'b', 'c', 'd'].map(id => ({ id })));
  is('four varieties on seven towers of 44: whole towers first, then shared ones', [given(four), four.towers.filter(t => t.parts.length === 1).length, four.open], [{ a: 80, b: 76, c: 76, d: 76 }, 4, 0]);
  check('no port is given twice', clean(four), four);
  is('a variety with a tower to itself has the whole of it, whatever its size', [four.towers[0].parts[0].ports, T.countOf(four.towers[0].parts[0].ports, 36)], [{ v: 1, scheme: 'all' }, 36]);
  const plugs = T.split(seven, [{ id: 'lettuce', plants: 294 }, { id: 'basil', plants: 14 }], { exact: true });
  is('14 ports to the basil leaves the lettuce 294, three sheets of 98 to the plug', [given(plugs), plugs.open, T.sheetsFor(294 / 7), T.sheetsFor(308 / 7)], [{ lettuce: 294, basil: 14 }, 0, { rows: 42, sheets: 3, over: 0, open: 0 }, { rows: 44, sheets: 4, over: 2, open: 12 }]);
  check('no port is given twice there either', clean(plugs));
  const three = T.split(seven.slice(0, 4), [['a', 60], ['b', 60], ['c', 56]].map(([id, plants]) => ({ id, plants })));
  is('what is over of three varieties shares one tower, and each has one to itself', [given(three), three.towers.map(t => t.parts.length)], [{ a: 60, b: 60, c: 56 }, [1, 1, 1, 3]]);
  is('more plants than ports: what found no room is said', T.split(seven.slice(0, 1), [{ id: 'a', plants: 60 }]).short, [{ id: 'a', plants: 16 }]);
}
is('two sowings two days apart that fit the sheets of one save a sheet; four days apart they are left', [2, 4].map(d => (T.saveSheet({ id: 'a', day: '2026-05-01', rows: 16 }, [{ id: 'b', day: `2026-05-0${1 + d}`, rows: 12 }]) || {}).saves || 0), [1, 0]);

// ── crates under the net ──
const crate = { w: 16, l: 24 }, many = o => N.count({ ...crate, ...o });
is('crates that touch hold 12, 8 and 12 by turns; 2 inches apart each holds 12', [many({ n: 3, per: 1 }).byCrate, many({ n: 3, per: 1, layout: { gapFt: 0.1667 } }).byCrate], [[12, 8, 12], [12, 12, 12]]);
is('nine that touch hold as many as eight 2 inches apart', [many({ n: 9, per: 1 }).plants, many({ n: 8, per: 1, layout: { gapFt: 0.1667 } }).plants], [96, 96]);
check('2 inches apart, no plant is nearer than 2 inches to a crate’s side', many({ n: 8, per: 1, layout: { gapFt: 0.1667 } }).near === 2);
is('two to a square, and every other square', [many({ n: 3, per: 2 }).byCrate, many({ n: 3, per: 0.5 }).byCrate], [[24, 16, 24], [6, 4, 6]]);
is('two sowings that fill no sheet between them save none', T.saveSheet({ id: 'a', day: '2026-05-01', rows: 5 }, [{ id: 'b', day: '2026-05-01', rows: 10 }]), null);
check('every other square: no two plants side by side', (() => { const at = N.planted({ ...crate, n: 3, per: 0.5 }); return at.length === 16 && !at.some(a => at.some(b => Math.abs(a.i - b.i) + Math.abs(a.j - b.j) === 1)); })());
for (const how of N.ARRANGE) {
  const nets = N.arrange(how, 3), n = nets.map(net => many({ n: 6, per: 1, net }).plants);
  is(`three flowers in six crates, ${how}: every square is one flower’s, half of them the tall one’s`, [n, nets.some((a, i) => nets.some((b, j) => j > i && N.meet(a, b, { ...crate, n: 6 })))], [[32, 16, 16], false]);
}

// ── in the plan ──
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const base = E.create(core, Lib), tower = core.beds.find(b => base.isTower(b) && b.active !== false), yard = core.beds.find(b => base.isCt(b) && base.ctOf(b).shape !== 'round' && +b.count >= 12);
const others = core.plantings.filter(p => p.bedId !== tower.id && p.bedId !== yard.id);
const planWith = (plantings, extra = {}) => ({ ...core, ...extra, beds: core.beds.map(b => (b.id === tower.id ? { ...b, type: '44 Site', restPeriods: [] } : b.id === yard.id ? { ...b, restPeriods: [], shelter: undefined, potLayout: undefined } : b)), plantings: [...others, ...plantings] });
const at = (plantings, extra) => E.create(planWith(plantings, extra), Lib);
const ports = (from, to, scheme = 'all') => ({ v: 1, scheme, from, to });
{
  const p = (id, more) => ({ id, bedId: tower.id, cropId: 'lettuce_head', date: '2026-05-06', ...more });
  const eng = at([p('whole')]), one = eng.calc(eng.planting('whole'));
  const two = at([p('a', { ports: ports(1, 9) }), p('b', { ports: ports(10, 11) })]), [ra, rb] = ['a', 'b'].map(id => two.calc(two.planting(id)));
  is('a tower shared by two varieties: each has its own plants, and together they are the tower', [one.plants, ra.plants, rb.plants], [44, 36, 8]);
  check('the plugs and seed of each follow its own ports', ra.cells === Math.ceil(one.cells * 36 / 44) && rb.cells < ra.cells && rb.seeds < ra.seeds, [one.cells, ra.cells, rb.cells]);
  check('what each gives is its share of the tower’s', Math.abs(sum([ra, rb].map(r => two.yieldOf(r.planting, r).units)) - eng.yieldOf(one.planting, one).units) < 1e-6);
  is('neither is in the other’s way', ['a', 'b'].map(id => two.conflicts(two.planting(id)).length + two.warnings(two.planting(id)).filter(w => w.k === 'overlap').length), [0, 0]);
  is('the tower is full with both in, and has 8 ports open with one', [two, at([p('a', { ports: ports(1, 9) })])].map(e => { const s = e.bedStatus(e.bedOf(tower.id), E.s2d('2026-05-10')); return [s.used, s.free]; }), [[44, 0], [36, 8]]);
  const ask = q => two.fit(q).blockers.map(o => o.p.id);
  is('one that wants a port of theirs is refused by the one that holds it, and one that names none by both', [ask(p('c', { ports: ports(9, 9) })), ask(p('d'))], [['a'], ['a', 'b']]);
  is('two a section keep their sections to themselves', at([p('a', { ports: ports(1, 4, 'two') })]).fit(p('b', { ports: { v: 1, scheme: 'own', at: [1] } })).blockers.length, 1);
  is('a planting that says nothing of its ports keeps its own count of sites', at([p('a', { towerUsedSites: 20 })]).calc(at([p('a', { towerUsedSites: 20 })]).planting('a')).plants, 20);
  const next = at([p('a', { ports: ports(1, 9) }), p('b', { ports: ports(10, 11), date: '2026-05-20' }), p('c', { ports: ports(1, 9), date: '2026-09-01' })]), gone = next.removalOf(next.planting('a'));
  check('what follows a planting is what takes its ports, not its neighbour', gone.follows && gone.follows.id === 'c' && !gone.crowded, { follows: gone.follows && gone.follows.id, crowded: gone.crowded });
  // a tower replanted the day it is cleared: the old crop gives way to the new one in its own ports, not to its neighbour's
  const cycle = { towerCycle: { v: 1, days: 30, replantSameDay: true }, harvestMode: 'window', hw: 1, turnover: 0 }, first = p('a', { ...cycle, ports: ports(1, 9) }), end = E.d2s(at([first]).calc(first).last);
  const shown = list => { const e = at([first, ...list]); return e.cropsAt(tower.id, E.s2d(end)).map(r => r.planting.id).sort(); };
  is('on the day a cycle ends, its own ports show the next crop, and a neighbour planted that day leaves it standing', [shown([p('n', { ...cycle, date: end, ports: ports(1, 9) })]), shown([p('n', { ...cycle, date: end, ports: ports(10, 11) })])], [['n'], ['a', 'n']]);
  // moving and copying
  const big = core.beds.find(b => b.id !== tower.id && base.isTower(b) && base.sites(b) === 36), free = E.create({ ...planWith([p('a', { ports: ports(8, 10) }), p('w', { ports: { v: 1, scheme: 'twoUp' }, date: '2026-07-01' })]), plantings: [p('a', { ports: ports(8, 10) }), p('w', { ports: { v: 1, scheme: 'twoUp' }, date: '2026-07-01' })] }, Lib);
  const drop = (payload, bedId, date) => Rails.propose(free, payload, { bedId, date: E.s2d(date) });
  is('a copy has the whole tower', drop({ plantingId: 'a', copy: true }, tower.id, '2026-08-01').r.plants, 44);
  {
    const waits = more => ({ id: 'z', cropId: 'lettuce_head', date: '2026-05-06', ports: ports(6, 11), wait: { from: tower.id }, ...more }), land = w => Succession.landing(free, w, { bedId: big.id });
    is('one that waits for a tower, placed on another size, takes the whole of it', land(waits()).r.plants, 36);
    is('and back on its own size it has its ports', Succession.landing(free, waits(), { bedId: tower.id }).r.plants, 24);
  }
  is('moved to a tower without all those sections it takes the whole of it; a scheme goes with it', [drop({ plantingId: 'a' }, big.id, '2026-05-06').r.plants, drop({ plantingId: 'w' }, big.id, '2026-07-01').r.plants], [36, 16]);
}
{
  // two varieties in one tower, and a planting moved onto the ports of one of them: only that one trades places
  const p = (id, more) => ({ id, cropId: 'lettuce_head', date: '2026-05-06', ...more }), [t2, t3] = core.beds.filter(b => b.id !== tower.id && base.isTower(b) && base.sites(b) === 36), e = E.create({ ...planWith([]), plantings: [p('x', { bedId: t2.id, ports: ports(1, 4) }), p('y', { bedId: t3.id, ports: ports(1, 4) }), p('z', { bedId: t3.id, ports: ports(5, 9) }), p('w', { bedId: t2.id, ports: ports(5, 9) })] }, Lib);
  const traded = Rails.swap(e, { plantingId: 'x' }, { bedId: t3.id, date: E.s2d('2026-05-06') });
  is('moved onto another variety’s ports it trades places with that one alone', [(traded || {}).state, ((traded || {}).traded || []).map(q => q.id)], ['swap', ['y']]);
}
{
  const flower = 'stock', p = (id, more) => ({ id, bedId: yard.id, cropId: flower, date: '2026-04-20', ft: 6, ...more }), nets = N.arrange('middle', 3);
  const count = (list, id, extra) => { const e = at(list, extra); return e.calc(e.planting(id)).plants; }, perSquare = v => ({ crops: [...(core.crops || []).filter(c => c.id !== flower), { ...(core.crops || []).find(c => c.id === flower), id: flower, netPer: v }] });
  const flat = +base.ctOf(yard).plants;
  is('with nothing said of the net, crates are counted at the container’s own number', count([p('a')], 'a'), 6 * flat);
  is('plants to a square, said once for the flower, count its crates by the net; a number typed on the planting stands over it, and its own squares over both', [count([p('a')], 'a', perSquare(1)), count([p('a', { perC: 5 })], 'a', perSquare(1)), count([p('a', { perC: 5, net: { v: 1, per: 2 } })], 'a', perSquare(1))], [64, 30, 128]);
  const pots = core.beds.find(b => base.isCt(b) && base.ctOf(b).shape === 'round');
  if (pots) is('round pots are not under a net', count([p('a', { bedId: pots.id })], 'a', perSquare(1)), 6 * +(base.ctOf(pots).plants || 1));
  const mix = nets.map((net, i) => p(`m${i}`, { net: { v: 1, per: 1, mix: 'x', ...net } })), eng = at(mix), bed = eng.bedOf(yard.id), day = E.s2d('2026-04-25');
  is('three flowers in the same six crates: each its own plants, the crates counted once', [mix.map(m => eng.calc(m).plants), eng.bedStatus(bed, day).used], [[32, 16, 16], 6]);
  is('a week’s job of one crop has the crates it stands in, those its plantings share once', [mix, mix.map(({ net, ...m }) => m)].map(list => { const e = at(list); return Week.lines(e, e.plan, 2026).filter(l => l.section === 'plant' && l.crop.id === flower).map(l => l.containers); }), [[6], [18]]);
  is('they fit a group that has only those crates, and one more flower does not', (() => {
    const tight = { ...planWith(mix), beds: planWith(mix).beds.map(b => (b.id === yard.id ? { ...b, count: 6 } : b)) }, e = E.create(tight, Lib);
    return [mix.map(m => e.conflicts(e.planting(m.id)).length), e.fit(p('late')).ok, e.fit(p('same', { net: { ...mix[0].net } })).ok];
  })(), [[0, 0, 0], false, false]);
  is('a flower of its own beside them has the rest of the group’s crates', eng.roomFor(bed, day, day, null, null, 0), +yard.count - 6);
  is('two flowers that want the same squares stand in crates of their own', at([p('a', { net: { v: 1, per: 1, mix: 'x' } }), p('b', { net: { v: 1, per: 1, mix: 'x' } })]).bedStatus(bed, day).used, 12);
  is('the crates are filled once', [mix, mix.map(({ net, ...m }) => m)].map(list => { const e = E.create({ ...planWith([]), plantings: list }, Lib), s = Nursery.supplies(e, 2026); return sum(s.rows.filter(r => /^crate-/.test(r.id)).map(r => r.fills)); }), [6, 18]);
  {
    // started under cover: the crates are on the benches once, until the last of the flowers in them is out
    const inside = plantings => { const plan = planWith(plantings); return E.create({ ...plan, plantings, beds: plan.beds.map(b => (b.id === yard.id ? { ...b, shelter: { gardenId: 'nursery' } } : b)) }, Lib); };
    const under = mix.map((m, i) => ({ ...m, date: '2026-03-01', out: '2026-04-20', ...(i ? {} : { failed: { on: '2026-03-20', at: '' } }) })), crates = day => sum(inside(under).benchItems().filter(x => x.kind === 'crate' && x.from <= E.s2d(day) && x.to > E.s2d(day)).map(x => x.n));
    is('sheltered crates that share flowers are counted once, and stay when one of them fails', ['2026-03-10', '2026-04-01', '2026-04-25'].map(crates), [6, 6, 0]);
  }
  {
    // one flower follows another in the same squares while a third still stands: the crates are the same six, whatever the order of the list
    const net = lines => ({ v: 1, per: 1, mix: 'x', lines }), a = p('A', { date: '2026-04-01', dtm: 30, hw: 1, net: net([1, 2]) }), b = p('B', { date: '2026-04-01', dtm: 130, hw: 1, net: net([0, 3]) }), c = p('C', { date: '2026-07-01', dtm: 60, hw: 1, net: net([1, 2]) });
    const lists = [[a, b, c], [a, c, b], [c, b, a], [b, a, c]], used = list => ['2026-04-25', '2026-06-15', '2026-08-01'].map(d => at(list).bedStatus(yard, E.s2d(d)).used);
    is('a flower that follows another in shared crates stands in the same crates, in whatever order the plan lists them', lists.map(used), lists.map(() => [6, 6, 6]));
    is('and the rest of the group has room for another crop', lists.map(list => at(list).roomFor(yard, E.s2d('2026-08-01'), E.s2d('2026-08-05'), null, null, 0)), lists.map(() => +yard.count - 6));
    const four = p('four', { ft: 4, net: net([1, 2]) }), six = p('six', { net: net([0, 3]) });
    is('a flower in four of the six crates another is in: six crates, whichever is listed first', [[four, six], [six, four]].map(list => { const e = at(list); return e.lengthTogether(yard, list.map(q => ({ p: e.planting(q.id), len: q.ft }))); }), [6, 6]);
    const together = lists.map(list => (at(list).sharedCrates(a) || { ids: [] }).ids.slice().sort());
    is('they are one set of crates', together, lists.map(() => ['A', 'B', 'C']));
    const supplies = list => { const e = E.create({ ...planWith([]), plantings: list }, Lib), row = Nursery.supplies(e, 2026).rows.find(r => /^crate-/.test(r.id)); return [row.need, row.fills]; };
    is('filled once for all three', lists.map(supplies), lists.map(() => [6, 6]));
    const early = p('early', { date: '2026-03-01', out: '2026-04-20', net: net([1, 2]) }), late = p('late', { date: '2026-04-10', out: '2026-04-20', net: net([0, 3]) }), other = p('other', { date: '2026-03-01', dtm: 30, hw: 1 });
    is('crates are in use from the first flower that goes into them, whichever is listed first', [[early, late, other], [late, early, other]].map(supplies), [[12, 12], [12, 12]]);
    const inside = plantings => { const plan = planWith(plantings); return E.create({ ...plan, plantings, beds: plan.beds.map(x => (x.id === yard.id ? { ...x, shelter: { gardenId: 'nursery' } } : x)) }, Lib); };
    const sheltered = list => ['2026-03-05', '2026-04-12', '2026-04-25'].map(d => sum(inside(list).benchItems().filter(x => x.kind === 'crate' && x.from <= E.s2d(d) && x.to > E.s2d(d)).map(x => x.n)));
    is('and stand on the benches from that day', [[early, late], [late, early]].map(sheltered), [[6, 6, 0], [6, 6, 0]]);
  }
  is('the compact plan keeps the ports, the squares and the flower’s plants to a square', (() => {
    const back = IO.unpack(JSON.parse(JSON.stringify(IO.pack({ ...core, ...perSquare(2), plantings: [mix[1], { id: 't', bedId: tower.id, cropId: 'lettuce_head', date: '2026-05-06', ports: ports(1, 9) }] }))));
    return [back.plantings.map(q => q.net || q.ports), back.crops.find(c => c.id === flower).netPer];
  })(), [[mix[1].net, ports(1, 9)], 2]);
  is('a copy of one counted by the net, with its plants to a square not said, is counted by the net too', (() => { const e = at([p('q', { perC: 5, net: { v: 1, mix: 'x', lines: [1, 2] } })]), out = Rails.propose(e, { plantingId: 'q', copy: true }, { bedId: yard.id, date: E.s2d('2026-08-20') }); return [e.calc(e.planting('q')).plants, out.p.net, out.r.plants]; })(), [32, { v: 1 }, 64]);
  const copy = Rails.propose(eng, { plantingId: 'm0', copy: true }, { bedId: yard.id, date: E.s2d('2026-08-20') });
  is('a copy has every square of its crates, at as many plants to a square', [copy.p.net, copy.r.plants], [{ v: 1, per: 1 }, 64]);
  {
    // ten crates: the mix in six of them, a crop in the other four, and the next crop in the six the day the mix is out of them
    const ten = list => ({ ...planWith(list), beds: planWith(list).beds.map(b => (b.id === yard.id ? { ...b, count: 10 } : b)) }), build = plan => E.create(plan, Lib), was = build(ten(mix));
    const free = E.d2s(E.addDays(was.occupancyThrough(mix[0], was.calc(mix[0])), 1)), now = build(ten([...mix, p('beside', { ft: 4, date: '2026-04-19' }), p('next', { date: free })]));
    const room = Week.makeRoom(now, mix.map(m => ({ before: m, after: Week.delay(now, m, 'field', '2026-04-25').planting })), build);
    is('they and the crop beside them fill the group between them', [...mix.map(m => m.id), 'beside'].map(id => now.conflicts(now.planting(id)).length), [0, 0, 0, 0]);
    const after = E.d2s(E.addDays(now.occupancyThrough(now.planting('beside'), now.calc(now.planting('beside'))), 1)), four = build(ten([...mix, p('beside', { ft: 4, date: '2026-04-19' }), p('then', { ft: 4, date: after })])), was4 = four.planting('beside');
    const put = Week.makeRoom(four, [{ before: was4, after: Week.delay(four, was4, 'field', '2026-04-24').planting }], build);
    is('the crop beside them put off five days moves what follows it into the crates the mix leaves, a day later, and none of the mix', [put.no, (put.moves || []).map(m => [m.id, m.days])], [undefined, [['then', 1]]]);
    is('a mix put off five days moves the crop that follows in its crates, and not the one beside it', [room.no, (room.moves || []).map(m => [m.id, m.days])], [undefined, [['next', 5]]]);
  }
}
{
  const p = { id: 'a', bedId: tower.id, cropId: 'lettuce_head', date: '2026-05-06', ports: ports(1, 9) }, start = JSON.parse(JSON.stringify(planWith([p]))), change = to => ({ ...start, plantings: start.plantings.map(q => (q.id === 'a' ? { ...q, ...to } : q)) });
  const joined = (mine, theirs) => { const out = Merge.merge(start, change(mine), change(theirs)); return out.ok ? out.plan.plantings.find(q => q.id === 'a') : { ports: out.why }; };
  is('two devices give a planting other ports: one side’s stand whole, never half of each', joined({ ports: ports(1, 5) }, { ports: { v: 1, scheme: 'two', from: 3, to: 11 } }).ports, { v: 1, scheme: 'two', from: 3, to: 11 });
  const other = core.beds.find(b => b.id !== tower.id && base.isTower(b)).id, both = joined({ ports: ports(1, 5) }, { bedId: other });
  is('ports changed on one and the tower on the other: the ports are not carried into a tower they were not picked for', [both.bedId, both.ports], [other, ports(1, 9)]);
}
console.log(results.join('\n'));
console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
process.exit(fail.length ? 1 : 0);
