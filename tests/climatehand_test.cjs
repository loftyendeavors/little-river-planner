/* Doors and shade cloth worked by hand (#824, #1117, js/climatehand.js; the cloth's days and light are js/farmcore.js's): the record of each change, two devices, Undo, a press against the usual day, wind and a
 * night under 40 °F, a netted house, Glass GH with no door size, Scout's days from the 2026 record, a late cloth, his own day, no season record.   node climatehand_test.cjs <app-dir> <plan.json> */
const assert = require('assert'), fs = require('fs'), path = require('path');
const [app, planFile] = process.argv.slice(2), js = f => require(path.resolve(app, 'js', f));
const F = js('farmcore.js'), W = js('walklog.js'), H = js('climatehand.js'), M = js('merge.js'), HC = js('housecontrols.js'), DATA = js('housesdata.js'), PS = js('planshape.js');
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const out = { passed: 0, of: 0, failed: [] };
const t = (name, run) => {
  out.of++;
  try { run(); out.passed++; } catch (e) { out.failed.push(`${name}: ${e.message.split('\n').slice(0, 6).join(' ')}`); }
};
const at = (h, m = 0, d = 13) => new Date(2027, 4, d, h, m).getTime();
const A = DATA.find(r => r.id === 'a'), GLASS = DATA.find(r => r.id === 'glass');
const usual = { set: true, which: 'Both', far: 'All the way', o: 9, c: 16, t: 70 };
const withUsual = { ...A, gear: { ...A.gear, usual } };
const read = (log, now, more = {}, r = A) => H.read(r, log, { now, high: 75, low: 55, gust: 10, ...more });
const far = s => s.doors.map(d => d.far);
const withLog = (log, base = plan) => ({ ...base, lrfNext: { ...base.lrfNext, houses: { a: { log } } } });
const logOf = p => p.lrfNext.houses.a.log;

