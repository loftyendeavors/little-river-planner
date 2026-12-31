'use strict';
/* The joined-up check (#1011): one steering move a house a week, said the same by every part.
 *
 * One walk goes into the made-up farm. The engine's move, the climate targets, the water row, To do, the summary and the season
 * record written from it and read back must all name the same move. If two parts disagree, nothing merges. Later steps of the
 * steering work add their part here (docs/ROADMAP.md §2).
 *
 * What each part is read from:
 *   the engine      week.move { kind, lead, first, ways, off } (farmcore.houseMove); only kind 'move' acts
 *   Climate         week.rows.climate, against the same house at the same age and light with nothing steering
 *   Water           each zone's last run (rows.water timing.lean) and its sized week (valves thisWeek.sizing.steerWeek)
 *   Feed            each source's layers.lean and dial
 *   To do           week.tasks of kind 'move', with the move's id
 *   the summary     farmcore.digest
 *   the record      advicelog.intendWeek: intent.move { id, lever, crop, dir }, null for a week with no move
 *   Water's season  waterseason.collectHouseSeason, which reads that record
 *   Climate's page  houseweek.say: the move, where it acts, and the air shown for the week
 *   Scout           houseweek.told: the record it explains, and houseweek.whatIf, which asks the model again and leaves the plan alone
 *
 * The last part (#1178) is the other way round: each answer the grower gives on the walk, kept as the walk keeps it, reaches that one
 * move, and farmweek.walkAsks says what is still worth asking.
 *
 * usage: node one_move_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const [app, planFile] = process.argv.slice(2);
const results = [];
let finished = false;
const t = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) { results.push({ name, ok: false, detail: String(e && e.message || e).slice(0, 500) }); }
};
process.on('exit', () => {
  const failed = results.filter(r => !r.ok).map(r => ({ name: r.name, detail: r.detail }));
  const passed = results.length - failed.length;
  if (!finished) failed.push({ name: 'the test ran to its end' });
  console.log(JSON.stringify({ passed, of: results.length, failed }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), F = req('farmcore.js'), A = req('advicelog.js'), K = req('walklog.js'), FW = req('farmweek.js'), M = req('merge.js'), WS = req('waterseason.js'), HW = req('houseweek.js');
const SH = require('./plan_shape.cjs');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const HA = 'g-house-a', HB = 'g-house-b';
const JUN7 = '2027-06-07', JUN14 = '2027-06-14', JUN21 = '2027-06-21', JUN28 = '2027-06-28', JUL5 = '2027-07-05';
const BRIGHT = '2027-07-01';
const SUN = 0.6;   // the light the issue's example was worked out at: House A 63.7 / 73 °F, House B 65.4 / 77.1 °F
const at = (day, time = '13:00') => `${day}T${time}:00.000Z`;
const planOf = (book, base = plan) => ({ ...base, lrfNext: { ...(base.lrfNext || {}), waterFeed: book } });
const engOf = (book, base) => E.create(planOf(book, base), Lib);
const steered = (eng, g, day) => F.units(eng, g, day).climate.occupants.filter(o => F.moveCropOf(eng, o));

// ── the houses' valves ──
const zone = (id, gardenId, beds) => ({ id, gardenId, name: id, beds });
const ZONES = {
  shared: { 'a-all': zone('a-all', HA, ['house-a-1', 'house-a-2', 'house-a-3', 'house-a-4']) },
  apart: { 'a-full': zone('a-full', HA, ['house-a-1', 'house-a-2', 'house-a-3']), 'a-cherry': zone('a-cherry', HA, ['house-a-4']) },
  houseB: { 'b-cuke': zone('b-cuke', HB, ['house-b-1']), 'b-pepper': zone('b-pepper', HB, ['house-b-2']) }
};
const bookOf = zones => ({ zones: { ...zones } });
const forecast = day => ({ sun: SUN, days: Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(day), i))).map(date => ({ date, light: date === BRIGHT ? 'bright' : 'mixed', et0In: 0.18 })) });

// ── a walk, kept as the walk keeps it ──
/** crops: { tomato: { look: 1, signs: ['curl', 'pale'], stems: [10, 10] }, … }. The slider and signs go on marked plant 1, stems on 2 and 3. */
function walk(book, g, day, crops, base) {
  const eng = engOf(book, base);
  return steered(eng, g, day).reduce((b, o) => {
    const said = crops[F.moveCropOf(eng, o)] || crops[o.cropId];
    if (!said) return b;
    const row = { plantingId: o.plantingId, varietyId: o.varietyId, at: at(day) };
    let next = b;
    if (said.look !== undefined || said.signs || said.newClusters !== undefined) next = K.plant(next, g, day, { ...row, headScale: said.look, signs: said.signs, newClusters: said.newClusters });
    (said.stems || []).forEach((headMm, i) => { next = K.plant(next, g, day, { ...row, plant: i + 2, headMm }); });
    return next;
  }, book);
}
const LUSH = { look: 1 }, LEAN = { look: -1 }, EVEN = { look: 0 };

// ── the week, by the whole path or with a reading the plan has no place for yet ──
const farmWeek = (book, day, base) => FW.farmWeek(engOf(book, base), day, { forecast: forecast(day) });
/** The house's own high and light reach the engine end to end only with #1012: until then they are handed to weekPlan with the rest of what the book holds. */
function weekWith(book, g, day, more) {
  const eng = engOf(book);
  const walks = K.walks(book, g).filter(w => w.date <= day).map(K.checkinOf);
  return F.weekPlan({ engine: eng, gardenId: g, date: day, checkin: walks.find(w => w.date === day), checkins: walks.filter(w => w.date < day), forecast: forecast(day), ...more });
}
/** Approving the week keeps its move, as a screen will. */
function approve(book, g, day, w, time = '14:00') {
  const read = w.read ? A.readWeek(book, g, day, { walk: `${g}|${day}`, plants: w.read.plants.length, score: w.read.score, balance: w.read.balance, at: at(day, time) }) : book;
  return JSON.parse(JSON.stringify(A.intendWeek(read, g, day, { ...w, at: at(day, time) })));
}
const intentOf = (book, g, day) => book.weeks[A.keyOf(g, day)].intent;

// ── what each part says ──
const baseline = (eng, w) => F.climateFor(F.units(eng, w.gardenId, w.date).climate, { sun: SUN });
const round = n => Number(n.toFixed(1));
const air = (eng, w) => {
  const flat = baseline(eng, w), now = w.rows.climate;
  return { night: round(now.night.target - flat.night.target), day: round(now.day.target - flat.day.target) };
};
const watered = (w, valves) => [...new Set(w.rows.water.filter(z => z.timing && z.timing.lean).map(z => z.unitId)
  .concat((valves || []).filter(v => v.thisWeek.sizing && v.thisWeek.sizing.steerWeek).map(v => v.zoneId)))];
const fed = w => w.rows.feed.filter(f => (f.layers && f.layers.lean) || (f.task && f.task.reason === 'steering')).map(f => f.unitId);
const toDo = w => w.tasks.filter(x => x.kind === 'move').map(x => x.id);
const said = w => {
  const d = F.digest(w, { night: w.rows.climate.night.target, day: w.rows.climate.day.target });
  return `${d.headline}. ${d.say.plant}. ${d.say.action}`.toLowerCase();
};
/** The steers Water's season draws, each once, whichever of the house's zones it is drawn on. */
const seasonTitles = (book, g, day) => {
  const { zones } = WS.collectHouseSeason(engOf(book), g, { today: day, year: 2027 });
  return [...new Map(zones.flatMap(z => z.steers).map(s => [s.week + s.title, { week: s.week, title: s.title }])).values()];
};
const climatePage = (w, more) => HW.say({ week: w, notKnown: [], ...more });
const labelsOf = w => w.move.ways.map(x => x.label.toLowerCase());

/** Every part names the move `id`, and no other part leans. want: { id, crop, dir, air: { night, day }, water: [zone ids] }. */
function sayTheSame(book, g, day, w, valves, want) {
  const eng = engOf(book), move = w.move, first = move.first;
  assert.deepStrictEqual([move.kind, first && first.id, move.lead && move.lead.crop, move.lead && move.lead.dir], ['move', want.id, want.crop, want.dir], 'the engine');
  assert.deepStrictEqual(air(eng, w), want.air || { night: 0, day: 0 }, `Climate, for ${first.label}`);
  if (first.lever === 'climate') {
    const inWords = Number((/(\d+)\s*°/.exec(first.how) || [])[1]);
    assert.strictEqual(inWords, Math.max(Math.abs(want.air.night), Math.abs(want.air.day)), `the words ("${first.how}") and the target give one figure`);
  }
  assert.deepStrictEqual(watered(w, valves), want.water || [], `Water, for ${first.label}`);
  assert.deepStrictEqual(fed(w), [], `Feed, for ${first.label}`);
  assert.deepStrictEqual(toDo(w), first.lever === 'hand' ? [want.id] : [], `To do, for ${first.label}`);
  const words = said(w);
  assert.ok(words.includes(first.label.toLowerCase()), `the summary names ${first.label}: ${words}`);
  assert.ok(!labelsOf(w).some(x => x !== first.label.toLowerCase() && words.includes(x)), `the summary names no other way: ${words}`);
  const page = climatePage(w);
  assert.deepStrictEqual([page.title, page.air.night, page.air.day], [`${first.label}, ${{ climate: 'on the air', water: 'on the water', feed: 'in the feed', hand: 'by hand' }[first.lever]}`, w.rows.climate.night.target, w.rows.climate.day.target], 'Climate’s page');
  assert.ok(page.says.some(x => x.startsWith(first.how.replace(/\.$/, ''))), `Climate’s page says how: ${page.says}`);
  const kept = approve(book, g, day, w);
  assert.deepStrictEqual(intentOf(kept, g, day).move, { id: want.id, lever: first.lever, crop: want.crop, dir: want.dir }, 'the record');
  assert.deepStrictEqual(seasonTitles(kept, g, day).filter(s => s.week === A.weekOf(day)).map(s => s.title), [first.label], 'Water’s season');
  const shape = SH.check(planOf(kept));
  assert.deepStrictEqual([shape.unknown, shape.wrong], [[], []], 'the kept move is in the plan’s shape');
  return kept;
}
/** A week with no move: every part stays at age and light, and the record keeps none. */
function changesNothing(book, g, day, w, valves, kind) {
  assert.strictEqual(w.move.kind, kind, 'the engine');
  assert.deepStrictEqual(air(engOf(book), w), { night: 0, day: 0 }, 'Climate');
  assert.deepStrictEqual([watered(w, valves), fed(w), toDo(w)], [[], [], []], 'Water, Feed and To do');
  assert.ok(!labelsOf(w).some(x => said(w).includes(x)), `the summary offers no move: ${said(w)}`);
  assert.ok(!labelsOf(w).some(x => climatePage(w).title.toLowerCase().includes(x)), `Climate’s page offers no move: ${climatePage(w).title}`);
  const kept = approve(book, g, day, w);
  assert.strictEqual(intentOf(kept, g, day).move, null, 'the record');
  assert.deepStrictEqual(seasonTitles(kept, g, day).filter(s => s.week === A.weekOf(day)), [], 'Water’s season');
  return kept;
}
/** The same crops read the same way on each Monday, each week worked out and approved in its turn. */
function season(book, g, weeks, base) {
  return weeks.reduce((state, [day, crops, step]) => {
    const walked = crops ? walk(state, g, day, crops, base) : state;
    const got = farmWeek(walked, day, base);
    return (step && step(walked, day, got.weeks[g], got.valves[g])) || approve(walked, g, day, got.weeks[g]);
  }, book);
}
const reason = (w, id) => (w.move.ways.find(x => x.id === id) || {}).ruledOut;

