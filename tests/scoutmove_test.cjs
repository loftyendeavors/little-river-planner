'use strict';
/* A planting moved by words to Scout (js/riveractions.js: moving, staysPut, the move's plan):
 * - which words settle a day, which are asked, and which are no such request; a word she doesn't know is never skipped
 * - on the made-up farm, in the planner's own preview and place: what is shown is what the plan then holds, and nothing else moves
 * - what is recorded, follows demand, belongs to a succession or shares its bed is not moved, and she says why
 * usage: node scoutmove_test.cjs <app-dir> <plan.json>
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

// The page's modules, over a small stand-in for the app: a plan, its engine, and the planner's own guard rails and placing.
global.window = global;
global.addEventListener = () => {};
const tab = { hidden: false, dataset: { viewBtn: 'map' }, textContent: 'Map' };
global.document = { querySelector: () => tab, querySelectorAll: () => [tab], getElementById: () => null, addEventListener() {}, body: { dataset: {} } };
const load = f => require(path.resolve(appDir, 'js', f));
const Lib = load('library.js'), IO = load('planio.js');
const E = (global.LRFEngine = load('engine.js'));
const Rails = (global.LRFRails = load('rails.js'));
for (const [name, file] of [['LRFSeedLib', 'seedlib'], ['LRFWeek', 'week'], ['LRFForecast', 'forecast'], ['LRFTrays', 'trays'], ['LRFSuccession', 'succession']]) global[name] = load(file + '.js');
load('ui.js');
load('appplace.js');
const A = (global.LRFApp = { state: { ready: true, unreadable: false, date: new Date(2027, 5, 27), undo: [] }, feature: () => true, nurseryWord: text => text });
load('riveractions.js');
const Act = global.LRFRiverActions, UI = global.LRFUI, S = E.d2s, D = E.s2d, clone = x => JSON.parse(JSON.stringify(x));

/** The app over one plan. Its judge and its save are js/app.js's: the ops made, a hand-set sowing day let go, the guard rails asked. */
function farm(plan, today = '2027-01-05') {
  const s = A.state;
  Object.assign(s, { plan, engine: E.create(plan, Lib), undo: [] });
  const judge = ops => {
    ops = ops.map(({ before, after }) => {
      if (!after.sowOn || before.date === after.date || before.sowOn !== after.sowOn) return { before, after };
      const { sowOn, ...rest } = after;
      return { before, after: rest };
    });
    const next = { ...s.plan, plantings: s.plan.plantings.map(p => ops.find(op => op.before.id === p.id)?.after || p) }, engine = E.create(next, Lib);
    const no = Rails.refusal(s.engine, engine, ops.map(op => op.after));
    return no ? { refused: 'Something else holds that ground', engine } : { ops, plan: next, engine };
  };
  const said = [];
  const day = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), bedLabel = (b, eng = s.engine) => `${eng.gardenOf(b).name} · ${b.bed}`;
  const place = global.LRFAppPlace.create({
    E, Lib, UI, Rails, state: s, day, span: (a, b) => `${day(a)} to ${day(b)}`, bedLabel, cropLabel: p => s.engine.variety(p.varietyId)?.name || s.engine.crop(p.cropId).name, todayText: () => today, names: l => l.join(' and '),
    select: () => {}, toast: text => said.push(text), undo: () => {}, refuse: text => (said.push(text), false), mods: {},
    commit: (label, ops) => { const next = judge(ops); if (next.refused) return false; s.undo.push({ label, ops: next.ops }); Object.assign(s, { plan: next.plan, engine: next.engine }); return true; }
  });
  Object.assign(A, { ...place, judge, said, today: () => today, planYear: () => +s.plan.settings.year, seenEngine: () => s.engine, isSample: () => false, windowState: () => null, joined: () => null, syncInfo: () => null, stockBlock: () => '' });
  return A;
}
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), farmPlan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
farm(farmPlan);

