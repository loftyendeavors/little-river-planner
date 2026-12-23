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
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), F = req('farmcore.js'), A = req('advicelog.js'), K = req('walklog.js'), FW = req('farmweek.js'), M = req('merge.js'), WS = req('waterseason.js');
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
finished = true;