// ── one move, said by every part ──
t('a climate move: full size Lush a second week in House A gives Warmer days, and every part says so', () => {
  season(bookOf(ZONES.shared), HA, [
    [JUN21, { tomato: LUSH, cherry: EVEN }],
    [JUN28, { tomato: LUSH, cherry: EVEN }, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'days', crop: 'tomato', dir: 1, air: { night: 0, day: 3 } })]
  ]);
});
t('a night move: peppers Lush a second week in House B give Warmer nights, 3° by night and the days unchanged', () => {
  season(bookOf(ZONES.houseB), HB, [
    [JUN21, { pepper: LUSH, cucumber: EVEN }],
    [JUN28, { pepper: LUSH, cucumber: EVEN }, (b, day, w, v) => sayTheSame(b, HB, day, w, v, { id: 'nights', crop: 'pepper', dir: 1, air: { night: 3, day: 0 } })]
  ]);
});
t('the issue’s example, June 28: Lush a second week with the house at 86° gives Drier beds, 63.7° and 73° stay, and the next bright day is skipped', () => {
  let book = walk(bookOf(ZONES.shared), HA, JUN21, { tomato: LUSH, cherry: EVEN });
  book = walk(book, HA, JUN28, { tomato: LUSH, cherry: EVEN });
  const w = weekWith(book, HA, JUN28, { houseAir: { highF: 86 } });
  assert.match(reason(w, 'days'), /86/);
  assert.deepStrictEqual(w.move.first.lands, { where: 'water', zoneId: 'a-all', days: [BRIGHT] });
  assert.deepStrictEqual([w.rows.climate.night.target, w.rows.climate.day.target], [63.7, 73]);
  const sized = FW.sizeWeek({ date: JUN28, week: w, startLevel: 80, forecastDays: forecast(JUN28).days.map(d => ({ date: d.date, etcIn: 0.18, rainIn: 0 })) }, { id: 'a-all', kind: 'house', tawIn: 1.5, refill: 60, inPerHour: 0.262, minutesARun: 14, runsADay: 3, maxMinutes: 30 });
  assert.deepStrictEqual([sized.steerWeek, sized.skipDays], [true, [BRIGHT]]);
  sayTheSame(book, HA, JUN28, w, null, { id: 'drier', crop: 'tomato', dir: 1, water: ['a-all'] });
});
t('Climate’s page: the grower’s own lever stands over the move, one that asks for the same does not, and a house nothing can be said of is shown no air', () => {
  const two = (g, zones, crops) => walk(walk(bookOf(zones), g, JUN21, crops), g, JUN28, crops);
  const [a, b] = [farmWeek(two(HA, ZONES.shared, { tomato: LUSH, cherry: EVEN }), JUN28).weeks[HA], farmWeek(two(HB, ZONES.houseB, { pepper: LUSH, cucumber: EVEN }), JUN28).weeks[HB]];
  const own = (w, lean, speed = 0) => climatePage(w, { steer: { lean, speed } });
  assert.deepStrictEqual([own(a, 1).title, own(a, -1).title, own(a, 1, 1).title, own(a, 2).title, own(a, -1).air, own(b, 1).title], ['Warmer days, on the air', 'On your setting', 'On your setting', 'On your setting', null, 'On your setting']);
  const page = climatePage(b);
  assert.deepStrictEqual([page.air.night, page.air.from.night, page.air.day, page.air.from.day], [68.4, 65.4, 77.1, null]);
  assert.ok(page.says.includes('The cucumbers get it too.'), String(page.says));
  const eng = engOf(two(HB, ZONES.houseB, { pepper: LUSH, cucumber: EVEN })), named = HW.say(HW.weekOf(eng, FW.farmWeek(eng, JUN28, { forecast: forecast(JUN28) }), HB, JUN28));
  assert.ok(named.air && named.says.some(x => /^Basil has no climate figures yet/.test(x)), `a crop with no figures is named: ${named.says}`);
  const once = engOf(walk(bookOf(ZONES.shared), HA, JUN21, { tomato: LUSH, cherry: EVEN })), later = HW.say(HW.weekOf(once, FW.farmWeek(once, JUN28, { forecast: forecast(JUN28) }), HA, JUN28));
  assert.ok(later.title === 'Not walked yet this week' && later.air.from.day === null, `a week not walked yet: ${JSON.stringify(later)}`);
  const never = farmWeek(bookOf(ZONES.shared), JUN28).weeks[HA];
  assert.deepStrictEqual([climatePage(never), climatePage(a, { silent: 'Not read' }), climatePage(null, { notKnown: ['steered-crop'] })].map(x => [x.title, x.air]), [['We can\'t tell how they\'re doing', null], ['No advice now', null], ['No advice for these crops', null]]);
});
t('a hand move: cucumbers Lean a second week give Pick smaller, on To do, and nothing else moves', () => {
  season(bookOf(ZONES.houseB), HB, [
    [JUN21, { pepper: EVEN, cucumber: LEAN }],
    [JUN28, { pepper: EVEN, cucumber: LEAN }, (b, day, w, v) => sayTheSame(b, HB, day, w, v, { id: 'small', crop: 'cucumber', dir: -1 })]
  ]);
});
t('three days, then back: Warmer days for cucumbers is three dated days, not the week', () => {
  // the outlook holds a house with a crop the engine does not steer, so the basil is left out
  const base = { ...plan, plantings: plan.plantings.filter(p => p.bedId !== 'house-b-3') };
  const same = { pepper: EVEN, cucumber: LEAN };
  const book = walk(season(bookOf(ZONES.houseB), HB, [[JUN7, same], [JUN14, same]], base), HB, JUN21, same, base);
  const eng = engOf(book, base);
  // at the light the other cases use (0.6) the day already stands at 77.1° and the peppers' limit of 80° takes a tenth off: that is the second half
  const outlook = sun => FW.climateOutlook(eng, HB, JUN21, forecast(JUN21).days.map(d => ({ date: d.date, sun })), { forecast: { ...forecast(JUN21), sun } });
  const mixed = 0.5, out = outlook(mixed);
  assert.deepStrictEqual(out.map(d => d.status), Array(7).fill('preview'));
  const flat = (d, sun) => F.climateFor(F.units(eng, HB, d).climate, { sun }).day.target;
  const farm = FW.farmWeek(eng, JUN21, { forecast: forecast(JUN21) }), shown = d => HW.say(HW.weekOf(eng, farm, HB, d));
  const [monday, friday] = [shown(JUN21), shown('2027-06-25')];
  const again = engOf(walk(book, HB, '2027-06-24', same, base), base), thursday = HW.say(HW.weekOf(again, FW.farmWeek(again, '2027-06-24', { forecast: forecast('2027-06-24') }), HB, '2027-06-24'));
  assert.ok(thursday.says.some(x => x.startsWith('Those days are over')), `read again after its days, Climate’s page still says they are over: ${JSON.stringify(thursday)}`);
  assert.ok(monday.air.day > friday.air.day && friday.air.day === flat('2027-06-25', SUN) && friday.says.some(x => x.startsWith('Those days are over')), `Climate’s page goes back after three days: ${JSON.stringify([monday, friday])}`);
  assert.deepStrictEqual(out.map(d => round(d.dayF - flat(d.date, mixed))), [3, 3, 3, 0, 0, 0, 0]);
  assert.deepStrictEqual(outlook(SUN).map(d => d.dayF).slice(0, 4), [80, 80, 80, 77.1], 'never over the peppers’ limit');
  assert.match(farmWeek(book, JUN21, base).weeks[HB].move.first.how, /^2\.9° warmer for 3 days/, 'and the words say what is left');
});

// ── no move changes nothing ──
t('a wait: the same reading with no walk the week before changes nothing anywhere', () => {
  const book = walk(bookOf(ZONES.shared), HA, JUN28, { tomato: LUSH, cherry: EVEN });
  const got = farmWeek(book, JUN28);
  changesNothing(book, HA, JUN28, got.weeks[HA], got.valves[HA], 'watch');
});
t('every crop Balanced: no move, and nothing changes', () => {
  const book = walk(bookOf(ZONES.shared), HA, JUN28, { tomato: EVEN, cherry: EVEN });
  const got = farmWeek(book, JUN28);
  changesNothing(book, HA, JUN28, got.weeks[HA], got.valves[HA], 'none');
});
t('crops that pull apart: full size Lush and cherries Lean leave the shared air alone; full size’s own valve moves and the cherries’ does not', () => {
  season(bookOf(ZONES.apart), HA, [
    [JUN21, { tomato: LUSH, cherry: LEAN }],
    [JUN28, { tomato: LUSH, cherry: LEAN }, (b, day, w, v) => {
      assert.match(reason(w, 'days'), /cherr/i);
      return sayTheSame(b, HA, day, w, v, { id: 'drier', crop: 'tomato', dir: 1, water: ['a-full'] });
    }]
  ]);
});
t('crops that pull apart on one valve: the air and the water are both out, so the move is by hand', () => {
  season(bookOf(ZONES.shared), HA, [
    [JUN21, { tomato: LUSH, cherry: LEAN }],
    [JUN28, { tomato: LUSH, cherry: LEAN }, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'more', crop: 'tomato', dir: 1 })]
  ]);
});