// ── 1. What the words settle ──
{
  const got = q => { const m = Act.moving(q); return m && (m.lost ? 'lost' : m.by != null ? m.by : m.day || 'which day?') + (m.what ? ` (${m.what})` : ''); };
  const wrong = (list, reply) => list.map(([q, want]) => [q, want, reply ? (m => m && (m.by ?? m.day ?? 'which day?') + '')(Act.moving(q, true)) : got(q)]).filter(([, want, is]) => String(want) !== String(is));
  const settled = wrong([
    ['a week later', 7], ['two days earlier', -2], ['Move to May 3', '2027-05-03'], ['Move it a week later.', '7 (it)'], ['Scout, can you move it 10 days earlier please?', '-10 (it)'],
    ['move Front Field South 5 two weeks later', '14 (front field south 5)'], ['push the tomatoes in House A 2 back a week', '7 (the tomatoes in house a 2)'], ['and House A 3 a week later', '7 (house a 3)'],
    ['delay it by 3 days', '3 (it)'], ['put it off a week', '7 (it)'], ['move it to 3 May', '2027-05-03 (it)'], ['Move it to the 3rd of May', '2027-05-03 (it)'], ['shift this to September 14th', '2027-09-14 (this)'],
    ['move it to 2027-05-03', '2027-05-03 (it)'], ['move it to May 3, 2028', '2028-05-03 (it)'], ['move it to tomorrow', '2027-01-06 (it)'], ['move it to day after tomorrow', '2027-01-07 (it)'], ['Move it to the day after tomorrow', '2027-01-07 (it)'], ['make it May 10', '2027-05-10 (it)'], ['one day later', 1]
  ]);
  check('a request that settles a day is read, and a day with no year is the plan’s', !settled.length, settled);
  const asked = wrong([
    ['move it next week sometime', 'which day? (it)'], ['move it to early May', 'which day? (it)'], ['move it to May', 'which day? (it)'], ['move it a few weeks later', 'which day? (it)'], ['move it back a week', 'which day? (it)'],
    ['move it up two days', 'which day? (it)'], ['move it forward a week', 'which day? (it)'], ['move it a week', 'which day? (it)'], ['move it a month later', 'which day? (it)'], ['move it to February 30', 'which day? (it)'],
    ['move it to 5/3', 'which day? (it)'], ['move it 1.5 weeks later', 'which day? (it)'], ['move it 1½ weeks later', 'which day? (it)'], ['move it -3 days later', 'which day? (it)'], ['move it half a week later', 'which day? (it)'],
    ['move it to next Friday', 'which day? (it)'], ['delay it a week earlier', 'which day? (it)'], ['move it', 'which day? (it)'], ['move House A 2 to early May', 'which day? (house a 2)'], ['move it to a blorp next week', 'lost (it)']
  ]);
  check('a day the words don’t settle is asked, never guessed', !asked.length, asked);
  const none = wrong([
    ['When is it ready?', null], ['May 3', null], ['What needs me next week?', null], ['Delay sow basil by 2 days', null], ['Move the sowing a week later', null], ['next week sometime', null], ['I picked 8 lb a week later', null],
    ['Move to Tasks', null], ['Move it to House B 3', null], ['Go to May 3', null], ['Skip sow basil', null], ['don’t move it a week later', null], ['What is a week later', null], ['Put basil in House A 2', null], ['Push the delivery 2 days later', null]
  ]);
  check('other work, questions and other places are left to the rest of Scout', !none.length, none);
  const reply = wrong([['May 10', '2027-05-10'], ['two weeks later', 14], ['no, make it May 10', '2027-05-10'], ['to June 1', '2027-06-01'], ['actually 3 days earlier', -3], ['sometime next week', 'which day?'], ['When is it ready?', null], ['two weeks', 'which day?']], true);
  check('an answer to “Which day?” may be the bare day', !reply.length, reply);
}

// ── 2. No word is skipped ──
{
  const words = ('some most half part few several couple dozen rest all every each none no not nearly almost about roughly maybe mostly another more less extra first second last next before after since until up off over ' +
    'without except but or plus minus tomorrow friday week days ago yet still would should want if when planned instead also then never 5 20 ½ & + % and beds rows trays tomatoes sow order house tower').split(' ');
  const skipped = [];
  for (const sentence of ['Move it a week later', 'Move it to May 3', 'Move Front Field South 5 two days earlier']) {
    const key = m => m && !m.lost && (m.by != null || m.day) && [m.by ?? '', m.day ?? '', m.what].join('|'), mine = key(Act.moving(sentence)), parts = sentence.split(' ');
    if (!mine) skipped.push(sentence);
    for (const word of words) for (let i = 0; i <= parts.length; i++) {
      const q = [...parts.slice(0, i), word, ...parts.slice(i)].join(' ');
      if (word === 'and' && i === 0) continue;   // "and House A 3 a week later" goes on from the bed before
      if (/^(?:up|off)$/.test(word) && /May 3/.test(sentence)) continue;   // a way to go adds nothing to a day that is named
      if (key(Act.moving(q)) === mine) skipped.push(q);
    }
  }
  check('one more word in a request never gives the same move', !skipped.length, skipped);
}

