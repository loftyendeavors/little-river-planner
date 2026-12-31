'use strict';
/* A house's week gathered from the plan alone (#493, js/farmweek.js), on the made-up farm: the walk, the week before, lab tests,
 * probes, the valves and what they ran, and what is said to be not known.
 * usage: node farmweek_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const [app, planFile] = process.argv.slice(2);
const results = [];
let finished = false;
const t = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) { results.push({ name, ok: false, detail: String(e && e.message || e).slice(0, 400) }); }
};
process.on('exit', () => {
  const failed = results.filter(r => !r.ok).map(r => ({ name: r.name, detail: r.detail }));
  const passed = results.length - failed.length;
  if (!finished) failed.push({ name: 'the test ran to its end' });
  console.log(JSON.stringify({ passed, of: results.length, failed }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), F = req('farmcore.js'), W = req('waterfeed.js'), L = req('labtests.js'), A = req('advicelog.js'), K = req('walklog.js'), FW = req('farmweek.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const HA = 'g-house-a', HB = 'g-house-b';
const MON = '2027-05-10', DAY = '2027-05-13', SAT = '2027-05-15', LAST = '2027-05-06', BEFORE = '2027-04-29';
const engOf = (book, more = {}) => E.create({ ...plan, ...more, lrfNext: { ...(plan.lrfNext || {}), waterFeed: book } }, Lib);
const bare = engOf({});
const at = (day, time = '13:00') => `${day}T${time}:00.000Z`;
const here = (gardenId, day = DAY) => F.units(bare, gardenId, day).climate.occupants;
const tomatoes = here(HA);
/** A walk of House A kept in the book: every marked tomato at so many millimetres. */
const walked = (book, day, headMm, more = {}) => here(HA, day).reduce((b, o) => K.plant(b, HA, day, { plantingId: o.plantingId, varietyId: o.varietyId, headMm, at: at(day), ...more }), book);
const week = (book, day = DAY, opts) => FW.farmWeek(engOf(book), day, opts);
const houseA = (book, day, opts) => week(book, day, opts).weeks[HA];
/** The week worked out and its plan kept, as a screen will. */
const kept = (book, day) => {
  const w = houseA(book, day);
  return A.intendWeek(A.readWeek(book, HA, day, { walk: `${HA}|${day}`, plants: w.read.plants.length, score: w.read.score, balance: w.read.balance, at: at(day, '14:00') }), HA, day, { ...w, at: at(day, '14:00') });
};

// ── the walk ──
t('House A with one walk kept: the same week as the readings built by hand, from the engine and the date alone, on the test\'s day and on a Monday', () => {
  for (const day of [DAY, MON]) {
    const entries = here(HA, day).map(o => ({ plantingId: o.plantingId, plant: 1, varietyId: o.varietyId, headMm: 7.5 }));
    const hand = F.weekPlan({ engine: bare, gardenId: HA, date: day, checkin: { id: `${HA}|${day}`, date: day, gardenId: HA, entries, soil: [], problems: [] }, state: { lastCheckin: LAST }, forecast: { sun: 0.5 } });
    const got = houseA(walked({}, day, 7.5), day, { forecast: { sun: 0.5 } });
    assert.deepStrictEqual(got, hand);
    assert.strictEqual(F.digest(got).headline, 'Cooler days');
  }
});
t('asked on Saturday, the house says what it said on the day of the walk', () => {
  const book = walked({}, MON, 8);
  assert.deepStrictEqual(houseA(book, SAT), houseA(book, MON));
});
t('a problem added two days after the walk joins that week and loses none of its plants', () => {
  const book = K.problem(walked({}, MON, 8), HA, '2027-05-12', { code: 'edema', plantingId: tomatoes[0].plantingId, at: at('2027-05-12') });
  const w = houseA(book, DAY);
  assert.deepStrictEqual([w.date, w.move.looks.tomato, w.read.plants.length, w.problems.airDrier], [MON, -1, here(HA, MON).length, true]);
});
t('a walk made after the day asked is not known on that day', () => {
  const w = week(walked({}, DAY, 8), '2027-05-12');
  assert.strictEqual(w.weeks[HA].read, null);
  assert.ok(w.notKnown[HA].includes('walk') && !w.walks.length);
});
t('a reading that does not name its variety is judged by the variety the plan gives that planting', () => {
  let book = walked(walked({}, '2027-04-22', 14), BEFORE, 14);
  book = walked(book, DAY, 14, { varietyId: '' });
  const inThen = new Set(here(HA, '2027-04-22').map(o => o.varietyId));
  const read = houseA(book, DAY).read.plants.filter(p => inThen.has(p.varietyId));
  assert.ok(read.length && read.every(p => p.basis === 'variety normal' && p.balance === 'balanced'), JSON.stringify(read));
});
t('two marked plants of one planting share its ground: two thin heads on one and a thick head on another of the same size come out even', () => {
  const [one, two] = tomatoes.filter(o => o.weight === tomatoes[2].weight);
  const entry = (o, plant, headMm) => ({ plantingId: o.plantingId, varietyId: o.varietyId, plant, headMm });
  const read = F.readHouse({ date: DAY, entries: [entry(one, 1, 8), entry(one, 2, 8), entry(two, 1, 14)] }, [], tomatoes);
  assert.strictEqual(read.score, 0);
  const pace = [one, one, two, two].map(o => ({ date: BEFORE, varietyId: o.varietyId, newClusters: 2 }));
  const clusters = (o, plant, newClusters) => ({ plantingId: o.plantingId, varietyId: o.varietyId, plant, newClusters });
  assert.strictEqual(F.readHouse({ date: DAY, entries: [clusters(one, 1, 0), clusters(one, 2, 0), clusters(two, 1, 4)] }, pace, tomatoes).paceScore, 0);
});

// ── the week before ──
const VALVE = { zones: { za: { id: 'za', gardenId: HA, name: 'Tomato valve', beds: [...new Set(tomatoes.map(o => o.bedId))] } } };
t('thin heads two weeks running: Cooler days not having answered, the next way comes up; kept and asked again it stays', () => {
  let book = kept(walked(VALVE, LAST, 7.5), LAST);
  assert.strictEqual(houseA(book, LAST).move.first.id, 'close');
  book = walked(book, DAY, 7.5);
  const w = houseA(book, DAY);
  assert.match(w.move.ways.find(x => x.id === 'close').ruledOut, /May 3/);
  assert.deepStrictEqual([w.move.first.id, w.rows.climate.step, w.tasks.filter(x => x.kind === 'move').map(x => x.id)], ['fewer', null, ['fewer']]);
  assert.deepStrictEqual(houseA(kept(book, DAY), DAY), w);
});
t('a missed walk holds no move over: the house goes back to age and light until it is walked', () => {
  const w = houseA(kept(walked(VALVE, LAST, 7.5), LAST), '2027-05-14');
  assert.deepStrictEqual([w.missed, w.move.kind, w.rows.climate.step], [1, 'none', null]);
});
/** A week kept before moves were (#1011), as those versions wrote it. */
const older = (gardenId, day, intent) => ({ weeks: { [A.keyOf(gardenId, day)]: { gardenId, week: A.weekOf(day), intent: { direction: null, lever: null, pace: 0, paceLever: null, at: at(day), ...intent } } } });
const APRIL = older(HA, '2027-04-15', { mode: 'lean', lean: -2, direction: 'leaf', lever: 'climate', state: { mode: 'lean', lean: -2, leanByCrop: { tomato: -2 }, pace: 2, until: null, lastCheckin: '2027-04-15' } });
t('a week kept with only its lever steers nothing after it and rules nothing out; a house set by hand stays so until its day', () => {
  for (const book of [walked(APRIL, DAY, 7.5), walked(walked(APRIL, LAST, 11), DAY, 7.5)]) {
    const w = houseA(book, DAY);
    assert.deepStrictEqual([w.move.first.id, w.rows.climate.night.layers.move], ['close', 0]);
  }
  const byHand = older(HA, '2027-04-15', { mode: 'hand', lean: 1, state: { mode: 'hand', lean: 1, until: '2027-05-20', lastCheckin: '2027-04-15' } });
  assert.deepStrictEqual([DAY, '2027-05-21'].map(day => houseA(walked(byHand, LAST, 11), day).mode), ['hand', 'follow']);
});
t('a job tapped or a squeeze alone is no walk: the house still says it was missed, and nothing steers; the squeeze is passed on', () => {
  const tapped = week(K.job({}, HA, DAY, { id: 'suckers', crop: 'tomato', reply: 'done', at: at(DAY) }));
  assert.deepStrictEqual([F.digest(tapped.weeks[HA]).status, tapped.weeks[HA].missed, tapped.notKnown[HA].includes('walk')], ['cant-tell', 'never', true]);
  let book = APRIL;
  for (const day of ['2027-04-22', BEFORE, LAST]) book = K.soil(book, HA, day, { bedId: tomatoes[2].bedId, feel: 'soggy', at: at(day) });
  const w = houseA(book, LAST);
  assert.deepStrictEqual([w.missed, w.move.kind, w.rows.water[0].call.why], [2, 'none', 'too-wet']);
});
t('a walk on which only a crop the model does not steer was read is no walk of the house: the week and what is not known say so alike', () => {
  const basil = day => here(HB, day).filter(o => !o.crop);
  assert.ok([LAST, DAY].every(day => basil(day).length), 'House B has basil in on both days');
  const readBasil = (book, day) => basil(day).reduce((b, o) => K.plant(b, HB, day, { plantingId: o.plantingId, newClusters: 2, at: at(day) }), book);
  const alone = week(readBasil({}, MON), SAT);
  assert.deepStrictEqual([alone.weeks[HB].missed, alone.notKnown[HB].includes('walk'), alone.weeks[HB].date], ['never', true, SAT]);
  const pepper = here(HB).find(o => o.crop === 'pepper');
  const both = week(K.plant(readBasil({}, MON), HB, '2027-05-12', { plantingId: pepper.plantingId, newClusters: 2, at: at('2027-05-12') }), SAT);
  assert.deepStrictEqual([both.weeks[HB].missed, both.notKnown[HB].includes('walk'), both.weeks[HB].date], [0, false, '2027-05-12']);
  const old = older(HB, '2027-04-15', { mode: 'lean', lean: -1, direction: 'leaf', lever: 'climate', state: { mode: 'lean', lean: -1, leanByCrop: { pepper: -1 }, pace: 0, until: null, lastCheckin: '2027-04-15' } });
  assert.strictEqual(week(readBasil(old, LAST), DAY).weeks[HB].missed, 2);
});
t('a walk whose plan was never kept still counts as a walk', () => {
  const w = houseA(walked({}, LAST, 11), '2027-05-12');
  assert.deepStrictEqual([w.missed, F.digest(w).status === 'cant-tell'], [0, false]);
});
t('a set by hand week kept the week before holds until its day', () => {
  const book = A.intendWeek({}, HA, LAST, { mode: 'hand', lean: 0, state: { mode: 'hand', lean: 0, until: '2027-05-20', lastCheckin: LAST }, at: at(LAST) });
  assert.strictEqual(houseA(walked(book, DAY, 8), DAY).mode, 'hand');
});
t('the season\'s lines read each walk as it now stands, keep what was intended, and keep a declined change', () => {
  const change = { module: 'climate', what: 'day' };
  let book = kept(K.plant({}, HA, LAST, { plantingId: tomatoes[2].plantingId, headMm: 12, at: at(LAST) }), LAST);
  book = A.answerChange(A.propose(book, HA, LAST, { ...change, from: 74, to: 76, at: at(LAST) }), HA, LAST, { ...change, fate: 'declined', to: 76, at: at(LAST) });
  book = walked(book, LAST, 8, { at: at(LAST, '18:00') });   // the other phone's readings come in
  const [line, ...more] = week(book, DAY).season[HA];
  assert.deepStrictEqual([line.read.plants, line.read.score, line.intent.move, A.fateOf(line.changes['climate|day']), more.length], [here(HA, LAST).length, -1, null, 'declined', 0]);
});
t('a job answered "not yet" last week comes back once, marked; topping done on a crop since taken out does not count for the next', () => {
  let book = K.job(walked({}, LAST, 8), HA, LAST, { id: 'suckers', crop: 'tomato', reply: 'not', at: at(LAST) });
  assert.strictEqual(houseA(walked(book, DAY, 8), DAY).jobs.find(j => j.id === 'suckers').again, true);
  const NOV = '2027-11-22';
  const topped = day => houseA(K.job({}, HA, day, { id: 'topPlants', crop: 'tomato', reply: 'done', at: at(day) }), NOV).jobs.some(j => j.id === 'topPlants');
  assert.deepStrictEqual([topped('2027-11-15'), topped('2027-01-05')], [false, true]);
});

// ── lab tests and probes ──
const lab = (id, date, solubleSalts, more) => ({ id, gardenId: HA, bedIds: [], sampleName: id, labNumber: '', date, solubleSalts, nitrate: null, ammonium: null, ph: null, organicMatter: null, ...more });
const ec = (id, day, value, channel = 'soil_moisture_ec_ch1') => ({ id, kind: 'ec', value, unit: 'mS/cm', gateway: 'Barn', gatewayId: 'barn', channel, gardenId: HA, observedAt: at(day, '16:00') });
const soil = list => ({ soil: Object.fromEntries(list.map(r => [r.id, r])) });
t('a lab test of the week stands for the root zone; one over a year old asks for another; one taken later is not known yet; a pre-season one is not judged', () => {
  const root = (reports, day = DAY) => houseA(walked({ labReports: reports }, DAY, 11), day);
  assert.deepStrictEqual([root([lab('a', '2027-05-11', 4.6)]).rows.root.source, root([lab('a', '2027-05-11', 4.6)]).rows.root.status], ['lab', 'high']);
  assert.ok(root([lab('a', '2026-05-01', 2.5)]).tasks.some(x => x.kind === 'lab' && /overdue/.test(x.text)));
  assert.ok(!root([lab('a', '2027-03-20', 2.5)]).tasks.some(x => x.kind === 'lab'));
  const later = FW.farmWeek(engOf({ labReports: [lab('a', SAT, 4.6)] }), DAY);
  assert.ok(later.notKnown[HA].includes('lab') && later.weeks[HA].rows.root.ec === null);
  const dayIn = n => E.d2s(E.addDays(E.s2d(W.areaSeasonStart(plan, HA, [], 2027)), n));
  const rootOf = sampled => houseA({ labReports: [lab('a', sampled, 4.6)] }, dayIn(5)).rows.root.source;
  assert.deepStrictEqual([rootOf(dayIn(-1)), rootOf(dayIn(1))], [null, 'lab']);
});
t('a lab test sampled after the walk changes next week, not this one: asked Monday or Saturday the house, its root zone and its valve rest on the same readings', () => {
  const sampled = ['2027-04-19', '2027-04-26', '2027-05-12'];
  const zone = { za: { id: 'za', gardenId: HA, name: 'Tomato valve', beds: [tomatoes[2].bedId], rate: 2 } };
  const book = walked({ zones: zone, labReports: sampled.map((d, i) => lab('l' + i, d, 3)), ...soil([ec('a', sampled[0], 2), ec('b', sampled[1], 2), ec('c', MON, 2.4), ec('d', sampled[2], 2)]) }, MON, 11);
  const [mon, sat] = [MON, SAT].map(day => week(book, day));
  assert.deepStrictEqual(sat.weeks[HA], mon.weeks[HA]);
  assert.deepStrictEqual([sat.valves[HA][0].restsOn, sat.notKnown[HA]], [mon.valves[HA][0].restsOn, mon.notKnown[HA]]);
  assert.deepStrictEqual([mon.weeks[HA].rows.root.ec, mon.valves[HA][0].restsOn.rootZone[0].date], [2.4, '2027-04-26']);
});
const asked = w => w.tasks.filter(x => x.kind === 'lab').length;
const OLD = lab('old', '2026-05-01', 2.5);
const WED = '2027-05-12';
t('once a sample taken since the walk is in the plan it is not asked for again, until then it is; the walk\'s own readings do not move', () => {
  const book = walked({ labReports: [OLD, lab('new', WED, 4.6)] }, MON, 11);
  assert.deepStrictEqual([MON, '2027-05-11', WED, SAT].map(day => asked(houseA(book, day))), [1, 1, 0, 0]);
  const [mon, sat] = [MON, SAT].map(day => houseA(book, day));
  assert.deepStrictEqual([sat.date, sat.rows, sat.read, sat.envelope], [mon.date, mon.rows, mon.read, mon.envelope]);
  assert.deepStrictEqual([mon, sat].map(w => F.digest(w).needsYou.filter(x => /SME/.test(x)).length), [1, 0]);
});
// winter crops are walked in January, before the first planting of the year: a test then is a baseline by the planner's rule
const JAN = ['2027-01-05', '2027-01-07', '2027-01-09'];
const winter = { ...plan.plantings.find(p => p.id === tomatoes[2].plantingId), id: 'winter', date: '2026-11-10' };
/** How often House A asks for a sample in January, with a tomato standing in one bed. */
const janWeek = (labReports, more = {}) => {
  const eng = book => engOf(book, { plantings: plan.plantings.concat(winter) });
  const inThen = F.units(eng({}), HA, JAN[0]).climate.occupants;
  assert.deepStrictEqual(inThen.map(o => [o.bedId, o.crop]), [[winter.bedId, 'tomato']], 'one tomato stands in January');
  assert.ok(labReports.filter(r => r.date === JAN[1]).every(r => W.labReportStatus(r, plan, { asOf: JAN[2] }).preSeason), 'the January tests are pre-season');
  const book = inThen.reduce((b, o) => K.plant(b, HA, JAN[0], { plantingId: o.plantingId, headMm: 11, at: at(JAN[0]) }), { labReports, ...more });
  return asked(FW.farmWeek(eng(book), JAN[2]).weeks[HA]);
};
t('which tests settle an overdue one: any of this house on a day that reads, with a salts figure or without; a pre-season one is a sample taken too', () => {
  const on = report => asked(houseA(walked({ labReports: [OLD, report] }, MON, 11), SAT));
  assert.deepStrictEqual([
    on(lab('new', WED, 2.5)), on(lab('other', WED, 2.5, { gardenId: HB })), on(lab('nitrate', WED, null, { nitrate: 90 })),
    on(lab('bad', '2027-05-12x', 2.5)), on(lab('later', '2027-05-16', 2.5))], [0, 1, 0, 1, 1]);
  assert.deepStrictEqual([janWeek([lab('old', '2025-06-01', 2.5)]), janWeek([lab('old', '2025-06-01', 2.5), lab('jan', JAN[1], 2.5)])], [1, 0]);
});
t('an unchecked probe reading high asks for a sample; with one taken since neither the task nor the root-zone line asks, and leaf scorch still asks for potassium on the next leaf test', () => {
  const high = { ...soil([ec('a', MON, 6)]) };
  const before = houseA(walked(high, MON, 11), SAT);
  const after = houseA(walked({ ...high, labReports: [lab('new', WED, 2.5)] }, MON, 11), SAT);
  assert.deepStrictEqual([asked(before), asked(after)], [1, 0]);
  assert.deepStrictEqual([before, after].map(w => [w.rows.root.ec, w.rows.root.status, w.rows.root.trust]), [[6, 'high', 'low'], [6, 'high', 'low']]);
  assert.ok(after.rows.root.act && after.rows.root.act !== before.rows.root.act && after.rows.root.act.includes(WED));
  const code = Object.keys(F.PROBLEMS).find(key => (F.PROBLEMS[key].signals || {}).lab);
  const seen = reports => houseA(K.problem(walked({ ...high, labReports: reports }, MON, 11), HA, MON, { code, plantingId: tomatoes[2].plantingId, at: at(MON) }), SAT);
  const potassium = w => w.tasks.some(x => x.kind === 'lab' && /potassium/.test(x.text));
  assert.deepStrictEqual([seen([]), seen([lab('new', WED, 2.5)])].map(w => [asked(w), potassium(w)]), [[1, false], [1, true]]);
});
t('a test with no salts figure leaves an unchecked probe unanswered: the sample is asked for because of the probe, overdue or not, and the root-zone line still asks', () => {
  const nitrate = lab('nitrate', WED, null, { nitrate: 90 });
  const on = reports => houseA(walked({ ...soil([ec('a', MON, 6)]), labReports: reports }, MON, 11), SAT);
  const why = w => w.tasks.filter(x => x.kind === 'lab').map(x => /problem/.test(x.text));
  assert.deepStrictEqual([[nitrate], [OLD, nitrate], [OLD, nitrate, lab('salts', WED, 2.5)]].map(reports => why(on(reports))), [[true], [true], []]);
  assert.strictEqual(on([OLD, nitrate]).rows.root.act, on([]).rows.root.act);
  assert.ok(on([OLD, nitrate, lab('salts', '2027-05-11', 2.5)]).rows.root.act.includes('2027-05-11'));
});
t('a test of beds with nothing planted in them yet leaves an unchecked probe unanswered, though it settles an overdue one; the usable test before it is found; a test of the whole house or of a bed with a crop in it answers', () => {
  const bed = tomatoes[0].bedId;
  const later = { plantings: plan.plantings.map(p => (p.bedId === bed ? { ...p, date: '2027-05-14' } : p)) };   // in after the sample, and before the day asked
  const bare = lab('bare', WED, 2.5, { bedIds: [bed] });
  const high = soil([ec('a', MON, 6)]);
  const on = (labReports, more = high) => FW.farmWeek(engOf(walked({ ...more, labReports }, MON, 11), later), SAT).weeks[HA];
  assert.ok(W.labReportStatus(bare, { ...plan, ...later }, { asOf: SAT }).preSeason && !F.occupants(engOf({}, later), [bed], WED).length, 'the bed is empty and its season has not begun');
  assert.deepStrictEqual([asked(on([bare])), on([bare]).rows.root.act], [1, on([]).rows.root.act]);
  assert.deepStrictEqual([asked(on([OLD], {})), asked(on([OLD, bare], {}))], [1, 0]);
  const both = on([lab('house', '2027-05-11', 2.5), bare]);
  assert.deepStrictEqual([asked(both), both.rows.root.act.includes('2027-05-11')], [0, true]);
  assert.strictEqual(asked(on([lab('planted', WED, 2.5, { bedIds: [tomatoes[2].bedId] })])), 0);
  // a bed whose crop of this spring is out is in season, and its test still answers
  const spring = { plantings: later.plantings.concat({ ...plan.plantings.find(p => p.cropId === 'lettuce'), id: 'spring', bedId: bed, date: '2027-02-10' }) };
  assert.ok(!W.labReportStatus(bare, { ...plan, ...spring }, { asOf: SAT }).preSeason && !F.occupants(engOf({}, spring), [bed], WED).length, 'the bed is empty and its season has begun');
  assert.strictEqual(asked(FW.farmWeek(engOf(walked({ ...high, labReports: [bare] }, MON, 11), spring), SAT).weeks[HA]), 0);
  // in January a pre-season test may be of ground with a winter crop in it
  const jan = bedIds => janWeek([lab('jan', JAN[1], 2.5, { bedIds })], soil([ec('a', JAN[0], 6)]));
  assert.deepStrictEqual([janWeek([], soil([ec('a', JAN[0], 6)])), jan([bed]), jan([winter.bedId]), jan([bed, winter.bedId]), jan([])], [1, 1, 0, 0, 0]);
});
t('a probe is corrected once three lab tests stand beside it: the middle factor; with two it is read as it is and said to be unchecked', () => {
  const days = ['2027-04-19', '2027-04-26', '2027-05-03'];
  const reports = days.map((d, i) => lab('l' + i, d, [3, 3.2, 2.8][i]));
  const readings = days.map((d, i) => ec('r' + i, d, 2)).concat(ec('now', '2027-05-12', 1.8));
  const full = week({ labReports: reports, ...soil(readings) });
  assert.deepStrictEqual(['ec', 'source', 'from'].map(k => full.weeks[HA].rows.root[k]), [2.7, 'sensor-calibrated', '2027-05-03']);
  const two = week({ labReports: reports.slice(1), ...soil(readings) });
  assert.deepStrictEqual([two.weeks[HA].rows.root.ec, two.weeks[HA].rows.root.source, two.notKnown[HA].includes('probe-check'), full.notKnown[HA].includes('probe-check')], [1.8, 'sensor', true, false]);
  const swings = week({ labReports: [reports[0], reports[1], lab('l2', days[2], 6)], ...soil(readings) });
  assert.ok(swings.weeks[HA].flags.some(f => f.code === 'probe-unstable') && swings.weeks[HA].rows.root.source === 'sensor');
  // Unified labTests with different extraction methods (SME vs 1:2) are never mixed when calibrating a probe
  const mkTest = (id, date, salts, method, extra = {}) => L.labTest(id, {
    kind: 'soil', gardenId: HA, date, baseline: false,
    readings: [{ analyte: 'Soluble salts', value: String(salts), unit: 'mmhos/cm', method }],
    ...extra,
  }, plan);
  const mixedMethods = week({
    labTests: [mkTest('t0', days[0], 3, 'SME'), mkTest('t1', days[1], 3.2, 'SME'), mkTest('t2', days[2], 2.8, '1:2')],
    ...soil(readings),
  });
  assert.strictEqual(mixedMethods.weeks[HA].rows.root.source, 'sensor', 'Mixed SME and 1:2 methods must not calibrate probe');
  const sameMethod = week({
    labTests: [mkTest('t0', days[0], 3, 'SME'), mkTest('t1', days[1], 3.2, 'SME'), mkTest('t2', days[2], 2.8, 'SME')],
    ...soil(readings),
  });
  assert.deepStrictEqual(['ec', 'source', 'from'].map(k => sameMethod.weeks[HA].rows.root[k]), [2.7, 'sensor-calibrated', '2027-05-03']);
  // soil and soil-extract kinds are never combined into one probe calibration even when method strings match
  const mixedKinds = week({
    labTests: [mkTest('k0', days[0], 3, '', { kind: 'soil' }), mkTest('k1', days[1], 3.2, '', { kind: 'soil-extract' }), mkTest('k2', days[2], 2.8, '', { kind: 'soil-extract' })],
    ...soil(readings),
  });
  assert.strictEqual(mixedKinds.weeks[HA].rows.root.source, 'sensor', 'Mixed soil and soil-extract kinds must not calibrate probe');
  assert.ok(mixedKinds.notKnown[HA].includes('probe-check'), 'Mixed soil and soil-extract kinds must leave probe-check notKnown');
  const threeExtracts = week({
    labTests: [mkTest('e0', days[0], 3, '', { kind: 'soil-extract' }), mkTest('e1', days[1], 3.2, '', { kind: 'soil-extract' }), mkTest('e2', days[2], 2.8, '', { kind: 'soil-extract' })],
    ...soil(readings),
  });
  assert.deepStrictEqual(['ec', 'source', 'from'].map(k => threeExtracts.weeks[HA].rows.root[k]), [2.7, 'sensor-calibrated', '2027-05-03']);
});
t('unified labTests stand for the house root zone, respect asOf, settle overdue baselines and ignore non-soil tests', () => {
  const mkSoil = (id, date, salts, baseline = false) => L.labTest(id, {
    kind: 'soil', gardenId: HA, date, baseline,
    readings: [
      { analyte: 'pH', value: '7.2', unit: '', method: '1:1' },
      { analyte: 'Soluble salts', value: String(salts), unit: 'mmhos/cm', method: 'SME' },
      { analyte: 'Potassium', value: '210', unit: 'ppm', method: 'Modified Morgan' },
    ],
  }, plan);
  const highSoil = houseA(walked({ labTests: [mkSoil('t-hi', '2027-05-11', 4.6, false)] }, DAY, 11), DAY);
  assert.deepStrictEqual([highSoil.rows.root.source, highSoil.rows.root.status, highSoil.rows.root.ec], ['lab', 'high', 4.6]);
  // Future labTest is not read before its sample date
  const future = FW.farmWeek(engOf({ labTests: [mkSoil('t-later', SAT, 4.6, false)] }), DAY);
  assert.ok(future.notKnown[HA].includes('lab') && future.weeks[HA].rows.root.ec === null);
  // Tissue test never stands in for soil root zone EC
  const tissue = L.labTest('t-leaf', { kind: 'tissue', gardenId: HA, date: '2027-05-11', baseline: false, readings: [{ analyte: 'Soluble salts', value: '5.5', unit: 'mmhos/cm', method: '' }] }, plan);
  const onlyTissue = FW.farmWeek(engOf(walked({ labTests: [tissue] }, DAY, 11)), DAY);
  assert.ok(onlyTissue.notKnown[HA].includes('lab') && onlyTissue.weeks[HA].rows.root.ec === null);
  // Overdue baseline asks for a test; an in-season test (baseline: false) taken after the walk settles it
  const oldBase = mkSoil('t-old', '2026-05-01', 2.5, true);
  assert.ok(houseA(walked({ labTests: [oldBase] }, MON, 11), SAT).tasks.some(x => x.kind === 'lab' && /overdue/.test(x.text)));
  assert.strictEqual(asked(houseA(walked({ labTests: [oldBase, mkSoil('t-wed', WED, 2.5, false)] }, MON, 11), SAT)), 0);
});
t('two probes in a house: neither stands for the house; a reading over a week old stands for nothing', () => {
  const both = week(soil([ec('a', '2027-05-12', 1.8), ec('b', '2027-05-12', 4.8, 'soil_moisture_ec_ch2')]));
  assert.deepStrictEqual([both.weeks[HA].rows.root.ec, both.notKnown[HA].includes('probe')], [null, true]);
  assert.strictEqual(houseA(soil([ec('a', MON, 1.8)])).rows.root.ec, 1.8);
  assert.strictEqual(houseA(soil([ec('a', '2027-05-06', 1.8)])).rows.root.ec, null);
});

