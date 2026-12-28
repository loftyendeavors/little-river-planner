/* Doors and shade cloth worked by hand (#824, #1117, js/climatehand.js; the cloth's days and light are js/farmcore.js's): the record of each press, two devices, Undo, a press against the usual day, wind and a
 * night under 40 °F, a netted house, and Glass GH with no door size;
 * Scout's days from the 2026 record, a late cloth, a day the grower set, no season record. The rules that must always hold are asserted at every step of random
 * histories, through the card's own buttons.   node climatehand_test.cjs <app-dir> <plan.json> [histories, 20] [first seed, 1] */
const assert = require('assert'), fs = require('fs'), path = require('path');
const [app, planFile, HISTORIES = 20, SEED = 1] = process.argv.slice(2), js = f => require(path.resolve(app, 'js', f));
const F = js('farmcore.js'), W = js('walklog.js'), H = js('climatehand.js'), M = js('merge.js'), HC = js('housecontrols.js'), DATA = js('housesdata.js'), PS = js('planshape.js');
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

t('a house with nothing marked has nothing to say: no door counted, nothing to do', () => {
  const s = read(undefined, at(12));
  assert.deepStrictEqual([s.known, s.open, s.held], [false, [], []]);
  assert.strictEqual(H.advice(s, { low: 20, gust: 60 }), null);
});
t('a press is kept with the house, end, how far, when and by whom', () => {
  const log = H.pressed(undefined, 'north', 0.5, at(10), 'x1');
  assert.deepStrictEqual(log.x1, { at: new Date(at(10)).toISOString(), kind: 'door', end: 'north', far: 0.5, by: 'hand' });
  assert.deepStrictEqual(far(read(log, at(11))), [0.5, 0]);
  assert.deepStrictEqual(read(log, at(11)).doors.map(d => d.known), [true, false]);
});
t('every press is kept, a quick second one too; the record is bounded, and one door never pushes out the other’s last press', () => {
  let log = H.pressed(H.pressed(H.pressed(undefined, 'north', 1, at(10), 'x1'), 'north', 0.5, at(10), 'x2'), 'north', 0, at(10), 'x3');
  assert.deepStrictEqual([Object.keys(log), far(read(log, at(11)))[0]], [['x1', 'x2', 'x3'], 0]);   // pressed in one instant: the last one stands
  log = H.pressed(undefined, 'north', 1, at(8), 'old');
  for (let i = 0; i < H.KEPT + 50; i++) log = H.pressed(log, 'south', i % 2, at(9) + i * 60000, 's' + i);
  assert.deepStrictEqual([Object.keys(log).length, !!log.old, far(read(log, at(23)))], [H.KEPT + 1, true, [1, 1]]);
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
t('the usual day opens on a warm day and its shut hour comes every day; a press by hand holds until its next change', () => {
  const s = (h, log, d = 13, more = {}) => far(read(log, at(h, 0, d), more, withUsual));
  assert.deepStrictEqual([s(8), s(10), s(17), s(10, undefined, 13, { high: 70 })], [[0, 0], [1, 1], [0, 0], [0, 0]]);
  const log = H.pressed(undefined, 'north', 0, at(11), 'p');
  assert.deepStrictEqual([s(12, log), s(17, log)], [[0, 1], [0, 0]]);
  const late = H.pressed(undefined, 'south', 0.5, at(18), 'q');
  assert.deepStrictEqual([s(20, late), s(10, late, 14), s(8, late, 15)], [[0, 0.5], [1, 1], [0, 0]]);
  for (const more of [{ high: null }, { high: 60, low: null }, { high: 60, gust: null }]) assert.strictEqual(read(undefined, at(10), more, withUsual).known, false);   // not known to be cool: not said to be shut
});
t('a cold night or wind counts the usual day as shut', () => {
  for (const more of [{ low: 39 }, { gust: 35 }]) {
    const s = read(undefined, at(10), more, withUsual);
    assert.deepStrictEqual([s.open, s.held], [[], ['north', 'south']]);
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
t('a door he marked open is never counted shut by the usual day with wind or a cold night ahead, or no forecast: that day, past midnight, or days later', () => {
  for (const to of [1, 0.5]) for (const pressedAt of [8, 11, 18]) for (const hours of [2, 9, 14, 30, 200]) {
    const log = H.pressed(undefined, 'north', to, at(pressedAt), 'p');
    for (const more of [{ low: 28 }, { gust: 45 }, { low: 28, gust: null }, { low: null, gust: 45 }]) {
      const s = read(log, at(pressedAt + hours), more, withUsual), tip = H.advice(s, { low: 55, gust: 10, ...more });
      assert.deepStrictEqual([far(s)[0], s.open, tip && tip.say, s.held.includes('north')], [to, ['north'], 'Shut the north door', false], `${JSON.stringify(more)} ${pressedAt} +${hours} ${to}`);
    }
    for (const more of [{ low: null }, { gust: null }, { low: null, gust: null, high: null }]) assert.strictEqual(far(read(log, at(pressedAt + hours), more, withUsual))[0], to);
  }
  const shut = H.pressed(undefined, 'north', 0, at(8), 'p');
  assert.deepStrictEqual(read(shut, at(10), { low: 28 }, withUsual).held, ['north', 'south']);
});
// ── the card and its buttons, on just enough of a page ──
class Box {
  constructor() { Object.assign(this, { kids: [], dataset: {}, on: {}, attrs: {}, style: { setProperty() {} }, classList: { add() {}, remove() {} } }); }
  appendChild(k) { this.kids.push(k); return k; }
  append(...all) { for (const k of all) this.kids.push(typeof k === 'string' ? { textContent: k } : k); }
  addEventListener(name, run) { this.on[name] = run; }
  setAttribute(k, v) { this.attrs[k] = v; }
  querySelectorAll() { return []; }
  querySelector() { return this.appendChild(new Box()); }
  get lastChild() { return this.kids.at(-1) || this.appendChild(new Box()); }
  getBoundingClientRect() { return {}; }
  set innerHTML(html) { this.html = html; if (html.startsWith('<header')) this.kids = [new Box()]; }
  get firstChild() { return this.kids[0]; }
  set textContent(v) { this.words = v; }
  get textContent() { return (this.words || '') + (this.html || '').replace(/<[^>]*>/g, ' ') + this.kids.map(k => k.textContent).join(' '); }
}
const every = b => [b, ...(b.kids || []).flatMap(every)];
globalThis.document = { createElement: () => new Box() };
globalThis.requestAnimationFrame = () => {};
/* the calendar: what it was opened with is kept, and it is given a day a part of the way from its first to its last, or none (null) */
let picked = null, calendar = null;
const daysOf = o => { const out = []; for (let ms = Date.parse(o.min); ms <= Date.parse(o.max); ms += 864e5) out.push(new Date(ms).toISOString().slice(0, 10)); return out; };
globalThis.LRFCard = { pickDay: (from, o) => { calendar = o; const all = daysOf(o); if (picked !== null && all.length) o.pick(calendar.took = all[Math.round(picked * (all.length - 1))]); } };
let clock = at(7);
Date.now = () => clock;
/** A page open on a plan's houses: what it shows of House A, and its buttons. `sky` is the weather as it is known, for every page. */
const UNLIT = { ...A, gear: { ...A.gear, cloth: { ...A.gear.cloth, side: '' } } };   // no side said: the light it takes is not worked out at every look
function device(sky, houses, base = UNLIT) {
  const d = { houses, book: null, writes: 0 };
  const hand = H.start({
    App: { state: { ready: true, get plan() { return { lrfNext: { houses: d.houses, waterFeed: d.book } }; } }, commit: (label, ops) => { for (const o of ops) d[o.key === 'houses' ? 'houses' : 'book'] = o.after; d.writes++; return true; }, isSample: () => false, windowState: () => null }, saved: () => d.houses, write: next => { d.houses = next; d.writes++; return true; },
    houses: () => [base.id], record: () => HC.record(base, (d.houses || {})[base.id]), name: () => base.name, setup() {}, redraw() {}, ask: () => new Promise(() => {}), high: () => sky.high,
    wind: () => (sky.gust === null ? null : { gust: sky.gust }), low: () => (sky.low === null ? null : { v: sky.low })
  });
  /** What the house's page offers to press, by the names its keys have there. */
  const keys = () => {
    const m = hand.doors(base.id), c = hand.cloth(base.id), out = {};
    for (const door of m ? m.rows : []) {
      for (const [far] of H.FAR) out[`${door.end}.${far}`] = () => door.set(far);
      out[door.end + '.picture'] = () => door.set(door.far ? 0 : 1);
      if (door.undo) out[door.end + '.undo'] = door.undo;
    }
    if (m && m.ask) out.size = () => {};
    for (const k of c ? c.keys : []) out[k.id] = k.press;
    for (const end of c && c.days ? ['on', 'off'] : []) out['cloth.' + end] = () => c.days[end].press({});
    return out;
  };
  d.press = name => { const run = keys()[name]; if (run) run(); return !!run; };
  d.names = () => Object.keys(keys());
  d.log = () => ((d.houses || {})[base.id] || {}).log || {};
  /** An end of the cloth's season as the page shows it: [its day, whether that is a mark]. */
  d.day = end => { const c = hand.cloth(base.id); return c && c.days && [c.days[end].day, c.days[end].did]; };
  /** Each door: how far the page shows it, and since when and by whom; what the page and the page of every house (js/housesview.js) say; what Close up the house names. */
  d.look = () => {
    const m = hand.doors(base.id), c = hand.cloth(base.id);
    return {
      doors: (m ? m.rows : []).map(x => [x.end, x.known ? x.far : null, x.since]),
      card: [m, c].filter(Boolean).flatMap(x => [x.say, x.why]).join(' ').replace(/\s+/g, ' '), all: [m && m.say, c && (c.late ? c.say : c.isOn && 'Cloth on')].filter(Boolean).join(' ').replace(/\s+/g, ' '), on: !!(c && c.isOn), open: hand.open(base.id)
    };
  };
  d.passes = () => { if (hand.note) hand.note(); };   // what the page does by itself after a drawing
  return d;
}
const bare = { ...plan, plantings: [], nursery: undefined, map: undefined, gardens: plan.gardens.slice(0, 1), beds: plan.beds.slice(0, 1), varieties: plan.varieties.slice(0, 1) };   // enough of a plan to be joined, quickly
const joined = (base, mine, theirs, books) => { const wrap = (houses, i) => ({ ...bare, lrfNext: { houses, ...(books && books[i] ? { waterFeed: books[i] } : {}) } }); const j = M.merge(wrap(base, 0), wrap(mine, 1), wrap(theirs, 2)); assert.ok(j.ok, j.why); if (books) books.out = j.plan.lrfNext.waterFeed || null; return j.plan.lrfNext.houses; };

const random = r => () => { r = (r + 0x6D2B79F5) | 0; let x = Math.imul(r ^ (r >>> 15), 1 | r); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
/** One random history on two devices. The rules are checked after every step; what is wrong is said by rule, with where. */
function history(seed, wrong) {
  const rnd = random(seed * 7919);
  const pick = list => list[Math.floor(rnd() * list.length)], sky = { high: 75, low: 55, gust: 10 };
  clock = at(7) + Math.floor(rnd() * 864e5);
  let shared = {}, trail = [];
  const pages = [device(sky, shared), device(sky, shared)], marks = [{}, {}];   // marks: the presses each device should hold, by id
  const say = (rule, more) => { (wrong[rule] = wrong[rule] || []).push(`seed ${seed}: ${trail.slice(-6).join('; ')}: ${more}`); };
  const usualOf = d => (HC.record(A, d.houses.a).gear.usual);
  const last = (i, end) => Object.values(marks[i]).filter(m => m.end === end).sort((a, b) => b.at - a.at)[0];
  const lasts = { ...marks };
  const check = () => pages.forEach((d, i) => {
    const wrote = d.writes;
    d.passes();
    const look = d.look(), danger = sky.gust >= 35 || (sky.low !== null && sky.low < 40), unknown = sky.gust === null || sky.low === null, usual = usualOf(d);
    if (d.writes !== wrote) say('nothing is written but a press', 'the page wrote by itself');
    if (Object.values(marks[i]).some(m => !d.log()[m.id])) say('every press is kept', 'one is gone');
    for (const [end, shown, who] of look.doors) {
      const m = last(i, end), names = look.open === 'both doors' || look.open === `the ${end} door`;
      if (!m) {
        if (!usual.set && shown !== null) say('nothing marked, nothing said', `${end} shows ${shown}`);
        continue;
      }
      if (m.far > 0 && (danger || unknown)) {
        if (shown !== m.far || !who.startsWith('you') || !names) say(`a door marked open is never silently counted shut${d.log()[m.id] ? '' : ', nor its press lost'}`, `${end} marked ${m.far}, shows ${shown} (${who})`);
        else if (danger && !(/Shut (both doors|the)/.test(look.card) && /Shut (both doors|the)/.test(look.all))) say('wind or a cold night says to shut it', end);
      }
      /* with none of the usual day's hours since the press, the press stands, whatever the weather */
      const covers = usual.set && (usual.which === 'Both' || usual.which.toLowerCase() === end);
      const hours = [];
      for (const x = new Date(m.at); covers && x.getTime() < clock + 864e5; x.setDate(x.getDate() + 1)) for (const h of [usual.o, usual.c]) hours.push(new Date(x).setHours(h, 0, 0, 0));
      if (!hours.some(h => h >= m.at && h <= clock) && (shown !== m.far || !who.startsWith('you'))) say('a press holds until the usual day’s next change', `${end} marked ${m.far}, shows ${shown} (${who})`);
    }
    if (!Object.keys(marks[i]).length && !usual.set && look.all !== 'The doors are not marked') say('nothing marked, nothing said', look.all);
  });
  const seen = d => JSON.stringify(d.look()).replaceAll('Undo', '').replace(/ +/g, ' ');
  const press = (i, name, end) => {
    const d = pages[i], had = new Set(Object.keys(d.log()));
    d.press(name);
    const fresh = Object.entries(d.log()).filter(([id]) => !had.has(id));
    const to = name.endsWith('picture') ? null : Number(name.split('.').slice(1).join('.'));
    if (fresh.length !== 1) say('every press is kept', `${name} wrote ${fresh.length}`);
    const [id, c] = fresh[0] || ['lost' + clock, { far: to, at: new Date(clock).toISOString() }];
    if (to !== null && c.far !== to) say('every press is kept', `${name} kept as ${c.far}`);
    marks[i] = { ...marks[i], [id]: { id, end, far: c.far === null ? 1 : c.far, at: Date.parse(c.at) } };
    const shown = d.look().doors.find(x => x[0] === end);
    if (fresh.length === 1 && shown[1] !== c.far) say('a press shows at once', `${name} shows ${shown[1]}`);
    return id;
  };
  for (let step = 0; step < 90; step++) {
    clock += pick([12e3, 45e3, 5 * 6e4, 36e5, 3 * 36e5, 6 * 36e5]);
    const i = pick([0, 1]), d = pages[i], end = pick(['north', 'south']), act = rnd();
    if (act < 0.35) {
      const name = pick([`${end}.0`, `${end}.0.5`, `${end}.1`, `${end}.1`, `${end}.picture`]);
      trail.push(`${new Date(clock).toString().slice(4, 21)} ${name} on ${i}`);
      press(i, name, end);
    } else if (act < 0.55) {   // one to three quick presses, each then taken back in turn
      const stood = [], n = pick([1, 2, 3]);
      for (let k = 0; k < n; k++) {
        stood.push([d.houses, marks[i]]);
        const name = pick([`${end}.0`, `${end}.0.5`, `${end}.1`]);
        trail.push(`${new Date(clock).toString().slice(4, 21)} ${name} on ${i}`);
        press(i, name, end);
        clock += pick([2e3, 20e3, 70e3]);
      }
      trail.push('Undo');
      for (let k = pick([1, n]); k > 0; k--) {
        const [houses, held] = stood.pop();
        if (!d.press(`${end}.undo`)) say('Undo gives back what stood', 'no Undo to press');
        const was = seen(device(sky, houses)), is = seen(d), rows = l => JSON.stringify(Object.entries(l).sort());
        if (was !== is || rows(d.log()) !== rows((houses.a || {}).log || {})) say('Undo gives back what stood', `${JSON.stringify(d.look().doors)}, not ${JSON.stringify(device(sky, houses).look().doors)}`);
        marks[i] = held;
      }
    } else if (act < 0.75) {
      Object.assign(sky, { high: pick([null, 60, 75, 85]), low: pick([null, 28, 39, 45, 55]), gust: pick([null, 10, 20, 45]) });
      trail.push('weather ' + JSON.stringify(sky));
    } else if (act < 0.83) {
      const fields = pick([{ set: false }, { set: true, which: 'Both', far: 'All the way', o: 9, c: 16 }, { set: true, which: 'Both', o: 7, c: 19 }, { set: true, which: 'North', far: 'Half' }]);
      const next = HC.putThing(A, d.houses.a, 'usual', fields, new Date(clock).toISOString());
      if (next) d.houses = { ...d.houses, a: next };
      trail.push(`usual ${JSON.stringify(fields)} on ${i}`);
    } else {
      const one = joined(shared, pages[0].houses, pages[1].houses), two = joined(shared, pages[1].houses, pages[0].houses), log = h => JSON.stringify(Object.entries((h.a || {}).log || {}).sort());
      trail.push('join');
      if (log(one) !== log(two)) say('two devices agree', 'the records differ');
      const all = { ...marks[0], ...marks[1] }, gone = Object.keys(all).filter(id => (lasts.shared || {})[id] && (!marks[0][id] || !marks[1][id]));   // taken back on either
      for (const id of gone) delete all[id];
      shared = one;
      pages.forEach((p, k) => { p.houses = shared; marks[k] = all; });
      lasts.shared = all;
      if (JSON.stringify(pages[0].look().doors) !== JSON.stringify(pages[1].look().doors)) say('two devices agree', 'the pages differ');
    }
    check();
  }
}
t(`${HISTORIES} random histories on two devices: a door marked open is never silently counted shut, every press is kept, Undo gives back what stood, and both devices agree`, () => {
  const wrong = {};
  for (let n = 0; n < HISTORIES; n++) history(Number(SEED) + n, wrong);
  assert.ok(!Object.keys(wrong).length, Object.entries(wrong).map(([rule, all]) => `[${rule}] ${all.length} times, first ${all[0]}`).join(' | '));
});
/* what three readings found one after the other (#1238), each on the page */
const usualPage = sky => device(sky, { a: HC.putThing(A, undefined, 'usual', { set: true }, new Date(at(7)).toISOString()) });
t('pressing Open on a door the usual day has open is his word: gusts later that day say to shut it', () => {
  const sky = { high: 75, low: 55, gust: 10 }, d = usualPage(sky);
  clock = at(10);
  assert.deepStrictEqual(d.look().doors.map(x => x[1]), [1, 1]);
  d.press('north.1');
  clock = at(15);
  sky.gust = 45;
  assert.ok(d.look().all.includes('Shut the north door') && d.look().open === 'the north door', d.look().all);
});
t('a forecast that could not be read is not a calm one: it never lets go of a door marked open', () => {
  const sky = { high: 75, low: 55, gust: 10 }, d = usualPage(sky);
  clock = at(11);
  d.press('north.1');
  clock = at(10, 0, 14);
  Object.assign(sky, { low: null, gust: null });
  d.passes();
  assert.deepStrictEqual(d.look().doors[0].slice(0, 2), ['north', 1]);
  clock = at(17, 0, 14);
  Object.assign(sky, { low: 55, gust: 45 });
  assert.ok(d.look().all.includes('Shut the north door'), d.look().all);
});
t('Undo after a quick second press gives the first one back, and Undo again what stood before both', () => {
  const d = usualPage({ high: 60, low: 55, gust: 10 });
  clock = at(10);
  d.press('north.1');
  clock += 4e4;
  d.press('north.0');
  d.press('north.undo');
  assert.deepStrictEqual(d.look().doors[0], ['north', 1, 'you, 10\u00a0am']);
  d.press('north.undo');
  assert.deepStrictEqual([d.log(), d.names().includes('north.undo')], [{}, false]);
});
t('a house with a net has no door to press and says nothing of one; Glass GH asks for its door’s size', () => {
  const sky = { high: 75, low: 28, gust: 45 }, marked = { log: H.pressed(undefined, 'south', 1, at(10), 'p') };
  clock = at(12);
  const net = device(sky, { a: { ...marked, gear: { net: { mesh: '50 mesh', at: 'x' } } } });
  assert.deepStrictEqual([net.look().doors, net.look().card.includes('The doors stay shut'), net.look().all, net.look().open], [[], true, 'The doors stay shut', '']);
  const glass = device(sky, {}, GLASS);
  assert.deepStrictEqual([glass.names().includes('size'), glass.look().doors, glass.look().all, H.endsOf(GLASS), H.endsOf(A)], [true, [], 'Its door is not measured yet', ['south'], ['north', 'south']]);
});
// ── the shade cloth (#1117) ──
const csv = f => { const [head, ...rows] = fs.readFileSync(path.resolve(__dirname, '../docs/data/houses-climate-2026', f), 'utf8').trim().split(/\r?\n/).map(l => l.split(',')); return rows.map(r => Object.fromEntries(head.map((k, i) => [k, r[i]]))); };
const season = (byDate, source = 'house-day-v2') => Object.entries(byDate).map(([date, gt90]) => ({ date, reference: [{ source, metrics: { gt90 } }] }));
const hourly = house => { const by = {}; for (const r of csv('data/houses_ab_hourly_2026.csv')) if (r.house === house && r.temp_f) by[r.local_date] = (by[r.local_date] || 0) + (Number(r.temp_f) >= 90 ? 1 : 0); return season(by); };
const scoutA = F.clothDays(hourly('A'));
const says = (log, today, scout = scoutA, none = '') => H.clothSays(H.clothRead(log, today), scout, today, none);
const noon = d => new Date(d + 'T12:00:00').getTime();
const mark = (log, end, date, id, when = date) => H.clothMark(log, end, date, noon(when), id);

t('Scout’s days are the first to the last week of last season with 12 or more hours over 90 °F, from May on', () => {
  const b = F.clothDays(hourly('B'));
  assert.deepStrictEqual([scoutA.on, scoutA.off, b.on, b.off], ['06-29', '08-17', '06-08', '08-31']);
  const study = csv('results/house_a_2026_daily_tomato_metrics.csv').map(r => ({ date: r.date, reference: [{ source: 'house-day-v2', metrics: { gt90: 24 } }, { source: 'tomato-day-v1', metrics: { gt90: Number(r.gt90) } }] }));
  assert.deepStrictEqual([F.clothDays(study).on, F.clothDays(study).off], ['06-29', '08-17']);   // the study's own figure stands over the day summary's
  assert.deepStrictEqual([F.clothDays(season({ '2026-07-06': 11.9 })).why, F.clothDays(season({ '2026-07-06': 6, '2026-07-12': 6 })).off], ['no-hot-week', '07-13']);
});
t('a house with no season record gives no days and says why', () => {
  for (const empty of [undefined, [], [{ date: '2026-07-01', reference: [{ source: 'house-day-v2', metrics: { max: 99 } }] }]]) {
    const scout = F.clothDays(empty), c = says(undefined, '2027-07-02', scout);
    assert.deepStrictEqual([scout.on, scout.off, scout.why, c.say, !!c.late], [null, null, 'no-hours', 'Scout has no days for the cloth', false]);
    assert.ok(/no hours over 90/.test(c.why), c.why);
  }
  assert.strictEqual(says(undefined, '2027-07-02', null, 'No record of the 2026 season to work from yet.').why, 'No record of the 2026 season to work from yet.');
  const on = says(mark(undefined, 'on', '2027-06-29', 'x'), '2027-09-01', null, 'The 2026 season could not be read.');
  assert.deepStrictEqual([on.say, !!on.late, /could not be read/.test(on.why)], ['The cloth is on', false, true]);
});
t('on July 2 it comes off about August 17; on August 28, still on, it is 11 days late', () => {
  const log = mark(undefined, 'on', '2027-06-29', 'x');
  assert.deepStrictEqual([says(log, '2027-07-02').say, !!says(log, '2027-07-02').late], ['Take the cloth off about August 17', false]);
  assert.strictEqual(!!says(log, '2027-08-17').late, false);
  const late = says(log, '2027-08-28');
  assert.deepStrictEqual([late.say, late.late, late.why.startsWith('11 days past August 17.')], ['Take the cloth off now', true, true]);
  assert.strictEqual(says(log, '2028-01-10').late, true);   // never marked off: still on, and still late
  const off = mark(log, 'off', '2027-08-29', 'y');
  assert.deepStrictEqual([says(off, '2027-08-29').say, !!says(off, '2027-08-29').late], ['The cloth came off August 29', false]);
  assert.strictEqual(says(off, '2028-03-01').say, 'Put the cloth on June 29, off August 17');
});
t('nothing marked: the days ahead, then to put it on, then only that none was marked', () => {
  assert.strictEqual(says(undefined, '2027-04-01').say, 'Put the cloth on June 29, off August 17');
  assert.strictEqual(says(undefined, '2026-12-23').say, 'Put the cloth on June 29, off August 17');
  assert.deepStrictEqual([says(undefined, '2027-06-29').say, says(undefined, '2027-06-29').late], ['Put the cloth on now', true]);
  assert.deepStrictEqual([says(undefined, '2027-08-17').say, !!says(undefined, '2027-08-17').late], ['No cloth marked this year', false]);
});
t('his own day wins over Scout’s, the page still says Scout’s, and it can be given back', () => {
  let log = H.clothOwn(mark(undefined, 'on', '2027-06-29', 'x'), 'off', 2027, '09-05', noon('2027-07-01'), 'o');
  assert.strictEqual(says(log, '2027-08-28').say, 'Take the cloth off about September 5');
  assert.ok(says(log, '2027-08-28').why.includes('Scout said August 17.'));
  assert.ok(says(log, '2027-09-07').why.startsWith('2 days past your day, September 5. Scout said August 17.'));
  log = H.clothOwn(log, 'off', 2027, '', noon('2027-07-02'), 'p');
  assert.strictEqual(says(log, '2027-08-28').say, 'Take the cloth off now');
  assert.strictEqual(says(H.clothOwn(undefined, 'on', 2027, '06-10', noon('2027-05-01'), 'q'), '2027-05-02').say, 'Put the cloth on June 10, off August 17');
  assert.strictEqual(says(H.clothOwn(undefined, 'on', 2027, '06-10', noon('2027-05-01'), 'q'), '2028-05-02').say, 'Put the cloth on June 29, off August 17');   // one season only
});
t('a day corrected after the mark stands in its place', () => {
  const log = mark(mark(undefined, 'on', '2027-06-29', 'x'), 'on', '2027-06-25', 'y', '2027-07-03');
  assert.deepStrictEqual([H.clothRead(log, '2027-07-03').on.day, says(log, '2027-07-03').why.startsWith('On since June 25.')], ['2027-06-25', true]);
});
t('two devices: the cloth marked on the phone shows on the laptop beside its door press, and an Undo takes only the mark back', () => {
  const start = withLog(H.pressed(undefined, 'north', 0, at(8), 's'));
  const phone = withLog(mark(logOf(start), 'on', '2027-06-29', 'p')), laptop = withLog(H.pressed(logOf(start), 'south', 1, at(10), 'l'));
  for (const [mine, theirs] of [[phone, laptop], [laptop, phone]]) {
    const joined = logOf(M.merge(start, mine, theirs).plan);
    assert.deepStrictEqual(Object.keys(joined).sort(), ['l', 'p', 's']);
    assert.strictEqual(H.clothRead(joined, '2027-07-02').isOn, true);
    assert.deepStrictEqual(far(read(joined, at(11))), [0, 1]);
  }
  const { p, ...without } = logOf(phone);
  assert.ok(p);
  const back = logOf(M.merge(phone, withLog(without), withLog(H.pressed(logOf(phone), 'south', 1, at(10), 'l'))).plan);
  assert.deepStrictEqual([Object.keys(back).sort(), H.clothRead(back, '2027-07-02').isOn], [['l', 's'], false]);
  assert.ok(!JSON.stringify(PS.check(phone)).includes('door record'));
  assert.ok(JSON.stringify(PS.check(withLog({ p: { at: 'x', kind: 'cloth', end: 'on', day: {}, by: 'hand' } }))).includes('door record'));
});
t('both days go on To do, each on its own day, and marking the cloth ticks its own', () => {
  const book = H.clothTodos(undefined, 'a', 'House A', 2027, '06-29', '08-17', '2027-05-01', new Date(noon('2027-05-01')).toISOString());
  const mine = b => W.tasks(b).filter(x => x.id.startsWith('cloth-')).map(x => [x.id, x.due, x.done]).sort();
  assert.deepStrictEqual(mine(book), [['cloth-2027-a-off', '2027-08-17', null], ['cloth-2027-a-on', '2027-06-29', null]]);
  const ticked = H.clothTick(book, 'a', 2027, 'on', '2027-06-30', new Date(noon('2027-06-30')).toISOString());
  assert.deepStrictEqual(mine(ticked).map(x => x[2]), [null, '2027-06-30']);
  assert.deepStrictEqual(mine(H.clothTick(ticked, 'a', 2027, 'on', null, new Date(noon('2027-07-01')).toISOString())).map(x => x[2]), [null, null]);
  assert.strictEqual(H.clothTick(book, 'b', 2027, 'on', '2027-06-30', 'x'), book);
});
t('the light the cloth takes reads 9% for his cloth and 18% for both sides', () => {
  const g = A.gear, takes = more => F.clothLight({ ...g.cloth, ...more }, g.house, !!g.ridge);
  assert.deepStrictEqual([takes(), takes({ side: 'Both' })], [9, 18]);
});
t('a season never marked off ends with the next one, and a mark stands over one from a clock that runs ahead', () => {
  let log = mark(mark(mark(undefined, 'on', '2027-06-29', 'x'), 'on', '2028-06-29', 'y'), 'off', '2028-08-20', 'z');
  assert.deepStrictEqual([H.clothRead(log, '2028-08-28').isOn, H.clothRead(log, '2028-08-28').year], [false, 2028]);
  log = H.clothMark(H.clothMark(undefined, 'on', '2027-06-29', at(12, 5), 'ahead'), 'off', '2027-06-29', at(12), 'now');
  assert.strictEqual(H.clothRead(log, '2027-06-29').isOn, false);
});
t('the cloth’s record is bounded, and leaves the doors’ alone', () => {
  let log = H.pressed(undefined, 'north', 1, at(8), 'door');
  for (let i = 0; i < H.KEPT + 20; i++) log = H.clothMark(H.clothOwn(log, 'on', 2027, '06-20', at(9) + i * 6e4, 'd' + i), i % 2 ? 'off' : 'on', '2027-06-29', at(9) + i * 6e4, 'm' + i);
  assert.deepStrictEqual([Object.keys(log).length, !!log.door], [H.KEPT * 2 + 21, true]);
  for (let i = 0; i < H.KEPT * 2; i++) log = H.clothMark(log, 'on', '2027-06-29', at(9, 0, 20) + i, 'n' + i);
  assert.strictEqual(Object.values(log).filter(c => c.kind === 'cloth' && c.end === 'on').length, H.KEPT);
  log = H.clothMark(H.clothMark(undefined, 'on', '2027-06-29', at(8), 'first'), 'off', '2027-06-29', at(9), 'off');
  for (let i = 0; i < H.KEPT + 5; i++) log = H.clothMark(log, 'on', '2027-06-28', at(10) + i, 'c' + i, { fixes: 'first' });
  assert.deepStrictEqual([!!log.first, F.clothMarks(log).map(c => c.end)], [true, ['on', 'off']]);   // the first mark stays while a correction names it, and with it its place
});
t('a cloth left on over the winter comes off when he says so, and that season’s To do is the one ticked', () => {
  const on = mark(undefined, 'on', '2027-06-29', 'x');
  for (const date of ['2028-01-10', '2028-04-10']) {
    const off = mark(on, 'off', date, 'y'), read = H.clothRead(off, date);
    assert.deepStrictEqual([read.isOn, says(off, date).say.startsWith('The cloth came off') || says(off, date).say.startsWith('Put the cloth on')], [false, true], date);
    assert.strictEqual(H.clothRead(off, '2027-09-01').isOn, false);
  }
  const next = mark(mark(on, 'off', '2028-01-10', 'y'), 'on', '2028-06-29', 'z');
  assert.deepStrictEqual([H.clothRead(next, '2028-07-01').isOn, H.clothRead(next, '2028-07-01').year], [true, 2028]);
});
const daySaid = (d, end) => d.day(end);
const clothsOf = d => Object.values(d.log()).filter(c => c.kind === 'cloth');
/** What a day picked on the calendar did wrong. The line showed `shows` and the cloth was on or not: a mark is moved, a planned day is
 * planned, the line shows the day, and the cloth stands as it stood. */
function pickedWell(d, end, shows, on, took, was) {
  const out = [], now = new Date(clock).toLocaleDateString('en-CA'), said = daySaid(d, end), name = new Date(took + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (H.clothRead(d.log(), now).isOn !== on || d.look().on !== on) out.push(`${end} to ${took}: the cloth was ${on ? 'on' : 'off'}, now it is not`);
  if (end === 'off' && shows[1] && on) out.push('the cloth is on, and the line shows it as taken off');
  if (!shows[1] && clothsOf(d).length !== was) out.push(`${end} to ${took}: a day planned was written as a mark`);
  if (!said || said[0] !== name || said[1] !== shows[1]) out.push(`${end} to ${took}: the line shows ${said}`);
  return out;
}
/** One random history of the cloth, on two devices, over two years: the grower's days set, both To dos, marks, corrections and Undo. */
function clothHistory(seed, wrong) {
  const rnd = random(seed * 104729), pick = list => list[Math.floor(rnd() * list.length)], sky = { high: 60, low: 55, gust: 10 };
  clock = at(9) - 30 * 864e5;
  const log = [2027, 2028, 2029].reduce((l, y) => H.clothOwn(H.clothOwn(l, 'on', y, '06-20', clock, 'on' + y), 'off', y, '08-20', clock, 'off' + y), undefined);
  let shared = { a: { log } }, book = null, trail = [];
  const pages = [device(sky, shared), device(sky, shared)];
  const say = (rule, more) => { (wrong[rule] = wrong[rule] || []).push(`seed ${seed}: ${trail.slice(-6).join('; ')}: ${more}`); };
  const cloths = d => Object.entries(d.log()).filter(([, c]) => c.kind === 'cloth'), dones = d => JSON.stringify(W.tasks(d.book || {}).map(x => [x.id, x.due, x.done]).sort());
  const words = d => d.look().card.replaceAll('Undo', '').replace(/ +/g, ' '), rows = d => JSON.stringify(Object.entries(d.log()).sort()), isOn = d => H.clothRead(d.log(), today()).isOn, today = () => new Date(clock).toLocaleDateString('en-CA');
  for (let step = 0; step < 70; step++) {
    clock += pick([6e4, 36e5, 864e5, 864e5, 9 * 864e5, 25 * 864e5]);
    const i = pick([0, 1]), d = pages[i], act = rnd(), names = d.names().filter(n => /^cloth\.(puton|tookoff|on|off|todo)$/.test(n));
    if (act < 0.65 && names.length) {
      const n = pick([1, 1, 2]), stood = [];
      for (let k = 0; k < n; k++) {
        const name = pick(d.names().filter(x => /^cloth\.(puton|tookoff|on|off|todo)$/.test(x))), was = cloths(d).length, had = { houses: d.houses, book: d.book };
        if (!name) break;
        picked = rnd();
        trail.push(`${today()} ${name} on ${i}`);
        const [, end] = /^cloth\.(on|off)$/.exec(name) || [], shows = end && daySaid(d, end), on = isOn(d);
        calendar = null;
        d.press(name);
        if (end && calendar.took) for (const x of pickedWell(d, end, shows, on, calendar.took, was)) say('a day on the calendar changes what the line shows', x);
        if (cloths(d).length === was + 1) stood.push(had);
        else if (/puton|tookoff/.test(name)) say('every mark is kept', `${was}, now ${cloths(d).length}`);
        else stood.length = 0;
        if (name === 'cloth.puton' && !isOn(d) || name === 'cloth.tookoff' && isOn(d)) say('a mark shows at once', `${name}, on: ${isOn(d)}`);
        if (name === 'cloth.puton' && !d.look().on || name === 'cloth.tookoff' && d.look().on) say('a mark shows at once', d.look().all);
        clock += pick([0, 5e3]);
      }
      if (rnd() < 0.5) for (const had of stood.reverse()) {
        trail.push('Undo');
        if (!d.press('cloth.undo')) { say('Undo gives back what stood', 'no Undo to press'); break; }
        const ghost = device(sky, had.houses);
        ghost.book = had.book;
        if (rows(d) !== rows(ghost) || dones(d) !== dones(ghost) || words(d) !== words(ghost)) say('Undo gives back what stood', `${dones(d)} ${words(d).slice(-300)}, not ${dones(ghost)} ${words(ghost).slice(-300)}`);
      }
    } else if (act < 0.75 && d.book) {   // a To do ticked on the To do page itself
      const open = pick(W.tasks(d.book).filter(x => !x.done));
      if (open) { d.book = W.tick(d.book, open.id, today(), new Date(clock).toISOString()); trail.push(`ticked ${open.id} on ${i}`); }
    } else if (act > 0.85) {
      const books = [book, pages[0].book, pages[1].book], back = [book, pages[1].book, pages[0].book], one = joined(shared, pages[0].houses, pages[1].houses, books), two = joined(shared, pages[1].houses, pages[0].houses, back);
      trail.push('join');
      const all = new Set([...cloths(pages[0]), ...cloths(pages[1])].map(x => x[0])), before = new Set(Object.keys(shared.a.log)), kept = new Set(Object.keys(one.a.log));
      for (const id of all) if (!before.has(id) && !kept.has(id)) say('two devices keep both', id);
      shared = one;
      book = books.out;
      pages.forEach(p => { p.houses = shared; p.book = book; });
      const is = rows(pages[0]);
      if (is !== JSON.stringify(Object.entries(two.a.log).sort())) say('two devices agree', 'the records differ');
    }
    pages.forEach(p => {
      const read = H.clothRead(p.log(), today()), look = p.look(), due = `${read.year}-${read.own.off}`;
      if (read.isOn && today() > due && !(look.card.includes('Take the cloth off now') && look.all.includes('Take the cloth off now'))) say('a cloth past its day says so on both pages', look.all);
      /* the last press on either button says whether it is on; a correction made after it does not */
      const all = Object.fromEntries(cloths(p)), last = Object.values(all).filter(c => !c.fixes).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).at(-1);
      if (last && Object.values(all).every(c => !c.fixes || all[c.fixes]) && read.isOn !== (last.end === 'on')) say('the last press says whether it is on', JSON.stringify(Object.values(all).map(c => [c.end, c.day, !!c.fixes])));
    });
  }
}
const planned2 = [2027, 2028].reduce((l, y) => H.clothOwn(H.clothOwn(l, 'on', y, '06-20', at(9) - 30 * 864e5, 'on' + y), 'off', y, '08-20', at(9) - 30 * 864e5, 'off' + y), undefined);
t('on, off, on again, over New Year, off and on in one day: every day the calendar allows moves what the line shows, and the cloth stands as it stood', () => {
  const d = device({ high: 60, low: 55, gust: 10 }, { a: { log: planned2 } }), wrong = [];
  let tried = 0, on = false;
  picked = null;
  for (const [date, button] of [['2027-06-10'], ['2027-06-29', 'puton'], ['2027-07-05'], ['2027-07-10', 'tookoff'], ['2027-07-15'], ['2027-07-20', 'puton'], ['2027-08-05'], ['2028-02-01'], ['2028-07-05', 'tookoff'], ['2028-07-05', 'puton'], ['2028-07-08'], ['2028-08-30', 'tookoff'], ['2028-09-10']]) {
    clock = new Date(date + 'T12:00:00').getTime() + tried;
    if (button) {
      assert.ok(d.press('cloth.' + button), `${date} ${button}`);
      on = button === 'puton';
    }
    const had = d.houses, was = clothsOf(d).length;
    if (H.clothRead(d.log(), date).isOn !== on) wrong.push(`${date}: on is not ${on}`);
    for (const end of ['on', 'off']) {
      const shows = daySaid(d, end);
      d.press('cloth.' + end);
      const days = daysOf(calendar);
      if (!days.length) wrong.push(`${date}: no day can be picked for ${end}`);
      for (const took of days) {
        d.press('cloth.' + end);
        calendar.pick(took);
        wrong.push(...pickedWell(d, end, shows, on, took, was).map(x => `${date}: ${x}`));
        d.houses = had;
        tried++;
      }
    }
  }
  assert.ok(tried > 1000 && !wrong.length, `${wrong.length} of ${tried} wrong, first ${wrong.slice(0, 2).join(' | ')}`);
});
/* what the reading of 594c2abe found (#1251), each on the page */
const clothPage = (...presses) => {
  const d = device({ high: 60, low: 55, gust: 10 }, { a: { log: planned2 } });
  picked = null;
  for (const [date, name, to] of presses) {
    clock = Math.max(clock + 1, new Date(date + 'T12:00:00').getTime());
    d.press('cloth.' + name);
    if (to) calendar.pick(to);
  }
  return d;
};
t('with the cloth on again, a change of the planned off day is a plan: nothing came off', () => {
  clock = 0;
  const d = clothPage(['2027-06-29', 'puton'], ['2027-07-10', 'tookoff'], ['2027-07-20', 'puton'], ['2027-08-05', 'off', '2027-09-05']);
  assert.ok(d.look().on && d.look().card.replaceAll('\u00a0', ' ').includes('Take the cloth off about September 5'), d.look().card);
  assert.deepStrictEqual(clothsOf(d).map(c => c.end), ['on', 'off', 'on']);
});
t('a cloth marked off and on in one day, for a season never marked off, stays on when its day is corrected to an earlier one', () => {
  clock = 0;
  const d = clothPage(['2027-06-29', 'puton'], ['2028-07-05', 'tookoff'], ['2028-07-05', 'puton'], ['2028-07-05', 'on', '2028-06-29'], ['2028-09-01', 'why']);
  assert.ok(d.look().on && d.look().card.includes('Take the cloth off now'), d.look().card);
  const days = ['2028-06-28', '2028-06-29', '2028-07-05'].map(date => F.clothMarks(d.log()).filter(c => c.day <= date).at(-1));
  assert.deepStrictEqual(days.map(c => [c.end, c.day]), [['on', '2027-06-29'], ['on', '2028-06-29'], ['on', '2028-06-29']]);
});
t('one mark corrected on two devices counts once, by the later correction; with that taken back, by the other', () => {
  const start = withLog(mark(undefined, 'on', '2027-06-29', 'x')), fix = (day, id, when) => withLog(H.clothMark(logOf(start), 'on', day, noon(when), id, { fixes: 'x' }));
  const one = logOf(M.merge(start, fix('2027-06-25', 'p', '2027-07-01'), fix('2027-06-27', 'l', '2027-07-02')).plan), { l, ...back } = one;
  assert.ok(l);
  assert.deepStrictEqual([one, back].map(log => F.clothMarks(log).map(c => [c.id, c.day])), [[['l', '2027-06-27']], [['p', '2027-06-25']]]);
  const { x, ...rest } = one;   // the first mark itself taken back on another device
  assert.ok(x);
  assert.deepStrictEqual(F.clothMarks(H.clothMark(rest, 'off', '2027-08-20', noon('2027-08-20'), 'z')).map(c => c.end), ['on', 'off']);
});
t(`${HISTORIES / 2} random histories of the cloth on two devices: every mark is kept, Undo gives back the marks and the To dos as they stood, and a late cloth says so on both pages`, () => {
  const wrong = {};
  for (let n = 0; n < HISTORIES / 2; n++) clothHistory(Number(SEED) + n, wrong);
  assert.ok(!Object.keys(wrong).length, Object.entries(wrong).map(([rule, all]) => `[${rule}] ${all.length} times, first ${all[0]}`).join(' | '));
});
t('the plan shape holds a door record that is not kept change by change, and passes one that is', () => {
  const said = p => JSON.stringify(PS.check(p)).includes('door record');
  assert.ok(!said(withLog(H.pressed(undefined, 'north', 1, at(10), 'p'))));
  assert.ok(said(withLog({ p: 'open' })));
});

console.log(JSON.stringify(out));
