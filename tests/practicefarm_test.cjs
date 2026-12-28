'use strict';
/* A made-up July week in a practice copy (js/practicefarm.js): what is filled in, what the grower entered that stays, and clocks that
 * answer out of memory. usage: node practicefarm_test.cjs <app-dir> <plan.json> */
process.env.TZ = 'America/New_York';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), IO = req('planio.js'), L = req('library.js'), W = req('waterfeed.js'), D = req('dosatrons.js'), P = req('practicefarm.js'), N = req('farmweek.js'), C = req('farmcore.js'), H = req('hydrawise.js'), A = req('advicelog.js'), Shelf = req('fertshelf.js');
const results = [], failed = [], details = [];
const check = async (name, fn) => {
  results.push(name);
  try {
    await fn();
  } catch (error) {
    failed.push(name);
    details.push([name, String(error.message).slice(0, 400)]);
  }
};
const DAY = '2027-07-12', NOW = Date.parse('2027-07-12T07:00:00-04:00'), HOUR = 3600000;
const { core } = IO.split(JSON.parse(fs.readFileSync(planFile, 'utf8')));
const bare = { ...core, lrfNext: { ...core.lrfNext } };
bare.lrfNext.waterFeed = require('./practicefarm_setup.cjs')(bare, W, D);
/** The plan with its week filled in, as js/putaway.js does it: lines of tape, then the water book. */
function filled(book) {
  const plan = { ...bare, lrfNext: { ...bare.lrfNext, waterFeed: book } }, lines = P.lines(E.create(plan, L), NOW).map(o => o.after);
  const crops = [...(plan.crops || []).filter(c => !lines.some(l => l.id === c.id)), ...lines], ready = { ...plan, crops };
  return { ...ready, lrfNext: { ...ready.lrfNext, waterFeed: P.fill(E.create(ready, L), NOW) } };
}
const dayOf = r => new Date(r.at).toLocaleDateString('en-CA');
const leaks = (book, plan) => C.leakReport(E.create({ ...plan, lrfNext: { ...plan.lrfNext, waterFeed: book } }, L), DAY).items.map(i => [i.name, i.verdict, i.source]);
const reports = (book, kind) => Object.values(book.reports || {}).filter(r => r.kind === kind);