// ── the valves ──
const bedsB = crop => [...new Set(here(HB).filter(o => o.crop === crop).map(o => o.bedId))];
const ZONES = { zc: { id: 'zc', gardenId: HB, name: 'Cucumber valve', beds: bedsB('cucumber'), rate: 2, controller: 'House B clock', station: 1 }, zp: { id: 'zp', gardenId: HB, name: 'Pepper valve', beds: bedsB('pepper'), rate: 2, controller: 'House B clock', station: 2 } };
const ran = (zoneId, stamp, minutes, more = {}) => W.run({ ...ZONES[zoneId], ...more.zone }, { id: `${zoneId}:${stamp}`, at: stamp, entered: stamp, elapsed: minutes, planned: '', meter: '', status: 'Completed', source: 'Grower observation', ...more });
const reports = list => ({ zones: ZONES, reports: Object.fromEntries(list.map(r => [r.id, r])) });
const valve = (book, id = 'zc', opts) => week(book, DAY, opts).valves[HB].find(v => v.zoneId === id);
t('each valve of House B has its own line; House A, with no valve set, has none and says so', () => {
  const w = week({ zones: ZONES });
  assert.deepStrictEqual(w.valves[HB].map(v => [v.name, v.station, v.crops, v.thisWeek.state]), [['Cucumber valve', 1, ['cucumber'], 'as scheduled'], ['Pepper valve', 2, ['pepper'], 'as scheduled']]);
  assert.deepStrictEqual([w.valves[HA], w.notKnown[HA].includes('valves'), w.notKnown[HB].includes('valves')], [[], true, false]);
});
t('a valve\'s last week is Monday to Sunday in farm time: a run late on Sunday evening is in it, one early on Monday is not', () => {
  const v = valve(reports([ran('zc', '2027-05-03T12:00:00.000Z', 20), ran('zc', '2027-05-03T19:00:00.000Z', 20), ran('zc', '2027-05-10T03:30:00.000Z', 20), ran('zc', '2027-05-10T04:30:00.000Z', 55), ran('zc', '2027-05-03T03:30:00.000Z', 55), ran('zp', '2027-05-04T12:00:00.000Z', 55)]));
  assert.deepStrictEqual(['from', 'to', 'runs', 'days', 'minutesARun', 'first', 'last', 'gallons'].map(k => v.lastWeek[k]), ['2027-05-03', '2027-05-09', 3, 2, 20, '08:00', '23:30', 120]);
  const bed = bare.bedOf(ZONES.zc.beds[0]);
  assert.strictEqual(v.lastWeek.inches, Number((120 * 231 / 144 / (bed.l * bed.w)).toFixed(2)));
});
t('inches are over the bed\'s share of the house\'s floor where the floor is measured', () => {
  const floor = plan.gardens.map(g => (g.id === HB ? { ...g, measuredSize: { v: 1, widthFt: 30, lengthFt: 60 } } : g));
  const book = reports([ran('zc', '2027-05-04T12:00:00.000Z', 60)]);
  const line = FW.farmWeek(engOf(book, { gardens: floor }), DAY).valves[HB].find(v => v.zoneId === 'zc').lastWeek;
  const beds = plan.beds.filter(b => b.gardenId === HB && b.active !== false);
  const bed = bare.bedOf(ZONES.zc.beds[0]);
  const share = 1800 * bed.l * bed.w / beds.reduce((sum, b) => sum + b.l * b.w, 0);
  assert.strictEqual(line.inches, Number((120 * 231 / 144 / share).toFixed(2)));
});
t('no watering kept is not known, never "did not run"; a run of unknown flow leaves the gallons unknown; a skipped run is no run', () => {
  assert.strictEqual(valve({ zones: ZONES }).lastWeek, null);
  const odd = valve(reports([ran('zc', '2027-05-04T12:00:00.000Z', 20), ran('zc', '2027-05-05T12:00:00.000Z', 20, { zone: { rate: null } }), ran('zc', '2027-05-06T12:00:00.000Z', 0, { status: 'Skipped' })])).lastWeek;
  assert.deepStrictEqual([odd.runs, odd.skipped, odd.gallons, odd.inches, odd.minutesARun], [2, 1, null, null, 20]);
});
t('a bed whose size is not known, or that is out of use now, leaves the inches and the minutes unknown, never counted over the other beds alone', () => {
  const both = { ...ZONES.zc, beds: [...ZONES.zc.beds, ...ZONES.zp.beds] };
  const book = K.soil({ zones: { zc: both }, reports: reports([ran('zc', '2027-05-04T12:00:00.000Z', 60, { zone: both })]).reports }, HB, DAY, { zoneId: 'zc', feel: 'dry', at: at(DAY) });
  const said = change => {
    const w = FW.farmWeek(engOf(book, { beds: plan.beds.map(b => (b.id === ZONES.zp.beds[0] ? { ...b, ...change } : b)) }), DAY);
    return [w.valves[HB][0].lastWeek.gallons, w.valves[HB][0].lastWeek.inches !== null, w.weeks[HB].rows.water[0].call.minutes !== null];
  };
  assert.deepStrictEqual([{}, { w: null }, { l: null }, { active: false }].map(said), [[120, true, true], [120, false, false], [120, false, false], [120, false, false]]);
});
t('one watering said to be skipped by one report and run by another is disputed, whichever was written first: no run is claimed and no inches are given', () => {
  const stamp = '2027-05-04T12:00:00.000Z';
  const skipped = entered => ran('zc', stamp, 0, { id: 'skipped', status: 'Skipped', entered });
  const done = ran('zc', stamp, 60);
  const said = list => ['runs', 'disputed', 'gallons', 'inches', 'first'].map(k => valve(reports(list)).lastWeek[k]);
  for (const entered of ['2027-05-04T11:00:00.000Z', '2027-05-04T15:00:00.000Z']) assert.deepStrictEqual(said([skipped(entered), done]), [null, 1, null, null, null]);
  assert.deepStrictEqual(said([skipped(stamp), done, ran('zc', '2027-05-05T13:00:00.000Z', 60)]), [1, 1, null, null, '09:00']);
});
t('a watering whose time does not read is counted as such, in no sum and not as a run, in each week it may belong to: not one that began after it was written down', () => {
  const untimed = (entered, more) => ({ ...ran('zc', '2027-05-05T12:00:00.000Z', 20, { id: 'untimed', entered }), at: 'noon', ...more });
  const good = ran('zc', '2027-05-04T12:00:00.000Z', 20);
  const said = (...list) => {
    const line = valve(reports(list)).lastWeek;
    return line && ['noTime', 'runs', 'days', 'disputed', 'minutesARun', 'gallons', 'inches'].map(k => line[k]);
  };
  const whole = said(good);
  assert.deepStrictEqual(whole.slice(0, 6), [0, 1, 1, 0, 20, 40]);
  for (const entered of ['2027-05-05T12:30:00.000Z', '2027-05-11T12:00:00.000Z', 'noon']) assert.deepStrictEqual(said(good, untimed(entered)), [1, 1, 1, 0, null, null, null], entered);
  assert.deepStrictEqual(said(good, untimed('2027-05-02T12:00:00.000Z')), whole);
  assert.deepStrictEqual(said(untimed('2027-05-05T12:30:00.000Z')), [1, null, null, 0, null, null, null]);
  assert.strictEqual(said(untimed('2027-05-02T12:00:00.000Z')), null);
  assert.strictEqual(said(untimed('2027-05-02T12:00:00.000Z'), untimed('2027-05-11T12:00:00.000Z', { id: 'again' })), null);
  assert.strictEqual(valve(reports([untimed('2027-05-05T12:30:00.000Z')]), 'zp').lastWeek, null);
});
t('a watering with no time or no note of when it was written down, or a row that is no record, stops no house: the run with no time is counted as such, the others in full', () => {
  const good = [ran('zc', '2027-05-04T12:00:00.000Z', 20), ran('zc', '2027-05-06T12:00:00.000Z', 20)];
  const line = extra => {
    const book = reports(good);
    const w = week({ ...book, reports: { ...book.reports, ...extra } });
    assert.deepStrictEqual(Object.keys(w.weeks), Object.keys(week(book).weeks));
    return ['noTime', 'runs', 'gallons'].map(k => w.valves[HB][0].lastWeek[k]);
  };
  for (const row of [null, 'x', 7, []]) assert.deepStrictEqual(line({ odd: row }), [0, 2, 80], JSON.stringify(row));
  for (const id of ['0', 'zz']) {
    const third = ran('zc', '2027-05-05T12:00:00.000Z', 20, { id });
    for (const none of [undefined, null, '']) {
      assert.deepStrictEqual(line({ [id]: { ...third, entered: none } }), [0, 3, 120], 'entered ' + none);
      assert.deepStrictEqual(line({ [id]: { ...third, at: none } }), [1, 2, null], 'at ' + none);
      assert.deepStrictEqual(line({ [id]: { ...third, at: none, entered: none } }), [1, 2, null], 'both ' + none);
      assert.deepStrictEqual(line({ [id]: { ...third, at: none, controller: 'House B clock', station: 1 } }), [1, 2, null], 'from the clock, at ' + none);
    }
  }
});
t('a watering told twice, once with no note of when it was written down: the other says by when it had run', () => {
  const told = { ...ran('zc', '2027-05-05T12:00:00.000Z', 20, { id: 'a', entered: undefined }), at: undefined };
  for (const none of [undefined, null, '']) {
    const pair = [{ ...told, entered: none }, { ...told, id: 'b', entered: '2027-05-02T12:00:00.000Z' }];
    assert.strictEqual(valve(reports(pair)).lastWeek, null);
  }
});
t('a watering whose first report has no readable time takes the time of another report of it', () => {
  const second = ran('zc', '2027-05-05T13:00:00.000Z', 20, { id: 'second', entered: '2027-05-05T14:00:00.000Z' });
  const first = { ...second, id: 'first', entered: '2027-05-05T13:30:00.000Z', at: 'noon' };
  const line = valve(reports([first, second])).lastWeek;
  assert.deepStrictEqual([line.runs, line.noTime, line.gallons, line.first], [1, 0, 40, '09:00']);
  // the one with no readable time accepted over the other: the one turned down still says when it ran, or at least how early it was written down
  const settled = (...list) => valve({ ...reports(list), accepted: { [second.job]: 'first' }, review: { first: 'same', second: 'same' } }).lastWeek;
  const kept = settled({ ...first, entered: '2027-05-11T12:00:00.000Z' }, second);
  assert.deepStrictEqual([kept.runs, kept.noTime, kept.gallons, kept.first], [1, 0, 40, '09:00']);
  assert.strictEqual(settled({ ...first, entered: '2027-05-11T12:00:00.000Z' }, { ...second, at: 'noon', entered: '2027-05-02T12:00:00.000Z' }), null);
});
t('a watering run missing beds or with non-array beds never stops a house\'s week, leaving inches unknown', () => {
  const haBeds = plan.beds.filter(b => b.gardenId === HA).slice(0, 2).map(b => b.id);
  const haZone = { z1: { id: 'z1', gardenId: HA, name: 'House A valve', beds: haBeds, rate: 2 } };
  const area = haBeds.reduce((sum, id) => sum + W.bedBasis(bare, bare.gardenOf(bare.bedOf(id))).areaOf(id), 0);
  const base = week({ zones: haZone }, '2027-05-17');
  const runOn = (id, more = {}) => ({ id, job: id, kind: 'run', zoneId: 'z1', gardenId: HA, at: '2027-05-12T10:00:00.000Z', entered: '2027-05-12T10:05:00.000Z', status: 'Completed', elapsed: 15, rate: 2, ...more });
  const valid = week({ zones: haZone, reports: { r1: runOn('r1', { beds: haBeds }) } }, '2027-05-17').valves[HA][0].lastWeek;
  assert.deepStrictEqual([valid.runs, valid.minutesARun, valid.gallons, valid.inches], [1, 15, 30, Number(W.inchesOver(30, area).toFixed(2))]);
  for (const extra of [{}, { beds: null }, { beds: 'bad' }]) {
    const w = week({ zones: haZone, reports: { r1: runOn('r1', extra) } }, '2027-05-17');
    assert.deepStrictEqual(Object.keys(w.weeks).sort(), Object.keys(base.weeks).sort());
    assert.deepStrictEqual(Object.keys(w.valves).sort(), F.houseIds(bare).sort());
    const lw = w.valves[HA][0].lastWeek;
    assert.deepStrictEqual([lw.runs, lw.days, lw.minutesARun, lw.gallons, lw.inches, lw.noTime], [1, 1, 15, 30, null, 0], JSON.stringify(extra));
  }
  const mixed = week({ zones: haZone, reports: { r1: runOn('r1', { beds: haBeds }), r2: runOn('r2', { at: '2027-05-13T10:00:00.000Z' }) } }, '2027-05-17');
  assert.deepStrictEqual([mixed.valves[HA][0].lastWeek.runs, mixed.valves[HA][0].lastWeek.gallons, mixed.valves[HA][0].lastWeek.inches], [2, 60, null]);
});
t('a non-conflicting skipped run with an unreadable time is left out of noTime and never blanks the week\'s water; a conflicting one still holds sums', () => {
  const haBeds = plan.beds.filter(b => b.gardenId === HA).slice(0, 2).map(b => b.id);
  const haZone = { z1: { id: 'z1', gardenId: HA, name: 'House A valve', beds: haBeds, rate: 1 } };
  const area = haBeds.reduce((sum, id) => sum + W.bedBasis(bare, bare.gardenOf(bare.bedOf(id))).areaOf(id), 0);
  const wantIn = Number((2 * W.inchesOver(20, area)).toFixed(2));
  const good1 = W.run(haZone.z1, { id: 'g1', at: '2027-05-11T10:00:00.000Z', entered: '2027-05-11T10:05:00.000Z', elapsed: 20, status: 'Completed', source: 'Grower observation' });
  const good2 = W.run(haZone.z1, { id: 'g2', at: '2027-05-12T10:00:00.000Z', entered: '2027-05-12T10:05:00.000Z', elapsed: 20, status: 'Completed', source: 'Grower observation' });
  const badSkip = { ...W.run(haZone.z1, { id: 's1', at: '2027-05-13T10:00:00.000Z', entered: '2027-05-13T10:05:00.000Z', elapsed: 0, status: 'Skipped', source: 'Grower observation' }), at: 'bad' };
  const alone = week({ zones: haZone, reports: { s1: badSkip } }, '2027-05-17');
  assert.strictEqual(alone.valves[HA][0].lastWeek, null);
  for (const entered of ['2027-05-13T10:05:00.000Z', '2027-05-02T10:05:00.000Z', 'bad', undefined]) {
    const lw = week({ zones: haZone, reports: { g1: good1, g2: good2, s1: { ...badSkip, entered } } }, '2027-05-17').valves[HA][0].lastWeek;
    assert.deepStrictEqual([lw.noTime, lw.runs, lw.days, lw.skipped, lw.minutesARun, lw.gallons, lw.inches], [0, 2, 2, 0, 20, 40, wantIn], String(entered));
  }
  const conflict = { ...W.run(haZone.z1, { id: 's2', at: '2027-05-13T10:00:00.000Z', entered: '2027-05-13T10:10:00.000Z', elapsed: 20, status: 'Completed', source: 'Grower observation' }), job: badSkip.job, at: 'bad' };
  const held = week({ zones: haZone, reports: { g1: good1, g2: good2, s1: badSkip, s2: conflict } }, '2027-05-17').valves[HA][0].lastWeek;
  assert.deepStrictEqual([held.noTime, held.runs, held.minutesARun, held.gallons, held.inches], [1, 2, null, null, null]);
  const resolved = week({ zones: haZone, reports: { g1: good1, g2: good2, s1: badSkip, s2: conflict }, accepted: { [badSkip.job]: 's1' }, review: { s1: 'same', s2: 'same' } }, '2027-05-17').valves[HA][0].lastWeek;
  assert.deepStrictEqual([resolved.noTime, resolved.runs, resolved.minutesARun, resolved.gallons, resolved.inches], [0, 2, 20, 40, wantIn]);
});
t('a squeeze keeps its own day where the plants were read on another', () => {
  const plants = (book, day) => here(HB, day).filter(o => o.crop).reduce((b, o) => K.plant(b, HB, day, { plantingId: o.plantingId, newClusters: 2, at: at(day) }), book);
  for (const [felt, read] of [[DAY, MON], [MON, DAY]]) {
    for (const runDay of [null, E.d2s(E.addDays(E.s2d(read), -1)), E.d2s(E.addDays(E.s2d(felt), -1))]) {
      const base = runDay ? reports([ran('zc', `${runDay}T12:00:00.000Z`, 2)]) : { zones: ZONES };
      const w = week(plants(K.soil(base, HB, felt, { zoneId: 'zc', feel: 'soggy', at: at(felt) }), read), SAT);
      const row = w.weeks[HB].rows.water.find(x => x.unitId === 'zc');
      assert.deepStrictEqual([w.weeks[HB].date, row.soil.observed, row.call.why, w.valves[HB][0].restsOn.squeeze], [read, felt, 'too-wet', { date: felt, feel: 'soggy' }], `${felt}/${read} run ${runDay}`);
    }
  }
});
t('a soggy squeeze on the walk proposes a hold on that valve alone; the line and the house card say it alike', () => {
  for (const base of [{ zones: ZONES }, reports([ran('zc', '2027-05-12T12:00:00.000Z', 2)])]) {
    const w = week(K.soil(base, HB, DAY, { zoneId: 'zc', feel: 'soggy', at: at(DAY) }));
    const [zc, zp] = w.valves[HB];
    assert.deepStrictEqual([zc.thisWeek.state, zc.thisWeek.changes[0].what, zc.restsOn.squeeze.feel, zp.thisWeek.state, zp.restsOn.squeeze], ['proposed', 'hold', 'soggy', 'as scheduled', null]);
    assert.ok(F.digest(w.weeks[HB]).changes.some(c => c.what === 'hold' && c.unitId === 'zc'));
    assert.ok(w.weeks[HB].tasks.some(x => x.kind === 'water-hold' && x.zone === 'zc'));
  }
  const haZone = { za: { id: 'za', gardenId: HA, name: 'Tomato valve', beds: [...new Set(here(HA).map(o => o.bedId))], rate: 2 } };
  const haRun = W.run(haZone.za, { id: 'r-ha-12', at: '2027-05-12T12:00:00.000Z', entered: '2027-05-12T12:05:00.000Z', elapsed: 2, rate: 2, status: 'Completed', source: 'Grower observation' });
  const wBed = week(K.soil({ zones: haZone, reports: { 'r-ha-12': haRun } }, HA, DAY, { zoneId: 'za', feel: 'soggy', at: at(DAY) }));
  const rowBed = wBed.weeks[HA].rows.water.find(x => x.unitId === 'za');
  assert.deepStrictEqual([rowBed.soil.observed, rowBed.call.why, rowBed.call.run], [DAY, 'too-wet', false]);
  assert.ok(F.digest(wBed.weeks[HA]).changes.some(c => c.what === 'hold' && c.unitId === 'za'));
});
t('a dry squeeze is said in minutes of that valve, from its own flow over its own beds', () => {
  const w = week(K.soil({ zones: ZONES }, HB, DAY, { zoneId: 'zc', feel: 'dry', at: at(DAY) }));
  const call = w.weeks[HB].rows.water.find(x => x.unitId === 'zc').call;
  const bed = bare.bedOf(ZONES.zc.beds[0]);
  const gallons = call.inches * W.bedBasis(bare, bare.gardenOf(bed)).areaOf(bed.id) * 144 / 231;
  assert.ok(call.run && Math.abs(call.minutes - gallons / 2) <= 2, JSON.stringify(call));
});
t('a valve run after the walk found its soil dry is not asked for the same water again that day', () => {
  const book = (time, minutes = 600) => K.soil(reports([ran('zc', `${DAY}T${time}:00.000Z`, minutes)]), HB, DAY, { zoneId: 'zc', feel: 'dry', at: at(DAY) });
  const call = kept => week(kept).weeks[HB].rows.water.find(x => x.unitId === 'zc').call;
  const asked = call(K.soil({ zones: ZONES }, HB, DAY, { zoneId: 'zc', feel: 'dry', at: at(DAY) }));
  assert.ok(asked.run && asked.minutes > 0);
  assert.deepStrictEqual([call(book('16:00')).run, call(book('11:00')).run], [false, true]);
  assert.ok(call(book('16:00', Math.round(asked.minutes / 3))).minutes < asked.minutes * 0.8, 'a third of it leaves the rest to run');
  // felt at two spots that day, once before the water and once after: the later hand is read, in whichever order the record holds them
  const felt = (...hands) => hands.reduce((b, [spot, time]) => K.soil(b, HB, DAY, { bedId: ZONES.zc.beds[0], spot, feel: 'dry', at: `${DAY}T${time}:00.000Z` }), reports([ran('zc', `${DAY}T16:00:00.000Z`, 600)]));
  const [early, late] = [['door', '13:00'], ['middle', '18:00']];
  assert.deepStrictEqual([felt(early, late), felt(late, early), felt(early)].map(b => call(b).run), [true, true, false]);
});
/** One Dosatron on House B (and on any garden named), as Set-up saves it. */
const FED = (more, ...others) => ({ dosatrons: { i1: { id: 'i1', name: 'House B feed', ratio: 100, tanks: { a: { gallons: 5 } }, ec: null, ph: null, ...more } }, fedBy: Object.fromEntries([HB, ...others].map(id => [`garden:${id}`, 'i1'])) });
t('two valves on one Dosatron each name the other; each carries its own root-zone check in the planner\'s own word', () => {
  const pepper = here(HB).find(o => o.crop === 'pepper').plantingId;
  const book = W.saveFertilityCheck({ zones: ZONES, ...FED({ ec: 2.5 }) }, { id: 'd1', plantingId: pepper, date: '2027-05-11', method: 'drain', ec: 5 }, plan);
  assert.deepStrictEqual([valve(book, 'zc').feed.sharedWith, valve(book, 'zp').feed.sharedWith, valve(book, 'zp').feed.injectors[0].name], [['zp'], ['zc'], 'House B feed']);
  assert.deepStrictEqual([valve(book, 'zp').restsOn.rootZone.map(x => [x.ec, x.status]), valve(book, 'zc').restsOn.rootZone], [[[5, 'Above target']], []]);
});