// ── a move that did not answer ──
t('Cooler days did not answer: it is ruled out with its week named, and the next way comes up', () => {
  season(bookOf(ZONES.shared), HA, [
    [JUN7, { tomato: LEAN, cherry: EVEN }],
    [JUN14, { tomato: LEAN, cherry: EVEN }, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'close', crop: 'tomato', dir: -1, air: { night: 0, day: -3 } })],
    [JUN21, { tomato: LEAN, cherry: EVEN }, (b, day, w, v) => {
      assert.match(reason(w, 'close'), /June 14/);
      return sayTheSame(b, HA, day, w, v, { id: 'fewer', crop: 'tomato', dir: -1 });
    }]
  ]);
});
t('three weeks running where each move fails: the third way comes up and the first does not return; a slow move is not judged after one walk', () => {
  const same = { tomato: LUSH, cherry: EVEN };
  const more = (b, day, w, v) => {
    assert.match(reason(w, 'days'), /June 14/);
    assert.match(reason(w, 'drier'), /June 21/);
    return sayTheSame(b, HA, day, w, v, { id: 'more', crop: 'tomato', dir: 1 });
  };
  season(bookOf(ZONES.shared), HA, [
    [JUN7, same, (b, day, w, v) => changesNothing(b, HA, day, w, v, 'watch')],
    [JUN14, same, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'days', crop: 'tomato', dir: 1, air: { night: 0, day: 3 } })],
    [JUN21, same, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'drier', crop: 'tomato', dir: 1, water: ['a-all'] })],
    [JUN28, same, more],
    [JUL5, same, more]
  ]);
});
t('every way tried and failed: stuck, nothing changes, and each way says when it was tried', () => {
  const same = { pepper: LUSH, cucumber: EVEN };
  season(bookOf(ZONES.houseB), HB, [
    [JUN7, same],
    [JUN14, same, (b, day, w, v) => sayTheSame(b, HB, day, w, v, { id: 'nights', crop: 'pepper', dir: 1, air: { night: 3, day: 0 } })],
    [JUN21, same, (b, day, w, v) => sayTheSame(b, HB, day, w, v, { id: 'bagdry', crop: 'pepper', dir: 1, water: ['b-pepper'] })],
    [JUN28, same, (b, day, w, v) => {
      assert.match(reason(w, 'nights'), /June 14/);
      assert.match(reason(w, 'bagdry'), /June 21/);
      return changesNothing(b, HB, day, w, v, 'stuck');
    }]
  ]);
});
t('three weeks of failures with thick stems measured each week: the stems of Lush weeks do not become the plants’ normal, so the third way still comes up', () => {
  const same = { tomato: { look: 1, stems: [14, 14] }, cherry: EVEN };
  season(bookOf(ZONES.shared), HA, [
    [JUN7, same, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'days', crop: 'tomato', dir: 1, air: { night: 0, day: 3 } })],
    [JUN14, same, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'drier', crop: 'tomato', dir: 1, water: ['a-all'] })],
    [JUN21, same, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'more', crop: 'tomato', dir: 1 })],
    [JUN28, same, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'more', crop: 'tomato', dir: 1 })]
  ]);
  // plantings with no variety chosen, as the planting card allows: the walk keeps none with their readings
  const plain = { ...plan, plantings: plan.plantings.map(p => (steered(engOf({}), HA, JUN28).some(o => o.plantingId === p.id && F.moveCropOf(engOf({}), o) === 'tomato') ? { ...p, varietyId: null } : p)) };
  season(bookOf(ZONES.shared), HA, [[JUN7, same], [JUN14, same], [JUN21, same, (b, day, w) => { assert.deepStrictEqual([w.move.kind, w.move.first && w.move.first.id], ['move', 'more']); }]], plain);
});
t('Drier beds skips one bright day a week: read again after it was skipped, it does not skip a second; first asked for on Thursday, it skips Friday', () => {
  const bright = ['2027-06-22', '2027-06-25'], thursday = '2027-06-24', cherry = EVEN;
  const skips = (book, day) => {
    const eng = engOf(book), walks = K.walks(book, HA).map(K.checkinOf);
    const inWeek = w => A.weekOf(w.date) === A.weekOf(day);
    const w = F.weekPlan({ engine: eng, gardenId: HA, date: day, checkin: walks.find(x => x.date === day), checkins: walks.filter(x => !inWeek(x)), sameWeek: walks.filter(inWeek), houseAir: { highF: 86 },
      forecast: { sun: SUN, days: Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(JUN21), i))).map(date => ({ date, light: bright.includes(date) ? 'bright' : 'mixed' })) } });
    return [w.move.first && w.move.first.id, w.move.first && w.move.first.lands.days];
  };
  const again = [JUN14, JUN21, thursday].reduce((b, day) => walk(b, HA, day, { tomato: LUSH, cherry }), bookOf(ZONES.shared));
  assert.deepStrictEqual([skips(again, JUN21), skips(again, thursday)], [['drier', [bright[0]]], ['drier', [bright[0]]]]);
  const later = walk(walk(bookOf(ZONES.shared), HA, JUN21, { tomato: LUSH, cherry }), HA, thursday, { tomato: { look: 1, signs: ['curl', 'pale'] }, cherry });
  assert.deepStrictEqual([skips(later, JUN21), skips(later, thursday)], [[null, null], ['drier', [bright[1]]]]);
});
t('a problem logged with no plant ever read moves nothing: the summary cannot tell, so no part acts', () => {
  const book = [JUN21, JUN28].reduce((b, day) => K.problem(b, HA, day, { code: 'bullish', at: at(day) }), bookOf(ZONES.shared));
  const got = farmWeek(book, JUN28), w = got.weeks[HA];
  assert.strictEqual(F.digest(w).status, 'cant-tell');
  changesNothing(book, HA, JUN28, w, got.valves[HA], 'none');
});
t('three warm days are three from the first reading of the week: read again on Thursday they do not start over', () => {
  const same = { pepper: EVEN, cucumber: LEAN }, thursday = '2027-06-24';
  const base = { ...plan, plantings: plan.plantings.filter(p => p.bedId !== 'house-b-3') };
  const monday = walk(season(bookOf(ZONES.houseB), HB, [[JUN7, same], [JUN14, same]], base), HB, JUN21, same, base);
  const days = [JUN21, '2027-06-22', '2027-06-23'];
  assert.deepStrictEqual(farmWeek(monday, JUN21, base).weeks[HB].move.first.lands.days, days);
  const again = walk(monday, HB, thursday, same, base), w = farmWeek(again, thursday, base).weeks[HB];
  assert.deepStrictEqual([w.date, w.move.first.id, w.move.first.lands.days], [thursday, 'wide', days]);
  assert.deepStrictEqual(air(engOf(again, base), w), { night: 0, day: 0 }, 'by Thursday the air is back');
  assert.strictEqual(F.digest(w).approve, true, 'the week’s move can still be kept');
});
t('once the crop has read Balanced, a move that failed before may be tried again', () => {
  const same = { tomato: LUSH, cherry: EVEN };
  season(bookOf(ZONES.shared), HA, [
    [JUN7, same],
    [JUN14, same],
    [JUN21, { tomato: EVEN, cherry: EVEN }],
    [JUN28, same],
    [JUL5, same, (b, day, w, v) => sayTheSame(b, HA, day, w, v, { id: 'days', crop: 'tomato', dir: 1, air: { night: 0, day: 3 } })]
  ]);
});
t('a move with no walk after it is not judged, and a week without a walk changes nothing', () => {
  const same = { tomato: LUSH, cherry: EVEN };
  season(bookOf(ZONES.shared), HA, [
    [JUN7, same],
    [JUN14, same],
    [JUN21, null, (b, day, w, v) => {
      assert.ok(!w.move.ways.some(x => /June 14/.test(x.ruledOut)), 'Warmer days is not called a failure');
      return changesNothing(b, HA, day, w, v, 'none');
    }]
  ]);
});
t('a week he did not approve keeps no move, so nothing is ruled out by it', () => {
  let book = bookOf(ZONES.shared);
  for (const day of [JUN7, JUN14, JUN21]) book = walk(book, HA, day, { tomato: LUSH, cherry: EVEN });
  const got = farmWeek(book, JUN21);
  sayTheSame(book, HA, JUN21, got.weeks[HA], got.valves[HA], { id: 'days', crop: 'tomato', dir: 1, air: { night: 0, day: 3 } });
});

t('Water’s season judges a kept move as the engine does: No change for one that is ruled out, Worked for one after which the crop read Balanced', () => {
  const same = { tomato: LUSH, cherry: EVEN };
  const book = season(bookOf(ZONES.shared), HA, [[JUN7, same], [JUN14, same], [JUN21, same], [JUN28, { tomato: EVEN, cherry: EVEN }]]);
  const steers = WS.collectHouseSeason(engOf(book), HA, { today: JUN28, year: 2027 }).zones[0].steers;
  assert.deepStrictEqual(steers.map(s => [s.title, s.verdict]), [['Warmer days', 'No change'], ['Drier beds', 'Worked']]);
});

// ── a stem check beside the slider ──
const TWO_SIGNS = ['curl', 'pale'];
t('a stem check that disagrees with the slider is said, and the week waits; it does not cancel his answer in silence', () => {
  const book = walk(bookOf(ZONES.shared), HA, JUN28, { tomato: { look: 1, signs: TWO_SIGNS, stems: [10, 10] }, cherry: EVEN });
  const got = farmWeek(book, JUN28), w = got.weeks[HA];
  assert.deepStrictEqual(w.move.off.map(x => [x.crop, x.look]), [['tomato', 1]], 'his Lush stands');
  assert.match(said(w), /stem/, 'the summary says the stems disagree');
  changesNothing(book, HA, JUN28, w, got.valves[HA], 'watch');
});
t('a stem check that agrees counts once, as the threshold: Lush with thick stems is a move in its first week', () => {
  const book = walk(bookOf(ZONES.shared), HA, JUN28, { tomato: { look: 1, stems: [13, 13] }, cherry: EVEN });
  const got = farmWeek(book, JUN28), w = got.weeks[HA];
  assert.strictEqual(w.move.lead && w.move.lead.look, 1, 'the stems do not raise his Lush');
  sayTheSame(book, HA, JUN28, w, got.valves[HA], { id: 'days', crop: 'tomato', dir: 1, air: { night: 0, day: 3 } });
});
t('one paired stem check does not correct his eye: two Balanced Mondays after it stay Balanced', () => {
  season(bookOf(ZONES.shared), HA, [
    [JUN14, { tomato: { look: 0, stems: [13] }, cherry: EVEN }],
    [JUN21, { tomato: EVEN, cherry: EVEN }],
    [JUN28, { tomato: EVEN, cherry: EVEN }, (b, day, w, v) => changesNothing(b, HA, day, w, v, 'none')]
  ]);
});

// ── grape tomatoes are steered with the cherries ──
const GRAPE = 'tomato_grape';
const withGrape = {
  ...plan,
  crops: plan.crops.concat({ ...plan.crops.find(c => c.id === 'tomato'), id: GRAPE, name: 'Grape tomato' }),
  varieties: plan.varieties.map(v => (v.id === 'v_url_3f29a54c-6615-4c7b-ba68-8f93a16964d8' ? { ...v, cropId: GRAPE } : v)),
  plantings: plan.plantings.map(p => (p.id === 'p0133' ? { ...p, cropId: GRAPE } : p))
};
t('grape Lush with two signs and full size Lush with none: the move is the cherries’, and full size still waits for its own second sign', () => {
  const eng = engOf({}, withGrape);
  const grape = steered(eng, HA, JUN28).find(o => o.cropId === GRAPE);
  assert.ok(grape, 'half of House A bed 1 is grape');
  assert.strictEqual(F.moveCropOf(eng, grape), 'cherry');
  let book = bookOf(ZONES.apart);
  for (const o of steered(eng, HA, JUN28)) {
    const signs = o.cropId === GRAPE ? TWO_SIGNS : undefined;
    book = K.plant(book, HA, JUN28, { plantingId: o.plantingId, varietyId: o.varietyId, headScale: 1, signs, at: at(JUN28) });
  }
  const { move } = farmWeek(book, JUN28, withGrape).weeks[HA];
  assert.strictEqual(move.lead && move.lead.crop, 'cherry');
  assert.deepStrictEqual(move.off.find(x => x.crop === 'tomato'), { crop: 'tomato', look: 1, dir: 1, needsSigns: true });
  assert.strictEqual(eng.crop(GRAPE).name, 'Grape tomato', 'the plan’s own crop keeps its name');
});

// ── thinning clusters spares the small-fruited kinds ──
t('Less fruit says to leave cherry and plum clusters whole where the house has them, and is ruled out where every full size plant is a plum', () => {
  const inA = steered(engOf({}), HA, JUN28), full = inA.filter(o => F.moveCropOf(engOf({}), o) === 'tomato');
  const wayOf = (id, base, looks) => {
    const book = [JUN21, JUN28].reduce((kept, day) => walk(kept, HA, day, { tomato: looks }, base), bookOf(ZONES.apart));
    return farmWeek(book, JUN28, base).weeks[HA].move.ways.find(w => w.id === id);
  };
  const lessFruit = base => wayOf('fewer', base, LEAN);
  const small = (ids, name) => ({ ...plan, varieties: plan.varieties.concat({ ...plan.varieties.find(v => v.cropId === 'tomato'), id: 'v-small', name }),
    plantings: plan.plantings.map(p => (ids.includes(p.id) ? { ...p, varietyId: 'v-small' } : p)) });
  const plums = ids => small(ids, 'Plum Regal');
  const noCherry = p => ({ ...p, plantings: p.plantings.filter(x => !inA.some(o => o.plantingId === x.id && F.moveCropOf(engOf({}), o) === 'cherry')) });
  const fullIds = [...new Set(full.map(o => o.plantingId))];
  assert.ok(fullIds.length > 1, 'House A has more than one full size planting');
  assert.strictEqual(lessFruit(noCherry(plan)).how, 'Leave 4 per new cluster, not 5.');
  assert.strictEqual(lessFruit(plums(fullIds.slice(0, 1))).how, 'Leave 4 per new cluster, not 5. Leave cherry and plum clusters whole.');
  assert.strictEqual(lessFruit(plums(fullIds)).ruledOut, 'Plum clusters are not pruned.');
  assert.strictEqual(lessFruit(small(fullIds, 'Red Grape')).ruledOut, 'Grape clusters are not pruned.');
  assert.strictEqual(wayOf('more', plums(fullIds), LUSH).ruledOut, 'Plum clusters are not pruned.');
});

// ── the pace step ──
/** New clusters at two a walk, then none: the plants have slowed. */
const slowed = (book, g, crops) => [['2027-06-14', 2], ['2027-06-21', 2], [JUN28, 0]].reduce((b, [day, n]) =>
  walk(b, g, day, Object.fromEntries(Object.entries(crops).map(([crop, look]) => [crop, { look, newClusters: n }]))), book);