t('a house with nothing marked has nothing to say: no door counted, nothing to do, nothing to write', () => {
  const s = read(undefined, at(12));
  assert.deepStrictEqual([s.known, s.open, s.held], [false, [], []]);
  assert.strictEqual(H.advice(s, { low: 20, gust: 60 }), null);
  assert.strictEqual(H.noted(undefined, s, at(12)), null);
});
t('a press is kept with the house, end, how far, when and by whom', () => {
  const log = H.pressed(undefined, 'north', 0.5, at(10), 'x1');
  assert.deepStrictEqual(log.x1, { at: new Date(at(10)).toISOString(), kind: 'door', end: 'north', far: 0.5, by: 'hand' });
  assert.deepStrictEqual(far(read(log, at(11))), [0.5, 0]);
  assert.deepStrictEqual(read(log, at(11)).doors.map(d => d.known), [true, false]);
});
t('a second press on a door within a moment corrects the first; a later one is a change of its own', () => {
  const one = H.pressed(undefined, 'north', 1, at(10), 'x1');
  assert.deepStrictEqual(Object.keys(H.pressed(one, 'north', 0.5, at(10, 1), 'x2')), ['x2']);
  assert.deepStrictEqual(Object.keys(H.pressed(one, 'north', 0, at(10, 5), 'x3')), ['x1', 'x3']);
  assert.deepStrictEqual(Object.keys(H.pressed(one, 'south', 1, at(10, 1), 'x4')), ['x1', 'x4']);
});
t('two devices: each keeps its own change, and both doors read on either', () => {
  const start = withLog(H.pressed(undefined, 'north', 0, at(8), 's'));
  const phone = withLog(H.pressed(logOf(start), 'north', 1, at(10), 'p'));
  const laptop = withLog(H.pressed(logOf(start), 'south', 0.5, at(10, 30), 'l'));
  for (const [mine, theirs] of [[phone, laptop], [laptop, phone]]) {
    const j = M.merge(start, mine, theirs);
    assert.deepStrictEqual(Object.keys(logOf(j.plan)).sort(), ['l', 'p', 's']);
    assert.deepStrictEqual(far(read(logOf(j.plan), at(11))), [1, 0.5]);
  }
});
t('two devices marking the first door a plan has ever had keep both', () => {
  const none = { ...plan, lrfNext: { ...plan.lrfNext } };
  delete none.lrfNext.houses;
  const j = M.merge(none, withLog(H.pressed(undefined, 'north', 1, at(10), 'p'), none), withLog(H.pressed(undefined, 'south', 1, at(10), 'l'), none));
  assert.deepStrictEqual(Object.keys(logOf(j.plan)).sort(), ['l', 'p']);
});
t('an Undo here stands against the unchanged cloud, and takes nothing of what the other device added', () => {
  const start = withLog(H.pressed(H.pressed(undefined, 'north', 0, at(8), 's'), 'north', 1, at(10), 'p'));
  const { p, ...without } = logOf(start);
  const laptop = withLog(H.pressed(logOf(start), 'south', 1, at(11), 'l'));
  assert.ok(p);
  assert.deepStrictEqual(Object.keys(logOf(M.merge(start, withLog(without), laptop).plan)).sort(), ['l', 's']);
});
t('a change in Setup leaves the door record in place', () => {
  const houses = { a: { log: H.pressed(undefined, 'north', 1, at(10), 'p') } };
  const after = HC.putThing(A, houses.a, 'doors', { n: 2, wide: 8, high: 7 }, new Date(at(11)).toISOString());
  assert.ok(after.log.p);
});
t('the usual day opens and shuts the doors, and a press by hand holds until its next change', () => {
  const s = (h, log, d = 13) => far(read(log, at(h, 0, d), {}, withUsual));
  assert.deepStrictEqual([s(10), s(17)], [[1, 1], [0, 0]]);
  const log = H.pressed(undefined, 'north', 0, at(11), 'p');
  assert.deepStrictEqual([s(12, log), s(17, log)], [[0, 1], [0, 0]]);
  const late = H.pressed(undefined, 'south', 0.5, at(18), 'q');
  assert.deepStrictEqual(s(20, late), [0, 0.5]);
  assert.deepStrictEqual(s(10, late, 14), [1, 1]);
  assert.strictEqual(read(undefined, at(10), { high: 70 }, withUsual).known, false);
  assert.strictEqual(read(undefined, at(10), { high: null }, withUsual).known, false);
});
t('the usual day is written down once the doors have opened by it, the same by any device, and read on a later day', () => {
  assert.strictEqual(H.noted(undefined, read(undefined, at(8), {}, withUsual), at(8)), null);
  const one = H.noted(undefined, read(undefined, at(10), {}, withUsual), at(10)), two = H.noted(undefined, read(undefined, at(15), {}, withUsual), at(15));
  assert.deepStrictEqual(one, two);
  assert.deepStrictEqual(Object.values(one).map(c => c.by + ' ' + c.end + ' ' + c.far).sort(), ['usual north 0', 'usual north 1', 'usual south 0', 'usual south 1']);
  assert.strictEqual(H.noted(one, read(one, at(11), {}, withUsual), at(11)), null);
  assert.deepStrictEqual(far(read(one, at(12, 0, 14), { high: 60 }, withUsual)), [0, 0]);
  assert.strictEqual(read(one, at(12, 0, 14), { high: 60 }, withUsual).known, true);
});
t('a cold night or wind counts the usual day as shut and writes nothing', () => {
  for (const more of [{ low: 39 }, { gust: 35 }]) {
    const s = read(undefined, at(10), more, withUsual);
    assert.deepStrictEqual([s.open, s.held], [[], ['north', 'south']]);
    assert.strictEqual(H.noted(undefined, s, at(10)), null);
  }
  assert.deepStrictEqual(read(undefined, at(10), { low: 40, gust: 34 }, withUsual).held, []);
});
t('a door left half open on a cold night, or in wind: shut that door; a press stays as pressed', () => {
  const log = H.pressed(undefined, 'north', 0.5, at(10), 'p');
  const cold = read(log, at(17), { low: 28 });
  assert.deepStrictEqual(far(cold), [0.5, 0]);
  assert.strictEqual(H.advice(cold, { low: 28, gust: 10 }).say, 'Shut the north door');
  assert.strictEqual(H.advice(read(log, at(17), { gust: 45 }), { low: 55, gust: 45 }).say, 'Shut the north door');
  assert.strictEqual(H.advice(read(log, at(17)), { low: 55, gust: 10 }), null);
  const both = H.pressed(log, 'south', 1, at(11), 'q');
  assert.strictEqual(H.advice(read(both, at(17), { low: 28 }), { low: 28, gust: 10 }).say, 'Shut both doors');
});
t('a door marked open by hand is never counted shut by a later usual change: the cold night or wind still says shut it', () => {
  for (const more of [{ low: 28 }, { gust: 45 }]) for (const [pressedAt, seenAt] of [[8, 10], [8, 17], [11, 17]]) for (const to of [1, 0.5]) {
    const log = H.pressed(undefined, 'north', to, at(pressedAt), 'p'), s = read(log, at(seenAt), more, withUsual);
    const say = H.advice(s, { low: 55, gust: 10, ...more });
    assert.deepStrictEqual([far(s)[0], s.open, say && say.say], [to, ['north'], 'Shut the north door'], `${JSON.stringify(more)} ${pressedAt} ${seenAt} ${to}`);
    assert.strictEqual(s.held.includes('north'), false);
  }
  const shut = H.pressed(undefined, 'north', 0, at(8), 'p');
  assert.deepStrictEqual(read(shut, at(10), { low: 28 }, withUsual).held, ['north', 'south']);
});
// ── the shade cloth (#1117) ──
const csv = f => { const [head, ...rows] = fs.readFileSync(path.resolve(__dirname, '../docs/data/houses-climate-2026', f), 'utf8').trim().split(/\r?\n/).map(l => l.split(',')); return rows.map(r => Object.fromEntries(head.map((k, i) => [k, r[i]]))); };
const season = (byDate, source = 'house-day-v2') => Object.entries(byDate).map(([date, gt90]) => ({ date, reference: [{ source, metrics: { gt90 } }] }));
const hourly = house => { const by = {}; for (const r of csv('data/houses_ab_hourly_2026.csv')) if (r.house === house && r.temp_f) by[r.local_date] = (by[r.local_date] || 0) + (Number(r.temp_f) >= 90 ? 1 : 0); return season(by); };
const scoutA = F.clothDays(hourly('A'));
const says = (log, today, scout = scoutA, none = '') => H.clothSays(H.clothRead(log, today), scout, today, none);
const noon = d => new Date(d + 'T12:00:00').getTime();
const mark = (log, end, date, id, when = date) => H.clothMark(log, end, date, noon(when), id);