t('a valve says the ratio of the Dosatron its beds are on; a bed on plain water, or on nothing said, has none', () => {
  const peppers = ZONES.zp.beds;
  const split = { zones: ZONES, ...FED() };
  split.fedBy = { ...split.fedBy, ...Object.fromEntries(peppers.map(id => [`bed:${id}`, ''])) };
  assert.deepStrictEqual([valve(split, 'zc').feed.ratio, valve(split, 'zp').feed.ratio, valve(split, 'zp').feed.injectors, valve({ zones: ZONES }, 'zc').feed.ratio], [100, null, [], null]);
});
t('a valve whose beds are on two Dosatrons names both and is given the scale of neither', () => {
  const book = { zones: { zb: { ...ZONES.zc, id: 'zb', beds: [...ZONES.zc.beds, ...ZONES.zp.beds] } }, ...FED() };
  book.dosatrons.i2 = { ...book.dosatrons.i1, id: 'i2', name: 'Peppers', ratio: 200 };
  book.fedBy = { ...book.fedBy, ...Object.fromEntries(ZONES.zp.beds.map(id => [`bed:${id}`, 'i2'])) };
  assert.deepStrictEqual([valve(book, 'zb').feed.injectors.map(x => x.name).sort(), valve(book, 'zb').feed.ratio], [['House B feed', 'Peppers'], null]);
});
t('a house\'s feeds are its Dosatrons, each with the crops on its own beds and its feed as measured; no dial is offered for one', () => {
  const peppers = ZONES.zp.beds, book = { zones: ZONES, ...FED({ ec: 2.5 }) };
  book.dosatrons.i2 = { ...book.dosatrons.i1, id: 'i2', name: 'Peppers', ec: null };
  book.fedBy = { ...book.fedBy, ...Object.fromEntries(peppers.map(id => [`bed:${id}`, 'i2'])) };
  const feeds = F.units(engOf(book), HB, DAY).feeds;
  assert.deepStrictEqual(feeds.map(f => [f.name, f.strength, f.ratio, f.occupants.every(o => peppers.includes(o.bedId))]).sort(), [['House B feed', 2.5, null, false], ['Peppers', null, null, true]]);
  assert.ok(F.units(engOf({ zones: ZONES }), HB, DAY).feeds.every(f => f.unknown));
});
t('where a house has a tape chosen, a valve\'s water goes to its planted beds alone, and its inches are over those', () => {
  const pepper = here(HB).find(o => o.crop === 'pepper');
  const both = { id: 'zb', gardenId: HB, name: 'Both', beds: [...ZONES.zc.beds, ...ZONES.zp.beds] };
  const plantings = plan.plantings.map(p => (p.id === pepper.plantingId ? { ...p, tapeLines: 2, tapeLinesAt: at(MON) } : p));
  const OUT = '2027-07-10';   // the cucumbers are out and the next are not in
  const book = K.soil({ zones: { zb: both }, setups: { [HB]: { tape: W.BUILT_IN.tapes[0].id } } }, HB, OUT, { zoneId: 'zb', feel: 'dry', at: at(OUT) });
  const eng = engOf(book, { plantings });
  const flow = W.zoneRateOn(book, eng, both, E.s2d(OUT));
  assert.deepStrictEqual(flow.beds, [pepper.bedId]);
  const call = FW.farmWeek(eng, OUT).weeks[HB].rows.water[0].call;
  const gallons = call.inches * W.bedBasis(eng, eng.gardenOf(eng.bedOf(pepper.bedId))).areaOf(pepper.bedId) * 144 / 231;
  assert.ok(Math.abs(call.minutes - gallons / flow.gpm) <= 2, JSON.stringify({ call, flow }));
});

// ── what is said where the plan does not know ──
t('a house of crops the model does not steer is given no week, never "empty", and keeps its valves\' lines; a house with nothing in it is on frost guard', () => {
  const w = week({});
  const full = F.houseIds(bare).filter(id => here(id).length && !here(id).some(o => o.crop));
  assert.ok(full.length, 'the farm has a house of other crops');
  for (const id of full) assert.deepStrictEqual([w.weeks[id], w.notKnown[id]], [undefined, ['steered-crop']]);
  const zone = { id: 'zg', gardenId: full[0], name: 'Greens valve', beds: [here(full[0])[0].bedId], rate: 2 };
  const run = ran('zc', '2027-05-04T12:00:00.000Z', 20, { id: 'g', zone });
  const own = week({ zones: { ...ZONES, zg: zone }, reports: { g: { ...run, zoneId: 'zg' } }, ...FED({}, full[0]) });
  const [line] = own.valves[full[0]];
  assert.deepStrictEqual([line.thisWeek.state, line.lastWeek.runs, line.lastWeek.gallons, line.feed.sharedWith, own.weeks[full[0]]], ['as scheduled', 1, 40, ['zc', 'zp'], undefined]);
  assert.strictEqual(week({}, '2027-01-05').weeks[HA].mode, 'guard');
});
t('a forecast is used where it is given and named as not known where it is not', () => {
  const bright = week({}, DAY, { forecast: { sun: 1 } });
  assert.deepStrictEqual([bright.weeks[HB].rows.climate.sun, bright.notKnown[HB].includes('forecast'), week({}).notKnown[HB].includes('forecast')], [1, false, true]);
});
t('the air targets Houses read back this week are what a change is measured from; older ones are not known', () => {
  const read = (day, value) => A.readBack(A.readBack({}, HA, day, 'night', { value, at: at(day) }), HA, day, 'day', { value: value + 12, at: at(day) });
  assert.deepStrictEqual(week(read('2027-05-12', 62)).current[HA], { night: 62, day: 74 });
  const old = week(read('2027-05-04', 62));
  assert.deepStrictEqual([old.current[HA], old.notKnown[HA].includes('held-now')], [{}, true]);
});
t('dayHeat read back from Houses within the week flows through current into digest changes', () => {
  const day = '2027-05-17';
  const readAll = (book, d, vals, time = '13:00') => Object.entries(vals).reduce((b, [k, value]) => A.readBack(b, HA, d, k, { value, at: at(d, time) }), book);
  const full = week(readAll({}, day, { night: 64, dayHeat: 62, day: 75 }), day, { forecast: { sun: 0.1 } });
  assert.deepStrictEqual(full.current[HA], { night: 64, dayHeat: 62, day: 75 });
  assert.strictEqual(full.notKnown[HA].includes('held-now'), false);
  const climate = F.digest(full.weeks[HA], full.current[HA]).changes
    .filter(c => c.module === 'climate')
    .map(c => [c.what, c.from, c.to]);
  assert.deepStrictEqual(climate, [
    ['night', 64, 62.7],
    ['day', 75, 70.5],
    ['dayHeat', 62, 66.4]
  ]);
  // Latest dayHeat within SAME_WEEK wins across a week boundary; stale (7 days old) or future dayHeat is ignored
  const acrossWeeks = readAll(readAll({}, '2027-05-16', { dayHeat: 60 }, '15:00'), day, { night: 64, dayHeat: 62, day: 75 }, '13:00');
  assert.strictEqual(week(acrossWeeks, day).current[HA].dayHeat, 62);
  const sundayOnly = readAll(readAll({}, '2027-05-16', { dayHeat: 61 }, '15:00'), day, { night: 64, day: 75 }, '13:00');
  assert.deepStrictEqual(week(sundayOnly, day).current[HA], { night: 64, dayHeat: 61, day: 75 });
  const stale = readAll(readAll({}, '2027-05-10', { dayHeat: 60 }), day, { night: 64, day: 75 });
  assert.deepStrictEqual(week(stale, day).current[HA], { night: 64, day: 75 });
  const future = readAll(readAll({}, day, { night: 64, day: 75 }), '2027-05-18', { dayHeat: 60 });
  assert.deepStrictEqual(week(future, day).current[HA], { night: 64, day: 75 });
  // Out-of-order timestamp in an earlier week record does not get overwritten by an older timestamp in a later week
  const backdated = A.readBack(A.readBack({}, HA, '2027-05-16', 'dayHeat', { value: 65, at: at(day, '15:00') }), HA, day, 'dayHeat', { value: 61, at: at(day, '13:00') });
  assert.strictEqual(week(backdated, day).current[HA].dayHeat, 65);
  // Existing plans with only night/day keep held-now clean; dayHeat alone still flags held-now; matching target proposes no change
  const nightDayOnly = week(readAll({}, day, { night: 64, day: 75 }), day, { forecast: { sun: 0.1 } });
  assert.strictEqual(nightDayOnly.notKnown[HA].includes('held-now'), false);
  assert.deepStrictEqual(F.digest(nightDayOnly.weeks[HA], nightDayOnly.current[HA]).changes.filter(c => c.what === 'dayHeat'), []);
  const heatOnly = week(readAll({}, day, { dayHeat: 62 }), day, { forecast: { sun: 0.1 } });
  assert.deepStrictEqual([heatOnly.current[HA], heatOnly.notKnown[HA].includes('held-now')], [{ dayHeat: 62 }, true]);
  const onTarget = week(readAll({}, day, { night: 62.7, dayHeat: 66.4, day: 70.5 }), day, { forecast: { sun: 0.1 } });
  assert.deepStrictEqual(F.digest(onTarget.weeks[HA], onTarget.current[HA]).changes.filter(c => c.module === 'climate'), []);
  // A house whose crops have no dayHeat target (House B peppers/cucumbers) never proposes a dayHeat change even if one was read back
  const hbRead = A.readBack(A.readBack(A.readBack({}, HB, day, 'night', { value: 64, at: at(day) }), HB, day, 'dayHeat', { value: 62, at: at(day) }), HB, day, 'day', { value: 75, at: at(day) });
  const hbWeek = week(hbRead, day, { forecast: { sun: 0.1 } });
  assert.strictEqual(hbWeek.current[HB].dayHeat, 62);
  assert.deepStrictEqual(F.digest(hbWeek.weeks[HB], hbWeek.current[HB]).changes.filter(c => c.what === 'dayHeat'), []);
});
t('what it gives is what the map, Tasks and Loose ends read; nothing in the plan is changed by asking', () => {
  const book = K.problem(walked({}, MON, 7.5), HA, MON, { code: 'leafMold', plantingId: tomatoes[2].plantingId, at: at(MON) });
  const eng = engOf(book);
  const was = JSON.stringify(eng.plan);
  const signals = F.sectionSignals(eng, MON, FW.farmWeek(eng, MON));
  assert.deepStrictEqual([signals.map.find(m => m.gardenId === HA).status, signals.tasks.walk.houses >= 3, signals.timeline.walks, signals.seeds.map(s => s.varietyId)], ['act', true, [MON], [tomatoes[2].varietyId]]);
  assert.strictEqual(JSON.stringify(eng.plan), was);
});
t('one record that does not read stops no house: a plan kept without its state, a watering at no readable time', () => {
  const book = { ...reports([ran('zc', '2027-05-04T12:00:00.000Z', 20), { ...ran('zc', '2027-05-05T12:00:00.000Z', 20), at: 'noon' }]), weeks: { [`${HA}|2027-W18`]: { gardenId: HA, week: '2027-W18', intent: { mode: 'lean', lean: -1 } } } };
  const w = week(book);
  assert.deepStrictEqual([w.weeks[HA].move.kind, w.valves[HB][0].lastWeek.runs], ['none', 1]);
});
t('a row of a walk that is no reading is passed over, wherever it stands: every house keeps its week, and it takes no reading\'s place', () => {
  const bed = tomatoes[2].bedId;
  const good = K.job(K.problem(K.soil(walked(walked({}, LAST, 8), MON, 8), HA, MON, { bedId: bed, feel: 'soggy', at: at(MON) }), HA, MON, { code: 'edema', at: at(MON) }), HA, LAST, { id: 'suckers', crop: 'tomato', reply: 'not', at: at(LAST) });
  const want = week(good);
  for (const [part, id] of [['plants', tomatoes[2].plantingId + '|1'], ['soil', 'bed:' + bed], ['problems', 'edema|house'], ['jobs', 'suckers:tomato']]) {
    for (const row of [null, 'x', 7, []]) {
      const walks = { ...good.walks };
      for (const day of [LAST, MON, WED]) {
        const key = `${HA}|${day}`;
        const walk = walks[key] || { gardenId: HA, date: day };
        walks[key] = { ...walk, [part]: day === WED ? { [id]: row } : { ...walk[part], broken: row } };
      }
      const got = week({ ...good, walks });
      assert.deepStrictEqual([got.weeks, got.valves, got.notKnown], [want.weeks, want.valves, want.notKnown], `${part}: ${JSON.stringify(row)}`);
    }
  }
});
t('a walk on a day that is no day is passed over: every house keeps its week, its past walks and its step times', () => {
  const good = K.step(walked(walked({}, LAST, 8), MON, 8), HA, MON, 'look', { seconds: 60, at: at(MON) });
  const want = week(good, SAT);
  assert.deepStrictEqual([want.walks.length, want.stepHistory.length], [2, 1]);
  for (const date of ['', '0000', '2027-02-30', '2026-13-01', '2027-04-xx', null, undefined]) {
    const odd = { ...good.walks[`${HA}|${MON}`], date };
    assert.deepStrictEqual(week({ ...good, walks: { ...good.walks, odd } }, SAT), want, String(date));
  }
});
t('a plan kept later in the week is not in the season\'s lines as asked on Monday', () => {
  const book = kept(walked({}, DAY, 8), DAY);
  assert.deepStrictEqual([MON, DAY].map(day => !!week(book, day).season[HA][0].intent), [false, true]);
});
t('a day that does not read is refused', () => assert.throws(() => week({}, '2027-02-30')));

t('a midweek wilt and low meter overrule the account on that bed for one day only, without moving the plant walk', () => {
  const bedId = tomatoes[2].bedId;
  const zones = { east: { id: 'east', gardenId: HA, name: 'East', beds: [bedId], rate: 2 } };
  const meter = { zoneId: 'east', bedId, band: 'Getting dry' };
  let b = walked({ zones }, MON, 11);
  b = K.turgor(b, HA, DAY, { crop: 'tomato', answer: 'limp', meter, at: at(DAY) });
  const water = day => houseA(b, day).rows.water[0];
  assert.ok(!water(MON).turgor && !water(SAT).call);
  assert.ok(water(DAY).call.run && water(DAY).call.oneOff);
  assert.equal(week(b, DAY).valves[HA][0].restsOn.turgor[0].meter.bedId, bedId);
  assert.equal(houseA(b, DAY).date, MON);
  assert.ok(!water('2027-05-17').turgor);
  b = K.turgor(b, HA, SAT, { crop: 'tomato', answer: 'firm', meter, at: at(SAT) });
  assert.equal(water(SAT).turgor[0].reading, null);
});
t('multi-bed valves carry valveConsensus on valveLine and size with unset or differing lines without raising a To do; single-bed valves stay on inPerHour (#799)', () => {
  const haBeds = [...new Set(tomatoes.map(o => o.bedId))].slice(0, 2);
  const p0 = tomatoes.find(o => o.bedId === haBeds[0]).plantingId;
  const p1 = tomatoes.find(o => o.bedId === haBeds[1]).plantingId;
  const tapeId = W.BUILT_IN.tapes[0].id;
  const single = week({ zones: ZONES }, DAY).valves[HB].find(v => v.zoneId === 'zc');
  assert.strictEqual(single.consensus, null);
  const zone = { id: 'za-multi', gardenId: HA, name: 'House A shared', beds: haBeds, maxMinutes: 60 };
  const withOneSet = plan.plantings.map(p => (p.id === p0 ? { ...p, tapeLines: 3, tapeLinesAt: at(MON) } : p));
  const bookUnset = K.soil({ zones: { 'za-multi': zone }, setups: { [HA]: { tape: tapeId } } }, HA, DAY, { zoneId: 'za-multi', feel: 'dry', at: at(DAY) });
  const wUnset = FW.farmWeek(engOf(bookUnset, { plantings: withOneSet }), DAY);
  const vUnset = wUnset.valves[HA].find(v => v.zoneId === 'za-multi');
  assert.ok(vUnset.consensus && Number.isFinite(vUnset.consensus.minutes));
  assert.strictEqual(vUnset.consensus.beds.find(b => b.bedId === haBeds[0]).assumed, false);
  assert.strictEqual(vUnset.consensus.beds.find(b => b.bedId === haBeds[1]).assumed, true);
  assert.ok(Number.isFinite(wUnset.weeks[HA].rows.water[0].call.minutes));
  const withDiffLines = plan.plantings.map(p => (p.id === p0 ? { ...p, tapeLines: 4, tapeLinesAt: at(MON) } : p.id === p1 ? { ...p, tapeLines: 2, tapeLinesAt: at(MON) } : p));
  const wDiff = FW.farmWeek(engOf(bookUnset, { plantings: withDiffLines }), DAY);
  const vDiff = wDiff.valves[HA].find(v => v.zoneId === 'za-multi');
  assert.ok(vDiff.consensus.spread > 1.25);
  assert.strictEqual(vDiff.consensus.inTune, false);
  assert.strictEqual(vDiff.consensus.lead.bedId, haBeds[1]);
  assert.strictEqual(wDiff.weeks[HA].tasks.some(x => /re-?line|out of tune|spread/i.test(x.text || '')), false);
  const diffMin = wDiff.weeks[HA].rows.water[0].call.minutes;
  const bothFour = plan.plantings.map(p => (p.id === p0 || p.id === p1 ? { ...p, tapeLines: 4, tapeLinesAt: at(MON) } : p));
  const fourMin = FW.farmWeek(engOf(bookUnset, { plantings: bothFour }), DAY).weeks[HA].rows.water[0].call.minutes;
  assert.ok(diffMin > fourMin * 1.5, JSON.stringify({ diffMin, fourMin }));
});
t('the walk\'s account of the soil takes a full grown pepper on a string for a tall plant, as the week\'s minutes do (#1428)', () => {
  const pepper = here(HB).find(o => o.crop === 'pepper'), SEP = '2027-09-13';
  const run = { id: 'r1', job: 'r1', kind: 'run', zoneId: 'zp', gardenId: HB, beds: [pepper.bedId], at: at('2027-09-07'), entered: at('2027-09-07'), status: 'Skipped', elapsed: 0, rate: 2, source: 'Grower observation' };
  const uses = et0In => ({ forecast: { days: Array.from({ length: 8 }, (_, i) => ({ date: E.d2s(E.addDays(E.s2d('2027-09-06'), i)), et0In })) } });
  const drop = (type, et0In = 0.15) => {
    const plantings = plan.plantings.map(p => (p.bedId === pepper.bedId ? { ...p, out: '2027-12-31', lrfTrellis: { v: 1, type } } : p));
    const w = FW.farmWeek(engOf({ zones: { zp: { ...ZONES.zp, beds: [pepper.bedId] } }, reports: { r1: run } }, { plantings }), SEP, uses(et0In));
    return w.weeks[HB].rows.water.find(r => r.unitId === 'zp').soil.drIn;
  };
  const before = drop('none', 0), used = type => drop(type) - before;
  const ratio = used('vertical') / used('none');
  assert.ok(Math.abs(ratio - F.KC.pepper.trellisedMid / F.KC.pepper.mid) < 0.015, `${used('vertical')} in against ${used('none')} in`);
});
t('the walk\'s account of the soil takes House A for full grown in July, as the week\'s minutes do (#1567)', () => {
  const tomato = here(HA).find(o => o.crop === 'tomato'), JUL12 = '2027-07-12', LAST_RUN = '2027-07-06';
  const run = { id: 'r1', job: 'r1', kind: 'run', zoneId: 'za', gardenId: HA, beds: [tomato.bedId], at: at(LAST_RUN), entered: at(LAST_RUN), status: 'Skipped', elapsed: 0, rate: 2, source: 'Grower observation' };
  const plantings = plan.plantings.map(p => (p.bedId === tomato.bedId ? { ...p, date: '2027-03-29', out: '2027-12-31' } : p));
  const days = Array.from({ length: 8 }, (_, i) => ({ date: E.d2s(E.addDays(E.s2d('2027-07-05'), i)), et0In: 0.15 }));
  const zones = { za: { id: 'za', gardenId: HA, name: 'Tomato valve', beds: [tomato.bedId], rate: 2 } };
  const { soil } = FW.farmWeek(engOf({ zones, reports: { r1: run } }, { plantings }), JUL12, { forecast: { days } }).weeks[HA].rows.water.find(r => r.unitId === 'za');
  // The account starts half way to the refill point and takes off the six days since the last run.
  const aDay = (soil.drIn - soil.tawIn * soil.p / 2) / 6;
  assert.ok(Math.abs(aDay - 0.18) < 0.003, `${aDay} in a day`);
});
t('the outlook moves the air only for a climate move, holds the next walk and never offers a send', () => {
  const book = walked(kept(walked({}, LAST, 7.5), LAST), DAY, 7.5);
  const eng = engOf(book);
  const rows = FW.climateOutlook(eng, HA, DAY, [{ date: DAY, sun: 0 }, { date: SAT, sun: 1 }]);
  assert.strictEqual(houseA(book).move.first.lever, 'hand');
  assert.strictEqual(rows[0].move, null);
  const first = FW.climateOutlook(engOf(walked({}, DAY, 7.5)), HA, DAY, [{ date: DAY, sun: 1 }]);
  assert.deepStrictEqual([first[0].move, first[0].dayF], ['close', 72]);
  assert.strictEqual(rows[1].status, 'missing-light');
  assert.ok(rows[0].nightF >= rows[0].floor && rows[2].dayF <= rows[2].ceiling);
  assert.ok(rows[0].nightF <= rows[2].nightF && rows[0].dayF <= rows[2].dayF);
  assert.ok(rows.length === 7 && rows.every(r => r.canSend === false));
  assert.strictEqual(rows[4].status, 'next-walk');
});
t('observed mornings take precedence over a profile, and a broken morning stays missing', () => {
  const zero = Date.parse(DAY+'T04:00Z'), sunrise = zero+375*60000;
  const samples = Array.from({length:720},(_,i)=>({createdAt:zero+i*120000,ct1:64,stage:i<120?'NITE':i<180?'DIF':'DAY',h1:1}));
  const reference = [{source:'tomato-day-v1',metrics:{dawnHr:3}}];
  const past = log => F.archiveClimate({house:'a',date:DAY,samples:log,sunrise,reference},zero+86400000).past;
  const get = rows => F.climateReadings({house:'a',window:'past',basis:'farm test',rows,
    profiles:[{house:'a',date:DAY,sunrise_h:6,heat1_pct:Array(24).fill(100)}]}).find(r=>r.id==='dawn');
  const result = get([past(samples)]);
  assert.strictEqual(result.figure.value,2.25);
  assert.strictEqual(result.chart.beforeLastHour,1.25);
  assert.strictEqual(get([past(samples.filter((_,i)=>i!==145))]).figure.value,null);
  assert.strictEqual(get([past([])]).figure.value,3);
  assert.strictEqual(get([past(samples),{house:'a',date:SAT,dawnHr:3}]).figure.value,null);
});
t('the house reading keeps counts apart from missing evidence and refuses indoor humidity forecasts', () => {
  const rows = [MON, DAY, SAT].map((date, i) => ({ date, house: 'a', mj: 3, mean: 67.4 + i, lmrun: 4, gmwet: 7, gt90: 1, lowF: 50, dewF: 48 }));
  const read = (window, more = {}) => Object.fromEntries(F.climateReadings({ house: 'a', tomato: true, basis: 'test farm', rows, window, ...more }).map(r => [r.id, r]));
  const past = read('past');
  assert.strictEqual(Object.keys(past).length, 9);
  assert.ok(!past.leaf, 'leaf mold has one line, counted by the night (js/diseaserisk.js)');
  assert.ok(Object.values(past).every(r => r.basis && r.chart.high > r.chart.low && r.figure.unit));
  assert.deepStrictEqual([past.light.figure.value, past.grey.figure.value, past.stress.figure.value], [2, 0, 3]);
  assert.strictEqual(past.gas.figure.value, null);
  const next = read('forecast');
  assert.strictEqual(next.grey.figure.value, 2);
  assert.ok(next.grey.basis.includes('outside') || next.grey.basis.includes('inside'));
  assert.strictEqual(next.night.figure.value, null);
  assert.strictEqual(next.gas.action, null);
  const asOf = Date.parse(at(DAY));
  const samples = Array.from({ length: 180 }, (_, i) => ({ createdAt: asOf - (180 - i) * 120000, ct1: 70, hum: 96, h1: 0 }));
  const { past: partial, now } = F.archiveClimate({ house: 'a', date: DAY, samples }, asOf);
  assert.strictEqual(partial, null);
  assert.ok(read('now', { rows: [now], asOf }).grey.action);
  assert.strictEqual(read('now', { rows: [now], asOf: asOf + 3600000 }).grey.action, null);
});
t('the outlook gives hours only on days it calls better than yesterday, and states its error for the nearest and the farthest', () => {
  const day = i => new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10);
  const log = Array.from({ length: 70 }, (_, i) => ({ house: 'a', date: day(i), sp: 60, omean: 60 - (i * 3) % 10, h1h: ((i * 3) % 10) / 2 }));
  const heat = require('../js/climate.js').climateModel(log, 'a', 'heat', day(70));
  const gas = (n, model = heat) => F.climateReadings({ house: 'a', window: 'forecast', basis: 'test farm', models: { heat: model },
    rows: Array.from({ length: n }, (_, i) => ({ house: 'a', date: day(70 + i), sp: 60, omean: 56 })) }).find(r => r.id === 'gas');
  assert.deepStrictEqual([gas(7).figure.value, gas(7).chart.points.length], [14, 7]);
  assert.ok(/at 1 day ahead .* at 7 days ahead/.test(gas(7).skill));
  const short = gas(7, { ...heat, ahead: heat.ahead.map(a => ({ ...a, beats: a.days < 5 })) });
  assert.deepStrictEqual([short.figure.value, short.chart.points.length], [null, 4]);
  assert.strictEqual(gas(7, { ...heat, usable: false }).skill, 'not forecast');
});
t('a day hotter outside than any tested gives a floor and the shade press, never a blank', () => {
  const day = i => new Date(Date.UTC(2026, 3, 6 + i)).toISOString().slice(0, 10);
  const log = Array.from({ length: 70 }, (_, i) => ({ house: 'a', date: day(i), omax: 60 + (i * 3) % 10, max: 80 + ((i * 3) % 10) / 2 }));
  const high = require('../js/climate.js').climateModel(log, 'a', 'high', day(70));
  const read = (tops, model = high) => F.climateReadings({ house: 'a', window: 'forecast', basis: 'test farm', models: { high: model },
    rows: tops.map((omax, i) => ({ house: 'a', date: day(70 + i), omax })) }).find(r => r.id === 'stress');
  const heatwave = read([66, 92, 94]);
  assert.deepStrictEqual([heatwave.figure.value, heatwave.chart.atLeast], [84.5, [day(71), day(72)]]);
  assert.ok(/at least 84.5/.test(heatwave.says));
  assert.deepStrictEqual([read([66, 64]).figure.value, read([66, 64]).chart.atLeast], [83, []]);
  assert.strictEqual(read([null]).figure.value, null);
  // The glass house loses to yesterday at one day ahead: that day is left out, and the hot days after it still speak.
  const lost = { ...high, last: { ...high.last, y: high.last.y + 6 }, ahead: high.ahead.map(a => ({ ...a, beats: a.days > 1 })) };
  const partial = read([66, 92, 94], lost);
  assert.deepStrictEqual([partial.figure.value, partial.chart.points.length, partial.action], [90.5, 2, 'Check shade and doors by 9 am.']);
  assert.ok(/at least 90.5 .* 1 of 3 days cannot be called/.test(partial.says));
  // Now the hot day is the one that cannot be called: the mild days after it are no all-clear.
  const cool = { ...lost, last: { ...high.last, y: 80 } };
  const hidden = read([96, 62, 60], cool), only = read([96], cool), mild = read([70, 62, 60], cool);
  assert.ok(hidden.figure.value < 85 && /1 of 3 days cannot be called, 1 of them 85 °F or more outside/.test(hidden.says));
  assert.deepStrictEqual([hidden.action, hidden.decision, only.action, only.figure.value], Array(3).fill('Check shade and doors by 9 am.').concat(null));
  assert.deepStrictEqual([mild.action, mild.decision, mild.chart.uncalled], [null, 'Check the evidence', [day(70)]]);
  assert.strictEqual(read([66, 62, 60]).decision, 'No change needed');
  // A day ahead that was never scored says nothing of its error, and stops nothing.
  const thin = { ...high, ahead: high.ahead.map(a => (a.days === 1 ? { ...a, n: 0, mae: null, persistence: null, beats: false } : a)) };
  assert.ok(/at 2 days ahead/.test(read([66, 62, 60], thin).skill));
});
t('a short summary cannot replace a full sample day or fill absent humidity and heat channels', () => {
  const start = Date.parse(DAY + 'T04:00:00Z');
  const samples = Array.from({ length: 720 }, (_, i) => ({ createdAt: start + i * 120000, ct1: i === 1 ? 91 : 64, h1: i < 180 ? 1 : 0 }));
  const reference = [{ source: 'headgrower-day-v1', metrics: { n: 10, h1h: 1, max: 74, lmrun: 3 } },
    { source: 'headgrower-hya-daily-v1', metrics: { omax: 65 } }];
  const day = log => F.archiveClimate({ house: 'a', date: DAY, samples: log, reference }, start + 86400000).past;
  const full = day(samples);
  assert.deepStrictEqual([full.h1h, full.max, full.omax, full.lmrun], [6, 91, 65, null]);
  assert.strictEqual(day(samples.map(r => ({ ...r, h1: undefined }))).h1h, null);
});
t('a routine cannot shut a real door or replace a later hand check, and inference never chooses an end', () => {
  const at = Date.parse('2027-05-13T13:00Z');
  const context = (changes, more = {}) => F.doorContext({ house: 'a', at, changes, ...more });
  const schedule = ['north', 'south'].map(end => ({ house: 'a', end, open: true, source: 'schedule', at: at - 3600000 }));
  const report = { ...schedule[0], source: 'manual', at: at - 600000 };
  assert.strictEqual(context(schedule, { lowF: 40 }).marked, 2);
  const unsafe = context([...schedule, report], { lowF: 39 });
  assert.ok(unsafe.action && unsafe.marked === 1 && unsafe.states[0].open && !unsafe.canSend);
  assert.ok(context(schedule, { windWarning: true }).action);
  const swing = { house: 'a', from: at - 540000, at: at - 60000, open: true };
  const score = { house: 'a', qualified: true, until: at - 720000 };
  assert.strictEqual(context([], { swing }).open, null);
  assert.strictEqual(context([], { swing, score: { ...score, until: at } }).open, null);
  const seen = context([], { swing, score });
  assert.ok(seen.question && seen.open && seen.marked === 0 && seen.states.every(s => s.open === null));
  const answered = context([{ ...report, open: false, at }], { swing, score });
  assert.ok(!answered.question && !answered.counted);
});