t('slow growth never runs beside a move: Lush, slow and 86° is Drier beds alone, with the air left where it was', () => {
  const book = slowed(bookOf(ZONES.shared), HA, { tomato: 1, cherry: 0 });
  const w = weekWith(book, HA, JUN28, { houseAir: { highF: 86 } });
  assert.deepStrictEqual([w.rows.climate.night.target, w.rows.climate.day.target], [63.7, 73]);
  sayTheSame(book, HA, JUN28, w, null, { id: 'drier', crop: 'tomato', dir: 1, water: ['a-all'] });
});
t('slow growth with every crop Balanced is the week’s one move, named; a house already too hot rules it out', () => {
  const book = slowed(bookOf(ZONES.houseB), HB, { pepper: 0, cucumber: 0 });
  const w = weekWith(book, HB, JUN28, { houseAir: { highF: 80 } });
  assert.deepStrictEqual([w.move.kind, w.move.first && w.move.first.lever], ['move', 'climate']);
  const { night, day } = air(engOf(book), w);
  assert.ok(night > 0 && day > 0, `warmer day and night: ${night}, ${day}`);
  assert.ok(said(w).includes(w.move.first.label.toLowerCase()), said(w));
  const kept = approve(book, HB, JUN28, w);
  assert.deepStrictEqual([intentOf(kept, HB, JUN28).move.id, seasonTitles(kept, HB, JUN28).map(s => s.title)], [w.move.first.id, [w.move.first.label]]);
  const hot = weekWith(book, HB, JUN28, { houseAir: { highF: 95 } });
  assert.notStrictEqual(hot.move.kind, 'move');
  assert.deepStrictEqual(air(engOf(book), hot), { night: 0, day: 0 });
});

// ── two devices, and weeks kept before the move was ──
const joined = (from, mine, theirs) => {
  const r = M.merge(planOf(from), planOf(mine), planOf(theirs));
  assert.ok(r.ok, r.why);
  return r.plan.lrfNext.waterFeed;
};
t('two devices each approve the week, one before the cherries were read: the later move stands whole, whichever joins first, and every part reads that one', () => {
  const from = walk(bookOf(ZONES.apart), HA, JUN21, { tomato: LUSH, cherry: LEAN });
  const first = walk(from, HA, JUN28, { tomato: LUSH });
  const one = approve(first, HA, JUN28, farmWeek(first, JUN28).weeks[HA], '14:00');
  const second = walk(from, HA, JUN28, { tomato: LUSH, cherry: LEAN });
  const two = approve(second, HA, JUN28, farmWeek(second, JUN28).weeks[HA], '15:00');
  assert.deepStrictEqual([one, two].map(b => (intentOf(b, HA, JUN28).move || {}).id), ['days', 'drier'], 'the two devices kept different moves');
  for (const book of [joined(from, one, two), joined(from, two, one)]) {
    assert.deepStrictEqual(intentOf(book, HA, JUN28), intentOf(two, HA, JUN28));
    const got = farmWeek(book, JUN28);
    sayTheSame(book, HA, JUN28, got.weeks[HA], got.valves[HA], { id: 'drier', crop: 'tomato', dir: 1, water: ['a-full'] });
  }
});
const OLD = { mode: 'lean', lean: 1, direction: 'fruit', lever: 'water', pace: 0, paceLever: null, state: { mode: 'lean', lean: 1, leanByCrop: { tomato: 1 }, pace: 0, until: null, lastCheckin: JUN14 }, at: at(JUN14) };
const withOld = book => ({ ...book, weeks: { [A.keyOf(HA, JUN14)]: { gardenId: HA, week: A.weekOf(JUN14), intent: OLD } } });
t('a week kept before the move was opens and reads as it did, and the plan still joins with one that keeps the move', () => {
  const book = withOld(bookOf(ZONES.shared));
  assert.deepStrictEqual(seasonTitles(book, HA, JUN21), [{ week: A.weekOf(JUN14), title: 'Drier beds' }]);
  assert.ok(farmWeek(walk(book, HA, JUN21, { tomato: LUSH, cherry: EVEN }), JUN21).weeks[HA].move);
  const walked = walk(walk(bookOf(ZONES.shared), HA, JUN21, { tomato: LUSH, cherry: EVEN }), HA, JUN28, { tomato: LUSH, cherry: EVEN });
  const kept = approve(walked, HA, JUN28, farmWeek(walked, JUN28).weeks[HA]);
  const both = joined(bookOf(ZONES.shared), book, kept);
  assert.deepStrictEqual([intentOf(both, HA, JUN14).lever, (intentOf(both, HA, JUN28).move || {}).id], ['water', 'days']);
});
t('the midday look for a dry-back is asked in a week whose kept move is Drier beds, and in an older week kept with only its lever', () => {
  const asksWhy = (book, day) => F.walkRoute(engOf(book), day, {}).stops.find(s => s.gardenId === HA).turgor.flatMap(q => q.reasons.map(r => r.kind));
  assert.ok(asksWhy(withOld(bookOf(ZONES.shared)), JUN14).includes('dryBack'), 'the older week');
  const book = walk(walk(bookOf(ZONES.shared), HA, JUN21, { tomato: LUSH, cherry: EVEN }), HA, JUN28, { tomato: LUSH, cherry: EVEN });
  const kept = approve(book, HA, JUN28, weekWith(book, HA, JUN28, { houseAir: { highF: 86 } }));
  assert.ok(asksWhy(kept, JUN28).includes('dryBack'), 'the week with a move');
});

// ── the older answer is gone ──
t('the week gives one answer: the older lever is gone from the engine', () => {
  const book = walk(bookOf(ZONES.shared), HA, JUN28, { tomato: LUSH, cherry: EVEN });
  assert.ok(!('lever' in farmWeek(book, JUN28).weeks[HA]), 'week.lever');
  assert.strictEqual(F.chooseLever, undefined);
});

// ── #1012: joined-up readings, House B begun, and mid-week Drier beds ──
t('#1012 joined-up example 1 through farmWeek + weekOpts with all readings on: Warmer days ruled out at 86°, every part names Drier beds', () => {
  const allBeds = ['house-a-1', 'house-a-2', 'house-a-3', 'house-a-4'];
  let book = {
    zones: { 'a-all': { ...ZONES.shared['a-all'], rate: 2 } },
    dosatrons: { i1: { id: 'i1', name: 'Tank 1', ratio: 100, ec: 1.5, tanks: { a: { gallons: 5 } } } },
    fedBy: { [`garden:${HA}`]: 'i1' },
    reports: {
      r1: { id: 'r1', job: 'r1', kind: 'run', zoneId: 'a-all', gardenId: HA, beds: allBeds, at: at('2027-06-27', '12:00'), entered: at('2027-06-27', '13:00'), status: 'Completed', elapsed: 60, rate: 2, source: 'Grower observation' }
    },
    labTests: [
      { id: 'soil-1', kind: 'soil', date: '2027-06-25', gardenId: HA, bedIds: [], readings: [{ analyte: 'Soluble Salts', value: '2.5', unit: 'mS/cm', method: 'SME' }] },
      { id: 'leaf-1', kind: 'tissue', date: '2027-06-20', gardenId: HA, bedIds: [], readings: [{ analyte: 'N', value: '4.2', unit: '%', method: '' }] },
      { id: 'water-1', kind: 'water', date: '2027-06-01', gardenId: HA, bedIds: [], readings: [{ analyte: 'EC', value: '0.4', unit: 'mS/cm', method: '' }] }
    ]
  };
  book = walk(walk(book, HA, JUN21, { tomato: LUSH, cherry: EVEN }), HA, JUN28, { tomato: LUSH, cherry: EVEN });
  const eng = engOf(book);
  const climate = {
    houses: { 'house-a': { id: 'house-a', name: 'Production House A', now: { at: at(JUN28, '12:00'), tempF: 79 } } },
    days: { 'house-a': { '2027-06-24': { date: '2027-06-24', maxF: 86 }, '2027-06-27': { date: '2027-06-27', maxF: 80 } } }
  };
  const weather = {
    madeAt: at(JUN28, '11:00'),
    days: Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(JUN28), i))).map(date => ({
      date, light: date === BRIGHT ? 'bright' : 'mixed', sun: date === BRIGHT ? 0.84 : 0.56, et0In: 0.18
    }))
  };
  const opts = FW.weekOpts(eng, JUN28, { climate, weather, now: Date.parse(at(JUN28, '13:00')) });
  const got = FW.farmWeek(eng, JUN28, opts);
  const w = got.weeks[HA];
  assert.match(reason(w, 'days'), /86/);
  assert.deepStrictEqual(w.move.first.lands, { where: 'water', zoneId: 'a-all', days: [BRIGHT] });
  for (const r of ['houseAir', 'forecast', 'pastWater', 'soilTest', 'leafSapTest', 'tankStrength']) {
    assert.ok(w.move.rests.includes(r), `rests includes ${r}`);
  }
  assert.deepStrictEqual(got.notKnown[HA].filter(k => !FW.NO_PLACE.includes(k) && k !== 'probe' && k !== 'held-now' && k !== 'soil-meter'), []);
  sayTheSame(book, HA, JUN28, w, got.valves[HA], { id: 'drier', crop: 'tomato', dir: 1, water: ['a-all'] });
});

t('#1375 joined-up: 91° forecast on Saturday holds later vents, and every part names Drier beds', () => {
  const book = walk(walk(bookOf(ZONES.shared), HA, JUN21, { tomato: LUSH, cherry: EVEN }), HA, JUN28, { tomato: LUSH, cherry: EVEN });
  const weather = {
    madeAt: at(JUN28, '11:00'),
    days: Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(JUN28), i))).map((date, i) => ({ date, light: date === BRIGHT ? 'bright' : 'mixed', sun: SUN, highF: i === 5 ? 91 : 79 }))
  };
  const eng = engOf(book), got = FW.farmWeek(eng, JUN28, FW.weekOpts(eng, JUN28, { climate: null, weather, now: Date.parse(at(JUN28, '13:00')) }));
  const w = got.weeks[HA];
  assert.strictEqual(reason(w, 'days'), '91° is forecast on Saturday.');
  sayTheSame(book, HA, JUN28, w, got.valves[HA], { id: 'drier', crop: 'tomato', dir: 1, water: ['a-all'] });
});

t('#1012 House B begun: a move blocked on Monday and cleared on Thursday starts Thursday, never past days', () => {
  const thursday = '2027-06-24';
  const base = { ...plan, plantings: plan.plantings.filter(p => p.bedId !== 'house-b-3') };
  const cukeLean = { cucumber: LEAN, pepper: EVEN };
  let book = season(bookOf(ZONES.houseB), HB, [[JUN7, cukeLean], [JUN14, cukeLean]], base);
  // Monday June 21: cucumbers Lean (small failed), peppers Lush blocks shared-air Warmer days -> stuck
  book = walk(book, HB, JUN21, { cucumber: LEAN, pepper: LUSH }, base);
  const wMon = farmWeek(book, JUN21, base).weeks[HB];
  assert.strictEqual(wMon.move.kind, 'stuck');
  // Thursday June 24: peppers Balanced -> Warmer days opens and starts Thursday (Jun 24-26), NOT Monday (Jun 21-23)
  book = walk(book, HB, thursday, cukeLean, base);
  const wThu = farmWeek(book, thursday, base).weeks[HB];
  assert.strictEqual(wThu.move.kind, 'move');
  assert.strictEqual(wThu.move.first.id, 'wide');
  assert.deepStrictEqual(wThu.move.first.lands.days, ['2027-06-24', '2027-06-25', '2027-06-26']);
});

