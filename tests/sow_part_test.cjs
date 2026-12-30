'use strict';
/* A sowing stopped part-way and finished later (js/seedlib.js sowPart), with no browser: the seed it takes and what is left to sow, its place in
 * the tray beside the others, taking it back, and two devices joined (js/merge.js). Every subject is found on the plan given.
 * usage: node sow_part_test.cjs <app-dir> <plan.json> <inventory.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile, stockFile] = process.argv.slice(2);
const results = []; let finished = false;
const tryCase = (name, run) => { try { const [ok, detail] = run(); results.push({ name, ok: !!ok, detail }); } catch (e) { results.push({ name, ok: false, detail: String(e && e.stack || e).slice(0, 500) }); } };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end' });
  console.log(JSON.stringify({ passed: results.filter(r => r.ok).length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('week.js'), M = req('merge.js'), R = req('recording.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), FARM = raw.format ? IO.unpack(raw) : IO.split(raw).core;
if (!FARM.seedInventory) FARM.seedInventory = JSON.parse(fs.readFileSync(stockFile, 'utf8'));
const eng = (plan, today) => E.create(plan, Lib, today ? { today } : {}), planting = (plan, id) => plan.plantings.find(p => p.id === id);
const later = (day, by) => E.d2s(E.addDays(E.s2d(day), by)), sum = list => list.reduce((n, x) => n + x, 0), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let n = 0;
const ctx = (today, tag = 'x') => ({ now: `${today}T1${tag === 'mine' ? 1 : 2}:${String(Math.floor(++n / 60) % 60).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}.000Z`, today, year: +today.slice(0, 4), name: '', uid: () => `${tag}${++n}` });
/** One press, as js/appwork.js makes it: items worked as one step, and the plan it leaves. */
function step(plan, day, items, work, tag) {
  const e = eng(plan, day), got = R.jobs(e, plan.seedInventory, items, work(e), { ctx: ctx(day, tag), label: p => p.id, stays: null });
  if (got.failed.length) throw new Error(got.failed[0].why);
  const after = new Map(got.ops.map(op => [op.before.id, op.after]));
  return { ...plan, plantings: plan.plantings.map(p => after.get(p.id) || p), ...(got.inventory ? { seedInventory: got.inventory } : {}) };
}
const sow = (plan, day, items, tag) => step(plan, day, items.map(i => ({ kind: 'sow', ...i })), e => R.jobWork(e, { date: day, follow: true }), tag);
const back = (plan, day, ids, tag) => step(plan, day, ids.map(id => ({ id, kind: 'sow' })), e => (p, item, inventory, c) => W.takeBack(e, inventory, p, 'sow', c), tag);
const refused = run => { try { run(); return ''; } catch (e) { return e.message; } };
const held = plan => sum(plan.seedInventory.lots.filter(l => l.unit === 'seeds').map(l => +l.quantity || 0));
const untracked = p => sum(((p.workflow || {}).seedUse || []).filter(u => u.untracked).map(u => u.quantity));

const e0 = eng(FARM);
const sowings = FARM.plantings.map(p => ({ p, s: SL.sowing(e0, p) })).filter(x => x.s && x.s.kind === 'sow' && !x.s.r.rack && x.s.estimate > 0 && !x.s.sown && !x.s.failed);
const enough = sowings.map(x => ({ ...x, lots: SL.lotsToUse(FARM.seedInventory, x.s.key, 'seeds') })).find(x => x.lots.length === 1 && x.lots[0].quantity >= x.s.estimate && x.s.estimate > 20);
if (!enough) { results.push({ name: 'the plan has a tray sowing with its seed on hand', ok: false }); finished = true; process.exit(0); }
const ID = enough.p.id, DAY = E.d2s(enough.s.planned), NEXT = later(DAY, 1), NEED = enough.s.estimate, PART = Math.round(NEED * 0.6), REST = NEED - PART;
const of = plan => SL.sowing(eng(plan), planting(plan, ID)), begun = sow(FARM, DAY, [{ id: ID, part: true, quantity: PART }]), whole = sow(FARM, DAY, [{ id: ID }]);
const rowOf = plan => SL.required(eng(plan), { today: DAY, inventory: plan.seedInventory }).rows.find(r => r.key === enough.s.key + '|seeds');