t('sizeWeek (#800 June 28, 2027 examples): Glass East, Front Field South, House B peppers (bags in runs a day), and House A full size steer week match farming-unit figures', () => {
  const dates = ['2027-06-28', '2027-06-29', '2027-06-30', '2027-07-01', '2027-07-02', '2027-07-03', '2027-07-04'];
  const skyMon = [1, 1, 1, 1.2, 0.7, 1, 1];
  const rainMon = [0, 0, 0, 0.35, 0, 0, 0];
  const daysFor = (et, sky, rain) => dates.map((date, i) => ({ date, etcIn: et * sky[i], rainIn: rain[i] }));

  // 1. Glass East starts Monday at 100%: 1.035 in use - 0.23 in gap - 0.35 in rain = 0.455 in at 0.40 in/hr -> 9.75 raw -> 10 min/day, ending Ideal (78.2%)
  const glassEast = { id: 'o2', kind: 'out', tawIn: 1.0, refill: 50, inPerHour: 0.40, maxMinutes: 45 };
  const rGE = FW.sizeWeek({ date: '2027-06-28', startLevel: 100, lastMinutesADay: 30, forecastDays: daysFor(0.15, skyMon, rainMon) }, glassEast);
  assert.strictEqual(rGE.minutesADay, 10);
  assert.strictEqual(rGE.minutesARun, 10);
  assert.strictEqual(rGE.runsADay, 1);
  assert.strictEqual(rGE.raw, 9.75);
  assert.strictEqual(rGE.max, 45);
  assert.strictEqual(rGE.maxSet, true);
  assert.strictEqual(rGE.capped, false);
  assert.strictEqual(rGE.wanted, null);
  assert.strictEqual(rGE.steerWeek, false);
  assert.deepStrictEqual(rGE.needIn, { use: 1.035, gap: -0.23, rain: 0.35 });
  assert.deepStrictEqual(rGE.endsSunday, { level: 78.2, state: 'Ideal' });
  assert.ok(rGE.minutesADay < 30, 'zone at top on Monday gets fewer minutes than last week');

  // 2. Front Field South starts under refill (43.1%): 28 -> 37 min/day, ends Ideal (78.9%), and dips first when Monday is hot before climbing to Ideal
  const ffSouth = { id: 'o1', kind: 'out', tawIn: 1.2, refill: 50, inPerHour: 0.45, maxMinutes: 60 };
  const rFFS = FW.sizeWeek({ date: '2027-06-28', startLevel: 43.1, lastMinutesADay: 28, forecastDays: daysFor(0.27, skyMon, rainMon) }, ffSouth);
  assert.strictEqual(rFFS.minutesADay, 37);
  assert.strictEqual(rFFS.minutesARun, 37);
  assert.strictEqual(rFFS.runsADay, 1);
  assert.strictEqual(rFFS.capped, false);
  assert.deepStrictEqual(rFFS.endsSunday, { level: 78.9, state: 'Ideal' });
  const hotMonDays = daysFor(0.27, [1.2, 1, 1, 1, 0.7, 1, 1], rainMon);
  const rDip = FW.sizeWeek({ date: '2027-06-28', startLevel: 43.1, lastMinutesADay: 28, forecastDays: hotMonDays }, ffSouth);
  const dipSim = F.soilWaterForward(
    { ...ffSouth, startLevel: 43.1 },
    hotMonDays.map(d => ({ ...d, minutes: rDip.minutesADay }))
  );
  assert.ok(dipSim.daily[0].level < 43.1, 'dips below starting level on a hot Monday first');
  assert.strictEqual(rDip.endsSunday.state, 'Ideal');

  // 3. House B peppers (bags, 3 min a run): sizes in whole runs a day -> 3 min x 9 runs (27 min/day), ending Ideal (83.3%) vs 10 runs (98.0% Too wet)
  const hbPep = { id: 'b2', kind: 'bags', tawIn: 1.0, refill: 55, inPerHour: 0.42, minutesARun: 3, runsADay: 10, maxMinutes: 6 };
  const rPep = FW.sizeWeek({ date: '2027-06-28', startLevel: 89, forecastDays: daysFor(0.20, skyMon, rainMon) }, hbPep);
  assert.strictEqual(rPep.minutesARun, 3);
  assert.strictEqual(rPep.runsADay, 9);
  assert.strictEqual(rPep.minutesADay, 27);
  assert.strictEqual(rPep.max, 30);
  assert.strictEqual(rPep.maxSet, true);
  assert.strictEqual(rPep.capped, false);
  assert.strictEqual(rPep.needIn.rain, 0);
  assert.deepStrictEqual(rPep.endsSunday, { level: 83.3, state: 'Ideal' });
  const sim10 = F.soilWaterForward({ ...hbPep, startLevel: 89 }, daysFor(0.20, skyMon, rainMon).map(d => ({ ...d, minutes: 30 })));
  assert.deepStrictEqual({ level: sim10.level, state: sim10.state }, { level: 98, state: 'Too wet' });

  // 4. House A full size keeps steer plan (14 min x 3 runs, 42 min/day, Thu off) this week; next week (no steer) IS sized
  const haFull = { id: 'a1', kind: 'house', tawIn: 1.5, refill: 60, inPerHour: 0.262, minutesARun: 14, runsADay: 3, maxMinutes: 30 };
  const steer = { active: true, week: '2027-W26', skipDays: ['2027-07-01'] };
  const rSteer = FW.sizeWeek({ date: '2027-06-28', startLevel: 80.4, forecastDays: daysFor(0.19, skyMon, rainMon), steer }, haFull);
  assert.strictEqual(rSteer.steerWeek, true);
  assert.strictEqual(rSteer.minutesARun, 14);
  assert.strictEqual(rSteer.runsADay, 3);
  assert.strictEqual(rSteer.minutesADay, 42);
  assert.deepStrictEqual(rSteer.skipDays, ['2027-07-01']);
  assert.strictEqual(rSteer.needIn.rain, 0);
  const nextDates = ['2027-07-05', '2027-07-06', '2027-07-07', '2027-07-08', '2027-07-09', '2027-07-10', '2027-07-11'];
  const nextDays = nextDates.map((date, i) => ({ date, etcIn: 0.19 * skyMon[i], rainIn: 0 }));
  const rNext = FW.sizeWeek({ date: '2027-07-05', startLevel: rSteer.endsSunday.level, forecastDays: nextDays, steer }, haFull);
  assert.strictEqual(rNext.steerWeek, false);
  assert.strictEqual(rNext.runsADay, 3);
  assert.ok(rNext.minutesADay > 42, 'next week climbs back from steer dip');
  assert.strictEqual(rNext.endsSunday.state, 'Ideal');
});

t('sizeOneOff (#800 Friday July 2 missed rain): seven outside zones share one cause key, Front Field South caps at 60 min (wanted 66) ending Ideal at 73.1%, and zones staying above refill return null', () => {
  const dates = ['2027-06-28', '2027-06-29', '2027-06-30', '2027-07-01', '2027-07-02', '2027-07-03', '2027-07-04'];
  const skyMon = [1, 1, 1, 1.2, 0.7, 1, 1];
  const skyNow = [1, 1, 1, 1.2, 1, 1.2, 1.2];
  const rainMon = [0, 0, 0, 0.35, 0, 0, 0];
  const rainNow = [0, 0, 0, 0.02, 0, 0, 0];
  const buildDays = (et, sky, rain) => dates.map((date, i) => ({ date, etcIn: et * sky[i], rainIn: rain[i] }));
  const sevenOutside = [
    { id: 'o1', name: 'Front Field South', tawIn: 1.2, refill: 50, inPerHour: 0.45, maxMinutes: 60, et: 0.27, start: 43.1 },
    { id: 'o2', name: 'Glass East', tawIn: 1.0, refill: 50, inPerHour: 0.40, maxMinutes: 45, et: 0.15, start: 100 },
    { id: 'o3', name: 'Front Field North', tawIn: 1.2, refill: 50, inPerHour: 0.50, maxMinutes: 60, et: 0.21, start: 66 },
    { id: 'o4', name: 'Glass Front', tawIn: 1.0, refill: 50, inPerHour: 0.60, maxMinutes: 45, et: 0.20, start: 72 },
    { id: 'o5', name: 'Glass North', tawIn: 1.0, refill: 50, inPerHour: 0.60, maxMinutes: 45, et: 0.17, start: 84 },
    { id: 'o6', name: 'Berry Patches', tawIn: 1.4, refill: 50, inPerHour: 0.52, maxMinutes: 45, et: 0.18, start: 75 },
    { id: 'o7', name: 'Hill Garden', tawIn: 1.2, refill: 50, inPerHour: 0.47, maxMinutes: 45, et: 0.18, start: 80 }
  ];
  const oneOffs = [];
  for (const spec of sevenOutside) {
    const z = { id: spec.id, kind: 'out', tawIn: spec.tawIn, refill: spec.refill, inPerHour: spec.inPerHour, maxMinutes: spec.maxMinutes };
    const mon = FW.sizeWeek({ date: '2027-06-28', startLevel: spec.start, forecastDays: buildDays(spec.et, skyMon, rainMon) }, z);
    const off = FW.sizeOneOff({
      startLevel: spec.start,
      minutesADay: mon.minutesADay,
      days: buildDays(spec.et, skyNow, rainNow),
      plannedDays: buildDays(spec.et, skyMon, rainMon)
    }, z, '2027-07-02');
    assert.ok(off && off.day === '2027-07-03' && off.runs === 1, `${spec.name} needs a Saturday one-off`);
    oneOffs.push({ id: spec.id, off });
  }
  const causes = new Set(oneOffs.map(x => x.off.cause));
  assert.strictEqual(causes.size, 1, 'all seven outside zones share one cause key');
  assert.strictEqual([...causes][0], 'missed-rain:2027-07-01:2027-07-03');
  const ffs = oneOffs.find(x => x.id === 'o1').off;
  assert.strictEqual(ffs.minutes, 60);
  assert.strictEqual(ffs.runs, 1);
  assert.strictEqual(ffs.raw, 66.17);
  assert.strictEqual(ffs.capped, true);
  assert.strictEqual(ffs.wanted, 66);
  assert.deepStrictEqual(ffs.endsSunday, { level: 73.1, state: 'Ideal' });
  // A zone that stays above refill (even below Ideal, e.g. Getting dry ~65%) returns null; Monday and Sunday also return null
  const gettingDry = { id: 'o-above-refill', kind: 'out', tawIn: 1.4, refill: 50, inPerHour: 0.50, maxMinutes: 45 };
  assert.strictEqual(FW.sizeOneOff({ startLevel: 70, minutesADay: 18, days: buildDays(0.15, skyNow, rainNow), plannedDays: buildDays(0.15, skyMon, rainMon) }, gettingDry, '2027-07-02'), null);
  const ffsZone = { id: 'o1', kind: 'out', tawIn: 1.2, refill: 50, inPerHour: 0.45, maxMinutes: 60 };
  assert.strictEqual(FW.sizeOneOff({ startLevel: 43.1, minutesADay: 37, days: buildDays(0.27, skyNow, rainNow), plannedDays: buildDays(0.27, skyMon, rainMon) }, ffsZone, '2027-06-28'), null);
  assert.strictEqual(FW.sizeOneOff({ startLevel: 43.1, minutesADay: 37, days: buildDays(0.27, skyNow, rainNow), plannedDays: buildDays(0.27, skyMon, rainMon) }, ffsZone, '2027-07-04'), null);
});

t('sizeWeek and sizeOneOff (#800 hard maximums & bag zones): no week or one-off exceeds maxMinutes/maxRuns, capped ones end where max leaves them, and unset maxMinutes returns maxSet: false', () => {
  const dates = ['2027-06-28', '2027-06-29', '2027-06-30', '2027-07-01', '2027-07-02', '2027-07-03', '2027-07-04'];
  const hotDays = dates.map(date => ({ date, etcIn: 0.30, rainIn: 0 }));
  // Outside zone capped at maxMinutes: 20 (wants > 40) ends drier than Ideal
  const outCap = { id: 'z-out-cap', kind: 'out', tawIn: 1.2, refill: 50, inPerHour: 0.40, maxMinutes: 20 };
  const rOutCap = FW.sizeWeek({ date: '2027-06-28', startLevel: 45, forecastDays: hotDays }, outCap);
  assert.strictEqual(rOutCap.capped, true);
  assert.strictEqual(rOutCap.minutesARun, 20);
  assert.strictEqual(rOutCap.minutesADay, 20);
  assert.strictEqual(rOutCap.max, 20);
  assert.strictEqual(rOutCap.maxSet, true);
  assert.ok(rOutCap.wanted > 20);
  assert.strictEqual(rOutCap.endsSunday.state, 'Too dry');
  // Same zone without maxMinutes (older backup) is uncapped and marked maxSet: false
  const outNoMax = { id: 'z-out-nomax', kind: 'out', tawIn: 1.2, refill: 50, inPerHour: 0.40 };
  const rNoMax = FW.sizeWeek({ date: '2027-06-28', startLevel: 45, forecastDays: hotDays }, outNoMax);
  assert.strictEqual(rNoMax.maxSet, false);
  assert.strictEqual(rNoMax.max, null);
  assert.strictEqual(rNoMax.capped, false);
  assert.strictEqual(rNoMax.wanted, null);
  assert.strictEqual(rNoMax.minutesADay, rOutCap.wanted);
  assert.strictEqual(rNoMax.endsSunday.state, 'Ideal');
  // House zone scales daily cap by 3 runs a day
  const houseCap = { id: 'z-house-cap', kind: 'house', tawIn: 1.5, refill: 60, inPerHour: 0.30, maxMinutes: 10 };
  const rHouseCap = FW.sizeWeek({ date: '2027-06-28', startLevel: 50, forecastDays: hotDays }, houseCap);
  assert.strictEqual(rHouseCap.runsADay, 3);
  assert.strictEqual(rHouseCap.max, 30);
  assert.strictEqual(rHouseCap.minutesARun, 10);
  assert.strictEqual(rHouseCap.minutesADay, 30);
  assert.strictEqual(rHouseCap.capped, true);
  assert.ok(rHouseCap.wanted > 30);
  // Bag zone caps runs at default maxRuns (= current runsADay) when maxRuns is unset, and expands when maxRuns is raised
  const bagDef = { id: 'z-bag-cap', kind: 'bags', tawIn: 0.9, refill: 55, inPerHour: 0.43, minutesARun: 3, runsADay: 10, maxMinutes: 6 };
  const rBagCap = FW.sizeWeek({ date: '2027-06-28', startLevel: 50, forecastDays: hotDays }, bagDef);
  assert.strictEqual(rBagCap.minutesARun, 3);
  assert.strictEqual(rBagCap.runsADay, 10);
  assert.strictEqual(rBagCap.minutesADay, 30);
  assert.strictEqual(rBagCap.max, 30);
  assert.strictEqual(rBagCap.capped, true);
  assert.ok(rBagCap.wanted > 30);
  const rBagOpen = FW.sizeWeek({ date: '2027-06-28', startLevel: 50, forecastDays: hotDays }, { ...bagDef, maxRuns: 18 });
  assert.strictEqual(rBagOpen.capped, false);
  assert.strictEqual(rBagOpen.minutesARun, 3);
  assert.ok(rBagOpen.runsADay > 10 && rBagOpen.runsADay <= 18);
  assert.strictEqual(rBagOpen.endsSunday.state, 'Ideal');
  // Bag zone one-off adds extra runs at fixed minutesARun without exceeding maxRuns total runs on that day
  const bagOneOff = FW.sizeOneOff({
    startLevel: 65,
    minutesARun: 3,
    runsADay: 9,
    days: dates.map((date, i) => ({ date, etcIn: i >= 5 ? 0.36 : 0.22, rainIn: 0 })),
    plannedDays: dates.map(date => ({ date, etcIn: 0.22, rainIn: 0 }))
  }, { ...bagDef, maxRuns: 11 }, '2027-07-02');
  assert.ok(bagOneOff && bagOneOff.day === '2027-07-03');
  assert.strictEqual(bagOneOff.runs, 2, '9 scheduled + 2 extra = 11 maxRuns');
  assert.strictEqual(bagOneOff.minutes, 6);
  assert.strictEqual(bagOneOff.capped, true);
  assert.ok(bagOneOff.wanted > 6);
  assert.strictEqual(bagOneOff.cause, 'forecast-demand:2027-07-03');
});

