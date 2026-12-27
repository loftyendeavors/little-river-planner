'use strict';
/* A garden's own settings (#1415, js/gardenset.js), with no browser: what is written, and what a change is said to move.
 *   1. each of the five values, of every garden, is written and read again, and nothing else of the record changes; a change of nothing is none
 *   2. a kind brings its own days of frost, or keeps it out; days set after it stand; the kind the engine reads first follows
 *   3. what can't stand is refused, and says why; a name on the Map is this one only where the garden has a place of its own
 *   4. the count is the count of plantings that changed: held, for every garden, to the engine's days of every planting of the farm, one by one
 *   5. 7 days of frost held off, then 14: the last pick moves from November 1 to 8, and back
 *   6. what is sown keeps its day, and is counted apart; a garden that keeps frost out moves nothing by days of frost
 *   7. what no longer fits the days open is named; ground booked twice by it is counted, and by its going
 *   8. a crop with days to harvest of its own in one kind of place: its first pick moves with the kind, and a cover crop, never picked, is not counted
 *   9. a planting ready after the frost is no longer picked: it is named with the reason, and the frost's day is not said as its last pick; and the way back
 * Subjects are found on the plan given: nothing here names a garden, a crop or a bed of any plan.
 * usage: node gardenset_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.filter(r => r.ok).length, of: results.length + (finished ? 0 : 1), failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
process.on('uncaughtException', e => { console.log(String(e.stack).split('\n').slice(0, 4).join(' | ')); process.exit(1); });
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), S = req('succession.js'), GS = req('gardenset.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(plan, Lib), YEAR = +plan.settings.year, md = d => E.d2s(d).slice(5);
const tools = { trouble: S.seasonTrouble, frost: S.frostNote };
const withGarden = (from, garden) => ({ ...from, gardens: from.gardens.map(g => (g.id === garden.id ? garden : g)) });
const tried = (from, id, change) => { const a = E.create(from, Lib), after = GS.after(from.gardens.find(g => g.id === id), change, Lib); return { a, b: E.create(withGarden(from, after), Lib), plan: withGarden(from, after) }; };
const moves = (from, id, change) => { const { a, b } = tried(from, id, change); return GS.moves(a, b, id, tools); };
const json = JSON.stringify, without = (o, keys) => json(Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)).sort()));

// 1. written and read
const EACH = [['name', { name: ' Lower  Field ' }, 'Lower Field', ['name']], ['open', { open: '04-01' }, '04-01', ['open']], ['close', { close: '11-15' }, '11-15', ['close']], ['days', { days: 9 }, 9, ['frostOffset']], ['type', { type: 'tunnel' }, 'tunnel', ['type', 'dtmFactor', 'frost', 'frostOffset', 'growingEnvironment']]];
for (const [key, change, want, keys] of EACH) {
  const bad = plan.gardens.filter(g => { const after = GS.after(g, change, Lib); return GS.read(after)[key] !== want || without(after, keys) !== without(g, keys); }).map(g => g.id);
  check(`${key}: written, read again, and nothing else of the garden changed`, plan.gardens.length && !bad.length, bad);
}
check('all year again takes the two days away', json(['open', 'close'].map(k => GS.read(GS.after({ ...plan.gardens[0], open: '04-01', close: '11-15' }, { open: '', close: '' }, Lib))[k])) === '["",""]');
check('a change of nothing is the same record', plan.gardens.every(g => GS.after(g, {}, Lib) === g && GS.after(g, { ...GS.read(g), type: g.type }, Lib) === g));

// 2. a kind
const field = plan.gardens.find(g => g.type === 'field' && g.active !== false && plan.beds.some(b => b.gardenId === g.id && eng.isSoilBed(b))), own = GS.after(field, { days: 7 }, Lib);
const kinds = Object.fromEntries(GS.KINDS.map(k => { const x = GS.read(GS.after({ ...own, type: k.type === 'field' ? 'tunnel' : 'field' }, { type: k.type }, Lib)); return [k.type, [x.frost, x.days]]; }));
check('a kind brings its own days of frost', json(kinds) === json({ field: [true, 0], tunnel: [true, 21], greenhouse: [false, 0] }), kinds);
check('days set with the kind stand over its own', GS.read(GS.after(own, { type: 'tunnel', days: 30 }, Lib)).days === 30);
check('the grower’s own days are told from the kind’s', GS.ownFrost(own, Lib) === 7 && GS.ownFrost(GS.after(field, { type: 'tunnel' }, Lib), Lib) === null && GS.ownFrost(GS.after(field, { type: 'greenhouse' }, Lib), Lib) === null);
const said = GS.after({ ...field, growingEnvironment: { v: 1, kind: 'outdoor', note: 'x' } }, { type: 'greenhouse' }, Lib), old = { ...field, growingEnvironment: { v: 2, kind: 'other' } };
const bedOf = id => plan.beds.find(b => b.gardenId === id && eng.isSoilBed(b));
check('the kind the engine reads first follows, and one from a later planner is left', json(said.growingEnvironment) === json({ v: 1, kind: 'heated', note: 'x' }) && json(GS.after(old, { type: 'tunnel' }, Lib).growingEnvironment) === json(old.growingEnvironment));
check('a field said to be outdoors is under cover for the engine once it is a greenhouse', !E.create(withGarden(plan, said), Lib).fieldPlantingWindow(bedOf(field.id), YEAR).from && !!eng.fieldPlantingWindow(bedOf(field.id), YEAR).from);

// 3. what can't stand
const other = plan.gardens.find(g => g.id !== field.id), no = change => GS.wrong(plan, GS.after(field, change, Lib));
check('no name, another garden’s name, one too long, and closing before opening are refused', [{ name: '  ' }, { name: other.name }, { name: 'x'.repeat(61) }, { open: '06-01', close: '05-01' }, { open: '06-01', close: '06-01' }].every(no));
check('two gardens that share a name already may change their days, and one of them its name', ![{ days: 3 }, { name: 'Alone' }].some(change => GS.wrong({ ...plan, gardens: [field, { ...other, name: field.name }] }, GS.after(field, change, Lib))));
check('its own name, a new one and one side of the season stand', ![{ name: field.name, days: 3 }, { name: 'x'.repeat(60) }, { open: '06-01' }, { close: '05-01' }, { open: '05-01', close: '06-01' }].some(no));
const placed = { ...field, onMap: { x: 4, y: 5, name: 'Low' } }, alone = GS.after(placed, { name: 'Lower' }, Lib, true), shared = GS.after(placed, { name: 'Lower' }, Lib);
check('a garden with a place of its own has this name on the Map, and keeps its place; on a shared card the card’s name stays', json(alone.onMap) === json({ x: 4, y: 5 }) && shared.onMap.name === 'Low' && json(GS.after(placed, { days: 3 }, Lib, true).onMap) === json(placed.onMap));
check('Undo names one change by itself, and several together', GS.label(field, GS.after(field, { days: 7 }, Lib)) !== GS.label(field, GS.after(field, { days: 14 }, Lib)) && /name.*days/.test(GS.label(field, GS.after(field, { name: 'Lower', days: 14 }, Lib))));

// 4. the count, the long way round
const days = r => [r.first, r.last].map(d => (E.validDate(d) ? E.d2s(d) : '')), picked = r => r.harvestDays > 0;
{
  const bad = []; let moved = 0, tests = 0, none = 0;
  for (const g of plan.gardens) {
    if (!plan.plantings.some(p => (eng.bedOf(p.bedId) || {}).gardenId === g.id)) continue;
    for (const change of [{ days: 14 }, { days: 0 }, { type: 'field' }, { type: 'greenhouse' }, { close: '09-15' }, { open: '06-15', close: '10-01', days: 3 }]) {
      const { a, b } = tried(plan, g.id, change), m = GS.moves(a, b, g.id, tools), on = [a, b].map(e => new Map(plan.plantings.filter(p => e.calc(p) && !e.isCoverCrop(e.calc(p).c) && picked(e.calc(p))).map(p => [p.id, days(e.calc(p))])));
      const want = plan.plantings.filter(p => on.every(o => o.has(p.id)) && json(on[0].get(p.id)) !== json(on[1].get(p.id))), gone = [...on[0].keys()].filter(x => !on[1].has(x)), come = [...on[1].keys()].filter(x => !on[0].has(x));
      tests++; moved += want.length; none += gone.length;
      if (json([m.picks, m.stops, m.starts].map(list => list.slice().sort())) !== json([want.map(p => p.id), gone, come].map(list => list.sort()))) bad.push([g.id, change, m.picks.length, want.length, m.stops.length, gone.length]);
      if (!gone.every(x => m.unfit.some(u => u.id === x && u.why))) bad.push([g.id, change, 'no longer picked, and not named']);
      const top = (o, more) => [...want.map(p => p.id), ...more].map(x => o.get(x)[1]).sort().at(-1), lasts = [top(on[0], gone), top(on[1], come)];
      if (json(m.last) !== json(want.length && lasts[0] !== lasts[1] ? lasts : null)) bad.push([g.id, change, 'last', m.last]);
      const by = want.map(p => E.dayDiff(b.calc(p).last, a.calc(p).last)), firsts = want.some(p => days(a.calc(p))[0] !== days(b.calc(p))[0]);
      if (want.length && !firsts && by.every(d => d > 0) !== !!(m.longer && m.longer.most > 0)) bad.push([g.id, change, 'longer', m.longer]);
      if (m.longer && json([m.longer.least, m.longer.most].map(Math.abs)) !== json([Math.min(...by.map(Math.abs)), Math.max(...by.map(Math.abs))])) bad.push([g.id, change, 'by', m.longer]);
    }
  }
  check('for every garden: the plantings said to pick on other days are the ones that do, by the days they do', tests > 50 && moved > 20 && none > 2 && !bad.length, [tests, moved, none, bad.slice(0, 5)]);
}

// 5. the example. A garden under heat whose crops are picked to the season's end, made an open field, has crops that only the frost ends
const farm = { ...plan, settings: { ...plan.settings, frostFirst: '10-25' } }, farmEng = E.create(farm, Lib);
const ends = g => { const at = days => tried(farm, g.id, { type: 'field', days }).b, late = at(60), x = at(7); return plan.plantings.filter(p => (x.bedOf(p.bedId) || {}).gardenId === g.id && x.calc(p) && x.calc(p).c.frostTender && picked(x.calc(p)) && md(late.calc(p).last) > '11-08'); };
const subject = plan.gardens.filter(g => g.active !== false).map(g => ({ g, list: ends(g) })).sort((a, b) => b.list.length - a.list.length)[0], id = subject.g.id;
const seven = tried(farm, id, { type: 'field', days: 7 }).plan, more = moves(seven, id, { days: 14 }), fourteen = tried(seven, id, { days: 14 }).plan, back = moves(fourteen, id, { days: 7 });
check('7 days after October 25 is November 1, and 14 is November 8, for each planting the frost ends', subject.list.length > 1 && json(more.last) === json([`${YEAR}-11-01`, `${YEAR}-11-08`]) && json(more.longer) === '{"least":7,"most":7}' && subject.list.every(p => more.picks.includes(p.id)) && !more.first && !more.shifted, more);
check('back to 7 days, they pick 7 days less', json(back.last) === json([`${YEAR}-11-08`, `${YEAR}-11-01`]) && json(back.longer) === '{"least":-7,"most":-7}' && back.picks.length === more.picks.length, back);

// 6. sown, and kept out
const one = subject.list[0], sownOn = E.d2s(E.addDays(E.create(seven, Lib).calc(one).sow, 3)), sown = { ...seven, plantings: seven.plantings.map(p => (p.id === one.id ? { ...p, done: { ...p.done, sow: sownOn } } : p)) };
const s = tried(sown, id, { type: 'tunnel' }), m = GS.moves(s.a, s.b, id, tools);
check('a sown planting is counted apart, and its sowing day stays', GS.moves(...Object.values(tried(sown, id, { days: 14 })).slice(0, 2), id, tools).sown === 1 && more.sown === seven.plantings.filter(p => more.picks.includes(p.id) && (p.done || {}).sow).length && [s.a, s.b].every(e => E.d2s(e.calc(e.planting(one.id)).sow) === sownOn), [m.sown, more.sown]);
const warm = tried(farm, id, { type: 'greenhouse' }).plan;
check('a garden that keeps frost out moves nothing by days of frost', moves(warm, id, { days: 30 }).same && json(moves(seven, id, { type: 'greenhouse' }).picks.slice().sort()) === json(more.picks.slice().sort()));
check('nothing changed moves nothing', GS.moves(farmEng, E.create(farm, Lib), id, tools).same);

// 7. the days open, and ground booked twice
const shut = tried(seven, id, { close: '09-15' }), late = GS.moves(shut.a, shut.b, id, tools), closedIn = e => new Set(e.plan.plantings.filter(p => e.calc(p) && e.warnings(p, e.calc(p)).some(w => w.k === 'closed')).map(p => p.id));
const before = closedIn(shut.a), now = [...closedIn(shut.b)].filter(x => !before.has(x));
check('what no longer fits the days open is named, each with its reason, and once', now.length > 0 && now.every(x => late.unfit.some(u => u.id === x && u.why)) && new Set(late.unfit.map(u => u.id)).size === late.unfit.length, [now.length, late.unfit.length]);
check('and fits again when it is open all year', GS.moves(shut.b, shut.a, id, tools).fits === late.unfit.length - GS.moves(shut.b, shut.a, id, tools).unfit.length, [late.unfit.length]);
{
  // out before the last spring frost, and the garden shut the day before its first pick
  const early = { ...seven, plantings: [{ ...one, date: `${YEAR}-04-05`, done: undefined }] }, pick = E.create(early, Lib).calc(early.plantings[0]).first, x = tried(early, id, { close: md(E.addDays(pick, -1)) });
  const p = x.b.planting(one.id), r = x.b.calc(p), m = GS.moves(x.a, x.b, id, tools), late = x.b.warnings(p, r).find(w => w.k === 'timing');
  check('a crop the closing day stops is named with that, and not with the spring frost it also meets', json(m.stops) === json([one.id]) && !!S.frostNote(x.b, p, r) && !!late && json(m.unfit) === json([{ id: one.id, why: late.t }]), [m.stops, late, m.unfit]);
}
const next = { ...one, id: 'gardenset-next', date: `${YEAR}-11-10`, done: undefined }, both = { ...seven, plantings: [...seven.plantings, next] };
const wide = moves(both, id, { days: 14 }), narrow = GS.moves(...Object.values(tried(tried(both, id, { days: 14 }).plan, id, { days: 7 })).slice(0, 2), id, tools), pairs = p => { const e = E.create(p, Lib); return e.conflicts(e.planting(next.id), e.calc(e.planting(next.id))).filter(o => !o.rest).length; };
const grown = pairs(tried(both, id, { days: 14 }).plan) - pairs(both);
check('a crop picked longer runs into the next one: the pair is counted, and settled on the way back', grown > 0 && wide.fresh === grown && narrow.settled === grown, [grown, wide.fresh, narrow.settled]);

// 8. days to harvest of its own in a kind of place, as the grower set them on Crop data
{
  const was = E.create(seven, Lib).calc(one), grown = was.c.dtm, cover = { id: 'gardenset-cover', cropId: 'cover_oats', bedId: one.bedId, date: `${YEAR}-09-20`, qty: one.qty, method: 'direct' };
  const faster = { tunnel: { dtm: grown - 5 } }, only = (p, more = []) => ({ ...seven, plantings: [{ ...p, dtm: undefined }, ...more], assumptions: { crops: { [one.cropId]: faster, cover_oats: { tunnel: { dtm: 20 } } }, ...(one.varietyId ? { varieties: { [one.varietyId]: faster } } : {}) } });
  const go = from => { const { a, b } = tried(from, id, { type: 'tunnel', days: 7 }); return { a, b, m: GS.moves(a, b, id, tools) }; };
  const x = go(only(one, [cover])), day1 = e => E.d2s(e.calc(e.planting(one.id)).first), y = go(only({ ...one, harvestMode: 'window', hw: 10 }));
  check('a crop faster under a tunnel is picked sooner there, and is said to be picked on other days, not for longer', json(x.m.picks) === json([one.id]) && json(x.m.first) === json([day1(x.a), day1(x.b)]) && day1(x.a) > day1(x.b) && !x.m.last && !x.m.longer && !x.m.shifted, x.m);
  check('a cover crop that ends on another day is not a picking', E.d2s(x.a.calc(x.a.planting(cover.id)).first) !== E.d2s(x.b.calc(x.b.planting(cover.id)).first) && !x.m.picks.includes(cover.id), x.m.picks);
  check('one picked for a set number of days is said to be sooner by the days it is, first and last', y.m.shifted < 0 && y.m.shifted === E.dayDiff(E.s2d(day1(y.b)), E.s2d(day1(y.a))) && !y.m.longer, y.m);
}

// 9. ready after the frost
{
  const at = date => ({ ...seven, plantings: [{ ...one, date, done: undefined }] }), first = p => E.create(p, Lib).calc(p.plantings[0]).first, frost = E.s2d(`${YEAR}-10-25`);
  let from = at(one.date);
  for (let i = 0; i < 8 && E.dayDiff(first(from), frost) !== 2; i++) from = at(E.d2s(E.addDays(E.s2d(from.plantings[0].date), 2 - E.dayDiff(first(from), frost))));
  const lost = moves(from, id, { days: 0 }), got = moves(tried(from, id, { days: 0 }).plan, id, { days: 7 });
  check('a planting ready two days after the frost is said to be no longer picked, by name, and no last pick is said', E.dayDiff(first(from), frost) === 2 && json([lost.picks, lost.stops, lost.starts, lost.last, lost.longer]) === json([[], [one.id], [], null, null]) && lost.unfit.length === 1 && lost.unfit[0].id === one.id && !!lost.unfit[0].why, lost);
  check('with the frost held off again it is one more that is picked', json([got.picks, got.stops, got.starts, got.last, got.longer]) === json([[], [], [one.id], null, null]) && !got.unfit.length, got);
}
finished = true;