(async () => {
  const setup = bare.lrfNext.waterFeed, was = JSON.stringify(setup), plan = filled(setup), book = plan.lrfNext.waterFeed, eng = E.create(plan, L);
  const week = N.weekWater(eng, DAY, { forecast: N.weekForecast(P.weather(NOW), DAY, { now: NOW }), clocks: { controllers: P.clocksOf(book) } });

  await check('every zone has minutes worked out for the week that opens, and it is left to approve', () => {
    assert.equal(week.zoneIds.length, Object.keys(book.zones).length);
    assert.ok(week.zoneIds.length >= 10);
    assert.equal(A.approvalOf(book, DAY), null);
  });
  await check('every Dosatron has been filled, one is empty this morning, and what each has used is what its water took: no leak', () => {
    const levels = D.all(book).map(d => D.level(book, D.tanksOf(d)[0]));
    assert.ok(levels.every(l => l.state !== 'unknown' && D.usualDays(l.lasted) >= 1));
    assert.equal(levels.filter(l => l.state === 'empty').length, 1);
    assert.deepEqual(C.leakReport(eng, DAY).items.map(i => [i.name, i.verdict, i.source]), []);
  });
  await check('a watering is recorded for the past weeks only, each with its gallons, its feed or none', () => {
    const runs = reports(book, 'run');
    assert.ok(runs.length > 100 && runs.every(r => Date.parse(r.at) < Date.parse(DAY + 'T00:00:00-04:00') && r.flow?.gpm + (r.rate || 0) !== 0));
    assert.ok(runs.some(r => r.feed?.mode === 'whole'));
  });
  await check('what the grower entered stays as it was, and is not filled in twice', () => {
    const id = 'g-north-field-first-half', at = '2027-07-08T10:00:00.000Z', zone = { ...setup.zones[id], rate: 4 };
    let own = D.refill(setup, 'field-1', { at, entered: at, id: () => 'mine:fill', plan: bare });
    own = W.put(own, 'reports', W.run(zone, { id: 'mine:run', at, entered: at, elapsed: 20, planned: 20, meter: '', status: 'Completed' }));
    own = W.setZoneLimits(own, id, { maxMinutes: 45 });
    const next = filled(own).lrfNext.waterFeed;
    for (const mine of ['mine:fill', 'mine:run']) assert.deepEqual(next.reports[mine], own.reports[mine]);
    assert.equal(next.zones[id].maxMinutes, own.zones[id].maxMinutes);
    const days = reports(next, 'run').filter(r => r.zoneId === id && dayOf(r) >= '2027-07-05').map(r => [dayOf(r), r.id === 'mine:run']);
    assert.deepEqual(days.sort(), ['05', '06', '07', '08', '09', '10', '11'].map(d => ['2027-07-' + d, d === '08']));
    assert.deepEqual([...reports(next, 'refill'), ...reports(next, 'empty')].filter(r => r.tankId === own.reports['mine:fill'].tankId).map(r => r.id), ['mine:fill']);
  });
  await check('one watering a house had last season leaves no gap in its last week, and is no leak', () => {
    const zone = { ...setup.zones['g-house-b-whole-house'], rate: 2 }, at = '2026-08-03T11:00:00.000Z';
    const own = W.put(setup, 'reports', W.run(zone, { id: 'mine:old', at, entered: at, elapsed: 20, planned: 20, meter: '', status: 'Completed' })), next = filled(own);
    assert.equal(new Set(reports(next.lrfNext.waterFeed, 'run').filter(r => r.zoneId === zone.id && dayOf(r) >= '2027-07-05').map(dayOf)).size, 7);
    assert.deepEqual(leaks(next.lrfNext.waterFeed, next), []);
  });
  await check('a zone ran as many times a day as its week was approved for, and never longer than it may', () => {
    const wrong = reports(book, 'run').filter(r => {
      const row = A.approvalOf(book, dayOf(r)).zones[r.zoneId], ran = reports(book, 'run').filter(x => x.zoneId === r.zoneId && dayOf(x) === dayOf(r));
      return ran.length !== (row.runsADay ?? 1) || r.elapsed !== row.minutesARun || r.elapsed > book.zones[r.zoneId].maxMinutes;
    });
    assert.deepEqual(wrong.slice(0, 3).map(r => [r.zoneId, dayOf(r), r.elapsed]), []);
    assert.ok(Object.values(A.approvalOf(book, '2027-07-05').zones).some(z => z.runsADay > 1));
  });
  await check('the shelf ends at what the grower counted, and one with only a delivery is counted too', () => {
    const at = '2026-12-10T15:00:00.000Z', row = kind => W.put(setup, 'reports', Shelf.stockRow(setup, setup.products.soluble, kind, { bags: '', loose: 50, reference: '' }, { id: 'mine:' + kind, at, now: at }));
    assert.equal(W.stock(filled(row('count')).lrfNext.waterFeed, 'soluble').balance, 50);
    assert.ok(W.stock(filled(row('delivery')).lrfNext.waterFeed, 'soluble').balance > 0);
  });
  await check('a pH tank marked later than the feed tank beside it is filled in after the grower\'s own mark', () => {
    const d = setup.dosatrons['field-1'], late = [];
    for (let day = 1; day <= 60; day += 3) {
      const at = new Date(Date.parse('2027-06-13T12:00:00Z') - day * 24 * HOUR).toISOString(), book = D.save(setup, d.id, { ...d, ph: { way: 'down', ratio: 200, gallons: 5 } });
      const next = filled(D.refill(book, d.id, { slots: ['ph'], at, entered: at, id: () => 'mine:ph', plan })).lrfNext.waterFeed;
      late.push(...Object.values(next.reports).filter(r => r.id.startsWith('practice:') && r.tankId === d.id + ':ph' && r.at < at).map(r => [at, r.at]));
    }
    assert.deepEqual(late, []);
  });
  await check('a zone approved for no water gets none', async () => {
    const id = Object.keys(week.approval.zones)[0], row = { ...week.approval.zones[id], runsADay: 0, minutesADay: 0, skipDays: [] }, zone = book.zones[id];
    const said = A.approveWeek(book, DAY, { ...week.approval, by: 'Me', at: new Date(NOW).toISOString(), zones: { ...week.approval.zones, [id]: row } });
    let at = NOW;
    const T = P.service(() => ({ ...plan, lrfNext: { ...plan.lrfNext, waterFeed: said } }), () => at);
    await T.ask('/hw/status');
    at += 30 * HOUR;
    const ran = (await T.ask('/hw/runs?since=' + new Date(at - 12 * HOUR).toISOString())).runs, mine = r => r.cn === zone.controller && r.relay === zone.station;
    assert.ok(ran.length > 0);
    assert.deepEqual(ran.filter(mine), []);
  });
  await check('the plan it is filled from is not changed', () => assert.equal(JSON.stringify(setup), was));

  // ── the clocks ──
  let now = NOW + 700;        // inside a second: a valve shut now is shut at once
  const S = P.service(() => plan, () => now), status = () => S.ask('/hw/status'), on = c => c.zones.filter(z => z.running);
  const press = (c, action, zone, amount) => S.ask('/hw/command', { body: H.command(action, c, zone, amount, now) });
  await check('each clock waters one zone at a time, and a run that ended today can be added to the record once', async () => {
    const { controllers } = await status(), { runs } = await S.ask('/hw/runs?since=' + new Date(NOW - 24 * HOUR).toISOString());
    assert.ok(controllers.length === 3 && controllers.every(c => on(c).length <= 1) && controllers.some(c => on(c).length));
    const todays = runs.filter(r => r.start >= DAY), { ready } = H.pending(book, Object.values(book.zones), runs);
    assert.ok(todays.length > 0);
    assert.deepEqual(ready.map(x => x.run.id).sort(), todays.map(r => r.id).sort());
  });
  await check('runs added and a week approved are not offered again: a day that has come stays as it was read', async () => {
    let live = plan, at = NOW;
    const T = P.service(() => live, () => at), read = async () => H.pending(live.lrfNext.waterFeed, Object.values(live.lrfNext.waterFeed.zones), (await T.ask('/hw/runs?since=' + new Date(NOW - 24 * HOUR).toISOString())).runs).ready;
    const keep = next => { live = { ...live, lrfNext: { ...live.lrfNext, waterFeed: next } }; };
    const add = found => keep(found.reduce((b, { run, zone }) => W.put(b, 'reports', H.report(zone, run, null, 'mine')), live.lrfNext.waterFeed));
    const [clock] = (await T.ask('/hw/status')).controllers;
    await T.ask('/hw/command', { body: H.command('run', clock, clock.zones[0], 10, at) });
    at += 11 * 60000;
    const first = await read();
    assert.ok(first.some(x => x.run.by === 'planner' && x.run.seconds === 600));
    add(first);
    assert.deepEqual((await read()).map(x => x.run.id), []);
    const said = A.approveWeek(live.lrfNext.waterFeed, DAY, { ...week.approval, by: 'Me', at: new Date(at).toISOString() });
    keep(said);
    assert.deepEqual((await read()).map(x => x.run.id), []);
  });
  await check('water now, stop, suspend and resume are read back from the same clock and no other', async () => {
    const [first, ...others] = (await status()).controllers, valve = first.zones.find(z => !z.running), read = async () => (await status()).controllers[0];
    await press(first, 'run', valve, 10);
    now += 60000;
    assert.deepEqual(on(await read()).map(z => [z.id, z.left]), [[valve.id, 540]]);
    now += 700;
    await press(first, 'stop', valve);
    assert.equal(on(await read()).length, 0);
    await press(first, 'suspendall', null, 2);
    assert.ok((await read()).suspendedUntil > now / 1000 + 86400 && !(await status()).controllers.slice(1).some(c => c.suspendedUntil));
    now += 21 * HOUR;
    assert.equal(on(await read()).length, 0);
    await press(first, 'resumeall');
    assert.equal((await read()).suspendedUntil, undefined);
    assert.equal((await status()).controllers.length, others.length + 1);
  });
  await check('a question that practice has no answer for is refused', async () => {
    for (const ask of ['/plan', '/houses/set', '/hw/waiting/cancel', 'https://example.com/hw/other']) await assert.rejects(S.ask(ask, { body: {} }), { status: 404 });
  });
  console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed, details }));
})();