t('sizeOneOff (#800 bag zone at maxRuns limit): maxMinutes set with maxRuns unset (or full) never offers a zero-run ask and returns blockedBy maxRuns with no cause', () => {
  const dates = ['2027-06-28', '2027-06-29', '2027-06-30', '2027-07-01', '2027-07-02', '2027-07-03', '2027-07-04'];
  const hotFriDays = dates.map((date, i) => ({ date, etcIn: i >= 5 ? 0.36 : 0.22, rainIn: 0 }));
  const plannedDays = dates.map(date => ({ date, etcIn: 0.22, rainIn: 0 }));
  // Bag zone with maxMinutes set and maxRuns unset dips under refill (55%) before Monday
  const bagNoMaxRuns = { id: 'b2', kind: 'bags', tawIn: 1.0, refill: 55, inPerHour: 0.42, minutesARun: 3, runsADay: 9, maxMinutes: 6 };
  const blocked = FW.sizeOneOff({
    startLevel: 65,
    days: hotFriDays,
    plannedDays
  }, bagNoMaxRuns, '2027-07-02');
  assert.ok(blocked && blocked.day === '2027-07-03');
  assert.strictEqual(blocked.runs, 0);
  assert.strictEqual(blocked.minutes, 0);
  assert.strictEqual(blocked.capped, true);
  assert.strictEqual(blocked.blockedBy, 'maxRuns');
  assert.ok(blocked.wanted > 0 && blocked.raw > 0);
  assert.strictEqual(blocked.cause, undefined);
  assert.strictEqual('cause' in blocked, false);
  assert.strictEqual(blocked.endsSunday.state, 'Too dry');
  assert.ok(blocked.endsSunday.level < 55);
  // Explicit maxRuns equal to scheduled runsADay is also blocked with no cause even if ctx.cause is provided
  const blockedExplicit = FW.sizeOneOff({
    startLevel: 65,
    days: hotFriDays,
    plannedDays,
    cause: 'forecast-demand:2027-07-03'
  }, { ...bagNoMaxRuns, maxRuns: 9 }, '2027-07-02');
  assert.strictEqual(blockedExplicit.runs, 0);
  assert.strictEqual(blockedExplicit.minutes, 0);
  assert.strictEqual(blockedExplicit.capped, true);
  assert.strictEqual(blockedExplicit.blockedBy, 'maxRuns');
  assert.strictEqual('cause' in blockedExplicit, false);
  // On a steer skip day, scheduledOnDay is 0 so extra bag runs fit even with maxRuns unset
  const onSkipDay = FW.sizeOneOff({
    startLevel: 65,
    days: hotFriDays,
    plannedDays,
    skipDays: ['2027-07-03']
  }, bagNoMaxRuns, '2027-07-02');
  assert.ok(onSkipDay && onSkipDay.runs >= 1 && onSkipDay.minutes === onSkipDay.runs * 3);
  assert.strictEqual(onSkipDay.blockedBy, undefined);
  assert.strictEqual(onSkipDay.cause, 'forecast-demand:2027-07-03');
  // Legacy bag zone without maxMinutes stays uncapped and returns a normal ask with a cause
  const bagLegacy = { ...bagNoMaxRuns };
  delete bagLegacy.maxMinutes;
  const uncapped = FW.sizeOneOff({
    startLevel: 65,
    days: hotFriDays,
    plannedDays
  }, bagLegacy, '2027-07-02');
  assert.ok(uncapped && uncapped.runs >= 1 && uncapped.minutes === uncapped.runs * 3);
  assert.strictEqual(uncapped.capped, false);
  assert.strictEqual(uncapped.blockedBy, undefined);
  assert.strictEqual(uncapped.cause, 'forecast-demand:2027-07-03');
});

t('farmWeek (#800 valveLine.thisWeek, leak hold & #799 integration on Example Farm): fills thisWeek with water forecast, keeps steer week, holds leaking zone unsized, and integrates #799 consensus rate', () => {
  const haBeds = [...new Set(tomatoes.map(o => o.bedId))].slice(0, 2);
  const p0 = tomatoes.find(o => o.bedId === haBeds[0]).plantingId;
  const tapeId = W.BUILT_IN.tapes[0].id;
  const zone = { id: 'za-ap', gardenId: HA, name: 'House A autopilot', beds: haBeds, maxMinutes: 45 };
  const withOneSet = plan.plantings.map(p => (p.id === p0 ? { ...p, tapeLines: 3, tapeLinesAt: at(MON) } : p));
  const book = { zones: { 'za-ap': zone }, setups: { [HA]: { tape: tapeId } } };
  // Without water forecast, thisWeek stays null as before
  const noFc = FW.farmWeek(engOf(book, { plantings: withOneSet }), MON).valves[HA][0];
  assert.strictEqual(noFc.thisWeek.runsADay, null);
  assert.strictEqual(noFc.thisWeek.minutesARun, null);
  // With water forecast, thisWeek fills runsADay, minutesARun, minutesADay, and sizing using #799 lead rate
  const weekDays = ['2027-05-10', '2027-05-11', '2027-05-12', '2027-05-13', '2027-05-14', '2027-05-15', '2027-05-16'];
  const forecast = { sun: 0.8, days: weekDays.map(date => ({ date, et0In: 0.22, rainIn: 0.40 })) };
  const withFc = FW.farmWeek(engOf(book, { plantings: withOneSet }), MON, { forecast }).valves[HA][0];
  assert.strictEqual(withFc.thisWeek.runsADay, 3);
  assert.ok(Number.isInteger(withFc.thisWeek.minutesARun) && withFc.thisWeek.minutesARun >= 1);
  assert.strictEqual(withFc.thisWeek.minutesADay, withFc.thisWeek.minutesARun * 3);
  assert.strictEqual(withFc.thisWeek.sizing.needIn.rain, 0, 'house counts no rain');
  assert.strictEqual(withFc.thisWeek.sizing.maxSet, true);
  assert.strictEqual(withFc.thisWeek.sizing.endsSunday.state, 'Ideal');
  // Open found leak (#880/#935) holds zone unsized in both sizeWeek and sizeOneOff
  const withLeak = K.leak(book, HA, '2027-05-09', { id: 'lk-800', zoneId: 'za-ap', result: 'found', bedId: haBeds[0], kind: 'tape', spot: 'door', at: at('2027-05-09') });
  const leakEng = engOf(withLeak, { plantings: withOneSet });
  const leakSized = FW.sizeWeek({ eng: leakEng, book: withLeak, date: MON, forecastDays: forecast.days, minutesARun: 12, runsADay: 3 }, zone);
  assert.strictEqual(leakSized.leakHeld, true);
  assert.strictEqual(leakSized.minutesADay, 36);
  assert.strictEqual(leakSized.raw, null);
  // Passing a fresher book with a leak on an older eng still holds the zone
  const leakBookOnly = FW.sizeWeek({ eng: engOf(book, { plantings: withOneSet }), book: withLeak, date: MON, forecastDays: forecast.days, minutesARun: 12, runsADay: 3 }, zone);
  assert.strictEqual(leakBookOnly.leakHeld, true);
  const leakOff = FW.sizeOneOff({ eng: leakEng, book: withLeak, startLevel: 35, minutesADay: 36, days: forecast.days }, zone, '2027-05-14');
  assert.strictEqual(leakOff, null);
});

// ── the whole farm's week, for one approval (#702): the issue's week of June 28, 2027 ──
const W26 = ['2027-06-28', '2027-06-29', '2027-06-30', '2027-07-01', '2027-07-02', '2027-07-03', '2027-07-04'], [JUN28, , , , JUL2, JUL3] = W26;
const SOUTH = 'g-south-field', TUNNEL = 'g-tunnel';
/* The zones as the issue gives them: Front Field South under its refill point, Glass East at the top, five more outside as they were, House A's
 * full size, House B's pepper bags on a clock that is not in place, and a bed watered by a valve on no clock. ran: minutes a run and runs a day last week. */
const FARM = [
  { id: 'o1', gardenId: SOUTH, name: 'Front Field South', beds: ['south-field-1'], controller: 'Fields', station: 1, tawIn: 1.2, refill: 50, inPerHour: 0.45, maxMinutes: 60, kc: 1.35, startLevel: 43.1, ran: [28, 1] },
  { id: 'o2', gardenId: SOUTH, name: 'Glass East', beds: ['south-field-2'], controller: 'Fields', station: 2, tawIn: 1.0, refill: 50, inPerHour: 0.40, maxMinutes: 45, kc: 0.75, startLevel: 100, ran: [30, 1] },
  { id: 'o3', gardenId: SOUTH, name: 'Front Field North', beds: ['south-field-3'], controller: 'Fields', station: 3, tawIn: 1.2, refill: 50, inPerHour: 0.50, maxMinutes: 60, kc: 1.05, startLevel: 66, ran: [21, 1] },
  { id: 'o4', gardenId: SOUTH, name: 'Glass Front', beds: ['south-field-8'], controller: 'Fields', station: 4, tawIn: 1.0, refill: 50, inPerHour: 0.60, maxMinutes: 45, kc: 1.00, startLevel: 72, ran: [15, 1] },
  { id: 'o5', gardenId: SOUTH, name: 'Glass North', beds: ['south-field-5'], controller: 'Fields', station: 5, tawIn: 1.0, refill: 50, inPerHour: 0.60, maxMinutes: 45, kc: 0.85, startLevel: 84, ran: [11, 1] },
  { id: 'o6', gardenId: SOUTH, name: 'Berry Patches', beds: ['south-field-6'], controller: 'Fields', station: 6, tawIn: 1.4, refill: 50, inPerHour: 0.52, maxMinutes: 45, kc: 0.90, startLevel: 75, ran: [15, 1] },
  { id: 'o7', gardenId: SOUTH, name: 'Hill Garden', beds: ['south-field-7'], controller: 'Fields', station: 7, tawIn: 1.2, refill: 50, inPerHour: 0.47, maxMinutes: 45, kc: 0.90, startLevel: 80, ran: [16, 1] },
  { id: 'a1', gardenId: HA, name: 'House A full size', beds: ['house-a-1', 'house-a-2', 'house-a-3'], controller: 'Houses', station: 1, tawIn: 1.5, refill: 60, inPerHour: 0.262, maxMinutes: 30, kc: 0.95, startLevel: 80.4, ran: [14, 3] },
  { id: 'b2', gardenId: HB, name: 'House B peppers', beds: ['house-b-2'], controller: 'Pepper bags', station: 1, kind: 'bags', tawIn: 1.0, refill: 55, inPerHour: 0.42, minutesARun: 3, runsADay: 10, maxMinutes: 6, kc: 1, startLevel: 89, ran: [3, 10] },
  { id: 'e1', gardenId: TUNNEL, name: 'Tunnel hand valve', beds: plan.beds.filter(b => b.gardenId === TUNNEL).map(b => b.id), tawIn: 1.2, refill: 50, inPerHour: 0.45, kc: 0.5, startLevel: 90, ran: [20, 1] }
];
const farmZones = (more = {}) => Object.fromEntries(FARM.map(({ ran: _, ...z }) => [z.id, { ...z, ...more[z.id] }]));
/** The runs of some days: list is [zone, minutes, runs a day] or FARM's own last week. */
const ranOn = (days, list = FARM.map(z => [z.id, ...z.ran])) => Object.fromEntries(days.flatMap(day => list.flatMap(([id, minutes, runs]) => Array.from({ length: runs }, (_, i) => {
  const when = at(day, `${String(9 + i).padStart(2, '0')}:00`);
  return [`${id}:${when}`, W.run(farmZones()[id], { id: `${id}:${when}`, at: when, entered: when, elapsed: minutes, planned: '', meter: '', status: 'Completed', source: 'Grower observation' })];
}))));
const JUN21_27 = Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(JUN28), i - 7)));
const lookedAt = (book, day) => here(HA, day).filter(o => F.moveCropOf(bare, o)).reduce((b, o) => K.plant(b, HA, day, { plantingId: o.plantingId, varietyId: o.varietyId, at: at(day), headScale: F.moveCropOf(bare, o) === 'tomato' ? 1 : 0 }), book);
/** Monday morning after the walk: full size Lush a second week, with last week's runs in the book. */
const monday28 = (more = {}) => lookedAt(lookedAt({ zones: farmZones(more), reports: ranOn(JUN21_27) }, JUN21_27[0]), JUN28);
const skyOf = (sky, rain) => ({ sun: 0.6, days: W26.map((date, i) => ({ date, et0In: 0.2 * sky[i], rainIn: rain[i], light: i === 3 ? 'bright' : 'mixed' })) });
const MONDAYS = skyOf([1, 1, 1, 1.2, 0.7, 1, 1], [0, 0, 0, 0.35, 0, 0, 0]), FRIDAYS = skyOf([1, 1, 1, 1.2, 1, 1.2, 1.2], [0, 0, 0, 0.02, 0, 0, 0]);
const onDay = (forecast, more = {}) => ({ forecast, clocks: { controllers: [{ name: 'Fields' }, { name: 'Houses' }] }, houseAir: { [HA]: { high: 86 } }, ...more });
const farmWater = (book, day = JUN28, opts = onDay(MONDAYS)) => FW.weekWater(engOf(book), day, opts);
const needs = (book, day = JUL2, opts = onDay(FRIDAYS)) => FW.needsYou(engOf(book), day, opts);
const rowOf = (water, id) => water.rows.find(r => r.zoneId === id);
const yes28 = (book, water = farmWater(book), time = '14:00') => A.approveWeek(book, JUN28, { ...water.approval, by: 'Farm', at: at(JUN28, time) });
/** Friday: the week approved, and what ran as approved from Monday to Thursday. */
const friday = () => {
  const water = farmWater(monday28());
  const list = water.rows.filter(r => r.thisWeek.minutesARun).map(r => [r.zoneId, r.thisWeek.minutesARun, r.thisWeek.runsADay]);
  const ran = { ...ranOn(W26.slice(0, 3), list), ...ranOn([W26[3]], list.filter(([id]) => id !== 'a1')) };
  const book = yes28(monday28(), water);
  return { ...book, reports: { ...book.reports, ...ran } };
};

t('weekWater (#702 example, June 28): every zone in minutes a day in both columns, House A steered with Thursday off, bags in runs, a clock not in place a draft, no clock no valve', () => {
  const water = farmWater(monday28());
  assert.deepStrictEqual(water.rows.map(r => [r.zoneId, r.lastWeek.minutesADay, r.thisWeek.minutesADay, r.thisWeek.state, r.ends.state]), [
    ['o1', 28, 37, 'change', 'Ideal'], ['o2', 30, 10, 'change', 'Ideal'], ['o3', 21, 21, 'same', 'Ideal'], ['o4', 15, 15, 'same', 'Ideal'], ['o5', 11, 11, 'same', 'Ideal'],
    ['o6', 15, 15, 'same', 'Ideal'], ['o7', 16, 16, 'same', 'Ideal'], ['a1', 42, 42, 'steer', 'Getting dry'], ['b2', 30, 27, 'draft', 'Ideal'], ['e1', 20, 10, 'no valve', 'Ideal']]);
  const steer = rowOf(water, 'a1'), bags = rowOf(water, 'b2');
  assert.deepStrictEqual([steer.thisWeek.minutesARun, steer.thisWeek.runsADay, steer.thisWeek.skipDays, steer.thisWeek.starts], [14, 3, [W26[3]], ['05:00', '06:00', '07:00']]);
  assert.deepStrictEqual(steer.why.map(w => w.kind), ['steer', 'soil', 'need'], 'the steer is said once, and a house counts no rain');
  assert.deepStrictEqual([bags.lastWeek.minutesARun, bags.lastWeek.runsADay, bags.thisWeek.minutesARun, bags.thisWeek.runsADay], [3, 10, 3, 9]);
  assert.deepStrictEqual(rowOf(water, 'o1').ends, { level: 78.9, state: 'Ideal' });
  assert.deepStrictEqual([rowOf(water, 'o1').clock, rowOf(water, 'o1').station, rowOf(water, 'e1').clock], ['Fields', 1, null]);
  assert.ok(water.byHand.some(g => g.gardenId === 'g-north-field') && !water.byHand.some(g => [SOUTH, HA].includes(g.gardenId)), 'a garden with no valve is watered by hand');
  assert.strictEqual(water.approved, null);
  assert.strictEqual(water.zoneIds.length, FARM.length);
});
t('weekWater (#702): a capped zone names what it wanted and is given its max; a steered zone keeps its skipped day once; a zone with a leak, with nothing growing or with no forecast keeps last week and is not in the approval', () => {
  const capped = rowOf(farmWater(monday28({ o1: { maxMinutes: 30 } })), 'o1');
  assert.deepStrictEqual([capped.thisWeek.minutesADay, capped.atMax], [30, { wanted: 37 }]);
  const leaking = farmWater(K.leak(monday28(), SOUTH, JUN28, { id: 'lk-702', zoneId: 'o2', result: 'found', bedId: 'south-field-2', kind: 'tape', spot: 'door', at: at(JUN28) }));
  const row = rowOf(leaking, 'o2');
  assert.deepStrictEqual([row.thisWeek.state, row.thisWeek.minutesADay, row.why[0].kind], ['held', 30, 'held']);
  assert.ok(!leaking.zoneIds.includes('o2') && !('o2' in leaking.approval.zones));
  const bare4 = rowOf(farmWater(monday28({ o4: { beds: ['south-field-4'] } })), 'o4');
  assert.deepStrictEqual([bare4.thisWeek.state, bare4.why[0].text], ['held', 'Nothing is growing on it.']);
  const dry = farmWater(monday28(), JUN28, { ...onDay(MONDAYS), forecast: null });
  assert.deepStrictEqual([rowOf(dry, 'o1').thisWeek.state, rowOf(dry, 'o1').thisWeek.minutesADay, dry.zoneIds], ['held', 28, []]);
});
t('weekWater (#702): the hourly forecast begins at the hour it is read, so on Monday morning the day itself has no high; the week is still worked out', () => {
  const begun = { sun: 0.6, days: MONDAYS.days.map((d, i) => (i ? d : { date: d.date, light: d.light })) };
  assert.deepStrictEqual(farmWater(monday28(), JUN28, onDay(begun)).rows.map(r => r.thisWeek.minutesADay), farmWater(monday28()).rows.map(r => r.thisWeek.minutesADay));
  assert.strictEqual(rowOf(farmWater(monday28(), JUN28, onDay({ sun: 0.6, days: [] })), 'o1').thisWeek.state, 'held');
});
t('weekWater (#702): asked on Friday, a week nobody approved is worked out from Monday’s soil, and Friday’s squeeze says where it stands now', () => {
  const zone = { id: 'two', gardenId: HA, name: 'House A, two beds', beds: ['house-a-1', 'house-a-2'], maxMinutes: 60 };
  const squeezed = (book, day, feel) => K.soil(book, HA, day, { zoneId: 'two', feel, at: at(day) });
  const book = squeezed({ zones: { two: zone }, setups: { [HA]: { tape: W.BUILT_IN.tapes[0].id } }, reports: ranOn(JUN21_27, []) }, JUN28, 'moist');
  const plantings = plan.plantings.map(p => (zone.beds.includes(p.bedId) ? { ...p, tapeLines: 3, tapeLinesAt: at(JUN21_27[0]) } : p));
  const on = (b, day) => rowOf(FW.weekWater(engOf(b, { plantings }), day, onDay(MONDAYS)), 'two');
  const mon = on(book, JUN28), fri = on(squeezed(book, JUL2, 'dry'), JUL2);
  assert.ok(mon.startLevel > 60 && mon.thisWeek.minutesADay > 0, JSON.stringify(mon));
  assert.deepStrictEqual([fri.startLevel, fri.thisWeek.minutesADay, fri.ends.level < mon.ends.level], [mon.startLevel, mon.thisWeek.minutesADay, true]);
  assert.ok(fri.now.level < mon.now.level);
});
t('weekWater (#702): each zone says which way its water goes, by how many inches, and how far it stands under its refill point', () => {
  const rows = farmWater(monday28()).rows, changeOf = id => rowOf({ rows }, id).change;
  assert.deepStrictEqual(changeOf('o1'), { way: 'more', inches: 0.47, lot: true }, '28 to 37 min a day at 0.45 in an hour');
  assert.deepStrictEqual(changeOf('a1'), { way: 'less', inches: -0.18, lot: false }, 'the same 42 min a day with Thursday off');
  assert.strictEqual(rowOf(farmWater({ ...monday28(), reports: {} }), 'o1').change, null, 'no run of last week is known');
  assert.deepStrictEqual([rowOf({ rows }, 'o1').refill, rowOf({ rows }, 'o1').now.short, rowOf({ rows }, 'o2').now.short], [50, 0.08, 0]);
  assert.deepStrictEqual([rowOf({ rows }, 'o1').now.perMinute, rowOf({ rows }, 'o1').now.readAt], [0.625, null], 'a minute at 0.45 in an hour, in soil that holds 1.2 in, and no reading today');
});
t('approving the week (#702): one record of every zone and when; the approved figures stand through the week whatever is read later; approving again replaces it, Undo restores the one before, and the book holds no send', () => {
  const book = monday28(), water = farmWater(book), once = yes28(book, water);
  const kept = A.approvalOf(once, JUL2);
  assert.deepStrictEqual([kept.at, kept.by, Object.keys(kept.zones).sort()], [at(JUN28, '14:00'), 'Farm', FARM.map(z => z.id).sort()]);
  assert.deepStrictEqual([kept.zones.o1.minutesADay, kept.zones.a1.skipDays], [37, [W26[3]]]);
  const after = farmWater(once, JUL2, onDay(FRIDAYS));
  assert.deepStrictEqual(after.rows.map(r => [r.zoneId, r.thisWeek]), water.rows.map(r => [r.zoneId, r.thisWeek]), 'an approval never grows by itself');
  assert.deepStrictEqual([after.approved.at, after.approved.zoneIds.length], [at(JUN28, '14:00'), FARM.length]);
  assert.deepStrictEqual(farmWater(once).rows.map(r => r.days), water.rows.map(r => r.days), 'approving moves no evening');
  const twice = A.approveWeek(once, JUN28, { ...water.approval, zones: { ...water.approval.zones, o1: { ...water.approval.zones.o1, minutesADay: 40, minutesARun: 40 } }, by: 'Farm', at: at(JUN28, '15:00') });
  assert.strictEqual(rowOf(farmWater(twice), 'o1').thisWeek.minutesADay, 40);
  const back = A.undoApproval(twice, JUN28, { at: at(JUN28, '15:05') });
  assert.deepStrictEqual([rowOf(farmWater(back), 'o1').thisWeek.minutesADay, A.approvalOf(back, JUN28).at > kept.at], [37, true]);
  const none = A.undoApproval(once, JUN28, { at: at(JUN28, '15:05') });
  assert.strictEqual(A.approvalOf(none, JUN28), null);
  assert.strictEqual(farmWater(none).approved, null);
  assert.deepStrictEqual([once.reports, once.zones], [book.reports, book.zones], 'nothing is sent and no run is written');
  assert.throws(() => A.undoApproval(book, JUN28, {}), /not approved/);
  // the next week, with no run of it known, goes on from the figures approved
  const next = rowOf(FW.weekWater(engOf({ ...once, reports: {} }), '2027-07-05', onDay(null)), 'o1');
  assert.deepStrictEqual(next.lastWeek, { minutesADay: 37, minutesARun: 37, runsADay: 1, from: 'approved' });
  assert.strictEqual(rowOf(FW.weekWater(engOf({ ...once, reports: {} }), '2027-07-05', onDay(null)), 'a1').lastWeek.daysOff, 1, 'the day off approved is no water');
});
t('needsYou (#702, July 2): counted rain that did not come is one item with a row for each of the seven zones, Front Field South +60 on Saturday at its max; each its own yes; one left alone does not come back for that rain', () => {
  const book = friday(), { items } = needs(book);
  const rain = items.filter(i => i.kind === 'rainMissed');
  assert.deepStrictEqual([rain.length, rain[0].on, rain[0].short, rain[0].push, rain[0].zones.map(z => z.zoneId)], [1, JUL3, 0.33, true, ['o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7']]);
  assert.deepStrictEqual(items.filter(i => i !== rain[0]).map(i => [i.kind, i.push, i.zones.map(z => z.zoneId)]), [['crossing', true, ['a1']]], 'House A counts no rain: a hot weekend is a reason of its own');
  const [south] = rain[0].zones;
  assert.deepStrictEqual([south.minutes, south.atMax, south.ends, south.left.state, south.answer], [60, { wanted: 66 }, { level: 73.1, state: 'Ideal' }, 'Too dry', null]);
  assert.deepStrictEqual([south.days.length, south.days.at(-1).pctFull, south.days.at(-2).minutes - south.days.at(-1).minutes], [7, 73.1, 60], 'its week with the 60 min in it');
  const answer = (fate, time, on = JUL3) => A.answerOneOff(book, SOUTH, JUL2, { zoneId: 'o1', reason: rain[0].reason, on, fate, minutes: 60, at: at(JUL2, time) });
  const approved = needs(answer('approved', '12:00')).items.find(i => i.kind === 'rainMissed');
  assert.deepStrictEqual(approved.zones.map(z => (z.answer ? z.answer.fate : null)), ['approved', ...rain[0].zones.slice(1).map(() => null)]);
  assert.deepStrictEqual(rowOf(farmWater(answer('approved', '12:00'), JUL2, onDay(FRIDAYS)), 'o1').ends, south.ends, 'the week then ends where the one-off said');
  for (const day of [JUL2, JUL3]) assert.ok(!needs(answer('declined', '12:00'), day).items.some(i => i.reason === rain[0].reason && i.zones.some(z => z.zoneId === 'o1')), `left alone, asked again on ${day}`);
  const taken = A.answerOneOff(answer('approved', '12:00'), SOUTH, JUL2, { zoneId: 'o1', reason: rain[0].reason, on: JUL3, fate: 'open', minutes: 60, at: at(JUL2, '12:01') });
  assert.deepStrictEqual(needs(taken).items, items, 'an answer taken back leaves the ask as it was');
});
/** Friday's book, with Front Field South's +60 for Saturday approved. */
const fridayYes = () => {
  const book = friday(), rain = needs(book).items.find(i => i.kind === 'rainMissed');
  return A.answerOneOff(book, SOUTH, JUL2, { zoneId: 'o1', reason: rain.reason, on: JUL3, fate: 'approved', minutes: 60, at: at(JUL2, '12:00') });
};
const alsoRan = (book, more) => ({ ...book, reports: { ...book.reports, ...more } });
const askedFor = (book, day, opts) => needs(book, day, opts).items.flatMap(i => i.zones.filter(z => !z.answer).map(z => z.zoneId));
t('needsYou (#702): on the day of an approved extra run the zone counts it still to come once its usual run is in, asks no second one, and counts it once when it has run', () => {
  const morning = alsoRan(fridayYes(), ranOn([JUL2, JUL3], [['o1', 37, 1]])), both = alsoRan(morning, { evening: W.run(farmZones().o1, { id: 'evening', at: at(JUL3, '19:00'), entered: at(JUL3, '19:00'), elapsed: 60, planned: '', meter: '', status: 'Completed', source: 'Grower observation' }) });
  const saturday = book => rowOf(farmWater(book, JUL3, onDay(FRIDAYS)), 'o1');
  for (const book of [morning, both]) {
    assert.ok(!askedFor(book, JUL3).includes('o1'));
    assert.strictEqual(saturday(book).days.find(d => d.date === JUL3).minutes, 97);
  }
  assert.strictEqual(saturday(morning).ends.level, saturday(both).ends.level);
  // its bed, one whose soil is worked out, is squeezed that morning: how it stands is what the hand found, and the run still to come is added to it
  const plantings = plan.plantings.map(p => (p.bedId === 'south-field-5' ? { ...p, tapeLines: 3, tapeLinesAt: at(JUN21_27[0]) } : p));
  const tape = { [SOUTH]: { tape: W.BUILT_IN.tapes[0].id } }, felt = book => engOf(K.soil({ ...book, zones: { ...book.zones, o1: { ...book.zones.o1, beds: ['south-field-5'], refill: 70 } }, setups: tape }, SOUTH, JUL3, { zoneId: 'o1', feel: 'dry', at: at(JUL3) }), { plantings });
  const standing = book => rowOf(FW.weekWater(felt(book), JUL3, onDay(FRIDAYS)), 'o1');
  const asks = book => FW.needsYou(felt(book), JUL3, onDay(FRIDAYS)).items.some(i => i.zones.some(z => z.zoneId === 'o1' && !z.answer));
  const without = alsoRan(friday(), ranOn([JUL2, JUL3], [['o1', 37, 1]]));
  assert.deepStrictEqual([asks(without), asks(morning), asks(both)], [true, false, false], 'the run still to come, and the run that came after the squeeze');
  assert.strictEqual(standing(both).ends.level, standing(morning).ends.level);
  assert.deepStrictEqual([standing(morning).now.state, standing(morning).now.level], ['Too dry', standing(without).now.level]);
  assert.notStrictEqual(standing(morning).now.level, saturday(morning).now.level, 'the squeeze is read');
  assert.deepStrictEqual([standing(morning).now.readAt, saturday(morning).now.readAt], [Date.parse(at(JUL3)), null], 'and the hour it was taken');
  assert.ok(standing(morning).ends.level > standing(without).ends.level + 30);
});
t('needsYou (#702): a zone whose first known run of the week is Thursday’s keeps the minutes approved for the days before it', () => {
  const book = alsoRan(yes28(monday28()), ranOn([W26[3]], [['o1', 37, 1]]));
  assert.ok(!askedFor(book, JUL2, onDay(MONDAYS)).includes('o1'));
  assert.deepStrictEqual(rowOf(farmWater(book, JUL2), 'o1').days.slice(7, 11).map(d => d.minutes), [37, 37, 37, 37]);
});
t('weekWater (#702): a zone that would need more minutes than a day has is held with its reason, and the rest of the farm can still be approved', () => {
  const { maxMinutes: _, ...south } = farmZones().o1, book = { ...monday28(), zones: { ...farmZones(), o1: { ...south, inPerHour: 0.01 } } };
  const water = farmWater(book), row = rowOf(water, 'o1');
  assert.deepStrictEqual([row.thisWeek.state, row.thisWeek.minutesADay, water.zoneIds.includes('o1')], ['held', 28, false]);
  assert.strictEqual(Object.keys(A.approvalOf(yes28(book, water), JUN28).zones).length, FARM.length - 1);
  assert.ok(!askedFor(yes28(book, water), JUL2, onDay(FRIDAYS)).includes('o1'), 'nor is a run asked for that no day can hold');
});
t('needsYou (#702): a zone that keeps above its refill point asks nothing; a week nobody approved is judged on the schedule that ran; a zone nothing is known of is not asked for', () => {
  assert.deepStrictEqual(needs(monday28(), W26[1], onDay(MONDAYS)).items.flatMap(i => i.zones.map(z => z.zoneId)).filter(id => id !== 'o1'), []);
  // Tuesday noon, one of House A's three runs in: the other two are still to come
  const noon = { ...yes28(monday28()), reports: { ...monday28().reports, ...ranOn([JUN28], [['a1', 14, 3]]), ...ranOn([W26[1]], [['a1', 14, 1]]) } };
  assert.strictEqual(rowOf(farmWater(noon, W26[1]), 'a1').days.find(d => d.date === W26[1]).minutes, 42);
  const strange = needs({ ...monday28(), reports: {} }).items.flatMap(i => i.zones.map(z => z.zoneId));
  assert.deepStrictEqual(strange, []);
});
t('needsYou (#702): last week’s asks not done stay a week with their age, then move to To do and are said once; one ticked or answered is gone', () => {
  const ask = (book, id, day, key) => K.task(book, { id, text: key, gardenId: HA, from: { walk: K.keyOf(HA, day), key }, at: at(day) });
  let book = ask({ zones: {} }, 't1', JUN21_27[0], 'move:drier');
  book = ask(book, 't2', JUN21_27[0], 'work:clips');
  book = ask(book, 't3', '2027-06-14', 'sample:leaf');
  book = ask(book, 't4', JUN28, 'move:days');
  const list = b => { const n = needs(b, JUN28, {}); return [n.carried.map(a => [a.id, a.asked, a.age]), n.toTodo.map(a => a.id)]; };
  assert.deepStrictEqual(list(book), [[['t1', JUN21_27[0], 7]], ['t3']]);
  assert.deepStrictEqual(list(A.answerChange(book, HA, JUN28, { module: 'hand', what: 'ask', unitId: 't1', fate: 'declined', to: null, at: at(JUN28) })), [[], ['t3']]);
});