t('#1012 mid-week Drier beds via weekOpts: earlier bright day kept on Thursday; move cleared mid-week skips Friday, not Tuesday', () => {
  const thursday = '2027-06-24', tue = '2027-06-22', fri = '2027-06-25';
  const book = [JUN14, JUN21, thursday].reduce((b, d) => walk(b, HA, d, { tomato: LUSH, cherry: EVEN }), bookOf(ZONES.shared));
  const eng = engOf(book);
  const weather = {
    madeAt: at(thursday, '11:00'),
    days: Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(JUN21), i))).map(date => ({
      date, light: (date === tue || date === fri) ? 'bright' : 'mixed', sun: (date === tue || date === fri) ? 0.85 : 0.5
    }))
  };
  const nowThu = Date.parse(at(thursday, '13:00'));
  // Already hot on Sunday/Monday -> Drier beds was offered Monday -> keeps Tuesday, does NOT skip Friday
  const hotMon = {
    houses: { 'house-a': { id: 'house-a', name: 'Production House A', now: { at: at(thursday, '12:00'), tempF: 79 } } },
    days: { 'house-a': { '2027-06-20': { date: '2027-06-20', maxF: 86 }, '2027-06-21': { date: '2027-06-21', maxF: 86 }, '2027-06-24': { date: '2027-06-24', maxF: 80 } } }
  };
  const wKept = FW.farmWeek(eng, thursday, FW.weekOpts(eng, thursday, { climate: hotMon, weather, now: nowThu })).weeks[HA];
  assert.deepStrictEqual([wKept.move.first.id, wKept.move.first.lands.days], ['drier', [tue]]);

  // Cool on Monday (offered Warmer days), hits 86° Wednesday -> Drier beds cleared Thursday -> skips Friday, NOT Tuesday
  const hotWed = {
    houses: hotMon.houses,
    days: { 'house-a': { '2027-06-20': { date: '2027-06-20', maxF: 78 }, '2027-06-21': { date: '2027-06-21', maxF: 78 }, '2027-06-23': { date: '2027-06-23', maxF: 86 }, '2027-06-24': { date: '2027-06-24', maxF: 80 } } }
  };
  const wCleared = FW.farmWeek(eng, thursday, FW.weekOpts(eng, thursday, { climate: hotWed, weather, now: nowThu })).weeks[HA];
  assert.deepStrictEqual([wCleared.move.first.id, wCleared.move.first.lands.days], ['drier', [fri]]);
  const yesThu = engOf(approve(book, HA, thursday, wCleared));
  const wYes = FW.farmWeek(yesThu, thursday, FW.weekOpts(yesThu, thursday, { climate: hotWed, weather, now: nowThu })).weeks[HA];
  assert.deepStrictEqual(wYes.move.first.lands.days, [fri], 'approved on Thursday, it did not begin on Monday');

  // Reload on Thursday (or another device) with a live forecast starting Thursday (Mon-Wed missing):
  // when Drier beds began Monday, refuse to skip Friday and tell the grower earlier days are not in this forecast
  const thuOnlyWeather = {
    madeAt: at(thursday, '11:00'),
    days: [thursday, fri, '2027-06-26', '2027-06-27'].map(date => ({
      date, light: date === fri ? 'bright' : 'mixed', sun: date === fri ? 0.85 : 0.5, et0In: 0.19
    }))
  };
  const wReload = FW.farmWeek(eng, thursday, FW.weekOpts(eng, thursday, { climate: hotMon, weather: thuOnlyWeather, now: nowThu })).weeks[HA];
  assert.strictEqual(wReload.move.first.id, 'drier');
  assert.deepStrictEqual(wReload.move.first.lands, { where: 'water', zoneId: 'a-all', days: [], earlierUnknown: true });
  assert.match(wReload.move.first.how, /earlier days/i);
  assert.match(F.digest(wReload).say.action, /earlier days/i);
  const demandDays = weather.days.map(d => ({ ...d, et0In: 0.19 }));
  const zSpec = { id: 'a-all', kind: 'house', tawIn: 1.5, refill: 60, inPerHour: 0.26, minutesARun: 14, runsADay: 3, maxMinutes: 30 };
  const sized = FW.sizeWeek({ date: JUN21, week: wReload, startLevel: 80, forecastDays: demandDays }, zSpec);
  assert.deepStrictEqual(sized.skipDays, []);

  // Same Thu-only forecast when Drier beds first opens Thursday (begun === Thu): earlier days are not needed, so Friday IS skipped
  const wOpenedThu = FW.farmWeek(eng, thursday, FW.weekOpts(eng, thursday, { climate: hotWed, weather: thuOnlyWeather, now: nowThu })).weeks[HA];
  assert.strictEqual(wOpenedThu.move.first.id, 'drier');
  assert.deepStrictEqual(wOpenedThu.move.first.lands, { where: 'water', zoneId: 'a-all', days: [fri] });
  const sizedOpened = FW.sizeWeek({ date: JUN21, week: wOpenedThu, startLevel: 80, forecastDays: demandDays }, zSpec);
  assert.deepStrictEqual(sizedOpened.skipDays, [fri]);

  // Single-walk week (Monday walk only, no Thursday walk): reload on Thursday with a live forecast starting Thursday
  // must STILL refuse to skip Friday (begun Monday < asOf Thursday) and keep Tuesday when full-week forecast is present
  const monOnlyBook = [JUN14, JUN21].reduce((b, d) => walk(b, HA, d, { tomato: LUSH, cherry: EVEN }), bookOf(ZONES.shared));
  const monOnlyEng = engOf(monOnlyBook);
  const wMonReload = FW.farmWeek(monOnlyEng, thursday, FW.weekOpts(monOnlyEng, thursday, { climate: hotMon, weather: thuOnlyWeather, now: nowThu })).weeks[HA];
  assert.strictEqual(wMonReload.move.first.id, 'drier');
  assert.deepStrictEqual(wMonReload.move.first.lands, { where: 'water', zoneId: 'a-all', days: [], earlierUnknown: true });
  assert.match(wMonReload.move.first.how, /earlier days/i);
  const sizedMonReload = FW.sizeWeek({ date: JUN21, week: wMonReload, startLevel: 80, forecastDays: demandDays }, zSpec);
  assert.deepStrictEqual(sizedMonReload.skipDays, []);
  const wMonFull = FW.farmWeek(monOnlyEng, thursday, FW.weekOpts(monOnlyEng, thursday, { climate: hotMon, weather, now: nowThu })).weeks[HA];
  assert.deepStrictEqual(wMonFull.move.first.lands, { where: 'water', zoneId: 'a-all', days: [tue] });
});

t('#1012 mid-week begun probe uses Monday soil meter reading so a dry meter on Monday does not backdate Drier beds cleared Thursday', () => {
  const thursday = '2027-06-24', tue = '2027-06-22', fri = '2027-06-25';
  const fullBed = 'house-a-1';
  let book = {
    ...bookOf(ZONES.shared),
    probePlacements: {
      p1: {
        id: 'p1', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1',
        gardenId: HA, bedId: fullBed, startAt: '2027-05-01T00:00:00.000Z',
        marks: {
          full: { reading: 30, at: '2027-05-05T12:00:00.000Z' },
          refill: { reading: 15, at: '2027-05-05T12:00:00.000Z' }
        }
      }
    },
    soil: {
      sMon: { id: 'sMon', kind: 'soilmoisture', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1', gardenId: HA, observedAt: at(JUN21, '11:00'), value: 15 },
      sThu: { id: 'sThu', kind: 'soilmoisture', gateway: 'Barn', gatewayId: 'barn', channel: 'soil_ch1', gardenId: HA, observedAt: at(thursday, '11:00'), value: 27 }
    }
  };
  book = [JUN14, JUN21, thursday].reduce((b, d) => walk(b, HA, d, { tomato: LUSH, cherry: EVEN }), book);
  const eng = engOf(book);
  const hotMon = {
    houses: { 'house-a': { id: 'house-a', name: 'Production House A', now: { at: at(thursday, '12:00'), tempF: 79 } } },
    days: { 'house-a': { '2027-06-20': { date: '2027-06-20', maxF: 86 }, '2027-06-21': { date: '2027-06-21', maxF: 86 }, '2027-06-24': { date: '2027-06-24', maxF: 80 } } }
  };
  const weather = {
    madeAt: at(thursday, '11:00'),
    days: Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(JUN21), i))).map(date => ({
      date, light: (date === tue || date === fri) ? 'bright' : 'mixed', sun: (date === tue || date === fri) ? 0.85 : 0.5
    }))
  };
  // On Monday, the dry meter at refill blocks Drier beds
  const monClimate = {
    houses: { 'house-a': { id: 'house-a', name: 'Production House A', now: { at: at(JUN21, '12:00'), tempF: 79 } } },
    days: { 'house-a': { '2027-06-20': { date: '2027-06-20', maxF: 86 }, '2027-06-21': { date: '2027-06-21', maxF: 86 } } }
  };
  const wMon = FW.farmWeek(eng, JUN21, FW.weekOpts(eng, JUN21, { climate: monClimate, weather: { ...weather, madeAt: at(JUN21, '11:00') }, now: Date.parse(at(JUN21, '13:00')) })).weeks[HA];
  assert.match(reason(wMon, 'drier'), /soil meter/i);
  assert.notStrictEqual(wMon.move.first && wMon.move.first.id, 'drier');

  // On Thursday, the meter is moist so Drier beds opens Thursday and skips Friday, NOT past Tuesday
  const wThu = FW.farmWeek(eng, thursday, FW.weekOpts(eng, thursday, { climate: hotMon, weather, now: Date.parse(at(thursday, '13:00')) })).weeks[HA];
  assert.strictEqual(wThu.move.first.id, 'drier');
  assert.deepStrictEqual(wThu.move.first.lands.days, [fri]);
});

// ── #1178: the move listens to the whole walk ──
const JUL1 = '2027-07-01', JUL12 = '2027-07-12', KA28 = `${HA}|${JUN28}`;
const J = req('walkjobs.js');
const SAME = { tomato: LUSH, cherry: EVEN }, BULLISH = { tomato: { look: 2 }, cherry: EVEN };
/** The day asked with the house's own highs: { '2027-07-02': 82, … }. */
const withHighs = (day, highs) => ({ forecast: forecast(day), houseAir: Object.fromEntries([HA, HB].map(g => [g, { days: Object.entries(highs).map(([date, maxF]) => ({ date, maxF })) }])) });
const AT82 = { '2027-07-02': 82, '2027-07-05': 80 };
const weekAt = (book, day, highs, g = HA) => FW.farmWeek(engOf(book), day, withHighs(day, highs)).weeks[g];
const firstOf = w => w.move.first && w.move.first.id;
const asksOn = (book, day, highs = AT82, g = HA) => FW.walkAsks(engOf(book), g, day, withHighs(day, highs));
const keptWeek = (book, g, day, id, lever, crop, dir) => ({ ...book, weeks: { ...(book.weeks || {}), [A.keyOf(g, day)]: { gardenId: g, week: A.weekOf(day), intent: { at: at(day, '14:00'), move: { id, lever, crop, dir }, state: {} } } } });
const worked = (book, day, week, id, crop, answer, g = HA) => K.pickWorked(book, g, day, { week: A.weekOf(week), id, crop, answer, at: at(day, '13:05') });
const endRot = (book, day) => K.problem(book, HA, day, { id: 'rot', code: 'blossomEndRot', places: [{ bedId: 'house-a-2', spot: 'middle' }], severity: 'few', at: at(day) });