// ── 3. On the farm: what is shown is what the plan then holds, and nothing else moves ──
const beds = q => A.state.engine.isSoilBed(A.state.engine.bedOf(q.bedId));
const days = (eng, p) => { const r = eng.calc(p); return ['sow', 'field', 'first', 'last'].map(k => (E.validDate(r[k]) ? S(r[k]) : '')).join(' '); };
{
  const off = [], shown = { moved: 0, 'does not fit': 0, 'stays put': 0 };
  for (const p of farmPlan.plantings.filter((q, i) => beds(q) || i % 12 === 0)) {
    farm(farmPlan);
    const before = A.state.plan, info = Act.plan({ ...Act.moving('a week later'), plant: p.id });
    if (A.state.plan !== before || A.state.undo.length) off.push([p.id, 'asking changed the plan']);
    if (!info.apply) {
      const stays = Act.staysPut(p, A.state.engine.calc(p));
      shown[stays ? 'stays put' : 'does not fit']++;
      if (!info.heading || !info.hint) off.push([p.id, 'refused with no reason', info]);
      continue;
    }
    const field = S(E.addDays(A.state.engine.calc(p).field, 7)), promised = S(info.move.to.field) + S(info.move.to.first) + S(info.move.to.last);
    const made = info.apply(), now = A.state.engine.calc(A.state.engine.planting(p.id));
    if (!made || !info.verify() || S(now.field) !== field || S(now.field) + S(now.first) + S(now.last) !== promised) off.push([p.id, 'not the days that were shown', field, promised]);
    if (now.planting.bedId !== p.bedId || A.state.undo.length !== 1) off.push([p.id, 'not one step in its own bed']);
    if (A.state.plan.plantings.some((q, i) => q !== before.plantings[i] && q.id !== p.id)) off.push([p.id, 'something else moved']);
    shown.moved++;
  }
  check('a move shows the days the plan then holds, in its own bed, and moves nothing else', !off.length && shown.moved > 60 && shown['does not fit'] > 5, [shown, off.slice(0, 4)]);
}

// ── 4. One bed of tomatoes, worked by hand ──
const small = (plantings, settings = {}) => {
  const plan = IO.blank(Lib, { farm: 'Move', year: 2027, dates: { frostLast: '05-03', frostFirst: '11-01', firstCoolField: '04-12', firstWarmField: '05-03', lastOutdoorField: '09-25' } });
  Object.assign(plan.settings, settings);
  plan.gardens.push({ id: 'g', name: 'Front Field South', type: 'field', frost: true, frostOffset: 0, active: true });
  for (const n of [5, 6]) plan.beds.push({ id: 'b' + n, gardenId: 'g', bed: String(n), w: 3, l: 40, active: true });
  plan.plantings.push(...plantings);
  return farm(plan);
};
const T = more => ({ id: 't', bedId: 'b5', cropId: 'tomato', date: '2027-05-01', ...more });
const ask = (words, plant = 't') => Act.plan({ ...Act.moving(words), plant });
const row = (info, label) => (info.rows || []).find(r => r[0] === label)?.[1];
{
  small([T()]);
  const info = ask('Move to May 3');
  check('tomatoes from May 1 to May 3: in and first picked two days later, and the frost still ends them', info.heading === '2 days later' && row(info, 'Goes in') === 'May 1 → May 3' &&
    row(info, 'First picking') === 'Jul 10 → Jul 12' && row(info, 'Last picking') === 'Nov 1 → Nov 1', info.rows);
  check('going in before the last frost is said before the press', /frost|warm/i.test(ask('a day later').warning) && !info.warning, [ask('a day later').warning, info.warning]);
  check('the day it is on already is no move', !ask('Move to May 1').apply && !ask('Move to May 1').choices);
  check('with no day settled it asks which, and moves nothing', ask('move it next week sometime').slot === 'day' && !ask('move it next week sometime').apply);
  check('whole weeks are said as weeks', ask('14 days later').heading === '2 weeks later' && ask('a week earlier').heading === '1 week earlier');
}
{
  small([T(), { id: 'after', bedId: 'b5', cropId: 'garlic', date: '2027-11-10' }, { id: 'lettuce', bedId: 'b6', cropId: 'lettuce_head', date: '2027-05-01' }, { id: 'next', bedId: 'b6', cropId: 'bean_bush', date: '2027-07-20' }]);
  const info = ask('10 weeks later', 'lettuce');
  check('ground that is held then is not taken, and what holds it is named', !info.apply && /^Held by /.test(info.hint), info);
}
{
  const by = more => { small([T({ sowOn: '2027-03-01', ...more })]); return ask('a week later'); }, info = by();
  info.apply();
  check('a sowing day set by hand is let go with its old date, on what is shown as in the plan', S(info.move.from.sow) === '2027-03-01' && S(info.move.to.sow) !== '2027-03-01' && info.verify() && !A.state.engine.planting('t').sowOn, [info.move && S(info.move.to.sow)]);
  farm(A.state.plan, '2027-03-20');
  small([T()]);
  farm(A.state.plan, S(E.addDays(A.state.engine.calc(T()).sow, -2)));
  check('a sowing day that would be in the past is said', /gone by/.test(ask('a week earlier').warning) && !/gone by/.test(ask('a week later').warning), ask('a week earlier').warning);
}

