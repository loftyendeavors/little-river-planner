'use strict';
/* Making a garden and changing the layout (#1413, js/gardenblock.js and js/layoutdraft.js), with no browser.
 *   1. one line of words gives the figures it says, and nothing it doesn't: what isn't understood is refused, not guessed
 *   2. 12 beds of 30 in by 50 ft with 18 in paths are a block of 46 ft 6 in by 50 ft with 1,500 sq ft of beds, and lie that way on the ground
 *   3. a standing garden with another width, length or path keeps its first bed's corner and its other paths, whichever way it is turned
 *   4. a draft changes nothing; what it comes to is one step, and the step taken back gives the same plan
 *   5. beds taken out: with nothing in them they go; with a crop not sown the grower is asked, and it moves only where it fits; with a sown one
 *      they stay until its last pick; with crops that are over they leave the ground and keep their records
 *   6. no other garden's record changes, its place on the Map with it
 *   7. a plan changed underneath: every change of either side stands, field by field; a garden moved here and reshaped there is both; what has gone is said
 *   8. a line taken back leaves the others
 * Subjects are made on the plan given, in a garden of the test's own: nothing here names a garden, a crop or a bed of any plan.
 * usage: node gardenmaker_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = [];
let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.filter(r => r.ok).length, of: results.length + (finished ? 0 : 1), failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
process.on('uncaughtException', e => { console.log(String(e.stack).split('\n').slice(0, 4).join(' | ')); process.exit(1); });
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), Geo = req('mapgeo.js'), Rails = req('rails.js'), Fore = req('forecast.js'), Seeds = req('seedlib.js'), B = req('gardenblock.js'), D = req('layoutdraft.js'), Nursery = req('nursery.js'), Trays = req('trays.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), farm = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const json = JSON.stringify, near = (a, b, by = 0.03) => Math.abs(a - b) <= by;

// 1. one line of words
const TWELVE = { beds: 12, w: 2.5, l: 50, path: 1.5 };
const SAID = [
  ['Twelve beds, 30 inches by 50 feet, 18 inch paths', TWELVE], ['12 beds 30 inches by 50 feet 18 inch paths', TWELVE], ['12 beds, 30 in x 50 ft, 18 in paths', TWELVE],
  ['12 beds 30" × 50\' with 18" paths', TWELVE], ['twelve thirty-inch by fifty foot beds with eighteen inch paths', TWELVE], ['Twelve beds 2 and a half feet by 50 feet, paths of one and a half feet', TWELVE],
  ['2 ft 6 in by 50 ft', { w: 2.5, l: 50 }], ['20 beds, 3 feet by 100 feet 6 inch paths', { beds: 20, w: 3, l: 100, path: 0.5 }], ['one hundred and twenty beds', { beds: 120 }],
  ['a tunnel with four beds 4 feet wide and 48 feet long', { type: 'tunnel', beds: 4, w: 4, l: 48 }], ['18-inch paths', { path: 1.5 }]
];
for (const [text, want] of SAID) {
  const got = B.read(text);
  check(`"${text}" is read as it is said`, got.spec && json(Object.entries(got.spec).sort()) === json(Object.entries(want).sort()), got);
}
const NOT = ['', '30 by 50 feet', 'twelve carrots', 'twelve beds of carrots', '300 beds', 'two and a half beds', 'six beds, 3 feet by 5000 feet', 'twelve beds, ten beds', '12 beds 30 inches', 'paths', 'a tunnel in the field'];
check('what is not understood, or can’t be, gives no figures and says why', NOT.every(t => !B.read(t).spec && B.read(t).why), NOT.filter(t => B.read(t).spec));

// 2. the block
const size = B.size(TWELVE);
check('12 beds of 30 in by 50 ft with 18 in paths: 46 ft 6 in by 50 ft, 1,500 sq ft of beds', B.feet(size.wide) === '46 ft 6 in' && B.feet(size.long) === '50 ft' && size.sqft === 1500, size);
const K = 4, SHAPE = (b, i) => ({ id: 'b' + (i + 1), x: b.x, y: b.y, rot: b.rot, W: b.w * K, L: b.l * K }), laid = rot => B.lay(TWELVE, { x: 500, y: 300, rot }, K).map(SHAPE);
for (const rot of [0, 23, 90, 200]) {
  const box = Geo.boxAll(laid(rot), rot), paths = B.paths(laid(rot));
  check(`turned ${rot}: the block lies about the place pressed, in its size, with every path`, near(box.u1 - box.u0, 46.5 * K) && near(box.v1 - box.v0, 50 * K) && Geo.outOf(rot, box.u, box.v).every((n, i) => near(n, [500, 300][i])) && paths.length === 11 && paths.every(p => near(p, 1.5 * K)), { box, paths });
}

// 3. a garden that stands
const put = (shapes, m) => shapes.map(x => ({ ...x, ...m.get(x.id) }));
for (const [rot, first] of [[0, 'b1'], [35, 'b12'], [90, 'b1']]) {
  const from = laid(rot), wide = put(from, B.set(from, { w: 4 * K }, first)), long = put(from, B.set(from, { l: 30 * K }, first)), apart = put(from, B.set(from, { path: 3 * K }, first));
  const corner = (shapes, id) => Geo.corners(shapes.find(x => x.id === id)).map(c => Geo.into(rot, c[0], c[1])), outer = shapes => (first === 'b1' ? Math.min(...corner(shapes, first).map(c => c[0])) : Math.max(...corner(shapes, first).map(c => c[0]))), top = shapes => Math.min(...corner(shapes, first).map(c => c[1]));
  check(`turned ${rot}: wider beds keep every path and the first bed’s side`, B.paths(wide).every(p => near(p, 1.5 * K)) && near(outer(wide), outer(from)) && wide.every(x => x.W === 4 * K && x.L === 50 * K));
  check(`turned ${rot}: another path is every path, and no bed changes size`, B.paths(apart).every(p => near(p, 3 * K)) && near(outer(apart), outer(from)) && apart.every(x => x.W === 2.5 * K));
  check(`turned ${rot}: shorter beds stay in one line`, long.every(x => x.L === 30 * K && near(Geo.into(rot, x.x, x.y)[1], Geo.into(rot, long[0].x, long[0].y)[1])) && near(top(long), top(from)));
}
const twoRows = [...laid(0).slice(0, 4), ...laid(0).slice(0, 4).map((x, i) => ({ ...x, id: 'c' + i, y: x.y + 53 * K }))], shorter = put(twoRows, B.set(twoRows, { l: 20 * K }, 'b1'));
check('two rows of beds keep the ground between their ends', near((shorter[4].y - shorter[4].L / 2) - (shorter[0].y + shorter[0].L / 2), 3 * K));

// ── a garden of the test's own, off the rest of the farm ──
const YEAR = +farm.settings.year, FT = +farm.map.ftPerPx || 0.25, P = 1 / FT, day = (md, y = YEAR) => E.s2d(`${y}-${md}`);
const far = Math.max(0, ...farm.beds.filter(b => b.px).map(b => +b.px.y)) + 600;
const GARDEN = { id: 't-front', name: 'Test Front', type: 'field', active: true, order: 900, ...Lib.gardenTypes.field, onMap: { x: 10, y: 20 } }, BACK = { ...GARDEN, id: 't-back', name: 'Test Back', order: 901, onMap: { x: 300, y: 20 } };
const rowOf = (garden, n, y) => B.lay({ beds: n, w: 3.5, l: 20, path: 1.5 }, { x: 500, y, rot: 0 }, P).map((b, i) => ({ id: `${garden.id}-${i + 1}`, bed: String(i + 1), gardenId: garden.id, type: 'IG', orient: 'NS', w: b.w, l: b.l, active: true, px: { x: b.x, y: b.y, rot: 0 } }));
const bare = { ...farm, gardens: [...farm.gardens, GARDEN, BACK], beds: [...farm.beds, ...rowOf(GARDEN, 15, far), ...rowOf(BACK, 6, far + 200)] };
const eng0 = E.create(bare, Lib, { sowing: false }), ROOT = Lib.crops.find(c => /^carrot/i.test(c.name || '')) || Lib.crops.find(c => c.method === 'DS' && !eng0.isPerennial(c) && !eng0.isCoverCrop(c));
const crop = (id, bed, date, more = {}) => ({ id, bedId: bed, cropId: ROOT.id, date: `${YEAR}-${date}`, ...more });
const withCrops = (plan, list) => ({ ...plan, plantings: [...plan.plantings, ...list] }), engine = plan => E.create(plan, Lib);
const LAST = [13, 14, 15].map(n => `t-front-${n}`), SOWN = { done: { field: `${YEAR}-05-01` } };
const settle = (draft, today = day('07-23')) => D.settle(draft, engine(draft.base), { today, lib: Lib });
const linesOf = (draft, settled = settle(draft)) => D.lines(draft, settled, { was: engine(draft.base), now: engine(draft.want) });
const partsOf = draft => linesOf(draft).flatMap(l => l.parts || []).map(p => p.what);
const takeStep = (plan, ops, back) => {
  const out = { ...plan };
  for (const op of back ? [...ops].reverse() : ops) {
    const from = back ? op.after : op.before, to = back ? op.before : op.after, key = { garden: 'gardens', bed: 'beds' }[op.kind] || 'plantings';
    if (op.kind === 'map' || op.kind === 'settings') out[op.kind] = to;
    else out[key] = from && to ? out[key].map(x => (x.id === from.id ? to : x)) : to ? [...out[key], to] : out[key].filter(x => x.id !== from.id);
  }
  return out;
};
const sorted = plan => json(['gardens', 'beds', 'plantings'].map(k => [...plan[k]].sort((a, b) => (a.id < b.id ? -1 : 1))));
const idsIn = list => list.flatMap(x => x.ids);
const bedChange = (draft, id, fields) => {
  const before = draft.want.beds.find(b => b.id === id);
  return { kind: 'bed', before, after: { ...before, ...fields } };
};
const change = (draft, ids, of) => D.apply(draft, ids.map(id => bedChange(draft, id, of(draft.want.beds.find(b => b.id === id)))));
const idsOf = (plan, gardenId) => plan.beds.filter(b => b.gardenId === gardenId).map(b => b.id);
const moveBy = (draft, ids, x, y) => change(draft, ids, b => ({ px: { ...b.px, x: b.px.x + x, y: b.px.y + y } }));

// 4. a draft is one step
const planned = withCrops(bare, [crop('t-a', 't-front-13', '05-01', SOWN)]), was = sorted(planned), text = json(planned);
let draft = D.start(planned);
check('a draft with nothing changed comes to nothing', !D.step(planned, settle(draft).plan).length && !linesOf(draft).length);
draft = moveBy(draft, idsOf(planned, 't-back'), 40, 0);
draft = change(draft, ['t-front-1'], () => ({ topIn: 30 }));
const made = { id: 't-new', name: 'Field 1', type: 'field', active: true, order: 902 };
draft = D.apply(draft, [{ kind: 'garden', before: null, after: made }, ...rowOf(made, 12, far + 900).map(after => ({ kind: 'bed', before: null, after }))]);
draft = D.apply(draft, [{ kind: 'settings', before: draft.want.settings, after: { ...draft.want.settings, bedTopIn: 28 } }]);
const ops = D.step(planned, settle(draft).plan), after = takeStep(planned, ops);
check('the plan is the same while the draft waits', json(planned) === text);
check('each garden changed is a line, and each line would be saved', json(linesOf(draft).map(l => [l.gardenId, l.what, l.counts])) === json([['t-front', 'tops', true], ['t-back', 'lie', true], ['t-new', 'new', true], ['', 'farmtops', true]]), linesOf(draft).map(l => l.key));
check('one step holds all of it: the garden made with its 12 beds, the 6 beds moved, the top, and every bed’s top', ops.length === 1 + 12 + 6 + 1 + 1 && after.beds.filter(b => b.gardenId === 't-new').length === 12 && after.settings.bedTopIn === 28, ops.length);
check('the step taken back gives the plan as it was', sorted(takeStep(after, ops, true)) === was);
const touched = new Set(ops.map(o => (o.after || o.before).gardenId || (o.after || o.before).id));
check('no other garden’s record is in the step, its place on the Map with it', planned.gardens.every(g => json(after.gardens.find(x => x.id === g.id)) === json(g)) && !planned.gardens.some(g => !['t-front', 't-back'].includes(g.id) && touched.has(g.id)), [...touched]);
const home = moveBy(moveBy(D.start(planned), idsOf(planned, 't-back'), 40, 0), idsOf(planned, 't-back'), -40, 0.01);
check('a garden moved and put back where it was is no change, and leaves nothing to write', !linesOf(home).length && !D.step(planned, settle(home).plan).length, linesOf(home));

// 5. beds taken out
const outOf = (plan, ids = LAST, today) => {
  const d = D.takeOut(D.start(plan), ids);
  return { d, s: settle(d, today) };
};
const bedsLeft = (plan, id = 't-front') => plan.beds.filter(b => b.gardenId === id && b.active !== false).length;
const empty = outOf(bare);
check('beds with nothing in them go', bedsLeft(empty.s.plan) === 12 && empty.s.gone.length === 3 && !empty.s.ask.length && !empty.s.held.length && D.step(bare, empty.s.plan).every(o => o.kind === 'bed' && !o.after));
const line = linesOf(empty.d, empty.s)[0];
check('the line says 12 beds, and 15 before', json(line.parts) === json([{ what: 'beds', now: 12, was: 15, unit: 'bed' }]) && line.counts, line);

const later = LAST.map((id, i) => crop(`t-l${i}`, id, '08-10')), unsown = withCrops(bare, later), asked = outOf(unsown);
const until = eng => Math.max(...later.map(p => +eng.standsThrough(eng.planting(p.id), eng.calc(eng.planting(p.id)))));
check('beds with a crop that is not sown stay until the grower says, and the places are named', bedsLeft(asked.s.plan) === 15 && json(asked.s.ask[0].ids) === json(LAST) && asked.s.ask[0].places.size === 3 && !linesOf(asked.d, asked.s)[0].counts, asked.s.ask);
const agreed = D.moveThem(asked.d, 't-front'), moved = settle(agreed), engM = engine(moved.plan), engU = engine(unsown);
check('moved there: the three beds go, no planting is lost, each keeps its days, its length and its rows, and none lies on another', bedsLeft(moved.plan) === 12 && moved.plan.plantings.length === unsown.plantings.length && until(engM) === until(engU) && later.every(p => {
  const a = engU.calc(engU.planting(p.id)), b = engM.calc(engM.planting(p.id));
  return !LAST.includes(engM.planting(p.id).bedId) && +a.first === +b.first && a.physicalLength === b.physicalLength && a.plants === b.plants;
}) && !Rails.refusal(engU, engM, later.map(p => p.id)), moved.ask);
check('only those plantings are written', D.step(unsown, moved.plan).filter(o => !o.kind).map(o => o.after.id).sort().join() === later.map(p => p.id).sort().join());
const crowd = withCrops(unsown, [...idsOf(bare, 't-front').slice(0, 12), ...idsOf(bare, 't-back')].map((id, i) => crop(`t-c${i}`, id, '08-10')));
const tight = { ...crowd, beds: crowd.beds.map(b => (b.gardenId.startsWith('t-') || !eng0.isSoilBed(b) ? b : { ...b, l: 7 })), plantings: crowd.plantings.filter(p => p.id.startsWith('t-')) }, full = outOf(tight), forced = settle(D.moveThem(full.d, 't-front'));
check('with nowhere they fit there is no place to offer, and saying so moves nothing', full.s.ask[0].places === null && bedsLeft(forced.plan) === 15 && !D.step(tight, forced.plan).length, full.s.ask[0].places && [...full.s.ask[0].places.values()].map(x => x.to));
// every bed is taken but two that are twice as long, and in one of those the first 15 feet are
const long = { ...tight, beds: tight.beds.map(b => (['t-back-1', 't-back-2'].includes(b.id) ? { ...b, l: 40 } : b)), plantings: tight.plantings.map(p => (p.id === 't-c12' ? { ...p, ft: 15 } : p)).filter(p => p.id !== 't-c13') };
const fits = settle(D.moveThem(outOf(long, LAST.slice(0, 2)).d, 't-front')), engL = engine(fits.plan), went = later.slice(0, 2).map(p => engL.planting(p.id));
check('in a longer bed a crop keeps its own feet and leaves the rest open, past what stands there already', bedsLeft(fits.plan) === 13 && went.every(p => engL.calc(p).physicalLength === 20) && json(went.map(p => [p.bedId, p.startFt || 0])) === json([['t-back-1', 15], ['t-back-2', 0]]), [went, fits.ask]);
check('what was moved is told, with where each of them went', fits.moved.length === 1 && json([...fits.moved[0].places.values()].map(x => x.to)) === json(['t-back-1', 't-back-2']) && !asked.s.moved.length, fits.moved);
const kept = D.putBack(asked.d, LAST);
check('kept: 15 beds, and nothing to save', !linesOf(kept).length && !D.step(unsown, settle(kept).plan).length);

const sown = withCrops(bare, LAST.map((id, i) => crop(`t-s${i}`, id, '05-01', SOWN))), engS = engine(sown), r = engS.calc(engS.planting('t-s0')), held = outOf(sown, LAST, r.first);
check('beds with a sown crop stay, until its last pick', bedsLeft(held.s.plan) === 15 && !held.s.ask.length && +held.s.held[0].until === +r.last && json(held.s.held[0].ids) === json(LAST), held.s.held);
const pressed = settle(D.moveThem(held.d, 't-front'), r.first);
check('saying "move them" moves no sown planting', json(pressed.plan.plantings) === json(sown.plantings) && bedsLeft(pressed.plan) === 15);
const rest = change(held.d, ['t-back-1'], () => ({ l: 30 })), both = D.step(sown, settle(rest, r.first).plan);
check('the rest of the change is saved beside beds that stay', both.length === 1 && both[0].after.id === 't-back-1' && json(linesOf(rest, settle(rest, r.first)).map(l => l.counts)) === '[false,true]', both.length);
check('the bed can go the day after the last pick, not on it', outOf(sown, LAST, r.last).s.held.length === 1 && !outOf(sown, LAST, E.addDays(r.last, 1)).s.held.length);
const done = outOf(sown, LAST, E.addDays(r.last, 1)), left = done.s.plan.beds.filter(b => LAST.includes(b.id));
check('today is read the same as a day of the calendar and as the words the page has it in', ['2000-01-01', E.d2s(r.last), E.d2s(E.addDays(r.last, 1))].every(iso => json([outOf(sown, LAST, iso), outOf(unsown, LAST, iso)].map(x => [x.s.gone, x.s.over, x.s.held, x.s.ask.map(a => a.ids)])) === json([outOf(sown, LAST, E.s2d(iso)), outOf(unsown, LAST, E.s2d(iso))].map(x => [x.s.gone, x.s.over, x.s.held, x.s.ask.map(a => a.ids)]))) && outOf(unsown, LAST, `${YEAR + 2}-01-01`).s.over.length === 3);
check('once its crops are over a bed leaves the ground, and what grew there stays in the plan', bedsLeft(done.s.plan) === 12 && left.length === 3 && left.every(b => b.active === false) && done.s.plan.plantings.length === sown.plantings.length && done.s.over.length === 3);
const worth = plan => Fore.kept(engine(plan)).rows.reduce((n, row) => n + row.worth, 0), seeds = plan => json(Seeds.required(engine(plan), { year: YEAR }));
check('a season’s projected revenue and the seed it has used are the same once those beds are off the ground', worth(sown) > worth(bare) && worth(done.s.plan) === worth(sown) && seeds(done.s.plan) === seeds(sown), [worth(bare), worth(sown), worth(done.s.plan)]);
const mixed = outOf(withCrops(bare, [crop('t-s0', LAST[1], '05-01', SOWN), crop('t-l0', LAST[1], '09-01'), crop('t-l1', LAST[2], '08-10')]), LAST, r.first);
check('each bed is judged by itself: an empty one goes, a sown one stays, and only the third is asked about', json([mixed.s.gone, idsIn(mixed.s.held), idsIn(mixed.s.ask)]) === json(LAST.map(id => [id])), [mixed.s.gone, mixed.s.held, mixed.s.ask]);
const whole = outOf(bare, idsOf(bare, 't-back'));
check('a garden goes with its last bed', !whole.s.plan.gardens.some(g => g.id === 't-back') && whole.s.plan.gardens.some(g => g.id === 't-front'));
const stand = outOf(withCrops(bare, [crop('t-p', LAST[0], '05-01', { established: true, cropId: (Lib.crops.find(c => eng0.isPerennial(c)) || ROOT).id })]), [LAST[0]]);
check('a stand that was there before the plan holds its bed', stand.s.held.length === 1, stand.s.ask);
// what comes after a sowing says that it was sown, and so does a pick, whether or not the sowing itself was ticked
const FIRST = [LAST[0]], alone = (id, more) => withCrops(bare, [crop('t-w', id, '05-01', more)]), byRecord = ['sow', 'potup', 'harden', 'field', 'move', 'sidedress', 'harvest'].map(k => [k, alone(LAST[0], { done: { [k]: `${YEAR}-05-10` } })]);
byRecord.push(['a pick', { ...alone(LAST[0]), lrfNext: { ...(bare.lrfNext || {}), harvestEntries: [{ id: 't-pick', plantingId: 't-w', date: `${YEAR}-07-20`, qty: 3, unit: 'lb' }] } }]);
const loose = byRecord.filter(([, plan]) => { const x = outOf(plan, FIRST, day('05-20')), y = settle(D.moveThem(x.d, 't-front'), day('05-20')); return x.s.held.length !== 1 || x.s.ask.length || json(y.plan.plantings) !== json(plan.plantings) || bedsLeft(y.plan) !== 15; }).map(([k]) => k);
check('any later work recorded, or a pick, holds the bed of a crop whose sowing was never ticked', !loose.length, loose);
const same2 = [...byRecord, ['clearing', alone(LAST[0], { done: { flip: `${YEAR}-07-10` } })]].filter(([, plan]) => { const x = outOf(plan, FIRST, day('12-30')); return x.s.over.length !== 1 || worth(plan) <= worth(bare) || worth(x.s.plan) !== worth(plan) || seeds(x.s.plan) !== seeds(plan); }).map(([k]) => k);
check('and once it is over its bed can go, and its revenue and its seed stay in the season', !same2.length, same2);
const PERENNIAL = (Lib.crops.find(c => eng0.isPerennial(c)) || ROOT).id, lived = alone(LAST[0], { established: true, cropId: PERENNIAL, standEnd: `${YEAR}-10-01` }), pulled = outOf(lived, FIRST, day('12-30'));
check('so does what a stand from before the plan gave until it was pulled out, with nothing ticked', pulled.s.over.length === 1 && worth(lived) > worth(bare) && worth(pulled.s.plan) === worth(lived), [pulled.s.over.length, worth(bare), worth(lived), worth(pulled.s.plan)]);
const never = outOf(alone(LAST[0]), FIRST, day('12-30'));
check('a crop that was only ever planned leaves the season’s figures with its bed', never.s.over.length === 1 && worth(never.s.plan) === worth(bare));
const open = { ...tight, plantings: tight.plantings.filter(p => !p.bedId.startsWith('t-back')) }, own = { ...open, gardens: open.gardens.map(g => (g.id === 't-back' ? { ...g, use: 'personal' } : g)) }, offered = [open, own].map(plan => !!outOf(plan).s.ask[0].places);
check('a crop grown to sell is offered an open bed, and not one kept for the grower’s own use', json(offered) === '[true,false]', offered);
// crates and trays: what they used of the year's supplies stays used
const micro = Lib.crops.find(c => c.micro), box = (farm.containers || Lib.containers || []).find(c => c.shape !== 'round');
if (box) {
  const group = { id: 't-crates', bed: 'Crates', gardenId: 't-back', type: 'CT', ct: box.id, count: 20, active: true, px: { x: 900, y: far + 300, rot: 0 } }, plan = { ...bare, beds: [...bare.beds, group], plantings: [...bare.plantings, crop('t-box', 't-crates', '05-01', SOWN)] };
  const x = outOf(plan, ['t-crates'], day('12-30')), filled = q => { const e = engine(q); return json(Nursery.supplies(e, YEAR)); };
  check('crates taken off the ground after their crop: the crates filled and the mix they took still count', x.s.over.length === 1 && filled(plan) !== filled(bare) && filled(x.s.plan) === filled(plan), x.s.over);
}
const rack = farm.beds.find(b => eng0.isRack(b) && b.active !== false);
if (micro && rack) {
  const bench = { ...rack, id: 't-rack', bed: 'Test bench' }, plan = { ...bare, beds: [...bare.beds, bench], plantings: [...bare.plantings, crop('t-mic', 't-rack', '05-01', { cropId: micro.id, done: { sow: `${YEAR}-05-01` } })] };
  const x = outOf(plan, ['t-rack'], day('12-30')), sums = q => json(Trays.batches(engine(q), E).map(b => [b.id, b.trays, b.revenue]));
  check('a bench of trays taken out after its last batch: the batches still count', x.s.over.length === 1 && sums(plan) !== sums(bare) && sums(x.s.plan) === sums(plan), [sums(x.s.plan).length, sums(plan).length, x.s.over]);
}
const twice = withCrops(bare, [crop('t-s0', LAST[0], '05-01', SOWN), crop('t-s1', LAST[0], '05-20', { done: { sow: `${YEAR}-05-20` } })]), engT = engine(twice), longest = outOf(twice, [LAST[0]], r.first).s.held[0];
check('of two sown crops in a bed the later one holds it, sown by seed the same as set out', longest && +longest.until === +engT.calc(engT.planting('t-s1')).last && +longest.until > +r.last, longest);

// 7. the plan changed underneath
const theirs = f => (plan, ids) => ({ ...plan, beds: plan.beds.map(b => (ids.includes(b.id) ? { ...b, ...f(b) } : b)) }), FRONT = idsOf(bare, 't-front');
const bedAt = (d, id) => d.want.beds.find(b => b.id === id);
let mine = change(D.start(bare), FRONT, () => ({ media: 'bag' }));
let now = theirs(() => ({ note: 'wet', topIn: 26 }))(bare, FRONT);
let on = D.rebase(mine, now);
check('another field changed on the other device: both stand', FRONT.every(id => bedAt(on.draft, id).media === 'bag' && bedAt(on.draft, id).topIn === 26 && bedAt(on.draft, id).note === 'wet') && !on.lost.length);
check('and the step writes only what was changed here', D.step(now, settle(on.draft).plan).every(o => json({ ...o.after, media: undefined }) === json({ ...o.before, media: undefined })));
now = theirs(b => ({ px: { ...b.px, x: b.px.x + 80, y: b.px.y - 30 } }))(bare, FRONT);
const wider = d => { const at = FRONT.map(id => D.shape(eng0, bedAt(d, id))), m = B.set(at, { w: 4 * P }, FRONT[0]); return change(d, FRONT, b => ({ w: 4, px: { ...b.px, x: m.get(b.id).x, y: m.get(b.id).y } })); };
on = D.rebase(wider(D.start(bare)), now);
check('beds made wider here in a garden moved there: wider, in the new place', FRONT.every(id => near(bedAt(on.draft, id).px.x, bedAt(wider(D.start(bare)), id).px.x + 80) && near(bedAt(on.draft, id).px.y, far - 30) && bedAt(on.draft, id).w === 4));
const grown = { ...theirs(() => ({ l: 25 }))(bare, FRONT), beds: [...theirs(() => ({ l: 25 }))(bare, FRONT).beds, { ...bare.beds.find(b => b.id === FRONT[14]), id: 't-front-16', bed: '16', px: { x: 2000, y: far, rot: 0 } }] };
on = D.rebase(moveBy(D.start(bare), FRONT, 40, 8), grown);
check('a garden moved here with a bed added and its length changed there: all of it moved, the new bed with it', FRONT.every(id => bedAt(on.draft, id).l === 25 && near(bedAt(on.draft, id).px.x, bare.beds.find(b => b.id === id).px.x + 40)) && near(bedAt(on.draft, 't-front-16').px.x, 2040) && near(bedAt(on.draft, 't-front-16').px.y, far + 8));
// a garden with a ground of its own: its size and its place are carried apart
const PLOT = { x: 500, y: far, rot: 0, w: 90, l: 40 }, onPlot = (plan, ground) => ({ ...plan, gardens: plan.gardens.map(g => (g.id === 't-front' ? { ...g, ground } : g)) }), plot = onPlot(bare, PLOT), groundOf = d => json(d.want.gardens.find(g => g.id === 't-front').ground);
const ODD = [[0, 0], [100, 0], [100, 50], [40, 50]], big = { ...PLOT, w: 100, l: 50 }, here = (plan, ground) => { const d = D.start(plan), g = plan.gardens.find(x => x.id === 't-front'); return D.apply(d, [{ kind: 'garden', before: g, after: { ...g, ground } }]); };
const all = (plan, x, y) => theirs(b => ({ px: { ...b.px, x: b.px.x + x, y: b.px.y + y } }))(plan, FRONT), longerHere = change(D.start(plot), FRONT, () => ({ l: 25 }));
for (const [name, ground] of [['another size', big], ['an outline', { ...big, outline: ODD }], ['none of its own', undefined]]) {
  on = D.rebase(longerHere, onPlot(bare, ground));
  check(`beds made longer here, and the garden’s ground given ${name} there: both stand`, groundOf(on.draft) === json(ground) && FRONT.every(id => bedAt(on.draft, id).l === 25) && !on.lost.length, groundOf(on.draft));
}
on = D.rebase(here(plot, big), theirs(() => ({ l: 25 }))(plot, FRONT));
check('the garden’s ground made larger here, and its beds longer there: both stand, and the line with it', groundOf(on.draft) === json(big) && FRONT.every(id => bedAt(on.draft, id).l === 25) && json(partsOf(on.draft)) === json(['ground']), [groundOf(on.draft), partsOf(on.draft)]);
on = D.rebase(here(plot, big), onPlot(all(bare, 80, -30), { ...PLOT, x: 580, y: far - 30 }));
check('its ground made larger here, and the garden moved there: larger, in the new place', groundOf(on.draft) === json({ ...big, x: 580, y: far - 30 }), groundOf(on.draft));
const goes = D.apply(moveBy(D.start(plot), FRONT, 40, 8), [{ kind: 'garden', before: plot.gardens.find(g => g.id === 't-front'), after: { ...plot.gardens.find(g => g.id === 't-front'), ground: { ...PLOT, x: 540, y: far + 8 } } }]);
on = D.rebase(goes, onPlot(bare, { ...big, outline: ODD }));
check('the garden moved here, and its ground drawn anew there: the new ground, in the new place, and its beds on it', groundOf(on.draft) === json({ ...big, outline: ODD, x: 540, y: far + 8 }) && FRONT.every(id => near(bedAt(on.draft, id).px.x, bare.beds.find(b => b.id === id).px.x + 40)), groundOf(on.draft));
on = D.rebase(change(D.start(bare), ['t-front-1', 't-front-2'], () => ({ l: 12 })), { ...bare, beds: bare.beds.filter(b => b.id !== 't-front-1') });
check('a bed taken out on the other device is not put back, and it is said', !bedAt(on.draft, 't-front-1') && bedAt(on.draft, 't-front-2').l === 12 && on.lost.length === 1, on.lost);
on = D.rebase(change(D.start(bare), ['t-front-1', 't-front-2'], () => ({ l: 12 })), { ...bare, beds: bare.beds.map(b => (b.id === 't-front-1' ? { ...b, active: false } : b)) });
check('a bed that left the ground on the other device with what grew in it stays off, as it was, and it is said', bedAt(on.draft, 't-front-1').active === false && bedAt(on.draft, 't-front-1').l === 20 && bedAt(on.draft, 't-front-2').l === 12 && on.lost.length === 1, on.lost);
on = D.rebase(moveBy(D.start(bare), idsOf(bare, 't-back'), 9, 9), { ...bare, gardens: bare.gardens.filter(g => g.id !== 't-back'), beds: bare.beds.filter(b => b.gardenId !== 't-back') });
check('a garden taken out on the other device stays out, and it is said', !on.draft.want.gardens.some(g => g.id === 't-back') && !linesOf(on.draft).length && on.lost.length === 1, on.lost);
on = D.rebase(asked.d, withCrops(bare, later.map((p, i) => (i ? p : { ...p, done: { field: `${YEAR}-07-22` } }))));
const again = settle(on.draft);
check('a crop sown on the other device meanwhile holds its bed', json([idsIn(again.held), idsIn(again.ask)]) === json([[LAST[0]], LAST.slice(1)]), [again.held, again.ask]);
on = D.rebase(draft, { ...planned, gardens: planned.gardens.map(g => ({ ...g, note: 'n', onMap: { x: 1, y: 2 } })) });
check('a garden arranged on the Map meanwhile keeps its new place there', settle(on.draft).plan.gardens.filter(g => g.id !== 't-new').every(g => g.onMap.x === 1 && g.note === 'n') && settle(on.draft).plan.gardens.some(g => g.id === 't-new'));
const over = theirs(b => ({ px: { ...b.px, y: b.px.y + 320 } }))(bare, FRONT), onto = D.rebase(moveBy(D.start(bare), idsOf(bare, 't-back'), 0, 60), over);
check('spaces that come to lie on each other are found, by the garden changed here', D.clashes(engine(over), engine(onto.draft.want)).join() === 't-back' && !D.clashes(engine(bare), engine(moveBy(D.start(bare), idsOf(bare, 't-back'), 0, 60).want)).length, D.clashes(engine(over), engine(onto.draft.want)));

// 8. one line taken back
let two = change(moveBy(D.start(sown), idsOf(sown, 't-back'), 30, 0), ['t-back-2'], () => ({ bed: 'Long one' }));
two = D.takeOut(change(two, ['t-front-1'], () => ({ l: 30 })), [LAST[0]]);
const keys = linesOf(two).map(l => l.key), less = D.revert(two, 't-back|lie');
check('a garden moved and a bed renamed are two lines', json(keys) === json(['t-front|lie', 't-back|lie', 't-back|names']), keys);
const longer = change(D.start(bare), idsOf(bare, 't-back'), b => ({ l: 24, px: { ...b.px, y: b.px.y + 2 * P } }));
check('a garden made longer from where its beds begin is not said to be moved, and one that is also moved is', json(partsOf(longer)) === json(['l']) && json(partsOf(moveBy(longer, idsOf(bare, 't-back'), 0, 40))) === json(['l', 'moved']), [partsOf(longer)]);
check('the move taken back leaves the name, and the other garden', json(linesOf(less).map(l => l.key)) === json(['t-front|lie', 't-back|names']) && json(bedAt(less, 't-back-1').px) === json(sown.beds.find(b => b.id === 't-back-1').px) && bedAt(less, 't-back-2').bed === 'Long one');
check('the line of beds taken out takes its beds back with it', !D.revert(two, 't-front|lie').out.length && bedAt(D.revert(two, 't-front|lie'), 't-front-1').l === 20);
check('every line taken back is the plan as it was', !D.step(sown, settle(keys.reduce((d, key) => D.revert(d, key), two)).plan).length);
finished = true;
