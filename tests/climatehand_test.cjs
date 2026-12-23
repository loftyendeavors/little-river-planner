/* Doors worked by hand (#824, js/climatehand.js): the record of each press, two devices, Undo, a press against the usual day, wind and a
 * night under 40 °F, a netted house, and Glass GH with no door size. The rules that must always hold are asserted at every step of random
 * histories, through the card's own buttons.   node climatehand_test.cjs <app-dir> <plan.json> [histories, 20] [first seed, 1] */
const assert = require('assert'), fs = require('fs'), path = require('path');
const [app, planFile, HISTORIES = 20, SEED = 1] = process.argv.slice(2), js = f => require(path.resolve(app, 'js', f));
const H = js('climatehand.js'), M = js('merge.js'), HC = js('housecontrols.js'), DATA = js('housesdata.js'), PS = js('planshape.js');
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
  getBoundingClientRect() { return {}; }
  set innerHTML(html) { this.html = html; if (html.startsWith('<header')) this.kids = [new Box()]; }
  get firstChild() { return this.kids[0]; }
  set textContent(v) { this.words = v; }
  get textContent() { return (this.words || '') + (this.html || '').replace(/<[^>]*>/g, ' ') + this.kids.map(k => k.textContent).join(' '); }
}
const every = b => [b, ...(b.kids || []).flatMap(every)];
globalThis.document = { createElement: () => new Box() };
globalThis.requestAnimationFrame = () => {};
let clock = at(7);
Date.now = () => clock;
/** A page open on a plan's houses: what it shows of House A, and its buttons. `sky` is the weather as it is known, for every page. */
function device(sky, houses, base = A) {
  const d = { houses, writes: 0 };
  const hand = H.start({
    App: { state: { ready: true }, isSample: () => false, windowState: () => null }, saved: () => d.houses, write: next => { d.houses = next; d.writes++; return true; },
    houses: () => [base.id], record: () => HC.record(base, (d.houses || {})[base.id]), name: () => base.name, setup() {}, high: () => sky.high,
    wind: () => (sky.gust === null ? null : { gust: sky.gust }), low: () => (sky.low === null ? null : { v: sky.low })
  });
  const buttons = () => every(hand.card(base.id)).filter(b => b.dataset && b.dataset.at);
  d.press = name => { const b = buttons().find(x => x.dataset.at === name); if (b) b.on.click({}); return !!b; };
  d.names = () => buttons().map(b => b.dataset.at);
  d.log = () => ((d.houses || {})[base.id] || {}).log || {};
  /** Each door: how far the card shows it, and since when and by whom; what the card and All houses say; what Close up the house names. */
  d.look = () => {
    const card = hand.card(base.id), all = new Box(), kids = every(card);
    hand.lines(base.id, all, () => {});
    return {
      doors: kids.filter(b => b.dataset && b.dataset.end).map(b => {
        const on = every(b).find(x => x.attrs && x.attrs['aria-pressed'] === 'true');
        return [b.dataset.end, on ? Number(on.dataset.at.split('.').slice(1).join('.')) : null, b.kids[0].kids[1].textContent];
      }),
      card: card.textContent.replace(/\s+/g, ' '), all: all.textContent.replace(/\s+/g, ' '), open: hand.open(base.id)
    };
  };
  d.passes = () => { if (hand.note) hand.note(); };   // what the page does by itself after a drawing
  return d;
}
const bare = { ...plan, plantings: [], nursery: undefined, map: undefined, gardens: plan.gardens.slice(0, 1), beds: plan.beds.slice(0, 1), varieties: plan.varieties.slice(0, 1) };   // enough of a plan to be joined, quickly
const joined = (base, mine, theirs) => { const wrap = houses => ({ ...bare, lrfNext: { houses } }); const j = M.merge(wrap(base), wrap(mine), wrap(theirs)); assert.ok(j.ok, j.why); return j.plan.lrfNext.houses; };

/** One random history on two devices. The rules are checked after every step; what is wrong is said by rule, with where. */
function history(seed, wrong) {
  let r = seed * 7919;
  const rnd = () => { r = (r + 0x6D2B79F5) | 0; let x = Math.imul(r ^ (r >>> 15), 1 | r); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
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
    if (!Object.keys(marks[i]).length && !usual.set && look.all.trim()) say('nothing marked, nothing said', look.all);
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
  assert.deepStrictEqual([net.look().doors, net.look().card.includes('The doors stay shut'), net.look().all.trim(), net.look().open], [[], true, '', '']);
  const glass = device(sky, {}, GLASS);
  assert.deepStrictEqual([glass.names().includes('size'), glass.look().doors, glass.look().all.trim(), H.endsOf(GLASS), H.endsOf(A)], [true, [], '', ['south'], ['north', 'south']]);
});
t('the plan shape holds a door record that is not kept change by change, and passes one that is', () => {
  const said = p => JSON.stringify(PS.check(p)).includes('door record');
  assert.ok(!said(withLog(H.pressed(undefined, 'north', 1, at(10), 'p'))));
  assert.ok(said(withLog({ p: 'open' })));
});

console.log(JSON.stringify(out));
