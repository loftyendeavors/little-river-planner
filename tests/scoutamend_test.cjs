'use strict';
/* A harvest recorded wrong, put right by telling Scout (js/riveractions.js: amending, isAmend, the plan of it):
 * - which words say what an amount should be, and which are no such request; a word she can't match is never skipped
 * - which harvest is meant: by its crop, its bed, its day and the amount that stands; where several fit, she asks
 * - what is saved is that one harvest with its new amount, by the planner's own correction, and nothing before the yes
 * usage: node scoutamend_test.cjs <app-dir> <plan.json>
 */
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String((e && e.stack) || e).split('\n').slice(0, 3).join(' | '); process.exit(1); });
process.on('exit', () => {
  if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`);
  if (!ok) fail.push(name);
};

global.window = global;
global.addEventListener = () => {};
const tab = { hidden: false, dataset: { viewBtn: 'harvest' }, textContent: 'Harvest' };
global.document = { querySelector: () => tab, querySelectorAll: () => [tab], getElementById: () => null, addEventListener() {}, body: { dataset: {} } };
const load = f => require(path.resolve(appDir, 'js', f));
const Lib = load('library.js'), IO = load('planio.js');
const E = (global.LRFEngine = load('engine.js'));
for (const [name, file] of [['LRFRails', 'rails'], ['LRFSeedLib', 'seedlib'], ['LRFWeek', 'week'], ['LRFForecast', 'forecast'], ['LRFTrays', 'trays'], ['LRFSuccession', 'succession'], ['LRFPlanShape', 'planshape']]) global[name] = load(file + '.js');
load('ui.js');
const Recording = load('recording.js'), clone = x => JSON.parse(JSON.stringify(x));
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), plan = raw.format ? IO.unpack(raw) : IO.split(raw).core, eng = E.create(plan, Lib), TODAY = '2027-06-25';
const day = d => E.d2s(d), say = { crop: p => eng.crop(p.cropId).name, bed: b => `${eng.gardenOf(b).name} · ${b.bed}`, day };
let log = [], calls = 0;
const A = (global.LRFApp = {
  state: { ready: true, unreadable: false, date: E.s2d(TODAY), undo: [], plan, engine: eng }, feature: () => true, nurseryWord: x => x, today: () => TODAY, planYear: () => 2027, seenEngine: () => eng,
  isSample: () => false, windowState: () => null, joined: () => null, syncInfo: () => null, stockBlock: () => '', shows: () => ({ planting: () => true }), harvestEntries: () => log,
  correctHarvest(was, input) {
    calls++;
    const { record, no } = Recording.correct(eng, was, input, { today: TODAY, now: TODAY + 'T18:00:00.000Z', say });
    if (no) return no;
    log = log.map(x => (x.id === was.id ? record : x));
    return '';
  }
});
load('riveractions.js');
const Act = global.LRFRiverActions;
const pick = (id, plantingId, date, marketable, culls = 0) => {
  const p = eng.planting(plantingId), x = Recording.products(eng, p)[0], got = Recording.pick(eng, { id, plantingId, date, thing: x.thing, unit: x.unit, marketable, culls }, { today: TODAY, say });
  if (got.no) throw Error(`${id}: ${got.no}`);
  return got.record;
};
/** Another planting that is being picked on that day, sold by the piece or by weight, of another crop than basil. */
const other = counted => plan.plantings.find(p => {
  const r = eng.calc(p), x = r && eng.isSoilBed(r.b) && E.validDate(r.first) && p.cropId !== 'basil' && Recording.products(eng, p)[0];
  return x && global.LRFForecast.counted(x.unit) === counted && E.d2s(r.first) <= TODAY && E.d2s(r.last) >= TODAY && /^[A-Za-z ]+$/.test(x.name) && !Recording.pickRefusal(eng, p, TODAY, say);
});
const heads = other(true), BASIL = 'p0140';
const start = [pick('old', BASIL, '2027-06-18', 6), pick('yesterday', BASIL, '2027-06-24', 4), pick('first', BASIL, TODAY, 3, 1), pick('second', BASIL, TODAY, 8, 2), pick('heads', heads.id, TODAY, 12)];
const headsName = start.at(-1).name.toLowerCase();
const fresh = () => { log = clone(start); calls = 0; };
/** What a sentence comes to: null (no such request), or [the harvest, its new amounts], or why not. */
function told(q, last) {
  const said = Act.amending(q);
  if (!Act.isAmend(said, last)) return null;
  const info = Act.plan({ ...said, last });
  if (info.choices?.length) return `asks ${info.choices.map(c => c.value).join(' ')}`;
  return info.amend ? `${info.amend.id} ${info.amend.culls ? 'culls ' : ''}${info.amend.from} to ${info.amend.to}` : 'nothing';
}
const wrong = (list, last) => { fresh(); return list.map(([q, want]) => [q, want, told(q, last)]).filter(([, want, is]) => want !== is); };

// ── 1. What the words say, and which harvest they mean ──
{
  const off = wrong([
    ['The basil was 5 lb, not 3', 'first 3 lb to 5 lb'], ['the basil was 5, not 3 lb', 'first 3 lb to 5 lb'], ['Scout, the basil should be 5 pounds not 3 pounds please.', 'first 3 lb to 5 lb'], ['Sorry, the basil was actually five pounds, not three', 'first 3 lb to 5 lb'],
    ['I picked 5 lb of basil, not 3', 'first 3 lb to 5 lb'], ['change the basil in House B bed 3 to 9 lb, not 8', 'second 8 lb to 9 lb'], ['make the basil in house b 3 5.5 lb not 3', 'first 3 lb to 5.5 lb'],
    ['yesterday’s basil was 5 lb', 'yesterday 4 lb to 5 lb'], ['The basil was 5 lb yesterday, not 4', 'yesterday 4 lb to 5 lb'], ['Change Friday’s basil harvest to 7 lb, not 8', 'second 8 lb to 7 lb'],
    ['The basil was 7 lb, not 6', 'old 6 lb to 7 lb'], ['the basil culls were 3 lb, not 2', 'second culls 2 lb to 3 lb'], [`the ${headsName} was 14`, `heads ${told0()}`]
  ]);
  check('one harvest is found by its crop, bed, day and the amount that stands, and only its amount is to change', !off.length, off);
  const asked = wrong([['the basil was 5 lb', 'asks first second'], ['change the harvest to 5 lb', 'asks first second heads']]);
  check('where several of the newest day fit, she asks which one', !asked.length, asked);
  const no = wrong([['the basil was 5 lb, not 4.5', 'nothing'], ['the basil was 3 lb, not 3', 'nothing'], ['the basil was 5 bunches, not 3', 'nothing'], ['Wednesday’s basil was 5 lb', 'nothing'], ['change the basil harvest to 0 lb', 'asks first second'],
    [`the ${headsName} was 12.5`, 'nothing'], ['change the rhubarb harvest to 5 lb', 'nothing']]);
  check('an amount nothing says, another unit, part of a head, or a day with no harvest changes nothing, and she says so', !no.length, no);
  const it = wrong([['make it 5', 'second 8 lb to 5 lb'], ['no, it was 5 lb', 'second 8 lb to 5 lb'], ['that should be 5 not 8', 'second 8 lb to 5 lb']], 'second');
  check('“it” is the harvest she saved last', !it.length, it);
  const none = wrong([
    ['make it 5', null], ['The greenhouse was 90', null], ['was the basil 5 lb?', null], ['The basil was 5 lb, not 3?', null], ['The basil is 5 lb', null], ['I picked 5 lb of basil', null], ['make it May 10', null], ['set harvest days to 40', null], ['Set planting length in House B bed 3 to 20 ft', null],
    ['Count 30 seeds Sable Sprite', null], ['the chef wanted 5 lb', null], ['Delay sow basil by 2 days', null], ['move it to June 5', null], ['the rain was 2', null], ['the basil was about 5 lb', null], ['the basil was 5 or 6 lb', null], ['the basil was not 5 lb', null]
  ]);
  check('questions, new harvests, other work and rough amounts are no correction', !none.length, none);
}
function told0() { const u = start.at(-1).unit, w = n => `${n} ${global.LRFForecast.unitWord(n, u) || 'pieces'}`; return `${w(12)} to ${w(14)}`; }

// ── 2. No word is skipped ──
{
  const words = ('some most half part few couple dozen all every each none no nearly almost about roughly maybe mostly another more less extra second next before after until up off over without except but or plus minus tomorrow week days ago ' +
    'still would want if when planned instead also never 5 20 ½ & % bed rows trays tomatoes sow order tower house').split(' ');
  const skipped = [];
  fresh();
  for (const [q, want] of [['The basil was 5 lb not 3', 'first 3 lb to 5 lb'], ['change yesterday basil harvest to 5 lb', 'yesterday 4 lb to 5 lb'], ['I picked 9 lb of basil not 8', 'second 8 lb to 9 lb']]) {
    const parts = q.split(' ');
    if (told(q) !== want) skipped.push([q, told(q)]);
    for (const word of words) for (let i = 0; i <= parts.length; i++) {
      const more = [...parts.slice(0, i), word, ...parts.slice(i)].join(' ');
      if (/^(?:bed|house)$/.test(word)) continue;   // the harvest stands in a bed of a house: they add nothing
      if (word === 'no' && i === 0) continue;   // "No, the basil was 5 lb" is how it is said
      if (told(more) === want) skipped.push(more);
    }
  }
  check('one more word in the sentence never gives the same correction', !skipped.length, skipped);
}

// ── 3. The save ──
{
  fresh();
  const ask = { ...Act.amending('The basil was 5 lb, not 3') }, info = Act.plan(ask);
  check('nothing is saved while it is only shown', calls === 0 && JSON.stringify(log) === JSON.stringify(start));
  const done = info.apply(), first = log.find(x => x.id === 'first');
  check('the yes puts that one harvest right, with its id, its culls and its day, and leaves the others', !done.refused && info.verify() && first.marketable === 5 && first.culls === 1 && first.date === TODAY && log.length === start.length &&
    log.every((x, i) => x.id === start[i].id && (x.id === 'first' || JSON.stringify(x) === JSON.stringify(start[i]))), [done, first]);
  fresh();
  const pair = Act.plan(Act.amending('the basil was 5 lb')), chosen = Act.plan({ ...Act.amending('the basil was 5 lb'), entry: pair.choices[1].value });
  chosen.apply();
  check('the one that is chosen is the one put right', log.find(x => x.id === 'second').marketable === 5 && log.find(x => x.id === 'first').marketable === 3);
  fresh();
  const six = Act.revise(ask, 'no, make it 6', info), again = six && Act.plan(six);
  const bare = Act.plan(Act.revise(ask, '7', info) || { kind: 'amend' });
  check('another amount, said before the yes, takes its place', again?.amend?.id === 'first' && again.amend.to === '6 lb' && bare.amend?.to === '7 lb', [again?.amend, bare.amend]);
}
finished = true;