t('#1178 the example, House A, July 5, from kept records: Warmer days; end rot answered Same rules out Drier beds; Didn’t makes it More fruit; Dropping makes it Fewer leaves', () => {
  let book = endRot(walk(walk(bookOf(ZONES.shared), HA, JUN28, SAME), HA, JUL5, BULLISH), JUN28);
  assert.deepStrictEqual([firstOf(weekAt(book, JUL5, AT82)), reason(weekAt(book, JUL5, AT82), 'drier')], ['days', '']);
  book = K.answer(book, HA, JUL5, { walk: KA28, find: 'rot', answer: 'same', at: at(JUL5) });
  assert.deepStrictEqual([firstOf(weekAt(book, JUL5, AT82)), reason(weekAt(book, JUL5, AT82), 'drier')], ['days', 'Not with blossom-end rot or split fruit.']);
  book = worked(keptWeek(book, HA, JUN28, 'days', 'climate', 'tomato', 1), JUL5, JUN28, 'days', 'full', 'didnt');
  assert.match(reason(weekAt(book, JUL5, AT82), 'days'), /June 28: you said/);
  sayTheSame(book, HA, JUL5, weekAt(book, JUL5, AT82), null, { id: 'more', crop: 'tomato', dir: 1 });
  book = K.setting(book, HA, JUL5, { crop: 'full', answer: 'dropping', at: at(JUL5) });
  sayTheSame(book, HA, JUL5, weekAt(book, JUL5, AT82), null, { id: 'leaf', crop: 'tomato', dir: 1 });
});
t('#1178 rule 1: a find still open from an earlier walk counts as if seen today and once; answered Gone it does not, and Gone on Thursday takes Monday’s own find out', () => {
  const mold = (b, day, severity) => K.problem(b, HA, day, { id: 'mold-' + day, code: 'leafMold', places: [{ bedId: 'house-a-2', spot: 'middle' }], severity, at: at(day) });
  const scouts = w => w.tasks.filter(x => x.code === 'leafMold').map(x => x.severity);
  const open = mold(walk(walk(bookOf(ZONES.shared), HA, JUN28, SAME), HA, JUL5, SAME), JUN28, 'patches');
  const w = weekAt(open, JUL5, AT82);
  assert.deepStrictEqual([scouts(w), w.jobs.some(j => j.id === 'removeAffected')], [['patches'], true]);
  assert.deepStrictEqual(scouts(weekAt(mold(open, JUL5, 'few'), JUL5, AT82)), ['few'], 'found again today, it is today’s one');
  assert.deepStrictEqual(scouts(weekAt(K.answer(open, HA, JUL5, { walk: KA28, find: 'mold-' + JUN28, answer: 'gone', at: at(JUL5) }), JUL5, AT82)), []);
  // end rot is never asked again: not answered this week, last week's is over; found this Monday and gone by Thursday, Drier beds is open again
  assert.strictEqual(reason(weekAt(endRot(open, JUN28), JUL5, AT82), 'drier'), '');
  const thursday = '2027-07-08', twice = walk(endRot(walk(walk(bookOf(ZONES.shared), HA, JUN28, SAME), HA, JUL5, SAME), JUL5), HA, thursday, SAME);
  const hot = { '2027-07-02': 86, '2027-07-06': 86, '2027-07-08': 80 };
  assert.match(reason(weekAt(twice, thursday, hot), 'drier'), /blossom-end rot/);
  const gone = weekAt(K.answer(twice, HA, thursday, { walk: `${HA}|${JUL5}`, find: 'rot', answer: 'gone', at: at(thursday) }), thursday, hot);
  assert.deepStrictEqual([firstOf(gone), reason(gone, 'drier')], ['drier', '']);
});
t('#1178 rule 2: Dropping reaches the move from any walk of the week, the later answer for a crop stands, and the look back for when the move began hears it too', () => {
  const wed = '2027-07-07', thursday = '2027-07-08', hot = { '2027-07-02': 86, '2027-07-05': 86, '2027-07-07': 86, '2027-07-08': 80 };
  const base = [JUN28, JUL5, thursday].reduce((b, d) => walk(b, HA, d, SAME), bookOf(ZONES.shared));
  const set = (b, day, crop, answer) => K.setting(b, HA, day, { crop, answer, at: at(day) });
  const dropping = set(base, JUL5, 'full', 'dropping');
  assert.match(reason(weekAt(dropping, thursday, hot), 'more'), /dropping/i);
  assert.strictEqual(reason(weekAt(set(dropping, thursday, 'tomato', 'setting'), thursday, hot), 'more'), '', 'full and tomato are one crop');
  // for the day Drier beds began houseMove joins Monday's and Wednesday's walks itself, and must read there what each said; a dry meter keeps Monday from ending the look back
  const eng = engOf(set(walk(base, HA, wed, SAME), JUL5, 'full', 'dropping')), walks = K.walks(F.waterFeedOf(eng), HA).map(K.checkinOf);
  const seen = [], more = F.MOVE_LEVERS.tomFruit.find(x => x.id === 'more'), was = more.off;
  more.off = c => { seen.push(c.hasDrop); return was(c); };
  try {
    F.weekPlan({ engine: eng, gardenId: HA, date: thursday, checkin: { ...walks.find(x => x.date === thursday), blossomDrop: true }, checkins: walks.filter(x => x.date < JUL5), sameWeek: walks.filter(x => x.date >= JUL5),
      houseAir: { highF: 86 }, forecast: forecast(JUL5), pastMoves: [], soilMetersByDay: { [JUL5]: { 'a-all': { feel: 'dry' } } } });
  } finally { more.off = was; }
  assert.deepStrictEqual(seen, [true, true, true], 'Thursday, Monday alone, and Monday with Wednesday');
});
t('#1178 rule 3: bags drained by eye: too little rules out Drier bags as the ounces do, no figure is made up, and an ounce row answers as before', () => {
  const lushPeppers = { pepper: LUSH, cucumber: EVEN };
  const base = walk(walk(bookOf(ZONES.houseB), HB, JUN28, lushPeppers), HB, JUL5, lushPeppers);
  const drained = fields => K.drain(base, `${HB}|${JUL5}`, 'pepper', { ...fields, at: at(JUL5) });
  const dry = fields => reason(weekAt(drained(fields), JUL5, AT82, HB), 'bagdry');
  assert.match(dry({ band: 'little' }), /too little drains/i);
  assert.strictEqual(dry({ band: 'little' }), dry({ inOz: 20, outOz: 1 }));
  assert.deepStrictEqual([dry({ band: 'right' }), dry({ band: 'much' })], ['', '']);
  for (const [band, side, minutes] of [['little', -1, 1], ['right', 0, 0], ['much', 1, -1]]) {
    const r = F.leach('cuke', K.drainOf({ drain: { cuke: { band } } }).cuke);
    assert.deepStrictEqual([r.at, r.waterDeltaMin, r.pct, r.ec, r.salt], [side, minutes, null, null, 0]);
    assert.ok(!/null|NaN|undefined/.test([r.word, r.say, ...(r.job || [])].join(' ')), JSON.stringify(r));
  }
  const ounces = K.drainOf({ drain: { cuke: { inOz: 20, outOz: 1, ec: 3 } } }).cuke;
  assert.deepStrictEqual(F.leach('cuke', { ...ounces, band: 'much' }), F.leach('cuke', { inOz: 20, outOz: 1, ec: 3 }), 'the ounces stand over a band');
});
t('#1178 rule 4: his word on last week’s move is the verdict: Didn’t rules it out where the readings say it helped, Worked and Partly keep it where they say it failed, and Water’s season says the same', () => {
  const verdict = (book, day) => WS.collectHouseSeason(engOf(book), HA, { today: day, year: 2027 }).zones[0].steers.map(s => s.verdict);
  const kept = look => walk(keptWeek(walk(bookOf(ZONES.shared), HA, JUN28, BULLISH), HA, JUN28, 'days', 'climate', 'tomato', 1), HA, JUL5, { tomato: { look }, cherry: EVEN });
  assert.strictEqual(firstOf(weekAt(kept(1), JUL5, AT82)), 'days', 'nearer Balanced: it helped');
  const didnt = worked(kept(1), JUL5, JUN28, 'days', 'full', 'didnt');
  assert.deepStrictEqual([firstOf(weekAt(didnt, JUL5, AT82)), verdict(didnt, JUL5)], ['drier', ['No change']]);
  assert.strictEqual(firstOf(weekAt(walk(didnt, HA, JUL12, SAME), JUL12, { '2027-07-12': 80 })), 'drier', 'and stays out the week after');
  assert.strictEqual(firstOf(weekAt(kept(2), JUL5, AT82)), 'drier', 'no nearer: it failed');
  for (const answer of ['worked', 'partly']) {
    const said = worked(kept(2), JUL5, JUN28, 'days', 'full', answer);
    assert.deepStrictEqual([firstOf(weekAt(said, JUL5, AT82)), verdict(said, JUL5)], ['days', ['Worked']]);
  }
  assert.strictEqual(firstOf(weekAt(worked(kept(1), JUL5, JUN28, 'days', 'cherry', 'didnt'), JUL5, AT82)), 'days', 'said of another crop');
  // cucumbers by the drawing's word
  const cukes = walk(keptWeek(walk(bookOf(ZONES.houseB), HB, JUN28, { cucumber: { look: -2 }, pepper: EVEN }), HB, JUN28, 'small', 'hand', 'cucumber', -1), HB, JUL5, { cucumber: LEAN, pepper: EVEN });
  assert.deepStrictEqual([firstOf(weekAt(cukes, JUL5, AT82, HB)), firstOf(weekAt(worked(cukes, JUL5, JUN28, 'small', 'cuke', 'didnt', HB), JUL5, AT82, HB))], ['small', 'wide']);
});
t('#1178 rule 5: the way he chose is the week’s move, by his word for each crop; ruled out by a later answer, the first open way stands and says why his is out', () => {
  const pick = (book, g, id, crop, day = JUL5) => K.pickWay(book, g, day, { id, crop, at: at(day, '13:10') });
  const full = walk(walk(bookOf(ZONES.shared), HA, JUN28, SAME), HA, JUL5, SAME);
  const drier = pick(full, HA, 'drier', 'full'), w = weekAt(drier, JUL5, AT82);
  assert.strictEqual('dropped' in w.move, false);
  sayTheSame(drier, HA, JUL5, w, null, { id: 'drier', crop: 'tomato', dir: 1, water: ['a-all'] });
  const out = weekAt(K.soil(drier, HA, JUL5, { zoneId: 'a-all', feel: 'dry', at: at(JUL5, '13:20') }), JUL5, AT82).move;
  assert.deepStrictEqual([out.first.id, out.dropped], ['days', { id: 'drier', crop: 'tomato', label: 'Drier beds', why: 'You found dry soil.' }]);
  const even = weekAt(walk(drier, HA, JUL5, { tomato: EVEN, cherry: EVEN }), JUL5, AT82).move;
  assert.deepStrictEqual([even.kind, even.dropped.id], ['none', 'drier']);
  const cherryLush = { tomato: EVEN, cherry: LUSH }, cherries = walk(walk(bookOf(ZONES.apart), HA, JUN28, cherryLush), HA, JUL5, cherryLush);
  assert.deepStrictEqual(['cherry', 'full'].map(crop => firstOf(weekAt(pick(cherries, HA, 'leaf', crop), JUL5, AT82))), ['leaf', 'days']);
  // cucumbers by the grower's pick: chosen on Thursday, three warm days start on Thursday
  const thin = { cucumber: LEAN, pepper: EVEN }, cukes = [JUN21, JUN28, JUL1].reduce((b, day) => walk(b, HB, day, thin), bookOf(ZONES.houseB)), cool = { [JUL1]: 78 };
  assert.strictEqual(firstOf(weekAt(cukes, JUL1, cool, HB)), 'small');
  const { first } = weekAt(pick(cukes, HB, 'wide', 'cuke', JUL1), JUL1, cool, HB).move;
  assert.deepStrictEqual([first.id, first.lands.days], ['wide', [JUL1, '2027-07-02', '2027-07-03']]);
  const picked = pick(cukes, HB, 'wide', 'cuke', JUL1), yes = approve(picked, HB, JUL1, weekAt(picked, JUL1, cool, HB));
  assert.deepStrictEqual(weekAt(yes, JUL1, cool, HB).move.first.lands.days, first.lands.days, 'the approval does not set them back to Monday');
});
t('#1434: Not this week leaves the house with no move on every part until the next Monday; a way chosen later in the week, or Undo, brings a move back', () => {
  const pick = (book, id, day, g = HA, time = '13:10') => K.pickWay(book, g, day, { id, crop: g === HA ? 'tomato' : 'cucumber', at: at(day, time) });
  const farm = (book, day) => { const got = farmWeek(book, day); return [got.weeks[HA], got.valves[HA], got.weeks[HB]]; };
  // a climate move, a water move and a job by hand, each turned down on the walk that offers it
  const lush = walk(walk(bookOf(ZONES.shared), HA, JUN28, SAME), HA, JUL5, SAME);
  const [offered] = farm(lush, JUL5);
  const no = pick(lush, F.NO_MOVE, JUL5), [week, valves] = farm(no, JUL5);
  assert.deepStrictEqual([offered.move.first.id, week.move.declined], ['days', offered.move], 'what was turned down is still told');
  changesNothing(no, HA, JUL5, week, valves, 'none');
  assert.deepStrictEqual([week.jobs, week.move.looks], [offered.jobs, offered.move.looks], 'the week’s other jobs and readings stand');
  assert.ok(said(week).includes('not this week'), said(week));
  const drier = pick(lush, 'drier', JUL5);
  assert.deepStrictEqual(watered(...farm(drier, JUL5).slice(0, 2)), ['a-all']);
  const dry = pick(drier, F.NO_MOVE, JUL5, HA, '13:20');
  changesNothing(dry, HA, JUL5, ...farm(dry, JUL5).slice(0, 2), 'none');
  const thin = { cucumber: LEAN, pepper: EVEN }, cukes = [JUN21, JUN28].reduce((b, day) => walk(b, HB, day, thin), lush);
  const hand = weekAt(cukes, JUN28, AT82, HB), left = pick(cukes, F.NO_MOVE, JUN28, HB);
  assert.deepStrictEqual([hand.move.first.lever, toDo(hand)], ['hand', [hand.move.first.id]]);
  changesNothing(left, HB, JUN28, weekAt(left, JUN28, AT82, HB), null, 'none');
  assert.deepStrictEqual(farm(left, JUN28)[0], farm(cukes, JUN28)[0], 'the other house is as it was');
  // it holds to Sunday, through a second walk, and not on the Monday after
  const thursday = '2027-07-08', again = walk(no, HA, thursday, SAME);
  assert.deepStrictEqual([thursday, '2027-07-11'].map(day => farm(again, day)[0].move.kind), ['none', 'none']);
  assert.strictEqual(farm(walk(again, HA, JUL12, SAME), JUL12)[0].move.kind, 'move');
  const chosen = farm(pick(again, 'drier', thursday), thursday)[0].move;
  assert.deepStrictEqual([chosen.first.id, 'declined' in chosen], ['drier', false]);
  // turned down on Monday and chosen on Thursday: the three warm days start on Thursday
  const cool = { [JUL1]: 78 }, wide = pick(walk(left, HB, JUL1, thin), 'wide', JUL1, HB);
  assert.deepStrictEqual(weekAt(wide, JUL1, cool, HB).move.first.lands.days, [JUL1, '2027-07-02', '2027-07-03']);
  // Undo gives the plan as it was before, and a later answer on another device stands over an earlier one, whichever joins first
  assert.deepStrictEqual(farm(K.remove(no, HA, JUL5, 'picks', 'way'), JUL5)[0].move, offered.move);
  const later = pick(lush, 'drier', JUL5, HA, '15:00');
  for (const book of [joined(lush, no, later), joined(lush, later, no)]) assert.strictEqual(firstOf(farm(book, JUL5)[0]), 'drier');
  const shape = SH.check(planOf(no));
  assert.deepStrictEqual([shape.unknown, shape.wrong], [[], []], 'the answer is in the plan’s shape');
});
t('#1434: turned down after the week was approved, a move is not judged by the next walk; a water move is, because its approved minutes stay', () => {
  const judged = (id, lever, turned) => {
    const kept = keptWeek(walk(walk(bookOf(ZONES.shared), HA, JUN21, SAME), HA, JUN28, SAME), HA, JUN28, id, lever, 'tomato', 1);
    const book = walk(turned ? K.pickWay(kept, HA, JUN28, { id: F.NO_MOVE, crop: 'tomato', at: at(JUN28, '15:00') }) : kept, HA, JUL5, SAME);
    return [!!asksOn(book, JUL5).worked, Boolean(reason(weekAt(book, JUL5, AT82), id)), WS.collectHouseSeason(engOf(book), HA, { today: JUL5, year: 2027 }).zones[0].steers.map(s => s.verdict)];
  };
  assert.deepStrictEqual([judged('days', 'climate', false), judged('days', 'climate', true)], [[true, true, ['No change']], [false, false, []]]);
  assert.deepStrictEqual([judged('drier', 'water', false), judged('drier', 'water', true)], [[true, true, ['No change']], [true, true, ['No change']]]);
});
t('#1178 rule 6: a crop job ticked on To do counts as one answered Done on the walk, from the day it was ticked', () => {
  const key = 'work:topPlants:tomato', words = 'Top the plants';
  const base = J.keepJobs([JUN21, JUN28, JUL5].reduce((b, day) => walk(b, HA, day, SAME), bookOf(ZONES.shared)), HA, JUN28, [{ key, text: words }], at(JUN28));
  const id = Object.keys(base.tasks)[0], ticked = day => K.tick(base, id, day, at(day));
  const more = (book, day) => reason(weekAt(book, day, AT82), 'more');
  assert.deepStrictEqual([more(base, JUL5), more(ticked(JUL12), JUL5)], ['', ''], 'open, and ticked only a week later');
  assert.match(more(ticked(JUL1), JUL5), /topped/);
  assert.strictEqual(more(ticked(JUL1), JUN28), '', 'the week before reads as it did');
  // Not yet on Monday's walk, ticked on Wednesday, and the house walked again on Thursday: done, so it does not come back marked
  const suckers = book => weekAt(book, JUL5, AT82).jobs.find(j => j.id === 'suckers').again === true;
  const twice = J.keepJobs(walk(K.job(base, HA, JUN28, { id: 'suckers', crop: 'tomato', reply: 'not', at: at(JUN28) }), HA, JUL1, SAME), HA, JUN28, [{ key: 'work:suckers:tomato', text: 'Take the suckers' }], at(JUN28));
  const wed = '2027-06-30', job = Object.keys(twice.tasks).find(k => k.includes('suckers'));
  assert.deepStrictEqual([suckers(twice), suckers(K.tick(twice, job, wed, at(wed)))], [true, false]);
});
t('#1178 rule 7: last week’s move is asked about only where two readings can tell, a hand way only once its job is ticked, with the answer the readings propose', () => {
  const kept = look => walk(keptWeek(walk(bookOf(ZONES.shared), HA, JUN28, BULLISH), HA, JUN28, 'days', 'climate', 'tomato', 1), HA, JUL5, { tomato: { look }, cherry: EVEN });
  assert.deepStrictEqual([2, 1, 0, -1].map(look => asksOn(kept(look), JUL5).worked), [['didnt', 2], ['partly', 1], ['worked', 0], ['worked', -1]].map(([proposed, now]) => ({ id: 'days', crop: 'tomato', was: 2, now, proposed })));
  assert.strictEqual(asksOn(walk(bookOf(ZONES.shared), HA, JUL5, SAME), JUL5).worked, null, 'nothing kept');
  assert.strictEqual(asksOn(walk(kept(2), HA, JUL12, SAME), JUL12).worked, null, 'not last week’s');
  assert.strictEqual(asksOn(keptWeek(kept(2), HA, JUN28, 'more', 'hand', 'tomato', 1), JUL5).worked, null, 'a slow way');
  const key = 'move:leaf:full', words = 'Take 2 extra leaves a plant';
  // the same words stood open since June 21, so the job keeps that day
  const job = J.keepJobs(keptWeek(kept(1), HA, JUN28, 'leaf', 'hand', 'tomato', 1), HA, JUN21, [{ key, text: words }], at(JUN21)), id = Object.keys(job.tasks)[0];
  assert.strictEqual(asksOn(job, JUL5).worked, null, 'not ticked');
  assert.strictEqual(asksOn(K.tick(job, id, JUL12, at(JUL12)), JUL5).worked, null, 'ticked after the day asked');
  assert.deepStrictEqual(asksOn(K.tick(job, id, JUL1, at(JUL1)), JUL5).worked, { id: 'leaf', crop: 'tomato', was: 2, now: 1, proposed: 'partly' });
});
t('#1178 rule 7: fruit set is asked about only where More fruit would be the move and the house reached 85° in the last 7 days, and still after he answers; not where dropping flowers were found', () => {
  const HOT = { '2027-06-29': 85, '2027-07-05': 80 };
  // Warmer days is out at 85° and Drier beds by the soil felt by hand, so More fruit is next
  const base = K.soil(walk(walk(bookOf(ZONES.shared), HA, JUN28, SAME), HA, JUL5, SAME), HA, JUL5, { zoneId: 'a-all', feel: 'dry', at: at(JUL5) });
  const set = (book, highs = HOT) => asksOn(book, JUL5, highs).set;
  assert.deepStrictEqual([firstOf(weekAt(base, JUL5, HOT)), set(base)], ['more', true]);
  assert.strictEqual(set(K.setting(base, HA, JUL5, { crop: 'full', answer: 'dropping', at: at(JUL5) })), true, 'his answer does not take the question away');
  assert.strictEqual(set(K.problem(base, HA, JUL5, { id: 'drop', code: 'blossomDrop', at: at(JUL5) })), false);
  const cool = worked(keptWeek(base, HA, JUN28, 'days', 'climate', 'tomato', 1), JUL5, JUN28, 'days', 'full', 'didnt');
  assert.deepStrictEqual([firstOf(weekAt(cool, JUL5, AT82)), set(cool, AT82), set(cool, { '2027-06-28': 90, ...AT82 })], ['more', false, false], '82° in the last 7 days');
  assert.strictEqual(set(walk(walk(bookOf(ZONES.shared), HA, JUN28, SAME), HA, JUL5, SAME)), false, 'the move is Drier beds');
});
t('#1178 rule 7: a squeeze is asked for only at a meter two bands from the others on its crop, with both figures; never for a silent or stepped-out one, nor on one other', () => {
  const beds = ['house-a-1', 'house-a-2', 'house-a-3', 'house-a-4'];
  const full = beds.filter(b => steered(engOf({}), HA, JUL5).some(o => o.bedId === b && F.moveCropOf(engOf({}), o) === 'tomato'));
  assert.ok(full.length >= 2);
  /** levels: usable water at each spot of the full-size beds, in order; a meter's own changes in `more`. */
  const meters = (levels, more = {}) => levels.reduce((b, pctUsable, i) => {
    const id = 'm' + i, channel = 'soil_ch' + (i + 1);
    return { ...b,
      probePlacements: { ...b.probePlacements, [id]: { id, gateway: 'Barn', gatewayId: 'barn', channel, gardenId: HA, bedId: full[i % 2], spot: K.SPOTS[i], startAt: '2027-05-01T00:00:00.000Z', ...(more[i] || {}).place } },
      soil: { ...b.soil, [id]: { id, kind: 'soilmoisture', gateway: 'Barn', gatewayId: 'barn', channel, gardenId: HA, observedAt: at((more[i] || {}).day || JUL5, '11:00'), pctUsable } } };
  }, bookOf(ZONES.shared));
  const soil = (...of) => asksOn(meters(...of), JUL5).soil;
  const { dryLine, ...asked } = soil([80, 31, 84]);
  assert.deepStrictEqual(asked, { bedId: full[1], spot: 'middle', crop: 'tomato', pctFull: 31, others: 82 });
  assert.ok(dryLine > 31 && dryLine < 80);
  assert.strictEqual(soil([80, 78, 84]), null, 'all in line');
  // One far above the others is asked about too. Dry in the hand there, it is set aside, and nothing more is asked.
  const high = [dryLine - 4, dryLine - 4, dryLine + 30], book = meters(high), asks = asksOn(book, JUL5).soil;
  assert.deepStrictEqual([asks.pctFull, asks.others, asks.spot], [high[2], high[0], K.SPOTS[2]]);
  const { bedId, spot, pctFull, others } = asks, felt = K.soil(book, HA, JUL5, { bedId, spot, feel: 'dry', meter: { pctFull, dryLine, others }, at: at(JUL5) });
  assert.deepStrictEqual([asksOn(felt, JUL5).soil, Object.values(felt.probePlacements).map(p => !!p.steppedOut)], [null, [false, false, true]], 'the week goes by the two low ones');
  assert.strictEqual(soil([dryLine + 2, 31, dryLine + 3]), null, 'one band off');
  assert.strictEqual(soil([80, 31]), null, 'one other');
  assert.strictEqual(soil([80, 31, 84], { 1: { day: JUL1 } }), null, 'silent since July 1');
  assert.strictEqual(soil([80, 31, 84], { 2: { place: { steppedOut: { since: JUL1, why: 'felt moist' } } } }), null, 'one stepped out leaves one other');
});
// ── the farm's week approved in one press (#702) ──
/** Both houses read on two Mondays: House A's full size Lush (Warmer days), House B's cucumbers Lean (Pick smaller, a hand job). */
const bothHouses = () => {
  const book = [JUN21, JUN28].reduce((b, day) => walk(walk(b, HA, day, { tomato: LUSH, cherry: EVEN }), HB, day, { pepper: EVEN, cucumber: LEAN }), bookOf({ ...ZONES.shared, ...ZONES.houseB }));
  const runs = Object.keys(book.zones).map((id, i) => [id, { id, zoneId: id, at: at(JUN21, `1${i}:00`), entered: at(JUN21, `1${i}:00`), elapsed: 20, status: 'Completed', source: 'Grower observation', beds: book.zones[id].beds }]);
  return { ...book, reports: Object.fromEntries(runs) };
};
const wholeFarm = (book, day = JUN28, time = '14:00') => JSON.parse(JSON.stringify(A.approveWeek(book, day, { ...FW.weekWater(engOf(book), day, { forecast: forecast(day) }).approval, by: 'Farm', at: at(day, time) })));
const moves = (book, day) => [HA, HB].map(g => book.weeks?.[A.keyOf(g, day)]?.intent?.move?.id ?? null);
t('#702 one press for the whole farm keeps every house’s reading and its move, a hand move included, and each part names that same move', () => {
  const book = bothHouses(), got = farmWeek(book, JUN28), kept = wholeFarm(book);
  sayTheSame(kept, HA, JUN28, got.weeks[HA], got.valves[HA], { id: 'days', crop: 'tomato', dir: 1, air: { night: 0, day: 3 } });
  sayTheSame(kept, HB, JUN28, got.weeks[HB], got.valves[HB], { id: 'small', crop: 'cucumber', dir: -1 });
  for (const g of [HA, HB]) {
    const alone = approve(book, g, JUN28, got.weeks[g]).weeks[A.keyOf(g, JUN28)];
    assert.deepStrictEqual([kept.weeks[A.keyOf(g, JUN28)].intent, kept.weeks[A.keyOf(g, JUN28)].read], [alone.intent, alone.read], g);
    assert.deepStrictEqual(seasonTitles(kept, g, JUN28).length, 1, 'one steer in Water’s season');
  }
  const shape = SH.check(planOf(kept));
  assert.deepStrictEqual([shape.unknown, shape.wrong], [[], []], 'the approval is in the plan’s shape');
  assert.deepStrictEqual(moves(book, JUN28), [null, null], 'a week not approved keeps no move');
  // the walk after judges the move kept: the same reading again rules it out, and only in the book that kept it
  const after = b => farmWeek(walk(b, HA, JUL5, { tomato: LUSH, cherry: EVEN }), JUL5).weeks[HA];
  assert.deepStrictEqual([!!reason(after(kept), 'days'), !!reason(after(book), 'days')], [true, false]);
});
t('#702 Undo puts back the week before it on two devices, whichever joins first; a later press on one device stands over an earlier one on the other, whole', () => {
  const from = bothHouses(), kept = wholeFarm(from), undone = A.undoApproval(kept, JUN28, { at: at(JUN28, '14:30') });
  for (const book of [joined(kept, undone, kept), joined(kept, kept, undone), joined(from, undone, kept), joined(from, kept, undone)]) {
    assert.deepStrictEqual([A.approvalOf(book, JUN28), moves(book, JUN28)], [null, [null, null]]);
    assert.deepStrictEqual([SH.check(planOf(book)).unknown, SH.check(planOf(book)).wrong], [[], []]);
  }
  assert.strictEqual(farmWeek(walk(undone, HA, JUL5, { tomato: LUSH, cherry: EVEN }), JUL5).weeks[HA].move.first.id, 'days', 'a move taken back is not judged');
  const second = walk(from, HA, JUN28, { cherry: LUSH }), later = wholeFarm(second, JUN28, '15:00');
  for (const book of [joined(from, kept, later), joined(from, later, kept)]) {
    assert.deepStrictEqual(A.approvalOf(book, JUN28), A.approvalOf(later, JUN28));
    assert.deepStrictEqual(moves(book, JUN28), moves(later, JUN28));
  }
  const back = A.undoApproval(wholeFarm(kept, JUN28, '15:00'), JUN28, { at: at(JUN28, '15:05') });
  assert.deepStrictEqual([A.approvalOf(back, JUN28).zones, moves(back, JUN28)], [A.approvalOf(kept, JUN28).zones, moves(kept, JUN28)], 'Undo of a second press restores the first');
});
t('#702 two devices approve an extra run for the same zone and day, each for its own reason: one stands, and taking it back leaves none', () => {
  const from = bothHouses(), on = '2027-07-03', day = '2027-07-02';
  const say = (book, reason, fate, time) => A.answerOneOff(book, HA, day, { zoneId: 'a-all', reason, on, fate, minutes: 60, at: at(day, time) });
  const mine = say(from, 'missed-rain:2027-06-30', 'approved', '08:00'), theirs = say(from, 'missed-rain:2027-07-01', 'approved', '08:05');
  const yes = book => A.oneOffsOf(book, day).filter(a => a.fate === 'approved').map(a => a.reason);
  const drawn = book => WS.collectHouseSeason(engOf(book), HA, { today: '2027-07-04', year: 2027 }).zones.find(z => z.zoneId === 'a-all')?.oneOffs.length ?? 0;
  for (const both of [joined(from, mine, theirs), joined(from, theirs, mine)]) {
    assert.deepStrictEqual([yes(both), drawn(both)], [['missed-rain:2027-07-01'], 1]);
    const back = say(both, 'missed-rain:2027-07-01', 'open', '08:10');
    assert.deepStrictEqual([yes(back), drawn(back)], [[], 0]);
    assert.deepStrictEqual(yes(say(back, 'missed-rain:2027-06-30', 'approved', '08:09')), ['missed-rain:2027-06-30'], 'a yes given after it stands, on a clock a minute behind too');
  }
});
t('#702 a one-off approved on one device and one left alone on the other both stand', () => {
  const from = bothHouses(), ask = { reason: 'missed-rain:2027-07-01', on: '2027-07-03', minutes: 30 };
  const mine = A.answerOneOff(from, HA, '2027-07-02', { ...ask, zoneId: 'a-all', fate: 'approved', at: at('2027-07-02') });
  const theirs = A.answerOneOff(from, HB, '2027-07-02', { ...ask, zoneId: 'b-cuke', fate: 'declined', at: at('2027-07-02') });
  const both = joined(from, mine, theirs);
  assert.deepStrictEqual(A.oneOffsOf(both, '2027-07-02').map(a => [a.zoneId, a.fate, a.on]).sort(), [['a-all', 'approved', '2027-07-03'], ['b-cuke', 'declined', '2027-07-03']]);
  const { zones } = WS.collectHouseSeason(engOf(both), HA, { today: '2027-07-04', year: 2027 });
  assert.deepStrictEqual(zones.find(z => z.zoneId === 'a-all').oneOffs, [{ date: '2027-07-03', label: '+30 min' }], 'Water’s season marks the day it runs');
});

