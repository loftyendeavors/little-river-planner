/* #1048: a set of several shared trays sown off its day. One rule, held to random histories of recording: where a ticked variety
 * stands is a fact, and what is open is laid out around the facts.
 *
 * Each history takes one set of the farm and records it as js/appwork.js does (js/week.js, then engine.keepTraySlots, on an
 * engine built without `today`): one variety, half a line, Mark all done, one taken back, the next day, two devices apart for a
 * while and joined. After every step the set is read as the grower reads it (Tasks' figures() and the drawn trays, which the
 * printed sowing report draws too) and held to the rule. Read by step5a_test.cjs; by itself, for a longer search:
 *   node tests/late_sets.cjs <app-dir> <plan.json> [histories a set] [seed]
 */
'use strict';
const path = require('path'), fs = require('fs'), vm = require('vm');

module.exports = function lateSets(app, plan) {
  const req = f => require(path.join(app, 'js', f));
  const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('week.js'), M = req('merge.js'), TM = req('traymap.js');
  const year = +plan.settings.year, iso = d => E.d2s(d), plus = (s, n) => iso(E.addDays(E.s2d(s), n));
  // Tasks itself, in a window that holds only what figures() reads
  const App = { state: {}, today: () => App.now, planYear: () => year, shows: () => ({ all: true, planting: () => true }), on() {} };
  const nothing = () => null, window = { LRFApp: App, LRFUI: { h: nothing, s: nothing, clear: nothing, add: nothing, num: String, day: String, dayLong: String, $: nothing }, LRFEngine: E, LRFSeedLib: SL,
    LRFTrays: req('trays.js'), LRFThumbs: {}, LRFBench: {}, LRFWeek: W, LRFSowing: req('sowing.js'), LRFTrayMap: TM };
  vm.runInNewContext(fs.readFileSync(path.join(app, 'js', 'sowview.js'), 'utf8'), { window, document: { body: { classList: { contains: () => false } } }, console });

  const eng = E.create(plan, Lib), found = new Map();
  for (const b of eng.sowingBatches()) if (b.plan.trayGroup) found.set(b.plan.trayGroup.id, [...(found.get(b.plan.trayGroup.id) || []), b]);
  /** Every set of several trays: { due, medium, trays, ids: a list of plantings for each line, plan: the farm with these alone }. */
  const sets = [...found.values()].filter(list => list.length > 1 && list[0].plan.trayGroup.trays > 1).map(list => {
    const ids = list.map(b => b.memberIds), mine = new Set(ids.flat()), g = list[0].plan.trayGroup;
    return { due: iso(list[0].members[0].r.sow), medium: g.medium, trays: g.trays, rows: g.tray.rows, ids, plan: { ...plan, plantings: plan.plantings.filter(p => mine.has(p.id)) } };
  });
  const lineOf = new Map(sets.flatMap(s => s.ids.flatMap(ids => ids.map(id => [id, ids[0]]))));

  const sown = (pl, id) => ((pl.plantings.find(p => p.id === id) || {}).done || {}).sow || null;
  /** Saved and opened again, among the rest of the farm (a saved plan names its plantings by their place in it). */
  const reload = pl => { const by = new Map(pl.plantings.map(p => [p.id, p])), full = { ...plan, plantings: plan.plantings.map(p => by.get(p.id) || p) }; return { ...pl, plantings: IO.unpack(JSON.parse(JSON.stringify(IO.pack(full)))).plantings.filter(p => by.has(p.id)) }; };
  /** When its sowing was last recorded or taken back: the same on two plans, the same record. */
  const story = (pl, id) => { const h = ((pl.plantings.find(p => p.id === id).workflow || {}).history || []).filter(x => x.kind === 'sow'); return h.length ? h[h.length - 1].at : ''; };
  const ctx = at => { let n = 0; return { now: at, uid: () => `${at}-${++n}`, today: `${year}-12-31`, year }; };
  const swap = (pl, made) => { const by = new Map(made.map(p => [p.id, p])); return { ...pl, plantings: pl.plantings.map(p => by.get(p.id) || p) }; };
  /** One step of recording, as appwork's workOps does it: each planting against the plan as it stood before the step. */
  function record(pl, ids, date, at) {
    const e = E.create(pl, Lib), inv = pl.seedInventory || SL.emptyInventory();
    const made = ids.map(id => W.record(e, inv, e.planting(id), 'sow', { date }, ctx(at)).planting);
    return swap(pl, e.keepTraySlots ? e.keepTraySlots(made, at) : made);
  }
  const takeBack = (pl, id, at) => { const e = E.create(pl, Lib); return swap(pl, [W.takeBack(e, pl.seedInventory || SL.emptyInventory(), e.planting(id), 'sow', ctx(at)).planting]); };

  /** The set as it reads on `now`: for each planting { from, to } from the set's first tray (null: trays of its own), and its counts. */
  function read(pl, now) {
    App.now = now; App.state = { plan: pl, engine: E.create(pl, Lib) };
    const list = window.LRFSowView.figures().list.filter(TM.inTrays), at = new Map(), lines = [];
    for (const l of list) {
      const g = l.group, by = g ? (g.trayOffset || 0) * g.tray.rows : 0;
      const place = g ? { from: l.rowsFrom + by, to: l.rowsTo + by, per: g.tray.rows, space: g.set || g.id.replace(/(\|open)+$/, '') } : null;
      lines.push({ l, place, ids: l.members.map(m => m.p.id), day: l.doneOn });
      for (const m of l.members) at.set(m.p.id, place);
    }
    // each day's page of the tray map, and of the printed report, draws the lines listed under that day
    const pages = TM.days(list).map(d => list.filter(l => l.date === d)).map(some => ({ trays: TM.dayTrays(some).trays, need: TM.materials(some, null, 0) }));
    const drawn = TM.dayTrays(list), need = TM.materials(list, null, 0), e = App.state.engine, latest = pl.plantings.map(p => sown(pl, p.id)).filter(Boolean).sort().pop();
    return { at, lines, pages, counts: { drawn: drawn.trays.length, fill: need.trays + need.sheets, bench: latest === now ? Math.round(pl.plantings.reduce((n, p) => n + e.calc(p).trays, 0) * 1e6) / 1e6 : null } };
  }
  const say = x => x ? `${Math.floor(x.from / x.per) + 1}:${x.from % x.per + 1}-${x.to - Math.floor(x.from / x.per) * x.per}` : 'own';
  const trays = x => { const out = []; for (let t = Math.floor(x.from / x.per); t <= Math.floor((x.to - 1) / x.per); t++) out.push(t); return out; };
  const meet = (x, y) => x && y && x.space === y.space && x.from < y.to && y.from < x.to;

  /** What is wrong with a set as it reads, whatever came before. */
  function wrongNow(pl, view) {
    const bad = [], filled = new Map();
    view.lines.forEach((x, i) => {
      if (x.place && !(Number.isInteger(x.place.from) && x.place.from >= 0 && x.place.to > x.place.from)) bad.push(`${x.ids} is told rows that are not there: ${say(x.place)}`);
      for (const y of view.lines.slice(i + 1)) if (meet(x.place, y.place)) {
        const halves = lineOf.get(x.ids[0]) === lineOf.get(y.ids[0]), over = Math.min(x.place.to, y.place.to) - Math.max(x.place.from, y.place.from);
        if (!(halves && over <= 1)) bad.push(`${x.ids} (${x.day || 'open'}) and ${y.ids} (${y.day || 'open'}) are both told ${say(x.place)} / ${say(y.place)}`);
      }
      if (x.place) for (const t of trays(x.place)) {
        const k = x.place.space + t, day = x.day || App.now, was = filled.get(k);
        if (was && was !== day) bad.push(`tray ${t + 1} is filled on ${was} and on ${day}`);
        filled.set(k, day);
      }
    });
    const last = new Map();
    for (const x of view.lines) if (x.place) last.set(x.place.space, Math.max(last.get(x.place.space) || 0, ...trays(x.place).map(t => t + 1)));
    for (const x of view.pages) if (x.trays.length !== x.need.trays + x.need.sheets) bad.push(`a day's page draws ${x.trays.length} trays and counts ${x.need.trays + x.need.sheets}`);
    for (const t of view.pages.flatMap(x => x.trays)) for (const p of t.parts) {
      const x = view.lines.find(y => y.l === p.line);
      if (x.place && t.of !== last.get(x.place.space)) bad.push(`tray ${t.at} is drawn as one of ${t.of}, and the set goes to tray ${last.get(x.place.space)}`);
      if (x.place && (t.at - 1) * t.rows + p.from - 1 < x.place.from || x.place && (t.at - 1) * t.rows + p.to > x.place.to) bad.push(`${x.ids} is drawn on tray ${t.at}, rows ${p.from}-${p.to}, and told ${say(x.place)}`);
    }
    const c = view.counts;
    if (c.drawn !== c.fill || (c.bench !== null && Math.abs(c.bench - c.drawn) > 1e-4)) bad.push('the counts differ: ' + JSON.stringify(c));
    return bad;
  }
  const same = (x, y) => (!x && !y) || (x && y && x.from === y.from && (x.to === y.to));
  const within = (x, y) => (!x && !y) || (x && y && x.from >= y.from && x.to <= y.to);
  /** The sown varieties that do not read as they did. Half a line may read as the first of its line's rows, or as all of them. */
  const movedFrom = (was, now, ids) => ids.filter(id => { const x = was.at.get(id), y = now.at.get(id); return !(same(x, y) || (lineSize(id) > 1 && x && y && (within(x, y) || within(y, x)))); }).map(id => `${id} moved from ${say(was.at.get(id))} to ${say(now.at.get(id))}`);
  const lineSize = id => [...lineOf].filter(([, first]) => first === lineOf.get(id)).length;

  /**
   * Two devices joined. A variety may read otherwise than on the device that sowed it only where the devices, apart, gave one
   * tray's number to two days (its rows and its partners stay), or the same rows to two varieties of a day (#678's tie).
   */
  function wrongJoin(pl, joined, sides, was = new Set()) {
    const bad = [], loose = new Set(), of = new Map();
    for (const { plan: side, view } of sides) for (const p of side.plantings) if (sown(side, p.id) && story(side, p.id) === story(pl, p.id)) of.set(p.id, { ...(view.at.get(p.id) || {}), own: !view.at.get(p.id), day: sown(side, p.id) });
    const ids = [...of.keys()], clash = id => ids.some(o => { const x = of.get(id), y = of.get(o); return o !== id && !x.own && !y.own && (x.day === y.day ? lineOf.get(id) !== lineOf.get(o) && x.from < y.to && y.from < x.to : trays(x).some(t => trays(y).includes(t))); });
    const rowsMeet = id => ids.some(o => { const x = of.get(id), y = of.get(o); return o !== id && !x.own && !y.own && x.day === y.day && lineOf.get(id) !== lineOf.get(o) && x.from < y.to && y.from < x.to; });
    // trays tied by a sowing that runs from one onto the next are renumbered together
    const tied = new Set(ids.filter(clash));
    for (let grew = true; grew;) { grew = false; for (const id of ids) if (!tied.has(id) && !of.get(id).own && [...tied].some(o => of.get(o).day === of.get(id).day && trays(of.get(o)).some(t => trays(of.get(id)).includes(t)))) { tied.add(id); grew = true; } }
    for (const id of ids) {
      const x = of.get(id), y = joined.at.get(id);
      if (x.own || was.has(id)) { loose.add(id); continue; }
      if (y && ((x.from === y.from) || (lineSize(id) > 1 && (within(x, y) || within(y, x))))) continue;
      loose.add(id);
      if (!y || !tied.has(id)) bad.push(`${id} moved from ${say(x)} to ${say(y)} when joined, with nothing in its way`);
      else if (!rowsMeet(id) && y.from % y.per !== x.from % x.per) bad.push(`${id} left its rows when its tray was renumbered: ${say(x)} to ${say(y)}`);
    }
    return { bad, loose };
  }

  /** One history of one set. Gives null, or { said: the steps, bad: what was wrong after the last of them }. */
  function history(set, seed, steps = 12) {
    let s = seed >>> 0;
    const rnd = n => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) % n; };
    const all = set.ids.flat(), said = [];
    let minute = 0, loose = new Set();   // loose: sown on two devices in one place, so one of them stands where it could be put
    const at = () => new Date(Date.UTC(year, 10, 1) + minute++ * 60000).toISOString();
    let now = plus(set.due, [1, 1, 1, 2, -1, 0][rnd(6)]);
    /** One device's step: the plan after it, or null when there was nothing to do; `bad` is filled with what broke. */
    function step(dev, bad) {
      const { plan: pl, name } = dev, was = read(pl, dev.now), open = set.ids.map(ids => ids.filter(id => !sown(pl, id))).filter(x => x.length), done = all.filter(id => sown(pl, id)), dice = rnd(20);
      let ids = null, back = null, next = pl, date = dev.now;
      if (!rnd(12)) date = plus(date, -1);   // written down a day after it was done: it goes with that day's trays
      if (dice < 3) { dev.now = plus(dev.now, 1); said.push(`${name} next day, ${dev.now}`); }
      else if (dice < 6 && done.length) { back = done[rnd(done.length)]; said.push(`${name} takes ${back} back`); next = takeBack(pl, back, at()); }
      else if (open.length) {
        if (dice < 9 && open.length > 1) { const n = dice < 7 ? open.length : 2 + rnd(open.length - 1); ids = open.map(x => [rnd(1e6), x]).sort((x, y) => x[0] - y[0]).slice(0, n).map(x => x[1]); }
        else ids = [open[rnd(open.length)]];
        if (ids.length === 1 && ids[0].length > 1 && rnd(2)) ids = [[ids[0][rnd(ids[0].length)]]];
        said.push(`${name} ${ids.length > 1 ? 'marks all done' : 'ticks'} ${ids.map(x => x.join('+')).join(' ')}${date === dev.now ? '' : `, sown ${date}`}`);
        next = record(pl, ids.flat(), date, at());
      } else return;
      const view = read(next, dev.now), kept = done.filter(id => id !== back && !(back && loose.has(id)));
      bad.push(...wrongNow(next, view), ...movedFrom(was, view, kept));
      // what was ticked stays where its row said; Mark all done, the first of its day, fills that day's trays from row 1
      const first = !done.some(id => sown(pl, id) === date);
      // (but for one: half a line left behind by a half sown on its day, with nothing yet sown late, is still listed with it, and takes a tray of its own)
      const behind = id => dev.now !== set.due && was.lines.some(x => x.ids.includes(id) && x.ids.some(o => sown(pl, o) === set.due)) && !pl.plantings.some(p => (sown(pl, p.id) || set.due) !== set.due);
      if (ids && date === dev.now && !(ids.length > 1 && first)) bad.push(...movedFrom(was, view, ids.flat().filter(id => was.at.get(id) && !behind(id))));
      if (ids && ids.length > 1 && first && date === dev.now && date !== set.due) {
        const places = ids.map(x => view.at.get(x[0])).filter(Boolean).sort((x, y) => x.from - y.from), low = places[0];
        if (places.length !== ids.length || low.from % low.per || places.some((x, i) => i && x.from !== places[i - 1].to)) bad.push(`marked done together, they are not packed from row 1: ${places.map(say)}`);
      }
      // sown beside one whose tray was renumbered, it is one of that tray's
      for (const id of ids ? ids.flat() : []) { const x = view.at.get(id); if (x && [...loose].some(o => { const y = view.at.get(o); return y && y.space === x.space && trays(y).some(t => trays(x).includes(t)); })) loose.add(id); }
      const again = rnd(4) ? view : read(reload(next), dev.now);
      bad.push(...all.filter(id => !same(view.at.get(id), again.at.get(id))).map(id => `${id} moved on a reload, from ${say(view.at.get(id))} to ${say(again.at.get(id))}`));
      dev.plan = next;
    }
    let one = { plan: set.plan, now, name: 'A' };
    const split = rnd(2) ? 1 + rnd(4) : -1, second = split > 0 && !rnd(3) ? split + 2 + rnd(3) : -1;
    for (let i = 0; i < steps; i++) {
      const bad = [];
      if (i === split || i === second) {
        const start = one.plan, X = { ...one, name: 'X' }, Y = { ...one, name: 'Y' };
        for (let k = 0, n = 2 + rnd(5); k < n && !bad.length; k++) step(rnd(2) ? X : Y, bad);
        if (!bad.length) {
          now = X.now > Y.now ? X.now : Y.now;
          const sides = [X, Y].map(d => ({ plan: d.plan, view: read(d.plan, d.now) }));
          const [xy, yx] = [M.merge(start, X.plan, Y.plan), M.merge(start, Y.plan, X.plan)].map(r => r.ok ? r.plan : null);
          said.push(`joined, ${now}`);
          if (!xy || !yx) bad.push('the plans did not join');
          else {
            const a = read(xy, now), b = read(yx, now), j = wrongJoin(xy, a, sides, loose);
            // one sowing recorded on both devices is one record or the other, by which plan was in the cloud first (js/merge.js)
            const twice = all.some(id => new Set([start, X.plan, Y.plan].map(p => story(p, id))).size === 3);
            bad.push(...wrongNow(xy, a), ...j.bad, ...all.filter(id => !twice).filter(id => !same(a.at.get(id), b.at.get(id))).map(id => `${id} is ${say(a.at.get(id))} joined one way and ${say(b.at.get(id))} the other`));
            loose = new Set([...loose, ...j.loose]);
            one = { plan: xy, now, name: 'A' };
          }
        }
      } else step(one, bad);
      if (bad.length) return { due: set.due, medium: set.medium, seed, said, bad: bad.slice(0, 4) };
    }
    return null;
  }
  /** The cases the readings of #1048 found, each by name: [name, whether it holds, what was seen]. */
  function named() {
    const out = [], held = (name, bad, seen) => out.push([name, !bad.length, bad.length ? { bad: bad.slice(0, 4), seen } : null]);
    const setOf = id => sets.find(s => s.ids.flat().includes(id)), places = (pl, now, ids) => { const v = read(pl, now); return ids.map(id => `${id} ${say(v.at.get(id))}`).join(', '); };
    let minute = 0;
    const at = () => new Date(Date.UTC(year, 11, 1) + minute++ * 60000).toISOString();
    /** Ticks each in turn on a day, and gives the plan after; `bad` is told of anything sown or ticked that moved. */
    const tick = (pl, list, day, bad) => list.reduce((from, ids) => {
      ids = [].concat(ids);
      const was = read(from, day), next = record(from, ids, day, at()), view = read(next, day);
      bad.push(...wrongNow(next, view), ...movedFrom(was, view, [...ids, ...from.plantings.map(p => p.id).filter(id => sown(from, id))]));
      return next;
    }, pl);
    const join = (start, X, Y, now, bad) => {
      const [a, b] = [M.merge(start, X, Y), M.merge(start, Y, X)].map(r => r.plan), ids = start.plantings.map(p => p.id);
      bad.push(...wrongNow(a, read(a, now)));
      if (places(a, now, ids) !== places(b, now, ids)) bad.push('the two orders of joining differ');
      return a;
    };
    const big = setOf('p0246');
    if (big) {
      const due = big.due, d1 = plus(due, 1), d2 = plus(due, 2), d3 = plus(due, 3), start = read(big.plan, due);
      const L = big.ids.flat().sort((x, y) => start.at.get(x).from - start.at.get(y).from), all = pl => places(pl, d1, L), said = all(big.plan);
      let bad = [], pl = tick(big.plan, [...L].reverse(), d1, bad);
      if (all(pl) !== said || read(pl, d1).counts.drawn !== big.trays) bad.push('not as before the first tick');
      held(`nine rockwool sowings ticked a day late, last sheet first, stay on the rows and the ${big.trays} sheets said before the first tick`, bad, { said, now: all(pl) });

      bad = []; pl = record(big.plan, [L[8], L[1]], d1, at());
      if (places(pl, d1, [L[1], L[8]]) !== `${L[1]} 1:1-7, ${L[8]} 1:8-14`) bad.push('not packed from row 1');
      bad.push(...wrongNow(pl, read(pl, d1)));
      const one = takeBack(pl, L[1], at());
      if (say(read(one, d1).at.get(L[8])) !== '1:8-14') bad.push('the other moved when one was taken back');
      held('#1063: two marked done together fill one sheet from row 1, nothing open is sent to it, and one taken back moves the other nowhere', bad, places(one, d1, L));

      bad = []; pl = record(tick(big.plan, [L[4]], d1, bad), L.filter(x => x !== L[4]), d1, at());
      if (all(takeBack(pl, L[4], at())) !== said) bad.push('the rest moved');
      held('one ticked, the rest marked done, the first taken back: the rest stay where they were', bad, said);

      bad = []; pl = tick(tick(big.plan, ['p0239'], d1, bad), ['p0197'], d2, bad);
      const two = read(pl, d2), three = read(pl, d3);
      bad.push(...wrongNow(pl, three), ...movedFrom(two, three, ['p0239', 'p0197']));
      held('sown over three days: on the third morning, before a tick, nothing open is sent to the rows of the first two', bad, places(pl, d3, L));

      bad = [];
      const Y = tick(tick(big.plan, [L[0]], d1, bad), [L[1]], d2, bad), X = tick(big.plan, [L[2]], d1, bad), both = join(big.plan, X, Y, d2, bad);
      const seen = places(both, d2, L);
      if (say(read(both, d2).at.get(L[2])) !== '2:1-7' || !/:1-7$/.test(say(read(both, d2).at.get(L[1])))) bad.push('a sown variety left its rows');
      pl = tick(both, [L[3], L[4], L[5]], d2, bad);
      if (say(read(pl, d2).at.get(L[3])).split(':')[0] !== say(read(pl, d2).at.get(L[1])).split(':')[0]) bad.push('the next tick is not beside the renumbered one');
      held('two phones give one sheet\'s number to two days: joined, each day has a sheet of its own, and the next ticks move nothing', bad, { joined: seen, after: places(pl, d2, L) });

      bad = []; const base = tick(big.plan, [L[1]], d1, bad), P = tick(tick(base, [L[0]], d1, bad), [L[3]], d2, bad), Q = tick(base, [L[2]], d2, bad), tie = join(base, P, Q, d2, bad);
      const rows = v => say(read(v, d2).at.get(L[3])), other = say(read(tie, d2).at.get(L[2]));
      if (rows(P) !== say(read(Q, d2).at.get(L[2]))) bad.push('the case is not the one meant');
      if (rows(tie) !== rows(P) || other === rows(P)) bad.push('the first to be recorded does not keep its rows');
      tick(tie, [L[5], L[6]], d2, bad);
      held('#678: two phones sow two varieties in the same rows on one day: the first keeps them, the other stands in free rows and stays there', bad, places(tie, d2, L));
    }
    const woven = setOf('p0148');
    if (woven) {
      const bad = [], d1 = plus(woven.due, 1), said = places(woven.plan, d1, ['p0148', 'p0155']), pl = join(woven.plan, tick(woven.plan, ['p0148'], d1, bad), tick(woven.plan, ['p0155'], d1, bad), d1, bad);
      if (places(pl, d1, ['p0148', 'p0155']) !== said) bad.push('the line lost its rows');
      held('#1060: the halves of one line ticked on two phones have the line\'s rows when joined', bad, { said, now: places(pl, d1, woven.ids.flat()) });
    }
    const parsley = setOf('p0128');
    if (parsley) {
      const bad = [], d1 = plus(parsley.due, 1), said = places(parsley.plan, d1, parsley.ids.flat()), pl = tick(parsley.plan, ['p0128', 'p0098', 'p0097'], d1, bad);
      if (places(pl, d1, parsley.ids.flat()) !== said) bad.push('not as before the first tick');
      held('parsley: half a line, another variety, then the other half: every one on the rows said before the first tick', bad, { said, now: places(pl, d1, parsley.ids.flat()) });
    }
    return out;
  }
  return { sets, named, history, read, record, takeBack, reload, wrongNow, wrongJoin, say, M, plus };
};

