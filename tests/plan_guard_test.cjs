'use strict';
// The plan guard (js/planshape.js), without a browser: one check of a plan's shape where a plan comes in.
//   1. every plan here opens with nothing held: the farm as a backup's plan and as the compact plan the app folder ships, the
//      sample, a new empty plan, and a plan of an older format with no version, varieties or seed of its own; and the check
//      changes none of them
//   2. the hold rules are the ones that held before, in the same words: a planting's id twice, a list missing, a record with
//      no id, a seed lot twice; the join (js/merge.js) answers each exactly as the build before's merge did
//   3. the note rules hold nothing: a bed, garden, crop or variety that is not there, a number that is not one, a day that does
//      not read as one, each noted and counted
//   4. the join, the second way in: a good pair joined, a plan cut short, a list missing and an id twice refused, a dangling
//      reference and a bad day joined with a note; and on the made-up farm the joined text is the build before's, byte for byte
//   5. part B (#187, with #220): a name, label, note, supplier or code that is an object or a list is held (and the join
//      refuses it in the same words); a variety's page address that is not a web page and a garden's traced ground that is no
//      outline are noted; the seed tables link only a web page; gate(), the one call at every way a whole plan comes in
// Start-up, and every other way in (a file, the folder, a snapshot, the cloud, a new plan, the plan the page ships, the newer
// plan it ships), are checked in a browser (maint_check.py, sections 4 and 5).
// usage: node plan_guard_test.cjs <app-dir> <plan.json: a backup's> <js of the build before>
const path = require('path'), fs = require('fs');
const [APP, PLAN, OLD] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 4).join(' | '); process.exit(1); });
process.on('exit', () => { if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); } console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`); if (!ok) fail.push(name); };
const tryCase = (name, run) => { try { const out = run(); check(name, out === true || (Array.isArray(out) && out[0] === true), Array.isArray(out) ? out[1] : out); } catch (e) { check(name, false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
global.window = global;
require(path.join(APP, 'js/engine.js'));
const IO = require(path.join(APP, 'js/planio.js')), Lib = require(path.join(APP, 'js/library.js'));
global.LRFLibrary = global.LRFLibrary || Lib;   // as a page has it: the join reads the library's crops from there
const Shape = require(path.join(APP, 'js/planshape.js')), M = require(path.join(APP, 'js/merge.js'));
const Before = OLD ? require(path.join(OLD, 'merge.js')) : null;
const clone = x => JSON.parse(JSON.stringify(x));
const opt = { crops: Lib.crops };
const holdsOf = plan => Shape.check(plan, opt).filter(x => x.level === 'hold');
const notesOf = plan => Shape.check(plan, opt).filter(x => x.level === 'note');

const backup = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const FARM = IO.split(backup).core;
const compact = IO.unpack(JSON.parse(fs.readFileSync(path.join(APP, 'data/plan.json'), 'utf8')));
const older = (() => { const p = clone(FARM); delete p.v; delete p.varieties; delete p.seedInventory; for (const x of p.plantings) delete x.varietyId; return p; })();
const blank = IO.blank(Lib, { farm: 'A farm', year: 2027, dates: {} });

// ── 1. every plan here opens, and is not changed ──
for (const [name, plan] of [['the farm as a backup’s plan', backup], ['the farm as the planner holds it', FARM], ['the farm as the compact plan the app folder ships', compact], ['the sample', IO.sample(Lib)], ['a new empty plan', blank], ['a plan of an older format (no version, varieties or seed of its own)', older]]) {
  tryCase(`${name}: nothing held, nothing noted`, () => { const got = Shape.check(plan, opt); return [got.length === 0, got.slice(0, 5)]; });
  tryCase(`${name}: the check changes nothing in it`, () => { const before = JSON.stringify(plan); Shape.check(plan, opt); Shape.check(plan); return [JSON.stringify(plan) === before, 'changed']; });
}

// ── 2. the hold rules, in the words they had ──
const twice = (() => { const p = clone(FARM); p.plantings[1] = { ...p.plantings[1], id: p.plantings[0].id }; return p; })();
const HELD = [
  ['a planting’s id twice', twice, 'plantings', 'has plantings that are not records with ids, each id once'],
  ['a planting with no id', (() => { const p = clone(FARM); delete p.plantings[3].id; return p; })(), 'plantings', 'has plantings that are not records with ids, each id once'],
  ['no beds', (() => { const p = clone(FARM); delete p.beds; return p; })(), 'beds', 'has no beds'],
  ['gardens that are not a list', (() => { const p = clone(FARM); p.gardens = {}; return p; })(), 'gardens', 'has no gardens'],
  ['a bed’s id twice', (() => { const p = clone(FARM); p.beds.push(clone(p.beds[0])); return p; })(), 'beds', 'has beds that are not records with ids, each id once'],
  ['a variety’s id twice', (() => { const p = clone(FARM); p.varieties.push(clone(p.varieties[0])); return p; })(), 'varieties', 'has varieties that are not records with ids, each id once'],
  ['a seed lot’s id twice', (() => { const p = clone(FARM); p.seedInventory = { lots: [{ id: 'l1', quantity: 1 }, { id: 'l1', quantity: 2 }], adjustments: [] }; return p; })(), 'seedInventory.lots', 'has seed lots that are not records with ids, each id once'],
  ['a change to a seed lot with no id', (() => { const p = clone(FARM); p.seedInventory = { lots: [], adjustments: [{ lotId: 'l1' }] }; return p; })(), 'seedInventory.adjustments', 'has changes to seed lots that are not records with ids, each id once'],
  // an older seed log (#218, finding 2): changes to a lot written before each had an id, beside one that has one. Held at start-up, as the join refuses it.
  ['an older seed log (a change to a seed lot with no id, beside one with an id)', (() => { const p = clone(FARM); p.seedInventory = { lots: [{ id: 'l1', quantity: 90 }], adjustments: [{ lotId: 'l1', at: '2025-03-01', kind: 'use', before: { quantity: 100 }, after: { quantity: 95 } }, { id: 'seed_adjustment_a1', lotId: 'l1', at: '2026-03-01', kind: 'use', before: { quantity: 95 }, after: { quantity: 90 } }] }; return p; })(), 'seedInventory.adjustments', 'has changes to seed lots that are not records with ids, each id once'],
];
for (const [name, plan, where, what] of HELD) {
  tryCase(`${name} is held, in the words the planner said before`, () => { const got = holdsOf(plan); return [got.length >= 1 && got[0].where === where && got[0].what === what && Shape.why(plan) === what, got]; });
}
tryCase('something that is not a plan at all is held', () => [[null, [], 'x', 3].every(x => holdsOf(x).length === 1 && Shape.why(x) === 'is not a plan'), 'not held']);
tryCase('a plan that is held is not read for notes', () => { const p = clone(twice); p.plantings[2] = { ...p.plantings[2], bedId: 'no-such-bed' }; return [notesOf(p).length === 0, Shape.check(p, opt)]; });
if (Before) {
  for (const [name, plan] of [['the farm', FARM], ...HELD.map(([n, p]) => [n, p])]) {
    tryCase(`the join answers as the build before’s did: ${name}`, () => {
      const a = M.merge(plan, plan, plan), b = Before.merge(plan, plan, plan);
      return [a.ok === b.ok && (a.why || '') === (b.why || '') && JSON.stringify(a.plan) === JSON.stringify(b.plan), { now: [a.ok, a.why], before: [b.ok, b.why] }];
    });
  }
} else check('the build before’s merge is there to compare with', false, OLD);

// ── 3. the note rules: noted, and nothing held ──
const NOTED = [
  ['a planting in a bed that is not there', p => { p.plantings[0].bedId = 'no-such-bed'; }, 'bedId'],
  ['a bed in a garden that is not there', p => { p.beds[0].gardenId = 'no-such-garden'; }, 'gardenId'],
  ['a planting of a crop that is not there', p => { p.plantings[0].cropId = 'no-such-crop'; }, 'cropId'],
  ['a planting of a variety that is not there', p => { p.plantings[0].varietyId = 'no-such-variety'; }, 'varietyId'],
  ['a number that is not one (NaN)', p => { p.plantings[0].ft = NaN; }, 'ft'],
  ['a number that is not one (Infinity)', p => { p.beds[0].ft = Infinity; }, 'ft'],
  ['a day that does not read as one', p => { p.plantings[0].date = '2027-02-30'; }, 'date'],
  ['a sowing day that is not a day', p => { p.plantings[0].sowOn = 'soon'; }, 'sowOn'],
];
for (const [name, edit, key] of NOTED) {
  tryCase(`${name}: noted, nothing held`, () => { const p = clone(FARM); edit(p); const got = Shape.check(p, opt); return [got.length === 1 && got[0].level === 'note' && got[0].where.endsWith('.' + key), got]; });
}
tryCase('what is noted is counted where it was found, and holds nothing', () => {
  const before = (Shape.counts()['a check'] || { notes: 0, holds: 0 }), p = clone(FARM); p.plantings[0].bedId = 'no-such-bed'; p.plantings[1].date = 'x';
  Shape.record('a check', Shape.check(p, opt)); const after = Shape.counts()['a check'];
  return [after.notes - before.notes === 2 && after.holds === before.holds && after.last.length === 2, after];
});

// ── 4. the join ──
const text = p => JSON.stringify(p);
const edited = (p, fn) => { const q = clone(p); fn(q); return q; };
const mine = edited(FARM, p => { p.plantings[5] = { ...p.plantings[5], ft: (+p.plantings[5].ft || 10) + 5 }; });
const theirs = edited(FARM, p => { p.plantings.push({ ...clone(p.plantings[7]), id: 'added-in-the-cloud' }); p.plantings.splice(9, 1); });
tryCase('the join: two devices’ changes to a good plan are joined', () => { const r = M.joinTexts(text(FARM), text(mine), text(theirs)); return [r.ok && r.plan.plantings.length === FARM.plantings.length, r.why]; });
tryCase('the join refuses a plan cut short', () => { const t = text(theirs); const r = M.joinTexts(text(FARM), text(mine), t.slice(0, t.length >> 1)); return [!r.ok && /could not be read/.test(r.why), r.why]; });
tryCase('the join refuses a plan with no beds', () => { const r = M.joinTexts(text(FARM), text(mine), text(edited(theirs, p => { delete p.beds; }))); return [!r.ok && r.why === 'The plan in the cloud has no beds.', r.why]; });
tryCase('the join refuses a plan with a planting’s id twice', () => { const r = M.joinTexts(text(FARM), text(edited(mine, p => { p.plantings[2] = { ...p.plantings[2], id: p.plantings[1].id }; })), text(theirs)); return [!r.ok && r.why === 'The plan here has plantings that are not records with ids, each id once.', r.why]; });
for (const [name, fn] of [['a planting in a bed that is not there', p => { p.plantings[4].bedId = 'no-such-bed'; }], ['a day that does not read as one', p => { p.plantings[4].date = '2027-13-01'; }]]) {
  tryCase(`the join: ${name} is joined, with a note`, () => {
    const was = (Shape.counts().join || { notes: 0, holds: 0 }), r = M.joinTexts(text(FARM), text(edited(mine, fn)), text(theirs)), now = Shape.counts().join || { notes: 0, holds: 0 };
    return [r.ok && now.notes - was.notes === 1 && now.holds === 0, { ok: r.ok, why: r.why, was, now }];
  });
}
tryCase('the join without js/planshape.js refuses every join: it cannot be checked', () => {
  // merge.js alone, as a page that failed to load planshape.js has it: no LRFPlanShape, and no require to fall back on
  const vm = require('vm'), box = { LRFLibrary: global.LRFLibrary }; box.self = box;
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'js/merge.js'), 'utf8'), box);
  const r = box.LRFMerge.joinTexts(text(FARM), text(mine), text(theirs));
  return [!!box.LRFMerge && !r.ok && /cannot be checked/.test(r.why || ''), { ok: r.ok, why: r.why }];
});
if (Before) {
  const PAIRS = [
    ['each side changed a planting', mine, theirs],
    ['only this device changed', mine, FARM],
    ['only the cloud changed', FARM, theirs],
    ['both changed the same planting', edited(FARM, p => { p.plantings[5].ft = 40; }), edited(FARM, p => { p.plantings[5].ft = 30; p.beds[2] = { ...p.beds[2], name: 'renamed' }; })],
  ];
  // a place names every key that says where a planting is; one neither side holds puts nothing back, so a build may add to them
  const told = r => JSON.stringify(r.report, (k, v) => (v && Array.isArray(v.keys) && v.mine && v.theirs ? { ...v, keys: v.keys.filter(key => key in v.mine || key in v.theirs) } : v));
  for (const [name, a, b] of PAIRS) {
    tryCase(`the join on the made-up farm is the build before’s, byte for byte: ${name}`, () => {
      const now = M.joinTexts(text(FARM), text(a), text(b)), was = Before.joinTexts(text(FARM), text(a), text(b));
      return [now.ok === was.ok && now.text === was.text && told(now) === told(was) && JSON.stringify(now.taken) === JSON.stringify(was.taken), { now: [now.ok, now.why], was: [was.ok, was.why] }];
    });
  }
}

// ── 5. part B (#187, with #220): words are words; page addresses and traced ground noted; one gate for every way in ──
const objName = edited(FARM, p => { p.gardens[0] = { ...p.gardens[0], name: { innerHTML: '<img src=x onerror=alert(1)>' } }; });
const TEXT_HELD = [
  ['a garden’s name that is an object', objName, `gardens.${FARM.gardens[0].id}.name`, 'has gardens with a name or a note that is not text'],
  ['a bed’s label that is an object', edited(FARM, p => { p.beds[2] = { ...p.beds[2], bed: { textContent: 'x' } }; }), `beds.${FARM.beds[2].id}.bed`, 'has beds with a name or a note that is not text'],
  ['a planting’s note that is a list', edited(FARM, p => { p.plantings[4] = { ...p.plantings[4], note: ['a', 'b'] }; }), `plantings.${FARM.plantings[4].id}.note`, 'has plantings with a name or a note that is not text'],
  ['a variety’s supplier that is an object', edited(FARM, p => { p.varieties[1] = { ...p.varieties[1], supplier: { onclick: 'x' } }; }), `varieties.${FARM.varieties[1].id}.supplier`, 'has varieties with a name or a note that is not text'],
];
for (const [name, plan, where, what] of TEXT_HELD) tryCase(`${name} is held, and the plan’s words say which`, () => { const got = holdsOf(plan); return [got.length === 1 && got[0].where === where && got[0].what === what && Shape.why(plan) === what, got]; });
// the rule holds an object exactly where the plan's written shape types the key as text, and nowhere else: a key named for one
// list and not another, or named as something other than text, is never held by it
tryCase('an object is held in a name or a note only where tests/plan_shape.cjs types that key as text on that list', () => {
  const { SHAPE } = require(path.join(__dirname, 'plan_shape.cjs')), wrong = [];
  for (const list of ['gardens', 'beds', 'plantings', 'crops', 'varieties', 'seedInventory.lots']) for (const key of ['name', 'bed', 'note', 'notes', 'supplier', 'sku', 'unit', 'lotNumber', 'storageNote']) {
    if (list !== 'seedInventory.lots' && !(FARM[list] || []).length) { wrong.push(`${list}: none on the made-up farm`); continue; }
    const typed = String(SHAPE[`${list}[].${key}`] || '').split(' ')[0].split('|').includes('text');
    const id = list === 'seedInventory.lots' ? 'l1' : FARM[list][0].id;
    const p = list === 'seedInventory.lots'
      ? edited(FARM, q => { q.seedInventory = { lots: [{ id, quantity: 10, unit: 'seeds', [key]: { onclick: 'x' } }], adjustments: [] }; })
      : edited(FARM, q => { q[list][0] = { ...q[list][0], [key]: { textContent: 'x' } }; });
    const got = holdsOf(p);
    const held = got.some(x => x.where === `${list}.${id}.${key}` && (list !== 'seedInventory.lots' || x.what === 'has seed lots with a name or a note that is not text'));
    if (held !== typed) wrong.push(`${list}.${key}: typed ${typed ? 'text' : SHAPE[`${list}[].${key}`] || 'nowhere'}, held ${held}`);
    if (list === 'seedInventory.lots' && key === 'supplier' && Shape.why(p) !== 'has seed lots with a name or a note that is not text') wrong.push(`seedInventory.lots.supplier why: ${Shape.why(p)}`);
  }
  return [wrong.length === 0, wrong];
});
// a planting waiting to be placed is a planting (tests/plan_shape.cjs ALIAS 'lrfNext.waiting[]' → 'plantings[]'): the rule holds its
// words as it holds a planting's, on the plan and in the note a saved file keeps (lrfNextKeep.keep.waiting), and nowhere else
tryCase('a planting waiting to be placed is held to a planting’s words, by the alias tests/plan_shape.cjs gives it, on the plan and in a saved file’s note', () => {
  const { SHAPE, ALIAS } = require(path.join(__dirname, 'plan_shape.cjs')), wrong = [];
  if (ALIAS['lrfNext.waiting[]'] !== 'plantings[]') wrong.push(`ALIAS lrfNext.waiting[]: ${ALIAS['lrfNext.waiting[]']}`);
  const base = clone(FARM.plantings[0]);
  for (const [at, put] of [['lrfNext.waiting', (q, w) => { q.lrfNext = { ...(q.lrfNext || {}), waiting: [w] }; }], ['lrfNextKeep.keep.waiting', (q, w) => { q.lrfNextKeep = { v: 1, keep: { waiting: [w] } }; }]]) {
    for (const key of ['note', 'name', 'bed', 'notes', 'supplier']) {
      const typed = String(SHAPE[`plantings[].${key}`] || '').split(' ')[0].split('|').includes('text');
      const p = edited(FARM, q => put(q, { ...base, id: 'w1', [key]: { innerHTML: 'x' } })), got = holdsOf(p);
      const held = got.some(x => x.where === `${at}.w1.${key}` && x.what === 'has plantings waiting to be placed with a name or a note that is not text');
      if (held !== typed) wrong.push(`${at}.${key}: typed ${typed ? 'text' : 'not text'}, held ${held}`);
    }
    const fine = edited(FARM, q => put(q, { ...base, id: 'w1', note: 'sow when the bed is free' }));
    if (holdsOf(fine).length) wrong.push(`${at}: a waiting planting with a note in words is held`);
  }
  const joined = M.joinTexts(text(FARM), text(mine), text(edited(theirs, q => { q.lrfNext = { ...(q.lrfNext || {}), waiting: [{ ...base, id: 'w1', note: ['a'] }] }; })));
  if (joined.ok || joined.why !== 'The plan in the cloud has plantings waiting to be placed with a name or a note that is not text.') wrong.push(`join: ${joined.ok} ${joined.why}`);
  return [wrong.length === 0, wrong];
});
tryCase('the made-up farm, its compact copy and an older plan hold nothing under the rule', () => [[FARM, compact, older].every(p => holdsOf(p).length === 0), [FARM, compact, older].map(p => holdsOf(p).length)]);
tryCase('a name that is a number, or empty, is not held: only an object or a list is', () => { const p = edited(FARM, q => { q.gardens[0].name = 7; q.beds[0].note = ''; q.plantings[0].note = null; }); return [holdsOf(p).length === 0, holdsOf(p)]; });
tryCase('the join refuses a plan with a garden’s name that is an object, in the same words', () => { const r = M.joinTexts(text(FARM), text(mine), text(edited(theirs, p => { p.gardens[0] = { ...p.gardens[0], name: { innerHTML: 'x' } }; }))); return [!r.ok && r.why === 'The plan in the cloud has gardens with a name or a note that is not text.', r.why]; });
const NOTED_B = [
  ['a variety’s page address that is javascript:', p => { p.varieties[0].url = 'javascript:alert(1)'; }, 'url'],
  ['a variety’s page address with a host but no web page (javascript://)', p => { p.varieties[0].url = 'javascript://example.com/%0aalert(1)'; }, 'url'],
  ['a garden’s traced ground of two dots', p => { p.gardens[0].ground = { ...(p.gardens[0].ground || {}), outline: [[0, 0], [10, 0]] }; }, 'outline'],
  ['a garden’s traced ground whose sides cross', p => { p.gardens[0].ground = { ...(p.gardens[0].ground || {}), outline: [[0, 0], [10, 10], [10, 0], [0, 10]] }; }, 'outline'],
];
for (const [name, edit, key] of NOTED_B) tryCase(`${name}: noted, nothing held`, () => { const p = clone(FARM); edit(p); const got = Shape.check(p, opt); return [got.length === 1 && got[0].level === 'note' && got[0].where.endsWith('.' + key), got]; });
tryCase('a garden’s traced ground that is a whole outline, and an https page address, are not noted', () => { const p = clone(FARM); p.gardens[0].ground = { ...(p.gardens[0].ground || {}), outline: [[0, 0], [10, 0], [10, 10], [0, 10]] }; p.varieties[0].url = 'https://seeds.example/a-variety'; return [Shape.check(p, opt).length === 0, Shape.check(p, opt)]; });
// how a garden stands on the Map, and a variety's short name (#1387)
const HOW = { x: 52, y: 159.6, turned: true, long: 64.2, apart: 21.1, spare: 12, name: 'House A' };
tryCase('a garden’s place on the Map and a variety’s short name within their bounds are not noted, and are read as they are', () => {
  const p = edited(FARM, q => { q.gardens[0].onMap = HOW; q.gardens[1].onMap = { x: -5000, y: 5000, long: 400, apart: 4, spare: 0 }; q.gardens[2].onMap = null; q.varieties[0].short = 'Tropea'; });
  return [Shape.check(p, opt).length === 0 && [HOW, p.gardens[1].onMap].every(on => M.same(Shape.onMap(on), { on, wrong: [] })) && Shape.shortName('Tropea') === 'Tropea', Shape.check(p, opt)];
});
const WRONG = { x: 'left', y: 5001, long: 39, apart: 61, spare: -1, turned: 'yes', name: 'A name of sixty letters is far too long to stand over a garden' };
for (const [part, value] of Object.entries(WRONG)) tryCase(`a garden’s place on the Map whose ${part} is ${JSON.stringify(value)}: noted, left out, the other parts read, and the plan opens`, () => {
  const p = edited(FARM, q => { q.gardens[0].onMap = { ...HOW, [part]: value }; }), before = JSON.stringify(p), got = Shape.gate(p, 'import', opt), read = Shape.onMap(p.gardens[0].onMap);
  const { [part]: gone, ...rest } = HOW;
  if (part === 'x' || part === 'y') { delete rest.x; delete rest.y; }
  return [got.ok && got.problems.length === 1 && got.problems[0].where === `gardens.${p.gardens[0].id}.onMap.${part}` && M.same(read, { on: rest, wrong: [part] }) && JSON.stringify(p) === before, [got, read]];
});
tryCase('a place on the Map that is no record, one with no y, and a short name of 15 letters or that is none: each noted and left out, and the plan opens', () => {
  const p = edited(FARM, q => { q.gardens[0].onMap = 'here'; q.gardens[1].onMap = { x: 4 }; q.varieties[0].short = 'Fifteen letters'; q.varieties[1].short = { innerHTML: 'x' }; }), got = Shape.gate(p, 'import', opt);
  return [got.ok && got.problems.length === 4 && Shape.onMap('here').on === null && Shape.onMap({ x: 4 }).on === null && !Shape.shortName('Fifteen letters') && !Shape.shortName({}), got];
});
if (Before) tryCase('the build before keeps both records: in a backup it opens and writes, in the browser’s storage, and in a join of its own edits (#1387)', () => {
  const old = f => require(path.join(OLD, f)), dressed = edited(FARM, q => { q.gardens.forEach((g, i) => { g.onMap = { ...HOW, x: i }; }); q.varieties[0].short = 'Tropea'; });
  const whole = plan => plan.gardens.every((g, i) => M.same(g.onMap, { ...HOW, x: i })) && plan.varieties[0].short === 'Tropea';
  const file = clone(old('planio.js').join(dressed, old('planio.js').split(backup).attic)), stored = old('store.js').toParts(dressed, {});
  const worked = edited(dressed, q => { q.gardens[0].notes = 'by the older build'; q.varieties[0].notes = 'by the older build'; });
  const joined = Before.joinTexts(text(dressed), text(worked), text(dressed)), first = Before.joinTexts(text(FARM), text(edited(FARM, q => { q.gardens[0].notes = 'by the older build'; })), text(dressed));
  return [whole(old('planio.js').split(file).core) && whole(old('store.js').fromParts(stored.parts, stored.buckets)) && joined.ok && whole(joined.plan) && first.ok && whole(first.plan) && first.plan.gardens[0].notes === 'by the older build', [joined.why, first.why]];
});
// where the farm is
tryCase('where the farm is, within its bounds: not noted, read to five places, and left out of a plan a page ships', () => {
  const p = edited(FARM, q => { q.settings.place = { lat: 44.1234567, lon: -72.5, name: 'Up north' }; });
  return [Shape.check(p, opt).length === 0 && M.same(Shape.place(p.settings.place), { lat: 44.12346, lon: -72.5, name: 'Up north' }) && !('place' in IO.unpack(IO.pack(p)).settings), Shape.check(p, opt)];
});
tryCase('a place for the farm that is none: noted, left out, and the plan opens', () => {
  const bad = ['Vermont', { lat: 44 }, { lat: 91, lon: 0 }, { lat: '44', lon: -72 }, { lat: 44, lon: -181 }], got = bad.map(place => Shape.gate(edited(FARM, q => { q.settings.place = place; }), 'import', opt));
  return [got.every(g => g.ok && g.problems.length === 1 && g.problems[0].where === 'settings.place') && bad.every(b => Shape.place(b) === null), got];
});
tryCase('the farm’s phone number: read as its digits, left out of a plan a page ships, and one that is none noted while the plan opens', () => {
  const put = value => edited(FARM, q => { q.settings.phone = value; }), good = put('5085550123'), bad = ['555-0123', 5085550123, { a: 1 }, '50855501234'].map(value => Shape.gate(put(value), 'import', opt));
  return [!Shape.check(good, opt).length && ['(508) 555-0123', '+1 508 555 0123', '5085550123'].every(x => Shape.phone(x) === '5085550123') && !Shape.phone('+44 20 7946 0958') && !Shape.phone('508-555-01234')
    && !('phone' in IO.unpack(IO.pack(good)).settings) && bad.every(g => g.ok && g.problems.length === 1 && g.problems[0].where === 'settings.phone'), bad.map(g => g.problems)];
});
if (Before) tryCase('the build before keeps where the farm is: in a backup, in the browser’s storage, and in a join of its own edits', () => {
  const old = f => require(path.join(OLD, f)), place = { lat: 44.12345, lon: -72.5, name: 'Up north' }, put = edited(FARM, q => { q.settings.place = place; }), worked = edited(put, q => { q.gardens[0].notes = 'by the older build'; });
  const file = clone(old('planio.js').join(put, old('planio.js').split(backup).attic)), stored = old('store.js').toParts(put, {}), joined = Before.joinTexts(text(FARM), text(edited(FARM, q => { q.settings.farm = 'Renamed'; })), text(worked));
  return [[old('planio.js').split(file).core, old('store.js').fromParts(stored.parts, stored.buckets), joined.plan].every(p => M.same(p.settings.place, place)) && joined.plan.settings.farm === 'Renamed', joined.why];
});
tryCase('an answer about next year’s beds that can’t be read is noted, and the plan opens; one that keeps every bed is not', () => {
  const line = more => ({ year: 2026, set: [{ key: 'kale|bunch', beds: 3, out: ['p1'], add: [{ from: '2026-09-07', to: '2026-10-04' }], ...more }] }), put = beds => edited(FARM, q => { q.settings.nextBeds = beds; });
  const wrong = ['yes', { year: 2026 }, line({ key: 4 }), line({ beds: '3' }), line({ out: 'p1' }), line({ add: [{ from: 'May', to: '2026-10-04' }] })].map(beds => Shape.gate(put(beds), 'import', opt)), fine = [line(), line({ out: [], add: [] }), { year: 2026, set: [] }].flatMap(beds => Shape.check(put(beds), opt));
  return [wrong.every(g => g.ok && g.problems.length === 1 && g.problems[0].where === 'settings.nextBeds') && !fine.length, [wrong, fine]];
});
// where a harvest was picked, and the order the gardens are walked in at harvest
tryCase('the rows of a harvest are read in the order of the rows, and a line that is none, or a row said twice, is passed over', () => {
  const line = (row, from, to) => ({ row, from, to }), read = Shape.pickPart([line(3, 0, 8), line(1, 2.5, 8), line(3, 8, 12), line(0, 0, 8), line(2, 8, 8), line(2, -1, 8), line(4, 0, '8'), null]);
  return [M.same(read, [line(1, 2.5, 8), line(3, 0, 8)]) && [undefined, null, 'all', {}, [], [line(1.5, 0, 8)]].every(x => Shape.pickPart(x) === null), read];
});
tryCase('an answer about next year’s yields that can’t be read is noted, and the plan opens; one that keeps every yield is not', () => {
  const line = more => ({ year: 2026, set: [{ kind: 'crops', id: 'kale', env: 'field', was: null, to: 2, ...more }] }), wrong = ['yes', { year: 2026 }, line({ to: '2' }), line({ kind: 'beds' }), line({ was: -1 })].map(own => Shape.gate(edited(FARM, q => { q.settings.ownYields = own; }), 'import', opt));
  const fine = [line(), { year: 2026, set: [] }].flatMap(own => Shape.check(edited(FARM, q => { q.settings.ownYields = own; }), opt));
  return [wrong.every(g => g.ok && g.problems.length === 1 && g.problems[0].where === 'settings.ownYields') && !fine.length, [wrong, fine]];
});
tryCase('a promise that is no number of weeks is noted by its crop, and the plan opens; one of 0 to 53 weeks is not', () => {
  const put = told => edited(FARM, q => { q.settings.promised = told; }), wrong = [54, -1, 1.5, '2', null].map(n => Shape.gate(put({ 'kale|bunch': n, 'pea|lb': 2 }), 'import', opt)), whole = ['two', [2]].map(told => Shape.gate(put(told), 'import', opt)), fine = Shape.check(put({ 'kale|bunch': 0, 'pea|lb': 53 }), opt);
  return [wrong.every(g => g.ok && g.problems.length === 1 && g.problems[0].where === 'settings.promised.kale|bunch') && whole.every(g => g.ok && g.problems.length === 1 && g.problems[0].where === 'settings.promised') && !fine.length, [wrong, whole, fine]];
});
tryCase('a harvest order that is no list of gardens is noted, and the plan opens; one that names a garden gone from the farm is not', () => {
  const ids = FARM.gardens.map(g => g.id), got = ['north', { 0: ids[0] }, [ids[0], 4]].map(order => Shape.gate(edited(FARM, q => { q.settings.harvestOrder = order; }), 'import', opt)), fine = Shape.check(edited(FARM, q => { q.settings.harvestOrder = [ids[2], 'gone']; }), opt);
  return [got.every(g => g.ok && g.problems.length === 1 && g.problems[0].where === 'settings.harvestOrder') && !fine.length, [got, fine]];
});
if (Before) tryCase('the build before keeps the order walked, the rows of a harvest and that it was left short: in a backup, in the browser’s storage, and in a join of its own edits', () => {
  const old = f => require(path.join(OLD, f)), order = [FARM.gardens[2].id, FARM.gardens[0].id], entry = { id: 'pick', plantingId: FARM.plantings[0].id, cropId: FARM.plantings[0].cropId, date: '2027-06-02', name: 'Head lettuce', unit: 'head', thing: '', space: 'Bed', marketable: 3, culls: 0, use: 'commercial', part: [{ row: 1, from: 0, to: 8 }], left: true };
  const put = edited(FARM, q => { q.settings.harvestOrder = order; q.lrfNext = { ...(q.lrfNext || {}), harvestEntries: [entry] }; }), walks = p => M.same(p.settings.harvestOrder, order), whole = p => walks(p) && M.same(p.lrfNext.harvestEntries, [entry]);
  const file = clone(old('planio.js').join(put, old('planio.js').split(backup).attic)), stored = old('store.js').toParts(put, {}), joined = Before.joinTexts(text(put), text(edited(put, q => { q.settings.farm = 'Renamed'; })), text(edited(put, q => { q.gardens[0].notes = 'by the older build'; })));
  return [walks(old('planio.js').split(file).core) && [old('store.js').fromParts(stored.parts, stored.buckets), joined.plan].every(whole) && joined.plan.settings.farm === 'Renamed', joined.why];
});
const SL = require(path.join(APP, 'js/seedlib.js'));
tryCase('the seed tables link a variety’s page only where its address is a web page (js/seedlib.js hostOf)', () => {
  const got = ['https://www.seeds.example/x', 'http://seeds.example/x', 'javascript://example.com/%0aalert(1)', 'javascript:alert(1)', 'data:text/html,x', 'not an address'].map(SL.hostOf);
  return [JSON.stringify(got) === JSON.stringify(['seeds.example', 'seeds.example', '', '', '', '']), got];
});
tryCase('the gate: a held plan may not open, says why in the planner’s words, and is counted where it came in', () => {
  const was = (Shape.counts().folder || { checks: 0, holds: 0, notes: 0 }), g = Shape.gate(twice, 'folder', opt), now = Shape.counts().folder;
  return [g.ok === false && g.why === 'has plantings that are not records with ids, each id once' && now.checks - was.checks === 1 && now.holds - was.holds === 1 && now.notes === was.notes, { g: [g.ok, g.why], was, now }];
});
tryCase('the gate: notes never stop a plan, and are counted where it came in', () => {
  const p = edited(FARM, q => { q.plantings[0].bedId = 'no-such-bed'; }), was = (Shape.counts().cloud || { checks: 0, holds: 0, notes: 0 }), g = Shape.gate(p, 'cloud', opt), now = Shape.counts().cloud;
  return [g.ok === true && g.why === '' && g.problems.length === 1 && now.notes - was.notes === 1 && now.holds === was.holds, { g: [g.ok, g.why], was, now }];
});
tryCase('the gate changes nothing in the plan it reads', () => { const p = clone(objName), before = JSON.stringify(p); Shape.gate(p, 'import', opt); Shape.gate(FARM, 'import', opt); return [JSON.stringify(p) === before, 'changed']; });

// ── 6. #312: fertilizer injectors in the plan guard and old-plan round-trip ──
const Store = require(path.join(APP, 'js/store.js'));
tryCase('an old plan with no feedInjectors round-trips byte-for-byte through Shape, IO, Store, and Merge', () => {
  const before = JSON.stringify(FARM);
  const splitOut = IO.split(backup);
  const reJoined = IO.join(splitOut.core, splitOut.attic);
  const parts = Store.toParts(FARM, {});
  const fromStore = Store.fromParts(parts.parts, parts.buckets);
  const merged = M.merge(FARM, FARM, FARM);
  return [Shape.check(FARM, opt).length === 0 && JSON.stringify(FARM) === before && !('feedInjectors' in (fromStore.lrfNext?.waterFeed || {}))
    && M.same(fromStore, FARM) && JSON.stringify(reJoined) === JSON.stringify(backup) && merged.ok && JSON.stringify(merged.plan) === before, 'changed'];
});
tryCase('valid feedInjectors (1 to 3 records) pass with nothing held and nothing noted', () => {
  const g0 = FARM.gardens[0].id;
  const g0Beds = new Set(FARM.beds.filter(b => b.gardenId === g0).map(b => b.id));
  const pOther = FARM.plantings.find(p => !g0Beds.has(p.bedId)).id;
  const inj = [{ id: 'inj-1', name: 'Injector 1', strength: 2.7, plantingIds: [pOther], gardenIds: [] }, { id: 'inj-2', name: 'Injector 2', strength: 0, plantingIds: [], gardenIds: [g0] }];
  const inPlan = edited(FARM, q => { q.lrfNext = { ...(q.lrfNext || {}), waterFeed: { feedInjectors: inj } }; });
  const inFile = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { waterFeed: { feedInjectors: inj } } }; });
  return [Shape.check(inPlan, opt).length === 0 && Shape.check(inFile, opt).length === 0, [Shape.check(inPlan, opt), Shape.check(inFile, opt)]];
});
tryCase('feedInjectors with duplicate ids, missing ids, or non-text name are held, and refused by the join', () => {
  const dup = edited(FARM, q => { q.lrfNext = { waterFeed: { feedInjectors: [{ id: 'i1', name: 'A', strength: 2 }, { id: 'i1', name: 'B', strength: 3 }] } }; });
  const noId = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { waterFeed: { feedInjectors: [{ name: 'A', strength: 2 }] } } }; });
  const objInjName = edited(FARM, q => { q.lrfNext = { waterFeed: { feedInjectors: [{ id: 'i1', name: { innerHTML: 'x' }, strength: 2 }] } }; });
  const j1 = M.joinTexts(text(FARM), text(mine), text(dup)), j2 = M.joinTexts(text(FARM), text(mine), text(objInjName));
  return [holdsOf(dup).length === 1 && holdsOf(dup)[0].where === 'lrfNext.waterFeed.feedInjectors'
    && holdsOf(noId).length === 1 && holdsOf(noId)[0].where === 'lrfNextKeep.keep.waterFeed.feedInjectors'
    && holdsOf(objInjName).length === 1 && holdsOf(objInjName)[0].where === 'lrfNext.waterFeed.feedInjectors.i1.name'
    && !j1.ok && !j2.ok, [holdsOf(dup), holdsOf(noId), holdsOf(objInjName), j1.why, j2.why]];
});
tryCase('feedInjectors out-of-range strength, >3 injectors, dangling references, or duplicate planting are noted and not held', () => {
  const g0 = FARM.gardens[0].id;
  const g0Beds = new Set(FARM.beds.filter(b => b.gardenId === g0).map(b => b.id));
  const p0 = FARM.plantings[0].id;
  const pInG0 = FARM.plantings.find(p => g0Beds.has(p.bedId) && p.id !== p0).id;
  const bad = edited(FARM, q => {
    q.lrfNext = { waterFeed: { feedInjectors: [
      { id: 'i1', name: 'A', strength: 11, plantingIds: [p0, 'no-such-p'], gardenIds: ['no-such-g'] },
      { id: 'i2', name: 'B', strength: -1, plantingIds: [p0, pInG0], gardenIds: [] },
      { id: 'i3', name: 'C', strength: 2, plantingIds: [], gardenIds: [g0] },
      { id: 'i4', name: 'D', strength: 3, plantingIds: [], gardenIds: [] },
    ] } };
  });
  const probs = Shape.check(bad, opt);
  return [holdsOf(bad).length === 0 && probs.length >= 7 && probs.some(x => x.where.endsWith('.strength')) && probs.some(x => x.what.includes('more than three'))
    && probs.some(x => x.what.includes('not there')) && probs.some(x => x.what.includes(`more than one injector (${p0})`))
    && probs.some(x => x.what.includes(`more than one injector (${pInG0})`)), probs];
});

// ── 7. #313: yearly soil lab baselines and sample links in the plan guard ──
tryCase('an old plan with no labReports or labSamples round-trips untouched without gaining keys', () => {
  const parts = Store.toParts(FARM, {});
  const fromStore = Store.fromParts(parts.parts, parts.buckets);
  return [!('labReports' in (fromStore.lrfNext?.waterFeed || {})) && !('labSamples' in (fromStore.lrfNext?.waterFeed || {})), fromStore.lrfNext?.waterFeed];
});
tryCase('valid labReports and labSamples pass with nothing held and nothing noted', () => {
  const g0 = FARM.gardens[0].id;
  const b0 = FARM.beds.find(b => b.gardenId === g0).id;
  const wf = {
    labReports: [{ id: 'lab-1', gardenId: g0, bedIds: [b0], sampleName: 'Tunnel A', labNumber: 'L-12', date: '2027-03-10', solubleSalts: 1.1, nitrate: 8, ammonium: 2, ph: 6.5, organicMatter: 5.0 }],
    labSamples: { 'tunnel a': { sampleName: 'Tunnel A', gardenId: g0, bedIds: [b0] } },
  };
  const inPlan = edited(FARM, q => { q.lrfNext = { ...(q.lrfNext || {}), waterFeed: wf }; });
  const inFile = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { waterFeed: wf } }; });
  return [Shape.check(inPlan, opt).length === 0 && Shape.check(inFile, opt).length === 0, [Shape.check(inPlan, opt), Shape.check(inFile, opt)]];
});
tryCase('labReports with duplicate or missing ids or non-text sampleName are held, and refused by the join', () => {
  const dup = edited(FARM, q => { q.lrfNext = { waterFeed: { labReports: [{ id: 'l1', sampleName: 'A', date: '2027-03-10' }, { id: 'l1', sampleName: 'B', date: '2027-03-11' }] } }; });
  const noId = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { waterFeed: { labReports: [{ sampleName: 'A', date: '2027-03-10' }] } } }; });
  const objSample = edited(FARM, q => { q.lrfNext = { waterFeed: { labReports: [{ id: 'l1', sampleName: { x: 1 }, date: '2027-03-10' }] } }; });
  const objDate = edited(FARM, q => { q.lrfNext = { waterFeed: { labReports: [{ id: 'l1', sampleName: 'Tunnel A', date: { innerHTML: '<b>x</b>' } }] } }; });
  const j1 = M.joinTexts(text(FARM), text(mine), text(dup));
  const j2 = M.joinTexts(text(FARM), text(mine), text(objSample));
  const j3 = M.joinTexts(text(FARM), text(mine), text(objDate));
  return [holdsOf(dup).length === 1 && holdsOf(dup)[0].where === 'lrfNext.waterFeed.labReports'
    && holdsOf(noId).length === 1 && holdsOf(noId)[0].where === 'lrfNextKeep.keep.waterFeed.labReports'
    && holdsOf(objSample).length === 1 && holdsOf(objSample)[0].where === 'lrfNext.waterFeed.labReports.l1.sampleName'
    && holdsOf(objDate).length === 1 && holdsOf(objDate)[0].where === 'lrfNext.waterFeed.labReports.l1.date'
    && !j1.ok && !j2.ok && !j3.ok, [holdsOf(dup), holdsOf(noId), holdsOf(objSample), holdsOf(objDate), j1.why, j2.why, j3.why]];
});
tryCase('labReports out-of-range figures, bad date, or dangling area are noted and not held', () => {
  const bad = edited(FARM, q => {
    q.lrfNext = { waterFeed: { labReports: [{
      id: 'l1', gardenId: 'no-garden', bedIds: ['no-bed'], sampleName: 'House', labNumber: '1', date: '2027-02-30',
      solubleSalts: 25, nitrate: -1, ph: 15, organicMatter: 105,
    }] } };
  });
  const probs = Shape.check(bad, opt);
  return [holdsOf(bad).length === 0 && probs.some(x => x.where.endsWith('.ph')) && probs.some(x => x.where.endsWith('.solubleSalts'))
    && probs.some(x => x.where.endsWith('.date')) && probs.some(x => x.where.endsWith('.gardenId')) && probs.some(x => x.where.endsWith('.bedIds')), probs];
});

// ── 8. #314: crop EC targets and fertility checks in the plan guard ──
tryCase('an old plan with no cropTargets or fertilityChecks round-trips untouched without gaining keys', () => {
  const parts = Store.toParts(FARM, {});
  const fromStore = Store.fromParts(parts.parts, parts.buckets);
  return [!('cropTargets' in (fromStore.lrfNext?.waterFeed || {})) && !('fertilityChecks' in (fromStore.lrfNext?.waterFeed || {})), fromStore.lrfNext?.waterFeed];
});
tryCase('valid cropTargets and fertilityChecks pass with nothing held and nothing noted', () => {
  const g0 = FARM.gardens[0].id;
  const b0 = FARM.beds.find(b => b.gardenId === g0).id;
  const p0 = FARM.plantings.find(p => p.bedId === b0) || FARM.plantings[0];
  const wf = {
    cropTargets: {
      pepper_grow_bags: { id: 'pepper_grow_bags', label: 'Peppers, grow bags', cropId: '', cropIds: ['pepper'], method: 'grow_bags', judgedBy: 'drain', feedMin: 2.5, feedMax: 3.0, rootMin: 3.5, rootMax: 4.0, source: 'Alberta Agriculture', none: false }
    },
    fertilityChecks: [
      { id: 'fc-1', plantingId: p0.id, cropId: p0.cropId, bedId: p0.bedId, gardenId: g0, date: '2027-05-10', method: 'drain', ec: 3.7, baseline: false, note: 'Mid-morning drain check' }
    ]
  };
  const inPlan = edited(FARM, q => { q.lrfNext = { ...(q.lrfNext || {}), waterFeed: wf }; });
  const inFile = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { waterFeed: wf } }; });
  return [Shape.check(inPlan, opt).length === 0 && Shape.check(inFile, opt).length === 0, [Shape.check(inPlan, opt), Shape.check(inFile, opt)]];
});
tryCase('fertilityChecks with duplicate or missing ids or non-text fields and non-map cropTargets are held, and refused by the join', () => {
  const dup = edited(FARM, q => { q.lrfNext = { waterFeed: { fertilityChecks: [{ id: 'fc1', date: '2027-05-10', method: 'drain', ec: 3.7 }, { id: 'fc1', date: '2027-05-11', method: 'drain', ec: 3.8 }] } }; });
  const noId = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { waterFeed: { fertilityChecks: [{ date: '2027-05-10', method: 'drain', ec: 3.7 }] } } }; });
  const badMap = edited(FARM, q => { q.lrfNext = { waterFeed: { cropTargets: [] } }; });
  const objTargetLabel = edited(FARM, q => { q.lrfNext = { waterFeed: { cropTargets: { pepper_grow_bags: { id: 'pepper_grow_bags', label: { innerHTML: 'x' }, judgedBy: 'drain', rootMin: 3.5, rootMax: 4.0 } } } }; });
  const objCheckDate = edited(FARM, q => { q.lrfNext = { waterFeed: { fertilityChecks: [{ id: 'fc1', date: { bad: 1 }, method: 'drain', ec: 3.7 }] } }; });
  const j1 = M.joinTexts(text(FARM), text(mine), text(dup));
  const j2 = M.joinTexts(text(FARM), text(mine), text(badMap));
  const j3 = M.joinTexts(text(FARM), text(mine), text(objCheckDate));
  return [holdsOf(dup).length === 1 && holdsOf(dup)[0].where === 'lrfNext.waterFeed.fertilityChecks'
    && holdsOf(noId).length === 1 && holdsOf(noId)[0].where === 'lrfNextKeep.keep.waterFeed.fertilityChecks'
    && holdsOf(badMap).length === 1 && holdsOf(badMap)[0].where === 'lrfNext.waterFeed.cropTargets'
    && holdsOf(objTargetLabel).length === 1 && holdsOf(objTargetLabel)[0].where === 'lrfNext.waterFeed.cropTargets.pepper_grow_bags.label'
    && holdsOf(objCheckDate).length === 1 && holdsOf(objCheckDate)[0].where === 'lrfNext.waterFeed.fertilityChecks.fc1.date'
    && !j1.ok && !j2.ok && !j3.ok, [holdsOf(dup), holdsOf(noId), holdsOf(badMap), holdsOf(objTargetLabel), holdsOf(objCheckDate), j1.why, j2.why, j3.why]];
});
tryCase('cropTargets and fertilityChecks out-of-range figures, reversed bounds, bad date, bad method, or dangling references are noted and not held', () => {
  const bad = edited(FARM, q => {
    q.lrfNext = { waterFeed: {
      cropTargets: {
        bad_t: { id: 'bad_t', label: 'Bad', cropId: 'no-crop', cropIds: ['no-crop-2'], judgedBy: 'magic', feedMin: 4.0, feedMax: 2.0, rootMin: 25, rootMax: 30 },
        bad_rev: { id: 'bad_rev', label: 'Rev', judgedBy: 'drain', rootMin: 4.0, rootMax: 2.0 }
      },
      fertilityChecks: [{
        id: 'fc-bad', gardenId: 'no-garden', bedId: 'no-bed', cropId: 'no-crop', plantingId: 'no-planting',
        date: '2027-02-30', method: 'magic', ec: 25
      }]
    } };
  });
  const probs = Shape.check(bad, opt);
  return [holdsOf(bad).length === 0
    && probs.some(x => x.where.endsWith('bad_t.judgedBy')) && probs.some(x => x.where.endsWith('bad_t.feedMin'))
    && probs.some(x => x.where.endsWith('bad_t.rootMin')) && probs.some(x => x.where.endsWith('bad_rev.rootMin'))
    && probs.some(x => x.where.endsWith('.ec')) && probs.some(x => x.where.endsWith('.date')) && probs.some(x => x.where.endsWith('.method'))
    && probs.some(x => x.where.endsWith('.plantingId')) && probs.some(x => x.where.endsWith('.gardenId')) && probs.some(x => x.where.endsWith('.bedId')), probs];
});
// ── 9. #402: DOM element builder safety, sales/saleItems guard, and extended text guards ──
tryCase('LRFUI.h and LRFUI.s block HTML sink props, string event handlers, and unsafe URLs while allowing safe ones', () => {
  const vm = require('vm');
  function makeEl(tag, ns) {
    const attrs = {}, listeners = [], style = { setProperty(k, v) { this[k] = v; } };
    const el = {
      nodeType: 1, tagName: tag, ns, attrs, listeners, style, dataset: {}, children: [],
      innerHTML: '', outerHTML: '', srcdoc: '',
      setAttribute(k, v) { attrs[k] = String(v); },
      addEventListener(ev, fn) { listeners.push([ev, fn]); },
      append(...nodes) { el.children.push(...nodes); },
    };
    return el;
  }
  const doc = {
    createElement: tag => makeEl(tag, null),
    createElementNS: (ns, tag) => makeEl(tag, ns),
    createTextNode: text => ({ nodeType: 3, textContent: String(text) }),
    addEventListener() {},
  };
  const box = { LRFEngine: global.LRFEngine, document: doc };
  box.self = box;
  box.window = box;
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'js/ui.js'), 'utf8'), box);
  const { h, s } = box.LRFUI;
  const badProps = h('div', { innerHTML: '<img src=x onerror=1>', INNERHTML: '<b>2</b>', outerHTML: '<i>3</i>', srcdoc: '<script>1</script>', insertAdjacentHTML: 'x', onclick: 'alert(1)', ONERROR: 'alert(2)' });
  const badUrls = [
    h('a', { href: 'javascript:alert(1)' }),
    h('a', { href: '  \tjava\nscript:alert(1)' }),
    h('a', { href: 'vbscript:msgbox(1)' }),
    h('img', { src: 'data:text/html,<script>alert(1)</script>' }),
    h('img', { src: 'data:image/svg+xml;base64,PHN2Zz4=' }),
    s('image', { 'xlink:href': 'javascript:alert(1)' }),
    h('form', { action: 'javascript:alert(1)' }),
    h('button', { formaction: 'javascript:alert(1)' }),
  ];
  let clicked = false;
  const okBtn = h('button', { onClick: () => { clicked = true; } }, 'Go');
  const okHttps = h('a', { href: 'https://seeds.example/a' }, 'Link');
  const okBlob = h('a', { href: 'blob:https://app.example/1234' }, 'Save');
  const okRaster = h('img', { src: 'data:image/png;base64,iVBORw0KGgo=' });
  const okRel = h('a', { href: 'icons/icon-192.png' });
  const okHash = h('a', { href: '#top' });
  if (okBtn.listeners.length === 1 && okBtn.listeners[0][0] === 'click') okBtn.listeners[0][1]();
  const blockedProps = badProps.innerHTML === '' && badProps.outerHTML === '' && badProps.srcdoc === '' && !Object.keys(badProps.attrs).length && !badProps.listeners.length;
  const blockedUrls = badUrls.every(el => !el.attrs.href && !el.attrs.src && !el.attrs['xlink:href'] && !el.attrs.action && !el.attrs.formaction);
  const allowedSafe = clicked && okHttps.attrs.href === 'https://seeds.example/a' && okBlob.attrs.href === 'blob:https://app.example/1234'
    && okRaster.attrs.src === 'data:image/png;base64,iVBORw0KGgo=' && okRel.attrs.href === 'icons/icon-192.png' && okHash.attrs.href === '#top';
  return [blockedProps && blockedUrls && allowedSafe, { blockedProps, blockedUrls, allowedSafe, badProps: badProps.attrs, badUrls: badUrls.map(e => e.attrs) }];
});
tryCase('valid sales and saleItems pass with nothing held and nothing noted', () => {
  const crop0 = FARM.plantings[0].cropId;
  const sales = [
    { id: 'quickbooks:101:1', source: 'quickbooks', invoiceId: '101', lineId: '1', date: '2027-06-03', invoice: '1001', line: 1, customerId: 'c1', item: 'Greens', sku: `${crop0}|lb`, product: `${crop0}|lb`, cropId: crop0, unit: 'lb', amount: 12, price: 3, syncToken: '0', lastUpdated: '2027-06-03T08:00:00-05:00' },
    { id: 'quickbooks:101:2', source: 'quickbooks', invoiceId: '101', lineId: '2', gone: 'voided', syncToken: '1' },
  ];
  const saleItems = [{ id: 'row-1', sku: 'SKU-1', name: 'Greens', product: `${crop0}|lb` }];
  const inPlan = edited(FARM, q => { q.lrfNext = { ...(q.lrfNext || {}), sales, saleItems }; });
  const inFile = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { sales, saleItems } }; });
  return [Shape.check(inPlan, opt).length === 0 && Shape.check(inFile, opt).length === 0, [Shape.check(inPlan, opt), Shape.check(inFile, opt)]];
});
tryCase('the names of buyers and the crops left out of a year are text under each key: anything else is held, and refused by the join', () => {
  const inPlan = own => edited(FARM, q => { q.lrfNext = { ...(q.lrfNext || {}), ...own }; }), inFile = own => edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: own }; }), fine = { saleBuyers: { 7: 'Customer A' }, saleApart: { '2026|kale': '2027-01-02' } };
  const bad = [[inPlan({ saleBuyers: { 7: { innerHTML: 'x' } } }), 'lrfNext.saleBuyers.7'], [inPlan({ saleApart: ['2026|kale'] }), 'lrfNext.saleApart'], [inFile({ saleBuyers: 'x' }), 'lrfNextKeep.keep.saleBuyers'], [inFile({ saleApart: { '2026|kale': 1 } }), 'lrfNextKeep.keep.saleApart.2026|kale']];
  const joins = bad.slice(0, 2).map(([plan]) => M.joinTexts(text(FARM), text(mine), text(plan)));
  return [Shape.check(inPlan(fine), opt).length === 0 && Shape.check(inFile(fine), opt).length === 0 && bad.every(([plan, where]) => holdsOf(plan).length === 1 && holdsOf(plan)[0].where === where) && joins.every(j => !j.ok),
    [bad.map(([plan]) => holdsOf(plan)), joins.map(j => j.why)]];
});
tryCase('sales and saleItems with duplicate or missing ids or non-text fields are held, and refused by the join', () => {
  const dupSale = edited(FARM, q => { q.lrfNext = { sales: [{ id: 's1', date: '2027-06-03' }, { id: 's1', date: '2027-06-04' }] }; });
  const noIdSale = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { sales: [{ date: '2027-06-03' }] } }; });
  const objSaleItem = edited(FARM, q => { q.lrfNext = { sales: [{ id: 's1', date: '2027-06-03', item: { innerHTML: 'x' } }] }; });
  const dupItem = edited(FARM, q => { q.lrfNext = { saleItems: [{ id: 'si1', name: 'A', product: 'a|lb' }, { id: 'si1', name: 'B', product: 'b|lb' }] }; });
  const objItemName = edited(FARM, q => { q.lrfNextKeep = { v: 1, keep: { saleItems: [{ id: 'si1', name: { onclick: 'x' }, product: 'a|lb' }] } }; });
  const j1 = M.joinTexts(text(FARM), text(mine), text(dupSale));
  const j2 = M.joinTexts(text(FARM), text(mine), text(dupItem));
  const j3 = M.joinTexts(text(FARM), text(mine), text(objSaleItem));
  return [holdsOf(dupSale).length === 1 && holdsOf(dupSale)[0].where === 'lrfNext.sales'
    && holdsOf(noIdSale).length === 1 && holdsOf(noIdSale)[0].where === 'lrfNextKeep.keep.sales'
    && holdsOf(objSaleItem).length === 1 && holdsOf(objSaleItem)[0].where === 'lrfNext.sales.s1.item'
    && holdsOf(dupItem).length === 1 && holdsOf(dupItem)[0].where === 'lrfNext.saleItems'
    && holdsOf(objItemName).length === 1 && holdsOf(objItemName)[0].where === 'lrfNextKeep.keep.saleItems.si1.name'
    && !j1.ok && !j2.ok && !j3.ok, [holdsOf(dupSale), holdsOf(noIdSale), holdsOf(objSaleItem), holdsOf(dupItem), holdsOf(objItemName), j1.why, j2.why, j3.why]];
});
tryCase('sales with bad date, negative amount or price, or unknown crop are noted and not held', () => {
  const bad = edited(FARM, q => {
    q.lrfNext = { sales: [{ id: 's-bad', date: '2027-02-30', cropId: 'no-such-crop', amount: -4, price: -1 }] };
  });
  const probs = Shape.check(bad, opt);
  return [holdsOf(bad).length === 0
    && probs.some(x => x.where === 'lrfNext.sales.s-bad.date')
    && probs.some(x => x.where === 'lrfNext.sales.s-bad.cropId')
    && probs.some(x => x.where === 'lrfNext.sales.s-bad.amount')
    && probs.some(x => x.where === 'lrfNext.sales.s-bad.price'), probs];
});
tryCase('non-text objects in settings.farm, buyFrom, nursery, liveTrayPlans, crop things, waterFeed, buyerDemand, and harvestEntries are held and refused by join', () => {
  const cases = [
    ['settings.farm', q => { q.settings = { ...(q.settings || {}), farm: { innerHTML: 'x' } }; }],
    ['varieties.v1.buyFrom', q => { q.varieties[0] = { ...q.varieties[0], id: 'v1', buyFrom: { innerHTML: 'x' } }; }],
    ['nursery.spaces.sp1.name', q => { q.nursery = { ...(q.nursery || {}), spaces: [{ id: 'sp1', name: { innerHTML: 'x' } }] }; }],
    ['liveTrayPlans.tp1.rows.r1.name', q => { q.liveTrayPlans = [{ id: 'tp1', name: 'Ok', rows: [{ id: 'r1', name: { innerHTML: 'x' } }] }]; }],
    ['assumptions.sell.basil.things.t1.name', q => { q.assumptions = { ...(q.assumptions || {}), sell: { basil: { things: { t1: { id: 't1', name: { innerHTML: 'x' } } } } } }; }],
    ['lrfNext.waterFeed.products.p1.name', q => { q.lrfNext = { waterFeed: { products: { p1: { name: { innerHTML: 'x' } } } } }; }],
    ['lrfNext.waterFeed.reports.r1.label', q => { q.lrfNext = { waterFeed: { reports: { r1: { label: { innerHTML: 'x' } } } } }; }],
    ['lrfNext.buyerDemand.d1.buyer', q => { q.lrfNext = { buyerDemand: [{ id: 'd1', buyer: { innerHTML: 'x' } }] }; }],
    ['lrfNext.harvestEntries.h1.name', q => { q.lrfNext = { harvestEntries: [{ id: 'h1', name: { innerHTML: 'x' } }] }; }],
  ];
  const wrong = [];
  for (const [where, edit] of cases) {
    const p = edited(FARM, edit);
    const held = holdsOf(p);
    if (!held.some(x => x.where === where)) wrong.push(`${where}: not held (${JSON.stringify(held)})`);
    const j = M.joinTexts(text(FARM), text(mine), text(p));
    if (j.ok) wrong.push(`${where}: join accepted`);
  }
  return [wrong.length === 0, wrong];
});
// ── 7. #450: bed growing media ──
tryCase('beds[].media accepts soil, bag, container, absent, null and empty with nothing held or noted', () => {
  const p = edited(FARM, q => {
    q.beds[0] = { ...q.beds[0], media: 'soil' };
    q.beds[1] = { ...q.beds[1], media: 'bag' };
    q.beds[2] = { ...q.beds[2], media: 'container' };
    q.beds[3] = { ...q.beds[3], media: null };
    q.beds[4] = { ...q.beds[4], media: '' };
  });
  const got = Shape.check(p, opt);
  return [got.length === 0, got];
});
tryCase('unknown bed growing medium is noted, not held, joined with a note, and NaN is noted once', () => {
  const b0 = FARM.beds[0].id;
  const badWord = edited(FARM, q => {
    q.beds[0] = { ...q.beds[0], media: 'hydro' };
  });
  const badNum = edited(FARM, q => {
    q.beds[0] = { ...q.beds[0], media: 7 };
  });
  const badNaN = edited(FARM, q => {
    q.beds[0] = { ...q.beds[0], media: NaN };
  });
  const g1 = Shape.check(badWord, opt);
  const g2 = Shape.check(badNum, opt);
  const g3 = Shape.check(badNaN, opt);
  const was = (Shape.counts().join || { notes: 0, holds: 0 });
  const joined = M.joinTexts(text(FARM), text(badWord), text(theirs));
  const now = Shape.counts().join || { notes: 0, holds: 0 };
  return [g1.length === 1 && g1[0].level === 'note' && g1[0].where === `beds.${b0}.media`
    && g2.length === 1 && g2[0].level === 'note' && g2[0].where === `beds.${b0}.media`
    && g3.length === 1 && g3[0].level === 'note' && g3[0].where === `beds.${b0}.media`
    && joined.ok && now.notes - was.notes === 1 && now.holds === was.holds,
  { g1, g2, g3, joined: [joined.ok, joined.why], was, now }];
});
tryCase('a bed growing medium that is an object or list is held and refused by join', () => {
  const b0 = FARM.beds[0].id;
  const objMedia = edited(FARM, q => {
    q.beds[0] = { ...q.beds[0], media: { innerHTML: 'x' } };
  });
  const arrMedia = edited(FARM, q => {
    q.beds[0] = { ...q.beds[0], media: ['bag'] };
  });
  const h1 = holdsOf(objMedia);
  const h2 = holdsOf(arrMedia);
  const j1 = M.joinTexts(text(FARM), text(mine), text(objMedia));
  const j2 = M.joinTexts(text(FARM), text(mine), text(arrMedia));
  return [h1.length === 1 && h1[0].where === `beds.${b0}.media` && h1[0].what === 'has beds with a growing medium that is not text'
    && h2.length === 1 && h2[0].where === `beds.${b0}.media`
    && !j1.ok && j1.why === 'The plan in the cloud has beds with a growing medium that is not text.'
    && !j2.ok,
  { h1, h2, j1: [j1.ok, j1.why], j2: [j2.ok, j2.why] }];
});
finished = true;
