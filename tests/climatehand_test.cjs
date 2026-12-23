/* Doors worked by hand (#824, js/climatehand.js): the record of each change, two devices, Undo, a press against the usual day, wind and a
 * night under 40 °F, a netted house, and Glass GH with no door size.   node climatehand_test.cjs <app-dir> <plan.json> */
const assert = require('assert'), fs = require('fs'), path = require('path');
const [app, planFile] = process.argv.slice(2), js = f => require(path.resolve(app, 'js', f));
const H = js('climatehand.js'), M = js('merge.js'), HC = js('housecontrols.js'), DATA = js('housesdata.js'), PS = js('planshape.js');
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
  assert.deepStrictEqual(Object.values(one).map(c => c.by + ' ' + c.end + ' ' + c.far).sort(), ['usual north 1', 'usual south 1']);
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
/* the clock walked hour by hour over three days, the page open each hour: in calm it writes what it sees, then the forecast turns */
const walk = ({ markAt, to, turns, danger, until }) => {
  let log;
  const seenAt = [];
  for (let h = 0; h <= until; h++) {
    const now = at(h), more = h >= turns ? danger : {};
    if (h === markAt) log = H.pressed(log, 'north', to, now, 'p');
    const s = read(log, now + 60000, more, withUsual);
    const next = H.noted(log, s, now + 60000);
    if (next) log = next;
    for (const c of Object.values(log || {})) assert.ok(Date.parse(c.at) <= now + 60000, `written ahead of its hour at ${h}`);
    seenAt[h] = { now: now + 60000, s: read(log, now + 60000, more, withUsual), log };
  }
  return seenAt;
};
t('three days walked: a door open by hand is never counted shut while wind or a cold night is ahead', () => {
  const bad = [];
  for (const danger of [{ low: 28 }, { gust: 45 }]) for (const to of [1, 0.5]) for (const markAt of [8, 11, 18]) for (const turns of [7, 10, 15, 17, 22, 25]) {
    const seen = walk({ markAt, to, turns, danger, until: 68 });
    for (let h = Math.max(markAt, turns); h <= 68; h++) {
      const { s } = seen[h], say = H.advice(s, { low: 55, gust: 10, ...danger });
      if (far(s)[0] !== to || !say || !say.ends.includes('north')) { bad.push(`${JSON.stringify(danger)} marked ${to} at ${markAt}, turns ${turns}, hour ${h}: ${far(s)[0]}`); break; }
    }
  }
  assert.deepStrictEqual(bad.slice(0, 3), [], bad.length + ' walks wrong');
});
t('once the usual day has opened it on a later calm day the door is the usual day\'s again, and a page seen only in the morning still reads it shut after', () => {
  const seen = walk({ markAt: 11, to: 1, turns: 24 + 17, danger: { gust: 45 }, until: 50 });
  assert.deepStrictEqual([far(seen[24 + 18].s), H.advice(seen[24 + 18].s, { low: 55, gust: 45 })], [[0, 0], null]);
  const morning = H.noted(undefined, read(undefined, at(10), {}, withUsual), at(10));
  assert.deepStrictEqual(far(read(morning, at(8, 0, 14), {}, withUsual)), [0, 0]);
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