// ── 5. What stays put ──
{
  const why = (more, extra = {}) => { small([T(more), ...(extra.plantings || [])]); if (extra.own) farm({ ...A.state.plan, lrfNext: { ...A.state.plan.lrfNext, ...extra.own } }); const info = ask('a week later'); return info.apply ? 'moves' : info.heading; };
  const got = {
    sown: why({ done: { sow: '2027-03-04' } }), planted: why({ done: { sow: '2027-03-04', field: '2027-05-02' } }), 'pulled out': why({ done: { field: '2027-05-02', flip: '2027-08-02' } }),
    picked: why({}, { own: { harvestEntries: [{ id: 'h', plantingId: 't', date: '2027-07-12', unit: 'lb', marketable: 4, culls: 0 }] } }),
    failed: why({ failed: { on: '2027-06-03', at: '' } }), ground: why({ established: true }), seed: why({ workflow: { seedUse: [{ lotId: 'x', quantity: 12 }] } }),
    succession: why({ run: { id: 'run-1', n: 1, gap: 14 } }, { own: { runs: [{ id: 'run-1', cropId: 'tomato' }] } })
  };
  const want = { sown: /sown Mar 4/, planted: /planted May 2/, 'pulled out': /pulled out Aug 2/, picked: /picked Jul 12/, failed: /failed Jun 3/, ground: /in the ground/, seed: /recorded/, succession: /succession/ };
  const off = Object.keys(want).filter(k => !want[k].test(got[k]));
  check('what is sown, planted, picked or failed stays, and she names the record that stands in the way', !off.length, got);
  farm(farmPlan);
  const eng = A.state.engine, tray = farmPlan.plantings.find(p => p.liveTray), group = farmPlan.plantings.find(p => p.bedLayout?.groupId && farmPlan.plantings.some(q => q !== p && q.bedId === p.bedId && q.date === p.date && q.bedLayout?.groupId === p.bedLayout.groupId));
  check('a live tray and one of two that share a bed are sent where they are changed', Act.staysPut(tray, eng.calc(tray))?.page === 'trays' && /shares the bed/.test(Act.staysPut(group, eng.calc(group))?.heading));
  // two flowers in the middle and at the sides of the same crates; one of them alone in its crates can move
  const yard = farmPlan.beds.find(b => eng.isCt(b) && eng.ctOf(b).shape !== 'round' && +b.count >= 12), nets = require(path.resolve(appDir, 'js', 'net.js')).arrange('middle', 2);
  const crates = list => { farm({ ...farmPlan, plantings: list.map(i => ({ id: `net${i}`, bedId: yard.id, cropId: 'stock', date: '2027-05-20', ft: 6, net: { v: 1, per: 1, mix: 'x', ...nets[i] } })) }); return Act.staysPut(A.state.engine.planting('net0'), A.state.engine.calc(A.state.engine.planting('net0'))); };
  check('one of two flowers in the same crates is sent where they are changed, and one alone in its crates is not', /shares its crates/.test(crates([0, 1])?.heading) && !crates([0]), [crates([0, 1]), crates([0])]);
}

finished = true;