tryCase('stopped part-way: only that seed comes off the lot, it is not sown, and the rest is what it still takes', () => {
  const s = of(begun);
  return [held(begun) === held(FARM) - PART && !s.done && !s.sown && s.part === PART && s.begun === DAY && s.estimate === REST && planting(begun, ID).date === enough.p.date, [s.part, s.estimate, held(FARM) - held(begun)]];
});
tryCase('Seeds counts what went in as used and only the rest as still to sow, and the season needs what it did', () => {
  const a = rowOf(FARM), b = rowOf(begun);
  return [b.total === a.total && b.planned === a.planned && b.toSow === a.toSow - PART && b.used === a.used + PART && sum(b.items.map(i => i.amount)) === b.toSow, [a, b]];
});
tryCase('the rest sown the same day leaves the plan, the lots and the season as one whole sowing does', () => {
  const plan = sow(begun, DAY, [{ id: ID }]), facts = q => { const p = planting(q, ID), r = eng(q).calc(p); return [p.date, p.done, +r.sow, +r.field, +r.first, r.trays, r.cells, SL.seedUsed(p, 'seeds'), held(q), rowOf(q).total, rowOf(q).toSow, rowOf(q).used]; };
  return [same(facts(plan), facts(whole)), [facts(plan), facts(whole)]];
});
tryCase('finished two days late, it is late by the day the last of it went in', () => {
  const end = later(DAY, 2), a = planting(sow(begun, end, [{ id: ID }]), ID), b = planting(sow(FARM, end, [{ id: ID }]), ID);
  return [a.date === b.date && a.date !== enough.p.date && a.done.sow === end, [a.date, b.date, enough.p.date]];
});
tryCase('Undo gives back the last press alone: the rest first, then the part', () => {
  const full = sow(begun, NEXT, [{ id: ID }]), one = back(full, NEXT, [ID]), two = back(one, NEXT, [ID]);
  return [of(one).part === PART && !of(one).done && planting(one, ID).date === enough.p.date && held(one) === held(begun) && of(two).part === 0 && of(two).begun === null && held(two) === held(FARM) && of(two).estimate === NEED && !planting(two, ID).workflow.seedUse, [held(FARM), held(begun), held(one), held(two)]];
});
tryCase('sown to one row and then to another: each part is taken back by itself', () => {
  const two = sow(begun, NEXT, [{ id: ID, part: true, quantity: 3 }]), one = back(two, NEXT, [ID]), again = sow(one, NEXT, [{ id: ID, part: true, quantity: 4 }]);
  return [of(two).part === PART + 3 && of(two).begun === DAY && of(one).part === PART && of(again).part === PART + 4 && of(back(again, NEXT, [ID])).part === PART, [of(two).part, of(one).part, of(again).part]];
});
tryCase('seed from no counted lot is given back to none', () => {
  const none = { ...FARM, seedInventory: { ...FARM.seedInventory, lots: [] } }, plan = sow(none, DAY, [{ id: ID, part: true, quantity: PART }]), gone = back(plan, DAY, [ID]);
  return [untracked(planting(plan, ID)) === PART && !(planting(gone, ID).workflow.seedUse || []).length && of(gone).estimate === NEED, planting(plan, ID).workflow];
});
tryCase('refused: more than is left, a day to come, a day before the part, once sown, a skip, and more of it sown again', () => {
  const p = q => planting(q, ID), go = (plan, day, quantity, today = day) => refused(() => SL.sowPart(eng(plan), plan.seedInventory, p(plan), { date: day, quantity }, ctx(today)));
  const said = [go(FARM, DAY, NEED + 1), go(begun, DAY, REST + 1), go(FARM, NEXT, 5, DAY), go(begun, later(DAY, -1), 2, DAY), go(whole, DAY, 2),
    refused(() => SL.recordSowing(eng(begun), begun.seedInventory, p(begun), { date: later(DAY, -1) }, ctx(NEXT))), refused(() => W.skip(p(begun), 'sow', DAY)), refused(() => SL.sowAgain(eng(begun), begun.seedInventory, p(begun), { date: DAY, quantity: 3 }, ctx(DAY)))];
  return [said.every(Boolean), said];
});
tryCase('marked failed part-way, what went in counts as used and nothing more is to sow', () => {
  const plan = { ...begun, plantings: begun.plantings.map(p => (p.id === ID ? W.fail(p, NEXT, 'x') : p)) }, a = rowOf(FARM), b = rowOf(plan);
  return [b.used === a.used + PART && b.toSow === a.toSow - NEED && b.waiting === a.waiting - 1 && b.total === a.total - REST && of(plan).estimate === 0, [a, b]];
});
tryCase('found to be another variety: every part of it is counted from the right one', () => {
  const other = FARM.varieties.find(v => v.cropId === enough.p.cropId && v.id !== enough.p.varietyId);
  if (!other) return [false, 'no second variety of that crop'];
  const full = sow(begun, NEXT, [{ id: ID }]), plan = { ...full, plantings: full.plantings.map(p => (p.id === ID ? { ...p, varietyId: other.id } : p)) };
  const got = SL.correctSowing(eng(plan), plan.seedInventory, planting(plan, ID), ctx(NEXT)), fixed = { ...plan, seedInventory: got.inventory, plantings: plan.plantings.map(p => (p.id === ID ? got.planting : p)) };
  const lot = q => q.seedInventory.lots.find(l => l.id === enough.lots[0].id).quantity, undone = back(fixed, NEXT, [ID]);
  return [lot(fixed) === lot(FARM) && !SL.sownElse(eng(fixed), fixed.seedInventory, got.planting) && SL.seedUsed(got.planting, 'seeds') === NEED && of(undone).part === PART && of(undone).estimate === REST, [lot(FARM), lot(fixed), got.planting.workflow]];
});