t('Scout’s days are the first to the last week of last season with 12 or more hours over 90 °F, from May on', () => {
  const b = F.clothDays(hourly('B'));
  assert.deepStrictEqual([scoutA.on, scoutA.off, b.on, b.off], ['06-29', '08-17', '06-08', '08-31']);
  const study = csv('results/house_a_2026_daily_tomato_metrics.csv').map(r => ({ date: r.date, reference: [{ source: 'house-day-v2', metrics: { gt90: 24 } }, { source: 'tomato-day-v1', metrics: { gt90: Number(r.gt90) } }] }));
  assert.deepStrictEqual([F.clothDays(study).on, F.clothDays(study).off], ['06-29', '08-17']);   // the study's own figure stands over the day summary's
  assert.deepStrictEqual([F.clothDays(season({ '2026-07-06': 11.9 })).why, F.clothDays(season({ '2026-07-06': 6, '2026-07-12': 6 })).off], ['no-hot-week', '07-13']);
});
t('a house with no season record gives no days and says why', () => {
  for (const empty of [undefined, [], [{ date: '2026-07-01', reference: [{ source: 'house-day-v2', metrics: { max: 99 } }] }]]) {
    const scout = F.clothDays(empty), c = says(undefined, '2027-07-02', scout);
    assert.deepStrictEqual([scout.on, scout.off, scout.why, c.say, !!c.late], [null, null, 'no-hours', 'Scout has no days for the cloth', false]);
    assert.ok(/no hours over 90/.test(c.why), c.why);
  }
  assert.strictEqual(says(undefined, '2027-07-02', null, 'No record of the 2026 season to work from yet.').why, 'No record of the 2026 season to work from yet.');
  const on = says(mark(undefined, 'on', '2027-06-29', 'x'), '2027-09-01', null, 'The 2026 season could not be read.');
  assert.deepStrictEqual([on.say, !!on.late, /could not be read/.test(on.why)], ['The cloth is on', false, true]);
});
t('on July 2 it comes off about August 17; on August 28, still on, it is 11 days late', () => {
  const log = mark(undefined, 'on', '2027-06-29', 'x');
  assert.deepStrictEqual([says(log, '2027-07-02').say, !!says(log, '2027-07-02').late], ['Take the cloth off about August 17', false]);
  assert.strictEqual(!!says(log, '2027-08-17').late, false);
  const late = says(log, '2027-08-28');
  assert.deepStrictEqual([late.say, late.late, late.why.startsWith('11 days past August 17.')], ['Take the cloth off now', true, true]);
  assert.strictEqual(says(log, '2028-01-10').late, true);   // never marked off: still on, and still late
  const off = mark(log, 'off', '2027-08-29', 'y');
  assert.deepStrictEqual([says(off, '2027-08-29').say, !!says(off, '2027-08-29').late], ['The cloth came off August 29', false]);
  assert.strictEqual(says(off, '2028-03-01').say, 'Put the cloth on June 29, off August 17');
});
t('nothing marked: the days ahead, then to put it on, then only that none was marked', () => {
  assert.strictEqual(says(undefined, '2027-04-01').say, 'Put the cloth on June 29, off August 17');
  assert.strictEqual(says(undefined, '2026-12-23').say, 'Put the cloth on June 29, off August 17');
  assert.deepStrictEqual([says(undefined, '2027-06-29').say, says(undefined, '2027-06-29').late], ['Put the cloth on now', true]);
  assert.deepStrictEqual([says(undefined, '2027-08-17').say, !!says(undefined, '2027-08-17').late], ['No cloth marked this year', false]);
});
t('his own day wins over Scout’s, the page still says Scout’s, and it can be given back', () => {
  let log = H.clothOwn(mark(undefined, 'on', '2027-06-29', 'x'), 'off', 2027, '09-05', noon('2027-07-01'), 'o');
  assert.strictEqual(says(log, '2027-08-28').say, 'Take the cloth off about September 5');
  assert.ok(says(log, '2027-08-28').why.includes('Scout said August 17.'));
  assert.ok(says(log, '2027-09-07').why.startsWith('2 days past your day, September 5. Scout said August 17.'));
  log = H.clothOwn(log, 'off', 2027, '', noon('2027-07-02'), 'p');
  assert.strictEqual(says(log, '2027-08-28').say, 'Take the cloth off now');
  assert.strictEqual(says(H.clothOwn(undefined, 'on', 2027, '06-10', noon('2027-05-01'), 'q'), '2027-05-02').say, 'Put the cloth on June 10, off August 17');
  assert.strictEqual(says(H.clothOwn(undefined, 'on', 2027, '06-10', noon('2027-05-01'), 'q'), '2028-05-02').say, 'Put the cloth on June 29, off August 17');   // one season only
});
t('a day corrected after the mark stands in its place', () => {
  const log = mark(mark(undefined, 'on', '2027-06-29', 'x'), 'on', '2027-06-25', 'y', '2027-07-03');
  assert.deepStrictEqual([H.clothRead(log, '2027-07-03').on.day, says(log, '2027-07-03').why.startsWith('On since June 25.')], ['2027-06-25', true]);
});
t('two devices: the cloth marked on the phone shows on the laptop beside its door press, and an Undo takes only the mark back', () => {
  const start = withLog(H.pressed(undefined, 'north', 0, at(8), 's'));
  const phone = withLog(mark(logOf(start), 'on', '2027-06-29', 'p')), laptop = withLog(H.pressed(logOf(start), 'south', 1, at(10), 'l'));
  for (const [mine, theirs] of [[phone, laptop], [laptop, phone]]) {
    const joined = logOf(M.merge(start, mine, theirs).plan);
    assert.deepStrictEqual(Object.keys(joined).sort(), ['l', 'p', 's']);
    assert.strictEqual(H.clothRead(joined, '2027-07-02').isOn, true);
    assert.deepStrictEqual(far(read(joined, at(11))), [0, 1]);
  }
  const { p, ...without } = logOf(phone);
  assert.ok(p);
  const back = logOf(M.merge(phone, withLog(without), withLog(H.pressed(logOf(phone), 'south', 1, at(10), 'l'))).plan);
  assert.deepStrictEqual([Object.keys(back).sort(), H.clothRead(back, '2027-07-02').isOn], [['l', 's'], false]);
  assert.ok(!JSON.stringify(PS.check(phone)).includes('door record'));
  assert.ok(JSON.stringify(PS.check(withLog({ p: { at: 'x', kind: 'cloth', end: 'on', day: {}, by: 'hand' } }))).includes('door record'));
});
t('both days go on To do, each on its own day, and marking the cloth ticks its own', () => {
  const book = H.clothTodos(undefined, 'a', 'House A', 2027, '06-29', '08-17', '2027-05-01', new Date(noon('2027-05-01')).toISOString());
  const mine = b => W.tasks(b).filter(x => x.id.startsWith('cloth-')).map(x => [x.id, x.due, x.done]).sort();
  assert.deepStrictEqual(mine(book), [['cloth-2027-a-off', '2027-08-17', null], ['cloth-2027-a-on', '2027-06-29', null]]);
  const ticked = H.clothTick(book, 'a', 2027, 'on', '2027-06-30', new Date(noon('2027-06-30')).toISOString());
  assert.deepStrictEqual(mine(ticked).map(x => x[2]), [null, '2027-06-30']);
  assert.deepStrictEqual(mine(H.clothTick(ticked, 'a', 2027, 'on', null, new Date(noon('2027-07-01')).toISOString())).map(x => x[2]), [null, null]);
  assert.strictEqual(H.clothTick(book, 'b', 2027, 'on', '2027-06-30', 'x'), book);
});
t('the light the cloth takes reads 9% for his cloth and 18% for both sides', () => {
  const g = A.gear, takes = more => F.clothLight({ ...g.cloth, ...more }, g.house, !!g.ridge);
  assert.deepStrictEqual([takes(), takes({ side: 'Both' })], [9, 18]);
});
t('a cloth left on over the winter comes off when he says so, and that season’s To do is the one ticked', () => {
  const on = mark(undefined, 'on', '2027-06-29', 'x');
  for (const date of ['2028-01-10', '2028-04-10']) {
    const off = mark(on, 'off', date, 'y'), read = H.clothRead(off, date);
    assert.deepStrictEqual([read.isOn, says(off, date).say.startsWith('The cloth came off') || says(off, date).say.startsWith('Put the cloth on')], [false, true], date);
    assert.strictEqual(H.clothRead(off, '2027-09-01').isOn, false);
  }
  const next = mark(mark(on, 'off', '2028-01-10', 'y'), 'on', '2028-06-29', 'z');
  assert.deepStrictEqual([H.clothRead(next, '2028-07-01').isOn, H.clothRead(next, '2028-07-01').year], [true, 2028]);
});
t('a netted house is known as one, Glass GH has one door and no size until one is said', () => {
  const net = HC.record(A, { gear: { net: { mesh: '50 mesh', at: 'x' } } });
  assert.ok(net.gear.net);
  assert.deepStrictEqual(H.endsOf(GLASS), ['south']);
  assert.deepStrictEqual(H.endsOf(A), ['north', 'south']);
  assert.ok(!GLASS.gear.doors.wide);
});
t('the plan shape holds a door record that is not kept change by change, and passes one that is', () => {
  const said = p => JSON.stringify(PS.check(p)).includes('door record');
  assert.ok(!said(withLog(H.pressed(undefined, 'north', 1, at(10), 'p'))));
  assert.ok(said(withLog({ p: 'open' })));
});

console.log(JSON.stringify(out));