// ---------- next season's climate settings (#1021), on 2026 as it was recorded: the archive's daily table, Apr 2 to Nov 12 ----------
const csv = f => {
  const [head, ...lines] = fs.readFileSync(path.join(__dirname, '../docs/data/houses-climate-2026', f), 'utf8').trim().split(/\r?\n/).map(l => l.split(','));
  return lines.map(l => Object.fromEntries(head.map((k, i) => [k, l[i]])));
};
const num = v => v === '' || v === undefined ? null : +v;
const more2026 = new Map(csv('data/season_days_2026.csv').map(r => [r.house + r.date, r]));
const season2026 = csv('results/houses_daily_inside_outside.csv').filter(r => r.date >= '2026-04-02' && r.date <= '2026-11-12').map(r => {
  const x = more2026.get(r.house + r.date);
  return { house: r.house.toLowerCase(), date: r.date, ...Object.fromEntries(['night', 'rhnight', 'onight', 'ornight', 'max', 'omax', 'omean', 'ventday', 'h1h'].map(k => [k, num(r[k])])),
    nightOpen: num(x.night_open), mj: num(x.sun_mj), spd: num(x.set_day), spn: num(x.set_night), h1d: num(x.h1_day),
    h1at: x.h1_day === '' ? null : Object.fromEntries([66, 68, 70, 72, 74].map(k => [k, +x['h1_at_' + k]])) };
});
const GUIDE = { tomato: ['a'], guide: { day: [66, 70], night: [62, 65] } };
const IN_A = { tomato: ['a'] };
const total = (moves, how, k) => Object.values(F.seasonTotals(season2026, moves, how)).reduce((n, h) => n + (h[k] || 0), 0);
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, expected about ${want}`);
t('season 2026 as it was: damp nights, days over 90 and gas, house by house', () => {
  const now = F.seasonTotals(season2026);
  // Counted straight from the archive table (nights averaging 85% or more, days over 90 °F), not by these rules.
  assert.deepStrictEqual([now.a.damp, now.b.damp, now.a.hot, now.b.hot, now.glass.hot], [150, 84, 54, 76, 42]);
  assert.deepStrictEqual([now.a.gas, now.b.gas], [4480, 470]);
  assert.strictEqual(now.glass.gas, null, 'the glass house’s heat is not logged, so it has no gas figure');
  assert.strictEqual(now.glass.damp, null, 'nor a damp figure');
});
t('season day heat: 68 by day saves about $1,640 in House A and touches nothing else', () => {
  const now = F.seasonTotals(season2026), low = F.seasonTotals(season2026, { ...IN_A, day: 68 });
  near(now.a.gas - low.a.gas, 1640, 50, 'saved');
  assert.deepStrictEqual({ ...low.a, gas: 0 }, { ...now.a, gas: 0 });
  assert.deepStrictEqual(low.b, now.b);
  // Never more than Heat 1 burned by day with the house already at 68.
  const most = season2026.reduce((n, d) => n + (d.h1at ? d.h1at[68] : 0), 0) * 1.5 * 1.977;
  assert.ok(now.a.gas - F.seasonTotals(season2026, { ...IN_A, day: 68 }, 'high').a.gas <= most + 10);
});
t('season day heat: a day set point above the one used saves nothing', () => assert.deepStrictEqual(F.seasonTotals(season2026, { ...IN_A, day: 90 }), F.seasonTotals(season2026)));
t('season drying: fewer damp nights, some gas, less where the vents already stood open', () => {
  near(total({ dry: true }, 'mid', 'damp'), 140, 2, 'damp nights');
  const [low, mid, high] = ['low', 'mid', 'high'].map(how => total({ dry: true }, how, 'damp'));
  assert.ok(low > mid && mid > high, 'the careful case clears least');
  const cost = total({ dry: true }, 'mid', 'gas') - total({}, 'mid', 'gas');
  assert.ok(cost > 50 && cost < 250, 'drying costs gas: ' + cost);
  const zeroHeat = season2026.map(d => ({ ...d, h1h: 0 }));
  const dryOnly = F.seasonTotals(zeroHeat, { dry: true });
  assert.deepStrictEqual([dryOnly.a.gas, dryOnly.b.gas, dryOnly.glass.gas], [100, 30, null], 'drying air-change cost does not fall with burner size');
  const open = season2026.map(d => ({ ...d, nightOpen: 1 }));
  assert.deepStrictEqual(F.seasonTotals(open, { dry: true }), F.seasonTotals(open), 'a house open all night gains nothing');
});
t('heater gas (#1116): 10 hours of Heat 1 in A or B is $29.66 in readings and $30 in season, Glass GH stays null, and all figures read LRFHousesData when called', () => {
  const oneDay = house => ({ house, date: DAY, h1h: 10, preheatHours: 10, hasDawnLog: true });
  const pastA = Object.fromEntries(F.climateReadings({ house: 'a', window: 'past', basis: 'test farm', rows: [oneDay('a')] }).map(r => [r.id, r]));
  const pastB = Object.fromEntries(F.climateReadings({ house: 'b', window: 'past', basis: 'test farm', rows: [oneDay('b')] }).map(r => [r.id, r]));
  const pastG = Object.fromEntries(F.climateReadings({ house: 'glass', window: 'past', basis: 'test farm', rows: [oneDay('glass')] }).map(r => [r.id, r]));
  assert.strictEqual(pastA.gas.figure.value, 10);
  assert.strictEqual(pastA.gas.chart.estimatedDollars, 29.66);
  assert.strictEqual(pastA.dawn.chart.estimatedDollars, 29.66);
  assert.ok(pastA.gas.basis.includes('1.5 therms/h') && pastA.gas.basis.includes('$1.977/therm'), pastA.gas.basis);
  assert.strictEqual(pastB.gas.chart.estimatedDollars, 29.66);
  assert.strictEqual(pastB.dawn.chart.estimatedDollars, 29.66);
  assert.ok(pastB.gas.basis.includes('1.5 therms/h') && pastB.gas.basis.includes('$1.977/therm'), pastB.gas.basis);
  assert.strictEqual(pastG.gas.chart.estimatedDollars, null);
  assert.strictEqual(pastG.dawn.chart.estimatedDollars, null);
  assert.ok(pastG.gas.basis.includes('No fuel rate assigned'), pastG.gas.basis);
  // Forecast gas reading uses the same 1.5 therms/h and $1.977/therm rate (10 h across 5 days -> $29.66).
  const day = i => new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10);
  const log = Array.from({ length: 70 }, (_, i) => ({ house: 'a', date: day(i), sp: 60, omean: 60 - (i * 3) % 10, h1h: ((i * 3) % 10) / 2 }));
  const heat = require(path.resolve(app, 'js/climate.js')).climateModel(log, 'a', 'heat', day(70));
  const fcGas = F.climateReadings({ house: 'a', window: 'forecast', basis: 'test farm', models: { heat },
    rows: Array.from({ length: 5 }, (_, i) => ({ house: 'a', date: day(70 + i), sp: 60, omean: 56 })) }).find(r => r.id === 'gas');
  assert.strictEqual(fcGas.figure.value, 10);
  assert.strictEqual(fcGas.chart.estimatedDollars, 29.66);
  // Season totals on the same 10 hours round to $30 (nearest $10) for A and B, null for Glass GH.
  const tenSeason = F.seasonTotals([oneDay('a'), oneDay('b'), oneDay('glass')]);
  assert.deepStrictEqual([tenSeason.a.gas, tenSeason.b.gas, tenSeason.glass.gas], [30, 30, null]);
  // Reading the record lazily: swapping LRFHousesData changes Heat 1 dollars and drying price, while changing only thermsPerHour leaves drying air-change cost unchanged.
  const prev = global.LRFHousesData;
  const zeroHeat = season2026.map(d => ({ ...d, h1h: 0 }));
  try {
    global.LRFHousesData = [
      { id: 'a', gas: { thermsPerHour: 3, dollarsPerTherm: 1.977 } },
      { id: 'b', gas: { thermsPerHour: 3, dollarsPerTherm: 1.977 } },
      { id: 'glass', gas: null }
    ];
    const doubledBurner = Object.fromEntries(F.climateReadings({ house: 'a', window: 'past', basis: 'test farm', rows: [oneDay('a')] }).map(r => [r.id, r]));
    assert.strictEqual(doubledBurner.gas.chart.estimatedDollars, 59.31);
    assert.ok(doubledBurner.gas.basis.includes('3 therms/h') && doubledBurner.gas.basis.includes('$1.977/therm'), doubledBurner.gas.basis);
    assert.strictEqual(F.seasonTotals([oneDay('a')]).a.gas, 60);
    assert.deepStrictEqual([F.seasonTotals(zeroHeat, { dry: true }).a.gas, F.seasonTotals(zeroHeat, { dry: true }).b.gas], [100, 30], 'drying air-change cost is independent of burner size');
    global.LRFHousesData = [
      { id: 'a', gas: { thermsPerHour: 1.5, dollarsPerTherm: 3.954 } },
      { id: 'b', gas: { thermsPerHour: 1.5, dollarsPerTherm: 3.954 } },
      { id: 'glass', gas: null }
    ];
    assert.deepStrictEqual([F.seasonTotals(zeroHeat, { dry: true }).a.gas, F.seasonTotals(zeroHeat, { dry: true }).b.gas], [190, 70], 'drying air-change cost scales with dollarsPerTherm');
  } finally {
    global.LRFHousesData = prev;
  }
});
t('season vents mended: fewer hot days in House B alone, never below the days it was that hot outside', () => {
  const now = F.seasonTotals(season2026), wide = F.seasonTotals(season2026, { wide: 3 });
  assert.ok(wide.b.hot < now.b.hot);
  assert.deepStrictEqual([wide.a, wide.glass], [now.a, now.glass]);
  assert.ok(F.seasonTotals(season2026, { wide: 40 }).b.hot >= season2026.filter(d => d.house === 'b' && d.omax > 90 && d.max > 90).length);
});
t('season heat that is not logged is never priced: found, but in no gas total', () => {
  assert.strictEqual(F.seasonTotals(season2026, { stray: true }).b.gas, F.seasonTotals(season2026).b.gas);
});
t('season warm nights: only in House A, only late summer, and they cost gas', () => {
  const dry = F.seasonTotals(season2026, { dry: true }), warm = F.seasonTotals(season2026, { ...IN_A, dry: true, warm: 72 });
  assert.ok(warm.a.damp < dry.a.damp && warm.a.gas > dry.a.gas);
  assert.deepStrictEqual(warm.b, dry.b);
  const spring = season2026.filter(d => d.date < '2026-07-20');
  assert.deepStrictEqual(F.seasonTotals(spring, { ...IN_A, warm: 74 }), F.seasonTotals(spring));
});
t('season tomato settings stay in the tomato house, though every house logs its heat by day', () => {
  const live = season2026.map(d => d.house === 'b' ? { ...d, spd: 78, h1d: 5, h1at: { 66: 5, 68: 5, 70: 5, 72: 5, 74: 5 } } : d);
  assert.deepStrictEqual(F.seasonTotals(live, { ...IN_A, day: 68, warm: 72 }).b, F.seasonTotals(live).b);
  assert.deepStrictEqual(F.seasonChanges(live, GUIDE).settings.filter(s => ['day', 'warm'].includes(s.id)).map(s => s.houses), [['a'], ['a']]);
});
t('season offers: what each costs the crop decides where it starts, and nothing can be sent', () => {
  const c = F.seasonChanges(season2026, GUIDE);
  assert.strictEqual(c.canSend, false);
  assert.deepStrictEqual(c.settings.map(s => [s.id, s.home, s.suggested, s.costsCrop]), [['day', 78, 68, false], ['dry', false, true, false], ['warm', 65, 65, true]]);
  for (const s of c.settings) assert.ok(!s.costsCrop || s.suggested === s.home, s.id + ' costs the crop and may not start moved');
  const none = F.seasonChanges(season2026, { tomato: [] });
  assert.ok(!none.settings.some(s => ['day', 'warm'].includes(s.id)), 'no tomatoes, no tomato settings');
});
t('season faults: three are found on 2026, each with its nights or days', () => {
  const { checks } = F.seasonChanges(season2026, GUIDE);
  assert.deepStrictEqual(checks.map(c => [c.id, c.house, c.nights || c.days]), [['lit', 'a', 10], ['wide', 'b', 14], ['stray', 'b', 47]]);
});
t('season faults: a few nights are not a fault, and an empty record offers nothing', () => {
  const few = season2026.filter(d => d.date < '2026-04-28');
  assert.deepStrictEqual(F.seasonChanges(few, GUIDE).checks, []);
  assert.deepStrictEqual(F.seasonChanges([], GUIDE), { now: {}, settings: [], checks: [], canSend: false });
});
t('season gaps: humidity missing on most nights gives no damp figure, never a zero', () => {
  const gap = season2026.map((d, i) => i % 3 ? { ...d, rhnight: null, h1h: null } : d);
  const g = F.seasonTotals(gap);
  assert.strictEqual(g.a.damp, null);
  assert.strictEqual(g.a.gas, null);
  assert.ok(g.a.hot > 0, 'heat is still counted');
});

// ── #1012: every reading the farm has ──
t('#1012 expected example 2 (bag drain): 16 oz in and 1 oz out rules out Drier bags, corrections keep other crops intact, and last week does not count', () => {
  const hbOcc = here(HB, DAY);
  const peppers = hbOcc.filter(o => o.crop === 'pepper');
  const cukes = hbOcc.filter(o => o.crop === 'cucumber');
  const zones = {
    'b-pep': { id: 'b-pep', gardenId: HB, name: 'Peppers', beds: [...new Set(peppers.map(o => o.bedId))] },
    'b-cuke': { id: 'b-cuke', gardenId: HB, name: 'Cucumbers', beds: [...new Set(cukes.map(o => o.bedId))] }
  };
  let book = { zones };
  for (const d of [LAST, DAY]) {
    for (const o of peppers) {
      book = K.plant(book, HB, d, { plantingId: o.plantingId, varietyId: o.varietyId, headScale: 2, at: at(d) });
    }
    for (const o of cukes) {
      book = K.plant(book, HB, d, { plantingId: o.plantingId, varietyId: o.varietyId, headScale: 0, at: at(d) });
    }
  }
  // Expected example 2: peppers +2 lush, 16 oz in / 1 oz out = 6% (under 10% floor)
  const ex2 = K.drain(book, HB, DAY, 'pepper', { inOz: 16, outOz: 1, at: at(DAY) });
  const w2 = week(ex2, DAY).weeks[HB];
  assert.strictEqual(w2.move.ways.find(x => x.id === 'bagdry').ruledOut, 'Too little drains (under 10%): do not run the bags drier.');
  assert.ok(w2.move.rests.includes('walkSoilDrain'));
  // Malformed later drain row on Friday must not wipe Thursday's good 6% drain reading
  const badOverLow = JSON.parse(JSON.stringify(ex2));
  badOverLow.walks[`${HB}|2027-05-14`] = { gardenId: HB, date: '2027-05-14', drain: { pepper: { inOz: -5, outOz: 1 } } };
  const wBadOverLow = week(badOverLow, '2027-05-14').weeks[HB];
  assert.strictEqual(wBadOverLow.move.ways.find(x => x.id === 'bagdry').ruledOut, 'Too little drains (under 10%): do not run the bags drier.', 'malformed later drain does not wipe earlier low drain');

  // Mid-week drain correction replaces only that crop and keeps another crop intact
  let mid = K.drain(book, HB, MON, 'pepper', { inOz: 16, outOz: 1, at: at(MON) });
  mid = K.drain(mid, HB, MON, 'cucumber', { inOz: 20, outOz: 4, at: at(MON) });
  mid = K.drain(mid, HB, DAY, 'pepper', { inOz: 20, outOz: 4, at: at(DAY) });
  const wMid = week(mid, DAY).weeks[HB];
  assert.strictEqual(wMid.move.ways.find(x => x.id === 'bagdry').ruledOut, '', 'corrected 20% pepper drain clears Drier bags');
  // Verify cucumber drain from Monday survived pepper correction by checking cucumbers lush +2 two walks
  let cukeBook = { ...mid, walks: { ...mid.walks } };
  for (const d of [LAST, DAY]) {
    for (const o of peppers) {
      cukeBook = K.plant(cukeBook, HB, d, { plantingId: o.plantingId, varietyId: o.varietyId, headScale: 0, at: at(d, '15:00') });
    }
    for (const o of cukes) {
      cukeBook = K.plant(cukeBook, HB, d, { plantingId: o.plantingId, varietyId: o.varietyId, headScale: 2, at: at(d, '15:00') });
    }
  }
  const wCuke = week(cukeBook, DAY).weeks[HB];
  assert.ok(wCuke.move.rests.includes('walkSoilDrain'), 'cucumber drain kept alongside pepper correction');

  // Prior week drain never counts as this week's
  const lastWkOnly = K.drain(book, HB, LAST, 'pepper', { inOz: 16, outOz: 1, at: at(LAST) });
  const wLast = week(lastWkOnly, DAY).weeks[HB];
  assert.strictEqual(wLast.move.ways.find(x => x.id === 'bagdry').ruledOut, '', 'last week drain does not rule out this week');
});

t('#1012 expected example 1 and houseAir window: 86° on Thursday rules out Warmer days; silent house never counts as cool', () => {
  const JUN21 = '2027-06-21', JUN28 = '2027-06-28';
  const tomBeds = [...new Set(here(HA, JUN28).map(o => o.bedId))];
  let book = { zones: { 'a-all': { id: 'a-all', gardenId: HA, name: 'House A', beds: tomBeds } } };
  const walkJun = (b, d) => here(HA, d).reduce((acc, o) => K.plant(acc, HA, d, {
    plantingId: o.plantingId,
    varietyId: o.varietyId,
    headScale: F.moveCropOf(bare, o) === 'tomato' ? 1 : 0,
    at: at(d)
  }), b);
  book = walkJun(walkJun(book, JUN21), JUN28);
  const eng = engOf(book);
  const liveClimate = {
    houses: { 'house-a': { id: 'house-a', name: 'Production House A', now: { at: at(JUN28, '12:00'), tempF: 79 } } },
    days: { 'house-a': { '2027-06-24': { date: '2027-06-24', maxF: 86 }, '2027-06-27': { date: '2027-06-27', maxF: 81 } } }
  };
  const opts = FW.weekOpts(eng, JUN28, { climate: liveClimate, now: Date.parse(at(JUN28, '13:00')) });
  const res = FW.farmWeek(eng, JUN28, opts);
  const w = res.weeks[HA];
  assert.strictEqual(w.move.first.id, 'drier');
  assert.match(w.move.ways.find(x => x.id === 'days').ruledOut, /86/);
  assert.ok(w.move.rests.includes('houseAir'));
  assert.ok(!res.notKnown[HA].includes('house-air'));

  // High on last walk day (Wednesday June 23, inside 7 days) is excluded from the since-last-walk window
  const midWalkBook = walkJun(walkJun({ zones: book.zones }, '2027-06-23'), JUN28);
  const midWalkEng = engOf(midWalkBook);
  const oldClimate = {
    houses: liveClimate.houses,
    days: { 'house-a': { '2027-06-23': { date: '2027-06-23', maxF: 88 }, '2027-06-27': { date: '2027-06-27', maxF: 78 } } }
  };
  const wOld = FW.farmWeek(midWalkEng, JUN28, FW.weekOpts(midWalkEng, JUN28, { climate: oldClimate, now: Date.parse(at(JUN28, '13:00')) })).weeks[HA];
  assert.strictEqual(wOld.move.first.id, 'days', 'high on last walk day is excluded from since-last-walk window');

  // Silent house with cool 76° never counts as cool; silent house with recorded 86° still rules out Warmer days while naming house-air in notKnown
  const silentCool = {
    houses: { 'house-a': { id: 'house-a', name: 'Production House A', now: null } },
    days: { 'house-a': { '2027-06-27': { date: '2027-06-27', maxF: 76 } } }
  };
  const resCool = FW.farmWeek(eng, JUN28, FW.weekOpts(eng, JUN28, { climate: silentCool, now: Date.parse(at(JUN28, '13:00')) }));
  assert.ok(!resCool.weeks[HA].move.rests.includes('houseAir'), 'silent cool house must not claim houseAir');
  assert.ok(resCool.notKnown[HA].includes('house-air'));

  const staleCool = {
    houses: liveClimate.houses,
    days: { 'house-a': { '2027-06-25': { date: '2027-06-25', maxF: 76 } } }
  };
  const resStale = FW.farmWeek(eng, JUN28, FW.weekOpts(eng, JUN28, { climate: staleCool, now: Date.parse(at(JUN28, '13:00')) }));
  assert.ok(!resStale.weeks[HA].move.rests.includes('houseAir'), 'stale houseAir (>1 day old) treated as silent');
  assert.ok(resStale.notKnown[HA].includes('house-air'));

  const silentHot = {
    houses: { 'house-a': { id: 'house-a', name: 'Production House A', now: null } },
    days: { 'house-a': { '2027-06-24': { date: '2027-06-24', maxF: 86 } } }
  };
  const resHot = FW.farmWeek(eng, JUN28, FW.weekOpts(eng, JUN28, { climate: silentHot, now: Date.parse(at(JUN28, '13:00')) }));
  assert.strictEqual(resHot.weeks[HA].move.first.id, 'drier', 'silent house that already hit 86° still rules out Warmer days');
  assert.ok(resHot.notKnown[HA].includes('house-air'));
});

t('#1012 soil meters from book.soil and book.soilDays: marked dry meter rules out Drier beds, driest wins, raw unmarked and stale are ignored, hand beats meter', () => {
  const JUN21 = '2027-06-21', JUN28 = '2027-06-28';
  const fullBeds = [...new Set(here(HA, JUN28).filter(o => F.moveCropOf(bare, o) === 'tomato').map(o => o.bedId))];
  const allBeds = [...new Set(here(HA, JUN28).map(o => o.bedId))];
  const walkJun = (b, d) => here(HA, d).reduce((acc, o) => K.plant(acc, HA, d, {
    plantingId: o.plantingId,
    varietyId: o.varietyId,
    headScale: F.moveCropOf(bare, o) === 'tomato' ? 1 : 0,
    at: at(d)
  }), b);
  const baseBook = walkJun(walkJun({ zones: { 'a-all': { id: 'a-all', gardenId: HA, name: 'House A', beds: allBeds } } }, JUN21), JUN28);
  const hotAir = { houseAir: { [HA]: { highF: 86 } } };

  // Marked placement + fresh soilDays at refill mark (30) -> dry -> rules out Drier beds
  const pDry = {
    id: 'p-dry', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1',
    gardenId: HA, bedId: fullBeds[0], startAt: '2027-05-01T00:00:00.000Z',
    marks: { full: { reading: 50, at: '2027-06-01T12:00:00.000Z' }, refill: { reading: 30, at: '2027-06-02T12:00:00.000Z' } }
  };
  const pWet = {
    id: 'p-wet', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch2',
    gardenId: HA, bedId: fullBeds[1] || fullBeds[0], startAt: '2027-05-01T00:00:00.000Z',
    marks: { full: { reading: 50, at: '2027-06-01T12:00:00.000Z' }, refill: { reading: 30, at: '2027-06-02T12:00:00.000Z' } }
  };
  const ts28 = Math.floor(Date.parse(at(JUN28, '12:00')) / 1000);
  const withTwoMeters = {
    ...baseBook,
    probePlacements: { 'p-dry': pDry, 'p-wet': pWet },
    soilDays: {
      d1: { id: 'd1', date: JUN28, gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1', gardenId: HA, summary: { soilmoisture: [28, 45, 30, ts28] } },
      d2: { id: 'd2', date: JUN28, gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch2', gardenId: HA, summary: { soilmoisture: [45, 50, 48, ts28] } }
    }
  };
  const resDry = week(withTwoMeters, JUN28, hotAir);
  assert.strictEqual(resDry.weeks[HA].move.ways.find(x => x.id === 'drier').ruledOut, 'Soil meter already reads dry.', 'driest meter wins over wetter meter');
  assert.ok(resDry.weeks[HA].move.rests.includes('soilMeter'));
  assert.ok(!resDry.notKnown[HA].includes('soil-meter'));

  // One dry meter of three in a bed is its loose soil, not its bed; a deep one never speaks for the roots
  const inOneBed = (more = {}) => ({
    ...withTwoMeters,
    probePlacements: {
      'p-dry': pDry,
      'p-wet': { ...pWet, bedId: fullBeds[0] },
      'p-third': { ...pWet, id: 'p-third', channel: 'soil_ch3', bedId: fullBeds[0], ...more }
    },
    soilDays: { ...withTwoMeters.soilDays, d3: { ...withTwoMeters.soilDays.d2, id: 'd3', channel: 'soil_ch3' } }
  });
  assert.ok(!week(inOneBed(), JUN28, hotAir).weeks[HA].move.ways.find(x => x.id === 'drier').ruledOut, 'the middle of three sets the bed');
  assert.ok(week(inOneBed({ depthIn: 14 }), JUN28, hotAir).weeks[HA].move.ways.find(x => x.id === 'drier').ruledOut, 'of two shallow ones the drier');

  // A reading from the day before the marks were made has no scale yet
  const late = kind => ({ ...pDry.marks[kind], at: at(JUN28, '12:00') });
  const before = { ...withTwoMeters,
    probePlacements: { 'p-dry': { ...pDry, marks: { full: late('full'), refill: late('refill') } } },
    soilDays: { d1: { ...withTwoMeters.soilDays.d1, date: '2027-06-27', summary: { soilmoisture: [28, 45, 30, ts28 - 86400] } } } };
  assert.ok(week(before, JUN28, hotAir).notKnown[HA].includes('soil-meter'), 'a mark never reaches back a day');

  // Hand squeeze (moist) beats dry meter
  const withHand = K.soil(withTwoMeters, HA, JUN28, { bedId: fullBeds[0], feel: 'moist', at: at(JUN28, '14:00') });
  const resHand = week(withHand, JUN28, hotAir);
  assert.strictEqual(resHand.weeks[HA].move.first.id, 'drier', 'hand squeeze beats soil meter');
  assert.ok(resHand.weeks[HA].move.rests.includes('walkSoilDrain'));

  // Raw unmarked Ecowitt %, stepped-out placement, and stale >1 day reading are all ignored
  const unmarked = {
    ...baseBook,
    probePlacements: { 'p-raw': { id: 'p-raw', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1', gardenId: HA, bedId: fullBeds[0], startAt: '2027-05-01T00:00:00.000Z' } },
    soilDays: { d1: { id: 'd1', date: JUN28, gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1', gardenId: HA, summary: { soilmoisture: [25, 35, 25, ts28] } } }
  };
  const resRaw = week(unmarked, JUN28, hotAir);
  assert.strictEqual(resRaw.weeks[HA].move.first.id, 'drier', 'unmarked raw Ecowitt % must never be read as % usable water');
  assert.ok(resRaw.notKnown[HA].includes('soil-meter'));

  const steppedOut = {
    ...withTwoMeters,
    probePlacements: { 'p-dry': { ...pDry, steppedOut: { since: '2027-06-25T12:00:00.000Z', why: 'disagreed' } } },
    soilDays: { d1: withTwoMeters.soilDays.d1 }
  };
  assert.ok(week(steppedOut, JUN28, hotAir).notKnown[HA].includes('soil-meter'), 'stepped-out meter is ignored');

  const tsOld = Math.floor(Date.parse(at('2027-06-26', '12:00')) / 1000);
  const staleMeter = {
    ...baseBook,
    probePlacements: { 'p-dry': pDry },
    soilDays: { d1: { id: 'd1', date: '2027-06-26', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1', gardenId: HA, summary: { soilmoisture: [28, 45, 30, tsOld] } } }
  };
  assert.ok(week(staleMeter, JUN28, hotAir).notKnown[HA].includes('soil-meter'), 'stale meter (>1 day) is ignored');
});

t('the season chart reads marked meters by the day: the middle of three in a bed, the driest bed, each mark from its day on, never a deep one', () => {
  const WS = req('waterseason.js');
  const beds = [...new Set(here(HA, '2027-06-28').filter(o => F.moveCropOf(bare, o) === 'tomato').map(o => o.bedId))];
  const mark = (reading, day) => ({ reading, at: at(day) });
  const place = (id, bedId, more = {}) => ({ id, gateway: 'Barn', gatewayId: 'barn', channel: 'soil_' + id, gardenId: HA, bedId, spot: id, startAt: '2027-05-01T00:00:00.000Z',
    marks: { full: mark(27, '2027-06-15'), refill: mark(17, '2027-06-15') }, ...more });
  const again = { full: mark(24, '2027-06-22'), refill: mark(17, '2027-06-15'), history: [{ kind: 'full', ...mark(27, '2027-06-15') }, { kind: 'full', ...mark(24, '2027-06-22') }, { kind: 'refill', ...mark(17, '2027-06-15') }] };
  const probePlacements = { door: place('door', beds[0]), mid: place('mid', beds[0]), back: place('back', beds[0]), deep: place('deep', beds[0], { depthIn: 14 }), other: place('other', beds[1], { marks: again }) };
  const reads = { door: 17, mid: 25, back: 26, deep: 10, other: 24 };
  const soilDays = {};
  for (const date of ['2027-06-10', '2027-06-21', '2027-06-22']) {
    for (const [id, value] of Object.entries(reads)) {
      soilDays[id + date] = { id: id + date, date, timeZone: 'America/New_York', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_' + id, gardenId: HA, summary: { soilmoisture: [value, value, value, Math.floor(Date.parse(at(date, '22:00')) / 1000)] } };
    }
  }
  const season = placements => WS.collectHouseSeason(engOf({ zones: { a: { id: 'a', gardenId: HA, name: 'A', beds } }, probePlacements: placements, soilDays }), { id: HA }, { today: '2027-07-04' }).zones[0];
  const zone = season(probePlacements);
  const pct = value => Number((100 - (100 - zone.refill) * (27 - value) / 10).toFixed(1));
  assert.deepStrictEqual(zone.evenings.map(e => [e.date, e.level]), [['2027-06-21', pct(24)], ['2027-06-22', pct(25)]]);
  assert.strictEqual(zone.calibratedOn, 'June 22');
  assert.match(season({ mid: { ...probePlacements.mid, marks: undefined } }).sourceNote, /not marked yet/);
  assert.strictEqual(season({ deep: probePlacements.deep }).sourceNote, '');
});

t('#1012 past watering runs feed soil account; disputed, untimed or unknown-inch runs stay unknown; meter beats past water', () => {
  const JUN21 = '2027-06-21', JUN28 = '2027-06-28';
  const allBeds = [...new Set(here(HA, JUN28).map(o => o.bedId))];
  const fullBeds = [...new Set(here(HA, JUN28).filter(o => F.moveCropOf(bare, o) === 'tomato').map(o => o.bedId))];
  const walkJun = (b, d) => here(HA, d).reduce((acc, o) => K.plant(acc, HA, d, {
    plantingId: o.plantingId,
    varietyId: o.varietyId,
    headScale: F.moveCropOf(bare, o) === 'tomato' ? 1 : 0,
    at: at(d)
  }), b);
  const zoneA = { id: 'a-all', gardenId: HA, name: 'House A', beds: allBeds, rate: 2 };
  const baseBook = walkJun(walkJun({ zones: { 'a-all': zoneA } }, JUN21), JUN28);
  const hotAir = { houseAir: { [HA]: { highF: 86 } } };

  // Tiny run 6 days ago + skipped run since -> account runs dry -> rules out Drier beds
  const runRow = (id, more = {}) => ({ id, job: id, kind: 'run', zoneId: 'a-all', gardenId: HA, beds: allBeds, at: at('2027-06-22', '12:00'), entered: at('2027-06-22', '13:00'), status: 'Completed', elapsed: 2, rate: 2, source: 'Grower observation', ...more });
  const dryRuns = {
    ...baseBook,
    reports: {
      r1: runRow('r1'),
      r2: runRow('r2', { at: at('2027-06-27', '12:00'), entered: at('2027-06-27', '13:00'), status: 'Skipped', elapsed: 0 })
    }
  };
  const resDry = week(dryRuns, JUN28, hotAir);
  assert.strictEqual(resDry.weeks[HA].move.ways.find(x => x.id === 'drier').ruledOut, 'Beds are already running dry from past water.');
  assert.ok(resDry.weeks[HA].move.rests.includes('pastWater'));
  assert.ok(!resDry.notKnown[HA].includes('past-water'));
  const dryRow = resDry.weeks[HA].rows.water.find(r => r.unitId === 'a-all');
  assert.strictEqual(dryRow.call.run, true);
  assert.strictEqual(dryRow.call.why, 'dry-estimate');
  assert.strictEqual(dryRow.soil.source, 'account');

  // Ready soil meter beats dry past watering for BOTH the week's move AND the valve's call, while row.soil stays the account
  const withMeterPct = (book, pct) => ({
    ...book,
    probePlacements: { p1: { id: 'p1', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1', gardenId: HA, bedId: fullBeds[0], startAt: '2027-05-01T00:00:00.000Z' } },
    soil: { s1: { id: 's1', kind: 'soilmoisture', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1', gardenId: HA, observedAt: at(JUN28, '12:00'), pctFull: pct } }
  });
  for (const pct of [100, 80]) {
    const resOk = week(withMeterPct(dryRuns, pct), JUN28, hotAir);
    assert.strictEqual(resOk.weeks[HA].move.first.id, 'drier', `ready ${pct}% soil meter beats past water account`);
    assert.ok(resOk.weeks[HA].move.rests.includes('soilMeter'));
    const rOk = resOk.weeks[HA].rows.water.find(r => r.unitId === 'a-all');
    assert.deepStrictEqual([rOk.call.run, rOk.call.why, rOk.call.inches], [false, 'not-yet', 0], `valve call at ${pct}% meter does not run`);
    assert.deepStrictEqual([rOk.soil.state, rOk.soil.source, rOk.soil.drIn], ['dry', 'account', dryRow.soil.drIn], `row.soil stays the account at ${pct}%`);
  }
  const resMeterDry = week(withMeterPct(dryRuns, 10), JUN28, hotAir);
  assert.strictEqual(resMeterDry.weeks[HA].move.first.id, 'more');
  const rMeterDry = resMeterDry.weeks[HA].rows.water.find(r => r.unitId === 'a-all');
  assert.strictEqual(rMeterDry.call.run, true);
  assert.strictEqual(rMeterDry.call.why, 'refill', '10% meter calls a refill, not dry-estimate');
  assert.ok(rMeterDry.call.inches > dryRow.soil.drIn && rMeterDry.call.minutes > dryRow.call.minutes, '10% meter sizes refill from what the meter says is missing, not from the account');
  assert.deepStrictEqual([rMeterDry.soil.state, rMeterDry.soil.source, rMeterDry.soil.drIn], ['dry', 'account', dryRow.soil.drIn], 'row.soil stays the account at 10%');

  // Dry meter (10%) beside ample runs: account is wet, call still refills from the meter
  const ampleReports = {};
  for (let d = 22; d <= 27; d++) {
    ampleReports['a' + d] = runRow('a' + d, { at: at(`2027-06-${d}`, '12:00'), entered: at(`2027-06-${d}`, '13:00'), elapsed: 180 });
  }
  const ampleDryMeter = withMeterPct({ ...baseBook, reports: ampleReports }, 10);
  const resAmple = week(ampleDryMeter, JUN28, hotAir);
  const rAmple = resAmple.weeks[HA].rows.water.find(r => r.unitId === 'a-all');
  assert.deepStrictEqual([rAmple.soil.state, rAmple.soil.source], ['wet', 'account']);
  assert.deepStrictEqual([rAmple.call.run, rAmple.call.why, rAmple.call.inches], [true, 'refill', rMeterDry.call.inches], 'dry meter overrides ample-run wet account');

  // Soggy squeeze beside dry meter: hand squeeze beats both meter and account
  const resSoggyBeats = week(K.soil(ampleDryMeter, HA, JUN28, { zoneId: 'a-all', feel: 'soggy', at: at(JUN28) }), JUN28, hotAir);
  const rSoggy = resSoggyBeats.weeks[HA].rows.water.find(r => r.unitId === 'a-all');
  assert.deepStrictEqual([rSoggy.soil.state, rSoggy.soil.source], ['saturated', 'feel']);
  assert.deepStrictEqual([rSoggy.call.run, rSoggy.call.why, rSoggy.call.inches], [false, 'too-wet', 0], 'soggy squeeze beats dry meter');

  // Disputed skipped-vs-completed run, untimed run, or unknown-gallons run returns null and names past-water in notKnown
  const disputed = {
    ...dryRuns,
    reports: {
      ...dryRuns.reports,
      r2b: runRow('r2b', { job: 'r2', at: at('2027-06-27', '12:00'), entered: at('2027-06-27', '14:00'), status: 'Completed', elapsed: 30, source: 'Hydrawise' })
    }
  };
  assert.ok(week(disputed, JUN28, hotAir).notKnown[HA].includes('past-water'), 'disputed run leaves past-water unknown');

  const untimed = {
    ...dryRuns,
    reports: { ...dryRuns.reports, ru: runRow('ru', { at: 'bad-time', entered: at('2027-06-25', '12:00') }) }
  };
  assert.ok(week(untimed, JUN28, hotAir).notKnown[HA].includes('past-water'), 'untimed non-skipped run leaves past-water unknown');

  const noGallons = {
    ...baseBook,
    reports: { r1: runRow('r1', { elapsed: null, rate: null }) }
  };
  assert.ok(week(noGallons, JUN28, hotAir).notKnown[HA].includes('past-water'), 'unknown-inch run leaves past-water unknown');
});

t('#1012 leaf/sap tests and water test EC from labtests leave NO_PLACE and feed rules without mixing sap ppm into tissue %', () => {
  assert.deepStrictEqual(FW.NO_PLACE, ['leaf-count', 'full-run']);
  const JUN21 = '2027-06-21', JUN28 = '2027-06-28';
  const allBeds = [...new Set(here(HA, JUN28).map(o => o.bedId))];
  const cherryBeds = [...new Set(here(HA, JUN28).filter(o => F.moveCropOf(bare, o) === 'cherry').map(o => o.bedId))];
  const walkJun = (b, d) => here(HA, d).reduce((acc, o) => K.plant(acc, HA, d, {
    plantingId: o.plantingId,
    varietyId: o.varietyId,
    headScale: F.moveCropOf(bare, o) === 'tomato' ? 1 : 0,
    at: at(d)
  }), b);
  const baseBook = walkJun(walkJun({
    zones: { 'a-all': { id: 'a-all', gardenId: HA, name: 'House A', beds: allBeds } },
    dosatrons: { i1: { id: 'i1', name: 'Tank 1', ratio: 100, ec: 1.5, tanks: { a: { gallons: 5 } } } },
    fedBy: { [`garden:${HA}`]: 'i1' }
  }, JUN21), JUN28);

  // Fresh tissue test with high N rules out Stronger feed and leaves Drier beds alone
  const withHighN = {
    ...baseBook,
    labTests: [{
      id: 't-high-n', kind: 'tissue', date: '2027-06-10', gardenId: HA, bedIds: [],
      readings: [{ analyte: 'Total N', value: '6.2', unit: '%', method: '' }]
    }]
  };
  const resTissue = week(withHighN, JUN28, { houseAir: { [HA]: { highF: 86 } }, tissueRanges: { N: [3.5, 5.0] } });
  assert.strictEqual(resTissue.weeks[HA].move.ways.find(x => x.id === 'feed').ruledOut, 'Leaf or sap test shows nitrogen is already high.');
  assert.strictEqual(resTissue.weeks[HA].move.first.id, 'drier', 'high leaf N never blocks water');
  assert.ok(resTissue.weeks[HA].move.rests.includes('leafSapTest'));
  assert.ok(!resTissue.notKnown[HA].includes('leaf-test'));

  // Bed-scoped tissue test on cherry beds does not rule out full-size tomato feed
  const cherryOnly = {
    ...baseBook,
    labTests: [{
      id: 't-cherry', kind: 'tissue', date: '2027-06-10', gardenId: HA, bedIds: cherryBeds,
      readings: [{ analyte: 'N', value: '6.2', unit: '%', method: '' }]
    }]
  };
  const resCherry = week(cherryOnly, JUN28, { tissueRanges: { N: [3.5, 5.0] } });
  assert.strictEqual(resCherry.weeks[HA].move.ways.find(x => x.id === 'feed').ruledOut, '', 'cherry-bed tissue test must not rule out full-size tomato feed');

  // Newer bed-scoped cherry tissue test must NOT hide an older fresh high-N tissue test on full-size tomato beds
  const fullBeds = [...new Set(here(HA, JUN28).filter(o => F.moveCropOf(bare, o) === 'tomato').map(o => o.bedId))];
  const twoCropTissue = {
    ...baseBook,
    labTests: [
      { id: 't-full-high', kind: 'tissue', date: '2027-06-10', gardenId: HA, bedIds: fullBeds, readings: [{ analyte: 'N', value: '6.2', unit: '%', method: '' }] },
      { id: 't-cherry-ok', kind: 'tissue', date: '2027-06-20', gardenId: HA, bedIds: cherryBeds, readings: [{ analyte: 'N', value: '4.1', unit: '%', method: '' }] }
    ]
  };
  const resTwoCrop = week(twoCropTissue, JUN28, { tissueRanges: { N: [3.5, 5.0] } });
  assert.strictEqual(resTwoCrop.weeks[HA].move.ways.find(x => x.id === 'feed').ruledOut, 'Leaf or sap test shows nitrogen is already high.', 'newer cherry test must not hide full-size tomato high-N tissue test');
  assert.ok(resTwoCrop.weeks[HA].move.rests.includes('leafSapTest'));

  // Newer sap test must NOT displace a fresh dry-tissue high-N result
  const tissuePlusNewerSap = {
    ...baseBook,
    labTests: [
      { id: 't-full-high', kind: 'tissue', date: '2027-06-10', gardenId: HA, bedIds: fullBeds, readings: [{ analyte: 'N', value: '6.2', unit: '%', method: '' }] },
      { id: 't-sap-new', kind: 'sap', date: '2027-06-20', gardenId: HA, bedIds: [], readings: [{ analyte: 'N', value: '1200', unit: 'ppm', method: '' }] }
    ]
  };
  const resTissueAndSap = week(tissuePlusNewerSap, JUN28, { tissueRanges: { N: [3.5, 5.0] } });
  assert.strictEqual(resTissueAndSap.weeks[HA].move.ways.find(x => x.id === 'feed').ruledOut, 'Leaf or sap test shows nitrogen is already high.', 'newer sap test must not displace dry-tissue high-N test');
  assert.ok(resTissueAndSap.weeks[HA].tasks.some(x => x.kind === 'nutrient' && x.element === 'N' && x.act === 'reduce'), 'tissue task survives newer sap test');

  // Sap test (ppm) clears leaf-test from notKnown and NEVER compares ppm against % ranges
  const withSap = {
    ...baseBook,
    labTests: [{
      id: 't-sap', kind: 'sap', date: '2027-06-20', gardenId: HA, bedIds: [],
      readings: [{ analyte: 'N', value: '1200', unit: 'ppm', method: '' }]
    }]
  };
  const resSap = week(withSap, JUN28, { tissueRanges: { N: [3.5, 5.0] } });
  assert.ok(!resSap.notKnown[HA].includes('leaf-test'));
  assert.ok(resSap.weeks[HA].move.rests.includes('leafSapTest'));
  assert.strictEqual(resSap.weeks[HA].move.ways.find(x => x.id === 'feed').ruledOut, '', 'sap ppm must not be compared to dry-tissue % range');

  // Stale (>35 days) tissue test is ignored
  const staleTissue = {
    ...baseBook,
    labTests: [{
      id: 't-old', kind: 'tissue', date: '2027-05-15', gardenId: HA, bedIds: [],
      readings: [{ analyte: 'N', value: '6.2', unit: '%', method: '' }]
    }]
  };
  assert.ok(week(staleTissue, JUN28, { tissueRanges: { N: [3.5, 5.0] } }).notKnown[HA].includes('leaf-test'));

  // Fresh water test EC on House B bags: house-specific uS/cm divides by 1000, beats farm-wide, and reaches feed row
  const hbBase = {
    dosatrons: { i2: { id: 'i2', name: 'House B Tank', ratio: 100, ec: 2.0, tanks: { a: { gallons: 5 } } } },
    fedBy: { [`garden:${HB}`]: 'i2' }
  };
  const withHouseWater = {
    ...hbBase,
    labTests: [
      { id: 'w-farm', kind: 'water', date: '2027-06-01', gardenId: '', bedIds: [], readings: [{ analyte: 'EC', value: '0.2', unit: 'mS/cm', method: '' }] },
      { id: 'w-house', kind: 'water', date: '2027-01-15', gardenId: HB, bedIds: [], readings: [{ analyte: 'EC', value: '750', unit: 'uS/cm', method: '' }] }
    ]
  };
  const withFarmWater = {
    ...hbBase,
    labTests: [
      { id: 'w-farm', kind: 'water', date: '2027-06-01', gardenId: '', bedIds: [], readings: [{ analyte: 'EC', value: '0.2', unit: 'mS/cm', method: '' }] }
    ]
  };
  const resNoWater = week(hbBase, JUN28);
  const resFarmWater = week(withFarmWater, JUN28);
  const resHouseWater = week(withHouseWater, JUN28);
  assert.ok(resNoWater.notKnown[HB].includes('water-ec'));
  assert.ok(!resFarmWater.notKnown[HB].includes('water-ec'));
  assert.ok(!resHouseWater.notKnown[HB].includes('water-ec'));
  const ecOf = res => res.weeks[HB].rows.feed.find(f => f.unitId === 'i2').waterEC;
  assert.strictEqual(ecOf(resNoWater), undefined);
  assert.strictEqual(ecOf(resFarmWater), 0.2, 'farm-wide mS/cm water test reaches feed row');
  assert.strictEqual(ecOf(resHouseWater), 0.75, 'house-specific uS/cm converts to 0.75 mS/cm and beats farm-wide');

  const badWater = {
    ...hbBase,
    labTests: [
      { id: 'w-ppm', kind: 'water', date: '2027-06-01', gardenId: HB, bedIds: [], readings: [{ analyte: 'EC', value: '450', unit: 'ppm', method: '' }] },
      { id: 'w-stale', kind: 'water', date: '2026-06-01', gardenId: HB, bedIds: [], readings: [{ analyte: 'EC', value: '0.5', unit: 'mS/cm', method: '' }] }
    ]
  };
  const resBadWater = week(badWater, JUN28);
  assert.ok(resBadWater.notKnown[HB].includes('water-ec'), 'ppm and >12-month water tests are ignored');
  assert.strictEqual(ecOf(resBadWater), undefined);
});

t('#1012 weekForecast and weekOpts: keep earlier days of the week, reject stale forecasts, respect sign-in guard, and bare house still speaks', () => {
  // Build columnar NWS hourly weather for Mon 2027-06-21 through Sun 2027-06-27 (EDT = UTC-4)
  const hours = [];
  for (let d = 21; d <= 27; d++) {
    const sky = (d === 22 || d === 25) ? 10 : 55;
    for (let h = 0; h < 24; h++) {
      const ms = Date.UTC(2027, 5, d, h + 4, 0, 0);
      hours.push([new Date(ms).toISOString(), 64 + Math.sin((h / 24) * Math.PI) * 16, 62, sky, 0, 0]);
    }
  }
  const freshWx = {
    madeAt: '2027-06-24T10:00:00.000Z',
    received: '2027-06-24T11:30:00.000Z',
    cols: ['t', 'tempF', 'dewF', 'skyPct', 'popPct', 'rainIn'],
    hours
  };
  const nowThu = Date.parse('2027-06-24T13:00:00.000Z');
  const fc = FW.weekForecast(freshWx, '2027-06-24', { now: nowThu, timeZone: 'America/New_York' });
  assert.ok(fc && fc.days.length === 7, 'keeps Mon-Wed earlier days alongside Thu-Sun coming days');
  assert.strictEqual(fc.days.find(d => d.date === '2027-06-22').light, 'bright');
  assert.strictEqual(fc.dewRisk, true);
  assert.strictEqual(FW.weekForecast({ ...freshWx, madeAt: '2027-06-23T22:00:00.000Z' }, '2027-06-24', { now: nowThu }), null, 'issued >12h rejected');
  assert.strictEqual(FW.weekForecast({ ...freshWx, madeAt: '2027-06-24T05:00:00.000Z', received: '2027-06-24T06:00:00.000Z' }, '2027-06-24', { now: nowThu }), null, 'received >6h rejected');

  // Sign-in guard: walkDays() === null ignores live LRFClimateKit.W; live cache merges instead of dropping earlier cached days
  const prevCV = global.LRFClimateView, prevCK = global.LRFClimateKit, prevSvc = global.LRFService;
  try {
    global.LRFClimateView = { walkDays: () => null };
    global.LRFClimateKit = { W: freshWx };
    assert.deepStrictEqual(FW.weekOpts(bare, '2027-06-24', { now: nowThu }), {});

    // Populate liveWeekCache on Monday with Mon-Sun, then ask for Tuesday when live weather only has Thu-Sun;
    // asking for Thursday after must STILL keep cached Tuesday bright!
    const monWx = {
      madeAt: '2027-06-21T10:00:00.000Z',
      days: ['2027-06-21', '2027-06-22', '2027-06-23', '2027-06-24', '2027-06-25', '2027-06-26', '2027-06-27'].map(date => ({
        date, light: (date === '2027-06-22' || date === '2027-06-25') ? 'bright' : 'mixed', sun: (date === '2027-06-22' || date === '2027-06-25') ? 0.85 : 0.5
      }))
    };
    const thuWx = {
      madeAt: '2027-06-24T10:00:00.000Z',
      days: ['2027-06-24', '2027-06-25', '2027-06-26', '2027-06-27'].map(date => ({
        date, light: date === '2027-06-25' ? 'bright' : 'mixed', sun: date === '2027-06-25' ? 0.85 : 0.5
      }))
    };
    global.LRFService = { signIn: () => 'cache-test-farm' };
    let liveWx = monWx;
    global.LRFClimateView = { walkDays: () => ({ houses: {}, days: {}, weather: liveWx }) };
    FW.weekOpts(bare, '2027-06-21', { now: Date.parse('2027-06-21T13:00:00.000Z') });
    liveWx = thuWx;
    FW.weekOpts(bare, '2027-06-22', { now: nowThu });
    const afterEarlierAsk = FW.weekOpts(bare, '2027-06-24', { now: nowThu });
    assert.strictEqual(afterEarlierAsk.forecast.days.find(d => d.date === '2027-06-22')?.light, 'bright', 'asking for an earlier day must not erase cached Tuesday from liveWeekCache');
  } finally {
    global.LRFClimateView = prevCV;
    global.LRFClimateKit = prevCK;
    global.LRFService = prevSvc;
  }
  const optsOnlyWx = FW.weekOpts(bare, '2027-06-24', { climate: null, weather: { madeAt: freshWx.madeAt, days: [{ date: '2027-06-24', highF: 95, light: 'bright' }] }, now: nowThu });
  assert.strictEqual(optsOnlyWx.houseAir, undefined, 'outdoor forecast never fills houseAir');

  // Bare house with no meter, no forecast, no houseAir, no past water, no leaf test, no water EC names all of them and still speaks
  const bareRes = week(walked({}, DAY, 7.5), DAY);
  for (const k of ['forecast', 'house-air', 'soil-meter', 'past-water', 'leaf-test', 'water-ec']) {
    assert.ok(bareRes.notKnown[HA].includes(k), `bare house names missing ${k}`);
  }
  assert.strictEqual(bareRes.weeks[HA].move.kind, 'move');
});
/** An hour of a summer day on the farm's clock, four hours behind UTC. */
const farmHour = (day, hour) => Date.parse(at(day, '00:00')) + (hour + 4) * 3600000;
/** The weather as the greenhouse service hands it on: a row an hour from an hour of a day on, rain on Thursday from noon to 6 pm, rainToday inches from noon to 6 pm of the day itself, the rain that fell, and what was forecast for the hours gone by. */
const hourly = (day, { wet = 0.1, fell, passed, rainToday = 0, hour = 6 } = {}) => {
  const from = farmHour(day, hour), hours = Array.from({ length: 168 }, (_, i) => {
    const ms = from + i * 3600000, h = (hour + i) % 24, raining = ms >= farmHour(W26[3], 12) && ms < farmHour(W26[3], 18);
    return [new Date(ms).toISOString(), Math.round(68 + 12 * Math.sin((h - 9) / 12 * Math.PI)), 60, 40, 0, raining ? wet : i < 24 - hour && h >= 12 && h < 18 ? rainToday / 6 : 0];
  });
  return { madeAt: new Date(from).toISOString(), cols: ['t', 'tempF', 'dewF', 'skyPct', 'popPct', 'rainIn'], hours, ...(fell ? { fell } : {}), ...(passed ? { passed } : {}) };
};
const hourlyOpts = (weather, day) => ({ ...onDay(null), ...FW.weekOpts(bare, day, { climate: null, weather, earlierDays: [], now: Date.parse(weather.madeAt) + 1800000 }) });
t('the hourly forecast holds later vents through the day it is read on, whose first hours it no longer has (#1375)', () => {
  const walked = [JUN28, '2027-06-21'].reduce((b, d) => here(HA, d).reduce((acc, o) => K.plant(acc, HA, d, {
    plantingId: o.plantingId, varietyId: o.varietyId, headScale: F.moveCropOf(bare, o) === 'tomato' ? 1 : 0, at: at(d) }), b), { zones: {} });
  const eng = engOf(walked);
  /** The week's highest is 80° but for one afternoon, at 2 pm. */
  const way = (hot, day, hour = 8) => {
    const weather = hourly(day, { hour });
    if (hot) weather.hours.find(r => Date.parse(r[0]) === farmHour(hot, 14))[1] = 91;
    const opts = FW.weekOpts(eng, day, { climate: null, weather, earlierDays: [], now: Date.parse(weather.madeAt) + 1800000 });
    return FW.farmWeek(eng, day, opts).weeks[HA].move.ways.find(w => w.id === 'days').ruledOut;
  };
  assert.deepStrictEqual([way(null, JUN28), way('2027-07-03', JUN28), way(JUN28, JUN28)], ['', '91° is forecast on Saturday.', '91° is forecast today.']);
  assert.strictEqual(way('2027-07-05', '2027-07-01'), '', 'Thursday’s forecast reaches past the next walk, which judges its own days');
});
t('a house given its move keeps it when the heat that ruled out later vents has passed; a week not yet answered offers them again (#1375)', () => {
  const WED = '2027-06-30';
  const book = [JUN28, '2027-06-21'].reduce((b, d) => here(HA, d).reduce((acc, o) => K.plant(acc, HA, d, {
    plantingId: o.plantingId, varietyId: o.varietyId, headScale: F.moveCropOf(bare, o) === 'tomato' ? 1 : 0, at: at(d) }), b), { zones: {} });
  const days = (from, high) => ({ forecast: { days: W26.filter(d => d >= from).map(date => ({ date, light: 'mixed', highF: date === W26[1] ? high : 79 })) } });
  const firstOf = (b, d, high) => FW.farmWeek(engOf(b), d, days(d, high)).weeks[HA];
  const monday = firstOf(book, JUN28, 91);
  assert.strictEqual(monday.move.first.id, 'drier');
  const given = A.intendWeek(book, HA, JUN28, { ...monday, at: at(JUN28, '14:00') });
  assert.deepStrictEqual([firstOf(given, WED).move.first.id, firstOf(book, WED).move.first.id], ['drier', 'days']);
});
t('rain in the hourly forecast sizes an outside zone’s week and says so; when Thursday ends with none, Friday asks once for every zone that counted on it (#1429)', () => {
  const mondays = hourlyOpts(hourly(JUN28), JUN28), dry = hourlyOpts(hourly(JUN28, { wet: 0 }), JUN28);
  assert.strictEqual(mondays.forecast.days.find(d => d.date === W26[3]).rainIn, 0.6);
  const water = farmWater(monday28(), JUN28, mondays), without = farmWater(monday28(), JUN28, dry), south = rowOf(water, 'o1'), house = rowOf(water, 'a1');
  // 0.6 in of rain at the zone's 0.45 in an hour is 80 minutes less in the week, 11 or 12 a day
  const saved = rowOf(without, 'o1').thisWeek.minutesADay - south.thisWeek.minutesADay;
  assert.ok(saved === 11 || saved === 12, `${saved} minutes a day less`);
  assert.ok(south.why.some(w => w.kind === 'rain'), JSON.stringify(south.why));
  assert.deepStrictEqual([house.thisWeek, house.why.some(w => w.kind === 'rain')], [rowOf(without, 'a1').thisWeek, false], 'no rain is counted under cover');
  const book = yes28(monday28(), water), list = water.rows.filter(r => r.thisWeek.minutesARun).map(r => [r.zoneId, r.thisWeek.minutesARun, r.thisWeek.runsADay]);
  const ran = { ...book, reports: { ...book.reports, ...ranOn(W26.slice(0, 4), list) } };
  const missed = fell => needs(ran, JUL2, hourlyOpts(hourly(JUL2, { fell }), JUL2)).items.filter(i => i.kind === 'rainMissed');
  assert.deepStrictEqual(missed([{ date: W26[3], in: 0.58, from: 'estimate' }]), [], 'it came');
  assert.deepStrictEqual(missed(undefined), [], 'nothing is said of rain nobody has measured');
  const [ask, ...more] = missed([{ date: W26[3], in: 0, from: 'estimate' }]);
  assert.deepStrictEqual([more, ask.short, ask.fellBy], [[], 0.6, 'estimate']);
  assert.ok(ask.zones.length > 0 && ask.zones.every(z => z.gardenId === SOUTH) && ask.zones.some(z => z.zoneId === 'o1'), JSON.stringify(ask.zones.map(z => z.zoneId)));
  assert.strictEqual(missed([{ date: W26[3], in: 0, from: 'gauge' }])[0].fellBy, 'gauge');
  // the day was last seen in a forecast that had dropped its rain, and nothing has been measured since
  const dropped = hourlyOpts(hourly(JUL2), JUL2);
  dropped.forecast.days.unshift({ date: W26[3], rainIn: 0.1 });
  assert.deepStrictEqual(needs(ran, JUL2, dropped).items.filter(i => i.kind === 'rainMissed').map(i => [i.short, i.fellBy]), [[0.5, 'forecast']]);
});
t('the rain that fell goes over what was forecast for the days that have ended, and never over today or a day that is still to come (#1429)', () => {
  const read = (fell, earlierDays) => FW.weekForecast({ ...hourly(JUL2), fell }, JUL2, { now: Date.parse(at(JUL2)), timeZone: 'America/New_York', earlierDays }).days;
  const rainOn = (days, date) => days.find(d => d.date === date)?.rainIn;
  const said = [{ date: W26[3], light: 'dull', highF: 71, rainIn: 0.6 }];
  assert.deepStrictEqual(read([{ date: W26[3], in: 0.123456, from: 'estimate' }], said).find(d => d.date === W26[3]), { date: W26[3], light: 'dull', highF: 71, rainIn: 0.123, rainFrom: 'estimate' });
  assert.deepStrictEqual(read([{ date: W26[2], in: 0.4, from: 'gauge' }], []).find(d => d.date === W26[2]), { date: W26[2], rainIn: 0.4, rainFrom: 'gauge' }, 'a day this page never saw the forecast of');
  const never = read([{ date: JUL2, in: 9 }, { date: JUL3, in: 9 }, { date: JUN21_27[6], in: 9 }, { date: W26[3], in: -1 }, { date: W26[2], in: null }, { date: 'soon', in: 1 }, null], said);
  assert.deepStrictEqual([rainOn(never, JUL2), rainOn(never, JUL3), rainOn(never, JUN21_27[6]), rainOn(never, W26[3]), rainOn(never, W26[2])], [undefined, 0, undefined, 0.6, undefined]);
});
/** Friday, on a week approved Monday with 0.6 in of rain on Thursday: what ran to Thursday, and Friday's weather with none of it fallen, or what the case gives. */
const rainyWeek = (() => {
  const mondays = hourlyOpts(hourly(JUN28), JUN28), water = farmWater(monday28(), JUN28, mondays), book = yes28(monday28(), water);
  const list = water.rows.filter(r => r.thisWeek.minutesARun).map(r => [r.zoneId, r.thisWeek.minutesARun, r.thisWeek.runsADay]);
  const ran = { ...book, reports: { ...book.reports, ...ranOn(W26.slice(0, 4), list) } };
  const friday = (weather = {}) => hourlyOpts(hourly(JUL2, { fell: [{ date: W26[3], in: 0, from: 'estimate' }], ...weather }), JUL2);
  return { ran, friday };
})();
t('rain that comes half a day late counts from the morning it is forecast to the day after, so no zone is asked to run for Thursday’s (#1429)', () => {
  const { ran, friday } = rainyWeek, missed = (opts, day = JUL2, book = ran) => needs(book, day, opts).items.filter(i => i.kind === 'rainMissed');
  assert.strictEqual(missed(friday()).length, 1);
  const gone = (rain, hours) => [{ date: JUL2, in: rain, hours }], early = friday({ rainToday: 0.6 });
  assert.deepStrictEqual(missed(early), [], 'at 6 am all of it is still to come');
  assert.strictEqual(early.forecast.days.find(d => d.date === JUL2).rainIn, undefined, 'the day’s own total is not known until it has ended');
  assert.deepStrictEqual(missed(friday({ rainToday: 0.6, hour: 15, passed: gone(0.3, 15) })), [], 'at 3 pm half of it has gone by');
  assert.deepStrictEqual(missed(friday({ hour: 19, passed: gone(0.6, 19) })), [], 'at 7 pm all of it has');
  const saturday = passed => hourlyOpts(hourly(JUL3, { fell: [{ date: W26[3], in: 0, from: 'estimate' }], passed }), JUL3);
  assert.deepStrictEqual([missed(saturday(gone(0.6, 24)), JUL3), missed(saturday(gone(0.6, 5)), JUL3).length], [[], 1], 'the radar has not given Friday yet: only a day followed from its start stands in for it');
  // just after midnight the table is still the one read at 10 the evening before, which holds the last two of Friday's hours
  const evening = { ...onDay(null), ...FW.weekOpts(bare, JUL3, { climate: null, weather: hourly(JUL2, { hour: 22, passed: gone(0.6, 22), fell: [{ date: W26[3], in: 0, from: 'estimate' }] }), earlierDays: [], now: farmHour(JUL3, 0.1) }) };
  assert.deepStrictEqual(missed(evening, JUL3), []);
  // a dry evening says nothing of what fell in the morning: the rain the day was counted with stands
  const countedOn = structuredClone(ran);
  A.approvalOf(countedOn, JUL2).days.find(d => d.date === JUL2).rainIn = 0.6;
  assert.deepStrictEqual([missed(friday(), JUL2, countedOn), missed(friday({ hour: 0, rainToday: 0.1 }), JUL2, countedOn)], [[], []], 'nor does a table read at midnight, with the whole day in it');
});
t('one more zone approved in midweek leaves the days that have ended as the week counted them, so the rain that did not come stays one cause and a Leave it stands (#1429)', () => {
  const { ran, friday } = rainyWeek, before = needs(ran, JUL2, friday()).items.find(i => i.kind === 'rainMissed');
  const left = A.answerOneOff(ran, SOUTH, JUL2, { zoneId: 'o1', reason: before.reason, on: before.on, fate: 'declined', minutes: 0, at: at(JUL2) });
  const again = A.approveWeek(left, JUL2, { ...farmWater(left, JUL2, friday()).approval, by: 'Farm', at: at(JUL2) });
  const after = needs(again, JUL2, friday()).items;
  assert.deepStrictEqual(after.map(i => [i.reason, i.short, i.zones.map(z => z.zoneId)]), [[before.reason, 0.6, before.zones.map(z => z.zoneId).filter(id => id !== 'o1')]]);
});
t('a run approved for rain that did not come says so when the figure is put right and it had come (#1429)', () => {
  const { ran, friday } = rainyWeek, asked = needs(ran, JUL2, friday()).items.find(i => i.kind === 'rainMissed');
  const yes = A.answerOneOff(ran, SOUTH, JUL2, { zoneId: 'o1', reason: asked.reason, on: asked.on, fate: 'approved', minutes: 40, at: at(JUL2) });
  const read = (fell, book = yes) => needs(book, JUL2, friday({ fell })).items.filter(i => i.zones.some(z => z.answer)).map(i => [i.short, i.fellBy, i.came]);
  const thursday = inches => [{ date: W26[3], in: inches, from: 'estimate' }];
  assert.deepStrictEqual(read(thursday(0)), [[0.6, 'estimate', false]]);
  assert.deepStrictEqual(read(thursday(0.7)), [[null, 'estimate', true]]);
  assert.deepStrictEqual(read([]), [[null, null, false]], 'nobody has measured it');
  assert.deepStrictEqual(read(thursday(0.546)), [[0.05, 'estimate', false]], 'short by a hair more than is let pass');
  // one more zone approved leaves what the yes was for; the approval taken back takes that with it, and then nothing is said of the rain
  const anew = book => A.approveWeek(book, JUL2, { ...farmWater(book, JUL2, friday({ fell: thursday(0.1) })).approval, by: 'Farm', at: at(JUL2, '16:00') });
  const back = A.undoApproval(yes, JUL2, { at: at(JUL2, '15:00') }), unsaid = [[null, null, false]];
  assert.deepStrictEqual([read(thursday(0.6), anew(yes)), read(thursday(0.7), back), read(thursday(0.1), anew(back)), read(thursday(0.7), anew(back))], [[[null, 'estimate', true]], unsaid, unsaid, unsaid]);
  assert.deepStrictEqual(read(thursday(0), A.undoApproval(anew(yes), JUL2, { at: at(JUL2, '17:00') })), [[0.6, 'estimate', false]], 'the zones still waiting say how much was short, beside one approved before');
});
finished = true;