// ── what Scout is given to explain (#1016) ──
const LUSH_FULL = { tomato: LUSH, cherry: EVEN };
const twice = () => walk(walk(bookOf(ZONES.shared), HA, JUN21, LUSH_FULL), HA, JUN28, LUSH_FULL);
const optsOf = more => ({ forecast: forecast(JUN28), ...more });
const toldOf = (book, g = HA, more = {}, base) => { const eng = engOf(book, base); return HW.told(eng, FW.farmWeek(eng, JUN28, optsOf(more)), g, JUN28); };
t('#1016 Scout’s record holds the engine’s move with its reason, each way ruled out with its own, and what was open besides', () => {
  const book = twice(), warm = { houseAir: { [HA]: { highF: 86 } } }, eng = engOf(book), { move } = FW.farmWeek(eng, JUN28, optsOf(warm)).weeks[HA], got = toldOf(book, HA, warm);
  assert.deepStrictEqual([got.decision, got.move, got.how, got.why, got.alsoReaches], ['move', move.first.label, move.first.how, move.first.why, ['cherry tomatoes']]);
  assert.deepStrictEqual(got.ruledOut, move.ways.filter(w => w.ruledOut).map(w => ({ way: w.label, reason: w.ruledOut })));
  assert.deepStrictEqual([...got.alsoOpen || [], ...got.ruledOut.map(w => w.way), got.move].sort(), move.ways.map(w => w.label).sort(), 'every way is in one place');
  assert.ok(got.restsOn.length && !got.changesWith && !got.action);
});
t('#1016 a house told to wait, one not walked and one not walked for two weeks each hold no move and say what would change it', () => {
  const wait = toldOf(walk(bookOf(ZONES.shared), HA, JUN28, LUSH_FULL)), unwalked = toldOf(walk(bookOf(ZONES.shared), HA, JUN21, LUSH_FULL)), never = toldOf(bookOf(ZONES.shared));
  assert.deepStrictEqual([wait, unwalked, never].map(x => [x.decision, x.move, x.how]), [['wait', undefined, undefined], ['no walk this week', undefined, undefined], ['no walk for two weeks', undefined, undefined]]);
  assert.ok(wait.changesWith && wait.walkedOn && !unwalked.walkedOn && !never.walkedOn);
  assert.ok([unwalked, never].every(x => x.missing.includes(HW.LACKS.walk) && !x.restsOn), 'a week with no walk says so, and rests on nothing');
  assert.strictEqual(toldOf(walk(bookOf(ZONES.shared), HA, JUN28, { tomato: EVEN, cherry: EVEN })).decision, 'nothing to change');
});
t('#1016 limp plants on dry soil are a call to water now, never a wait, walked or not, and stand beside a move', () => {
  const eng = engOf(bookOf(ZONES.shared)), bedId = steered(eng, HA, JUN28).find(o => F.moveCropOf(eng, o) === 'tomato').bedId;
  const limp = book => K.turgor(book, HA, JUN28, { crop: 'tomato', answer: 'limp', meter: { zoneId: 'a-all', bedId, band: 'Too dry' }, at: at(JUN28) });
  const once = toldOf(limp(walk(bookOf(ZONES.shared), HA, JUN28, LUSH_FULL))), never = toldOf(limp(bookOf(ZONES.shared))), moved = toldOf(limp(twice()));
  for (const x of [once, never]) assert.deepStrictEqual([x.decision, x.midday, x.action, x.changesWith], ['midday call', 'Water today', 'Water today', undefined]);
  assert.deepStrictEqual([moved.decision, moved.midday], ['move', 'Water today']);
});
t('#1016 a look the rest of the walk speaks against is not answered as if it had been tried', () => {
  const eng = engOf(K.problem(walk(bookOf(ZONES.shared), HA, JUN28, { tomato: LUSH, cherry: EVEN }), HA, JUN28, { code: 'bullish', at: at(JUN28) }));
  const ask = look => HW.whatIf(eng, HA, JUN28, optsOf(), { crops: ['tomato'], look }).other;
  assert.deepStrictEqual([ask(0), ask(1)], [true, false]);
});
t('#1016 what the model lacked is named, and every input it can rest on or lack has a name', () => {
  assert.ok(HW.LACKS['house-air'] && toldOf(twice()).missing.includes(HW.LACKS['house-air']));
  assert.ok(!toldOf(twice(), HA, { houseAir: { [HA]: { highF: 86 } } }).missing.includes(HW.LACKS['house-air']));
  assert.deepStrictEqual(Object.keys(HW.RESTS).sort(), [...(Array.isArray(F.ENGINE_INPUTS) ? F.ENGINE_INPUTS : Object.keys(F.ENGINE_INPUTS))].sort());
  const eng = engOf(bookOf(ZONES.shared)), bare = FW.farmWeek(eng, JUN28, {}).notKnown;
  const unnamed = [...new Set(Object.values(bare).flat())].filter(k => !HW.LACKS[k] && !['steered-crop', 'leaf-count', 'full-run', 'held-now'].includes(k));
  assert.deepStrictEqual(unnamed, []);
});
t('#1016 a what-if is the model asked again with that look: a walk that said Lush gives the same week, one that said Balanced gives no move, and the plan is not touched', () => {
  const book = walk(walk(bookOf(ZONES.shared), HA, JUN21, LUSH_FULL), HA, JUN28, { tomato: EVEN, cherry: EVEN }), eng = engOf(book), before = JSON.stringify(eng.plan);
  const as = look => { const x = HW.whatIf(eng, HA, JUN28, optsOf(), { crops: ['tomato'], look }); return HW.told(x.eng, x.farm, HA, JUN28); };
  const { mind: _a, ...lush } = as(1), { mind: _b, ...walked } = toldOf(twice());
  assert.deepStrictEqual(lush, walked);
  assert.strictEqual(toldOf(book).decision, 'nothing to change');
  assert.strictEqual(as(0).move, undefined);
  assert.strictEqual(JSON.stringify(eng.plan), before);
  assert.strictEqual(HW.whatIf(eng, HA, JUN28, optsOf(), { crops: ['pepper'], look: 1 }), null, 'a crop that is not there');
});
finished = true;
