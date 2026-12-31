'use strict';
/* Extra bench trays (js/trays.js): as many more of a crop each week a kitchen takes it, that follow the kitchens, stay as recorded once sown,
 * are drawn from the seed and the benches and are nobody's to buy, and that two devices and an older planner keep.
 * usage: node extratrays_test.cjs <app-dir> <plan.json (backup or shipped)> [the js folder of the build before] */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile, oldJs] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Shape = req('planshape.js'), F = req('forecast.js'), T = req('trays.js'), S = req('succession.js'), M = req('merge.js'), SL = req('seedlib.js');
const results = [], fail = [], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const is = (name, got, want) => {
  results.push(name);
  if (!same(got, want)) fail.push(`${name}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 700));
};
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), farm = raw.format ? IO.unpack(raw) : IO.split(raw).core, YEAR = farm.settings.year;
const make = plan => E.create(plan, Lib), base = make(farm);
let n = 0;
const how = more => ({ uid: () => `made-${++n}`, now: `${YEAR - 1}-12-31T12:00:00.000Z`, today: `${YEAR - 1}-12-31`, crop: id => base.crop(id), records: {}, keepRecorded: true, ...more });
const kitchens = T.kitchensOf(farm, YEAR), wanted = T.wantedOf(kitchens), ids = wanted.map(c => c.cropId), each = k => Object.fromEntries(ids.map(id => [id, k]));
const extra = plan => plan.plantings.filter(p => T.isSpare(p)), theirs = plan => plan.plantings.filter(p => p.liveTray && !T.isSpare(p));
const first = kitchens[0].rows[0];
const batches = plan => T.batches(make(plan), E), trays = plan => batches(plan).reduce((k, b) => k + b.trays, 0), sums = list => list.reduce((k, p) => k + p.trays, 0);
const worth = plan => { const m = F.build(make(plan), { year: YEAR }); return [Math.round(m.rows.reduce((k, r) => k + r.worth, 0) * 100), m.unset.length, m.rows.map(r => [r.key, Math.round(r.total * 1000)])]; };
const seed = plan => { const eng = make(plan); return plan.plantings.reduce((k, p) => { const s = p.liveTray && SL.sowing(eng, p); return k + ((s && s.estimate) || 0); }, 0); };
const amount = (plan, i, key, v, more) => { const t = T.kitchensOf(plan, YEAR)[0]; return T.apply(plan, { ...t, rows: t.rows.map((r, k) => (k === i ? { ...r, [key]: v } : r)) }, how(more)).plan; };
const sow = (plan, id) => ({ ...plan, plantings: plan.plantings.map(p => (p.id === id ? { ...p, done: { sow: p.date } } : p)) });
/** For each crop and week a kitchen takes trays, how many extra stand; and any extra beside no kitchen's. */
const beside = plan => {
  const mine = new Map(extra(plan).filter(p => p.liveTray).map(p => [p.cropId + p.liveTray.week, p.trays])), weeks = T.wantedOf(T.kitchensOf(plan, YEAR)).flatMap(c => c.weeks.map(w => c.cropId + w.week));
  return [[...new Set(weeks.map(k => mine.get(k) || 0))].sort(), [...mine.keys()].filter(k => !weeks.includes(k)).length];
};

// ── added ──
const one = T.setExtras(farm, YEAR, each(1), how()), record = T.extraOf(one, YEAR), weeks = wanted.reduce((k, c) => k + c.weeks.length, 0);
is('one extra of each crop stands in every week a kitchen takes that crop, and in no other', [beside(one), extra(one).length], [[[1], 0], weeks]);
is('the season has that many more trays, and what the kitchens take is as it was', [trays(one) - trays(farm), same(theirs(one), theirs(farm)), same(T.kitchensOf(one, YEAR), kitchens)], [weeks, true, true]);
is('an extra is sown and ready with the tray it stands in for, and is of its variety', extra(one).filter(p => !theirs(one).some(q => q.cropId === p.cropId && q.liveTray.week === p.liveTray.week && q.date === p.date && q.dtm === p.dtm && (q.varietyId || '') === (p.varietyId || ''))).length, 0);
is('every record is sound, and its amount is in all three seasons', [Shape.why(one), record.rows.every(r => r.spring === 1 && r.summer === 1 && r.fall === 1)], ['', true]);
is('what the Forecast counts and earns is as it was, and names no yield as missing', worth(one), worth(farm));
is('the price a crop’s tray sells at is as it was', ids.map(id => make(one).harvestFor(id).trayPrice), ids.map(id => base.harvestFor(id).trayPrice));
{
  // a price kept on the kitchens' records only: their batches name none
  const bare = plan => ({ ...plan, plantings: plan.plantings.map(p => (p.liveTray && !T.isSpare(p) ? { ...p, price: null } : p)) });
  is('nor is it where only the kitchens’ records name a price', ids.map(id => make(bare(one)).harvestFor(id).trayPrice), ids.map(id => make(bare(farm)).harvestFor(id).trayPrice));
}
is('an extra tray gives nothing to sell, and its batch no revenue', [extra(one).filter(p => make(one).yieldOf(p)).length, batches(one).filter(b => b.spare && b.revenue).length], [0, 0]);
{
  // the made-up farm says no seed a tray, so each tray crop is given ten grams
  const sown = plan => ({ ...plan, crops: plan.crops.map(c => (c.micro ? { ...c, seedG: 10, liveSow: { how: 'open' } } : c)) });
  is('the seed to draw goes up by what those trays take', Math.round(seed(sown(one)) - seed(sown(farm))), 10 * weeks);
}
{
  const room = plan => S.benchRoom(make(plan)), was = room(farm), now = room(one), up = now.weeks.map((w, k) => w.most - was.weeks[k].most);
  is('the benches are fuller by it, and no week emptier', [Math.max(...up) > 0, Math.min(...up) > -1e-9], [true, true]);
}
is('said again the same, nothing changes', T.ops(one, T.setExtras(one, YEAR, each(1), how({ now: one.liveTrayPlans.at(-1).updatedAt }))), []);
is('taken off, the plan is as it was', [T.ops({ ...farm, liveTrayPlans: farm.liveTrayPlans }, T.setExtras(one, YEAR, each(0), how())), T.extraOf(T.setExtras(one, YEAR, {}, how()), YEAR)], [[], null]);
{
  const kind = { id: 'kind-of-tray', cropId: first.cropId, name: 'Kind' }, t = kitchens[0], own = T.setExtras(T.apply({ ...farm, varieties: [...(farm.varieties || []), kind] }, { ...t, rows: t.rows.map((r, i) => (i ? r : { ...r, varietyId: kind.id })) }, how()).plan, YEAR, each(1), how());
  is('an extra is of the variety its kitchen’s row names', [...new Set(extra(own).filter(p => p.cropId === first.cropId).map(p => p.varietyId))], [kind.id]);
  const plain = { ...one, plantings: one.plantings.map(({ spare, ...p }) => p) };
  is('one that another planner saved without its mark is told by its record', [extra(plain).length, same(worth(plain), worth(farm))], [weeks, true]);
}
is('the engine and the trays’ own rules agree on which are extra', one.plantings.filter(p => E.isSpare(p) !== T.isSpare(p)).length, 0);

// ── what the page says before they are added ──
{
  const read = plan => T.standing(plan, YEAR, { E, engineOf: make, ...how() }), at = read(farm), room = plan => S.benchRoom(make(plan)).weeks.map(w => [w.key, Math.round(w.most * 100)]), tops = got => got.weeks.map(w => [w.key, Math.round(w.most * 100)]);
  const mixes = [{}, each(1), each(2), Object.fromEntries(ids.map((id, i) => [id, [4, 0, 2, 1, 3][i % 5]]))], got = mixes.map(m => T.weigh(at, m));
  is('the benches it shows are those of the plan as it would then stand', got.map((g, i) => same(tops(g), room(T.setExtras(farm, YEAR, mixes[i], how())))), mixes.map(() => true));
  is('its season is what the batches come to, and says how many are extra', got.map(g => [g.total, g.extra, g.more]), mixes.map(m => { const p = T.setExtras(farm, YEAR, m, how()); return [trays(p), sums(extra(p)), sums(extra(p))]; }));
  is('over the extras that stand it says what a change adds or takes', [T.weigh(read(one), each(2)).more, T.weigh(read(one), {}).more, T.weigh(read(one), each(1)).changed, T.weigh(read(amount(one, 0, 'spring', first.spring + 3)), each(1)).changed, T.weigh(read(one), each(2)).changed], [weeks, -weeks, false, false, true]);
  is('each crop’s weeks are told once, in runs that sow alike', got[1].crops.map(c => [c.runs.reduce((k, r) => k + (Math.round((E.s2d(r.week) - E.s2d(T.monday(r.ready))) / 6048e5) + 1) * (r.kitchens + r.extra), 0), c.runs.some((r, i) => i && r.kitchens === c.runs[i - 1].kitchens && T.add(c.runs[i - 1].last, 7) === r.from)]),
    wanted.map(c => [c.weeks.reduce((k, w) => k + 1 + sums(theirs(farm).filter(p => w.from.some(f => f.planId === p.liveTray.planId && f.key === p.liveTray.key))), 0), false]));
  let many = 1;
  while (many < 400 && !T.weigh(at, each(many)).crowded) many += many < 10 ? 1 : 10;
  const full = T.weigh(at, each(many)), tight = T.weigh({ ...at, cap: 0.5 }, {});
  is('too many are named with the days they are over in, and a bench over full without them is not theirs', [full.crowded, full.full.length > 0, full.weeks.every(w => (w.most > full.cap + 0.05) === full.full.some(d => T.monday(d) === w.key)), tight.crowded, tight.full.length > 0, T.weigh({ ...at, cap: 0 }, each(1)).crowded], [true, true, true, false, true, false]);
  const id = extra(one)[0].id, done = sow(one, id), after = T.weigh(read(done), {});
  is('a sown extra is among what stands', [after.extra, same(tops(after), room(T.setExtras(done, YEAR, {}, how())))], [1, true]);
}

// ── the kitchens change ──
is('a kitchen that takes more leaves the extra as it is', [beside(amount(one, 0, 'spring', first.spring + 3)), same(extra(amount(one, 0, 'spring', first.spring + 3)), extra(one))], [[[1], 0], true]);
{
  const days = amount(one, 0, 'days', first.days + 3), off = extra(days).filter(p => p.cropId === first.cropId && !theirs(days).some(q => q.cropId === p.cropId && q.date === p.date && q.liveTray.week === p.liveTray.week));
  is('a crop that takes longer to grow has its extra sown earlier too', [off.length, same(T.extraOf(days, YEAR), record)], [0, true]);
  const later = kitchens.reduce((p, t) => T.apply(p, { ...t, from: T.add(t.from, 21) }, how()).plan, one);
  is('a season that opens later takes the extra of the weeks before with it, and the record stays', [beside(later), extra(later).length < extra(one).length, same(T.extraOf(later, YEAR), record)], [[[1], 0], true, true]);
  is('no kitchen, no extra', (() => { let plan = one; for (const k of kitchens) plan = T.remove(plan, k.id, {}, how()); return [T.extraOf(plan, YEAR), extra(plan).length]; })(), [null, 0]);
}
is('an extra is not changed as a kitchen is', (() => { try { T.apply(one, record, how()); return 'saved'; } catch (_) { return 'refused'; } })(), 'refused');

// ── sown ──
{
  const id = extra(one)[0].id, done = sow(one, id), two = T.setExtras(done, YEAR, each(2), how()), none = T.setExtras(done, YEAR, {}, how()), at = plan => plan.plantings.find(p => p.id === id);
  is('a sown batch stays as recorded when the extra changes, and the others follow', [same(at(two), at(done)), sums(extra(two)), beside(two)[0]], [true, 2 * weeks - 1, [1, 2]]);
  is('and when the extra is taken off: it is still an extra, and nothing to sell', [extra(none).map(p => p.id), at(none).liveTray, at(none).spare, same(worth(none), worth(farm))], [[id], undefined, true, true]);
  const back = T.setExtras(none, YEAR, each(2), how());
  is('added again, that week is not made a second time beside it', [extra(back).length, at(back).trays, at(back).done], [weeks, 1, at(done).done]);
}
{
  const dates = extra(one).map(p => p.date).sort(), today = dates[Math.floor(dates.length / 2)], late = T.setExtras(farm, YEAR, each(1), how({ today })), up = T.setExtras(one, YEAR, each(2), how({ today })), down = T.setExtras(one, YEAR, each(0), how({ today }));
  is('a sowing day that is past gains none', [extra(late).filter(p => p.date < today).length, extra(late).length], [0, dates.filter(d => d >= today).length]);
  is('nor any more, and loses what is taken off', [extra(up).every(p => p.trays === (p.date < today ? 1 : 2)), extra(down).length], [true, 0]);
}
{
  const p0 = theirs(farm).find(p => p.cropId === first.cropId && p.liveTray.planId === kitchens[0].id), early = T.add(p0.date, -2), dtm = p0.dtm + 2;
  const plan = T.setExtras({ ...farm, plantings: farm.plantings.map(p => (p.id === p0.id ? { ...p, date: early, dtm, sowOn: early } : p)) }, YEAR, each(1), how()), x = extra(plan).find(p => p.cropId === p0.cropId && p.liveTray.week === p0.liveTray.week);
  is('a sowing day set by hand is the extra’s too', [x.date, x.dtm, x.sowOn], [early, dtm, early]);
}

// ── undone ──
{
  const own = extra(one)[0], other = theirs(one)[0];
  is('an extra is listed while its record and its kitchens ask for its week', [T.lists(one.liveTrayPlans, own), T.lists(farm.liveTrayPlans, own), T.lists([record], own), T.lists(farm.liveTrayPlans, other)], [true, false, false, true]);
}

// ── two devices ──
for (const [name, start, mine, cloud, wants] of [
  ['one adds an extra and the other gives a kitchen more', farm, p => T.setExtras(p, YEAR, each(1), how()), p => amount(p, 0, 'summer', first.summer + 5), 1],
  ['one changes the extra and the other gives a kitchen more', one, p => T.setExtras(p, YEAR, each(2), how()), p => amount(p, 0, 'summer', first.summer + 5), 2],
]) {
  const a = mine(start), b = cloud(start);
  for (const [who, l, r] of [['the one joins', a, b], ['the other joins', b, a]]) {
    const got = M.merge(start, l, r, { order: SL.DONE_ORDER }), row = got.ok && T.kitchensOf(got.plan, YEAR)[0].rows[0];
    is(`${name}, ${who}: both stand, and the batches are those of both`, [got.ok, row && row.summer, got.ok && T.extraOf(got.plan, YEAR).rows.every(x => x.summer === wants), got.ok && beside(got.plan), got.ok && same(theirs(got.plan).map(p => [p.id, p.trays]).sort(), theirs(b).map(p => [p.id, p.trays]).sort())], [true, first.summer + 5, true, [[wants], 0], true]);
  }
}
{
  // a crop one device brings to more weeks while the other changes the extra: the weeks it added have the extra it knew of, until the next save
  const wide = p => { const t = T.kitchensOf(p, YEAR)[0]; return T.apply(p, { ...t, through: T.add(t.through, 14) }, how()).plan; }, got = M.merge(one, wide(one), T.setExtras(one, YEAR, each(2), how()), { order: SL.DONE_ORDER }), next = T.setExtras(got.plan, YEAR, each(2), how());
  is('weeks added on one device and an extra changed on the other come together at the next save', [got.ok, T.extraOf(got.plan, YEAR).rows[0].spring, beside(next)], [true, 2, [[2], 0]]);
}

{
  // what the other device takes from the kitchens, the extras of the joined plan lose too, on either device
  const kitchen = change => p => { const t = T.kitchensOf(p, YEAR)[0]; return T.apply(p, change(t), how()).plan; }, gone = p => T.kitchensOf(p, YEAR).reduce((q, k) => T.remove(q, k.id, {}, how()), p);
  const seen = p => [beside(p)[1], extra(p).filter(x => !theirs(p).some(q => q.cropId === x.cropId && q.date === x.date && q.dtm === x.dtm)).length], shape = p => extra(p).map(x => [x.id, x.date, x.dtm, x.trays]).sort();
  for (const [name, change] of [
    ['a crop is not taken in spring any more', kitchen(t => ({ ...t, rows: t.rows.map((r, i) => (i ? r : { ...r, spring: 0 })) }))],
    ['a crop takes longer to grow', kitchen(t => ({ ...t, rows: t.rows.map((r, i) => (i ? r : { ...r, days: r.days + 4 })) }))],
    ['the season opens later', kitchen(t => ({ ...t, from: T.add(t.from, 21) }))],
  ]) {
    const a = T.setExtras(farm, YEAR, each(1), how()), b = change(farm), [x, y] = [M.merge(farm, a, b, { order: SL.DONE_ORDER }), M.merge(farm, b, a, { order: SL.DONE_ORDER })].map(g => T.settle(g.plan, how()));
    is(`one adds extras and on the other ${name}: joined, each extra stands with a kitchen's tray, the same on both`, [beside(x)[0], seen(x), same(shape(x), shape(y)), T.settle(x, how()) === x], [[1], [0, 0], true, true]);
  }
  const none = T.settle(M.merge(farm, T.setExtras(farm, YEAR, each(1), how()), gone(farm), { order: SL.DONE_ORDER }).plan, how());
  is('one adds extras and the other deletes the last kitchen: joined, none is left', [extra(none).length, T.extraOf(none, YEAR)], [0, null]);
  // taken off on one device, while the other changes a kitchen and with it the extras' batches
  for (const [name, change] of [['a crop takes longer to grow', kitchen(t => ({ ...t, rows: t.rows.map((r, i) => (i ? r : { ...r, days: r.days + 4 })) }))], ['the season runs longer', kitchen(t => ({ ...t, through: T.add(t.through, 14) }))]]) {
    const start = sow(one, extra(one)[0].id), a = T.setExtras(start, YEAR, {}, how()), b = change(start), got = [M.merge(start, a, b, { order: SL.DONE_ORDER }), M.merge(start, b, a, { order: SL.DONE_ORDER })].map(g => T.settle(g.plan, how()));
    is(`one takes the extras off and on the other ${name}: joined, only the sown one is left, of no record`, got.map(p => [T.extraOf(p, YEAR), extra(p).map(x => [x.id, !!x.liveTray])]), [1, 2].map(() => [null, [[extra(one)[0].id, false]]]));
  }
}