// ── its place in the tray ──
/** Where a planting's sowing stands: its tray group's day aside, the rows it has and who shares them, as the sowing list reads it on a day. */
const spot = (plan, id, today) => { const e = eng(plan, today), w = e.sowingAsOf(planting(plan, id), today), b = w && (w.batch || w); return b && { from: b.rowsFrom, to: b.rowsTo, off: b.trayGroup ? b.trayGroup.trayOffset || 0 : 0, with: b.trayGroup ? b.trayGroup.parts.length : 1 }; };
const built = e0.sowingBatches().filter(b => b.plan.trayGroup && b.members.every(m => !(m.p.done || {}).sow)), lots = new Map();
for (const b of built) lots.set(b.plan.trayGroup, [...(lots.get(b.plan.trayGroup) || []), b]);
const shared = [...lots].filter(([g, list]) => list.length >= 3 && list.some(b => b.plan.rowsSown >= 3)), small = shared.find(([g]) => g.trays <= 1 + 1e-9), large = shared.find(([g]) => g.trays > 1 + 1e-9);
const dayOf = b => E.d2s(b.members[0].r.sow), partOf = (plan, b, share) => b.memberIds.map(id => { const s = SL.sowing(eng(plan), planting(plan, id)); return { id, part: true, quantity: Math.floor(s.estimate * share) }; });
for (const [what, set] of [['one shared tray', small], ['a set of several trays', large]]) {
  if (!set) { results.push({ name: `the plan has ${what}`, ok: false }); continue; }
  const list = set[1].slice().sort((a, b) => a.plan.rowsFrom - b.plan.rowsFrom), at = list.findIndex(b => b.plan.rowsSown >= 3), mine = list[at], day = dayOf(mine), others = list.filter(b => b !== mine), id = mine.memberIds[0];
  for (const [when, on] of [['on its day', day], ['a day late', later(day, 1)]]) {
    const stopped = sow(FARM, on, partOf(FARM, mine, 0.5)), full = sow(FARM, on, mine.memberIds.map(x => ({ id: x }))), next = later(on, 1);
    tryCase(`${what}, ${when}: a variety stopped part-way stands in the rows it was drawn in, as it would sown whole, and so do the others that day`, () => {
      const got = list.map(b => spot(stopped, b.memberIds[0], on)), was = list.map(b => spot(FARM, b.memberIds[0], on)), as = list.map(b => spot(full, b.memberIds[0], on));
      return [same(got.map(x => [x.from, x.to]), was.map(x => [x.from, x.to])) && same(got.map(x => [x.from, x.to]), as.map(x => [x.from, x.to])), [was, got, as]];
    });
    tryCase(`${what}, ${when}: the next morning it keeps its rows, and what is not begun is set out as beside one sown whole`, () => {
      const got = list.map(b => spot(stopped, b.memberIds[0], next)), as = list.map(b => spot(full, b.memberIds[0], next)), i = list.indexOf(mine);
      return [same(got, as) && got[i].from === spot(FARM, id, on).from, [got, as]];
    });
    tryCase(`${what}, ${when}: finished the next morning, it has not moved, nor has anything else`, () => {
      const end = sow(stopped, next, mine.memberIds.map(x => ({ id: x }))), got = list.map(b => spot(end, b.memberIds[0], next)), as = list.map(b => spot(stopped, b.memberIds[0], next));
      return [same(got.map(x => [x.from, x.to, x.off]), as.map(x => [x.from, x.to, x.off])), [as, got]];
    });
  }
  tryCase(`${what}: the varieties before it whole and it to a row, in one press, all stand as drawn, and one Undo takes them all back`, () => {
    if (!at && list.length < 2) return [false, 'nothing before it'];
    const last = at ? mine : list.find((b, i) => i && b.plan.rowsSown > 1), before = list.slice(0, list.indexOf(last)), press = [...before.flatMap(b => b.memberIds.map(x => ({ id: x }))), ...partOf(FARM, last, 0.5)];
    const plan = sow(FARM, later(day, 1), press), rows = q => list.map(b => { const x = spot(q, b.memberIds[0], later(day, 1)); return [x.from, x.to]; });
    const undone = back(plan, later(day, 1), press.map(i => i.id));
    return [same(rows(plan), rows(FARM)) && held(undone) === held(FARM) && press.every(i => !SL.sowing(eng(undone), planting(undone, i.id)).prior), [rows(FARM), rows(plan)]];
  });
}
tryCase('a set of several trays: a day late, two varieties further on, the second to a row, stand in the rows they were counted on', () => {
  const list = large[1].slice().sort((a, b) => a.plan.rowsFrom - b.plan.rowsFrom), i = list.findIndex((b, n) => n > 1 && b.plan.rowsSown > 1), on = later(dayOf(list[i]), 1), two = [list[i - 1], list[i]];
  const plan = sow(FARM, on, [...two[0].memberIds.map(id => ({ id })), ...partOf(FARM, two[1], 0.5)]), rows = q => two.map(b => { const x = spot(q, b.memberIds[0], on); return [x.from, x.to]; });
  return [i > 1 && same(rows(plan), rows(FARM)), [rows(FARM), rows(plan)]];
});
tryCase('put off once begun, it stays in its tray and the rest moves to the new day', () => {
  const mine = small[1].find(b => b.plan.rowsSown >= 3), day = dayOf(mine), stopped = sow(FARM, day, partOf(FARM, mine, 0.5)), e = eng(stopped, day);
  const plan = { ...stopped, plantings: stopped.plantings.map(p => (mine.memberIds.includes(p.id) ? W.delay(e, p, 'sow', later(day, 4)).planting : p)) }, id = mine.memberIds[0], a = spot(stopped, id, later(day, 1)), b = spot(plan, id, later(day, 1));
  const rest = q => small[1].map(x => spot(q, x.memberIds[0], later(day, 1)));
  return [same(a, b) && same(rest(plan), rest(stopped)) && E.d2s(SL.sowing(eng(plan), planting(plan, id)).planned) === later(day, 4), [a, b]];
});
// one variety for several beds: the first beds whole, the last to a row
for (const potup of [false, true]) for (const lateBy of [0, 1]) tryCase(`${potup ? 'a potted' : 'a'} variety for two beds, ${lateBy ? 'a day late' : 'on its day'}, stopped in the second: one line in its rows, that evening, finished late and put off`, () => {
  const mine = e0.sowingBatches().find(b => b.memberIds.length > 1 && b.plan.rowsSown > 1 && b.members.every(m => !(m.p.done || {}).sow && !m.r.rack && (m.r.c.prop === 'potup') === potup)), ids = mine.memberIds, last = ids.at(-1);
  const on = later(dayOf(mine), lateBy), end = later(on, 4), whole = sow(FARM, on, ids.map(id => ({ id })));
  const stopped = sow(FARM, on, [...ids.slice(0, -1).map(id => ({ id })), ...partOf(FARM, mine, 0.5).filter(x => x.id === last)]), off = { ...stopped, plantings: stopped.plantings.map(p => (p.id === last ? W.delay(eng(stopped, on), p, 'sow', end).planting : p)) };
  const line = (q, day) => { const b = eng(q, day).sowingBatches().find(x => x.memberIds.includes(last)); return [b.plan.rowsFrom, b.plan.rowsTo, b.memberIds.length, ids.every(id => b.memberIds.includes(id))]; };
  const was = line(whole, on), got = [line(stopped, on), line(stopped, later(on, 1)), line(sow(stopped, end, [{ id: last }]), end), line(off, later(on, 1)), line(sow(off, end, [{ id: last }]), end)];
  return [was[3] && got.every(x => same(x, was)), [was, got]];
});