if (require.main === module) {
  const [app, file, runs = '20', seed = '1'] = process.argv.slice(2), raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const IO = require(path.join(path.resolve(app), 'js/planio.js')), t = module.exports(path.resolve(app), raw.format ? IO.unpack(raw) : IO.split(raw).core);
  for (const [name, ok, seen] of t.named()) console.log(ok ? 'ok   ' : 'FAIL ', name, ok ? '' : JSON.stringify(seen));
  let n = 0; const bad = [];
  t.sets.forEach((set, i) => { for (let k = 0; k < +runs; k++) { n++; const x = t.history(set, +seed * 1000003 + i * 1009 + k); if (x) bad.push(x); } });
  const kinds = {};
  for (const x of bad) { const k = x.bad[0].replace(/p\d+(,p\d+)*/g, 'p').replace(/\d+:\d+-\d+/g, 'T').replace(/\d{4}-\d\d-\d\d/g, 'D').replace(/tray \d+/, 'tray').slice(0, 90); (kinds[k] = kinds[k] || []).push(x); }
  bad.sort((x, y) => x.said.length - y.said.length);
  console.log(JSON.stringify({ sets: t.sets.length, histories: n, failed: bad.length, kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.length])), first: bad.slice(0, +process.env.SHOW || 3) }, null, 1));
}