// ── put off ──
{
  const W = req('week.js'), late = (plan, p, n = 2) => { const q = W.delay(make(plan), p, 'sow', T.add(p.date, n)).planting; return { ...plan, plantings: plan.plantings.map(x => (x.id === q.id ? q : x)) }; };
  const own = extra(one).find(p => p.cropId === first.cropId), tray = kitchens.map(k => theirs(one).find(p => p.liveTray.planId === k.id && p.cropId === own.cropId && p.liveTray.week === own.liveTray.week)).find(Boolean), at = (plan, id = own.id) => { const p = plan.plantings.find(x => x.id === id); return [p.date, p.trays, !!(p.tasks && p.tasks.delay && p.tasks.delay.sow)]; }, to = T.add(own.date, 2);
  const put = late(one, own);
  is('an extra put off keeps its day when another record is saved, or more of it is sown', [at(amount(put, 1, 'summer', 9)), at(T.setExtras(put, YEAR, each(2), how())), T.weigh(T.standing(put, YEAR, { E, engineOf: make, ...how() }), each(1)).changed], [[to, 1, true], [to, 2, true], false]);
  is('one whose kitchen sows on another day goes to that day, and is put off no more', at(T.apply(put, { ...kitchens[0], rows: kitchens[0].rows.map((r, i) => (i ? r : { ...r, days: r.days + 4 })) }, how()).plan), [T.add(own.date, -4), 1, false]);
  const fresh = T.setExtras(late(farm, farm.plantings.find(p => p.id === tray.id)), YEAR, each(1), how());
  is('an extra added for a tray put off is sown with it', at(fresh), [to, 1, true]);
}

// ── a planner that knows no extras ──
if (oldJs && !fs.readFileSync(path.join(oldJs, 'trays.js'), 'utf8').includes('setExtras')) {
  const O = require(path.join(oldJs, 'trays.js')), t = T.kitchensOf(one, YEAR)[0], after = O.apply(one, { ...t, rows: t.rows.map((r, i) => (i ? r : { ...r, summer: r.summer + 5 })) }, how()).plan;
  is('it saves a kitchen and loses no extra', [same(extra(after), extra(one)), same(T.extraOf(after, YEAR), record)], [true, true]);
  const own = O.apply(one, { ...record, rows: record.rows.map(r => ({ ...r, spring: 2 })) }, how()).plan;
  is('one it changes as if it were a kitchen’s is still an extra, and earns nothing', [T.isExtra(T.extraOf(own, YEAR)), same(worth(own), worth(farm)), beside(T.setExtras(own, YEAR, each(1), how()))], [true, true, [[1], 0]]);
}
console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
process.exitCode = fail.length ? 1 : 0;