// ── what else asks whether seed is in ──
tryCase('a variety sown to a row is not swapped for another, even when ticked', () => {
  const Swap = req('swap.js'), v = enough.p.varietyId, to = Swap.choices(e0, v)[0], a = Swap.preview(e0, v, to.id, { ticked: [ID] }), b = Swap.preview(eng(begun, NEXT), v, to.id, { ticked: [ID] }), row = x => x.rows.find(r => r.id === ID);
  return [a.ops.some(o => o.before.id === ID) && row(b).state === 'sown' && row(b).done === DAY && !b.ops.some(o => o.before.id === ID), [row(a), row(b)]];
});
tryCase('Successions counts only the rest of it as seed still to come off the shelf', () => {
  const owed = plan => { const e = eng(plan, DAY); return req('succession.js').seedStockFor(e, enough.p, enough.s.r, { [enough.s.key + '|seeds']: { lots: 1, onHand: 1e6, onOrder: 0 } }, +DAY.slice(0, 4)).committed; };
  return [owed(FARM) - owed(begun) === PART, [owed(FARM), owed(begun)]];
});

// ── a helper's phone ──
tryCase('a helper’s phone, which is sent no stock, has the rest to sow and the rows as the grower’s own', () => {
  const copy = req('crewcopy.js').make(begun, 'jobs').plan, s = SL.sowing(eng(copy, NEXT), planting(copy, ID)), slot = q => spot(q, ID, NEXT);
  return [s.part === PART && s.estimate === REST && slot(copy) && same(slot(copy), slot(begun)), [s.part, s.estimate, slot(copy), slot(begun)]];
});

// ── two devices ──
const join = (m, t, s = FARM) => [M.merge(s, m, t), M.merge(s, t, m)], ok = list => list.every(r => r.ok), mineOf = plan => planting(plan, ID);
tryCase('stopped part-way on one device while the other changes something else: it stands, and its seed is off once', () => {
  const other = { ...FARM, plantings: FARM.plantings.map(p => (p.id === ID ? { ...p, note: 'kept' } : p)) }, got = join(begun, other);
  return [ok(got) && got.every(r => of(r.plan).part === PART && held(r.plan) === held(begun) && mineOf(r.plan).note === 'kept' && !r.report.items.length), got.map(r => r.why || r.report.items)];
});
tryCase('stopped part-way on both before either was saved: the cloud’s stands, its seed is off once, and it is said', () => {
  const m = sow(FARM, DAY, [{ id: ID, part: true, quantity: 5 }], 'mine'), t = sow(FARM, DAY, [{ id: ID, part: true, quantity: 9 }], 'theirs'), [a, b] = join(m, t);
  return [ok([a, b]) && of(a.plan).part === 9 && held(a.plan) === held(t) && of(b.plan).part === 5 && held(b.plan) === held(m) && [a, b].every(r => r.report.items.some(x => x.kind === 'recorded-twice' && x.mine === DAY && x.theirs === DAY)), [a.report, b.report]];
});
tryCase('stopped part-way here and sown whole there: one record stands with its seed, and it is said', () => {
  const [a, b] = join(sow(FARM, DAY, [{ id: ID, part: true, quantity: 5 }], 'mine'), whole);
  return [ok([a, b]) && of(a.plan).done === DAY && of(a.plan).part === 0 && held(a.plan) === held(whole) && of(b.plan).part === 5 && !of(b.plan).done && held(b.plan) === held(FARM) - 5 && a.report.items.length && b.report.items.length, [a.report, b.report]];
});
tryCase('the rest sown on a device that had the part: the longer record stands and nothing is said', () => {
  const full = sow(begun, NEXT, [{ id: ID }], 'mine'), got = [...join(full, begun), ...join(full, begun, begun)];
  return [ok(got) && got.every(r => of(r.plan).done === NEXT && SL.seedUsed(mineOf(r.plan), 'seeds') === NEED && held(r.plan) === held(whole) && !r.report.items.length), got.map(r => r.why || r.report.items)];
});
tryCase('a part sent, its answer lost, then taken back here: it stays taken back, with its seed on the lot', () => {
  const got = join(back(begun, DAY, [ID], 'mine'), begun);
  return [ok(got) && got.every(r => of(r.plan).part === 0 && held(r.plan) === held(FARM) && !r.report.items.length), got.map(r => r.why || r.report.items)];
});
tryCase('taken back here while the other device sowed the rest, or more of it: the cloud’s stands, and it is said', () => {
  const rest = sow(begun, NEXT, [{ id: ID }], 'theirs'), more = sow(begun, NEXT, [{ id: ID, part: true, quantity: 2 }], 'theirs');
  const got = [rest, more].map(t => M.merge(begun, back(begun, NEXT, [ID], 'mine'), t));
  return [ok(got) && got.every((r, i) => same(mineOf(r.plan), mineOf(i % 2 ? more : rest)) && held(r.plan) === held(i % 2 ? more : rest)) && got.every(r => r.report.items.some(x => x.kind === 'recorded-twice' && x.id === ID)), got.map(r => r.why || r.report.items)];
});
tryCase('the same with the page’s own Undo, which leaves no line behind', () => {
  const bare = { ...FARM, seedInventory: { ...FARM.seedInventory, lots: [], adjustments: [] } }, part = sow(bare, DAY, [{ id: ID, part: true, quantity: PART }]);
  const got = [{ id: ID }, { id: ID, part: true, quantity: 2 }].map(i => sow(part, NEXT, [i], 'theirs')).map(t => [M.merge(part, bare, t), t]);
  return [got.every(([r, t]) => r.ok && same(mineOf(r.plan), mineOf(t)) && r.report.items.some(x => x.kind === 'recorded-twice' && x.id === ID)), got.map(([r]) => r.why || r.report.items)];
});
tryCase('begun on one device and skipped on the other: it is still a job, with the rest to sow', () => {
  const skipped = { ...FARM, plantings: FARM.plantings.map(p => (p.id === ID ? W.skip(p, 'sow', DAY) : p)) }, got = join(begun, skipped);
  return [ok(got) && got.every(r => { const st = W.step(eng(r.plan), mineOf(r.plan), 'sow'); return st && !st.skipped && !W.skipOf(mineOf(r.plan), 'sow') && of(r.plan).estimate === REST; }), got.map(r => r.why || r.report.items)];
});
finished = true;
